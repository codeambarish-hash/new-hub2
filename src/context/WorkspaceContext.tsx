import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import type {
  ActivityItem,
  AppRoute,
  ExpenseItem,
  LocalProfile,
  MemberRole,
  NotificationItem,
  ProjectItem,
  SharedFileItem,
  TaskItem,
  TaskPriority,
  TaskStatus,
  Team,
  TodoItem,
  WorkspaceState,
} from '../types/teamhub';
import {
  addMemberToTeam,
  addTodoInState,
  appendActivity,
  createEmptyWorkspaceState,
  createTeamInState,
  deleteTeamInState,
  deleteTodoInState,
  formatTodayLabel,
  generateInviteCode,
  toggleTodoInState,
  updateTodoInState,
  type AddTodoPayload,
  type CreateTeamPayload,
} from '../utils/workspaceLogic';

const STORAGE_KEY = 'teamhub_workspace_v2';

function normalizePriority(value: unknown): TaskPriority {
  return value === 'High' || value === 'Medium' || value === 'Low' ? value : 'Medium';
}

function loadInitialState(): WorkspaceState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<WorkspaceState>;
      const empty = createEmptyWorkspaceState();
      const teams: Team[] = Array.isArray(parsed.teams)
        ? parsed.teams.map((t) => ({
            ...t,
            members: Array.isArray(t.members) ? t.members : [],
            pendingRequests: Array.isArray(t.pendingRequests) ? t.pendingRequests : [],
          }))
        : [];
      const activeTeamId =
        parsed.activeTeamId && teams.some((t) => t.id === parsed.activeTeamId)
          ? parsed.activeTeamId
          : (teams[0]?.id ?? null);
      const tasks: TaskItem[] = Array.isArray(parsed.tasks)
        ? parsed.tasks.map((task) => ({
            ...task,
            priority: normalizePriority(task.priority),
            comments: Array.isArray(task.comments) ? task.comments : [],
          }))
        : [];
      const todos: TodoItem[] = Array.isArray(parsed.todos)
        ? parsed.todos.map((todo) => ({
            ...todo,
            notes: typeof todo.notes === 'string' ? todo.notes : '',
            completed: Boolean(todo.completed),
            priority: normalizePriority(todo.priority),
            dueDate: typeof todo.dueDate === 'string' ? todo.dueDate : '',
            assigneeName: typeof todo.assigneeName === 'string' ? todo.assigneeName : '',
            createdAt: typeof todo.createdAt === 'string' ? todo.createdAt : '',
          }))
        : [];
      return {
        profile: parsed.profile ? { ...empty.profile, ...parsed.profile } : empty.profile,
        teams,
        activeTeamId,
        projects: Array.isArray(parsed.projects) ? parsed.projects : [],
        tasks,
        todos,
        files: Array.isArray(parsed.files) ? parsed.files : [],
        expenses: Array.isArray(parsed.expenses) ? parsed.expenses : [],
        activities: Array.isArray(parsed.activities) ? parsed.activities : [],
        notifications: Array.isArray(parsed.notifications) ? parsed.notifications : [],
      };
    }
  } catch {
    // ignore storage errors
  }
  return createEmptyWorkspaceState();
}

const VALID_ROUTES: AppRoute[] = [
  'welcome',
  'create-team',
  'join-team',
  'dashboard',
  'todo',
  'activity',
  'team-workspace',
  'projects',
  'tasks',
  'members',
  'files',
  'expenses',
  'notifications',
  'settings',
];

