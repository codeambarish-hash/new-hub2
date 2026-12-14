import React from 'react';
import { WorkspaceProvider, useWorkspace } from './context/WorkspaceContext';
import { ActivityTimelineScreen } from './screens/ActivityTimelineScreen';
import { CreateTeamScreen } from './screens/CreateTeamScreen';
import { DashboardScreen } from './screens/DashboardScreen';
import { JoinTeamScreen } from './screens/JoinTeamScreen';
import { MemberManagementScreen } from './screens/MemberManagementScreen';
import { TaskManagementScreen } from './screens/TaskManagementScreen';
import { MeetingsScreen, TeamChatScreen } from './screens/TeamChatAndMeetingsScreen';
import { TeamWorkspaceScreen } from './screens/TeamWorkspaceScreen';
import { TodoListScreen } from './screens/TodoListScreen';
import { WelcomeScreen } from './screens/WelcomeScreen';
import {
  ExpensesScreen,
  NotificationsScreen,
  SettingsScreen,
  SharedFilesScreen,
} from './screens/WorkspaceToolsScreen';

const RouteView: React.FC = () => {
  const { route } = useWorkspace();

  switch (route) {
    case 'welcome':
      return <WelcomeScreen />;
    case 'create-team':
      return <CreateTeamScreen />;
    case 'join-team':
      return <JoinTeamScreen />;
    case 'dashboard':
      return <DashboardScreen />;
    case 'todo':
      return <TodoListScreen />;
    case 'activity':
      return <ActivityTimelineScreen />;
    case 'team-workspace':
      return <TeamWorkspaceScreen initialMode="overview" />;
    case 'projects':
      return <TeamWorkspaceScreen initialMode="projects" />;
    case 'tasks':
      return <TaskManagementScreen />;
    case 'members':
      return <MemberManagementScreen />;
    case 'chat':
      return <TeamChatScreen />;
    case 'meetings':
      return <MeetingsScreen />;
    case 'files':
      return <SharedFilesScreen />;
    case 'expenses':
      return <ExpensesScreen />;
    case 'notifications':
      return <NotificationsScreen />;
    case 'settings':
      return <SettingsScreen />;
    default:
      return <WelcomeScreen />;
  }
};

class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): { hasError: boolean } {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center p-6 bg-surface text-on-surface">
          <div className="glass-panel rounded-2xl p-8 max-w-md w-full text-center flex flex-col items-center gap-4">
            <h1 className="font-headline text-headline-md text-on-surface">
              Something went wrong
            </h1>
            <p className="text-body-md text-on-surface-variant">
              Reload the page to recover, or reset saved local workspace data if the issue persists.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="px-4 py-2.5 rounded-xl bg-primary text-on-primary font-label text-label-md hover:bg-primary/90"
              >
                Reload Page
              </button>
              <button
                type="button"
                onClick={() => {
                  try {
                    localStorage.removeItem('teamhub_workspace_v2');
                    localStorage.removeItem('teamhub_menu_locked');
                  } catch {
                    // ignore storage errors
                  }
                  window.location.reload();
                }}
                className="px-4 py-2.5 rounded-xl bg-white border border-outline text-on-surface font-label text-label-md hover:border-primary/50"
              >
                Reset Local Data
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  return (
    <AppErrorBoundary>
      <WorkspaceProvider>
        <RouteView />
      </WorkspaceProvider>
    </AppErrorBoundary>
  );
}
