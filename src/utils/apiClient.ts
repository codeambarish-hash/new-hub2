import type {
  ActivityItem,
  ChatMessage,
  EncryptedEnvelope,
  ExpenseItem,
  MeetingScheduleItem,
  MemberRole,
  NotificationItem,
  ProjectItem,
  PublicTeamPreview,
  SharedFileItem,
  TaskItem,
  TaskPriority,
  TaskStatus,
  Team,
  TeamAnnouncement,
  TeamInvitation,
  TodoItem,
  WrappedVaultKey,
} from '../types/teamhub';

export interface TeamSnapshotPayload {
  team: Team;
  revision: number;
  revisions: {
    team: number;
    members: number;
    projects: number;
    tasks: number;
    expenses: number;
    activity: number;
    collab: number;
  };
  projects: ProjectItem[];
  tasks: TaskItem[];
  todos: TodoItem[];
  expenses: ExpenseItem[];
  activities: ActivityItem[];
  announcements: TeamAnnouncement[];
  chatMessages: ChatMessage[];
  meetings: MeetingScheduleItem[];
  files: SharedFileItem[];
  notifications: NotificationItem[];
}

export class ApiError extends Error {
  public readonly status: number;
  public readonly code?: string;
  public readonly currentRevision?: number;
  public readonly latestData?: unknown;

  constructor(
    message: string,
    status: number,
    extra?: { code?: string; currentRevision?: number; latestData?: unknown }
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = extra?.code;
    this.currentRevision = extra?.currentRevision;
    this.latestData = extra?.latestData;
  }
}

// Keep any active Bearer tokens strictly in JS memory (never localStorage/sessionStorage).
// Persistent browser reload sessions are maintained server-side via HttpOnly cookies.
const inMemoryTeamTokens = new Map<string, string>();

export function setMemoryTeamToken(teamId: string, token: string): void {
  inMemoryTeamTokens.set(teamId, token);
}

export function clearMemoryTeamToken(teamId: string): void {
  inMemoryTeamTokens.delete(teamId);
}

export function clearAllMemoryTokens(): void {
  inMemoryTeamTokens.clear();
}

