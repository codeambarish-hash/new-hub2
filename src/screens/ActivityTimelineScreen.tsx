import React, { useMemo, useState } from 'react';
import { Icon } from '../components/SafeMedia';
import { WorkspaceShell } from '../components/WorkspaceShell';
import { useWorkspace } from '../context/WorkspaceContext';
import type { ActivityCategory, AppRoute } from '../types/teamhub';
import {
  computeActivitySummary,
  filterActivities,
  formatActivityTime,
  formatClockStamp,
  getActivityCategory,
  type ActivityFilter,
} from '../utils/workspaceLogic';

const CATEGORY_META: Record<
  ActivityCategory,
  { label: string; route: AppRoute; actionLabel: string; nodeStyle: string }
> = {
  tasks: {
    label: 'Tasks',
    route: 'todo',
    actionLabel: 'Open To-Do List',
    nodeStyle: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  projects: {
    label: 'Projects',
    route: 'projects',
    actionLabel: 'Open Projects',
    nodeStyle: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  },
  members: {
    label: 'Members',
    route: 'members',
    actionLabel: 'Open Members',
    nodeStyle: 'bg-sky-50 text-sky-700 border-sky-200',
  },
  workspace: {
    label: 'Workspace',
    route: 'files',
    actionLabel: 'Open Files',
    nodeStyle: 'bg-slate-100 text-slate-700 border-slate-200',
  },
  security: {
    label: 'Security',
    route: 'settings',
    actionLabel: 'Vault Settings',
    nodeStyle: 'bg-amber-50 text-amber-700 border-amber-200',
  },
};

export const ActivityTimelineScreen: React.FC = () => {
  const { activities, clearActivities, teams, navigate, searchQuery } = useWorkspace();
  const [categoryFilter, setCategoryFilter] = useState<ActivityFilter>('all');
  const [teamFilter, setTeamFilter] = useState<string>('all');

  const summary = useMemo(() => computeActivitySummary(activities), [activities]);

  const visibleActivities = useMemo(
    () =>
      filterActivities(activities, {
        category: categoryFilter,
        teamId: teamFilter,
        searchQuery,
      }),
    [activities, categoryFilter, teamFilter, searchQuery]
  );

  return (
    <WorkspaceShell
      searchPlaceholder="Search activity log by person, task, project..."
      headerRightExtra={
        <button
          type="button"
          onClick={() => navigate('todo')}
          className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-md bg-primary text-on-primary font-label text-label-md hover:bg-primary/90 transition-colors whitespace-nowrap shrink-0 shadow-sm"
        >
          <Icon name="edit" className="text-title-md" />
          <span>Write Task</span>
        </button>
      }
    >
      <main className="flex-1 p-gutter-lg max-w-5xl w-full mx-auto flex flex-col gap-gutter-lg">
        {/* Header */}
        <section className="flex flex-col sm:flex-row sm:items-end justify-between gap-gutter-md">
          <div>
            <h1 className="font-headline text-headline-lg text-on-surface">
              Team Activity &amp; Timeline
            </h1>
            <p className="text-body-md text-on-surface-variant">
              Chronological feed of task completions, project creation, and team member updates.
            </p>
          </div>
          {activities.length > 0 && (
            <button
              type="button"
              onClick={clearActivities}
              className="self-start sm:self-auto px-gutter-md py-gutter-xs rounded-md bg-white/85 border border-outline text-on-surface-variant hover:text-danger hover:border-danger/40 font-label text-label-md transition-colors whitespace-nowrap"
            >
              Clear Log
            </button>
          )}
        </section>

        {/* Summary KPI Strip */}
        <section
          aria-label="Activity summary"
          className="grid grid-cols-2 lg:grid-cols-4 gap-gutter-md items-stretch"
        >
          <article className="glass-panel rounded-xl p-gutter-md flex flex-col gap-gutter-xs">
            <span className="font-label text-label-sm text-on-surface-variant">Total Events</span>
            <p className="font-headline text-headline-md text-on-surface tabular-nums">
              {summary.total}
            </p>
            <span className="text-xs text-on-surface-variant">Logged in workspace</span>
          </article>
          <article className="glass-panel rounded-xl p-gutter-md flex flex-col gap-gutter-xs">
            <span className="font-label text-label-sm text-on-surface-variant">Task Completions</span>
            <p className="font-headline text-headline-md text-success tabular-nums">
              {summary.completions}
            </p>
            <span className="text-xs text-on-surface-variant tabular-nums">
              {summary.tasks} task events total
            </span>
          </article>
          <article className="glass-panel rounded-xl p-gutter-md flex flex-col gap-gutter-xs">
            <span className="font-label text-label-sm text-on-surface-variant">Project Updates</span>
            <p className="font-headline text-headline-md text-primary tabular-nums">
              {summary.projects}
            </p>
            <span className="text-xs text-on-surface-variant">Creations &amp; milestones</span>
          </article>
          <article className="glass-panel rounded-xl p-gutter-md flex flex-col gap-gutter-xs">
            <span className="font-label text-label-sm text-on-surface-variant">Member Updates</span>
            <p className="font-headline text-headline-md text-secondary tabular-nums">
              {summary.members}
            </p>
            <span className="text-xs text-on-surface-variant">Joins, roles &amp; teams</span>
          </article>
        </section>

        {/* Filter Tabs + Team Selector */}
        <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
          <div
            role="tablist"
            aria-label="Filter activity timeline by category"
            className="inline-flex items-center gap-1 p-1 rounded-xl glass-subtle overflow-x-auto max-w-full"
          >
            {(
              [
                { id: 'all', label: 'All Activity', count: summary.total },
                { id: 'tasks', label: 'Tasks', count: summary.tasks },
                { id: 'projects', label: 'Projects', count: summary.projects },
                { id: 'members', label: 'Members', count: summary.members },
              ] as const
            ).map((tab) => {
              const selected = categoryFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setCategoryFilter(tab.id)}
                  className={`inline-flex items-center gap-1.5 px-gutter-md py-gutter-xs rounded-lg font-label text-label-md whitespace-nowrap transition-colors tabular-nums ${
                    selected
                      ? 'bg-primary text-on-primary shadow-sm'
                      : 'text-on-surface-variant hover:text-on-surface hover:bg-white/60'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`text-xs font-mono tabular-nums ${
                      selected ? 'text-white/90' : 'text-on-surface-variant'
                    }`}
                  >
                    ({tab.count})
                  </span>
                </button>
              );
            })}
          </div>

          {teams.length > 0 && (
            <select
              value={teamFilter}
              onChange={(e) => setTeamFilter(e.target.value)}
              aria-label="Filter timeline by team"
              className="rounded-lg bg-white/85 border border-outline/80 px-gutter-sm py-gutter-xs text-label-md font-label text-on-surface focus:border-primary focus:outline-none"
            >
              <option value="all">All teams</option>
              {teams.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          )}
        </div>

        {/* Vertical Timeline Feed */}
        <section aria-label="Activity timeline feed" className="glass-panel rounded-2xl p-gutter-lg">
          {visibleActivities.length === 0 ? (
            <div className="py-10 text-center flex flex-col items-center gap-gutter-sm">
              <div className="w-12 h-12 rounded-full bg-primary-container text-primary flex items-center justify-center">
                <Icon name="history" className="text-headline-md" />
              </div>
              <h2 className="font-title text-title-md text-on-surface">
                {activities.length === 0
                  ? 'No activity recorded yet'
                  : 'No timeline entries match this filter'}
              </h2>
              <p className="text-body-md text-on-surface-variant max-w-md">
                {activities.length === 0
                  ? 'Complete a to-do task, create a project, or add a team member to start building your live timeline feed.'
                  : 'Switch category tabs or clear your search query to see other events.'}
              </p>
              {activities.length === 0 && (
                <div className="flex flex-wrap items-center justify-center gap-gutter-sm mt-gutter-xs">
                  <button
                    type="button"
                    onClick={() => navigate('todo')}
                    className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-md bg-primary text-on-primary font-label text-label-md hover:bg-primary/90"
                  >
                    <Icon name="edit" className="text-title-md" />
                    <span>Write a Task</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('create-team')}
                    className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-md bg-white border border-outline text-on-surface font-label text-label-md hover:border-primary/40"
                  >
                    <Icon name="groups" className="text-title-md text-primary" />
                    <span>Create a Team</span>
                  </button>
                </div>
              )}
            </div>
          ) : (
            <ol className="relative flex flex-col">
              {visibleActivities.map((item, idx) => {
                const cat = getActivityCategory(item);
                const meta = CATEGORY_META[cat];
                const isLast = idx === visibleActivities.length - 1;
                const relativeTime = formatActivityTime(item.timestamp, item.timeAgo);
                const clockTime = formatClockStamp(item.timestamp);

                const toneRing =
                  item.iconTone === 'success'
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : item.iconTone === 'warning'
                      ? 'bg-amber-50 text-amber-700 border-amber-200'
                      : item.iconTone === 'tertiary'
                        ? 'bg-sky-50 text-sky-700 border-sky-200'
                        : 'bg-indigo-50 text-indigo-700 border-indigo-200';

                return (
                  <li key={item.id} className="relative flex items-start gap-4 pb-6 last:pb-0">
                    {/* Vertical timeline connector */}
                    {!isLast && (
                      <span
                        aria-hidden="true"
                        className="absolute left-[19px] top-10 bottom-0 w-px bg-slate-200/90"
                      />
                    )}

                    {/* Timeline Icon Node */}
                    <div
                      className={`relative z-10 w-10 h-10 rounded-full border flex items-center justify-center shrink-0 shadow-2xs ${toneRing}`}
                    >
                      <Icon name={item.icon} className="text-[20px]" />
                    </div>

                    {/* Timeline Event Card */}
                    <div className="flex-1 min-w-0 glass-subtle rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-body-md text-on-surface leading-snug">
                          <strong className="font-semibold text-on-surface">{item.actor}</strong>{' '}
                          <span className="text-on-surface-variant">{item.action}</span>{' '}
                          <span className="font-semibold text-on-surface">{item.target}</span>
                        </p>
                        <div className="flex flex-wrap items-center gap-2 mt-1 text-xs text-on-surface-variant">
                          <span className="font-label font-medium text-primary">{meta.label}</span>
                          {item.teamName && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>{item.teamName}</span>
                            </>
                          )}
                          {item.detail && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>{item.detail}</span>
                            </>
                          )}
                        </div>
                      </div>

                      <div className="flex sm:flex-col items-center sm:items-end justify-between gap-1 shrink-0">
                        <span className="text-xs font-mono text-on-surface-variant tabular-nums">
                          {relativeTime}
                          {clockTime ? ` · ${clockTime}` : ''}
                        </span>
                        <button
                          type="button"
                          onClick={() => navigate(meta.route)}
                          className="text-xs font-label text-primary hover:underline whitespace-nowrap"
                        >
                          {meta.actionLabel}
                        </button>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </section>
      </main>
    </WorkspaceShell>
  );
};
