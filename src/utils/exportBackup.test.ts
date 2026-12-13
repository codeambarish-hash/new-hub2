import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildBackupData,
  buildBackupFilename,
  escapeCsvCell,
  serializeBackupCsv,
  serializeBackupJson,
  type ExportSourceData,
} from './exportBackup';

function makeSampleSource(): ExportSourceData {
  return {
    activeTeamId: 'team-1',
    teams: [
      {
        id: 'team-1',
        code: 'ORB-101',
        inviteCode: 'ORB-9912',
        name: 'Orbit Works',
        category: 'Product',
        description: 'Core shipping team',
        logoUrl: '',
        maxMembers: 10,
        privacy: 'Private',
        requireApproval: false,
        myRole: 'Team Owner',
        leadName: 'Devon Brooks',
        progress: 65,
        members: [
          {
            id: 'm-1',
            name: 'Devon Brooks',
            email: 'devon@orbit.dev',
            role: 'Team Owner',
            status: 'Online',
            avatarUrl: '',
            joinedAt: 'Dec 10',
          },
          {
            id: 'm-2',
            name: 'Sora Chen',
            email: 'sora@orbit.dev',
            role: 'Team Lead',
            status: 'Busy',
            avatarUrl: '',
            joinedAt: 'Dec 11',
          },
        ],
        pendingRequests: [],
      },
      {
        id: 'team-2',
        code: 'SOL-202',
        inviteCode: 'SOL-4401',
        name: 'Solaris Lab',
        category: 'Research',
        description: 'Secondary group',
        logoUrl: '',
        maxMembers: 8,
        privacy: 'Public',
        requireApproval: true,
        myRole: 'Member',
        leadName: 'Alex Rivera',
        progress: 30,
        members: [
          {
            id: 'm-3',
            name: 'Alex Rivera',
            email: 'alex@solaris.dev',
            role: 'Team Owner',
            status: 'Online',
            avatarUrl: '',
            joinedAt: 'Dec 12',
          },
        ],
        pendingRequests: [],
      },
    ],
    projects: [
      {
        id: 'p-1',
        teamId: 'team-1',
        name: 'Q4 Launch',
        leadName: 'Devon Brooks',
        dueDate: 'Dec 28',
        progress: 80,
        accent: 'primary',
        description: 'Release checklist, docs & QA',
      },
      {
        id: 'p-2',
        teamId: 'team-2',
        name: 'Benchmark Suite',
        leadName: 'Alex Rivera',
        dueDate: 'Jan 15',
        progress: 25,
        accent: 'secondary',
        description: 'Latency profiling',
      },
    ],
    tasks: [
      {
        id: 'tk-1',
        teamId: 'team-1',
        title: 'Finalize "API" contract',
        description: 'Check payload, status codes',
        status: 'in_progress',
        priority: 'High',
        assigneeId: 'm-1',
        assigneeName: 'Devon Brooks',
        assigneeAvatar: '',
        dueDate: 'Dec 20',
        filesCount: 0,
        comments: [],
      },
    ],
    todos: [
      {
        id: 'td-1',
        teamId: 'team-1',
        title: 'Ship release notes, v2',
        notes: 'Line 1\nLine 2',
        completed: true,
        priority: 'Medium',
        dueDate: 'Dec 18',
        assigneeName: 'Sora Chen',
        createdAt: 'Dec 12',
        completedAt: 'Dec 13',
      },
      {
        id: 'td-2',
        teamId: null,
        title: 'Personal desk cleanup',
        notes: '',
        completed: false,
        priority: 'Low',
        dueDate: 'Dec 19',
        assigneeName: 'Devon Brooks',
        createdAt: 'Dec 12',
      },
    ],
  };
}