async function apiFetch<T>(
  path: string,
  options?: {
    method?: string;
    body?: unknown;
    teamId?: string;
  }
): Promise<T> {
  const headers: Record<string, string> = {
    'X-Requested-With': 'TeamHub-V2',
  };
  if (options?.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (options?.teamId) {
    const token = inMemoryTeamTokens.get(options.teamId);
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
  }

  const res = await fetch(path, {
    method: options?.method || 'GET',
    headers,
    credentials: 'include',
    body: options?.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiError(
      (data as { error?: string }).error || `Request failed (${res.status})`,
      res.status,
      {
        code: (data as { code?: string }).code,
        currentRevision: (data as { currentRevision?: number }).currentRevision,
        latestData: (data as { latestData?: unknown }).latestData,
      }
    );
  }
  return data as T;
}

export const teamHubApi = {
  getHealth: () =>
    apiFetch<{
      ok: boolean;
      storageProvider: 'vercel-blob' | 'local-shared-vault';
      encryptionKeyVersion: number;
      serverTime: string;
    }>('/api/health'),

  getSession: () =>
    apiFetch<{
      storageProvider: 'vercel-blob' | 'local-shared-vault';
      teams: TeamSnapshotPayload[];
      pendingRequests: { teamId: string; requestId: string; status: string }[];
    }>('/api/session'),

  createTeam: (input: {
    name: string;
    description: string;
    category: string;
    logoUrl?: string;
    leaderName: string;
    leaderEmail?: string;
    maxMembers: number;
    privacy: 'Private' | 'Public';
    requireApproval: boolean;
    invitees?: string[];
    wrappedVaultKey?: WrappedVaultKey;
  }) =>
    apiFetch<{
      teamId: string;
      inviteCode: string;
      inviteUrl: string;
      managementCredential: string;
      sessionToken: string;
      snapshot: TeamSnapshotPayload;
    }>('/api/teams', { method: 'POST', body: input }),

  lookupTeamByCode: (code: string) =>
    apiFetch<{ team: PublicTeamPreview }>(
      `/api/teams/lookup?code=${encodeURIComponent(code.trim())}`
    ),

  joinTeam: (input: { code: string; displayName: string; email?: string }) =>
    apiFetch<
      | {
          status: 'joined';
          teamId: string;
          sessionToken: string;
          snapshot: TeamSnapshotPayload;
        }
      | {
          status: 'pending_approval';
          teamId: string;
          teamName: string;
          requestId: string;
          pendingToken: string;
          message: string;
        }
    >('/api/teams/join', { method: 'POST', body: input }),

  checkJoinStatus: (teamId: string, requestId: string) =>
    apiFetch<
      | { status: 'pending' | 'rejected' | 'revoked' }
      | { status: 'approved'; sessionToken: string; snapshot: TeamSnapshotPayload }
    >(
      `/api/teams/join-status?teamId=${encodeURIComponent(teamId)}&requestId=${encodeURIComponent(requestId)}`,
      { teamId }
    ),

  getTeam: (teamId: string) =>
    apiFetch<TeamSnapshotPayload>(`/api/teams/${encodeURIComponent(teamId)}`, { teamId }),

  updateTeam: (
    teamId: string,
    patch: {
      name?: string;
      description?: string;
      maxMembers?: number;
      privacy?: 'Private' | 'Public';
      requireApproval?: boolean;
      wrappedVaultKey?: WrappedVaultKey;
      expectedRevision?: number;
    }
  ) =>
    apiFetch<TeamSnapshotPayload>(`/api/teams/${encodeURIComponent(teamId)}`, {
      method: 'PATCH',
      teamId,
      body: patch,
    }),

  deleteTeam: (teamId: string) =>
    apiFetch<{ ok: boolean; deletedTeamId: string }>(`/api/teams/${encodeURIComponent(teamId)}`, {
      method: 'DELETE',
      teamId,
    }),

  addMember: (teamId: string, input: { name: string; email?: string; role: MemberRole }) =>
    apiFetch<{ snapshot: TeamSnapshotPayload }>(`/api/teams/${encodeURIComponent(teamId)}/members`, {
      method: 'POST',
      teamId,
      body: input,
    }),

  updateMemberRole: (teamId: string, memberId: string, role: MemberRole) =>
    apiFetch<TeamSnapshotPayload>(
      `/api/teams/${encodeURIComponent(teamId)}/members/${encodeURIComponent(memberId)}`,
      { method: 'PATCH', teamId, body: { role } }
    ),

  removeMember: (teamId: string, memberId: string) =>
    apiFetch<TeamSnapshotPayload>(
      `/api/teams/${encodeURIComponent(teamId)}/members/${encodeURIComponent(memberId)}`,
      { method: 'DELETE', teamId }
    ),

  approveRequest: (
    teamId: string,
    input: { requestId: string; decision: 'approve' | 'reject'; role?: MemberRole }
  ) =>
    apiFetch<{ decision: string; snapshot: TeamSnapshotPayload }>(
      `/api/teams/${encodeURIComponent(teamId)}/approve`,
      { method: 'POST', teamId, body: input }
    ),

  manageInvitations: (
    teamId: string,
    input: {
      action: 'rotate' | 'create' | 'revoke';
      expiresInHours?: number;
      maxUses?: number;
      invitationId?: string;
    }
  ) =>
    apiFetch<{
      invitation?: TeamInvitation;
      inviteCode?: string;
      inviteUrl?: string;
      snapshot: TeamSnapshotPayload;
    }>(`/api/teams/${encodeURIComponent(teamId)}/invitations`, {
      method: 'POST',
      teamId,
      body: input,
    }),

  createTask: (
    teamId: string,
    input: {
      kind: 'board' | 'todo';
      title: string;
      description?: string;
      notes?: string;
      encryptedDescription?: EncryptedEnvelope;
      encryptedNotes?: EncryptedEnvelope;
      priority: TaskPriority;
      dueDate?: string;
      assigneeName?: string;
      status?: TaskStatus;
      expectedRevision?: number;
    }
  ) =>
    apiFetch<{ revision: number; task?: TaskItem; todo?: TodoItem; snapshot: TeamSnapshotPayload }>(
      `/api/teams/${encodeURIComponent(teamId)}/tasks`,
      { method: 'POST', teamId, body: input }
    ),

  updateTask: (
    teamId: string,
    taskId: string,
    patch: {
      title?: string;
      description?: string;
      notes?: string;
      encryptedDescription?: EncryptedEnvelope;
      encryptedNotes?: EncryptedEnvelope;
      status?: TaskStatus;
      completed?: boolean;
      priority?: TaskPriority;
      dueDate?: string;
      assigneeName?: string;
      comment?: string;
      expectedRevision?: number;
    }
  ) =>
    apiFetch<{ revision: number; snapshot: TeamSnapshotPayload }>(
      `/api/teams/${encodeURIComponent(teamId)}/tasks/${encodeURIComponent(taskId)}`,
      { method: 'PATCH', teamId, body: patch }
    ),

  deleteTask: (teamId: string, taskId: string) =>
    apiFetch<TeamSnapshotPayload>(
      `/api/teams/${encodeURIComponent(teamId)}/tasks/${encodeURIComponent(taskId)}`,
      { method: 'DELETE', teamId }
    ),

  createProject: (
    teamId: string,
    input: { name: string; leadName: string; dueDate: string; description: string; expectedRevision?: number }
  ) =>
    apiFetch<{ project: ProjectItem; snapshot: TeamSnapshotPayload }>(
      `/api/teams/${encodeURIComponent(teamId)}/projects`,
      { method: 'POST', teamId, body: input }
    ),

  updateProjectProgress: (teamId: string, projectId: string, progress: number, expectedRevision?: number) =>
    apiFetch<TeamSnapshotPayload>(
      `/api/teams/${encodeURIComponent(teamId)}/projects/${encodeURIComponent(projectId)}`,
      { method: 'PATCH', teamId, body: { progress, expectedRevision } }
    ),

  deleteProject: (teamId: string, projectId: string) =>
    apiFetch<TeamSnapshotPayload>(
      `/api/teams/${encodeURIComponent(teamId)}/projects/${encodeURIComponent(projectId)}`,
      { method: 'DELETE', teamId }
    ),

  sendChatMessage: (
    teamId: string,
    input: { text: string; encryptedText?: EncryptedEnvelope }
  ) =>
    apiFetch<{ message: ChatMessage; snapshot: TeamSnapshotPayload }>(
      `/api/teams/${encodeURIComponent(teamId)}/chat`,
      { method: 'POST', teamId, body: input }
    ),

  createAnnouncement: (
    teamId: string,
    input: { title: string; body: string; encryptedBody?: EncryptedEnvelope; pinned?: boolean }
  ) =>
    apiFetch<{ announcement: TeamAnnouncement; snapshot: TeamSnapshotPayload }>(
      `/api/teams/${encodeURIComponent(teamId)}/announcements`,
      { method: 'POST', teamId, body: input }
    ),

  deleteAnnouncement: (teamId: string, id: string) =>
    apiFetch<TeamSnapshotPayload>(
      `/api/teams/${encodeURIComponent(teamId)}/announcements/${encodeURIComponent(id)}`,
      { method: 'DELETE', teamId }
    ),

  createMeeting: (
    teamId: string,
    input: { title: string; scheduledFor: string; agenda: string; meetingLink: string }
  ) =>
    apiFetch<{ meeting: MeetingScheduleItem; snapshot: TeamSnapshotPayload }>(
      `/api/teams/${encodeURIComponent(teamId)}/meetings`,
      { method: 'POST', teamId, body: input }
    ),

  deleteMeeting: (teamId: string, id: string) =>
    apiFetch<TeamSnapshotPayload>(
      `/api/teams/${encodeURIComponent(teamId)}/meetings/${encodeURIComponent(id)}`,
      { method: 'DELETE', teamId }
    ),

  addFile: (
    teamId: string,
    input: { name: string; size: string; type: SharedFileItem['type']; mimeType?: string; byteSize?: number }
  ) =>
    apiFetch<{ file: SharedFileItem; snapshot: TeamSnapshotPayload }>(
      `/api/teams/${encodeURIComponent(teamId)}/files`,
      { method: 'POST', teamId, body: input }
    ),

  deleteFile: (teamId: string, id: string) =>
    apiFetch<TeamSnapshotPayload>(
      `/api/teams/${encodeURIComponent(teamId)}/files/${encodeURIComponent(id)}`,
      { method: 'DELETE', teamId }
    ),

  addExpense: (
    teamId: string,
    input: { title: string; category: string; amount: number; paidBy: string }
  ) =>
    apiFetch<{ expense: ExpenseItem; snapshot: TeamSnapshotPayload }>(
      `/api/teams/${encodeURIComponent(teamId)}/expenses`,
      { method: 'POST', teamId, body: input }
    ),

  toggleExpenseStatus: (teamId: string, id: string) =>
    apiFetch<TeamSnapshotPayload>(
      `/api/teams/${encodeURIComponent(teamId)}/expenses/${encodeURIComponent(id)}`,
      { method: 'PATCH', teamId, body: {} }
    ),

  deleteExpense: (teamId: string, id: string) =>
    apiFetch<TeamSnapshotPayload>(
      `/api/teams/${encodeURIComponent(teamId)}/expenses/${encodeURIComponent(id)}`,
      { method: 'DELETE', teamId }
    ),

  markNotificationsRead: (teamId: string, id?: string) =>
    apiFetch<TeamSnapshotPayload>(`/api/teams/${encodeURIComponent(teamId)}/notifications`, {
      method: 'PATCH',
      teamId,
      body: { id },
    }),

  syncTeam: (teamId: string, clientRevision: number, force = false) =>
    apiFetch<{
      upToDate: boolean;
      revision: number;
      syncedAt: string;
      snapshot?: TeamSnapshotPayload;
    }>(`/api/teams/${encodeURIComponent(teamId)}/sync`, {
      method: 'POST',
      teamId,
      body: { clientRevision, force },
    }),

  createServerBackup: (teamId: string) =>
    apiFetch<{ ok: boolean; backupId: string; createdAt: string }>(
      `/api/teams/${encodeURIComponent(teamId)}/backups`,
      { method: 'POST', teamId, body: {} }
    ),

  listServerBackups: (teamId: string) =>
    apiFetch<{ backups: string[] }>(`/api/teams/${encodeURIComponent(teamId)}/backups`, { teamId }),

  rotateVaultKey: (teamId: string, wrappedVaultKey: WrappedVaultKey) =>
    apiFetch<{ encryptionKeyVersion: number; snapshot: TeamSnapshotPayload }>(
      `/api/teams/${encodeURIComponent(teamId)}/rotate-key`,
      { method: 'POST', teamId, body: { wrappedVaultKey } }
    ),

  recoverCredential: (teamId: string, managementCredential: string) =>
    apiFetch<{ sessionToken: string; snapshot: TeamSnapshotPayload }>(
      `/api/teams/${encodeURIComponent(teamId)}/recover-credential`,
      { method: 'POST', body: { managementCredential } }
    ),

  revokeSessionToken: (teamId: string) =>
    apiFetch<{ ok: boolean }>(`/api/teams/${encodeURIComponent(teamId)}/revoke-token`, {
      method: 'POST',
      teamId,
      body: {},
    }),
};
