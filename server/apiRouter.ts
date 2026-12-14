import crypto from 'crypto';
import express, { type NextFunction, type Request, type Response, type Router } from 'express';
import type {
  ActivityCategory,
  ActivityItem,
  ChatMessage,
  EncryptedEnvelope,
  ExpenseItem,
  JoinRequest,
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
  TeamMember,
  TodoItem,
  WrappedVaultKey,
} from '../src/types/teamhub';
import {
  canPerform,
  extractRequestTokenForTeam,
  generateManagementCredential,
  generateSecureTeamId,
  generateUniqueSixDigitCode,
  getAppBaseUrl,
  getClientIp,
  getEncryptionKeyVersion,
  hashCredential,
  isLeaderOrAbove,
  isOwnerRole,
  isSafeMediaUrl,
  isValidSixDigitCode,
  isValidTeamId,
  normalizeRole,
  readSessionTokenJar,
  sanitizeText,
  signSessionToken,
  SlidingWindowRateLimiter,
  verifyCredential,
  verifyCsrfProtection,
  verifySessionToken,
  writeSessionTokenJar,
  type PermissionAction,
  type SessionTokenPayload,
} from './security.ts';
import {
  getSharedStorage,
  RevisionConflictError,
  STORAGE_PATHS,
  type SharedStorageService,
} from './storage.ts';

interface TeamDirectoryEntry {
  teamId: string;
  code: string;
  name: string;
  updatedAt: string;
}

interface TeamDirectoryIndex {
  byCode: Record<string, TeamDirectoryEntry>;
  byTeamId: Record<string, TeamDirectoryEntry>;
}

interface StoredTeamMeta {
  id: string;
  code: string;
  inviteCode: string;
  name: string;
  category: string;
  description: string;
  logoUrl: string;
  maxMembers: number;
  privacy: 'Private' | 'Public';
  requireApproval: boolean;
  leadName: string;
  leadEmail: string;
  progress: number;
  createdAt: string;
  updatedAt: string;
  encryptionKeyVersion: number;
  wrappedVaultKey?: WrappedVaultKey;
  managementCredentialHash: string;
  invitationExpiresAt?: string;
  invitations: TeamInvitation[];
  revokedSessionIds: string[];
  revokedMemberIds: string[];
  /** Unified monotonically increasing team revision for sync polling */
  syncRevision: number;
}

interface StoredMembersDoc {
  members: TeamMember[];
  pendingRequests: JoinRequest[];
  approvedSessions: Record<string, { memberId: string; role: MemberRole; approvedAt: string }>;
  rejectedRequestIds: string[];
}

interface StoredTasksDoc {
  tasks: TaskItem[];
  todos: TodoItem[];
}

interface StoredCollabDoc {
  announcements: TeamAnnouncement[];
  chatMessages: ChatMessage[];
  meetings: MeetingScheduleItem[];
  files: SharedFileItem[];
  notifications: NotificationItem[];
}

interface AuthenticatedContext {
  teamId: string;
  member: TeamMember;
  tokenPayload: SessionTokenPayload;
  teamMeta: StoredTeamMeta;
  teamRevision: number;
}

declare global {
  namespace Express {
    interface Request {
      authCtx?: AuthenticatedContext;
    }
  }
}

