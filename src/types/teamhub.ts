export type AppRoute =
  | 'welcome'
  | 'create-team'
  | 'join-team'
  | 'dashboard'
  | 'todo'
  | 'activity'
  | 'team-workspace'
  | 'projects'
  | 'tasks'
  | 'members'
  | 'chat'
  | 'meetings'
  | 'files'
  | 'expenses'
  | 'notifications'
  | 'settings';

export type MemberRole = 'Team Owner' | 'Team Leader' | 'Team Admin' | 'Team Lead' | 'Member';
export type PresenceStatus = 'Online' | 'Busy' | 'Offline';

export type TaskStatus = 'todo' | 'in_progress' | 'in_review' | 'completed';
export type TaskPriority = 'High' | 'Medium' | 'Low';

export interface EncryptedEnvelope {
  alg: 'AES-256-GCM';
  keyVersion: number;
  iv: string;
  ciphertext: string;
}

export interface WrappedVaultKey {
  alg: 'PBKDF2-AES-256-GCM';
  iterations: number;
  salt: string;
  iv: string;
  wrappedKey: string;
  keyVersion: number;
  createdAt: string;
}

export interface LocalProfile {
  displayName: string;
  username: string;
  email: string;
  avatarUrl: string;
}

export interface TeamMember {
  id: string;
  name: string;
  email: string;
  role: MemberRole;
  status: PresenceStatus;
  avatarUrl: string;
  joinedAt: string;
  lastSeenAt?: string;
}

export interface JoinRequest {
  id: string;
  name: string;
  email: string;
  requestedAt: string;
  avatarUrl: string;
  invitationCode?: string;
  requesterSessionId?: string;
}

export interface TeamInvitation {
  id: string;
  code: string;
  createdBy: string;
  createdAt: string;
  expiresAt: string;
  revoked: boolean;
  maxUses: number;
  usedCount: number;
}

export interface ProjectItem {
  id: string;
  teamId: string;
  name: string;
  leadName: string;
  dueDate: string;
  progress: number;
  accent: 'primary' | 'secondary' | 'tertiary';
  description: string;
}

export interface TaskComment {
  id: string;
  authorName: string;
  authorAvatar: string;
  text: string;
  createdAt: string;
}

export interface TaskItem {
  id: string;
  teamId: string;
  title: string;
  description: string;
  encryptedDescription?: EncryptedEnvelope;
  status: TaskStatus;
  priority: TaskPriority;
  assigneeId: string;
  assigneeName: string;
  assigneeAvatar: string;
  dueDate: string;
  progress?: number;
  filesCount: number;
  comments: TaskComment[];
  isOverdue?: boolean;
  updatedAt?: string;
}

export interface TodoItem {
  id: string;
  teamId: string | null;
  title: string;
  notes: string;
  encryptedNotes?: EncryptedEnvelope;
  completed: boolean;
  priority: TaskPriority;
  dueDate: string;
  assigneeName: string;
  createdAt: string;
  completedAt?: string;
}

export interface TeamAnnouncement {
  id: string;
  teamId: string;
  title: string;
  body: string;
  encryptedBody?: EncryptedEnvelope;
  authorName: string;
  createdAt: string;
  pinned: boolean;
}

export interface ChatMessage {
  id: string;
  teamId: string;
  authorId: string;
  authorName: string;
  authorRole: MemberRole;
  text: string;
  encryptedText?: EncryptedEnvelope;
  createdAt: string;
  timestamp: number;
}

export interface MeetingScheduleItem {
  id: string;
  teamId: string;
  title: string;
  scheduledFor: string;
  agenda: string;
  hostName: string;
  meetingLink: string;
  createdAt: string;
}

export interface SharedFileItem {
  id: string;
  teamId: string;
  name: string;
  size: string;
  type: 'PDF' | 'Design' | 'Code' | 'Deck' | 'Document';
  uploadedBy: string;
  uploadedAt: string;
  mimeType?: string;
  previewUrl?: string;
}

export interface ExpenseItem {
  id: string;
  teamId: string;
  title: string;
  category: string;
  amount: number;
  paidBy: string;
  date: string;
  status: 'Settled' | 'Pending Split';
}

export type ActivityCategory = 'tasks' | 'projects' | 'members' | 'workspace' | 'security';

export interface ActivityItem {
  id: string;
  icon: string;
  iconTone: 'tertiary' | 'success' | 'primary' | 'warning';
  category?: ActivityCategory;
  teamId?: string | null;
  teamName?: string;
  actor: string;
  action: string;
  target: string;
  detail?: string;
  timeAgo: string;
  timestamp?: number;
}

export interface NotificationItem {
  id: string;
  teamId?: string;
  title: string;
  description: string;
  timeAgo: string;
  unread: boolean;
  route: AppRoute;
}

export interface PublicTeamPreview {
  teamId: string;
  code: string;
  name: string;
  description: string;
  category: string;
  logoUrl: string;
  memberCount: number;
  maxMembers: number;
  privacy: 'Private' | 'Public';
  requireApproval: boolean;
  acceptingMembers: boolean;
  invitationExpired: boolean;
  hasVaultEncryption: boolean;
}

export interface Team {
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
  myRole: MemberRole;
  currentMemberId?: string;
  leadName: string;
  leadEmail?: string;
  progress: number;
  revision?: number;
  updatedAt?: string;
  encryptionKeyVersion?: number;
  wrappedVaultKey?: WrappedVaultKey;
  invitationExpiresAt?: string;
  invitations?: TeamInvitation[];
  members: TeamMember[];
  pendingRequests: JoinRequest[];
}

export interface SyncConflictInfo {
  teamId: string;
  resource: string;
  message: string;
  currentRevision: number;
  detectedAt: number;
}

export interface WorkspaceState {
  profile: LocalProfile;
  teams: Team[];
  activeTeamId: string | null;
  projects: ProjectItem[];
  tasks: TaskItem[];
  todos: TodoItem[];
  announcements: TeamAnnouncement[];
  chatMessages: ChatMessage[];
  meetings: MeetingScheduleItem[];
  files: SharedFileItem[];
  expenses: ExpenseItem[];
  activities: ActivityItem[];
  notifications: NotificationItem[];
}