test('buildBackupData includes all tasks, todos, projects, and members for full workspace', () => {
  const payload = buildBackupData(makeSampleSource(), {
    scope: 'all',
    selection: { tasks: true, projects: true, members: true },
    exportedAt: '2026-12-13T10:00:00.000Z',
  });

  assert.equal(payload.scope, 'all');
  assert.equal(payload.scopeName, 'All Workspace');
  assert.equal(payload.counts.teams, 2);
  assert.equal(payload.counts.members, 3);
  assert.equal(payload.counts.projects, 2);
  assert.equal(payload.counts.boardTasks, 1);
  assert.equal(payload.counts.todoItems, 2);
  assert.equal(payload.counts.totalTasks, 3);
  assert.equal(payload.counts.totalRecords, 8);

  const parsed = JSON.parse(serializeBackupJson(payload));
  assert.equal(parsed.members.length, 3);
  assert.equal(parsed.projects.length, 2);
  assert.equal(parsed.tasks.length, 3);
});

test('buildBackupData filters accurately when scoped to activeTeam', () => {
  const payload = buildBackupData(makeSampleSource(), {
    scope: 'activeTeam',
    selection: { tasks: true, projects: true, members: true },
    exportedAt: '2026-12-13T10:00:00.000Z',
  });

  assert.equal(payload.scope, 'activeTeam');
  assert.equal(payload.scopeName, 'Orbit Works');
  assert.equal(payload.counts.teams, 1);
  assert.equal(payload.counts.members, 2);
  assert.equal(payload.counts.projects, 1);
  assert.equal(payload.counts.totalTasks, 2);
  assert.ok(payload.tasks.every((t) => t.teamId === 'team-1'));
  assert.ok(payload.projects.every((p) => p.teamId === 'team-1'));
});

test('buildBackupData respects category selection toggles', () => {
  const payload = buildBackupData(makeSampleSource(), {
    scope: 'all',
    selection: { tasks: true, projects: false, members: false },
  });

  assert.equal(payload.tasks.length, 3);
  assert.equal(payload.projects.length, 0);
  assert.equal(payload.members.length, 0);
  assert.equal(payload.counts.totalRecords, 3);
});

test('escapeCsvCell handles commas, quotes, and newlines per RFC-4180', () => {
  assert.equal(escapeCsvCell('Simple'), 'Simple');
  assert.equal(escapeCsvCell('Alpha, Beta'), '"Alpha, Beta"');
  assert.equal(escapeCsvCell('Say "Hi"'), '"Say ""Hi"""');
  assert.equal(escapeCsvCell('Line 1\nLine 2'), '"Line 1\nLine 2"');
});

test('serializeBackupCsv outputs unified and individual table CSVs cleanly', () => {
  const payload = buildBackupData(makeSampleSource(), {
    scope: 'activeTeam',
    selection: { tasks: true, projects: true, members: true },
  });

  const unified = serializeBackupCsv(payload, 'all');
  assert.match(unified, /^Record Type,Team,Name \/ Title/);
  assert.ok(unified.includes('"Finalize ""API"" contract"'));
  assert.ok(unified.includes('"Ship release notes, v2"'));
  assert.ok(unified.includes('Project,Orbit Works,Q4 Launch'));
  assert.ok(unified.includes('Member,Orbit Works,Devon Brooks'));

  const membersCsv = serializeBackupCsv(payload, 'members');
  assert.match(membersCsv, /^Member ID,Team,Name,Email,Role,Status,Joined/);
  assert.ok(membersCsv.includes('devon@orbit.dev'));
  assert.ok(!membersCsv.includes('Q4 Launch'));

  const projectsCsv = serializeBackupCsv(payload, 'projects');
  assert.match(projectsCsv, /^Project ID,Team,Project Name,Lead,Due Date,Progress \(%\),Description/);
  assert.ok(projectsCsv.includes('Q4 Launch'));

  const tasksCsv = serializeBackupCsv(payload, 'tasks');
  assert.match(tasksCsv, /^Task ID,Source,Team,Title,Priority,Status,Completed/);
  assert.ok(tasksCsv.includes('Board Task'));
  assert.ok(tasksCsv.includes('To-Do List'));
});

test('buildBackupFilename produces clean dated filenames', () => {
  assert.equal(
    buildBackupFilename('Orbit Works', 'json', 'all', '2026-12-13T10:00:00.000Z'),
    'teamhub-backup-orbit-works-2026-12-13.json'
  );
  assert.equal(
    buildBackupFilename('All Workspace', 'csv', 'members', '2026-12-13T10:00:00.000Z'),
    'teamhub-backup-all-workspace-members-2026-12-13.csv'
  );
});
