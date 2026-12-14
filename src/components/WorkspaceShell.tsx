import React, { useState } from 'react';
import { DashboardMenuButton } from './DashboardMenuButton';
import { Icon, SafeImage } from './SafeMedia';
import { useWorkspace } from '../context/WorkspaceContext';
import type { AppRoute } from '../types/teamhub';

interface WorkspaceShellProps {
  children: React.ReactNode;
  searchPlaceholder?: string;
  headerRightExtra?: React.ReactNode;
  headerLeftOverride?: React.ReactNode;
  hideBottomMobileNav?: boolean;
}

const NAV_ITEMS: { route: AppRoute; label: string; icon: string }[] = [
  { route: 'dashboard', label: 'Overview', icon: 'dashboard' },
  { route: 'todo', label: 'To-Do List', icon: 'checklist' },
  { route: 'activity', label: 'Activity Log', icon: 'history' },
  { route: 'team-workspace', label: 'My Teams', icon: 'groups' },
  { route: 'projects', label: 'Projects', icon: 'folder_open' },
  { route: 'tasks', label: 'Task Board', icon: 'view_kanban' },
  { route: 'members', label: 'Members', icon: 'manage_accounts' },
  { route: 'chat', label: 'Team Chat', icon: 'chat' },
  { route: 'meetings', label: 'Meetings', icon: 'event' },
  { route: 'files', label: 'Shared Files', icon: 'description' },
  { route: 'expenses', label: 'Expenses', icon: 'payments' },
  { route: 'notifications', label: 'Notifications', icon: 'notifications' },
  { route: 'settings', label: 'Settings', icon: 'settings' },
];

