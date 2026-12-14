import assert from 'node:assert/strict';
import express from 'express';
import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import test from 'node:test';
import type { AddressInfo } from 'net';
import { createApiRouter } from './apiRouter.ts';
import { LocalSharedVaultAdapter, SharedStorageService } from './storage.ts';

async function startTestServer() {
  const tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'teamhub-v2-api-test-'));
  const storage = new SharedStorageService(new LocalSharedVaultAdapter(tempRoot));
  const app = express();
  app.use('/api', createApiRouter({ storage }));

  const server = await new Promise<import('http').Server>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const port = (server.address() as AddressInfo).port;
  const baseUrl = `http://127.0.0.1:${port}`;

  return {
    baseUrl,
    tempRoot,
    close: async () => {
      await new Promise<void>((resolve) => server.close(() => resolve()));
      await fs.rm(tempRoot, { recursive: true, force: true });
    },
  };
}

async function reqJson(
  baseUrl: string,
  route: string,
  options?: { method?: string; body?: unknown; token?: string; cookie?: string }
) {
  const headers: Record<string, string> = {
    'X-Requested-With': 'TeamHub-V2',
  };
  if (options?.body !== undefined) headers['Content-Type'] = 'application/json';
  if (options?.token) headers.Authorization = `Bearer ${options.token}`;
  if (options?.cookie) headers.Cookie = options.cookie;

  const res = await fetch(`${baseUrl}${route}`, {
    method: options?.method || 'GET',
    headers,
    body: options?.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data, setCookie: res.headers.get('set-cookie') };
}

test('TEAM HUB V2 end-to-end multi-device workflow, RBAC, 409 conflicts, recovery & revocation', async () => {
  const srv = await startTestServer();
  try {
    // 1. Health check
    const health = await reqJson(srv.baseUrl, '/api/health');
    assert.equal(health.status, 200);
    assert.equal(health.data.ok, true);

    // 2. Device A (Ambarish) creates team INVICTUS with leader approval required
    const createRes = await reqJson(srv.baseUrl, '/api/teams', {
      method: 'POST',
      body: {
        name: 'INVICTUS',
        description: 'Global cross-device collaboration vault',
        category: 'Engineering Team',
        leaderName: 'Ambarish',
        leaderEmail: 'ambarish@invictus.dev',
        maxMembers: 10,
        privacy: 'Private',
        requireApproval: true,
      },
    });
    assert.equal(createRes.status, 201);
    const { teamId, inviteCode, managementCredential, sessionToken: ownerToken } = createRes.data;
    assert.match(teamId, /^team_[a-f0-9]{16,32}$/);
    assert.match(inviteCode, /^\d{6}$/);
    assert.match(managementCredential, /^THV2-/);

    // 3. Unauthorized Device B cannot read private team vault
    const unauthRead = await reqJson(srv.baseUrl, `/api/teams/${teamId}`);
    assert.equal(unauthRead.status, 401);

    // 4. Device B looks up safe public preview by 6-digit code
    const lookupRes = await reqJson(srv.baseUrl, `/api/teams/lookup?code=${inviteCode}`);
    assert.equal(lookupRes.status, 200);
    assert.equal(lookupRes.data.team.name, 'INVICTUS');
    assert.equal(lookupRes.data.team.requireApproval, true);
    assert.equal(lookupRes.data.team.members, undefined, 'Lookup must NOT leak private member list');

    // 5. Device B (Boobesh) submits join request -> pending_approval
    const joinRes = await reqJson(srv.baseUrl, '/api/teams/join', {
      method: 'POST',
      body: { code: inviteCode, displayName: 'Boobesh', email: 'boobesh@invictus.dev' },
    });
    assert.equal(joinRes.status, 202);
    assert.equal(joinRes.data.status, 'pending_approval');
    const { requestId, pendingToken } = joinRes.data;

    // Pending token cannot read private team data before approval!
    const pendingPrivateRead = await reqJson(srv.baseUrl, `/api/teams/${teamId}`, {
      token: pendingToken,
    });
    assert.equal(pendingPrivateRead.status, 401);

    // 6. Device A approves Boobesh
    const approveRes = await reqJson(srv.baseUrl, `/api/teams/${teamId}/approve`, {
      method: 'POST',
      token: ownerToken,
      body: { requestId, decision: 'approve' },
    });
    assert.equal(approveRes.status, 200);
    assert.equal(approveRes.data.snapshot.team.members.length, 2);

    // 7. Device B polls join-status -> receives authorized session token
    const statusRes = await reqJson(
      srv.baseUrl,
      `/api/teams/join-status?teamId=${teamId}&requestId=${requestId}`,
      { token: pendingToken }
    );
    assert.equal(statusRes.status, 200);
    assert.equal(statusRes.data.status, 'approved');
    const memberToken = statusRes.data.sessionToken as string;
    assert.ok(memberToken);

    // 8. Member (Boobesh) RBAC check: cannot delete team (403)
    const memberDeleteAttempt = await reqJson(srv.baseUrl, `/api/teams/${teamId}`, {
      method: 'DELETE',
      token: memberToken,
    });
    assert.equal(memberDeleteAttempt.status, 403);

    // 9. Device A creates a shared To-Do task; Device B syncs and receives it
    const taskRes = await reqJson(srv.baseUrl, `/api/teams/${teamId}/tasks`, {
      method: 'POST',
      token: ownerToken,
      body: {
        kind: 'todo',
        title: 'Ship Global Sync Engine',
        priority: 'High',
      },
    });
    assert.equal(taskRes.status, 201);
    const createdTodoId = taskRes.data.todo.id;
    const tasksRevisionAfterCreate = taskRes.data.revision;

    const syncDeviceB = await reqJson(srv.baseUrl, `/api/teams/${teamId}/sync`, {
      method: 'POST',
      token: memberToken,
      body: { clientRevision: 0, force: true },
    });
    assert.equal(syncDeviceB.status, 200);
    assert.equal(syncDeviceB.data.snapshot.todos.length, 1);
    assert.equal(syncDeviceB.data.snapshot.todos[0].title, 'Ship Global Sync Engine');

    // 10. Simultaneous update conflict detection (HTTP 409)
    const update1 = await reqJson(srv.baseUrl, `/api/teams/${teamId}/tasks/${createdTodoId}`, {
      method: 'PATCH',
      token: ownerToken,
      body: { title: 'Updated by Ambarish', expectedRevision: tasksRevisionAfterCreate },
    });
    assert.equal(update1.status, 200);

    const staleConflict = await reqJson(srv.baseUrl, `/api/teams/${teamId}/tasks/${createdTodoId}`, {
      method: 'PATCH',
      token: memberToken,
      body: { title: 'Stale write by Boobesh', expectedRevision: tasksRevisionAfterCreate },
    });
    assert.equal(staleConflict.status, 409);
    assert.equal(staleConflict.data.code, 'REVISION_CONFLICT');

    // 11. Server-side backup creation & listing
    const backupCreate = await reqJson(srv.baseUrl, `/api/teams/${teamId}/backups`, {
      method: 'POST',
      token: ownerToken,
      body: {},
    });
    assert.equal(backupCreate.status, 201);
    const backupList = await reqJson(srv.baseUrl, `/api/teams/${teamId}/backups`, {
      token: ownerToken,
    });
    assert.equal(backupList.status, 200);
    assert.ok(backupList.data.backups.length >= 1);

    // 12. Owner session revocation & recovery via management credential
    const revokeRes = await reqJson(srv.baseUrl, `/api/teams/${teamId}/revoke-token`, {
      method: 'POST',
      token: ownerToken,
      body: {},
    });
    assert.equal(revokeRes.status, 200);

    const revokedRead = await reqJson(srv.baseUrl, `/api/teams/${teamId}`, {
      token: ownerToken,
    });
    assert.equal(revokedRead.status, 401);

    const recoverRes = await reqJson(srv.baseUrl, `/api/teams/${teamId}/recover-credential`, {
      method: 'POST',
      body: { managementCredential },
    });
    assert.equal(recoverRes.status, 200);
    assert.ok(recoverRes.data.sessionToken);

    // 13. Member removal immediately revokes removed member's access
    const boobeshMember = approveRes.data.snapshot.team.members.find(
      (m: { name: string }) => m.name === 'Boobesh'
    );
    const removeRes = await reqJson(srv.baseUrl, `/api/teams/${teamId}/members/${boobeshMember.id}`, {
      method: 'DELETE',
      token: recoverRes.data.sessionToken,
    });
    assert.equal(removeRes.status, 200);

    const removedMemberRead = await reqJson(srv.baseUrl, `/api/teams/${teamId}`, {
      token: memberToken,
    });
    assert.equal(removedMemberRead.status, 401);
  } finally {
    await srv.close();
  }
});
