import React, { useState } from 'react';
import { PriorityBadge } from '../components/PriorityBadge';
import { Icon, SafeImage } from '../components/SafeMedia';
import { WorkspaceShell } from '../components/WorkspaceShell';
import { useWorkspace } from '../context/WorkspaceContext';
import type { TaskPriority } from '../types/teamhub';
import { computeTodoStats, cyclePriority, formatActivityTime } from '../utils/workspaceLogic';

export const DashboardScreen: React.FC = () => {
  const {
    profile,
    teams,
    activeTeam,
    setActiveTeamId,
    projects,
    tasks,
    todos,
    addTodo,
    updateTodo,
    toggleTodo,
    activities,
    navigate,
    searchQuery,
  } = useWorkspace();

  const [quickTodoTitle, setQuickTodoTitle] = useState('');
  const [quickTodoPriority, setQuickTodoPriority] = useState<TaskPriority>('Medium');

  const q = searchQuery.trim().toLowerCase();
  const filteredTeams = q
    ? teams.filter((t) => t.name.toLowerCase().includes(q) || t.description.toLowerCase().includes(q))
    : teams;
  const filteredTodos = q
    ? todos.filter((t) => t.title.toLowerCase().includes(q) || t.notes.toLowerCase().includes(q))
    : todos.slice(0, 5);

  const todoStats = computeTodoStats(todos);
  const completedBoardTasks = tasks.filter((t) => t.status === 'completed').length;
  const totalCompleted = todoStats.completed + completedBoardTasks;
  const totalPending = todoStats.remaining + (tasks.length - completedBoardTasks);

  const handleQuickAddTodo = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickTodoTitle.trim()) return;
    addTodo({
      title: quickTodoTitle,
      priority: quickTodoPriority,
      teamId: activeTeam?.id ?? null,
    });
    setQuickTodoTitle('');
    setQuickTodoPriority('Medium');
  };

  const greetingName = profile.displayName.trim();

  return (
    <WorkspaceShell searchPlaceholder="Search teams, to-dos, projects...">
      <main className="flex-1 p-gutter-lg max-w-7xl w-full mx-auto flex flex-col gap-gutter-lg">
        {/* Welcome & Quick Actions */}
        <section className="flex flex-col lg:flex-row lg:items-center justify-between gap-gutter-md">
          <div>
            <h1 className="font-headline text-headline-lg text-on-surface">
              {greetingName ? `Welcome back, ${greetingName}` : 'Workspace Overview'}
            </h1>
            <p className="text-body-md text-on-surface-variant">
              Manage your teams, track projects, and check off daily to-do items.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-gutter-sm">
            <button
              type="button"
              onClick={() => navigate('todo')}
              className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-md bg-white/85 border border-slate-200 text-on-surface font-label text-label-md hover:border-primary/50 whitespace-nowrap"
            >
              <Icon name="edit" className="text-title-md text-primary" />
              <span>Write To-Do</span>
            </button>
            <button
              type="button"
              onClick={() => navigate('members')}
              className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-md bg-white/85 border border-slate-200 text-on-surface font-label text-label-md hover:border-primary/50 whitespace-nowrap"
            >
              <Icon name="person_add" className="text-title-md text-secondary" />
              <span>Manage Members</span>
            </button>
            <button
              type="button"
              onClick={() => navigate('tasks')}
              className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-md bg-white/85 border border-slate-200 text-on-surface font-label text-label-md hover:border-primary/50 whitespace-nowrap"
            >
              <Icon name="view_kanban" className="text-title-md text-tertiary" />
              <span>Task Board</span>
            </button>
          </div>
        </section>

        {/* Top 4 KPI Cards */}
        <section
          aria-label="Workspace statistics"
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-md items-stretch"
        >
          <article className="glass-panel rounded-xl p-gutter-lg flex flex-col gap-gutter-sm h-full">
            <div className="flex items-center justify-between">
              <span className="font-label text-label-md text-on-surface-variant">Total Teams</span>
              <Icon name="groups" className="text-title-lg text-primary" />
            </div>
            <p className="font-headline text-headline-lg text-on-surface tabular-nums">{teams.length}</p>
            <span className="text-body-sm text-on-surface-variant">
              {teams.length === 0 ? 'Create your first team' : 'Active workspaces'}
            </span>
          </article>

          <article className="glass-panel rounded-xl p-gutter-lg flex flex-col gap-gutter-sm h-full">
            <div className="flex items-center justify-between">
              <span className="font-label text-label-md text-on-surface-variant">Active Projects</span>
              <Icon name="folder_open" className="text-title-lg text-secondary" />
            </div>
            <p className="font-headline text-headline-lg text-on-surface tabular-nums">{projects.length}</p>
            <span className="text-body-sm text-on-surface-variant">
              {projects.length === 0 ? 'No projects added yet' : 'Tracked across teams'}
            </span>
          </article>

          <article className="glass-panel rounded-xl p-gutter-lg flex flex-col gap-gutter-sm h-full">
            <div className="flex items-center justify-between">
              <span className="font-label text-label-md text-on-surface-variant">Open Tasks</span>
              <Icon name="pending_actions" className="text-title-lg text-warning" />
            </div>
            <p className="font-headline text-headline-lg text-on-surface tabular-nums">{totalPending}</p>
            <span className="text-body-sm text-on-surface-variant tabular-nums">
              {todoStats.remaining} in To-Do List
            </span>
          </article>

          <article className="glass-panel rounded-xl p-gutter-lg flex flex-col gap-gutter-sm h-full">
            <div className="flex items-center justify-between">
              <span className="font-label text-label-md text-on-surface-variant">Completed Tasks</span>
              <Icon name="task_alt" className="text-title-lg text-success" />
            </div>
            <p className="font-headline text-headline-lg text-on-surface tabular-nums">{totalCompleted}</p>
            <span className="text-body-sm text-success tabular-nums">
              {todoStats.completionPct}% to-do completion
            </span>
          </article>
        </section>

        {/* Main Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
          {/* Left 8 Cols */}
          <div className="lg:col-span-8 flex flex-col gap-gutter-lg">
            {/* Quick To-Do List Card */}
            <section className="glass-panel rounded-xl p-gutter-lg flex flex-col gap-gutter-md">
              <div className="flex items-center justify-between">
                <h2 className="font-title text-title-lg text-on-surface">Quick To-Do List</h2>
                <button
                  type="button"
                  onClick={() => navigate('todo')}
                  className="text-primary hover:underline font-label text-label-md"
                >
                  Open Full List
                </button>
              </div>

              <form onSubmit={handleQuickAddTodo} className="flex flex-wrap sm:flex-nowrap items-center gap-gutter-sm">
                <div className="relative flex-1 min-w-[200px] flex items-center">
                  <Icon
                    name="edit"
                    className="absolute left-gutter-md text-primary text-title-md pointer-events-none"
                  />
                  <input
                    type="text"
                    value={quickTodoTitle}
                    onChange={(e) => setQuickTodoTitle(e.target.value)}
                    placeholder="Write a quick task with pen..."
                    aria-label="Quick write task"
                    className="w-full rounded-md bg-white border border-slate-200 pl-10 pr-gutter-md py-gutter-xs text-body-md text-on-surface placeholder:text-slate-400 focus:border-primary focus:ring-2 focus:ring-primary/15 focus:outline-none"
                  />
                </div>
                <select
                  value={quickTodoPriority}
                  onChange={(e) => setQuickTodoPriority(e.target.value as TaskPriority)}
                  aria-label="Quick task priority"
                  className="rounded-md bg-white border border-slate-200 px-gutter-sm py-gutter-xs text-label-md font-label text-on-surface focus:border-primary focus:outline-none"
                >
                  <option value="High">High</option>
                  <option value="Medium">Medium</option>
                  <option value="Low">Low</option>
                </select>
                <button
                  type="submit"
                  className="px-gutter-md py-gutter-xs rounded-md bg-primary text-on-primary font-label text-label-md hover:bg-primary/90 whitespace-nowrap"
                >
                  Add
                </button>
              </form>

              {filteredTodos.length === 0 ? (
                <div className="glass-subtle rounded-lg p-gutter-lg text-center">
                  <p className="text-body-md text-on-surface-variant">
                    No to-do items yet. Write a task above and tick it off when complete.
                  </p>
                </div>
              ) : (
                <div className="flex flex-col gap-gutter-sm">
                  {filteredTodos.map((item) => (
                    <div
                      key={item.id}
                      className="glass-subtle rounded-lg px-gutter-md py-gutter-sm flex items-center justify-between gap-gutter-md"
                    >
                      <div className="flex items-center gap-gutter-sm min-w-0">
                        <button
                          type="button"
                          onClick={() => toggleTodo(item.id)}
                          aria-label={
                            item.completed
                              ? `Uncheck "${item.title}"`
                              : `Tick complete "${item.title}"`
                          }
                          className={`w-7 h-7 rounded-full border-2 flex items-center justify-center shrink-0 transition-colors ${
                            item.completed
                              ? 'bg-success border-success text-on-success'
                              : 'bg-white border-outline text-slate-400 hover:border-success hover:text-success'
                          }`}
                        >
                          <Icon name="check" className="text-body-md" />
                        </button>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 min-w-0">
                            <p
                              className={`font-title text-title-md truncate ${
                                item.completed ? 'line-through text-on-surface-variant' : 'text-on-surface'
                              }`}
                            >
                              {item.title}
                            </p>
                            <PriorityBadge
                              priority={item.priority}
                              compact
                              onClick={() =>
                                updateTodo(item.id, { priority: cyclePriority(item.priority) })
                              }
                              ariaLabel={`Change priority for "${item.title}", currently ${item.priority}`}
                            />
                          </div>
                          {item.dueDate && (
                            <p className="text-body-sm text-on-surface-variant">Due {item.dueDate}</p>
                          )}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => navigate('todo')}
                        aria-label={`Edit "${item.title}" in To-Do List`}
                        className="p-gutter-xs rounded-md text-on-surface-variant hover:text-primary shrink-0"
                      >
                        <Icon name="edit" className="text-title-md" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* My Teams */}
            <section className="glass-panel rounded-xl p-gutter-lg flex flex-col gap-gutter-md">
              <div className="flex items-center justify-between">
                <h2 className="font-title text-title-lg text-on-surface">My Teams</h2>
                <button
                  type="button"
                  onClick={() => navigate('create-team')}
                  className="text-primary hover:underline font-label text-label-md"
                >
                  + Create Team
                </button>
              </div>

              {filteredTeams.length === 0 ? (
                <div className="glass-subtle rounded-lg p-gutter-lg text-center flex flex-col items-center gap-gutter-sm">
                  <Icon name="groups" className="text-headline-md text-slate-400" />
                  <p className="font-title text-title-md text-on-surface">No teams created yet</p>
                  <p className="text-body-sm text-on-surface-variant max-w-sm">
                    Create your own team manually to add members, manage projects, and organize team files.
                  </p>
                  <button
                    type="button"
                    onClick={() => navigate('create-team')}
                    className="mt-gutter-xs px-gutter-md py-gutter-xs rounded-md bg-primary text-on-primary font-label text-label-md"
                  >
                    Create Your First Team
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
                  {filteredTeams.map((team) => {
                    const teamProjectsCount = projects.filter((p) => p.teamId === team.id).length;
                    return (
                      <button
                        key={team.id}
                        type="button"
                        onClick={() => {
                          setActiveTeamId(team.id);
                          navigate('team-workspace');
                        }}
                        className="text-left glass-subtle hover:border-primary/50 rounded-lg p-gutter-md flex items-center gap-gutter-md transition-colors"
                      >
                        <SafeImage
                          src={team.logoUrl}
                          alt={team.name}
                          fallbackText={team.name}
                          className="w-12 h-12 rounded-md object-cover border border-slate-200 shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-gutter-xs">
                            <h3 className="font-title text-title-md text-on-surface truncate">{team.name}</h3>
                            <span className="font-label text-label-sm text-primary shrink-0">
                              {team.myRole.replace('Team ', '')}
                            </span>
                          </div>
                          <p className="text-body-sm text-on-surface-variant tabular-nums">
                            {team.members.length} members · {teamProjectsCount} projects
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </section>
          </div>

          {/* Right 4 Cols: Team Members + Recent Activity */}
          <div className="lg:col-span-4 flex flex-col gap-gutter-lg">
            {/* Active Team Members */}
            <section className="glass-panel rounded-xl p-gutter-lg flex flex-col gap-gutter-md">
              <div className="flex items-center justify-between">
                <h2 className="font-title text-title-lg text-on-surface">
                  {activeTeam ? `${activeTeam.name} Members` : 'Team Members'}
                </h2>
                <button
                  type="button"
                  onClick={() => navigate('members')}
                  className="text-primary font-label text-label-md hover:underline"
                >
                  Manage
                </button>
              </div>
              {!activeTeam || activeTeam.members.length === 0 ? (
                <p className="text-body-sm text-on-surface-variant">
                  Create a team and add your teammates manually to see them here.
                </p>
              ) : (
                <div className="flex flex-col gap-gutter-sm">
                  {activeTeam.members.slice(0, 5).map((member) => (
                    <div key={member.id} className="flex items-center justify-between gap-gutter-sm">
                      <div className="flex items-center gap-gutter-sm min-w-0">
                        <SafeImage
                          src={member.avatarUrl}
                          alt={member.name}
                          fallbackText={member.name}
                          className="w-9 h-9 rounded-full object-cover border border-slate-200 shrink-0"
                        />
                        <div className="min-w-0">
                          <p className="font-label text-label-md text-on-surface truncate">{member.name}</p>
                          <p className="text-body-sm text-on-surface-variant truncate">{member.role}</p>
                        </div>
                      </div>
                      <span className="text-label-sm font-label text-on-surface-variant shrink-0">
                        {member.status}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Recent Activity Timeline */}
            <section className="glass-panel rounded-xl p-gutter-lg flex flex-col gap-gutter-md">
              <div className="flex items-center justify-between gap-gutter-sm">
                <h2 className="font-title text-title-lg text-on-surface">Activity Timeline</h2>
                <button
                  type="button"
                  onClick={() => navigate('activity')}
                  className="text-primary font-label text-label-md hover:underline whitespace-nowrap"
                >
                  View Full Log
                </button>
              </div>
              {activities.length === 0 ? (
                <p className="text-body-sm text-on-surface-variant">
                  Your actions—task completions, project creation, and team member updates—will appear here.
                </p>
              ) : (
                <ol className="relative flex flex-col">
                  {activities.slice(0, 6).map((act, idx, list) => {
                    const isLast = idx === list.length - 1;
                    const nodeTone =
                      act.iconTone === 'success'
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : act.iconTone === 'warning'
                          ? 'bg-amber-50 text-amber-700 border-amber-200'
                          : act.iconTone === 'tertiary'
                            ? 'bg-sky-50 text-sky-700 border-sky-200'
                            : 'bg-indigo-50 text-indigo-700 border-indigo-200';
                    return (
                      <li key={act.id} className="relative flex items-start gap-3 pb-4 last:pb-0">
                        {!isLast && (
                          <span
                            aria-hidden="true"
                            className="absolute left-[13px] top-7 bottom-0 w-px bg-slate-200/90"
                          />
                        )}
                        <span
                          className={`relative z-10 w-7 h-7 rounded-full border flex items-center justify-center shrink-0 ${nodeTone}`}
                        >
                          <Icon name={act.icon} className="text-[15px]" />
                        </span>
                        <div className="min-w-0 flex-1 text-body-sm">
                          <p className="text-on-surface-variant leading-snug">
                            <strong className="text-on-surface font-medium">{act.actor}</strong> {act.action}{' '}
                            <em className="not-italic font-medium text-on-surface">{act.target}</em>
                          </p>
                          <p className="text-xs text-on-surface-variant mt-0.5 tabular-nums">
                            {formatActivityTime(act.timestamp, act.timeAgo)}
                            {act.detail ? ` · ${act.detail}` : ''}
                          </p>
                        </div>
                      </li>
                    );
                  })}
                </ol>
              )}
            </section>
          </div>
        </div>
      </main>
    </WorkspaceShell>
  );
};
