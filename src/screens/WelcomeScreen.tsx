import React, { useState } from 'react';
import { DashboardMenuButton } from '../components/DashboardMenuButton';
import { Icon, SafeImage } from '../components/SafeMedia';
import { useWorkspace } from '../context/WorkspaceContext';
import { computeTodoStats } from '../utils/workspaceLogic';

export const WelcomeScreen: React.FC = () => {
  const { profile, updateProfile, navigate, teams, todos, theme, toggleTheme } = useWorkspace();
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [username, setUsername] = useState(profile.username);
  const [email, setEmail] = useState(profile.email);

  const openModal = () => {
    setDisplayName(profile.displayName);
    setUsername(profile.username);
    setEmail(profile.email);
    setProfileModalOpen(true);
  };

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    updateProfile({
      displayName: displayName.trim(),
      username: username.trim(),
      email: email.trim(),
    });
    setProfileModalOpen(false);
  };

  const todoStats = computeTodoStats(todos);

  return (
    <div className="min-h-screen flex flex-col">
      {/* Top Header */}
      <header className="w-full border-b border-slate-200/80 bg-white/75 backdrop-blur-xl sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-gutter-lg py-gutter-md flex items-center justify-between gap-gutter-md">
          <button
            type="button"
            onClick={() => navigate('welcome')}
            className="flex items-center gap-gutter-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-md whitespace-nowrap shrink-0"
          >
            <div className="w-9 h-9 rounded-md bg-primary text-on-primary flex items-center justify-center shadow-sm">
              <Icon name="hub" className="text-title-lg" />
            </div>
            <span className="font-headline text-title-lg text-on-surface tracking-tight">TEAM HUB</span>
          </button>

          <nav aria-label="Primary actions" className="flex items-center gap-gutter-sm shrink-0">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              className="w-9 h-9 rounded-md bg-white/85 border border-slate-200 flex items-center justify-center text-on-surface-variant hover:text-primary hover:border-primary/50 shrink-0 transition-colors"
            >
              <Icon name={theme === 'dark' ? 'light_mode' : 'dark_mode'} className="text-title-md" />
            </button>
            <button
              type="button"
              onClick={openModal}
              className="hidden sm:inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded-md bg-white/85 border border-slate-200 text-on-surface font-label text-label-md hover:border-primary/50 transition-colors whitespace-nowrap shrink-0"
            >
              <Icon name="person" className="text-title-md text-primary" />
              <span>{profile.displayName.trim() || 'Set Up Profile'}</span>
            </button>
            <button
              type="button"
              onClick={() => navigate('dashboard')}
              className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded-md bg-white/85 border border-slate-200 text-on-surface font-label text-label-md hover:border-primary/50 transition-colors whitespace-nowrap shrink-0"
            >
              <span>Open Workspace</span>
              <Icon name="arrow_forward" className="text-title-md text-primary" />
            </button>
            <DashboardMenuButton />
          </nav>
        </div>
      </header>

      {/* Hero Section */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-gutter-lg py-section flex flex-col gap-section">
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-center">
          {/* Left Copy & Primary Actions */}
          <div className="lg:col-span-6 flex flex-col gap-gutter-lg">
            <p className="text-label-md font-label text-primary flex items-center gap-gutter-xs">
              <span>Global Shared Team Vault</span>
              <span aria-hidden="true">·</span>
              <span className="text-on-surface-variant">Cross-device sync with 6-digit codes</span>
            </p>

            <h1 className="font-display text-display-lg-mobile md:text-display-lg text-on-surface text-balance">
              Organize your team. Sync across every device.
            </h1>

            <p className="font-body text-body-lg text-on-surface-variant max-w-prose text-pretty">
              Create a shared team vault with a 6-digit code and QR invite, approve teammates from any browser,
              encrypt sensitive updates with Web Crypto, and track tasks and timelines together.
            </p>

            {/* Primary Onboarding Actions */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-gutter-md pt-gutter-xs">
              <button
                type="button"
                onClick={() => navigate('create-team')}
                className="inline-flex items-center justify-center gap-gutter-sm px-gutter-xl py-gutter-md rounded-md bg-primary text-on-primary font-label text-label-lg hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 transition-colors whitespace-nowrap shrink-0 shadow-sm"
              >
                <Icon name="add_circle" className="text-title-lg" />
                <span>Create a Team</span>
              </button>

              <button
                type="button"
                onClick={() => navigate('join-team')}
                className="inline-flex items-center justify-center gap-gutter-sm px-gutter-xl py-gutter-md rounded-md bg-white/85 backdrop-blur-md border border-slate-200 text-on-surface font-label text-label-lg hover:border-primary/50 transition-colors whitespace-nowrap shrink-0"
              >
                <Icon name="qr_code_scanner" className="text-title-lg text-primary" />
                <span>Join Team</span>
              </button>
            </div>

            {/* Local Profile Quick Bar */}
            <div className="glass-panel rounded-xl p-gutter-md flex items-center justify-between gap-gutter-md">
              <div className="flex items-center gap-gutter-md min-w-0">
                <div className="w-10 h-10 rounded-full overflow-hidden border border-slate-200 shrink-0">
                  <SafeImage
                    src={profile.avatarUrl}
                    alt={profile.displayName || 'Your Profile'}
                    fallbackText={profile.displayName || 'ME'}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="min-w-0">
                  <p className="font-title text-title-md text-on-surface truncate">
                    {profile.displayName.trim() || 'Your Local Profile'}
                  </p>
                  <p className="text-body-sm text-on-surface-variant truncate">
                    {profile.email.trim() || 'Add your name and email · Saved locally in this browser'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={openModal}
                className="px-gutter-md py-gutter-xs rounded-md bg-white border border-slate-200 text-on-surface font-label text-label-md hover:border-primary/50 transition-colors shrink-0 whitespace-nowrap"
              >
                {profile.displayName.trim() ? 'Edit Profile' : 'Set Profile'}
              </button>
            </div>
          </div>

          {/* Right White Glassmorphic Workspace Summary */}
          <div className="lg:col-span-6">
            <div className="glass-panel rounded-xl p-gutter-lg flex flex-col gap-gutter-lg">
              <div className="flex items-center justify-between border-b border-slate-200/80 pb-gutter-md">
                <div>
                  <p className="font-label text-label-sm text-primary">Your Workspace Status</p>
                  <h2 className="font-title text-title-lg text-on-surface mt-gutter-xs">
                    Ready for your teams &amp; tasks
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => navigate('join-team')}
                  className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-md bg-white border border-slate-200 text-on-surface-variant hover:text-on-surface hover:border-primary/40 font-label text-label-md whitespace-nowrap"
                >
                  <Icon name="qr_code_scanner" className="text-title-md text-primary" />
                  <span>Join by Code</span>
                </button>
              </div>

              <div className="grid grid-cols-2 gap-gutter-md">
                <button
                  type="button"
                  onClick={() => navigate('team-workspace')}
                  className="text-left glass-subtle hover:border-primary/40 rounded-lg p-gutter-md flex flex-col gap-gutter-xs transition-colors"
                >
                  <span className="font-label text-label-sm text-on-surface-variant">Your Teams</span>
                  <span className="font-headline text-headline-lg text-on-surface tabular-nums">
                    {teams.length}
                  </span>
                  <span className="text-body-sm text-on-surface-variant">
                    {teams.length === 0 ? 'Create your first team' : 'Manage workspaces'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => navigate('todo')}
                  className="text-left glass-subtle hover:border-primary/40 rounded-lg p-gutter-md flex flex-col gap-gutter-xs transition-colors"
                >
                  <span className="font-label text-label-sm text-on-surface-variant">To-Do Progress</span>
                  <span className="font-headline text-headline-lg text-on-surface tabular-nums">
                    {todoStats.completed} / {todoStats.total}
                  </span>
                  <span className="text-body-sm text-success tabular-nums">
                    {todoStats.total === 0 ? 'Write tasks with pen tool' : `${todoStats.completionPct}% completed`}
                  </span>
                </button>
              </div>

              <div className="glass-subtle rounded-lg p-gutter-md flex flex-col gap-gutter-sm">
                <div className="flex items-center justify-between">
                  <span className="font-title text-title-md text-on-surface">Quick To-Do Workflow</span>
                  <button
                    type="button"
                    onClick={() => navigate('todo')}
                    className="font-label text-label-md text-primary hover:underline"
                  >
                    Go to To-Do List
                  </button>
                </div>
                <div className="flex items-center justify-between py-gutter-xs border-b border-slate-200/70">
                  <div className="flex items-center gap-gutter-sm">
                    <span className="w-7 h-7 rounded-md bg-primary-container text-primary flex items-center justify-center shrink-0">
                      <Icon name="edit" className="text-body-md" />
                    </span>
                    <span className="text-body-md text-on-surface">Pen tool to write &amp; edit tasks</span>
                  </div>
                  <span className="text-body-sm text-on-surface-variant">Instant</span>
                </div>
                <div className="flex items-center justify-between py-gutter-xs">
                  <div className="flex items-center gap-gutter-sm">
                    <span className="w-7 h-7 rounded-full bg-success text-on-success flex items-center justify-center shrink-0">
                      <Icon name="check" className="text-body-md" />
                    </span>
                    <span className="text-body-md text-on-surface">Tick button to mark tasks complete</span>
                  </div>
                  <span className="text-body-sm text-success">1-click</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Four Core Capabilities */}
        <section aria-labelledby="capabilities-heading" className="flex flex-col gap-gutter-lg">
          <div className="flex flex-col gap-gutter-xs">
            <h2 id="capabilities-heading" className="font-headline text-headline-md text-on-surface">
              Everything you need in one clean glass workspace
            </h2>
            <p className="text-body-md text-on-surface-variant">
              Zero sample clutter—add your own teams, projects, members, and to-do items at your own pace.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-lg items-stretch">
            <button
              type="button"
              onClick={() => navigate('todo')}
              className="text-left glass-panel hover:border-primary/50 rounded-xl p-gutter-lg flex flex-col gap-gutter-sm h-full transition-colors"
            >
              <div className="w-10 h-10 rounded-md bg-primary-container text-primary flex items-center justify-center">
                <Icon name="checklist" className="text-title-lg" />
              </div>
              <h3 className="font-title text-title-md text-on-surface">To-Do List</h3>
              <p className="text-body-md text-on-surface-variant">
                Write tasks with the pen option, edit anytime, and tick them off as you finish.
              </p>
            </button>

            <button
              type="button"
              onClick={() => navigate('team-workspace')}
              className="text-left glass-panel hover:border-primary/50 rounded-xl p-gutter-lg flex flex-col gap-gutter-sm h-full transition-colors"
            >
              <div className="w-10 h-10 rounded-md bg-secondary-container text-secondary flex items-center justify-center">
                <Icon name="groups" className="text-title-lg" />
              </div>
              <h3 className="font-title text-title-md text-on-surface">Manage teams</h3>
              <p className="text-body-md text-on-surface-variant">
                Create teams manually, configure capacity, and manage member roles and permissions.
              </p>
            </button>

            <button
              type="button"
              onClick={() => navigate('tasks')}
              className="text-left glass-panel hover:border-primary/50 rounded-xl p-gutter-lg flex flex-col gap-gutter-sm h-full transition-colors"
            >
              <div className="w-10 h-10 rounded-md bg-tertiary-container text-tertiary flex items-center justify-center">
                <Icon name="view_kanban" className="text-title-lg" />
              </div>
              <h3 className="font-title text-title-md text-on-surface">Track project boards</h3>
              <p className="text-body-md text-on-surface-variant">
                Switch between Kanban boards, structured tables, and calendar timelines for team sprints.
              </p>
            </button>

            <button
              type="button"
              onClick={() => navigate('files')}
              className="text-left glass-panel hover:border-primary/50 rounded-xl p-gutter-lg flex flex-col gap-gutter-sm h-full transition-colors"
            >
              <div className="w-10 h-10 rounded-md bg-slate-100 text-slate-700 flex items-center justify-center">
                <Icon name="cloud_upload" className="text-title-lg" />
              </div>
              <h3 className="font-title text-title-md text-on-surface">Files &amp; expenses</h3>
              <p className="text-body-md text-on-surface-variant">
                Keep team documents, project assets, and shared expenses organized in one place.
              </p>
            </button>
          </div>
        </section>
      </main>

      {/* Local Profile Setup Modal */}
      {profileModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-gutter-md bg-slate-900/30 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="profile-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setProfileModalOpen(false);
          }}
        >
          <div className="glass-modal rounded-xl p-gutter-lg text-on-surface max-w-md w-full">
            <header className="flex items-start justify-between gap-gutter-md mb-gutter-md">
              <div>
                <h2 id="profile-modal-title" className="font-title text-title-lg text-on-surface">
                  Local Profile Setup
                </h2>
                <p className="text-body-sm text-on-surface-variant">
                  Saved in your browser&apos;s LocalStorage. No account or password required.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setProfileModalOpen(false)}
                aria-label="Close dialog"
                className="p-gutter-xs rounded text-on-surface-variant hover:text-on-surface"
              >
                <Icon name="close" className="text-title-lg" />
              </button>
            </header>

            <form className="flex flex-col gap-gutter-md" onSubmit={handleSaveProfile}>
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-on-surface">Display name</span>
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Enter your name"
                  required
                  className="w-full rounded-md bg-white border border-outline px-gutter-md py-gutter-sm text-body-md text-on-surface focus:border-primary focus:ring-2 focus:ring-primary/15 focus:outline-none"
                />
              </label>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-on-surface">Username (optional)</span>
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="@yourhandle"
                  className="w-full rounded-md bg-white border border-outline px-gutter-md py-gutter-sm text-body-md text-on-surface focus:border-primary focus:ring-2 focus:ring-primary/15 focus:outline-none"
                />
              </label>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-on-surface">Email (optional)</span>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full rounded-md bg-white border border-outline px-gutter-md py-gutter-sm text-body-md text-on-surface focus:border-primary focus:ring-2 focus:ring-primary/15 focus:outline-none"
                />
              </label>

              <footer className="flex items-center justify-end gap-gutter-sm pt-gutter-sm">
                <button
                  type="button"
                  onClick={() => setProfileModalOpen(false)}
                  className="px-gutter-md py-gutter-sm rounded-md bg-white border border-outline text-on-surface font-label text-label-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-gutter-lg py-gutter-sm rounded-md bg-primary text-on-primary font-label text-label-lg hover:bg-primary/90"
                >
                  Save Profile
                </button>
              </footer>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