export const WorkspaceShell: React.FC<WorkspaceShellProps> = ({
  children,
  searchPlaceholder = 'Search teams, tasks, files...',
  headerRightExtra,
  headerLeftOverride,
  hideBottomMobileNav = false,
}) => {
  const {
    route,
    navigate,
    theme,
    toggleTheme,
    profile,
    teams,
    activeTeam,
    setActiveTeamId,
    todos,
    searchQuery,
    setSearchQuery,
    unreadNotificationsCount,
    notifications,
    markNotificationRead,
    markAllNotificationsRead,
    syncConflict,
    dismissConflict,
    forceSyncActiveTeam,
    lastError,
    clearError,
  } = useWorkspace();

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [notifPopoverOpen, setNotifPopoverOpen] = useState(false);

  const openTodoCount = todos.filter((t) => !t.completed).length;
  const pendingJoinCount = activeTeam?.pendingRequests.length || 0;
  const displayName = profile.displayName.trim() || 'Set up profile';
  const roleLabel = activeTeam ? activeTeam.myRole : 'Personal Mode';

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-transparent">
      {/* Desktop Left Sidebar */}
      <aside className="hidden md:flex md:w-64 shrink-0 flex-col justify-between border-r border-slate-200/80 bg-white/75 backdrop-blur-xl p-gutter-md h-screen sticky top-0 overflow-y-auto">
        <div className="flex flex-col gap-gutter-md">
          <button
            type="button"
            onClick={() => navigate('welcome')}
            className="flex items-center gap-gutter-sm px-gutter-sm py-gutter-xs text-left rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <div className="w-8 h-8 rounded-md bg-primary text-on-primary flex items-center justify-center shrink-0 shadow-sm">
              <Icon name="hub" className="text-title-md" />
            </div>
            <div className="min-w-0">
              <span className="font-headline text-title-md text-on-surface tracking-tight block leading-tight">
                TEAM HUB
              </span>
              <span className="text-[11px] font-label text-primary block leading-tight">
                Shared Team Vault
              </span>
            </div>
          </button>

          {/* Team Switcher */}
          {teams.length > 0 && (
            <div className="px-gutter-xs">
              <label htmlFor="sidebar-team-switcher" className="sr-only">
                Active team workspace
              </label>
              <select
                id="sidebar-team-switcher"
                value={activeTeam?.id || ''}
                onChange={(e) => setActiveTeamId(e.target.value)}
                className="w-full rounded-lg bg-white/85 border border-slate-200 px-2.5 py-2 text-label-md font-label text-on-surface focus:border-primary focus:outline-none truncate"
              >
                {teams.map((team) => (
                  <option key={team.id} value={team.id}>
                    {team.name} ({team.inviteCode})
                  </option>
                ))}
              </select>
            </div>
          )}

          <nav aria-label="Main navigation" className="flex flex-col gap-gutter-xs">
            {NAV_ITEMS.map((item) => {
              const active = route === item.route;
              const badgeCount =
                item.route === 'todo'
                  ? openTodoCount
                  : item.route === 'notifications'
                    ? unreadNotificationsCount
                    : item.route === 'members'
                      ? pendingJoinCount
                      : 0;
              return (
                <button
                  key={item.route}
                  type="button"
                  onClick={() => navigate(item.route)}
                  aria-current={active ? 'page' : undefined}
                  className={`flex items-center justify-between gap-gutter-sm px-gutter-md py-gutter-sm rounded-md font-label text-label-md transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-primary-container text-primary font-semibold border border-primary/20'
                      : 'text-on-surface-variant hover:text-on-surface hover:bg-slate-100/80 border border-transparent'
                  }`}
                >
                  <span className="flex items-center gap-gutter-sm min-w-0">
                    <Icon
                      name={item.icon}
                      className={`text-title-md shrink-0 ${active ? 'text-primary' : 'text-slate-500'}`}
                    />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {badgeCount > 0 && (
                    <span className="font-mono text-label-sm text-primary tabular-nums shrink-0">
                      {badgeCount}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Current User Card */}
        <button
          type="button"
          onClick={() => navigate('settings')}
          className="mt-gutter-md bg-white/80 border border-slate-200/90 hover:border-primary/40 rounded-lg p-gutter-sm flex items-center gap-gutter-sm text-left transition-colors"
        >
          <SafeImage
            src={profile.avatarUrl}
            alt={displayName}
            fallbackText={profile.displayName || 'ME'}
            className="w-9 h-9 rounded-full object-cover border border-slate-200 shrink-0"
          />
          <div className="min-w-0">
            <p className="font-label text-label-md text-on-surface truncate">{displayName}</p>
            <p className="text-body-sm text-on-surface-variant truncate">{roleLabel}</p>
          </div>
        </button>
      </aside>

      {/* Main Workspace Area */}
      <div className={`flex-1 flex flex-col min-w-0 ${hideBottomMobileNav ? '' : 'pb-20 md:pb-0'}`}>
        {/* Top Bar */}
        <header className="w-full border-b border-slate-200/80 bg-white/75 backdrop-blur-xl sticky top-0 z-20 px-gutter-md md:px-gutter-lg py-gutter-md flex items-center justify-between gap-gutter-sm">
          <div className="flex items-center gap-gutter-sm min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open navigation"
              className="md:hidden p-gutter-xs rounded-md bg-white border border-outline text-on-surface shrink-0"
            >
              <Icon name="menu" className="text-title-lg" />
            </button>

            {headerLeftOverride || (
              <div className="relative hidden sm:flex items-center w-64 lg:w-88">
                <Icon
                  name="search"
                  className="absolute left-gutter-md text-slate-400 text-title-md pointer-events-none"
                />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={searchPlaceholder}
                  aria-label={searchPlaceholder}
                  className="w-full rounded-md bg-white/85 border border-slate-200 pl-10 pr-gutter-md py-gutter-xs text-body-md text-on-surface placeholder:text-slate-400 focus:border-primary focus:ring-2 focus:ring-primary/15 focus:outline-none"
                />
              </div>
            )}
          </div>

          <div className="flex items-center gap-gutter-xs sm:gap-gutter-sm shrink-0 relative">
            {headerRightExtra || (
              <button
                type="button"
                onClick={() => navigate('create-team')}
                aria-label="Create Team"
                className="inline-flex items-center justify-center gap-gutter-xs px-2.5 sm:px-gutter-md py-gutter-xs rounded-md bg-primary text-on-primary font-label text-label-md hover:bg-primary/90 transition-colors whitespace-nowrap shrink-0 shadow-sm"
              >
                <Icon name="add" className="text-title-md" />
                <span className="hidden sm:inline">Create Team</span>
              </button>
            )}

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              className="w-9 h-9 rounded-md bg-white/85 border border-slate-200 flex items-center justify-center text-on-surface-variant hover:text-primary hover:border-primary/40 shrink-0 transition-colors"
            >
              <Icon name={theme === 'dark' ? 'light_mode' : 'dark_mode'} className="text-title-md" />
            </button>

            <button
              type="button"
              onClick={() => setNotifPopoverOpen((prev) => !prev)}
              aria-label="Notifications"
              className="relative w-9 h-9 rounded-md bg-white/85 border border-slate-200 flex items-center justify-center text-on-surface-variant hover:text-on-surface hover:border-primary/40 shrink-0"
            >
              <Icon name="notifications" className="text-title-md" />
              {unreadNotificationsCount > 0 && (
                <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-primary" />
              )}
            </button>

            <button
              type="button"
              onClick={() => navigate('settings')}
              aria-label="Open profile settings"
              className="rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary shrink-0"
            >
              <SafeImage
                src={profile.avatarUrl}
                alt={displayName}
                fallbackText={profile.displayName || 'ME'}
                className="w-9 h-9 rounded-full object-cover border border-slate-200"
              />
            </button>

            <DashboardMenuButton />

            {notifPopoverOpen && (
              <div className="absolute right-0 top-12 w-80 glass-modal rounded-xl p-gutter-md z-40">
                <div className="flex items-center justify-between mb-gutter-sm">
                  <span className="font-title text-title-md text-on-surface">Notifications</span>
                  {notifications.length > 0 && (
                    <button
                      type="button"
                      onClick={() => void markAllNotificationsRead()}
                      className="text-label-sm font-label text-primary hover:underline"
                    >
                      Mark all read
                    </button>
                  )}
                </div>
                {notifications.length === 0 ? (
                  <p className="text-body-sm text-on-surface-variant py-gutter-sm">
                    No notifications yet.
                  </p>
                ) : (
                  <div className="flex flex-col gap-gutter-xs max-h-72 overflow-y-auto">
                    {notifications.map((n) => (
                      <button
                        key={n.id}
                        type="button"
                        onClick={() => {
                          void markNotificationRead(n.id);
                          setNotifPopoverOpen(false);
                          navigate(n.route);
                        }}
                        className={`text-left p-gutter-sm rounded-md border transition-colors ${
                          n.unread
                            ? 'bg-primary-container/60 border-primary/25'
                            : 'bg-slate-50 border-slate-200'
                        }`}
                      >
                        <p className="font-label text-label-md text-on-surface">{n.title}</p>
                        <p className="text-body-sm text-on-surface-variant">{n.description}</p>
                        <p className="text-label-sm text-on-surface-variant mt-gutter-xs">{n.timeAgo}</p>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </header>

        {/* Revision Conflict Banner (HTTP 409) */}
        {syncConflict && (
          <div
            role="alert"
            className="mx-gutter-lg mt-gutter-md rounded-xl bg-warning/10 border border-warning/40 px-gutter-md py-gutter-sm flex flex-wrap items-center justify-between gap-gutter-sm"
          >
            <div className="flex items-center gap-gutter-sm text-body-sm text-on-surface">
              <Icon name="sync_problem" className="text-warning text-title-md shrink-0" />
              <span>
                <strong>Concurrent update detected:</strong> {syncConflict.message}
              </span>
            </div>
            <div className="flex items-center gap-gutter-xs shrink-0">
              <button
                type="button"
                onClick={() => void forceSyncActiveTeam()}
                className="px-3 py-1 rounded-md bg-warning text-on-warning font-label text-label-sm hover:opacity-90"
              >
                Reload Latest
              </button>
              <button
                type="button"
                onClick={dismissConflict}
                className="px-2 py-1 rounded-md text-label-sm text-on-surface-variant hover:text-on-surface"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        {/* API Error Banner */}
        {lastError && !syncConflict && (
          <div
            role="alert"
            className="mx-gutter-lg mt-gutter-md rounded-xl bg-danger/10 border border-danger/30 px-gutter-md py-gutter-sm flex items-center justify-between gap-gutter-sm text-body-sm text-danger"
          >
            <span>{lastError}</span>
            <button
              type="button"
              onClick={clearError}
              aria-label="Dismiss error"
              className="p-1 rounded hover:bg-danger/10 shrink-0"
            >
              <Icon name="close" className="text-title-md" />
            </button>
          </div>
        )}

        {children}
      </div>

      {/* Mobile Bottom Navigation */}
      {!hideBottomMobileNav && (
        <nav
          aria-label="Mobile navigation"
          className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white/90 backdrop-blur-xl border-t border-slate-200 px-gutter-md py-gutter-xs flex items-center justify-around"
        >
          {[
            { route: 'dashboard' as AppRoute, label: 'Home', icon: 'dashboard' },
            { route: 'todo' as AppRoute, label: 'To-Do', icon: 'checklist' },
            { route: 'chat' as AppRoute, label: 'Chat', icon: 'chat' },
            { route: 'tasks' as AppRoute, label: 'Board', icon: 'view_kanban' },
          ].map((item) => {
            const active = route === item.route;
            return (
              <button
                key={item.route}
                type="button"
                onClick={() => navigate(item.route)}
                className={`flex flex-col items-center gap-gutter-xs py-gutter-xs px-gutter-sm ${
                  active ? 'text-primary' : 'text-on-surface-variant'
                }`}
              >
                <Icon name={item.icon} className="text-title-lg" />
                <span className="text-label-sm font-label">{item.label}</span>
              </button>
            );
          })}
        </nav>
      )}

      {/* Mobile Slide-out Drawer */}
      {drawerOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-sm flex"
          onClick={(e) => {
            if (e.target === e.currentTarget) setDrawerOpen(false);
          }}
        >
          <div className="bg-white/95 backdrop-blur-xl border-r border-slate-200 p-gutter-lg text-on-surface min-h-screen w-72 flex flex-col justify-between shadow-2xl overflow-y-auto">
            <div>
              <header className="flex items-center justify-between mb-gutter-md">
                <span className="font-headline text-title-lg text-on-surface">TEAM HUB</span>
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  aria-label="Close navigation"
                  className="p-gutter-xs rounded text-on-surface-variant hover:text-on-surface"
                >
                  <Icon name="close" className="text-title-lg" />
                </button>
              </header>
              {teams.length > 0 && (
                <div className="mb-gutter-md">
                  <select
                    value={activeTeam?.id || ''}
                    onChange={(e) => setActiveTeamId(e.target.value)}
                    aria-label="Switch team"
                    className="w-full rounded-lg bg-white border border-slate-200 px-3 py-2 text-label-md font-label text-on-surface"
                  >
                    {teams.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name} ({t.inviteCode})
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <nav className="flex flex-col gap-gutter-xs">
                {NAV_ITEMS.map((item) => {
                  const active = route === item.route;
                  return (
                    <button
                      key={item.route}
                      type="button"
                      onClick={() => {
                        setDrawerOpen(false);
                        navigate(item.route);
                      }}
                      className={`flex items-center gap-gutter-sm px-gutter-md py-gutter-sm rounded-md font-label text-label-md text-left ${
                        active
                          ? 'bg-primary-container text-primary font-semibold'
                          : 'text-on-surface-variant hover:text-on-surface hover:bg-slate-100'
                      }`}
                    >
                      <Icon name={item.icon} className="text-title-md" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </nav>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
