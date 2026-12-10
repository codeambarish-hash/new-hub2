import type {
  ActivityItem,
  LocalProfile,
  MemberRole,
  TaskPriority,
  Team,
  TodoItem,
  WorkspaceState,
} from '../types/teamhub';

export function createEmptyProfile(): LocalProfile {
  return {
    displayName: '',
    username: '',
    email: '',
    avatarUrl: '',
  };
}

export function createEmptyWorkspaceState(): WorkspaceState {
  return {
    profile: createEmptyProfile(),
    teams: [],
    activeTeamId: null,
    projects: [],
    tasks: [],
    todos: [],
    files: [],
    expenses: [],
    activities: [],
    notifications: [],
  };
}

export function generateInviteCode(seed?: number): string {
  const value = typeof seed === 'number' ? seed : Math.random();
  return String(Math.floor(100000 + (Math.abs(value) % 1) * 900000)).slice(0, 6);
}

export function generateTeamCode(teamName: string, inviteCode: string): string {
  const slug = (teamName || 'TEAM')
    .replace(/[^A-Za-z0-9]/g, '')
    .toUpperCase()
    .slice(0, 4)
    .padEnd(4, 'X');
  return `TH-${slug}-${inviteCode.slice(0, 4)}`;
}

export function formatTodayLabel(date = new Date()): string {
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export function appendActivity(
  activities: ActivityItem[],
  item: Omit<ActivityItem, 'id' | 'timeAgo'>,
  nowId: string
): ActivityItem[] {
  return [{ ...item, id: nowId, timeAgo: 'Just now' }, ...activities.slice(0, 14)];
}

export interface CreateTeamPayload {
  name: string;
  category: string;
  description: string;
  logoUrl?: string;
  maxMembers: number;
  privacy: 'Private' | 'Public';
  requireApproval: boolean;
  invitees: string[];
  code?: string;
  inviteCode?: string;
}

export function createTeamInState(
  state: WorkspaceState,
  input: CreateTeamPayload,
  now = Date.now()
): { state: WorkspaceState; team: Team } {
  const trimmedName = input.name.trim();
  if (!trimmedName) {
    throw new Error('Team name is required');
  }

  const inviteCode = input.inviteCode || generateInviteCode();
  const code = input.code || generateTeamCode(trimmedName, inviteCode);
  const ownerName = state.profile.displayName.trim() || 'Workspace Owner';
  const ownerEmail = state.profile.email.trim();
  const teamId = `team-${now}`;
  const joinedAt = formatTodayLabel();

  const members = [
    {
      id: `owner-${now}`,
      name: ownerName,
      email: ownerEmail,
      role: 'Team Owner' as MemberRole,
      status: 'Online' as const,
      avatarUrl: state.profile.avatarUrl,
      joinedAt,
    },
    ...input.invitees
      .map((raw) => raw.trim())
      .filter(Boolean)
      .map((entry, idx) => {
        const isEmail = entry.includes('@');
        const derivedName = isEmail
          ? entry
              .split('@')[0]
              .replace(/[._-]/g, ' ')
              .replace(/\b\w/g, (c) => c.toUpperCase())
          : entry;
        return {
          id: `mem-${now}-${idx}`,
          name: derivedName,
          email: isEmail ? entry : '',
          role: 'Member' as MemberRole,
          status: 'Online' as const,
          avatarUrl: '',
          joinedAt,
        };
      }),
  ];

  const newTeam: Team = {
    id: teamId,
    code,
    inviteCode,
    name: trimmedName,
    category: input.category || 'General Team',
    description: input.description.trim(),
    logoUrl: input.logoUrl || '',
    maxMembers: Math.max(2, Math.min(200, input.maxMembers || 10)),
    privacy: input.privacy || 'Private',
    requireApproval: Boolean(input.requireApproval),
    myRole: 'Team Owner',
    leadName: ownerName,
    progress: 0,
    members,
    pendingRequests: [],
  };

  return {
    team: newTeam,
    state: {
      ...state,
      teams: [newTeam, ...state.teams],
      activeTeamId: newTeam.id,
      activities: appendActivity(
        state.activities,
        {
          icon: 'groups',
          iconTone: 'primary',
          actor: ownerName,
          action: 'created team',
          target: newTeam.name,
        },
        `act-${now}`
      ),
    },
  };
}

export function deleteTeamInState(state: WorkspaceState, teamId: string): WorkspaceState {
  const remainingTeams = state.teams.filter((t) => t.id !== teamId);
  const nextActiveId =
    state.activeTeamId === teamId ? (remainingTeams[0]?.id ?? null) : state.activeTeamId;

  return {
    ...state,
    teams: remainingTeams,
    activeTeamId: nextActiveId,
    projects: state.projects.filter((p) => p.teamId !== teamId),
    tasks: state.tasks.filter((t) => t.teamId !== teamId),
    todos: state.todos.map((td) => (td.teamId === teamId ? { ...td, teamId: null } : td)),
    files: state.files.filter((f) => f.teamId !== teamId),
    expenses: state.expenses.filter((e) => e.teamId !== teamId),
  };
}

export interface AddTodoPayload {
  title: string;
  notes?: string;
  priority?: TaskPriority;
  dueDate?: string;
  assigneeName?: string;
  teamId?: string | null;
}

export function addTodoInState(
  state: WorkspaceState,
  input: AddTodoPayload,
  now = Date.now()
): { state: WorkspaceState; todo: TodoItem } {
  const trimmedTitle = input.title.trim();
  if (!trimmedTitle) {
    throw new Error('Task title is required');
  }

  const actor = state.profile.displayName.trim() || 'You';
  const todo: TodoItem = {
    id: `todo-${now}`,
    teamId: input.teamId !== undefined ? input.teamId : state.activeTeamId,
    title: trimmedTitle,
    notes: (input.notes || '').trim(),
    completed: false,
    priority: input.priority || 'Medium',
    dueDate: (input.dueDate || '').trim(),
    assigneeName: (input.assigneeName || '').trim(),
    createdAt: formatTodayLabel(),
  };

  return {
    todo,
    state: {
      ...state,
      todos: [todo, ...state.todos],
      activities: appendActivity(
        state.activities,
        {
          icon: 'edit_note',
          iconTone: 'primary',
          actor,
          action: 'wrote task',
          target: todo.title,
        },
        `act-${now}`
      ),
    },
  };
}

export function updateTodoInState(
  state: WorkspaceState,
  todoId: string,
  patch: Partial<Pick<TodoItem, 'title' | 'notes' | 'priority' | 'dueDate' | 'assigneeName'>>
): WorkspaceState {
  return {
    ...state,
    todos: state.todos.map((item) => {
      if (item.id !== todoId) return item;
      const nextTitle = patch.title !== undefined ? patch.title.trim() || item.title : item.title;
      return {
        ...item,
        ...patch,
        title: nextTitle,
        notes: patch.notes !== undefined ? patch.notes.trim() : item.notes,
        dueDate: patch.dueDate !== undefined ? patch.dueDate.trim() : item.dueDate,
        assigneeName:
          patch.assigneeName !== undefined ? patch.assigneeName.trim() : item.assigneeName,
      };
    }),
  };
}

export function toggleTodoInState(
  state: WorkspaceState,
  todoId: string,
  now = Date.now()
): WorkspaceState {
  const target = state.todos.find((t) => t.id === todoId);
  if (!target) return state;

  const nextCompleted = !target.completed;
  const actor = state.profile.displayName.trim() || 'You';

  return {
    ...state,
    todos: state.todos.map((item) =>
      item.id === todoId
        ? {
            ...item,
            completed: nextCompleted,
            completedAt: nextCompleted ? formatTodayLabel() : undefined,
          }
        : item
    ),
    activities: nextCompleted
      ? appendActivity(
          state.activities,
          {
            icon: 'check_circle',
            iconTone: 'success',
            actor,
            action: 'completed',
            target: target.title,
          },
          `act-${now}`
        )
      : state.activities,
  };
}

export function deleteTodoInState(state: WorkspaceState, todoId: string): WorkspaceState {
  return {
    ...state,
    todos: state.todos.filter((t) => t.id !== todoId),
  };
}

export function computeTodoStats(todos: TodoItem[]) {
  const total = todos.length;
  const completed = todos.filter((t) => t.completed).length;
  const remaining = total - completed;
  const completionPct = total > 0 ? Math.round((completed / total) * 100) : 0;
  return { total, completed, remaining, completionPct };
}

export function addMemberToTeam(
  state: WorkspaceState,
  teamId: string,
  input: { name: string; email?: string; role: MemberRole },
  now = Date.now()
): WorkspaceState {
  const cleanName = input.name.trim();
  const cleanEmail = (input.email || '').trim();
  if (!cleanName && !cleanEmail) return state;

  const derivedName =
    cleanName ||
    cleanEmail
      .split('@')[0]
      .replace(/[._-]/g, ' ')
      .replace(/\b\w/g, (c) => c.toUpperCase());

  const actor = state.profile.displayName.trim() || 'Workspace Owner';

  return {
    ...state,
    teams: state.teams.map((t) =>
      t.id === teamId
        ? {
            ...t,
            members: [
              ...t.members,
              {
                id: `mem-${now}`,
                name: derivedName,
                email: cleanEmail,
                role: input.role,
                status: 'Online',
                avatarUrl: '',
                joinedAt: formatTodayLabel(),
              },
            ],
          }
        : t
    ),
    activities: appendActivity(
      state.activities,
      {
        icon: 'person_add',
        iconTone: 'primary',
        actor,
        action: 'added member',
        target: derivedName,
      },
      `act-${now}`
    ),
  };
}
