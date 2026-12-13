import type {
  ProjectItem,
  TaskItem,
  Team,
  TeamMember,
  TodoItem,
} from '../types/teamhub';

export type ExportScope = 'all' | 'activeTeam';
export type CsvTableKind = 'all' | 'tasks' | 'projects' | 'members';

export interface ExportSelection {
  tasks: boolean;
  projects: boolean;
  members: boolean;
}

export interface ExportSourceData {
  teams: Team[];
  activeTeamId: string | null;
  projects: ProjectItem[];
  tasks: TaskItem[];
  todos: TodoItem[];
}

export interface ExportedMemberRecord {
  teamId: string;
  teamName: string;
  memberId: string;
  name: string;
  email: string;
  role: string;
  status: string;
  joinedAt: string;
}

export interface ExportedProjectRecord {
  id: string;
  teamId: string;
  teamName: string;
  name: string;
  leadName: string;
  dueDate: string;
  progress: number;
  description: string;
}

export interface ExportedTaskRecord {
  id: string;
  source: 'Board Task' | 'To-Do List';
  teamId: string;
  teamName: string;
  title: string;
  status: string;
  completed: boolean;
  priority: string;
  assigneeName: string;
  dueDate: string;
  notes: string;
}

export interface BackupPayload {
  schemaVersion: string;
  exportedAt: string;
  scope: ExportScope;
  scopeName: string;
  selection: ExportSelection;
  counts: {
    teams: number;
    members: number;
    projects: number;
    boardTasks: number;
    todoItems: number;
    totalTasks: number;
    totalRecords: number;
  };
  teams: {
    id: string;
    code: string;
    name: string;
    category: string;
    description: string;
    privacy: string;
    maxMembers: number;
    leadName: string;
    inviteCode: string;
  }[];
  members: ExportedMemberRecord[];
  projects: ExportedProjectRecord[];
  tasks: ExportedTaskRecord[];
}