function getInitialRoute(): AppRoute {
  const params = new URLSearchParams(window.location.search);
  if (params.get('autostart') === '1') {
    return 'dashboard';
  }
  const hash = window.location.hash.replace(/^#\/?/, '') as AppRoute;
  if (VALID_ROUTES.includes(hash)) return hash;
  return 'welcome';
}

interface WorkspaceContextValue {
  route: AppRoute;
  navigate: (next: AppRoute) => void;
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  profile: LocalProfile;
  updateProfile: (next: Partial<LocalProfile>) => void;
  teams: Team[];
  activeTeam: Team | null;
  setActiveTeamId: (teamId: string) => void;
  createTeam: (input: CreateTeamPayload) => Team;
  deleteTeam: (teamId: string) => void;
  joinTeamByCode: (inviteCode: string, asRequest?: boolean) => { ok: boolean; team?: Team; message: string };
  updateTeamSettings: (
    teamId: string,
    patch: Partial<Pick<Team, 'name' | 'description' | 'maxMembers' | 'privacy' | 'requireApproval'>>
  ) => void;
  rotateInviteCode: (teamId: string) => string;
  addMember: (teamId: string, input: { name: string; email?: string; role: MemberRole }) => void;
  updateMemberRole: (teamId: string, memberId: string, role: MemberRole) => void;
  removeMember: (teamId: string, memberId: string) => void;
  approveJoinRequest: (teamId: string, requestId: string) => void;
  declineJoinRequest: (teamId: string, requestId: string) => void;
  projects: ProjectItem[];
  createProject: (input: {
    teamId: string;
    name: string;
    leadName: string;
    dueDate: string;
    description: string;
  }) => void;
  updateProjectProgress: (projectId: string, progress: number) => void;
  deleteProject: (projectId: string) => void;
  tasks: TaskItem[];
  createTask: (input: {
    teamId: string;
    title: string;
    description: string;
    assigneeName: string;
    priority: TaskPriority;
    dueDate?: string;
    status?: TaskStatus;
  }) => void;
  moveTaskStatus: (taskId: string, status: TaskStatus) => void;
  addTaskComment: (taskId: string, text: string) => void;
  deleteTask: (taskId: string) => void;
  todos: TodoItem[];
  addTodo: (input: AddTodoPayload) => TodoItem;
  updateTodo: (
    todoId: string,
    patch: Partial<Pick<TodoItem, 'title' | 'notes' | 'priority' | 'dueDate' | 'assigneeName'>>
  ) => void;
  toggleTodo: (todoId: string) => void;
  deleteTodo: (todoId: string) => void;
  clearCompletedTodos: () => void;
  files: SharedFileItem[];
  addSharedFile: (input: {
    teamId: string;
    name: string;
    size: string;
    type: SharedFileItem['type'];
    previewUrl?: string;
  }) => void;
  deleteSharedFile: (fileId: string) => void;
  expenses: ExpenseItem[];
  addExpense: (input: {
    teamId: string;
    title: string;
    category: string;
    amount: number;
    paidBy: string;
  }) => void;
  toggleExpenseStatus: (expenseId: string) => void;
  deleteExpense: (expenseId: string) => void;
  activities: ActivityItem[];
  clearActivities: () => void;
  notifications: NotificationItem[];
  unreadNotificationsCount: number;
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;
  clearAllData: () => void;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export const WorkspaceProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<WorkspaceState>(loadInitialState);
  const [route, setRoute] = useState<AppRoute>(getInitialRoute);
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // ignore storage quota errors
    }
  }, [state]);

  useEffect(() => {
    const onHashChange = () => {
      const next = window.location.hash.replace(/^#\/?/, '') as AppRoute;
      if (VALID_ROUTES.includes(next)) {
        setRoute(next);
      }
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const navigate = (next: AppRoute) => {
    setRoute(next);
    if (window.location.hash !== `#/${next}`) {
      window.location.hash = `#/${next}`;
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const activeTeam = useMemo(
    () => state.teams.find((t) => t.id === state.activeTeamId) || state.teams[0] || null,
    [state.teams, state.activeTeamId]
  );

  const updateProfile = (next: Partial<LocalProfile>) => {
    setState((prev) => {
      const updatedProfile = { ...prev.profile, ...next };
      const oldName = prev.profile.displayName.trim();
      const updatedTeams = prev.teams.map((team) => ({
        ...team,
        leadName:
          team.leadName === oldName || team.leadName === 'Workspace Owner'
            ? updatedProfile.displayName.trim() || team.leadName
            : team.leadName,
        members: team.members.map((m) =>
          m.role === 'Team Owner'
            ? {
                ...m,
                name: updatedProfile.displayName.trim() || m.name,
                email: updatedProfile.email.trim() || m.email,
                avatarUrl: updatedProfile.avatarUrl,
              }
            : m
        ),
      }));
      return { ...prev, profile: updatedProfile, teams: updatedTeams };
    });
  };

  const setActiveTeamId = (teamId: string) => {
    setState((prev) => ({ ...prev, activeTeamId: teamId }));
  };

  const createTeam = (input: CreateTeamPayload): Team => {
    const now = Date.now();
    const { state: nextState, team } = createTeamInState(state, input, now);
    setState(nextState);
    return team;
  };

  const deleteTeam = (teamId: string) => {
    setState((prev) => deleteTeamInState(prev, teamId));
  };

  const joinTeamByCode = (inviteCode: string, asRequest = false) => {
    const clean = inviteCode.trim();
    const match = state.teams.find(
      (t) =>
        t.inviteCode === clean ||
        t.code.toLowerCase() === clean.toLowerCase() ||
        (clean.length >= 6 && clean.includes(t.inviteCode))
    );

    if (!match) {
      return {
        ok: false,
        message: 'No team found for that invitation code. Create a team first or verify the 6-digit code.',
      };
    }

    const actorName = state.profile.displayName.trim() || 'Team Member';
    const actorEmail = state.profile.email.trim();

    if (asRequest) {
      setState((prev) => ({
        ...prev,
        teams: prev.teams.map((t) =>
          t.id === match.id
            ? {
                ...t,
                pendingRequests: [
                  ...t.pendingRequests,
                  {
                    id: `req-${Date.now()}`,
                    name: actorName,
                    email: actorEmail,
                    requestedAt: 'Just now',
                    avatarUrl: prev.profile.avatarUrl,
                  },
                ],
              }
            : t
        ),
      }));
      return {
        ok: true,
        team: match,
        message: `Access request submitted for ${match.name}.`,
      };
    }

    setState((prev) => ({
      ...prev,
      activeTeamId: match.id,
      activities: appendActivity(
        prev.activities,
        {
          icon: 'groups',
          iconTone: 'success',
          category: 'members',
          teamId: match.id,
          teamName: match.name,
          actor: actorName,
          action: 'joined workspace',
          target: match.name,
        },
        `act-${Date.now()}`
      ),
    }));

    return { ok: true, team: match, message: `Joined ${match.name}` };
  };

  const updateTeamSettings = (
    teamId: string,
    patch: Partial<Pick<Team, 'name' | 'description' | 'maxMembers' | 'privacy' | 'requireApproval'>>
  ) => {
    setState((prev) => ({
      ...prev,
      teams: prev.teams.map((t) => (t.id === teamId ? { ...t, ...patch } : t)),
    }));
  };

  const rotateInviteCode = (teamId: string) => {
    const nextCode = generateInviteCode();
    setState((prev) => ({
      ...prev,
      teams: prev.teams.map((t) => (t.id === teamId ? { ...t, inviteCode: nextCode } : t)),
    }));
    return nextCode;
  };

  const addMember = (teamId: string, input: { name: string; email?: string; role: MemberRole }) => {
    setState((prev) => addMemberToTeam(prev, teamId, input, Date.now()));
  };

  const updateMemberRole = (teamId: string, memberId: string, role: MemberRole) => {
    const now = Date.now();
    setState((prev) => {
      const team = prev.teams.find((t) => t.id === teamId);
      const member = team?.members.find((m) => m.id === memberId);
      const actor = prev.profile.displayName.trim() || 'Workspace Owner';
      return {
        ...prev,
        teams: prev.teams.map((t) =>
          t.id === teamId
            ? {
                ...t,
                members: t.members.map((m) => (m.id === memberId ? { ...m, role } : m)),
              }
            : t
        ),
        activities: member
          ? appendActivity(
              prev.activities,
              {
                icon: 'badge',
                iconTone: 'tertiary',
                category: 'members',
                teamId,
                teamName: team?.name,
                actor,
                action: 'updated role for',
                target: member.name,
                detail: `Role changed to ${role}`,
              },
              `act-${now}`,
              now
            )
          : prev.activities,
      };
    });
  };

  const removeMember = (teamId: string, memberId: string) => {
    const now = Date.now();
    setState((prev) => {
      const team = prev.teams.find((t) => t.id === teamId);
      const member = team?.members.find((m) => m.id === memberId);
      const actor = prev.profile.displayName.trim() || 'Workspace Owner';
      return {
        ...prev,
        teams: prev.teams.map((t) =>
          t.id === teamId ? { ...t, members: t.members.filter((m) => m.id !== memberId) } : t
        ),
        activities: member
          ? appendActivity(
              prev.activities,
              {
                icon: 'person_remove',
                iconTone: 'warning',
                category: 'members',
                teamId,
                teamName: team?.name,
                actor,
                action: 'removed member',
                target: member.name,
                detail: `Former role: ${member.role}`,
              },
              `act-${now}`,
              now
            )
          : prev.activities,
      };
    });
  };

  const approveJoinRequest = (teamId: string, requestId: string) => {
    const now = Date.now();
    setState((prev) => {
      const team = prev.teams.find((t) => t.id === teamId);
      const req = team?.pendingRequests.find((r) => r.id === requestId);
      if (!req) return prev;
      const actor = prev.profile.displayName.trim() || 'Workspace Owner';
      return {
        ...prev,
        teams: prev.teams.map((t) => {
          if (t.id !== teamId) return t;
          return {
            ...t,
            pendingRequests: t.pendingRequests.filter((r) => r.id !== requestId),
            members: [
              ...t.members,
              {
                id: `mem-${now}`,
                name: req.name,
                email: req.email,
                role: 'Member',
                status: 'Online',
                avatarUrl: req.avatarUrl,
                joinedAt: formatTodayLabel(),
              },
            ],
          };
        }),
        activities: appendActivity(
          prev.activities,
          {
            icon: 'how_to_reg',
            iconTone: 'success',
            category: 'members',
            teamId,
            teamName: team?.name,
            actor,
            action: 'approved join request for',
            target: req.name,
            detail: 'Joined as Member',
          },
          `act-${now}`,
          now
        ),
      };
    });
  };

  const declineJoinRequest = (teamId: string, requestId: string) => {
    setState((prev) => ({
      ...prev,
      teams: prev.teams.map((t) =>
        t.id === teamId
          ? { ...t, pendingRequests: t.pendingRequests.filter((r) => r.id !== requestId) }
          : t
      ),
    }));
  };

  const createProject = (input: {
    teamId: string;
    name: string;
    leadName: string;
    dueDate: string;
    description: string;
  }) => {
    const now = Date.now();
    const newProj: ProjectItem = {
      id: `proj-${now}`,
      teamId: input.teamId,
      name: input.name.trim(),
      leadName: input.leadName.trim() || state.profile.displayName || 'Unassigned',
      dueDate: input.dueDate.trim() || 'No due date',
      progress: 0,
      accent: 'primary',
      description: input.description.trim(),
    };
    setState((prev) => ({
      ...prev,
      projects: [newProj, ...prev.projects],
      activities: appendActivity(
        prev.activities,
        {
          icon: 'folder_open',
          iconTone: 'primary',
          category: 'projects',
          teamId: input.teamId,
          teamName: prev.teams.find((t) => t.id === input.teamId)?.name,
          actor: prev.profile.displayName.trim() || 'You',
          action: 'created project',
          target: newProj.name,
          detail: `Lead: ${newProj.leadName} · Target: ${newProj.dueDate}`,
        },
        `act-${now}`,
        now
      ),
    }));
  };

  const updateProjectProgress = (projectId: string, progress: number) => {
    const now = Date.now();
    setState((prev) => {
      const clamped = Math.max(0, Math.min(100, progress));
      const targetProj = prev.projects.find((p) => p.id === projectId);
      const justFinished = Boolean(targetProj && targetProj.progress < 100 && clamped === 100);
      return {
        ...prev,
        projects: prev.projects.map((p) => (p.id === projectId ? { ...p, progress: clamped } : p)),
        activities:
          justFinished && targetProj
            ? appendActivity(
                prev.activities,
                {
                  icon: 'flag',
                  iconTone: 'success',
                  category: 'projects',
                  teamId: targetProj.teamId,
                  teamName: prev.teams.find((t) => t.id === targetProj.teamId)?.name,
                  actor: prev.profile.displayName.trim() || 'You',
                  action: 'completed project',
                  target: targetProj.name,
                  detail: 'Reached 100% progress',
                },
                `act-${now}`,
                now
              )
            : prev.activities,
      };
    });
  };

  const deleteProject = (projectId: string) => {
    const now = Date.now();
    setState((prev) => {
      const targetProj = prev.projects.find((p) => p.id === projectId);
      return {
        ...prev,
        projects: prev.projects.filter((p) => p.id !== projectId),
        activities: targetProj
          ? appendActivity(
              prev.activities,
              {
                icon: 'delete',
                iconTone: 'warning',
                category: 'projects',
                teamId: targetProj.teamId,
                teamName: prev.teams.find((t) => t.id === targetProj.teamId)?.name,
                actor: prev.profile.displayName.trim() || 'You',
                action: 'removed project',
                target: targetProj.name,
              },
              `act-${now}`,
              now
            )
          : prev.activities,
      };
    });
  };

  const createTask = (input: {
    teamId: string;
    title: string;
    description: string;
    assigneeName: string;
    priority: TaskPriority;
    dueDate?: string;
    status?: TaskStatus;
  }) => {
    const now = Date.now();
    const newTask: TaskItem = {
      id: `task-${now}`,
      teamId: input.teamId,
      title: input.title.trim(),
      description: input.description.trim(),
      status: input.status || 'todo',
      priority: input.priority,
      assigneeId: `assignee-${now}`,
      assigneeName: input.assigneeName.trim() || state.profile.displayName || 'Unassigned',
      assigneeAvatar: '',
      dueDate: (input.dueDate || '').trim() || 'No date',
      filesCount: 0,
      comments: [],
    };
    setState((prev) => ({
      ...prev,
      tasks: [newTask, ...prev.tasks],
      activities: appendActivity(
        prev.activities,
        {
          icon: 'add_task',
          iconTone: 'primary',
          category: 'tasks',
          teamId: input.teamId,
          teamName: prev.teams.find((t) => t.id === input.teamId)?.name,
          actor: prev.profile.displayName.trim() || 'You',
          action: 'created board task',
          target: newTask.title,
          detail: `${newTask.priority} priority · Assigned to ${newTask.assigneeName}`,
        },
        `act-${now}`,
        now
      ),
    }));
  };

  const moveTaskStatus = (taskId: string, status: TaskStatus) => {
    const now = Date.now();
    setState((prev) => {
      const targetTask = prev.tasks.find((t) => t.id === taskId);
      const nextTasks = prev.tasks.map((t) =>
        t.id === taskId
          ? { ...t, status, progress: status === 'in_progress' ? t.progress || 50 : t.progress }
          : t
      );
      const nextActivities =
        status === 'completed' && targetTask && targetTask.status !== 'completed'
          ? appendActivity(
              prev.activities,
              {
                icon: 'task_alt',
                iconTone: 'success',
                category: 'tasks',
                teamId: targetTask.teamId,
                teamName: prev.teams.find((t) => t.id === targetTask.teamId)?.name,
                actor: prev.profile.displayName.trim() || 'You',
                action: 'completed task',
                target: targetTask.title,
                detail: `${targetTask.priority} priority · Task Board`,
              },
              `act-${now}`,
              now
            )
          : prev.activities;
      return { ...prev, tasks: nextTasks, activities: nextActivities };
    });
  };

  const addTaskComment = (taskId: string, text: string) => {
    const clean = text.trim();
    if (!clean) return;
    setState((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) =>
        t.id === taskId
          ? {
              ...t,
              comments: [
                ...t.comments,
                {
                  id: `tc-${Date.now()}`,
                  authorName: prev.profile.displayName.trim() || 'You',
                  authorAvatar: prev.profile.avatarUrl,
                  text: clean,
                  createdAt: 'Just now',
                },
              ],
            }
          : t
      ),
    }));
  };

  const deleteTask = (taskId: string) => {
    setState((prev) => ({
      ...prev,
      tasks: prev.tasks.filter((t) => t.id !== taskId),
    }));
  };

  const addTodo = (input: AddTodoPayload): TodoItem => {
    const now = Date.now();
    const { state: nextState, todo } = addTodoInState(state, input, now);
    setState(nextState);
    return todo;
  };

  const updateTodo = (
    todoId: string,
    patch: Partial<Pick<TodoItem, 'title' | 'notes' | 'priority' | 'dueDate' | 'assigneeName'>>
  ) => {
    setState((prev) => updateTodoInState(prev, todoId, patch));
  };

  const toggleTodo = (todoId: string) => {
    setState((prev) => toggleTodoInState(prev, todoId, Date.now()));
  };

  const deleteTodo = (todoId: string) => {
    setState((prev) => deleteTodoInState(prev, todoId));
  };

  const clearCompletedTodos = () => {
    setState((prev) => ({
      ...prev,
      todos: prev.todos.filter((t) => !t.completed),
    }));
  };

  const addSharedFile = (input: {
    teamId: string;
    name: string;
    size: string;
    type: SharedFileItem['type'];
    previewUrl?: string;
  }) => {
    const now = Date.now();
    const file: SharedFileItem = {
      id: `file-${now}`,
      teamId: input.teamId,
      name: input.name,
      size: input.size,
      type: input.type,
      uploadedBy: state.profile.displayName.trim() || 'You',
      uploadedAt: formatTodayLabel(),
      previewUrl: input.previewUrl,
    };
    setState((prev) => ({
      ...prev,
      files: [file, ...prev.files],
      activities: appendActivity(
        prev.activities,
        {
          icon: 'upload_file',
          iconTone: 'tertiary',
          category: 'workspace',
          teamId: input.teamId,
          teamName: prev.teams.find((t) => t.id === input.teamId)?.name,
          actor: prev.profile.displayName.trim() || 'You',
          action: 'uploaded file',
          target: file.name,
          detail: `${file.type} · ${file.size}`,
        },
        `act-${now}`,
        now
      ),
    }));
  };

  const deleteSharedFile = (fileId: string) => {
    setState((prev) => ({
      ...prev,
      files: prev.files.filter((f) => f.id !== fileId),
    }));
  };

  const addExpense = (input: {
    teamId: string;
    title: string;
    category: string;
    amount: number;
    paidBy: string;
  }) => {
    const exp: ExpenseItem = {
      id: `exp-${Date.now()}`,
      teamId: input.teamId,
      title: input.title.trim(),
      category: input.category,
      amount: input.amount,
      paidBy: input.paidBy.trim() || state.profile.displayName || 'You',
      date: formatTodayLabel(),
      status: 'Pending Split',
    };
    setState((prev) => ({
      ...prev,
      expenses: [exp, ...prev.expenses],
    }));
  };

  const toggleExpenseStatus = (expenseId: string) => {
    setState((prev) => ({
      ...prev,
      expenses: prev.expenses.map((e) =>
        e.id === expenseId
          ? { ...e, status: e.status === 'Settled' ? 'Pending Split' : 'Settled' }
          : e
      ),
    }));
  };

  const deleteExpense = (expenseId: string) => {
    setState((prev) => ({
      ...prev,
      expenses: prev.expenses.filter((e) => e.id !== expenseId),
    }));
  };

  const markNotificationRead = (id: string) => {
    setState((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) => (n.id === id ? { ...n, unread: false } : n)),
    }));
  };

  const markAllNotificationsRead = () => {
    setState((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) => ({ ...n, unread: false })),
    }));
  };

  const clearActivities = () => {
    setState((prev) => ({ ...prev, activities: [] }));
  };

  const clearAllData = () => {
    setState(createEmptyWorkspaceState());
  };

  const unreadNotificationsCount = useMemo(
    () => state.notifications.filter((n) => n.unread).length,
    [state.notifications]
  );

  return (
    <WorkspaceContext.Provider
      value={{
        route,
        navigate,
        searchQuery,
        setSearchQuery,
        profile: state.profile,
        updateProfile,
        teams: state.teams,
        activeTeam,
        setActiveTeamId,
        createTeam,
        deleteTeam,
        joinTeamByCode,
        updateTeamSettings,
        rotateInviteCode,
        addMember,
        updateMemberRole,
        removeMember,
        approveJoinRequest,
        declineJoinRequest,
        projects: state.projects,
        createProject,
        updateProjectProgress,
        deleteProject,
        tasks: state.tasks,
        createTask,
        moveTaskStatus,
        addTaskComment,
        deleteTask,
        todos: state.todos,
        addTodo,
        updateTodo,
        toggleTodo,
        deleteTodo,
        clearCompletedTodos,
        files: state.files,
        addSharedFile,
        deleteSharedFile,
        expenses: state.expenses,
        addExpense,
        toggleExpenseStatus,
        deleteExpense,
        activities: state.activities,
        clearActivities,
        notifications: state.notifications,
        unreadNotificationsCount,
        markNotificationRead,
        markAllNotificationsRead,
        clearAllData,
      }}
    >
      {children}
    </WorkspaceContext.Provider>
  );
};

export function useWorkspace() {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) throw new Error('useWorkspace must be used inside WorkspaceProvider');
  return ctx;
}
