import React, { useState } from 'react';
import { ExportBackupModal } from '../components/ExportBackupModal';
import { PriorityBadge } from '../components/PriorityBadge';
import { QrCodeCanvas } from '../components/QrCodeCanvas';
import { Icon, SafeImage } from '../components/SafeMedia';
import { WorkspaceShell } from '../components/WorkspaceShell';
import { useWorkspace } from '../context/WorkspaceContext';
import type { AppRoute } from '../types/teamhub';

interface TeamWorkspaceScreenProps {
  initialMode?: 'overview' | 'projects';
}

export const TeamWorkspaceScreen: React.FC<TeamWorkspaceScreenProps> = ({ initialMode = 'overview' }) => {
  const {
    teams,
    activeTeam,
    setActiveTeamId,
    deleteTeam,
    manageInvitations,
    projects,
    createProject,
    updateProjectProgress,
    deleteProject,
    todos,
    toggleTodo,
    navigate,
    searchQuery,
  } = useWorkspace();

  const [newProjectOpen, setNewProjectOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [projName, setProjName] = useState('');
  const [projLead, setProjLead] = useState('');
  const [projDue, setProjDue] = useState('');
  const [projDesc, setProjDesc] = useState('');

  if (!activeTeam) {
    return (
      <WorkspaceShell searchPlaceholder="Search teams and projects...">
        <main className="flex-1 p-gutter-lg max-w-4xl w-full mx-auto flex flex-col items-center justify-center gap-gutter-md py-section">
          <div className="glass-panel rounded-xl p-gutter-xl text-center flex flex-col items-center gap-gutter-md w-full">
            <div className="w-14 h-14 rounded-full bg-primary-container text-primary flex items-center justify-center">
              <Icon name="groups" className="text-headline-md" />
            </div>
            <h1 className="font-headline text-headline-md text-on-surface">
              {initialMode === 'projects' ? 'Create a team to manage projects' : 'No teams yet'}
            </h1>
            <p className="text-body-md text-on-surface-variant max-w-md">
              Create a shared team vault or join an existing team with a 6-digit joining code from any device.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-gutter-sm">
              <button
                type="button"
                onClick={() => navigate('create-team')}
                className="inline-flex items-center gap-gutter-xs px-gutter-lg py-gutter-sm rounded-md bg-primary text-on-primary font-label text-label-lg hover:bg-primary/90"
              >
                <Icon name="add_circle" className="text-title-md" />
                <span>Create a Team</span>
              </button>
              <button
                type="button"
                onClick={() => navigate('join-team')}
                className="inline-flex items-center gap-gutter-xs px-gutter-lg py-gutter-sm rounded-md bg-white border border-outline text-on-surface font-label text-label-lg hover:border-primary/50"
              >
                <Icon name="qr_code_scanner" className="text-title-md text-primary" />
                <span>Join by Code</span>
              </button>
            </div>
          </div>
        </main>
      </WorkspaceShell>
    );
  }

  const q = searchQuery.trim().toLowerCase();
  const teamProjects = projects
    .filter((p) => p.teamId === activeTeam.id)
    .filter((p) => !q || p.name.toLowerCase().includes(q) || p.leadName.toLowerCase().includes(q));

  const teamTodos = todos.filter((t) => t.teamId === activeTeam.id).slice(0, 4);
  const inviteUrl = `${window.location.origin}/?join=${activeTeam.inviteCode}#/join-team`;
  const canManageInvites =
    activeTeam.myRole === 'Team Owner' ||
    activeTeam.myRole === 'Team Leader' ||
    activeTeam.myRole === 'Team Admin';

  const subNavItems: { label: string; route: AppRoute }[] = [
    { label: 'Overview', route: 'team-workspace' },
    { label: 'To-Do List', route: 'todo' },
    { label: 'Activity', route: 'activity' },
    { label: 'Members', route: 'members' },
    { label: 'Projects', route: 'projects' },
    { label: 'Task Board', route: 'tasks' },
    { label: 'Chat', route: 'chat' },
    { label: 'Meetings', route: 'meetings' },
    { label: 'Files', route: 'files' },
    { label: 'Expenses', route: 'expenses' },
  ];

  const handleCreateProject = (e: React.FormEvent) => {
    e.preventDefault();
    if (!projName.trim()) return;
    createProject({
      teamId: activeTeam.id,
      name: projName,
      leadName: projLead || activeTeam.members[0]?.name || '',
      dueDate: projDue,
      description: projDesc,
    });
    setProjName('');
    setProjLead('');
    setProjDue('');
    setProjDesc('');
    setNewProjectOpen(false);
  };

  const avgProgress =
    teamProjects.length > 0
      ? Math.round(teamProjects.reduce((acc, p) => acc + p.progress, 0) / teamProjects.length)
      : activeTeam.progress;

  return (
    <WorkspaceShell searchPlaceholder="Search projects and members...">
      <main className="flex-1 p-gutter-lg max-w-7xl w-full mx-auto flex flex-col gap-gutter-lg">
        {/* Team Switcher Bar */}
        <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
          <div className="flex items-center gap-gutter-sm overflow-x-auto pb-gutter-xs">
            <span className="font-label text-label-sm text-on-surface-variant shrink-0">Your Teams:</span>
            {teams.map((t) => {
              const isSelected = t.id === activeTeam.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveTeamId(t.id)}
                  className={`inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-md border font-label text-label-md transition-colors whitespace-nowrap shrink-0 ${
                    isSelected
                      ? 'bg-primary-container border-primary/30 text-primary font-semibold'
                      : 'bg-white/80 border-slate-200 text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  <SafeImage
                    src={t.logoUrl}
                    alt={t.name}
                    fallbackText={t.name}
                    className="w-4 h-4 rounded-sm object-cover"
                  />
                  <span>{t.name}</span>
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={() => navigate('create-team')}
            className="text-label-md font-label text-primary hover:underline whitespace-nowrap"
          >
            + Add Another Team
          </button>
        </div>

        {/* Team Header Banner */}
        <section className="glass-panel rounded-xl p-gutter-lg flex flex-col lg:flex-row lg:items-center justify-between gap-gutter-lg">
          <div className="flex items-start sm:items-center gap-gutter-md">
            <SafeImage
              src={activeTeam.logoUrl}
              alt={activeTeam.name}
              fallbackText={activeTeam.name}
              className="w-16 h-16 rounded-lg object-cover border border-slate-200 shrink-0"
            />
            <div className="flex flex-col gap-gutter-xs">
              <div className="flex flex-wrap items-center gap-gutter-sm">
                <h1 className="font-headline text-headline-lg text-on-surface">{activeTeam.name}</h1>
                <span className="font-mono text-label-sm text-primary">{activeTeam.code}</span>
                <span className="text-on-surface-variant" aria-hidden="true">
                  ·
                </span>
                <span className="font-label text-label-sm text-success tabular-nums">
                  {activeTeam.members.length} / {activeTeam.maxMembers} Members
                </span>
              </div>
              <p className="text-body-md text-on-surface-variant">
                {activeTeam.description || `${activeTeam.category} · Invite code ${activeTeam.inviteCode}`}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-gutter-sm shrink-0">
            <button
              type="button"
              onClick={() => navigate('members')}
              className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded-md bg-primary text-on-primary font-label text-label-md hover:bg-primary/90 whitespace-nowrap"
            >
              <Icon name="person_add" className="text-title-md" />
              <span>Add Member</span>
            </button>
            <button
              type="button"
              onClick={() => setExportOpen(true)}
              className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded-md bg-white border border-primary/40 text-primary font-label text-label-md hover:bg-primary/5 whitespace-nowrap"
            >
              <Icon name="download" className="text-title-md" />
              <span>Export</span>
            </button>
            <button
              type="button"
              onClick={() => navigate('settings')}
              className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded-md bg-white border border-outline text-on-surface font-label text-label-md hover:border-primary/50 whitespace-nowrap"
            >
              <Icon name="tune" className="text-title-md" />
              <span>Settings</span>
            </button>
            <button
              type="button"
              onClick={() => deleteTeam(activeTeam.id)}
              className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded-md bg-white border border-danger/30 text-danger font-label text-label-md hover:bg-danger/5 whitespace-nowrap"
            >
              <Icon name="delete" className="text-title-md" />
              <span>Delete Team</span>
            </button>
          </div>
        </section>

        {/* Workspace Sub-Navigation */}
        <nav
          aria-label="Workspace sections"
          className="flex items-center gap-gutter-xs overflow-x-auto p-gutter-xs rounded-lg bg-white/75 border border-slate-200/80"
        >
          {subNavItems.map((item) => {
            const isCurrent =
              (initialMode === 'projects' && item.route === 'projects') ||
              (initialMode === 'overview' && item.route === 'team-workspace');
            return (
              <button
                key={item.route}
                type="button"
                onClick={() => navigate(item.route)}
                aria-current={isCurrent ? 'page' : undefined}
                className={`px-gutter-md py-gutter-xs rounded-md font-label text-label-md shrink-0 whitespace-nowrap transition-colors ${
                  isCurrent
                    ? 'bg-primary text-on-primary shadow-sm'
                    : 'text-on-surface-variant hover:text-on-surface'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Workspace Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
          {/* Left 8 Cols: Active Projects + Team To-Dos */}
          <div className="lg:col-span-8 flex flex-col gap-gutter-lg">
            <section className="glass-panel rounded-xl p-gutter-lg flex flex-col gap-gutter-md">
              <div className="flex items-center justify-between gap-gutter-sm">
                <div className="flex items-center gap-gutter-sm">
                  <h2 className="font-title text-title-lg text-on-surface">Projects</h2>
                  <span className="font-label text-label-md text-on-surface-variant tabular-nums">
                    {teamProjects.length} active
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setNewProjectOpen(true)}
                  className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-md bg-white border border-outline text-on-surface font-label text-label-md hover:border-primary/50"
                >
                  <Icon name="add" className="text-title-md text-primary" />
                  <span>New Project</span>
                </button>
              </div>

              {teamProjects.length === 0 ? (
                <div className="glass-subtle rounded-lg p-gutter-lg text-center flex flex-col items-center gap-gutter-sm">
                  <p className="font-title text-title-md text-on-surface">No projects yet in {activeTeam.name}</p>
                  <p className="text-body-sm text-on-surface-variant">
                    Create a project manually to track milestones, owners, and completion progress.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
                  {teamProjects.map((proj) => (
                    <article
                      key={proj.id}
                      className="glass-subtle rounded-lg p-gutter-md flex flex-col gap-gutter-sm"
                    >
                      <div className="flex items-center justify-between gap-gutter-sm">
                        <h3 className="font-title text-title-md text-on-surface truncate">{proj.name}</h3>
                        <span className="font-label text-label-sm text-primary tabular-nums shrink-0">
                          {proj.progress}%
                        </span>
                      </div>
                      <p className="text-body-sm text-on-surface-variant">
                        Lead: {proj.leadName} · {proj.dueDate}
                      </p>
                      {proj.description && (
                        <p className="text-body-sm text-on-surface-variant">{proj.description}</p>
                      )}
                      <div className="w-full h-2 rounded-full bg-slate-200/80 overflow-hidden">
                        <div className="h-full rounded-full bg-primary" style={{ width: `${proj.progress}%` }} />
                      </div>
                      <div className="flex items-center justify-between pt-gutter-xs">
                        <div className="flex items-center gap-gutter-sm">
                          <button
                            type="button"
                            onClick={() => updateProjectProgress(proj.id, proj.progress - 10)}
                            className="text-label-sm font-label text-on-surface-variant hover:text-on-surface"
                          >
                            -10%
                          </button>
                          <button
                            type="button"
                            onClick={() => updateProjectProgress(proj.id, proj.progress + 10)}
                            className="text-label-sm font-label text-primary hover:underline"
                          >
                            +10%
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => deleteProject(proj.id)}
                          className="text-label-sm font-label text-danger hover:underline"
                        >
                          Delete
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>

            <section className="glass-panel rounded-xl p-gutter-lg flex flex-col gap-gutter-md">
              <div className="flex items-center justify-between">
                <h2 className="font-title text-title-lg text-on-surface">Team To-Do Items</h2>
                <button
                  type="button"
                  onClick={() => navigate('todo')}
                  className="text-primary font-label text-label-md hover:underline"
                >
                  Open To-Do List
                </button>
              </div>
              {teamTodos.length === 0 ? (
                <p className="text-body-sm text-on-surface-variant">
                  No to-do items linked to {activeTeam.name} yet. Open To-Do List to write and tick off tasks.
                </p>
              ) : (
                <div className="flex flex-col gap-gutter-sm">
                  {teamTodos.map((td) => (
                    <div
                      key={td.id}
                      className="glass-subtle rounded-md px-gutter-md py-gutter-sm flex items-center justify-between gap-gutter-sm"
                    >
                      <div className="flex items-center gap-gutter-sm min-w-0">
                        <button
                          type="button"
                          onClick={() => toggleTodo(td.id)}
                          aria-label={`Toggle "${td.title}"`}
                          className={`w-7 h-7 rounded-full border-2 flex items-center justify-center shrink-0 ${
                            td.completed
                              ? 'bg-success border-success text-on-success'
                              : 'bg-white border-outline text-slate-400 hover:border-success'
                          }`}
                        >
                          <Icon name="check" className="text-body-md" />
                        </button>
                        <span
                          className={`font-title text-title-md truncate ${
                            td.completed ? 'line-through text-on-surface-variant' : 'text-on-surface'
                          }`}
                        >
                          {td.title}
                        </span>
                      </div>
                      <PriorityBadge priority={td.priority} compact />
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          {/* Right 4 Cols: Invite QR, Team Progress & Members */}
          <div className="lg:col-span-4 flex flex-col gap-gutter-lg">
            {/* Global Invite & QR Sharing Card */}
            <section className="glass-panel rounded-xl p-gutter-lg flex flex-col gap-gutter-md">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-title text-title-lg text-on-surface">Invite Teammates</h2>
                <span className="font-mono text-title-md text-primary tabular-nums">{activeTeam.inviteCode}</span>
              </div>
              <div className="flex items-center gap-gutter-md">
                <QrCodeCanvas value={inviteUrl} size={96} label={`Join ${activeTeam.name} QR code`} />
                <div className="min-w-0 flex-1 flex flex-col gap-2">
                  <p className="text-body-sm text-on-surface-variant">
                    Share code <strong className="font-mono text-on-surface">{activeTeam.inviteCode}</strong> or let teammates scan this QR code from any device.
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(inviteUrl).catch(() => {});
                        setCopiedInvite(true);
                        setTimeout(() => setCopiedInvite(false), 1800);
                      }}
                      className="px-3 py-1.5 rounded-md bg-white border border-outline text-on-surface font-label text-xs hover:border-primary/50"
                    >
                      {copiedInvite ? 'Link Copied' : 'Copy Invite Link'}
                    </button>
                    {canManageInvites && (
                      <button
                        type="button"
                        onClick={() => void manageInvitations(activeTeam.id, { action: 'rotate', expiresInHours: 168 })}
                        className="px-3 py-1.5 rounded-md bg-primary-container text-primary font-label text-xs hover:opacity-90"
                      >
                        Rotate Code
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </section>

            <section className="glass-panel rounded-xl p-gutter-lg flex flex-col gap-gutter-md">
              <h2 className="font-title text-title-lg text-on-surface">Team Progress</h2>
              <div className="flex items-baseline justify-between">
                <span className="font-headline text-headline-lg text-on-surface tabular-nums">
                  {avgProgress}%
                </span>
                <span className="text-body-sm text-on-surface-variant">Average project progress</span>
              </div>
              <div className="w-full h-2.5 rounded-full bg-slate-200/80 overflow-hidden">
                <div className="h-full bg-primary rounded-full" style={{ width: `${avgProgress}%` }} />
              </div>
            </section>

            <section className="glass-panel rounded-xl p-gutter-lg flex flex-col gap-gutter-md">
              <div className="flex items-center justify-between">
                <h2 className="font-title text-title-lg text-on-surface">Team Members</h2>
                <button
                  type="button"
                  onClick={() => navigate('members')}
                  className="text-primary font-label text-label-md hover:underline tabular-nums"
                >
                  All {activeTeam.members.length}
                </button>
              </div>
              <div className="flex flex-col gap-gutter-sm">
                {activeTeam.members.slice(0, 5).map((m) => (
                  <div key={m.id} className="flex items-center justify-between gap-gutter-sm">
                    <div className="flex items-center gap-gutter-sm min-w-0">
                      <SafeImage
                        src={m.avatarUrl}
                        alt={m.name}
                        fallbackText={m.name}
                        className="w-9 h-9 rounded-full object-cover border border-slate-200 shrink-0"
                      />
                      <div className="min-w-0">
                        <p className="font-label text-label-md text-on-surface truncate">{m.name}</p>
                        <p className="text-body-sm text-on-surface-variant truncate">{m.role}</p>
                      </div>
                    </div>
                    <span className="text-label-sm font-label text-success shrink-0">{m.status}</span>
                  </div>
                ))}
              </div>
            </section>
          </div>
        </div>
      </main>

      {/* New Project Modal */}
      {newProjectOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-gutter-md bg-slate-900/30 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setNewProjectOpen(false);
          }}
        >
          <div className="glass-modal rounded-xl p-gutter-lg text-on-surface max-w-md w-full">
            <header className="flex items-start justify-between gap-gutter-md mb-gutter-md">
              <h2 className="font-title text-title-lg text-on-surface">Create Project</h2>
              <button
                type="button"
                onClick={() => setNewProjectOpen(false)}
                aria-label="Close dialog"
                className="p-gutter-xs rounded text-on-surface-variant hover:text-on-surface"
              >
                <Icon name="close" className="text-title-lg" />
              </button>
            </header>
            <form onSubmit={handleCreateProject} className="flex flex-col gap-gutter-md">
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-on-surface">Project name</span>
                <input
                  type="text"
                  required
                  value={projName}
                  onChange={(e) => setProjName(e.target.value)}
                  placeholder="Enter project name"
                  className="w-full rounded-md bg-white border border-outline px-gutter-md py-gutter-sm text-body-md text-on-surface"
                />
              </label>
              <div className="grid grid-cols-2 gap-gutter-md">
                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-md text-on-surface">Project lead</span>
                  <select
                    value={projLead}
                    onChange={(e) => setProjLead(e.target.value)}
                    className="w-full rounded-md bg-white border border-outline px-gutter-md py-gutter-sm text-body-md text-on-surface"
                  >
                    {activeTeam.members.map((m) => (
                      <option key={m.id} value={m.name}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-md text-on-surface">Target due date</span>
                  <input
                    type="text"
                    value={projDue}
                    onChange={(e) => setProjDue(e.target.value)}
                    placeholder="e.g. Dec 24"
                    className="w-full rounded-md bg-white border border-outline px-gutter-md py-gutter-sm text-body-md text-on-surface"
                  />
                </label>
              </div>
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-on-surface">Description</span>
                <textarea
                  rows={2}
                  value={projDesc}
                  onChange={(e) => setProjDesc(e.target.value)}
                  placeholder="Scope and deliverables..."
                  className="w-full rounded-md bg-white border border-outline px-gutter-md py-gutter-sm text-body-md text-on-surface"
                />
              </label>
              <footer className="flex items-center justify-end gap-gutter-sm">
                <button
                  type="button"
                  onClick={() => setNewProjectOpen(false)}
                  className="px-gutter-md py-gutter-sm rounded-md bg-white border border-outline text-on-surface font-label text-label-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-gutter-lg py-gutter-sm rounded-md bg-primary text-on-primary font-label text-label-lg"
                >
                  Create Project
                </button>
              </footer>
            </form>
          </div>
        </div>
      )}

      <ExportBackupModal
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        initialScope="activeTeam"
      />
    </WorkspaceShell>
  );
};
