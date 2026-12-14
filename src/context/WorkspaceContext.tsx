import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type {
  ActivityItem,
  AppRoute,
  ChatMessage,
  EncryptedEnvelope,
  ExpenseItem,
  LocalProfile,
  MeetingScheduleItem,
  MemberRole,
  NotificationItem,
  ProjectItem,
  PublicTeamPreview,
  SharedFileItem,
  SyncConflictInfo,
  TaskItem,
  TaskPriority,
  TaskStatus,
  Team,
  TeamAnnouncement,
  TeamInvitation,
  TodoItem,
  WorkspaceState,
  WrappedVaultKey,
} from '../types/teamhub';
import {
  ApiError,
  clearAllMemoryTokens,
  clearMemoryTeamToken,
  setMemoryTeamToken,
  teamHubApi,
  type TeamSnapshotPayload,
} from '../utils/apiClient';
import {
  clearTeamSnapshotCache,
  deleteTeamSnapshotCache,
  loadAllTeamSnapshotCaches,
  saveTeamSnapshotCache,
} from '../utils/indexedDbCache';
import {
  decryptVaultText,
  encryptVaultText,
  generateTeamVaultKey,
  rotateTeamVaultKey as rotateCryptoVaultKey,
  unwrapTeamVaultKey,
  wrapTeamVaultKey,
} from '../utils/vaultCrypto';
import {
  addTodoInState,
  createEmptyWorkspaceState,
  deleteTodoInState,
  toggleTodoInState,
  updateTodoInState,
  type AddTodoPayload,
} from '../utils/workspaceLogic';

const THEME_PREF_KEY = 'teamhub_theme';
const PROFILE_PREF_KEY = 'teamhub_profile_pref';
const ACTIVE_TEAM_PREF_KEY = 'teamhub_active_team_id';
const PERSONAL_TODOS_KEY = 'teamhub_personal_todos';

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
  'chat',
  'meetings',
  'files',
  'expenses',
  'notifications',
  'settings',
];

function getInitialTheme(): 'light' | 'dark' {
  try {
    const stored = localStorage.getItem(THEME_PREF_KEY);
    if (stored === 'dark' || stored === 'light') return stored;
  } catch {
    // ignore storage errors
  }
  return 'light';
}

function loadProfilePref(): LocalProfile {
  try {
    const raw = localStorage.getItem(PROFILE_PREF_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<LocalProfile>;
      return {
        displayName: typeof parsed.displayName === 'string' ? parsed.displayName : '',
        username: typeof parsed.username === 'string' ? parsed.username : '',
        email: typeof parsed.email === 'string' ? parsed.email : '',
        avatarUrl: typeof parsed.avatarUrl === 'string' ? parsed.avatarUrl : '',
      };
    }
  } catch {
    // ignore
  }
  return { displayName: '', username: '', email: '', avatarUrl: '' };
}