export function escapeCsvCell(value: unknown): string {
  if (value === null || value === undefined) return '';
  const str = String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildCsvRow(cells: unknown[]): string {
  return cells.map(escapeCsvCell).join(',');
}

export function buildBackupData(
  source: ExportSourceData,
  options: {
    scope: ExportScope;
    selection: ExportSelection;
    exportedAt?: string;
  }
): BackupPayload {
  const { scope, selection } = options;
  const exportedAt = options.exportedAt ?? new Date().toISOString();

  const teamNameById = new Map<string, string>();
  for (const team of source.teams) {
    teamNameById.set(team.id, team.name);
  }

  const activeTeam =
    scope === 'activeTeam' && source.activeTeamId
      ? source.teams.find((t) => t.id === source.activeTeamId) ?? null
      : null;

  const scopedTeams = activeTeam ? [activeTeam] : source.teams;
  const scopedTeamIds = new Set(scopedTeams.map((t) => t.id));

  const scopeName = activeTeam ? activeTeam.name : 'All Workspace';

  const members: ExportedMemberRecord[] = selection.members
    ? scopedTeams.flatMap((team) =>
        team.members.map((member: TeamMember) => ({
          teamId: team.id,
          teamName: team.name,
          memberId: member.id,
          name: member.name,
          email: member.email,
          role: member.role,
          status: member.status,
          joinedAt: member.joinedAt,
        }))
      )
    : [];

  const projects: ExportedProjectRecord[] = selection.projects
    ? source.projects
        .filter((p) => !activeTeam || scopedTeamIds.has(p.teamId))
        .map((p) => ({
          id: p.id,
          teamId: p.teamId,
          teamName: teamNameById.get(p.teamId) ?? 'Personal',
          name: p.name,
          leadName: p.leadName,
          dueDate: p.dueDate,
          progress: p.progress,
          description: p.description,
        }))
    : [];

  const boardTasks: ExportedTaskRecord[] = selection.tasks
    ? source.tasks
        .filter((t) => !activeTeam || scopedTeamIds.has(t.teamId))
        .map((t) => ({
          id: t.id,
          source: 'Board Task',
          teamId: t.teamId,
          teamName: teamNameById.get(t.teamId) ?? 'Personal',
          title: t.title,
          status: t.status,
          completed: t.status === 'completed',
          priority: t.priority,
          assigneeName: t.assigneeName,
          dueDate: t.dueDate,
          notes: t.description,
        }))
    : [];

  const todoItems: ExportedTaskRecord[] = selection.tasks
    ? source.todos
        .filter((td) => {
          if (!activeTeam) return true;
          return td.teamId !== null && scopedTeamIds.has(td.teamId);
        })
        .map((td) => ({
          id: td.id,
          source: 'To-Do List',
          teamId: td.teamId ?? 'personal',
          teamName: td.teamId ? (teamNameById.get(td.teamId) ?? 'Personal') : 'Personal',
          title: td.title,
          status: td.completed ? 'completed' : 'active',
          completed: td.completed,
          priority: td.priority,
          assigneeName: td.assigneeName,
          dueDate: td.dueDate,
          notes: td.notes,
        }))
    : [];

  const tasks = [...boardTasks, ...todoItems];
  const totalRecords = members.length + projects.length + tasks.length;

  return {
    schemaVersion: '1.0',
    exportedAt,
    scope: activeTeam ? 'activeTeam' : 'all',
    scopeName,
    selection: { ...selection },
    counts: {
      teams: scopedTeams.length,
      members: members.length,
      projects: projects.length,
      boardTasks: boardTasks.length,
      todoItems: todoItems.length,
      totalTasks: tasks.length,
      totalRecords,
    },
    teams: scopedTeams.map((t) => ({
      id: t.id,
      code: t.code,
      name: t.name,
      category: t.category,
      description: t.description,
      privacy: t.privacy,
      maxMembers: t.maxMembers,
      leadName: t.leadName,
      inviteCode: t.inviteCode,
    })),
    members,
    projects,
    tasks,
  };
}

export function serializeBackupJson(payload: BackupPayload): string {
  return JSON.stringify(payload, null, 2);
}

export function serializeBackupCsv(
  payload: BackupPayload,
  table: CsvTableKind = 'all'
): string {
  const lines: string[] = [];

  if (table === 'tasks') {
    lines.push(
      buildCsvRow([
        'Task ID',
        'Source',
        'Team',
        'Title',
        'Priority',
        'Status',
        'Completed',
        'Assignee',
        'Due Date',
        'Notes',
      ])
    );
    for (const task of payload.tasks) {
      lines.push(
        buildCsvRow([
          task.id,
          task.source,
          task.teamName,
          task.title,
          task.priority,
          task.status,
          task.completed ? 'Yes' : 'No',
          task.assigneeName,
          task.dueDate,
          task.notes,
        ])
      );
    }
    return lines.join('\r\n');
  }

  if (table === 'projects') {
    lines.push(
      buildCsvRow([
        'Project ID',
        'Team',
        'Project Name',
        'Lead',
        'Due Date',
        'Progress (%)',
        'Description',
      ])
    );
    for (const project of payload.projects) {
      lines.push(
        buildCsvRow([
          project.id,
          project.teamName,
          project.name,
          project.leadName,
          project.dueDate,
          project.progress,
          project.description,
        ])
      );
    }
    return lines.join('\r\n');
  }

  if (table === 'members') {
    lines.push(
      buildCsvRow([
        'Member ID',
        'Team',
        'Name',
        'Email',
        'Role',
        'Status',
        'Joined',
      ])
    );
    for (const member of payload.members) {
      lines.push(
        buildCsvRow([
          member.memberId,
          member.teamName,
          member.name,
          member.email,
          member.role,
          member.status,
          member.joinedAt,
        ])
      );
    }
    return lines.join('\r\n');
  }

  // Unified CSV across selected Tasks, Projects, and Members
  lines.push(
    buildCsvRow([
      'Record Type',
      'Team',
      'Name / Title',
      'Role / Priority',
      'Status / Progress',
      'Owner / Assignee / Email',
      'Due / Joined',
      'Details',
    ])
  );

  for (const task of payload.tasks) {
    lines.push(
      buildCsvRow([
        task.source,
        task.teamName,
        task.title,
        task.priority,
        task.completed ? 'Completed' : task.status,
        task.assigneeName,
        task.dueDate,
        task.notes,
      ])
    );
  }

  for (const project of payload.projects) {
    lines.push(
      buildCsvRow([
        'Project',
        project.teamName,
        project.name,
        'Project',
        `${project.progress}%`,
        project.leadName,
        project.dueDate,
        project.description,
      ])
    );
  }

  for (const member of payload.members) {
    lines.push(
      buildCsvRow([
        'Member',
        member.teamName,
        member.name,
        member.role,
        member.status,
        member.email,
        member.joinedAt,
        '',
      ])
    );
  }

  return lines.join('\r\n');
}

export function slugifyFilenamePart(input: string): string {
  const slug = input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || 'workspace';
}

export function buildBackupFilename(
  scopeName: string,
  format: 'json' | 'csv',
  table: CsvTableKind = 'all',
  dateIso?: string
): string {
  const datePart = (dateIso ?? new Date().toISOString()).slice(0, 10);
  const scopeSlug = slugifyFilenamePart(scopeName);
  const tableSuffix = format === 'csv' && table !== 'all' ? `-${table}` : '';
  return `teamhub-backup-${scopeSlug}${tableSuffix}-${datePart}.${format}`;
}