function todayShort(): string {
  return new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function makeTeamShortCode(name: string, inviteCode: string): string {
  const slug = (name || 'TEAM')
    .replace(/[^A-Za-z0-9]/g, '')
    .toUpperCase()
    .slice(0, 4)
    .padEnd(4, 'X');
  return `TH-${slug}-${inviteCode.slice(0, 4)}`;
}

function computeMemberPresence(members: TeamMember[]): TeamMember[] {
  const now = Date.now();
  return members.map((m) => {
    if (!m.lastSeenAt) return m;
    const diffMs = now - Date.parse(m.lastSeenAt);
    if (!Number.isNaN(diffMs) && diffMs < 120_000) {
      return { ...m, status: 'Online' as const };
    }
    if (!Number.isNaN(diffMs) && diffMs < 600_000) {
      return { ...m, status: 'Busy' as const };
    }
    return { ...m, status: 'Offline' as const };
  });
}

function toSafeClientTeam(
  meta: StoredTeamMeta,
  membersDoc: StoredMembersDoc,
  currentMember: TeamMember,
  teamRevision: number
): Team {
  const canSeePending = isLeaderOrAbove(currentMember.role);
  return {
    id: meta.id,
    code: meta.code,
    inviteCode: meta.inviteCode,
    name: meta.name,
    category: meta.category,
    description: meta.description,
    logoUrl: meta.logoUrl,
    maxMembers: meta.maxMembers,
    privacy: meta.privacy,
    requireApproval: meta.requireApproval,
    myRole: currentMember.role,
    currentMemberId: currentMember.id,
    leadName: meta.leadName,
    leadEmail: meta.leadEmail,
    progress: meta.progress,
    revision: Math.max(meta.syncRevision || 1, teamRevision),
    updatedAt: meta.updatedAt,
    encryptionKeyVersion: meta.encryptionKeyVersion,
    wrappedVaultKey: meta.wrappedVaultKey,
    invitationExpiresAt: meta.invitationExpiresAt,
    invitations: canSeePending ? meta.invitations : undefined,
    members: computeMemberPresence(membersDoc.members),
    pendingRequests: canSeePending ? membersDoc.pendingRequests : [],
  };
}

function buildPublicPreview(meta: StoredTeamMeta, memberCount: number, codeUsed: string): PublicTeamPreview {
  const matchingInvite = meta.invitations.find((inv) => inv.code === codeUsed);
  const expiresIso = matchingInvite?.expiresAt || meta.invitationExpiresAt;
  const expiredByTime = Boolean(expiresIso && Date.parse(expiresIso) < Date.now());
  const revoked = Boolean(matchingInvite?.revoked);
  const full = memberCount >= meta.maxMembers;
  const maxedUses = Boolean(matchingInvite && matchingInvite.maxUses > 0 && matchingInvite.usedCount >= matchingInvite.maxUses);

  return {
    teamId: meta.id,
    code: meta.code,
    name: meta.name,
    description: meta.description,
    category: meta.category,
    logoUrl: meta.logoUrl,
    memberCount,
    maxMembers: meta.maxMembers,
    privacy: meta.privacy,
    requireApproval: meta.requireApproval,
    acceptingMembers: !expiredByTime && !revoked && !full && !maxedUses,
    invitationExpired: expiredByTime || revoked || maxedUses,
    hasVaultEncryption: Boolean(meta.wrappedVaultKey),
  };
}

const ALLOWED_FILE_TYPES = new Set<SharedFileItem['type']>(['PDF', 'Design', 'Code', 'Deck', 'Document']);

export function createApiRouter(options?: {
  storage?: SharedStorageService;
  lookupLimitPerMin?: number;
  joinLimitPerMin?: number;
}): Router {
  const router = express.Router();
  const storage = options?.storage ?? getSharedStorage();
  const rateLimiter = new SlidingWindowRateLimiter();
  const lookupLimit = options?.lookupLimitPerMin ?? 25;
  const joinLimit = options?.joinLimitPerMin ?? 15;

  router.use(express.json({ limit: '1mb' }));

  // CSRF check for cookie-authenticated state-changing endpoints
  router.use((req, res, next) => {
    if (!verifyCsrfProtection(req)) {
      res.status(403).json({ error: 'Cross-site request rejected. Include X-Requested-With header or Bearer token.' });
      return;
    }
    next();
  });

  async function bumpTeamSyncRevision(teamId: string): Promise<number> {
    const existing = await storage.readDoc<StoredTeamMeta>(STORAGE_PATHS.teamMeta(teamId));
    if (!existing) return 1;
    const updated = await storage.mutateDoc<StoredTeamMeta>(
      STORAGE_PATHS.teamMeta(teamId),
      existing.doc.data,
      (curr) => ({
        ...curr,
        syncRevision: (curr.syncRevision || 1) + 1,
        updatedAt: new Date().toISOString(),
      })
    );
    return updated.data.syncRevision;
  }

  async function recordActivity(
    teamId: string,
    teamName: string,
    entry: {
      icon: string;
      iconTone: ActivityItem['iconTone'];
      category: ActivityCategory;
      actor: string;
      action: string;
      target: string;
      detail?: string;
    }
  ): Promise<void> {
    const item: ActivityItem = {
      id: `act_${crypto.randomBytes(6).toString('hex')}`,
      icon: entry.icon,
      iconTone: entry.iconTone,
      category: entry.category,
      teamId,
      teamName,
      actor: entry.actor,
      action: entry.action,
      target: entry.target,
      detail: entry.detail,
      timeAgo: 'Just now',
      timestamp: Date.now(),
    };
    await storage.mutateDoc<ActivityItem[]>(
      STORAGE_PATHS.teamActivity(teamId),
      [],
      (list) => [item, ...list.slice(0, 149)]
    );
  }

  async function pushNotification(
    teamId: string,
    notif: Omit<NotificationItem, 'id' | 'timeAgo' | 'unread' | 'teamId'>
  ): Promise<void> {
    const nextItem: NotificationItem = {
      id: `ntf_${crypto.randomBytes(6).toString('hex')}`,
      teamId,
      title: notif.title,
      description: notif.description,
      route: notif.route,
      timeAgo: 'Just now',
      unread: true,
    };
    await storage.mutateDoc<StoredCollabDoc>(
      STORAGE_PATHS.teamCollab(teamId),
      { announcements: [], chatMessages: [], meetings: [], files: [], notifications: [] },
      (doc) => ({
        ...doc,
        notifications: [nextItem, ...doc.notifications.slice(0, 49)],
      })
    );
  }

  async function loadFullTeamSnapshot(teamId: string, currentMember: TeamMember) {
    const [metaRes, membersRes, projectsRes, tasksRes, expensesRes, activityRes, collabRes] =
      await Promise.all([
        storage.readDoc<StoredTeamMeta>(STORAGE_PATHS.teamMeta(teamId)),
        storage.readDoc<StoredMembersDoc>(STORAGE_PATHS.teamMembers(teamId)),
        storage.readDoc<ProjectItem[]>(STORAGE_PATHS.teamProjects(teamId)),
        storage.readDoc<StoredTasksDoc>(STORAGE_PATHS.teamTasks(teamId)),
        storage.readDoc<ExpenseItem[]>(STORAGE_PATHS.teamExpenses(teamId)),
        storage.readDoc<ActivityItem[]>(STORAGE_PATHS.teamActivity(teamId)),
        storage.readDoc<StoredCollabDoc>(STORAGE_PATHS.teamCollab(teamId)),
      ]);

    if (!metaRes || !membersRes) return null;

    const meta = metaRes.doc.data;
    const membersDoc = membersRes.doc.data;
    const projects = projectsRes?.doc.data ?? [];
    const tasksDoc = tasksRes?.doc.data ?? { tasks: [], todos: [] };
    const expenses = expensesRes?.doc.data ?? [];
    const activities = activityRes?.doc.data ?? [];
    const collab = collabRes?.doc.data ?? {
      announcements: [],
      chatMessages: [],
      meetings: [],
      files: [],
      notifications: [],
    };

    const team = toSafeClientTeam(meta, membersDoc, currentMember, metaRes.doc.revision);
    return {
      team,
      revision: team.revision ?? 1,
      revisions: {
        team: metaRes.doc.revision,
        members: membersRes.doc.revision,
        projects: projectsRes?.doc.revision ?? 0,
        tasks: tasksRes?.doc.revision ?? 0,
        expenses: expensesRes?.doc.revision ?? 0,
        activity: activityRes?.doc.revision ?? 0,
        collab: collabRes?.doc.revision ?? 0,
      },
      projects,
      tasks: tasksDoc.tasks,
      todos: tasksDoc.todos,
      expenses,
      activities,
      announcements: collab.announcements,
      chatMessages: collab.chatMessages,
      meetings: collab.meetings,
      files: collab.files,
      notifications: collab.notifications,
    };
  }

  function requireTeamAuth(requiredAction?: PermissionAction) {
    return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      const teamId = req.params.teamId;
      if (!isValidTeamId(teamId)) {
        res.status(400).json({ error: 'Invalid team identifier.' });
        return;
      }

      const rawToken = extractRequestTokenForTeam(req, teamId);
      if (!rawToken) {
        res.status(401).json({ error: 'Authorization required to access this team vault.' });
        return;
      }

      const payload = verifySessionToken(rawToken);
      if (!payload || payload.kind !== 'member' || payload.teamId !== teamId) {
        res.status(401).json({ error: 'Invalid or expired team session token.' });
        return;
      }

      const [metaRes, membersRes] = await Promise.all([
        storage.readDoc<StoredTeamMeta>(STORAGE_PATHS.teamMeta(teamId)),
        storage.readDoc<StoredMembersDoc>(STORAGE_PATHS.teamMembers(teamId)),
      ]);

      if (!metaRes || !membersRes) {
        res.status(404).json({ error: 'Team vault not found.' });
        return;
      }

      const meta = metaRes.doc.data;
      if (
        meta.revokedSessionIds.includes(payload.sid) ||
        meta.revokedMemberIds.includes(payload.memberId)
      ) {
        res.status(401).json({ error: 'Session has been revoked.' });
        return;
      }

      // Always resolve live member role from shared storage — never trust frontend or stale role claims!
      const member = membersRes.doc.data.members.find((m) => m.id === payload.memberId);
      if (!member) {
        res.status(403).json({ error: 'Membership not found or has been revoked.' });
        return;
      }

      if (requiredAction && !canPerform(member.role, requiredAction)) {
        res.status(403).json({
          error: `Role "${member.role}" is not authorized for this action.`,
        });
        return;
      }

      req.authCtx = {
        teamId,
        member,
        tokenPayload: payload,
        teamMeta: meta,
        teamRevision: metaRes.doc.revision,
      };
      next();
    };
  }

  function handleError(res: Response, err: unknown): void {
    if (err instanceof RevisionConflictError) {
      res.status(409).json({
        error: err.message,
        code: err.code,
        currentRevision: err.currentRevision,
        latestData: err.latestData,
      });
      return;
    }
    const message = err instanceof Error ? err.message : 'Unexpected server error';
    res.status(500).json({ error: message });
  }

  // ---------------------------------------------------------------------------
  // 1. HEALTH & SESSION RESTORATION
  // ---------------------------------------------------------------------------
  router.get('/health', (_req, res) => {
    res.json({
      ok: true,
      storageProvider: storage.providerName,
      encryptionKeyVersion: getEncryptionKeyVersion(),
      serverTime: new Date().toISOString(),
    });
  });

  router.get('/session', async (req, res) => {
    try {
      const jar = readSessionTokenJar(req);
      const authHeader = req.headers.authorization;
      if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
        const bearer = authHeader.slice(7).trim();
        const payload = verifySessionToken(bearer);
        if (payload?.teamId) {
          jar[payload.teamId] = bearer;
        }
      }

      const snapshots = [];
      const pendingRequests: { teamId: string; requestId: string; status: string }[] = [];

      for (const [teamId, token] of Object.entries(jar)) {
        const payload = verifySessionToken(token);
        if (!payload || payload.teamId !== teamId) continue;

        if (payload.kind === 'pending') {
          const membersRes = await storage.readDoc<StoredMembersDoc>(STORAGE_PATHS.teamMembers(teamId));
          const approved = membersRes?.doc.data.approvedSessions?.[payload.memberId];
          if (approved) {
            // Upgrade pending cookie to full member token automatically on refresh!
            const upgradedToken = signSessionToken({
              teamId,
              memberId: approved.memberId,
              role: approved.role,
              kind: 'member',
              ver: getEncryptionKeyVersion(),
            });
            jar[teamId] = upgradedToken;
            writeSessionTokenJar(req, res, jar);

            const member = membersRes?.doc.data.members.find((m) => m.id === approved.memberId);
            if (member) {
              const snap = await loadFullTeamSnapshot(teamId, member);
              if (snap) snapshots.push(snap);
            }
          } else {
            const rejected = membersRes?.doc.data.rejectedRequestIds?.includes(payload.memberId);
            pendingRequests.push({
              teamId,
              requestId: payload.memberId,
              status: rejected ? 'rejected' : 'pending',
            });
          }
          continue;
        }

        const [metaRes, membersRes] = await Promise.all([
          storage.readDoc<StoredTeamMeta>(STORAGE_PATHS.teamMeta(teamId)),
          storage.readDoc<StoredMembersDoc>(STORAGE_PATHS.teamMembers(teamId)),
        ]);
        if (!metaRes || !membersRes) continue;
        if (
          metaRes.doc.data.revokedSessionIds.includes(payload.sid) ||
          metaRes.doc.data.revokedMemberIds.includes(payload.memberId)
        ) {
          continue;
        }
        const member = membersRes.doc.data.members.find((m) => m.id === payload.memberId);
        if (!member) continue;
        const snap = await loadFullTeamSnapshot(teamId, member);
        if (snap) snapshots.push(snap);
      }

      res.json({
        storageProvider: storage.providerName,
        teams: snapshots,
        pendingRequests,
      });
    } catch (err) {
      handleError(res, err);
    }
  });

  // ---------------------------------------------------------------------------
  // 2. CREATE TEAM — POST /api/teams
  // ---------------------------------------------------------------------------
  router.post('/teams', async (req, res) => {
    try {
      const name = sanitizeText(req.body?.name, 80);
      const description = sanitizeText(req.body?.description, 500);
      const category = sanitizeText(req.body?.category, 60) || 'Product Team';
      const logoUrl = sanitizeText(req.body?.logoUrl, 350_000);
      const leaderName = sanitizeText(req.body?.leaderName, 80);
      const leaderEmail = sanitizeText(req.body?.leaderEmail, 120);
      const privacy: 'Private' | 'Public' = req.body?.privacy === 'Public' ? 'Public' : 'Private';
      const requireApproval = req.body?.requireApproval !== false;
      const maxMembers = Math.max(2, Math.min(200, Number(req.body?.maxMembers) || 15));
      const wrappedVaultKey = req.body?.wrappedVaultKey as WrappedVaultKey | undefined;
      const initialInvitees: string[] = Array.isArray(req.body?.invitees)
        ? req.body.invitees.slice(0, 20).map((s: unknown) => sanitizeText(s, 100)).filter(Boolean)
        : [];

      if (!name) {
        res.status(400).json({ error: 'Team name is required.' });
        return;
      }
      if (!leaderName) {
        res.status(400).json({ error: 'Team leader name is required.' });
        return;
      }
      if (!isSafeMediaUrl(logoUrl)) {
        res.status(400).json({ error: 'Invalid team logo URL.' });
        return;
      }

      const teamId = generateSecureTeamId();
      const nowIso = new Date().toISOString();
      const expiresIso = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
      const managementCredential = generateManagementCredential();
      const managementCredentialHash = hashCredential(managementCredential);
      const encVersion = wrappedVaultKey?.keyVersion || getEncryptionKeyVersion();

      let inviteCode = '';
      await storage.mutateDoc<TeamDirectoryIndex>(
        STORAGE_PATHS.directoryIndex,
        { byCode: {}, byTeamId: {} },
        (index) => {
          const existingCodes = new Set(Object.keys(index.byCode));
          inviteCode = generateUniqueSixDigitCode(existingCodes);
          const entry: TeamDirectoryEntry = {
            teamId,
            code: inviteCode,
            name,
            updatedAt: nowIso,
          };
          return {
            byCode: { ...index.byCode, [inviteCode]: entry },
            byTeamId: { ...index.byTeamId, [teamId]: entry },
          };
        }
      );

      const ownerId = `mem_${crypto.randomBytes(6).toString('hex')}`;
      const ownerMember: TeamMember = {
        id: ownerId,
        name: leaderName,
        email: leaderEmail,
        role: 'Team Owner',
        status: 'Online',
        avatarUrl: '',
        joinedAt: todayShort(),
        lastSeenAt: nowIso,
      };

      const extraMembers: TeamMember[] = initialInvitees.map((entry) => {
        const isEmail = entry.includes('@');
        return {
          id: `mem_${crypto.randomBytes(6).toString('hex')}`,
          name: isEmail ? entry.split('@')[0] : entry,
          email: isEmail ? entry : '',
          role: 'Member',
          status: 'Offline',
          avatarUrl: '',
          joinedAt: todayShort(),
        };
      });

      const primaryInvitation: TeamInvitation = {
        id: `inv_${crypto.randomBytes(6).toString('hex')}`,
        code: inviteCode,
        createdBy: leaderName,
        createdAt: nowIso,
        expiresAt: expiresIso,
        revoked: false,
        maxUses: maxMembers,
        usedCount: 0,
      };

      const meta: StoredTeamMeta = {
        id: teamId,
        code: makeTeamShortCode(name, inviteCode),
        inviteCode,
        name,
        category,
        description,
        logoUrl,
        maxMembers,
        privacy,
        requireApproval,
        leadName: leaderName,
        leadEmail: leaderEmail,
        progress: 0,
        createdAt: nowIso,
        updatedAt: nowIso,
        encryptionKeyVersion: encVersion,
        wrappedVaultKey,
        managementCredentialHash,
        invitationExpiresAt: expiresIso,
        invitations: [primaryInvitation],
        revokedSessionIds: [],
        revokedMemberIds: [],
        syncRevision: 1,
      };

      const membersDoc: StoredMembersDoc = {
        members: [ownerMember, ...extraMembers],
        pendingRequests: [],
        approvedSessions: {},
        rejectedRequestIds: [],
      };

      const initialActivity: ActivityItem[] = [
        {
          id: `act_${crypto.randomBytes(6).toString('hex')}`,
          icon: 'groups',
          iconTone: 'primary',
          category: 'workspace',
          teamId,
          teamName: name,
          actor: leaderName,
          action: 'created shared team vault',
          target: name,
          detail: `Code ${inviteCode} · ${privacy}${requireApproval ? ' · Approval required' : ''}`,
          timeAgo: 'Just now',
          timestamp: Date.now(),
        },
      ];

      await Promise.all([
        storage.writeDoc(STORAGE_PATHS.teamMeta(teamId), meta),
        storage.writeDoc(STORAGE_PATHS.teamMembers(teamId), membersDoc),
        storage.writeDoc<ProjectItem[]>(STORAGE_PATHS.teamProjects(teamId), []),
        storage.writeDoc<StoredTasksDoc>(STORAGE_PATHS.teamTasks(teamId), { tasks: [], todos: [] }),
        storage.writeDoc<ExpenseItem[]>(STORAGE_PATHS.teamExpenses(teamId), []),
        storage.writeDoc<ActivityItem[]>(STORAGE_PATHS.teamActivity(teamId), initialActivity),
        storage.writeDoc<StoredCollabDoc>(STORAGE_PATHS.teamCollab(teamId), {
          announcements: [],
          chatMessages: [],
          meetings: [],
          files: [],
          notifications: [],
        }),
      ]);

      const sessionToken = signSessionToken({
        teamId,
        memberId: ownerId,
        role: 'Team Owner',
        kind: 'member',
        ver: encVersion,
      });

      const jar = readSessionTokenJar(req);
      jar[teamId] = sessionToken;
      writeSessionTokenJar(req, res, jar);

      const snapshot = await loadFullTeamSnapshot(teamId, ownerMember);
      const baseUrl = getAppBaseUrl(req);

      res.status(201).json({
        teamId,
        inviteCode,
        inviteUrl: `${baseUrl}/?join=${inviteCode}#/join-team`,
        managementCredential,
        sessionToken,
        snapshot,
      });
    } catch (err) {
      handleError(res, err);
    }
  });

  // ---------------------------------------------------------------------------
  // 3. LOOKUP TEAM BY 6-DIGIT CODE — GET /api/teams/lookup?code=XXXXXX
  // ---------------------------------------------------------------------------
  router.get('/teams/lookup', async (req, res) => {
    try {
      const ip = getClientIp(req);
      const limitCheck = rateLimiter.check(`lookup:${ip}`, lookupLimit, 60_000);
      if (!limitCheck.allowed) {
        res.setHeader('Retry-After', String(limitCheck.retryAfterSec));
        res.status(429).json({
          error: `Too many lookup attempts. Please wait ${limitCheck.retryAfterSec}s before trying again.`,
        });
        return;
      }

      const code = sanitizeText(req.query.code, 12);
      if (!isValidSixDigitCode(code)) {
        res.status(400).json({ error: 'Please enter a valid 6-digit joining code.' });
        return;
      }

      const indexRes = await storage.readDoc<TeamDirectoryIndex>(STORAGE_PATHS.directoryIndex);
      const entry = indexRes?.doc.data.byCode[code];
      if (!entry) {
        res.status(404).json({ error: `No active team found for code ${code}.` });
        return;
      }

      const [metaRes, membersRes] = await Promise.all([
        storage.readDoc<StoredTeamMeta>(STORAGE_PATHS.teamMeta(entry.teamId)),
        storage.readDoc<StoredMembersDoc>(STORAGE_PATHS.teamMembers(entry.teamId)),
      ]);
      if (!metaRes || !membersRes) {
        res.status(404).json({ error: `No active team found for code ${code}.` });
        return;
      }

      const preview = buildPublicPreview(metaRes.doc.data, membersRes.doc.data.members.length, code);
      res.json({ team: preview });
    } catch (err) {
      handleError(res, err);
    }
  });

  // ---------------------------------------------------------------------------
  // 4. JOIN TEAM / SUBMIT JOIN REQUEST — POST /api/teams/join
  // ---------------------------------------------------------------------------
  router.post('/teams/join', async (req, res) => {
    try {
      const ip = getClientIp(req);
      const limitCheck = rateLimiter.check(`join:${ip}`, joinLimit, 60_000);
      if (!limitCheck.allowed) {
        res.setHeader('Retry-After', String(limitCheck.retryAfterSec));
        res.status(429).json({
          error: `Too many join attempts. Please wait ${limitCheck.retryAfterSec}s.`,
        });
        return;
      }

      const code = sanitizeText(req.body?.code, 12);
      const displayName = sanitizeText(req.body?.displayName, 80);
      const email = sanitizeText(req.body?.email, 120);

      if (!isValidSixDigitCode(code)) {
        res.status(400).json({ error: 'A valid 6-digit joining code is required.' });
        return;
      }
      if (!displayName) {
        res.status(400).json({ error: 'Your display name is required to join a team.' });
        return;
      }

      const indexRes = await storage.readDoc<TeamDirectoryIndex>(STORAGE_PATHS.directoryIndex);
      const entry = indexRes?.doc.data.byCode[code];
      if (!entry) {
        res.status(404).json({ error: 'Team code not found or has been revoked.' });
        return;
      }

      const [metaRes, membersRes] = await Promise.all([
        storage.readDoc<StoredTeamMeta>(STORAGE_PATHS.teamMeta(entry.teamId)),
        storage.readDoc<StoredMembersDoc>(STORAGE_PATHS.teamMembers(entry.teamId)),
      ]);
      if (!metaRes || !membersRes) {
        res.status(404).json({ error: 'Team vault not found.' });
        return;
      }

      const meta = metaRes.doc.data;
      const preview = buildPublicPreview(meta, membersRes.doc.data.members.length, code);
      if (preview.invitationExpired) {
        res.status(410).json({ error: 'This invitation code has expired or been revoked.' });
        return;
      }
      if (membersRes.doc.data.members.length >= meta.maxMembers) {
        res.status(409).json({ error: 'This team has reached its maximum member capacity.' });
        return;
      }

      // Update invitation usage counter
      await storage.mutateDoc<StoredTeamMeta>(
        STORAGE_PATHS.teamMeta(meta.id),
        meta,
        (curr) => ({
          ...curr,
          invitations: curr.invitations.map((inv) =>
            inv.code === code ? { ...inv, usedCount: inv.usedCount + 1 } : inv
          ),
          syncRevision: (curr.syncRevision || 1) + 1,
          updatedAt: new Date().toISOString(),
        })
      );

      if (meta.requireApproval) {
        const requestId = `req_${crypto.randomBytes(6).toString('hex')}`;
        const joinRequest: JoinRequest = {
          id: requestId,
          name: displayName,
          email,
          requestedAt: 'Just now',
          avatarUrl: '',
          invitationCode: code,
        };

        await storage.mutateDoc<StoredMembersDoc>(
          STORAGE_PATHS.teamMembers(meta.id),
          membersRes.doc.data,
          (doc) => ({
            ...doc,
            pendingRequests: [joinRequest, ...doc.pendingRequests],
          })
        );

        await Promise.all([
          recordActivity(meta.id, meta.name, {
            icon: 'person_add',
            iconTone: 'warning',
            category: 'members',
            actor: displayName,
            action: 'submitted a join request for',
            target: meta.name,
            detail: email || 'Awaiting leader approval',
          }),
          pushNotification(meta.id, {
            title: `Join request: ${displayName}`,
            description: `${displayName} requested to join ${meta.name} using code ${code}.`,
            route: 'members',
          }),
        ]);

        const pendingToken = signSessionToken(
          {
            teamId: meta.id,
            memberId: requestId,
            role: 'Member',
            kind: 'pending',
            ver: meta.encryptionKeyVersion,
          },
          60 * 60 * 24 * 3
        );

        const jar = readSessionTokenJar(req);
        jar[meta.id] = pendingToken;
        writeSessionTokenJar(req, res, jar);

        res.status(202).json({
          status: 'pending_approval',
          teamId: meta.id,
          teamName: meta.name,
          requestId,
          pendingToken,
          message: `Join request sent to ${meta.name}. You will gain access as soon as the Team Owner or Leader approves.`,
        });
        return;
      }

      // Direct join when team does not require leader approval
      const memberId = `mem_${crypto.randomBytes(6).toString('hex')}`;
      const newMember: TeamMember = {
        id: memberId,
        name: displayName,
        email,
        role: 'Member',
        status: 'Online',
        avatarUrl: '',
        joinedAt: todayShort(),
        lastSeenAt: new Date().toISOString(),
      };

      await storage.mutateDoc<StoredMembersDoc>(
        STORAGE_PATHS.teamMembers(meta.id),
        membersRes.doc.data,
        (doc) => ({
          ...doc,
          members: [...doc.members, newMember],
        })
      );

      await Promise.all([
        recordActivity(meta.id, meta.name, {
          icon: 'group_add',
          iconTone: 'success',
          category: 'members',
          actor: displayName,
          action: 'joined team',
          target: meta.name,
          detail: 'Member',
        }),
        pushNotification(meta.id, {
          title: `${displayName} joined ${meta.name}`,
          description: 'New member joined via 6-digit invitation code.',
          route: 'members',
        }),
      ]);

      const sessionToken = signSessionToken({
        teamId: meta.id,
        memberId,
        role: 'Member',
        kind: 'member',
        ver: meta.encryptionKeyVersion,
      });

      const jar = readSessionTokenJar(req);
      jar[meta.id] = sessionToken;
      writeSessionTokenJar(req, res, jar);

      const snapshot = await loadFullTeamSnapshot(meta.id, newMember);
      res.status(200).json({
        status: 'joined',
        teamId: meta.id,
        sessionToken,
        snapshot,
      });
    } catch (err) {
      handleError(res, err);
    }
  });

  // ---------------------------------------------------------------------------
  // 5. POLL PENDING JOIN APPROVAL — GET /api/teams/join-status
  // ---------------------------------------------------------------------------
  router.get('/teams/join-status', async (req, res) => {
    try {
      const teamId = sanitizeText(req.query.teamId, 64);
      const requestId = sanitizeText(req.query.requestId, 64);
      if (!isValidTeamId(teamId) || !requestId) {
        res.status(400).json({ error: 'teamId and requestId are required.' });
        return;
      }

      const rawToken = extractRequestTokenForTeam(req, teamId);
      const payload = rawToken ? verifySessionToken(rawToken) : null;
      if (!payload || payload.teamId !== teamId || payload.memberId !== requestId) {
        res.status(401).json({ error: 'Invalid pending request token.' });
        return;
      }

      const [metaRes, membersRes] = await Promise.all([
        storage.readDoc<StoredTeamMeta>(STORAGE_PATHS.teamMeta(teamId)),
        storage.readDoc<StoredMembersDoc>(STORAGE_PATHS.teamMembers(teamId)),
      ]);
      if (!metaRes || !membersRes) {
        res.status(404).json({ error: 'Team not found.' });
        return;
      }

      const approved = membersRes.doc.data.approvedSessions?.[requestId];
      if (approved) {
        const member = membersRes.doc.data.members.find((m) => m.id === approved.memberId);
        if (!member) {
          res.json({ status: 'revoked' });
          return;
        }
        const sessionToken = signSessionToken({
          teamId,
          memberId: member.id,
          role: member.role,
          kind: 'member',
          ver: metaRes.doc.data.encryptionKeyVersion,
        });
        const jar = readSessionTokenJar(req);
        jar[teamId] = sessionToken;
        writeSessionTokenJar(req, res, jar);

        const snapshot = await loadFullTeamSnapshot(teamId, member);
        res.json({
          status: 'approved',
          sessionToken,
          snapshot,
        });
        return;
      }

      if (membersRes.doc.data.rejectedRequestIds?.includes(requestId)) {
        res.json({ status: 'rejected' });
        return;
      }

      res.json({ status: 'pending' });
    } catch (err) {
      handleError(res, err);
    }
  });

  // ---------------------------------------------------------------------------
  // 6. TEAM DETAILS — GET / PATCH / DELETE /api/teams/:teamId
  // ---------------------------------------------------------------------------
  router.get('/teams/:teamId', requireTeamAuth('read_team'), async (req, res) => {
    try {
      const ctx = req.authCtx!;
      const snapshot = await loadFullTeamSnapshot(ctx.teamId, ctx.member);
      if (!snapshot) {
        res.status(404).json({ error: 'Team vault not found.' });
        return;
      }
      res.json(snapshot);
    } catch (err) {
      handleError(res, err);
    }
  });

  router.patch('/teams/:teamId', requireTeamAuth('manage_team'), async (req, res) => {
    try {
      const ctx = req.authCtx!;
      const expectedRevision =
        typeof req.body?.expectedRevision === 'number' ? req.body.expectedRevision : undefined;

      const updatedMeta = await storage.mutateDoc<StoredTeamMeta>(
        STORAGE_PATHS.teamMeta(ctx.teamId),
        ctx.teamMeta,
        (curr) => {
          if (expectedRevision !== undefined && curr.syncRevision !== expectedRevision) {
            throw new RevisionConflictError(
              'Team settings were updated by another member. Reload latest version and retry.',
              curr.syncRevision,
              curr
            );
          }
          const nextName = req.body?.name !== undefined ? sanitizeText(req.body.name, 80) || curr.name : curr.name;
          const nextDesc =
            req.body?.description !== undefined ? sanitizeText(req.body.description, 500) : curr.description;
          const nextMax =
            req.body?.maxMembers !== undefined
              ? Math.max(2, Math.min(200, Number(req.body.maxMembers) || curr.maxMembers))
              : curr.maxMembers;
          const nextPrivacy =
            req.body?.privacy === 'Public' || req.body?.privacy === 'Private'
              ? req.body.privacy
              : curr.privacy;
          const nextApproval =
            typeof req.body?.requireApproval === 'boolean'
              ? req.body.requireApproval
              : curr.requireApproval;
          const nextWrappedKey =
            req.body?.wrappedVaultKey && isOwnerRole(ctx.member.role)
              ? (req.body.wrappedVaultKey as WrappedVaultKey)
              : curr.wrappedVaultKey;

          return {
            ...curr,
            name: nextName,
            description: nextDesc,
            maxMembers: nextMax,
            privacy: nextPrivacy,
            requireApproval: nextApproval,
            wrappedVaultKey: nextWrappedKey,
            syncRevision: (curr.syncRevision || 1) + 1,
            updatedAt: new Date().toISOString(),
          };
        }
      );

      await recordActivity(ctx.teamId, updatedMeta.data.name, {
        icon: 'tune',
        iconTone: 'primary',
        category: 'workspace',
        actor: ctx.member.name,
        action: 'updated settings for',
        target: updatedMeta.data.name,
      });

      const snapshot = await loadFullTeamSnapshot(ctx.teamId, ctx.member);
      res.json(snapshot);
    } catch (err) {
      handleError(res, err);
    }
  });

  router.delete('/teams/:teamId', requireTeamAuth('delete_team'), async (req, res) => {
    try {
      const ctx = req.authCtx!;
      // Archive final backup before deletion
      const snap = await loadFullTeamSnapshot(ctx.teamId, ctx.member);
      if (snap) {
        const stamp = new Date().toISOString().replace(/[:.]/g, '-');
        await storage.writeDoc(STORAGE_PATHS.teamBackupFile(ctx.teamId, `final-${stamp}`), snap);
      }

      // Remove directory lookup entries
      await storage.mutateDoc<TeamDirectoryIndex>(
        STORAGE_PATHS.directoryIndex,
        { byCode: {}, byTeamId: {} },
        (index) => {
          const nextByCode = { ...index.byCode };
          for (const [c, entry] of Object.entries(nextByCode)) {
            if (entry.teamId === ctx.teamId) delete nextByCode[c];
          }
          const nextByTeam = { ...index.byTeamId };
          delete nextByTeam[ctx.teamId];
          return { byCode: nextByCode, byTeamId: nextByTeam };
        }
      );

      await storage.deletePrefix(`team-hub/teams/${ctx.teamId}`);

      const jar = readSessionTokenJar(req);
      delete jar[ctx.teamId];
      writeSessionTokenJar(req, res, jar);

      res.json({ ok: true, deletedTeamId: ctx.teamId });
    } catch (err) {
      handleError(res, err);
    }
  });

  // ---------------------------------------------------------------------------
  // 7. MEMBERS & APPROVALS — /api/teams/:teamId/members & /approve
  // ---------------------------------------------------------------------------
  router.get('/teams/:teamId/members', requireTeamAuth('read_team'), async (req, res) => {
    try {
      const ctx = req.authCtx!;
      const membersRes = await storage.readDoc<StoredMembersDoc>(STORAGE_PATHS.teamMembers(ctx.teamId));
      const doc = membersRes?.doc.data ?? {
        members: [],
        pendingRequests: [],
        approvedSessions: {},
        rejectedRequestIds: [],
      };
      res.json({
        revision: membersRes?.doc.revision ?? 0,
        members: computeMemberPresence(doc.members),
        pendingRequests: isLeaderOrAbove(ctx.member.role) ? doc.pendingRequests : [],
      });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.post('/teams/:teamId/members', requireTeamAuth('manage_members'), async (req, res) => {
    try {
      const ctx = req.authCtx!;
      const name = sanitizeText(req.body?.name, 80);
      const email = sanitizeText(req.body?.email, 120);
      const requestedRole = normalizeRole(sanitizeText(req.body?.role, 30));
      const role: MemberRole = requestedRole === 'Team Owner' ? 'Team Leader' : requestedRole;

      if (!name && !email) {
        res.status(400).json({ error: 'Member name or email is required.' });
        return;
      }

      const memberId = `mem_${crypto.randomBytes(6).toString('hex')}`;
      const newMember: TeamMember = {
        id: memberId,
        name: name || email.split('@')[0],
        email,
        role,
        status: 'Offline',
        avatarUrl: '',
        joinedAt: todayShort(),
      };

      await storage.mutateDoc<StoredMembersDoc>(
        STORAGE_PATHS.teamMembers(ctx.teamId),
        { members: [], pendingRequests: [], approvedSessions: {}, rejectedRequestIds: [] },
        (doc) => {
          if (doc.members.length >= ctx.teamMeta.maxMembers) {
            throw new Error(`Team member limit (${ctx.teamMeta.maxMembers}) reached.`);
          }
          return { ...doc, members: [...doc.members, newMember] };
        }
      );

      await Promise.all([
        bumpTeamSyncRevision(ctx.teamId),
        recordActivity(ctx.teamId, ctx.teamMeta.name, {
          icon: 'person_add',
          iconTone: 'success',
          category: 'members',
          actor: ctx.member.name,
          action: 'added member',
          target: newMember.name,
          detail: role,
        }),
      ]);

      const snapshot = await loadFullTeamSnapshot(ctx.teamId, ctx.member);
      res.status(201).json({ member: newMember, snapshot });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.patch('/teams/:teamId/members/:memberId', requireTeamAuth('manage_members'), async (req, res) => {
    try {
      const ctx = req.authCtx!;
      const targetId = req.params.memberId;
      const nextRole = normalizeRole(sanitizeText(req.body?.role, 30));
      if (nextRole === 'Team Owner') {
        res.status(403).json({ error: 'Cannot assign Team Owner role through this endpoint.' });
        return;
      }

      let updatedName = '';
      await storage.mutateDoc<StoredMembersDoc>(
        STORAGE_PATHS.teamMembers(ctx.teamId),
        { members: [], pendingRequests: [], approvedSessions: {}, rejectedRequestIds: [] },
        (doc) => ({
          ...doc,
          members: doc.members.map((m) => {
            if (m.id !== targetId) return m;
            if (m.role === 'Team Owner') {
              throw new Error('Team Owner role cannot be modified.');
            }
            updatedName = m.name;
            return { ...m, role: nextRole };
          }),
        })
      );

      await Promise.all([
        bumpTeamSyncRevision(ctx.teamId),
        recordActivity(ctx.teamId, ctx.teamMeta.name, {
          icon: 'admin_panel_settings',
          iconTone: 'primary',
          category: 'security',
          actor: ctx.member.name,
          action: 'updated role for',
          target: updatedName || targetId,
          detail: nextRole,
        }),
      ]);

      const snapshot = await loadFullTeamSnapshot(ctx.teamId, ctx.member);
      res.json(snapshot);
    } catch (err) {
      handleError(res, err);
    }
  });

  router.delete('/teams/:teamId/members/:memberId', requireTeamAuth('manage_members'), async (req, res) => {
    try {
      const ctx = req.authCtx!;
      const targetId = req.params.memberId;
      let removedName = '';

      await storage.mutateDoc<StoredMembersDoc>(
        STORAGE_PATHS.teamMembers(ctx.teamId),
        { members: [], pendingRequests: [], approvedSessions: {}, rejectedRequestIds: [] },
        (doc) => {
          const target = doc.members.find((m) => m.id === targetId);
          if (!target) throw new Error('Member not found.');
          if (target.role === 'Team Owner') throw new Error('Cannot remove Team Owner.');
          removedName = target.name;
          return {
            ...doc,
            members: doc.members.filter((m) => m.id !== targetId),
          };
        }
      );

      // Revoke member's active sessions immediately on server
      await storage.mutateDoc<StoredTeamMeta>(
        STORAGE_PATHS.teamMeta(ctx.teamId),
        ctx.teamMeta,
        (curr) => ({
          ...curr,
          revokedMemberIds: Array.from(new Set([...curr.revokedMemberIds, targetId])),
          syncRevision: (curr.syncRevision || 1) + 1,
          updatedAt: new Date().toISOString(),
        })
      );

      await recordActivity(ctx.teamId, ctx.teamMeta.name, {
        icon: 'person_remove',
        iconTone: 'warning',
        category: 'security',
        actor: ctx.member.name,
        action: 'removed member & revoked access for',
        target: removedName || targetId,
      });

      const snapshot = await loadFullTeamSnapshot(ctx.teamId, ctx.member);
      res.json(snapshot);
    } catch (err) {
      handleError(res, err);
    }
  });

  router.post('/teams/:teamId/approve', requireTeamAuth('approve_requests'), async (req, res) => {
    try {
      const ctx = req.authCtx!;
      const requestId = sanitizeText(req.body?.requestId, 64);
      const decision: 'approve' | 'reject' = req.body?.decision === 'reject' ? 'reject' : 'approve';
      const assignedRoleRaw = normalizeRole(sanitizeText(req.body?.role, 30) || 'Member');
      const assignedRole: MemberRole = assignedRoleRaw === 'Team Owner' ? 'Member' : assignedRoleRaw;

      if (!requestId) {
        res.status(400).json({ error: 'requestId is required.' });
        return;
      }

      let targetRequest: JoinRequest | undefined;
      let createdMember: TeamMember | undefined;

      await storage.mutateDoc<StoredMembersDoc>(
        STORAGE_PATHS.teamMembers(ctx.teamId),
        { members: [], pendingRequests: [], approvedSessions: {}, rejectedRequestIds: [] },
        (doc) => {
          targetRequest = doc.pendingRequests.find((r) => r.id === requestId);
          if (!targetRequest) {
            throw new Error('Join request not found or already processed.');
          }
          const remaining = doc.pendingRequests.filter((r) => r.id !== requestId);
          if (decision === 'reject') {
            return {
              ...doc,
              pendingRequests: remaining,
              rejectedRequestIds: [...(doc.rejectedRequestIds || []), requestId],
            };
          }
          if (doc.members.length >= ctx.teamMeta.maxMembers) {
            throw new Error(`Cannot approve: team capacity (${ctx.teamMeta.maxMembers}) reached.`);
          }
          const memberId = `mem_${crypto.randomBytes(6).toString('hex')}`;
          createdMember = {
            id: memberId,
            name: targetRequest.name,
            email: targetRequest.email,
            role: assignedRole,
            status: 'Online',
            avatarUrl: targetRequest.avatarUrl || '',
            joinedAt: todayShort(),
            lastSeenAt: new Date().toISOString(),
          };
          return {
            ...doc,
            members: [...doc.members, createdMember],
            pendingRequests: remaining,
            approvedSessions: {
              ...(doc.approvedSessions || {}),
              [requestId]: {
                memberId,
                role: assignedRole,
                approvedAt: new Date().toISOString(),
              },
            },
          };
        }
      );

      await Promise.all([
        bumpTeamSyncRevision(ctx.teamId),
        recordActivity(ctx.teamId, ctx.teamMeta.name, {
          icon: decision === 'approve' ? 'how_to_reg' : 'person_off',
          iconTone: decision === 'approve' ? 'success' : 'warning',
          category: 'members',
          actor: ctx.member.name,
          action: decision === 'approve' ? 'approved join request from' : 'declined join request from',
          target: targetRequest?.name || requestId,
          detail: decision === 'approve' ? assignedRole : undefined,
        }),
      ]);

      const snapshot = await loadFullTeamSnapshot(ctx.teamId, ctx.member);
      res.json({
        decision,
        member: createdMember,
        snapshot,
      });
    } catch (err) {
      handleError(res, err);
    }
  });

  // ---------------------------------------------------------------------------
  // 8. INVITATIONS — POST /api/teams/:teamId/invitations
  // ---------------------------------------------------------------------------
  router.post('/teams/:teamId/invitations', requireTeamAuth('manage_invitations'), async (req, res) => {
    try {
      const ctx = req.authCtx!;
      const action: 'rotate' | 'create' | 'revoke' =
        req.body?.action === 'revoke'
          ? 'revoke'
          : req.body?.action === 'create'
            ? 'create'
            : 'rotate';
      const expiresInHours = Math.max(1, Math.min(720, Number(req.body?.expiresInHours) || 168));
      const maxUses = Math.max(1, Math.min(200, Number(req.body?.maxUses) || ctx.teamMeta.maxMembers));

      if (action === 'revoke') {
        const invitationId = sanitizeText(req.body?.invitationId, 64);
        let revokedCode = '';
        await storage.mutateDoc<StoredTeamMeta>(
          STORAGE_PATHS.teamMeta(ctx.teamId),
          ctx.teamMeta,
          (curr) => ({
            ...curr,
            invitations: curr.invitations.map((inv) => {
              if (inv.id === invitationId) {
                revokedCode = inv.code;
                return { ...inv, revoked: true };
              }
              return inv;
            }),
            syncRevision: (curr.syncRevision || 1) + 1,
            updatedAt: new Date().toISOString(),
          })
        );
        if (revokedCode) {
          await storage.mutateDoc<TeamDirectoryIndex>(
            STORAGE_PATHS.directoryIndex,
            { byCode: {}, byTeamId: {} },
            (index) => {
              const nextByCode = { ...index.byCode };
              delete nextByCode[revokedCode];
              return { ...index, byCode: nextByCode };
            }
          );
        }
        await recordActivity(ctx.teamId, ctx.teamMeta.name, {
          icon: 'link_off',
          iconTone: 'warning',
          category: 'security',
          actor: ctx.member.name,
          action: 'revoked invitation code',
          target: revokedCode || invitationId,
        });
        const snapshot = await loadFullTeamSnapshot(ctx.teamId, ctx.member);
        res.json({ snapshot });
        return;
      }

      // Generate a brand-new unique 6-digit code in the shared directory
      let newCode = '';
      const nowIso = new Date().toISOString();
      const expiresAt = new Date(Date.now() + expiresInHours * 60 * 60 * 1000).toISOString();

      await storage.mutateDoc<TeamDirectoryIndex>(
        STORAGE_PATHS.directoryIndex,
        { byCode: {}, byTeamId: {} },
        (index) => {
          const nextByCode = { ...index.byCode };
          if (action === 'rotate') {
            delete nextByCode[ctx.teamMeta.inviteCode];
          }
          newCode = generateUniqueSixDigitCode(new Set(Object.keys(nextByCode)));
          const entry: TeamDirectoryEntry = {
            teamId: ctx.teamId,
            code: newCode,
            name: ctx.teamMeta.name,
            updatedAt: nowIso,
          };
          nextByCode[newCode] = entry;
          return {
            byCode: nextByCode,
            byTeamId: { ...index.byTeamId, [ctx.teamId]: entry },
          };
        }
      );

      const invitation: TeamInvitation = {
        id: `inv_${crypto.randomBytes(6).toString('hex')}`,
        code: newCode,
        createdBy: ctx.member.name,
        createdAt: nowIso,
        expiresAt,
        revoked: false,
        maxUses,
        usedCount: 0,
      };

      await storage.mutateDoc<StoredTeamMeta>(
        STORAGE_PATHS.teamMeta(ctx.teamId),
        ctx.teamMeta,
        (curr) => ({
          ...curr,
          inviteCode: newCode,
          invitationExpiresAt: expiresAt,
          invitations: [
            invitation,
            ...curr.invitations.map((inv) =>
              action === 'rotate' && inv.code === curr.inviteCode ? { ...inv, revoked: true } : inv
            ),
          ].slice(0, 20),
          syncRevision: (curr.syncRevision || 1) + 1,
          updatedAt: nowIso,
        })
      );

      await recordActivity(ctx.teamId, ctx.teamMeta.name, {
        icon: 'vpn_key',
        iconTone: 'primary',
        category: 'security',
        actor: ctx.member.name,
        action: action === 'rotate' ? 'rotated team invite code to' : 'created invitation code',
        target: newCode,
        detail: `Expires in ${expiresInHours}h`,
      });

      const snapshot = await loadFullTeamSnapshot(ctx.teamId, ctx.member);
      const baseUrl = getAppBaseUrl(req);
      res.status(201).json({
        invitation,
        inviteCode: newCode,
        inviteUrl: `${baseUrl}/?join=${newCode}#/join-team`,
        snapshot,
      });
    } catch (err) {
      handleError(res, err);
    }
  });

  // ---------------------------------------------------------------------------
  // 9. TASKS & TO-DOS — GET/POST/PATCH/DELETE /api/teams/:teamId/tasks
  // ---------------------------------------------------------------------------
  router.get('/teams/:teamId/tasks', requireTeamAuth('read_team'), async (req, res) => {
    try {
      const ctx = req.authCtx!;
      const tasksRes = await storage.readDoc<StoredTasksDoc>(STORAGE_PATHS.teamTasks(ctx.teamId));
      res.json({
        revision: tasksRes?.doc.revision ?? 0,
        tasks: tasksRes?.doc.data.tasks ?? [],
        todos: tasksRes?.doc.data.todos ?? [],
      });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.post('/teams/:teamId/tasks', requireTeamAuth('create_todo'), async (req, res) => {
    try {
      const ctx = req.authCtx!;
      const kind: 'board' | 'todo' = req.body?.kind === 'todo' ? 'todo' : 'board';
      const title = sanitizeText(req.body?.title, 180);
      if (!title) {
        res.status(400).json({ error: 'Task title is required.' });
        return;
      }

      const priority: TaskPriority =
        req.body?.priority === 'High' || req.body?.priority === 'Low' ? req.body.priority : 'Medium';
      const dueDate = sanitizeText(req.body?.dueDate, 40) || 'No due date';
      const expectedRevision =
        typeof req.body?.expectedRevision === 'number' ? req.body.expectedRevision : undefined;

      // Assigning tasks to another member requires Leader/Owner; Members default to themselves
      const requestedAssignee = sanitizeText(req.body?.assigneeName, 80);
      const assigneeName =
        requestedAssignee && (canPerform(ctx.member.role, 'assign_tasks') || requestedAssignee === ctx.member.name)
          ? requestedAssignee
          : ctx.member.name;

      let createdBoardTask: TaskItem | undefined;
      let createdTodo: TodoItem | undefined;

      const updatedDoc = await storage.mutateDoc<StoredTasksDoc>(
        STORAGE_PATHS.teamTasks(ctx.teamId),
        { tasks: [], todos: [] },
        (doc) => {
          if (kind === 'todo') {
            createdTodo = {
              id: `todo_${crypto.randomBytes(6).toString('hex')}`,
              teamId: ctx.teamId,
              title,
              notes: sanitizeText(req.body?.notes, 1000),
              encryptedNotes: req.body?.encryptedNotes as EncryptedEnvelope | undefined,
              completed: false,
              priority,
              dueDate: sanitizeText(req.body?.dueDate, 40),
              assigneeName,
              createdAt: todayShort(),
            };
            return { ...doc, todos: [createdTodo, ...doc.todos] };
          }
          const status: TaskStatus =
            req.body?.status === 'in_progress' ||
            req.body?.status === 'in_review' ||
            req.body?.status === 'completed'
              ? req.body.status
              : 'todo';
          createdBoardTask = {
            id: `tsk_${crypto.randomBytes(6).toString('hex')}`,
            teamId: ctx.teamId,
            title,
            description: sanitizeText(req.body?.description, 1000),
            encryptedDescription: req.body?.encryptedDescription as EncryptedEnvelope | undefined,
            status,
            priority,
            assigneeId: ctx.member.id,
            assigneeName,
            assigneeAvatar: '',
            dueDate,
            filesCount: 0,
            comments: [],
            updatedAt: new Date().toISOString(),
          };
          return { ...doc, tasks: [createdBoardTask, ...doc.tasks] };
        },
        { expectedRevision }
      );

      await Promise.all([
        bumpTeamSyncRevision(ctx.teamId),
        recordActivity(ctx.teamId, ctx.teamMeta.name, {
          icon: kind === 'todo' ? 'edit_note' : 'add_task',
          iconTone: 'primary',
          category: 'tasks',
          actor: ctx.member.name,
          action: kind === 'todo' ? 'wrote task' : 'created board task',
          target: title,
          detail: `${priority} priority`,
        }),
      ]);

      const snapshot = await loadFullTeamSnapshot(ctx.teamId, ctx.member);
      res.status(201).json({
        revision: updatedDoc.revision,
        task: createdBoardTask,
        todo: createdTodo,
        snapshot,
      });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.patch('/teams/:teamId/tasks/:taskId', requireTeamAuth('update_assigned_task'), async (req, res) => {
    try {
      const ctx = req.authCtx!;
      const taskId = req.params.taskId;
      const expectedRevision =
        typeof req.body?.expectedRevision === 'number' ? req.body.expectedRevision : undefined;

      let activityAction = 'updated task';
      let activityTarget = taskId;
      let activityTone: ActivityItem['iconTone'] = 'primary';

      const updatedDoc = await storage.mutateDoc<StoredTasksDoc>(
        STORAGE_PATHS.teamTasks(ctx.teamId),
        { tasks: [], todos: [] },
        (doc) => {
          // Check board tasks first
          const boardIdx = doc.tasks.findIndex((t) => t.id === taskId);
          if (boardIdx !== -1) {
            const target = doc.tasks[boardIdx];
            const isAssignedToCaller =
              target.assigneeId === ctx.member.id || target.assigneeName === ctx.member.name;
            if (!canPerform(ctx.member.role, 'assign_tasks') && !isAssignedToCaller) {
              throw new Error('Members can only update tasks assigned to them.');
            }
            const nextStatus: TaskStatus =
              req.body?.status === 'todo' ||
              req.body?.status === 'in_progress' ||
              req.body?.status === 'in_review' ||
              req.body?.status === 'completed'
                ? req.body.status
                : target.status;
            const nextPriority: TaskPriority =
              req.body?.priority === 'High' || req.body?.priority === 'Medium' || req.body?.priority === 'Low'
                ? req.body.priority
                : target.priority;
            const commentText = sanitizeText(req.body?.comment, 500);
            const nextComments = commentText
              ? [
                  ...target.comments,
                  {
                    id: `cmt_${crypto.randomBytes(5).toString('hex')}`,
                    authorName: ctx.member.name,
                    authorAvatar: '',
                    text: commentText,
                    createdAt: 'Just now',
                  },
                ]
              : target.comments;

            const updated: TaskItem = {
              ...target,
              title: req.body?.title !== undefined ? sanitizeText(req.body.title, 180) || target.title : target.title,
              description:
                req.body?.description !== undefined
                  ? sanitizeText(req.body.description, 1000)
                  : target.description,
              encryptedDescription:
                req.body?.encryptedDescription !== undefined
                  ? (req.body.encryptedDescription as EncryptedEnvelope)
                  : target.encryptedDescription,
              status: nextStatus,
              priority: nextPriority,
              dueDate: req.body?.dueDate !== undefined ? sanitizeText(req.body.dueDate, 40) : target.dueDate,
              comments: nextComments,
              updatedAt: new Date().toISOString(),
            };
            activityTarget = updated.title;
            if (nextStatus === 'completed' && target.status !== 'completed') {
              activityAction = 'completed task';
              activityTone = 'success';
            }
            const nextTasks = [...doc.tasks];
            nextTasks[boardIdx] = updated;
            return { ...doc, tasks: nextTasks };
          }

          // Otherwise check To-Do List items
          const todoIdx = doc.todos.findIndex((t) => t.id === taskId);
          if (todoIdx !== -1) {
            const target = doc.todos[todoIdx];
            const nextCompleted =
              typeof req.body?.completed === 'boolean' ? req.body.completed : target.completed;
            const nextPriority: TaskPriority =
              req.body?.priority === 'High' || req.body?.priority === 'Medium' || req.body?.priority === 'Low'
                ? req.body.priority
                : target.priority;
            const updated: TodoItem = {
              ...target,
              title: req.body?.title !== undefined ? sanitizeText(req.body.title, 180) || target.title : target.title,
              notes: req.body?.notes !== undefined ? sanitizeText(req.body.notes, 1000) : target.notes,
              encryptedNotes:
                req.body?.encryptedNotes !== undefined
                  ? (req.body.encryptedNotes as EncryptedEnvelope)
                  : target.encryptedNotes,
              completed: nextCompleted,
              completedAt: nextCompleted ? todayShort() : undefined,
              priority: nextPriority,
              dueDate: req.body?.dueDate !== undefined ? sanitizeText(req.body.dueDate, 40) : target.dueDate,
              assigneeName:
                req.body?.assigneeName !== undefined
                  ? sanitizeText(req.body.assigneeName, 80)
                  : target.assigneeName,
            };
            activityTarget = updated.title;
            if (nextCompleted && !target.completed) {
              activityAction = 'completed task';
              activityTone = 'success';
            }
            const nextTodos = [...doc.todos];
            nextTodos[todoIdx] = updated;
            return { ...doc, todos: nextTodos };
          }

          throw new Error('Task not found.');
        },
        { expectedRevision }
      );

      const resolvedTone = activityTone as ActivityItem['iconTone'];
      await Promise.all([
        bumpTeamSyncRevision(ctx.teamId),
        recordActivity(ctx.teamId, ctx.teamMeta.name, {
          icon: resolvedTone === 'success' ? 'task_alt' : 'edit',
          iconTone: resolvedTone,
          category: 'tasks',
          actor: ctx.member.name,
          action: activityAction,
          target: activityTarget,
        }),
      ]);

      const snapshot = await loadFullTeamSnapshot(ctx.teamId, ctx.member);
      res.json({ revision: updatedDoc.revision, snapshot });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.delete('/teams/:teamId/tasks/:taskId', requireTeamAuth('update_assigned_task'), async (req, res) => {
    try {
      const ctx = req.authCtx!;
      const taskId = req.params.taskId;
      let removedTitle = taskId;

      await storage.mutateDoc<StoredTasksDoc>(
        STORAGE_PATHS.teamTasks(ctx.teamId),
        { tasks: [], todos: [] },
        (doc) => {
          const foundBoard = doc.tasks.find((t) => t.id === taskId);
          if (foundBoard) {
            if (!canPerform(ctx.member.role, 'assign_tasks') && foundBoard.assigneeId !== ctx.member.id) {
              throw new Error('Only Team Owners/Leaders or the assignee can delete this task.');
            }
            removedTitle = foundBoard.title;
            return { ...doc, tasks: doc.tasks.filter((t) => t.id !== taskId) };
          }
          const foundTodo = doc.todos.find((t) => t.id === taskId);
          if (foundTodo) {
            removedTitle = foundTodo.title;
            return { ...doc, todos: doc.todos.filter((t) => t.id !== taskId) };
          }
          return doc;
        }
      );

      await Promise.all([
        bumpTeamSyncRevision(ctx.teamId),
        recordActivity(ctx.teamId, ctx.teamMeta.name, {
          icon: 'delete_outline',
          iconTone: 'warning',
          category: 'tasks',
          actor: ctx.member.name,
          action: 'deleted task',
          target: removedTitle,
        }),
      ]);

      const snapshot = await loadFullTeamSnapshot(ctx.teamId, ctx.member);
      res.json(snapshot);
    } catch (err) {
      handleError(res, err);
    }
  });

  // ---------------------------------------------------------------------------
  // 10. PROJECTS — GET/POST/PATCH/DELETE /api/teams/:teamId/projects
  // ---------------------------------------------------------------------------
  router.get('/teams/:teamId/projects', requireTeamAuth('read_team'), async (req, res) => {
    try {
      const ctx = req.authCtx!;
      const projectsRes = await storage.readDoc<ProjectItem[]>(STORAGE_PATHS.teamProjects(ctx.teamId));
      res.json({
        revision: projectsRes?.doc.revision ?? 0,
        projects: projectsRes?.doc.data ?? [],
      });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.post('/teams/:teamId/projects', requireTeamAuth('manage_projects'), async (req, res) => {
    try {
      const ctx = req.authCtx!;
      const name = sanitizeText(req.body?.name, 120);
      if (!name) {
        res.status(400).json({ error: 'Project name is required.' });
        return;
      }
      const project: ProjectItem = {
        id: `prj_${crypto.randomBytes(6).toString('hex')}`,
        teamId: ctx.teamId,
        name,
        leadName: sanitizeText(req.body?.leadName, 80) || ctx.member.name,
        dueDate: sanitizeText(req.body?.dueDate, 40) || 'TBD',
        progress: 0,
        accent: 'primary',
        description: sanitizeText(req.body?.description, 600),
      };

      const expectedRevision =
        typeof req.body?.expectedRevision === 'number' ? req.body.expectedRevision : undefined;

      await storage.mutateDoc<ProjectItem[]>(
        STORAGE_PATHS.teamProjects(ctx.teamId),
        [],
        (list) => [project, ...list],
        { expectedRevision }
      );

      await Promise.all([
        bumpTeamSyncRevision(ctx.teamId),
        recordActivity(ctx.teamId, ctx.teamMeta.name, {
          icon: 'folder_open',
          iconTone: 'tertiary',
          category: 'projects',
          actor: ctx.member.name,
          action: 'created project',
          target: project.name,
          detail: `Lead: ${project.leadName}`,
        }),
      ]);

      const snapshot = await loadFullTeamSnapshot(ctx.teamId, ctx.member);
      res.status(201).json({ project, snapshot });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.patch('/teams/:teamId/projects/:projectId', requireTeamAuth('manage_projects'), async (req, res) => {
    try {
      const ctx = req.authCtx!;
      const projectId = req.params.projectId;
      const progress = Math.max(0, Math.min(100, Math.round(Number(req.body?.progress) || 0)));
      const expectedRevision =
        typeof req.body?.expectedRevision === 'number' ? req.body.expectedRevision : undefined;
      let targetName = projectId;

      await storage.mutateDoc<ProjectItem[]>(
        STORAGE_PATHS.teamProjects(ctx.teamId),
        [],
        (list) =>
          list.map((p) => {
            if (p.id !== projectId) return p;
            targetName = p.name;
            return { ...p, progress };
          }),
        { expectedRevision }
      );

      await Promise.all([
        bumpTeamSyncRevision(ctx.teamId),
        recordActivity(ctx.teamId, ctx.teamMeta.name, {
          icon: 'trending_up',
          iconTone: progress === 100 ? 'success' : 'tertiary',
          category: 'projects',
          actor: ctx.member.name,
          action: 'updated project progress for',
          target: targetName,
          detail: `${progress}%`,
        }),
      ]);

      const snapshot = await loadFullTeamSnapshot(ctx.teamId, ctx.member);
      res.json(snapshot);
    } catch (err) {
      handleError(res, err);
    }
  });

  router.delete('/teams/:teamId/projects/:projectId', requireTeamAuth('manage_projects'), async (req, res) => {
    try {
      const ctx = req.authCtx!;
      const projectId = req.params.projectId;
      let removedName = projectId;

      await storage.mutateDoc<ProjectItem[]>(
        STORAGE_PATHS.teamProjects(ctx.teamId),
        [],
        (list) => {
          const found = list.find((p) => p.id === projectId);
          if (found) removedName = found.name;
          return list.filter((p) => p.id !== projectId);
        }
      );

      await Promise.all([
        bumpTeamSyncRevision(ctx.teamId),
        recordActivity(ctx.teamId, ctx.teamMeta.name, {
          icon: 'folder_delete',
          iconTone: 'warning',
          category: 'projects',
          actor: ctx.member.name,
          action: 'deleted project',
          target: removedName,
        }),
      ]);

      const snapshot = await loadFullTeamSnapshot(ctx.teamId, ctx.member);
      res.json(snapshot);
    } catch (err) {
      handleError(res, err);
    }
  });

  // ---------------------------------------------------------------------------
  // 11. ACTIVITY & NOTIFICATIONS
  // ---------------------------------------------------------------------------
  router.get('/teams/:teamId/activity', requireTeamAuth('read_team'), async (req, res) => {
    try {
      const ctx = req.authCtx!;
      const actRes = await storage.readDoc<ActivityItem[]>(STORAGE_PATHS.teamActivity(ctx.teamId));
      res.json({
        revision: actRes?.doc.revision ?? 0,
        activities: actRes?.doc.data ?? [],
      });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.get('/teams/:teamId/notifications', requireTeamAuth('read_team'), async (req, res) => {
    try {
      const ctx = req.authCtx!;
      const collabRes = await storage.readDoc<StoredCollabDoc>(STORAGE_PATHS.teamCollab(ctx.teamId));
      res.json({
        revision: collabRes?.doc.revision ?? 0,
        notifications: collabRes?.doc.data.notifications ?? [],
      });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.patch('/teams/:teamId/notifications', requireTeamAuth('read_team'), async (req, res) => {
    try {
      const ctx = req.authCtx!;
      const notificationId = sanitizeText(req.body?.id, 64);
      await storage.mutateDoc<StoredCollabDoc>(
        STORAGE_PATHS.teamCollab(ctx.teamId),
        { announcements: [], chatMessages: [], meetings: [], files: [], notifications: [] },
        (doc) => ({
          ...doc,
          notifications: doc.notifications.map((n) =>
            !notificationId || n.id === notificationId ? { ...n, unread: false } : n
          ),
        })
      );
      await bumpTeamSyncRevision(ctx.teamId);
      const snapshot = await loadFullTeamSnapshot(ctx.teamId, ctx.member);
      res.json(snapshot);
    } catch (err) {
      handleError(res, err);
    }
  });

  // ---------------------------------------------------------------------------
  // 12. CHAT, ANNOUNCEMENTS, MEETINGS, FILES, EXPENSES
  // ---------------------------------------------------------------------------
  router.get('/teams/:teamId/chat', requireTeamAuth('read_team'), async (req, res) => {
    try {
      const ctx = req.authCtx!;
      const collabRes = await storage.readDoc<StoredCollabDoc>(STORAGE_PATHS.teamCollab(ctx.teamId));
      res.json({
        revision: collabRes?.doc.revision ?? 0,
        messages: collabRes?.doc.data.chatMessages ?? [],
      });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.post('/teams/:teamId/chat', requireTeamAuth('chat'), async (req, res) => {
    try {
      const ctx = req.authCtx!;
      const text = sanitizeText(req.body?.text, 1200);
      const encryptedText = req.body?.encryptedText as EncryptedEnvelope | undefined;
      if (!text && !encryptedText) {
        res.status(400).json({ error: 'Message text is required.' });
        return;
      }

      const message: ChatMessage = {
        id: `msg_${crypto.randomBytes(6).toString('hex')}`,
        teamId: ctx.teamId,
        authorId: ctx.member.id,
        authorName: ctx.member.name,
        authorRole: ctx.member.role,
        text: text || '[Encrypted Vault Message]',
        encryptedText,
        createdAt: new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }),
        timestamp: Date.now(),
      };

      await storage.mutateDoc<StoredCollabDoc>(
        STORAGE_PATHS.teamCollab(ctx.teamId),
        { announcements: [], chatMessages: [], meetings: [], files: [], notifications: [] },
        (doc) => ({
          ...doc,
          chatMessages: [...doc.chatMessages.slice(-199), message],
        })
      );
      await bumpTeamSyncRevision(ctx.teamId);
      const snapshot = await loadFullTeamSnapshot(ctx.teamId, ctx.member);
      res.status(201).json({ message, snapshot });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.post('/teams/:teamId/announcements', requireTeamAuth('manage_announcements'), async (req, res) => {
    try {
      const ctx = req.authCtx!;
      const title = sanitizeText(req.body?.title, 120);
      const body = sanitizeText(req.body?.body, 1000);
      if (!title) {
        res.status(400).json({ error: 'Announcement title is required.' });
        return;
      }
      const announcement: TeamAnnouncement = {
        id: `ann_${crypto.randomBytes(6).toString('hex')}`,
        teamId: ctx.teamId,
        title,
        body,
        encryptedBody: req.body?.encryptedBody as EncryptedEnvelope | undefined,
        authorName: ctx.member.name,
        createdAt: todayShort(),
        pinned: req.body?.pinned !== false,
      };
      await storage.mutateDoc<StoredCollabDoc>(
        STORAGE_PATHS.teamCollab(ctx.teamId),
        { announcements: [], chatMessages: [], meetings: [], files: [], notifications: [] },
        (doc) => ({
          ...doc,
          announcements: [announcement, ...doc.announcements.slice(0, 29)],
        })
      );
      await Promise.all([
        bumpTeamSyncRevision(ctx.teamId),
        recordActivity(ctx.teamId, ctx.teamMeta.name, {
          icon: 'campaign',
          iconTone: 'primary',
          category: 'workspace',
          actor: ctx.member.name,
          action: 'posted announcement',
          target: title,
        }),
      ]);
      const snapshot = await loadFullTeamSnapshot(ctx.teamId, ctx.member);
      res.status(201).json({ announcement, snapshot });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.delete('/teams/:teamId/announcements/:id', requireTeamAuth('manage_announcements'), async (req, res) => {
    try {
      const ctx = req.authCtx!;
      await storage.mutateDoc<StoredCollabDoc>(
        STORAGE_PATHS.teamCollab(ctx.teamId),
        { announcements: [], chatMessages: [], meetings: [], files: [], notifications: [] },
        (doc) => ({
          ...doc,
          announcements: doc.announcements.filter((a) => a.id !== req.params.id),
        })
      );
      await bumpTeamSyncRevision(ctx.teamId);
      const snapshot = await loadFullTeamSnapshot(ctx.teamId, ctx.member);
      res.json(snapshot);
    } catch (err) {
      handleError(res, err);
    }
  });

  router.post('/teams/:teamId/meetings', requireTeamAuth('chat'), async (req, res) => {
    try {
      const ctx = req.authCtx!;
      const title = sanitizeText(req.body?.title, 120);
      const scheduledFor = sanitizeText(req.body?.scheduledFor, 80);
      const agenda = sanitizeText(req.body?.agenda, 500);
      const meetingLink = sanitizeText(req.body?.meetingLink, 300);
      if (!title || !scheduledFor) {
        res.status(400).json({ error: 'Meeting title and schedule time are required.' });
        return;
      }
      if (meetingLink && !isSafeMediaUrl(meetingLink)) {
        res.status(400).json({ error: 'Meeting link must be a valid http(s) URL.' });
        return;
      }
      const meeting: MeetingScheduleItem = {
        id: `mtg_${crypto.randomBytes(6).toString('hex')}`,
        teamId: ctx.teamId,
        title,
        scheduledFor,
        agenda,
        hostName: ctx.member.name,
        meetingLink,
        createdAt: todayShort(),
      };
      await storage.mutateDoc<StoredCollabDoc>(
        STORAGE_PATHS.teamCollab(ctx.teamId),
        { announcements: [], chatMessages: [], meetings: [], files: [], notifications: [] },
        (doc) => ({
          ...doc,
          meetings: [meeting, ...doc.meetings.slice(0, 49)],
        })
      );
      await Promise.all([
        bumpTeamSyncRevision(ctx.teamId),
        recordActivity(ctx.teamId, ctx.teamMeta.name, {
          icon: 'event',
          iconTone: 'tertiary',
          category: 'workspace',
          actor: ctx.member.name,
          action: 'scheduled meeting',
          target: title,
          detail: scheduledFor,
        }),
      ]);
      const snapshot = await loadFullTeamSnapshot(ctx.teamId, ctx.member);
      res.status(201).json({ meeting, snapshot });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.delete('/teams/:teamId/meetings/:id', requireTeamAuth('manage_announcements'), async (req, res) => {
    try {
      const ctx = req.authCtx!;
      await storage.mutateDoc<StoredCollabDoc>(
        STORAGE_PATHS.teamCollab(ctx.teamId),
        { announcements: [], chatMessages: [], meetings: [], files: [], notifications: [] },
        (doc) => ({
          ...doc,
          meetings: doc.meetings.filter((m) => m.id !== req.params.id),
        })
      );
      await bumpTeamSyncRevision(ctx.teamId);
      const snapshot = await loadFullTeamSnapshot(ctx.teamId, ctx.member);
      res.json(snapshot);
    } catch (err) {
      handleError(res, err);
    }
  });

  router.post('/teams/:teamId/files', requireTeamAuth('upload_file'), async (req, res) => {
    try {
      const ctx = req.authCtx!;
      const name = sanitizeText(req.body?.name, 160);
      const size = sanitizeText(req.body?.size, 32) || '1 KB';
      const type = req.body?.type as SharedFileItem['type'];
      const mimeType = sanitizeText(req.body?.mimeType, 100);
      const byteSize = Number(req.body?.byteSize) || 0;

      if (!name) {
        res.status(400).json({ error: 'File name is required.' });
        return;
      }
      if (/\.(exe|bat|cmd|sh|msi|dll|scr)$/i.test(name)) {
        res.status(400).json({ error: 'Executable file types are not permitted.' });
        return;
      }
      if (byteSize > 25 * 1024 * 1024) {
        res.status(413).json({ error: 'File exceeds the 25 MB upload limit.' });
        return;
      }

      const file: SharedFileItem = {
        id: `fil_${crypto.randomBytes(6).toString('hex')}`,
        teamId: ctx.teamId,
        name,
        size,
        type: ALLOWED_FILE_TYPES.has(type) ? type : 'Document',
        mimeType,
        uploadedBy: ctx.member.name,
        uploadedAt: todayShort(),
      };
      await storage.mutateDoc<StoredCollabDoc>(
        STORAGE_PATHS.teamCollab(ctx.teamId),
        { announcements: [], chatMessages: [], meetings: [], files: [], notifications: [] },
        (doc) => ({
          ...doc,
          files: [file, ...doc.files.slice(0, 99)],
        })
      );
      await Promise.all([
        bumpTeamSyncRevision(ctx.teamId),
        recordActivity(ctx.teamId, ctx.teamMeta.name, {
          icon: 'cloud_upload',
          iconTone: 'primary',
          category: 'workspace',
          actor: ctx.member.name,
          action: 'shared file',
          target: name,
          detail: size,
        }),
      ]);
      const snapshot = await loadFullTeamSnapshot(ctx.teamId, ctx.member);
      res.status(201).json({ file, snapshot });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.delete('/teams/:teamId/files/:id', requireTeamAuth('upload_file'), async (req, res) => {
    try {
      const ctx = req.authCtx!;
      await storage.mutateDoc<StoredCollabDoc>(
        STORAGE_PATHS.teamCollab(ctx.teamId),
        { announcements: [], chatMessages: [], meetings: [], files: [], notifications: [] },
        (doc) => ({
          ...doc,
          files: doc.files.filter((f) => f.id !== req.params.id),
        })
      );
      await bumpTeamSyncRevision(ctx.teamId);
      const snapshot = await loadFullTeamSnapshot(ctx.teamId, ctx.member);
      res.json(snapshot);
    } catch (err) {
      handleError(res, err);
    }
  });

  router.post('/teams/:teamId/expenses', requireTeamAuth('add_expense'), async (req, res) => {
    try {
      const ctx = req.authCtx!;
      const title = sanitizeText(req.body?.title, 140);
      const category = sanitizeText(req.body?.category, 60) || 'Operations';
      const amount = Number(req.body?.amount);
      const paidBy = sanitizeText(req.body?.paidBy, 80) || ctx.member.name;
      if (!title || !Number.isFinite(amount) || amount <= 0) {
        res.status(400).json({ error: 'Valid expense description and positive amount are required.' });
        return;
      }
      const expense: ExpenseItem = {
        id: `exp_${crypto.randomBytes(6).toString('hex')}`,
        teamId: ctx.teamId,
        title,
        category,
        amount: Math.round(amount * 100) / 100,
        paidBy,
        date: todayShort(),
        status: 'Pending Split',
      };
      await storage.mutateDoc<ExpenseItem[]>(
        STORAGE_PATHS.teamExpenses(ctx.teamId),
        [],
        (list) => [expense, ...list]
      );
      await Promise.all([
        bumpTeamSyncRevision(ctx.teamId),
        recordActivity(ctx.teamId, ctx.teamMeta.name, {
          icon: 'payments',
          iconTone: 'warning',
          category: 'workspace',
          actor: ctx.member.name,
          action: 'logged expense',
          target: title,
          detail: `$${expense.amount.toFixed(2)}`,
        }),
      ]);
      const snapshot = await loadFullTeamSnapshot(ctx.teamId, ctx.member);
      res.status(201).json({ expense, snapshot });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.patch('/teams/:teamId/expenses/:id', requireTeamAuth('add_expense'), async (req, res) => {
    try {
      const ctx = req.authCtx!;
      await storage.mutateDoc<ExpenseItem[]>(
        STORAGE_PATHS.teamExpenses(ctx.teamId),
        [],
        (list) =>
          list.map((e) =>
            e.id === req.params.id
              ? { ...e, status: e.status === 'Settled' ? 'Pending Split' : 'Settled' }
              : e
          )
      );
      await bumpTeamSyncRevision(ctx.teamId);
      const snapshot = await loadFullTeamSnapshot(ctx.teamId, ctx.member);
      res.json(snapshot);
    } catch (err) {
      handleError(res, err);
    }
  });

  router.delete('/teams/:teamId/expenses/:id', requireTeamAuth('add_expense'), async (req, res) => {
    try {
      const ctx = req.authCtx!;
      await storage.mutateDoc<ExpenseItem[]>(
        STORAGE_PATHS.teamExpenses(ctx.teamId),
        [],
        (list) => list.filter((e) => e.id !== req.params.id)
      );
      await bumpTeamSyncRevision(ctx.teamId);
      const snapshot = await loadFullTeamSnapshot(ctx.teamId, ctx.member);
      res.json(snapshot);
    } catch (err) {
      handleError(res, err);
    }
  });

  // ---------------------------------------------------------------------------
  // 13. GLOBAL SYNC — POST /api/teams/:teamId/sync
  // ---------------------------------------------------------------------------
  router.post('/teams/:teamId/sync', requireTeamAuth('read_team'), async (req, res) => {
    try {
      const ctx = req.authCtx!;
      const clientRevision = Number(req.body?.clientRevision) || 0;

      // Update member heartbeat presence (without bumping full data revision unnecessarily)
      await storage.mutateDoc<StoredMembersDoc>(
        STORAGE_PATHS.teamMembers(ctx.teamId),
        { members: [], pendingRequests: [], approvedSessions: {}, rejectedRequestIds: [] },
        (doc) => ({
          ...doc,
          members: doc.members.map((m) =>
            m.id === ctx.member.id
              ? { ...m, status: 'Online', lastSeenAt: new Date().toISOString() }
              : m
          ),
        })
      );

      const serverRev = Math.max(ctx.teamMeta.syncRevision || 1, ctx.teamRevision);
      if (clientRevision >= serverRev && req.body?.force !== true) {
        res.json({
          upToDate: true,
          revision: serverRev,
          syncedAt: new Date().toISOString(),
        });
        return;
      }

      const snapshot = await loadFullTeamSnapshot(ctx.teamId, ctx.member);
      res.json({
        upToDate: false,
        revision: snapshot?.revision ?? serverRev,
        syncedAt: new Date().toISOString(),
        snapshot,
      });
    } catch (err) {
      handleError(res, err);
    }
  });

  // ---------------------------------------------------------------------------
  // 14. SERVER BACKUPS, KEY ROTATION, CREDENTIAL RECOVERY, TOKEN REVOCATION
  // ---------------------------------------------------------------------------
  router.post('/teams/:teamId/backups', requireTeamAuth('manage_team'), async (req, res) => {
    try {
      const ctx = req.authCtx!;
      const snapshot = await loadFullTeamSnapshot(ctx.teamId, ctx.member);
      if (!snapshot) {
        res.status(404).json({ error: 'Team not found.' });
        return;
      }
      const stamp = new Date().toISOString().replace(/[:.]/g, '-');
      const logicalPath = STORAGE_PATHS.teamBackupFile(ctx.teamId, stamp);
      await storage.writeDoc(logicalPath, {
        createdBy: ctx.member.name,
        createdAt: new Date().toISOString(),
        snapshot,
      });
      await recordActivity(ctx.teamId, ctx.teamMeta.name, {
        icon: 'backup',
        iconTone: 'primary',
        category: 'security',
        actor: ctx.member.name,
        action: 'saved shared vault backup',
        target: `backup-${stamp}.json`,
      });
      res.status(201).json({
        ok: true,
        backupId: `backup-${stamp}.json`,
        createdAt: new Date().toISOString(),
      });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.get('/teams/:teamId/backups', requireTeamAuth('manage_team'), async (req, res) => {
    try {
      const ctx = req.authCtx!;
      const paths = await storage.listPaths(STORAGE_PATHS.teamBackupPrefix(ctx.teamId));
      const backups = paths
        .map((p) => p.split('/').pop() || p)
        .sort()
        .reverse()
        .slice(0, 20);
      res.json({ backups });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.post('/teams/:teamId/rotate-key', requireTeamAuth('rotate_keys'), async (req, res) => {
    try {
      const ctx = req.authCtx!;
      const wrappedVaultKey = req.body?.wrappedVaultKey as WrappedVaultKey | undefined;
      if (!wrappedVaultKey || wrappedVaultKey.alg !== 'PBKDF2-AES-256-GCM') {
        res.status(400).json({ error: 'Valid wrapped AES-256-GCM vault key is required.' });
        return;
      }

      const updated = await storage.mutateDoc<StoredTeamMeta>(
        STORAGE_PATHS.teamMeta(ctx.teamId),
        ctx.teamMeta,
        (curr) => ({
          ...curr,
          encryptionKeyVersion: (curr.encryptionKeyVersion || 1) + 1,
          wrappedVaultKey: {
            ...wrappedVaultKey,
            keyVersion: (curr.encryptionKeyVersion || 1) + 1,
          },
          syncRevision: (curr.syncRevision || 1) + 1,
          updatedAt: new Date().toISOString(),
        })
      );

      await recordActivity(ctx.teamId, ctx.teamMeta.name, {
        icon: 'enhanced_encryption',
        iconTone: 'success',
        category: 'security',
        actor: ctx.member.name,
        action: 'rotated Team Vault encryption key to',
        target: `v${updated.data.encryptionKeyVersion}`,
      });

      const snapshot = await loadFullTeamSnapshot(ctx.teamId, ctx.member);
      res.json({
        encryptionKeyVersion: updated.data.encryptionKeyVersion,
        snapshot,
      });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.post('/teams/:teamId/recover-credential', async (req, res) => {
    try {
      const teamId = req.params.teamId;
      if (!isValidTeamId(teamId)) {
        res.status(400).json({ error: 'Invalid team ID.' });
        return;
      }
      const ip = getClientIp(req);
      const limit = rateLimiter.check(`recover:${ip}`, 8, 60_000);
      if (!limit.allowed) {
        res.status(429).json({ error: 'Too many recovery attempts. Please try again shortly.' });
        return;
      }

      const credential = sanitizeText(req.body?.managementCredential, 200);
      if (!credential) {
        res.status(400).json({ error: 'Management credential is required.' });
        return;
      }

      const [metaRes, membersRes] = await Promise.all([
        storage.readDoc<StoredTeamMeta>(STORAGE_PATHS.teamMeta(teamId)),
        storage.readDoc<StoredMembersDoc>(STORAGE_PATHS.teamMembers(teamId)),
      ]);
      if (!metaRes || !membersRes) {
        res.status(404).json({ error: 'Team vault not found.' });
        return;
      }

      const valid = verifyCredential(credential, metaRes.doc.data.managementCredentialHash);
      if (!valid) {
        res.status(401).json({ error: 'Invalid team management credential.' });
        return;
      }

      const owner = membersRes.doc.data.members.find((m) => m.role === 'Team Owner');
      if (!owner) {
        res.status(404).json({ error: 'Team owner profile not found.' });
        return;
      }

      const sessionToken = signSessionToken({
        teamId,
        memberId: owner.id,
        role: 'Team Owner',
        kind: 'member',
        ver: metaRes.doc.data.encryptionKeyVersion,
      });

      const jar = readSessionTokenJar(req);
      jar[teamId] = sessionToken;
      writeSessionTokenJar(req, res, jar);

      await recordActivity(teamId, metaRes.doc.data.name, {
        icon: 'key',
        iconTone: 'warning',
        category: 'security',
        actor: owner.name,
        action: 'recovered Team Owner session via management credential',
        target: metaRes.doc.data.name,
      });

      const snapshot = await loadFullTeamSnapshot(teamId, owner);
      res.json({ sessionToken, snapshot });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.post('/teams/:teamId/revoke-token', requireTeamAuth('read_team'), async (req, res) => {
    try {
      const ctx = req.authCtx!;
      await storage.mutateDoc<StoredTeamMeta>(
        STORAGE_PATHS.teamMeta(ctx.teamId),
        ctx.teamMeta,
        (curr) => ({
          ...curr,
          revokedSessionIds: Array.from(new Set([...curr.revokedSessionIds, ctx.tokenPayload.sid])),
          updatedAt: new Date().toISOString(),
        })
      );

      const jar = readSessionTokenJar(req);
      delete jar[ctx.teamId];
      writeSessionTokenJar(req, res, jar);

      await recordActivity(ctx.teamId, ctx.teamMeta.name, {
        icon: 'logout',
        iconTone: 'warning',
        category: 'security',
        actor: ctx.member.name,
        action: 'revoked device session for',
        target: ctx.teamMeta.name,
      });

      res.json({ ok: true });
    } catch (err) {
      handleError(res, err);
    }
  });

  return router;
}