function loadPersonalTodos(): TodoItem[] {
  try {
    const raw = localStorage.getItem(PERSONAL_TODOS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // ignore
  }
  return [];
}

function getInitialRoute(): AppRoute {
  const hash = window.location.hash.replace(/^#\/?/, '') as AppRoute;
  const params = new URLSearchParams(window.location.search);
  if (VALID_ROUTES.includes(hash) && hash !== 'welcome' && hash !== 'join-team') {
    return hash;
  }
  if (params.get('join')) {
    return 'join-team';
  }
  if (params.get('autostart') === '1') {
    return 'dashboard';
  }
  if (VALID_ROUTES.includes(hash)) return hash;
  return 'welcome';
}

function mergeSnapshotsIntoState(
  prev: WorkspaceState,
  snapshots: TeamSnapshotPayload[],
  preferredActiveId?: string | null
): WorkspaceState {
  const teams = snapshots.map((s) => s.team);
  const personalTodos = prev.todos.filter((t) => !t.teamId);

  const projects: ProjectItem[] = [];
  const tasks: TaskItem[] = [];
  const todos: TodoItem[] = [...personalTodos];
  const announcements: TeamAnnouncement[] = [];
  const chatMessages: ChatMessage[] = [];
  const meetings: MeetingScheduleItem[] = [];
  const files: SharedFileItem[] = [];
  const expenses: ExpenseItem[] = [];
  const activities: ActivityItem[] = [];
  const notifications: NotificationItem[] = [];

  for (const snap of snapshots) {
    projects.push(...(snap.projects || []));
    tasks.push(...(snap.tasks || []));
    todos.push(...(snap.todos || []));
    announcements.push(...(snap.announcements || []));
    chatMessages.push(...(snap.chatMessages || []));
    meetings.push(...(snap.meetings || []));
    files.push(...(snap.files || []));
    expenses.push(...(snap.expenses || []));
    activities.push(...(snap.activities || []));
    notifications.push(...(snap.notifications || []));
  }

  activities.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
  chatMessages.sort((a, b) => a.timestamp - b.timestamp);

  const candidateId = preferredActiveId ?? prev.activeTeamId;
  const activeTeamId =
    candidateId && teams.some((t) => t.id === candidateId)
      ? candidateId
      : (teams[0]?.id ?? null);

  return {
    ...prev,
    teams,
    activeTeamId,
    projects,
    tasks,
    todos,
    announcements,
    chatMessages,
    meetings,
    files,
    expenses,
    activities,
    notifications,
  };
}

export interface CreateTeamV2Input {
  name: string;
  category: string;
  description: string;
  logoUrl?: string;
  leaderName: string;
  leaderEmail?: string;
  maxMembers: number;
  privacy: 'Private' | 'Public';
  requireApproval: boolean;
  invitees: string[];
  vaultPassphrase?: string;
}

export interface CreateTeamV2Result {
  team: Team;
  teamId: string;
  inviteCode: string;
  inviteUrl: string;
  managementCredential: string;
}

export type JoinTeamV2Result =
  | {
      ok: true;
      status: 'joined';
      team: Team;
      message: string;
    }
  | {
      ok: true;
      status: 'pending_approval';
      teamId: string;
      teamName: string;
      requestId: string;
      message: string;
    }
  | {
      ok: false;
      message: string;
    };

interface WorkspaceContextValue {
  route: AppRoute;
  navigate: (next: AppRoute) => void;
  theme: 'light' | 'dark';
  toggleTheme: () => void;
  setTheme: (next: 'light' | 'dark') => void;
  storageProvider: 'vercel-blob' | 'local-shared-vault';
  isHydrating: boolean;
  isSyncing: boolean;
  lastSyncedAt: string | null;
  lastError: string | null;
  clearError: () => void;
  syncConflict: SyncConflictInfo | null;
  dismissConflict: () => void;
  forceSyncActiveTeam: () => Promise<void>;
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  profile: LocalProfile;
  updateProfile: (next: Partial<LocalProfile>) => void;
  teams: Team[];
  activeTeam: Team | null;
  setActiveTeamId: (teamId: string) => void;
  createTeam: (input: CreateTeamV2Input) => Promise<CreateTeamV2Result>;
  deleteTeam: (teamId: string) => Promise<void>;
  lookupTeamByCode: (code: string) => Promise<PublicTeamPreview>;
  joinTeamByCode: (input: { code: string; displayName: string; email?: string }) => Promise<JoinTeamV2Result>;
  checkJoinApproval: (
    teamId: string,
    requestId: string
  ) => Promise<{ status: 'pending' | 'approved' | 'rejected' | 'revoked'; team?: Team }>;
  updateTeamSettings: (
    teamId: string,
    patch: Partial<Pick<Team, 'name' | 'description' | 'maxMembers' | 'privacy' | 'requireApproval'>>
  ) => Promise<void>;
  rotateInviteCode: (teamId: string, expiresInHours?: number) => Promise<string>;
  manageInvitations: (
    teamId: string,
    input: { action: 'rotate' | 'create' | 'revoke'; expiresInHours?: number; maxUses?: number; invitationId?: string }
  ) => Promise<{ inviteCode?: string; inviteUrl?: string; invitation?: TeamInvitation }>;
  addMember: (teamId: string, input: { name: string; email?: string; role: MemberRole }) => Promise<void>;
  updateMemberRole: (teamId: string, memberId: string, role: MemberRole) => Promise<void>;
  removeMember: (teamId: string, memberId: string) => Promise<void>;
  approveJoinRequest: (teamId: string, requestId: string, role?: MemberRole) => Promise<void>;
  declineJoinRequest: (teamId: string, requestId: string) => Promise<void>;
  projects: ProjectItem[];
  createProject: (input: {
    teamId: string;
    name: string;
    leadName: string;
    dueDate: string;
    description: string;
  }) => Promise<void>;
  updateProjectProgress: (projectId: string, progress: number) => Promise<void>;
  deleteProject: (projectId: string) => Promise<void>;
  tasks: TaskItem[];
  createTask: (input: {
    teamId: string;
    title: string;
    description: string;
    assigneeName: string;
    priority: TaskPriority;
    dueDate?: string;
    status?: TaskStatus;
  }) => Promise<void>;
  moveTaskStatus: (taskId: string, status: TaskStatus) => Promise<void>;
  addTaskComment: (taskId: string, text: string) => Promise<void>;
  deleteTask: (taskId: string) => Promise<void>;
  todos: TodoItem[];
  addTodo: (input: AddTodoPayload) => Promise<TodoItem | null>;
  updateTodo: (
    todoId: string,
    patch: Partial<Pick<TodoItem, 'title' | 'notes' | 'priority' | 'dueDate' | 'assigneeName'>>
  ) => Promise<void>;
  toggleTodo: (todoId: string) => Promise<void>;
  deleteTodo: (todoId: string) => Promise<void>;
  clearCompletedTodos: () => Promise<void>;
  announcements: TeamAnnouncement[];
  createAnnouncement: (input: {
    teamId: string;
    title: string;
    body: string;
    pinned?: boolean;
    encrypt?: boolean;
  }) => Promise<void>;
  deleteAnnouncement: (teamId: string, id: string) => Promise<void>;
  chatMessages: ChatMessage[];
  sendChatMessage: (teamId: string, text: string, encrypt?: boolean) => Promise<void>;
  meetings: MeetingScheduleItem[];
  createMeeting: (input: {
    teamId: string;
    title: string;
    scheduledFor: string;
    agenda: string;
    meetingLink: string;
  }) => Promise<void>;
  deleteMeeting: (teamId: string, id: string) => Promise<void>;
  files: SharedFileItem[];
  addSharedFile: (input: {
    teamId: string;
    name: string;
    size: string;
    type: SharedFileItem['type'];
    mimeType?: string;
    previewUrl?: string;
  }) => Promise<void>;
  deleteSharedFile: (fileId: string) => Promise<void>;
  expenses: ExpenseItem[];
  addExpense: (input: {
    teamId: string;
    title: string;
    category: string;
    amount: number;
    paidBy: string;
  }) => Promise<void>;
  toggleExpenseStatus: (expenseId: string) => Promise<void>;
  deleteExpense: (expenseId: string) => Promise<void>;
  activities: ActivityItem[];
  clearActivities: () => void;
  notifications: NotificationItem[];
  unreadNotificationsCount: number;
  markNotificationRead: (id: string) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
  // Team Vault Encryption & Security
  isVaultUnlocked: (teamId: string) => boolean;
  unlockTeamVault: (teamId: string, passphrase: string) => Promise<void>;
  lockTeamVault: (teamId: string) => void;
  rotateTeamVaultKey: (teamId: string, newPassphrase: string) => Promise<number>;
  decryptVaultEnvelope: (teamId: string, envelope: EncryptedEnvelope) => Promise<string | null>;
  createServerBackup: (teamId: string) => Promise<{ backupId: string; createdAt: string }>;
  listServerBackups: (teamId: string) => Promise<string[]>;
  recoverTeamCredential: (teamId: string, managementCredential: string) => Promise<Team>;
  revokeDeviceSession: (teamId: string) => Promise<void>;
  clearAllData: () => Promise<void>;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export const WorkspaceProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<WorkspaceState>(() => ({
    ...createEmptyWorkspaceState(),
    profile: loadProfilePref(),
    todos: loadPersonalTodos(),
  }));
  const [route, setRoute] = useState<AppRoute>(getInitialRoute);
  const [theme, setThemeState] = useState<'light' | 'dark'>(getInitialTheme);
  const [searchQuery, setSearchQuery] = useState('');
  const [storageProvider, setStorageProvider] = useState<'vercel-blob' | 'local-shared-vault'>('local-shared-vault');
  const [isHydrating, setIsHydrating] = useState(true);
  const [isSyncing, setIsSyncing] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [lastError, setLastError] = useState<string | null>(null);
  const [syncConflict, setSyncConflict] = useState<SyncConflictInfo | null>(null);
  const [unlockedVaultKeys, setUnlockedVaultKeys] = useState<Record<string, CryptoKey>>({});

  // Keep latest authoritative snapshots per team in a ref for fast merge & optimistic concurrency checks
  const snapshotsMapRef = useRef<Map<string, TeamSnapshotPayload>>(new Map());
  const stateRef = useRef<WorkspaceState>(state);
  stateRef.current = state;

  // Apply Light/Dark theme class to <html>
  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    try {
      localStorage.setItem(THEME_PREF_KEY, theme);
    } catch {
      // ignore
    }
  }, [theme]);

  // Persist harmless local profile preference
  useEffect(() => {
    try {
      localStorage.setItem(PROFILE_PREF_KEY, JSON.stringify(state.profile));
    } catch {
      // ignore
    }
  }, [state.profile]);

  // Persist personal-only (non-team) todos in localStorage
  useEffect(() => {
    try {
      const personalOnly = state.todos.filter((t) => !t.teamId);
      localStorage.setItem(PERSONAL_TODOS_KEY, JSON.stringify(personalOnly));
    } catch {
      // ignore
    }
  }, [state.todos]);

  // Persist activeTeamId preference
  useEffect(() => {
    try {
      if (state.activeTeamId) {
        localStorage.setItem(ACTIVE_TEAM_PREF_KEY, state.activeTeamId);
      } else {
        localStorage.removeItem(ACTIVE_TEAM_PREF_KEY);
      }
    } catch {
      // ignore
    }
  }, [state.activeTeamId]);

  const applySingleSnapshot = useCallback((snapshot: TeamSnapshotPayload, selectTeam = false) => {
    snapshotsMapRef.current.set(snapshot.team.id, snapshot);
    void saveTeamSnapshotCache(snapshot.team.id, snapshot.revision, snapshot);
    const all = Array.from(snapshotsMapRef.current.values());
    setState((prev) =>
      mergeSnapshotsIntoState(prev, all, selectTeam ? snapshot.team.id : prev.activeTeamId)
    );
    setLastSyncedAt(new Date().toISOString());
  }, []);

  const replaceAllSnapshots = useCallback(
    (snapshots: TeamSnapshotPayload[], preferredActiveId?: string | null) => {
      const nextMap = new Map<string, TeamSnapshotPayload>();
      const validIds = new Set<string>();
      for (const snap of snapshots) {
        nextMap.set(snap.team.id, snap);
        validIds.add(snap.team.id);
        void saveTeamSnapshotCache(snap.team.id, snap.revision, snap);
      }
      // Evict stale unauthorized teams from IndexedDB cache
      for (const oldId of snapshotsMapRef.current.keys()) {
        if (!validIds.has(oldId)) {
          void deleteTeamSnapshotCache(oldId);
        }
      }
      snapshotsMapRef.current = nextMap;
      setState((prev) => mergeSnapshotsIntoState(prev, snapshots, preferredActiveId));
      setLastSyncedAt(new Date().toISOString());
    },
    []
  );

  const handleApiError = useCallback((err: unknown, teamId?: string, resource = 'workspace') => {
    if (err instanceof ApiError) {
      if (err.status === 409 && teamId) {
        setSyncConflict({
          teamId,
          resource,
          message: err.message || 'Another teammate updated this data at the same time.',
          currentRevision: err.currentRevision || 0,
          detectedAt: Date.now(),
        });
      }
      setLastError(err.message);
      return err;
    }
    const msg = err instanceof Error ? err.message : 'Unexpected network error.';
    setLastError(msg);
    return new Error(msg);
  }, []);

  // Initial hydration: IndexedDB fast cache -> authoritative server /api/session reconciliation
  useEffect(() => {
    let cancelled = false;

    const hydrate = async () => {
      const preferredTeamId = (() => {
        try {
          return localStorage.getItem(ACTIVE_TEAM_PREF_KEY);
        } catch {
          return null;
        }
      })();

      // 1) Fast local IndexedDB cache read
      try {
        const cached = await loadAllTeamSnapshotCaches<TeamSnapshotPayload>();
        if (!cancelled && cached.length > 0) {
          const cachedSnaps = cached.map((c) => c.snapshot);
          for (const snap of cachedSnaps) {
            snapshotsMapRef.current.set(snap.team.id, snap);
          }
          setState((prev) => mergeSnapshotsIntoState(prev, cachedSnaps, preferredTeamId));
        }
      } catch {
        // ignore IndexedDB failures
      }

      // 2) Authoritative server session reconciliation
      try {
        const session = await teamHubApi.getSession();
        if (cancelled) return;
        setStorageProvider(session.storageProvider);
        replaceAllSnapshots(session.teams, preferredTeamId);

        // If user has an active team and their local profile displayName is empty, populate from their member record
        if (session.teams.length > 0) {
          const firstTeam = session.teams[0].team;
          const me = firstTeam.members.find((m) => m.id === firstTeam.currentMemberId);
          if (me) {
            setState((prev) => ({
              ...prev,
              profile: prev.profile.displayName
                ? prev.profile
                : {
                    ...prev.profile,
                    displayName: me.name,
                    email: me.email || prev.profile.email,
                  },
            }));
          }
        }
      } catch (err) {
        if (!cancelled) {
          handleApiError(err);
        }
      } finally {
        if (!cancelled) {
          setIsHydrating(false);
        }
      }
    };

    void hydrate();
    return () => {
      cancelled = true;
    };
  }, [replaceAllSnapshots, handleApiError]);

  // Sync active team on demand
  const forceSyncActiveTeam = useCallback(async () => {
    const activeId = stateRef.current.activeTeamId;
    if (!activeId) return;
    setIsSyncing(true);
    try {
      const currentSnap = snapshotsMapRef.current.get(activeId);
      const res = await teamHubApi.syncTeam(activeId, currentSnap?.revision || 0, true);
      if (res.snapshot) {
        applySingleSnapshot(res.snapshot);
      } else {
        setLastSyncedAt(res.syncedAt);
      }
      setSyncConflict(null);
    } catch (err) {
      if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
        // Session revoked or removed from team -> refresh full session
        clearMemoryTeamToken(activeId);
        snapshotsMapRef.current.delete(activeId);
        void deleteTeamSnapshotCache(activeId);
        replaceAllSnapshots(Array.from(snapshotsMapRef.current.values()));
      }
      handleApiError(err, activeId, 'sync');
    } finally {
      setIsSyncing(false);
    }
  }, [applySingleSnapshot, replaceAllSnapshots, handleApiError]);

  // Background polling every 3.5 seconds for active team cross-device sync
  useEffect(() => {
    if (!state.activeTeamId) return;
    const teamId = state.activeTeamId;

    const timer = window.setInterval(async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        const currentSnap = snapshotsMapRef.current.get(teamId);
        const res = await teamHubApi.syncTeam(teamId, currentSnap?.revision || 0, false);
        if (!res.upToDate && res.snapshot) {
          applySingleSnapshot(res.snapshot);
        } else {
          setLastSyncedAt(res.syncedAt);
        }
      } catch (err) {
        if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
          clearMemoryTeamToken(teamId);
          snapshotsMapRef.current.delete(teamId);
          void deleteTeamSnapshotCache(teamId);
          replaceAllSnapshots(Array.from(snapshotsMapRef.current.values()));
          setLastError('Your access to this team expired or was revoked.');
        }
      }
    }, 3500);

    return () => window.clearInterval(timer);
  }, [state.activeTeamId, applySingleSnapshot, replaceAllSnapshots]);

  // Hash routing sync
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

  const navigate = useCallback((next: AppRoute) => {
    setRoute(next);
    if (next !== 'join-team' && window.location.search.includes('join=')) {
      const cleanParams = new URLSearchParams(window.location.search);
      cleanParams.delete('join');
      const searchStr = cleanParams.toString();
      const nextUrl = `${window.location.pathname}${searchStr ? `?${searchStr}` : ''}#/${next}`;
      window.history.replaceState(null, '', nextUrl);
    } else if (window.location.hash !== `#/${next}`) {
      window.location.hash = `#/${next}`;
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const toggleTheme = useCallback(() => {
    setThemeState((prev) => (prev === 'light' ? 'dark' : 'light'));
  }, []);

  const setTheme = useCallback((next: 'light' | 'dark') => {
    setThemeState(next);
  }, []);

  const activeTeam = useMemo(
    () => state.teams.find((t) => t.id === state.activeTeamId) || state.teams[0] || null,
    [state.teams, state.activeTeamId]
  );

  const updateProfile = useCallback((next: Partial<LocalProfile>) => {
    setState((prev) => ({
      ...prev,
      profile: { ...prev.profile, ...next },
    }));
  }, []);

  const setActiveTeamId = useCallback((teamId: string) => {
    setState((prev) => ({ ...prev, activeTeamId: teamId }));
  }, []);

  const createTeam = useCallback(
    async (input: CreateTeamV2Input): Promise<CreateTeamV2Result> => {
      setLastError(null);
      let wrappedVaultKey: WrappedVaultKey | undefined;
      let createdCryptoKey: CryptoKey | undefined;

      if (input.vaultPassphrase && input.vaultPassphrase.trim().length >= 6) {
        createdCryptoKey = await generateTeamVaultKey();
        wrappedVaultKey = await wrapTeamVaultKey(createdCryptoKey, input.vaultPassphrase.trim(), 1);
      }

      try {
        const res = await teamHubApi.createTeam({
          name: input.name,
          description: input.description,
          category: input.category,
          logoUrl: input.logoUrl,
          leaderName: input.leaderName,
          leaderEmail: input.leaderEmail,
          maxMembers: input.maxMembers,
          privacy: input.privacy,
          requireApproval: input.requireApproval,
          invitees: input.invitees,
          wrappedVaultKey,
        });

        setMemoryTeamToken(res.teamId, res.sessionToken);
        if (createdCryptoKey) {
          setUnlockedVaultKeys((prev) => ({ ...prev, [res.teamId]: createdCryptoKey! }));
        }
        setState((prev) => ({
          ...prev,
          profile: {
            ...prev.profile,
            displayName: input.leaderName.trim() || prev.profile.displayName,
            email: input.leaderEmail?.trim() || prev.profile.email,
          },
        }));
        applySingleSnapshot(res.snapshot, true);

        return {
          team: res.snapshot.team,
          teamId: res.teamId,
          inviteCode: res.inviteCode,
          inviteUrl: res.inviteUrl,
          managementCredential: res.managementCredential,
        };
      } catch (err) {
        throw handleApiError(err, undefined, 'createTeam');
      }
    },
    [applySingleSnapshot, handleApiError]
  );

  const deleteTeam = useCallback(
    async (teamId: string) => {
      try {
        await teamHubApi.deleteTeam(teamId);
        clearMemoryTeamToken(teamId);
        snapshotsMapRef.current.delete(teamId);
        void deleteTeamSnapshotCache(teamId);
        setUnlockedVaultKeys((prev) => {
          const next = { ...prev };
          delete next[teamId];
          return next;
        });
        replaceAllSnapshots(Array.from(snapshotsMapRef.current.values()));
      } catch (err) {
        handleApiError(err, teamId, 'deleteTeam');
      }
    },
    [replaceAllSnapshots, handleApiError]
  );

  const lookupTeamByCode = useCallback(
    async (code: string): Promise<PublicTeamPreview> => {
      try {
        const res = await teamHubApi.lookupTeamByCode(code);
        return res.team;
      } catch (err) {
        throw handleApiError(err, undefined, 'lookup');
      }
    },
    [handleApiError]
  );

  const joinTeamByCode = useCallback(
    async (input: { code: string; displayName: string; email?: string }): Promise<JoinTeamV2Result> => {
      setLastError(null);
      try {
        const res = await teamHubApi.joinTeam(input);
        setState((prev) => ({
          ...prev,
          profile: {
            ...prev.profile,
            displayName: input.displayName.trim() || prev.profile.displayName,
            email: input.email?.trim() || prev.profile.email,
          },
        }));

        if (res.status === 'joined') {
          setMemoryTeamToken(res.teamId, res.sessionToken);
          applySingleSnapshot(res.snapshot, true);
          return {
            ok: true,
            status: 'joined',
            team: res.snapshot.team,
            message: `Joined ${res.snapshot.team.name}!`,
          };
        }

        // Pending approval: store pending token in memory so polling /join-status is authorized
        setMemoryTeamToken(res.teamId, res.pendingToken);
        return {
          ok: true,
          status: 'pending_approval',
          teamId: res.teamId,
          teamName: res.teamName,
          requestId: res.requestId,
          message: res.message,
        };
      } catch (err) {
        const handled = handleApiError(err, undefined, 'join');
        return { ok: false, message: handled.message };
      }
    },
    [applySingleSnapshot, handleApiError]
  );

  const checkJoinApproval = useCallback(
    async (teamId: string, requestId: string) => {
      const res = await teamHubApi.checkJoinStatus(teamId, requestId);
      if (res.status === 'approved') {
        setMemoryTeamToken(teamId, res.sessionToken);
        applySingleSnapshot(res.snapshot, true);
        return { status: 'approved' as const, team: res.snapshot.team };
      }
      return { status: res.status };
    },
    [applySingleSnapshot]
  );

  const updateTeamSettings = useCallback(
    async (
      teamId: string,
      patch: Partial<Pick<Team, 'name' | 'description' | 'maxMembers' | 'privacy' | 'requireApproval'>>
    ) => {
      try {
        const snap = snapshotsMapRef.current.get(teamId);
        const updated = await teamHubApi.updateTeam(teamId, {
          ...patch,
          expectedRevision: snap?.revisions.team,
        });
        applySingleSnapshot(updated);
      } catch (err) {
        handleApiError(err, teamId, 'team');
      }
    },
    [applySingleSnapshot, handleApiError]
  );

  const manageInvitations = useCallback(
    async (
      teamId: string,
      input: { action: 'rotate' | 'create' | 'revoke'; expiresInHours?: number; maxUses?: number; invitationId?: string }
    ) => {
      try {
        const res = await teamHubApi.manageInvitations(teamId, input);
        applySingleSnapshot(res.snapshot);
        return {
          inviteCode: res.inviteCode,
          inviteUrl: res.inviteUrl,
          invitation: res.invitation,
        };
      } catch (err) {
        throw handleApiError(err, teamId, 'invitations');
      }
    },
    [applySingleSnapshot, handleApiError]
  );

  const rotateInviteCode = useCallback(
    async (teamId: string, expiresInHours = 168) => {
      const res = await manageInvitations(teamId, { action: 'rotate', expiresInHours });
      return res.inviteCode || '';
    },
    [manageInvitations]
  );

  const addMember = useCallback(
    async (teamId: string, input: { name: string; email?: string; role: MemberRole }) => {
      try {
        const res = await teamHubApi.addMember(teamId, input);
        applySingleSnapshot(res.snapshot);
      } catch (err) {
        handleApiError(err, teamId, 'members');
      }
    },
    [applySingleSnapshot, handleApiError]
  );

  const updateMemberRole = useCallback(
    async (teamId: string, memberId: string, role: MemberRole) => {
      try {
        const snap = await teamHubApi.updateMemberRole(teamId, memberId, role);
        applySingleSnapshot(snap);
      } catch (err) {
        handleApiError(err, teamId, 'members');
      }
    },
    [applySingleSnapshot, handleApiError]
  );

  const removeMember = useCallback(
    async (teamId: string, memberId: string) => {
      try {
        const snap = await teamHubApi.removeMember(teamId, memberId);
        applySingleSnapshot(snap);
      } catch (err) {
        handleApiError(err, teamId, 'members');
      }
    },
    [applySingleSnapshot, handleApiError]
  );

  const approveJoinRequest = useCallback(
    async (teamId: string, requestId: string, role: MemberRole = 'Member') => {
      try {
        const res = await teamHubApi.approveRequest(teamId, {
          requestId,
          decision: 'approve',
          role,
        });
        applySingleSnapshot(res.snapshot);
      } catch (err) {
        handleApiError(err, teamId, 'members');
      }
    },
    [applySingleSnapshot, handleApiError]
  );

  const declineJoinRequest = useCallback(
    async (teamId: string, requestId: string) => {
      try {
        const res = await teamHubApi.approveRequest(teamId, {
          requestId,
          decision: 'reject',
        });
        applySingleSnapshot(res.snapshot);
      } catch (err) {
        handleApiError(err, teamId, 'members');
      }
    },
    [applySingleSnapshot, handleApiError]
  );

  const createProject = useCallback(
    async (input: {
      teamId: string;
      name: string;
      leadName: string;
      dueDate: string;
      description: string;
    }) => {
      try {
        const snap = snapshotsMapRef.current.get(input.teamId);
        const res = await teamHubApi.createProject(input.teamId, {
          name: input.name,
          leadName: input.leadName,
          dueDate: input.dueDate,
          description: input.description,
          expectedRevision: snap?.revisions.projects,
        });
        applySingleSnapshot(res.snapshot);
      } catch (err) {
        handleApiError(err, input.teamId, 'projects');
      }
    },
    [applySingleSnapshot, handleApiError]
  );

  const updateProjectProgress = useCallback(
    async (projectId: string, progress: number) => {
      const target = stateRef.current.projects.find((p) => p.id === projectId);
      if (!target) return;
      try {
        const snap = snapshotsMapRef.current.get(target.teamId);
        const updated = await teamHubApi.updateProjectProgress(
          target.teamId,
          projectId,
          progress,
          snap?.revisions.projects
        );
        applySingleSnapshot(updated);
      } catch (err) {
        handleApiError(err, target.teamId, 'projects');
      }
    },
    [applySingleSnapshot, handleApiError]
  );

  const deleteProject = useCallback(
    async (projectId: string) => {
      const target = stateRef.current.projects.find((p) => p.id === projectId);
      if (!target) return;
      try {
        const updated = await teamHubApi.deleteProject(target.teamId, projectId);
        applySingleSnapshot(updated);
      } catch (err) {
        handleApiError(err, target.teamId, 'projects');
      }
    },
    [applySingleSnapshot, handleApiError]
  );

  const createTask = useCallback(
    async (input: {
      teamId: string;
      title: string;
      description: string;
      assigneeName: string;
      priority: TaskPriority;
      dueDate?: string;
      status?: TaskStatus;
    }) => {
      const teamId = input.teamId === 'personal' ? stateRef.current.activeTeamId : input.teamId;
      if (!teamId) {
        setLastError('Create or join a team first to save shared board tasks.');
        return;
      }
      try {
        const snap = snapshotsMapRef.current.get(teamId);
        const res = await teamHubApi.createTask(teamId, {
          kind: 'board',
          title: input.title,
          description: input.description,
          assigneeName: input.assigneeName,
          priority: input.priority,
          dueDate: input.dueDate,
          status: input.status,
          expectedRevision: snap?.revisions.tasks,
        });
        applySingleSnapshot(res.snapshot);
      } catch (err) {
        handleApiError(err, teamId, 'tasks');
      }
    },
    [applySingleSnapshot, handleApiError]
  );

  const moveTaskStatus = useCallback(
    async (taskId: string, status: TaskStatus) => {
      const target = stateRef.current.tasks.find((t) => t.id === taskId);
      if (!target) return;
      try {
        const snap = snapshotsMapRef.current.get(target.teamId);
        const res = await teamHubApi.updateTask(target.teamId, taskId, {
          status,
          expectedRevision: snap?.revisions.tasks,
        });
        applySingleSnapshot(res.snapshot);
      } catch (err) {
        handleApiError(err, target.teamId, 'tasks');
      }
    },
    [applySingleSnapshot, handleApiError]
  );

  const addTaskComment = useCallback(
    async (taskId: string, text: string) => {
      const target = stateRef.current.tasks.find((t) => t.id === taskId);
      if (!target || !text.trim()) return;
      try {
        const snap = snapshotsMapRef.current.get(target.teamId);
        const res = await teamHubApi.updateTask(target.teamId, taskId, {
          comment: text.trim(),
          expectedRevision: snap?.revisions.tasks,
        });
        applySingleSnapshot(res.snapshot);
      } catch (err) {
        handleApiError(err, target.teamId, 'tasks');
      }
    },
    [applySingleSnapshot, handleApiError]
  );

  const deleteTask = useCallback(
    async (taskId: string) => {
      const target = stateRef.current.tasks.find((t) => t.id === taskId);
      if (!target) return;
      try {
        const updated = await teamHubApi.deleteTask(target.teamId, taskId);
        applySingleSnapshot(updated);
      } catch (err) {
        handleApiError(err, target.teamId, 'tasks');
      }
    },
    [applySingleSnapshot, handleApiError]
  );

  const addTodo = useCallback(
    async (input: AddTodoPayload): Promise<TodoItem | null> => {
      const resolvedTeamId =
        input.teamId !== undefined ? input.teamId : stateRef.current.activeTeamId;

      if (!resolvedTeamId) {
        // Personal mode before joining/creating a team
        const { state: nextState, todo } = addTodoInState(stateRef.current, input, Date.now());
        setState(nextState);
        return todo;
      }

      try {
        const snap = snapshotsMapRef.current.get(resolvedTeamId);
        const res = await teamHubApi.createTask(resolvedTeamId, {
          kind: 'todo',
          title: input.title,
          notes: input.notes,
          priority: input.priority || 'Medium',
          dueDate: input.dueDate,
          assigneeName: input.assigneeName,
          expectedRevision: snap?.revisions.tasks,
        });
        applySingleSnapshot(res.snapshot);
        return res.todo || null;
      } catch (err) {
        handleApiError(err, resolvedTeamId, 'todos');
        return null;
      }
    },
    [applySingleSnapshot, handleApiError]
  );

  const updateTodo = useCallback(
    async (
      todoId: string,
      patch: Partial<Pick<TodoItem, 'title' | 'notes' | 'priority' | 'dueDate' | 'assigneeName'>>
    ) => {
      const target = stateRef.current.todos.find((t) => t.id === todoId);
      if (!target) return;
      if (!target.teamId) {
        setState((prev) => updateTodoInState(prev, todoId, patch));
        return;
      }
      try {
        const snap = snapshotsMapRef.current.get(target.teamId);
        const res = await teamHubApi.updateTask(target.teamId, todoId, {
          ...patch,
          expectedRevision: snap?.revisions.tasks,
        });
        applySingleSnapshot(res.snapshot);
      } catch (err) {
        handleApiError(err, target.teamId, 'todos');
      }
    },
    [applySingleSnapshot, handleApiError]
  );

  const toggleTodo = useCallback(
    async (todoId: string) => {
      const target = stateRef.current.todos.find((t) => t.id === todoId);
      if (!target) return;
      if (!target.teamId) {
        setState((prev) => toggleTodoInState(prev, todoId, Date.now()));
        return;
      }
      try {
        const snap = snapshotsMapRef.current.get(target.teamId);
        const res = await teamHubApi.updateTask(target.teamId, todoId, {
          completed: !target.completed,
          expectedRevision: snap?.revisions.tasks,
        });
        applySingleSnapshot(res.snapshot);
      } catch (err) {
        handleApiError(err, target.teamId, 'todos');
      }
    },
    [applySingleSnapshot, handleApiError]
  );

  const deleteTodo = useCallback(
    async (todoId: string) => {
      const target = stateRef.current.todos.find((t) => t.id === todoId);
      if (!target) return;
      if (!target.teamId) {
        setState((prev) => deleteTodoInState(prev, todoId));
        return;
      }
      try {
        const updated = await teamHubApi.deleteTask(target.teamId, todoId);
        applySingleSnapshot(updated);
      } catch (err) {
        handleApiError(err, target.teamId, 'todos');
      }
    },
    [applySingleSnapshot, handleApiError]
  );

  const clearCompletedTodos = useCallback(async () => {
    const completed = stateRef.current.todos.filter((t) => t.completed);
    const personalCompleted = completed.filter((t) => !t.teamId);
    if (personalCompleted.length > 0) {
      setState((prev) => ({
        ...prev,
        todos: prev.todos.filter((t) => t.teamId || !t.completed),
      }));
    }
    const teamCompleted = completed.filter((t) => Boolean(t.teamId));
    for (const item of teamCompleted) {
      if (item.teamId) {
        try {
          const updated = await teamHubApi.deleteTask(item.teamId, item.id);
          applySingleSnapshot(updated);
        } catch (err) {
          handleApiError(err, item.teamId, 'todos');
        }
      }
    }
  }, [applySingleSnapshot, handleApiError]);

  const sendChatMessage = useCallback(
    async (teamId: string, text: string, encrypt = false) => {
      const clean = text.trim();
      if (!clean) return;
      try {
        let encryptedText: EncryptedEnvelope | undefined;
        let payloadText = clean;
        if (encrypt) {
          const vaultKey = unlockedVaultKeys[teamId];
          const team = stateRef.current.teams.find((t) => t.id === teamId);
          if (!vaultKey) {
            throw new Error('Unlock the Team Vault in Settings before sending encrypted messages.');
          }
          encryptedText = await encryptVaultText(clean, vaultKey, team?.encryptionKeyVersion || 1);
          payloadText = '[Encrypted Vault Message]';
        }
        const res = await teamHubApi.sendChatMessage(teamId, { text: payloadText, encryptedText });
        applySingleSnapshot(res.snapshot);
      } catch (err) {
        handleApiError(err, teamId, 'chat');
      }
    },
    [unlockedVaultKeys, applySingleSnapshot, handleApiError]
  );

  const createAnnouncement = useCallback(
    async (input: { teamId: string; title: string; body: string; pinned?: boolean; encrypt?: boolean }) => {
      try {
        let encryptedBody: EncryptedEnvelope | undefined;
        let payloadBody = input.body;
        if (input.encrypt) {
          const vaultKey = unlockedVaultKeys[input.teamId];
          const team = stateRef.current.teams.find((t) => t.id === input.teamId);
          if (!vaultKey) {
            throw new Error('Unlock the Team Vault in Settings before posting an encrypted announcement.');
          }
          encryptedBody = await encryptVaultText(input.body, vaultKey, team?.encryptionKeyVersion || 1);
          payloadBody = '[Encrypted Announcement]';
        }
        const res = await teamHubApi.createAnnouncement(input.teamId, {
          title: input.title,
          body: payloadBody,
          encryptedBody,
          pinned: input.pinned,
        });
        applySingleSnapshot(res.snapshot);
      } catch (err) {
        handleApiError(err, input.teamId, 'announcements');
      }
    },
    [unlockedVaultKeys, applySingleSnapshot, handleApiError]
  );

  const deleteAnnouncement = useCallback(
    async (teamId: string, id: string) => {
      try {
        const updated = await teamHubApi.deleteAnnouncement(teamId, id);
        applySingleSnapshot(updated);
      } catch (err) {
        handleApiError(err, teamId, 'announcements');
      }
    },
    [applySingleSnapshot, handleApiError]
  );

  const createMeeting = useCallback(
    async (input: {
      teamId: string;
      title: string;
      scheduledFor: string;
      agenda: string;
      meetingLink: string;
    }) => {
      try {
        const res = await teamHubApi.createMeeting(input.teamId, {
          title: input.title,
          scheduledFor: input.scheduledFor,
          agenda: input.agenda,
          meetingLink: input.meetingLink,
        });
        applySingleSnapshot(res.snapshot);
      } catch (err) {
        handleApiError(err, input.teamId, 'meetings');
      }
    },
    [applySingleSnapshot, handleApiError]
  );

  const deleteMeeting = useCallback(
    async (teamId: string, id: string) => {
      try {
        const updated = await teamHubApi.deleteMeeting(teamId, id);
        applySingleSnapshot(updated);
      } catch (err) {
        handleApiError(err, teamId, 'meetings');
      }
    },
    [applySingleSnapshot, handleApiError]
  );

  const addSharedFile = useCallback(
    async (input: {
      teamId: string;
      name: string;
      size: string;
      type: SharedFileItem['type'];
      mimeType?: string;
      previewUrl?: string;
    }) => {
      const teamId = input.teamId === 'personal' ? stateRef.current.activeTeamId : input.teamId;
      if (!teamId) {
        setLastError('Create or join a team first to add shared files.');
        return;
      }
      try {
        const res = await teamHubApi.addFile(teamId, {
          name: input.name,
          size: input.size,
          type: input.type,
          mimeType: input.mimeType,
        });
        applySingleSnapshot(res.snapshot);
      } catch (err) {
        handleApiError(err, teamId, 'files');
      }
    },
    [applySingleSnapshot, handleApiError]
  );

  const deleteSharedFile = useCallback(
    async (fileId: string) => {
      const target = stateRef.current.files.find((f) => f.id === fileId);
      if (!target) return;
      try {
        const updated = await teamHubApi.deleteFile(target.teamId, fileId);
        applySingleSnapshot(updated);
      } catch (err) {
        handleApiError(err, target.teamId, 'files');
      }
    },
    [applySingleSnapshot, handleApiError]
  );

  const addExpense = useCallback(
    async (input: {
      teamId: string;
      title: string;
      category: string;
      amount: number;
      paidBy: string;
    }) => {
      const teamId = input.teamId === 'personal' ? stateRef.current.activeTeamId : input.teamId;
      if (!teamId) {
        setLastError('Create or join a team first to log shared expenses.');
        return;
      }
      try {
        const res = await teamHubApi.addExpense(teamId, {
          title: input.title,
          category: input.category,
          amount: input.amount,
          paidBy: input.paidBy,
        });
        applySingleSnapshot(res.snapshot);
      } catch (err) {
        handleApiError(err, teamId, 'expenses');
      }
    },
    [applySingleSnapshot, handleApiError]
  );

  const toggleExpenseStatus = useCallback(
    async (expenseId: string) => {
      const target = stateRef.current.expenses.find((e) => e.id === expenseId);
      if (!target) return;
      try {
        const updated = await teamHubApi.toggleExpenseStatus(target.teamId, expenseId);
        applySingleSnapshot(updated);
      } catch (err) {
        handleApiError(err, target.teamId, 'expenses');
      }
    },
    [applySingleSnapshot, handleApiError]
  );

  const deleteExpense = useCallback(
    async (expenseId: string) => {
      const target = stateRef.current.expenses.find((e) => e.id === expenseId);
      if (!target) return;
      try {
        const updated = await teamHubApi.deleteExpense(target.teamId, expenseId);
        applySingleSnapshot(updated);
      } catch (err) {
        handleApiError(err, target.teamId, 'expenses');
      }
    },
    [applySingleSnapshot, handleApiError]
  );

  const markNotificationRead = useCallback(
    async (id: string) => {
      const target = stateRef.current.notifications.find((n) => n.id === id);
      const teamId = target?.teamId || stateRef.current.activeTeamId;
      if (!teamId) return;
      try {
        const updated = await teamHubApi.markNotificationsRead(teamId, id);
        applySingleSnapshot(updated);
      } catch (err) {
        handleApiError(err, teamId, 'notifications');
      }
    },
    [applySingleSnapshot, handleApiError]
  );

  const markAllNotificationsRead = useCallback(async () => {
    const teamId = stateRef.current.activeTeamId;
    if (!teamId) return;
    try {
      const updated = await teamHubApi.markNotificationsRead(teamId);
      applySingleSnapshot(updated);
    } catch (err) {
      handleApiError(err, teamId, 'notifications');
    }
  }, [applySingleSnapshot, handleApiError]);

  const clearActivities = useCallback(() => {
    setState((prev) => ({ ...prev, activities: [] }));
  }, []);

  // Web Crypto Vault methods
  const isVaultUnlocked = useCallback(
    (teamId: string) => Boolean(unlockedVaultKeys[teamId]),
    [unlockedVaultKeys]
  );

  const unlockTeamVault = useCallback(async (teamId: string, passphrase: string) => {
    const team = stateRef.current.teams.find((t) => t.id === teamId);
    if (!team?.wrappedVaultKey) {
      throw new Error('This team does not have a Team Vault passphrase configured yet.');
    }
    const key = await unwrapTeamVaultKey(team.wrappedVaultKey, passphrase.trim());
    setUnlockedVaultKeys((prev) => ({ ...prev, [teamId]: key }));
  }, []);

  const lockTeamVault = useCallback((teamId: string) => {
    setUnlockedVaultKeys((prev) => {
      const next = { ...prev };
      delete next[teamId];
      return next;
    });
  }, []);

  const rotateTeamVaultKey = useCallback(
    async (teamId: string, newPassphrase: string): Promise<number> => {
      const team = stateRef.current.teams.find((t) => t.id === teamId);
      const nextVersion = (team?.encryptionKeyVersion || 0) + 1;
      const { vaultKey, wrappedVaultKey } = await rotateCryptoVaultKey(
        newPassphrase.trim(),
        nextVersion
      );
      const res = await teamHubApi.rotateVaultKey(teamId, wrappedVaultKey);
      setUnlockedVaultKeys((prev) => ({ ...prev, [teamId]: vaultKey }));
      applySingleSnapshot(res.snapshot);
      return res.encryptionKeyVersion;
    },
    [applySingleSnapshot]
  );

  const decryptVaultEnvelope = useCallback(
    async (teamId: string, envelope: EncryptedEnvelope): Promise<string | null> => {
      const key = unlockedVaultKeys[teamId];
      if (!key) return null;
      try {
        return await decryptVaultText(envelope, key);
      } catch {
        return null;
      }
    },
    [unlockedVaultKeys]
  );

  const createServerBackup = useCallback(async (teamId: string) => {
    const res = await teamHubApi.createServerBackup(teamId);
    return { backupId: res.backupId, createdAt: res.createdAt };
  }, []);

  const listServerBackups = useCallback(async (teamId: string) => {
    const res = await teamHubApi.listServerBackups(teamId);
    return res.backups;
  }, []);

  const recoverTeamCredential = useCallback(
    async (teamId: string, managementCredential: string): Promise<Team> => {
      const res = await teamHubApi.recoverCredential(teamId.trim(), managementCredential.trim());
      setMemoryTeamToken(res.snapshot.team.id, res.sessionToken);
      applySingleSnapshot(res.snapshot, true);
      return res.snapshot.team;
    },
    [applySingleSnapshot]
  );

  const revokeDeviceSession = useCallback(
    async (teamId: string) => {
      try {
        await teamHubApi.revokeSessionToken(teamId);
      } catch {
        // still clear local state
      }
      clearMemoryTeamToken(teamId);
      snapshotsMapRef.current.delete(teamId);
      void deleteTeamSnapshotCache(teamId);
      setUnlockedVaultKeys((prev) => {
        const next = { ...prev };
        delete next[teamId];
        return next;
      });
      replaceAllSnapshots(Array.from(snapshotsMapRef.current.values()));
    },
    [replaceAllSnapshots]
  );

  const clearAllData = useCallback(async () => {
    const teamIds = Array.from(snapshotsMapRef.current.keys());
    for (const id of teamIds) {
      await teamHubApi.revokeSessionToken(id).catch(() => {});
    }
    clearAllMemoryTokens();
    snapshotsMapRef.current.clear();
    await clearTeamSnapshotCache();
    try {
      localStorage.removeItem(PERSONAL_TODOS_KEY);
      localStorage.removeItem(ACTIVE_TEAM_PREF_KEY);
    } catch {
      // ignore
    }
    setUnlockedVaultKeys({});
    setSyncConflict(null);
    setLastError(null);
    setState(createEmptyWorkspaceState());
  }, []);

  const unreadNotificationsCount = useMemo(
    () => state.notifications.filter((n) => n.unread).length,
    [state.notifications]
  );

  return (
    <WorkspaceContext.Provider
      value={{
        route,
        navigate,
        theme,
        toggleTheme,
        setTheme,
        storageProvider,
        isHydrating,
        isSyncing,
        lastSyncedAt,
        lastError,
        clearError: () => setLastError(null),
        syncConflict,
        dismissConflict: () => setSyncConflict(null),
        forceSyncActiveTeam,
        searchQuery,
        setSearchQuery,
        profile: state.profile,
        updateProfile,
        teams: state.teams,
        activeTeam,
        setActiveTeamId,
        createTeam,
        deleteTeam,
        lookupTeamByCode,
        joinTeamByCode,
        checkJoinApproval,
        updateTeamSettings,
        rotateInviteCode,
        manageInvitations,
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
        announcements: state.announcements,
        createAnnouncement,
        deleteAnnouncement,
        chatMessages: state.chatMessages,
        sendChatMessage,
        meetings: state.meetings,
        createMeeting,
        deleteMeeting,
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
        isVaultUnlocked,
        unlockTeamVault,
        lockTeamVault,
        rotateTeamVaultKey,
        decryptVaultEnvelope,
        createServerBackup,
        listServerBackups,
        recoverTeamCredential,
        revokeDeviceSession,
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
