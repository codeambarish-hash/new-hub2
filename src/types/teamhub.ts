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
  | 'files'
  | 'expenses'
  | 'notifications'
  | 'settings';

export type MemberRole = 'Team Owner' | 'Team Admin' | 'Team Lead' | 'Member';
export type PresenceStatus = 'Online' | 'Busy' | 'Offline';

export type TaskStatus = 'todo' | 'in_progress' | 'in_review' | 'completed';
export type TaskPriority = 'High' | 'Medium' | 'Low';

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
}

export interface JoinRequest {
  id: string;
  name: string;
  email: string;
  requestedAt: string;
  avatarUrl: string;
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
}

export interface TodoItem {
  id: string;
  teamId: string | null;
  title: string;
  notes: string;
  completed: boolean;
  priority: TaskPriority;
  dueDate: string;
  assigneeName: string;
  createdAt: string;
  completedAt?: string;
}

export interface SharedFileItem {
  id: string;
  teamId: string;
  name: string;
  size: string;
  type: 'PDF' | 'Design' | 'Code' | 'Deck' | 'Document';
  uploadedBy: string;
  uploadedAt: string;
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

export type ActivityCategory = 'tasks' | 'projects' | 'members' | 'workspace';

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
  title: string;
  description: string;
  timeAgo: string;
  unread: boolean;
  route: AppRoute;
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
  leadName: string;
  progress: number;
  members: TeamMember[];
  pendingRequests: JoinRequest[];
}

export interface WorkspaceState {
  profile: LocalProfile;
  teams: Team[];
  activeTeamId: string | null;
  projects: ProjectItem[];
  tasks: TaskItem[];
  todos: TodoItem[];
  files: SharedFileItem[];
  expenses: ExpenseItem[];
  activities: ActivityItem[];
  notifications: NotificationItem[];
}
