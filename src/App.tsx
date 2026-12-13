import React from 'react';
import { WorkspaceProvider, useWorkspace } from './context/WorkspaceContext';
import { ActivityTimelineScreen } from './screens/ActivityTimelineScreen';
import { CreateTeamScreen } from './screens/CreateTeamScreen';
import { DashboardScreen } from './screens/DashboardScreen';
import { JoinTeamScreen } from './screens/JoinTeamScreen';
import { MemberManagementScreen } from './screens/MemberManagementScreen';
import { TaskManagementScreen } from './screens/TaskManagementScreen';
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

export default function App() {
  return (
    <WorkspaceProvider>
      <RouteView />
    </WorkspaceProvider>
  );
}
