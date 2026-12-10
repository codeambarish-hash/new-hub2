import React, { useEffect, useMemo, useState } from 'react';
import { Icon, SafeImage } from '../components/SafeMedia';
import { WorkspaceShell } from '../components/WorkspaceShell';
import { useWorkspace } from '../context/WorkspaceContext';
import type { TaskItem, TaskPriority, TaskStatus } from '../types/teamhub';

type TaskViewMode = 'kanban' | 'list' | 'calendar';
type TaskFilter = 'all' | 'mine' | 'high' | 'completed';

const COLUMNS: { status: TaskStatus; title: string; dotClass: string }[] = [
  { status: 'todo', title: 'To Do', dotClass: 'bg-slate-400' },
  { status: 'in_progress', title: 'In Progress', dotClass: 'bg-primary' },
  { status: 'in_review', title: 'In Review', dotClass: 'bg-warning' },
  { status: 'completed', title: 'Completed', dotClass: 'bg-success' },
];

export const TaskManagementScreen: React.FC = () => {
  const {
    profile,
    activeTeam,
    tasks,
    createTask,
    moveTaskStatus,
    addTaskComment,
    deleteTask,
    searchQuery,
    navigate,
  } = useWorkspace();

  const [viewMode, setViewMode] = useState<TaskViewMode>('kanban');
  const [filter, setFilter] = useState<TaskFilter>('all');
  const [draggedTaskId, setDraggedTaskId] = useState<string | null>(null);
  const [dragOverCol, setDragOverCol] = useState<TaskStatus | null>(null);

  const [newTaskOpen, setNewTaskOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newAssignee, setNewAssignee] = useState(
    activeTeam?.members[0]?.name || profile.displayName || ''
  );
  const [newPriority, setNewPriority] = useState<TaskPriority>('Medium');
  const [newDue, setNewDue] = useState('');

  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [commentText, setCommentText] = useState('');

  useEffect(() => {
    setNewAssignee(activeTeam?.members[0]?.name || profile.displayName || '');
  }, [activeTeam?.id, activeTeam?.members, profile.displayName]);

  const scopedTasks = useMemo(() => {
    if (!activeTeam) return tasks;
    return tasks.filter((t) => t.teamId === activeTeam.id || t.teamId === 'personal');
  }, [tasks, activeTeam]);

  const filteredTasks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return scopedTasks.filter((t) => {
      if (q && !t.title.toLowerCase().includes(q) && !t.assigneeName.toLowerCase().includes(q)) {
        return false;
      }
      if (filter === 'mine') {
        const me = profile.displayName.trim().toLowerCase();
        return me ? t.assigneeName.toLowerCase() === me : false;
      }
      if (filter === 'high') return t.priority === 'High';
      if (filter === 'completed') return t.status === 'completed';
      return true;
    });
  }, [scopedTasks, searchQuery, filter, profile.displayName]);

  const selectedTask = tasks.find((t) => t.id === selectedTaskId) || null;

  const handleCreateTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    createTask({
      teamId: activeTeam?.id || 'personal',
      title: newTitle,
      description: newDesc,
      assigneeName: newAssignee.trim() || profile.displayName.trim() || 'Unassigned',
      priority: newPriority,
      dueDate: newDue.trim() || 'No date',
      status: 'todo',
    });
    setNewTitle('');
    setNewDesc('');
    setNewDue('');
    setNewTaskOpen(false);
  };

  const renderBadgeText = (task: TaskItem) => {
    if (task.status === 'completed') return { label: 'Done', cls: 'text-success' };
    if (task.status === 'in_review') return { label: 'Review', cls: 'text-warning' };
    if (task.priority === 'High') return { label: 'High Priority', cls: 'text-danger' };
    if (task.priority === 'Medium') return { label: 'Medium', cls: 'text-primary' };
    return { label: 'Low', cls: 'text-on-surface-variant' };
  };

  const calendarDates = useMemo(() => {
    const dates = Array.from(new Set(filteredTasks.map((t) => t.dueDate).filter(Boolean)));
    if (dates.length > 0) return dates;
    const today = new Date();
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(today);
      d.setDate(today.getDate() + i);
      return d.toISOString().slice(0, 10);
    });
  }, [filteredTasks]);

  return (
    <WorkspaceShell
      searchPlaceholder="Filter tasks by title or assignee..."
      headerRightExtra={
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => navigate('todo')}
            className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/80 border border-outline text-on-surface font-label text-label-md hover:border-primary/40 transition-colors whitespace-nowrap"
          >
            <Icon name="checklist" className="text-[18px] text-primary" />
            <span>To-Do List</span>
          </button>
          <button
            type="button"
            onClick={() => setNewTaskOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-primary text-on-primary font-label text-label-md hover:bg-primary/90 transition-colors shadow-sm shadow-primary/20 whitespace-nowrap"
          >
            <Icon name="add" className="text-[18px]" />
            <span>New Task</span>
          </button>
        </div>
      }
    >
      <main className="flex-1 p-5 sm:p-8 max-w-7xl w-full mx-auto flex flex-col gap-6">
        {/* Header & View Mode Switcher */}
        <section className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h1 className="font-headline text-headline-lg text-on-surface">Task Board</h1>
            <p className="text-body-md text-on-surface-variant mt-0.5">
              {activeTeam
                ? `${activeTeam.name} · Drag tasks across stages or tick them complete.`
                : 'Personal board · Create a team anytime to collaborate with members.'}
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Task views"
            className="inline-flex items-center gap-1 p-1 rounded-xl glass-subtle self-start lg:self-auto"
          >
            {(
              [
                { mode: 'kanban', label: 'Kanban', icon: 'view_kanban' },
                { mode: 'list', label: 'List', icon: 'format_list_bulleted' },
                { mode: 'calendar', label: 'Schedule', icon: 'calendar_month' },
              ] as const
            ).map((tab) => {
              const active = viewMode === tab.mode;
              return (
                <button
                  key={tab.mode}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setViewMode(tab.mode)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg font-label text-label-md whitespace-nowrap transition-colors ${
                    active
                      ? 'bg-primary text-on-primary shadow-sm'
                      : 'text-on-surface-variant hover:text-on-surface hover:bg-white/60'
                  }`}
                >
                  <Icon name={tab.icon} className="text-[18px]" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Interactive Filter Tabs */}
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              { id: 'all', label: `All (${scopedTasks.length})` },
              { id: 'mine', label: 'Assigned to me' },
              { id: 'high', label: 'High priority' },
              { id: 'completed', label: 'Completed' },
            ] as const
          ).map((chip) => {
            const active = filter === chip.id;
            return (
              <button
                key={chip.id}
                type="button"
                onClick={() => setFilter(chip.id)}
                className={`px-3.5 py-1.5 rounded-lg border font-label text-label-md whitespace-nowrap transition-colors ${
                  active
                    ? 'bg-primary/10 border-primary/40 text-primary'
                    : 'bg-white/70 border-outline text-on-surface-variant hover:text-on-surface hover:bg-white'
                }`}
              >
                {chip.label}
              </button>
            );
          })}
        </div>

        {/* Empty State Banner if no tasks at all */}
        {scopedTasks.length === 0 && (
          <section className="glass-panel rounded-2xl p-8 text-center flex flex-col items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center">
              <Icon name="view_kanban" className="text-[26px]" />
            </div>
            <h2 className="font-title text-title-lg text-on-surface">No board tasks yet</h2>
            <p className="text-body-md text-on-surface-variant max-w-md">
              Add your first task manually to organize work across To Do, In Progress, In Review, and Completed.
            </p>
            <button
              type="button"
              onClick={() => setNewTaskOpen(true)}
              className="mt-1 inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-primary text-on-primary font-label text-label-lg hover:bg-primary/90 transition-colors shadow-sm shadow-primary/20"
            >
              <Icon name="edit" className="text-[18px]" />
              <span>Add First Task</span>
            </button>
          </section>
        )}

        {/* Kanban Board View */}
        {viewMode === 'kanban' && scopedTasks.length > 0 && (
          <section className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 items-start">
            {COLUMNS.map((col) => {
              const colTasks = filteredTasks.filter((t) => t.status === col.status);
              const isDropTarget = dragOverCol === col.status;
              return (
                <div
                  key={col.status}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragOverCol(col.status);
                  }}
                  onDragLeave={() => setDragOverCol(null)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragOverCol(null);
                    if (draggedTaskId) {
                      moveTaskStatus(draggedTaskId, col.status);
                      setDraggedTaskId(null);
                    }
                  }}
                  className={`rounded-2xl p-4 flex flex-col gap-3 min-h-[240px] transition-colors border ${
                    isDropTarget
                      ? 'border-primary/60 bg-primary/5 backdrop-blur-md'
                      : 'glass-subtle'
                  }`}
                >
                  <header className="flex items-center justify-between px-1">
                    <div className="flex items-center gap-2">
                      <span className={`w-2.5 h-2.5 rounded-full ${col.dotClass}`} />
                      <h2 className="font-title text-title-md text-on-surface">{col.title}</h2>
                    </div>
                    <span className="text-label-sm font-label text-on-surface-variant tabular-nums">
                      {colTasks.length}
                    </span>
                  </header>

                  {colTasks.length === 0 ? (
                    <p className="text-body-sm text-on-surface-variant py-8 text-center border border-dashed border-outline rounded-xl bg-white/40">
                      Drop tasks here
                    </p>
                  ) : (
                    colTasks.map((task) => {
                      const badge = renderBadgeText(task);
                      const isDone = task.status === 'completed';
                      return (
                        <article
                          key={task.id}
                          draggable
                          onDragStart={() => setDraggedTaskId(task.id)}
                          onDragEnd={() => {
                            setDraggedTaskId(null);
                            setDragOverCol(null);
                          }}
                          onClick={() => setSelectedTaskId(task.id)}
                          className={`bg-white/85 backdrop-blur-md border rounded-xl p-4 flex flex-col gap-2.5 cursor-pointer hover:border-primary/40 hover:shadow-md transition-all shadow-sm ${
                            task.status === 'in_progress'
                              ? 'border-primary/40'
                              : 'border-outline'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className={`font-label text-label-sm ${badge.cls}`}>
                              {badge.label}
                            </span>
                            <button
                              type="button"
                              aria-label={isDone ? 'Mark as To Do' : 'Tick task complete'}
                              title={isDone ? 'Mark as To Do' : 'Tick task complete'}
                              onClick={(e) => {
                                e.stopPropagation();
                                moveTaskStatus(task.id, isDone ? 'todo' : 'completed');
                              }}
                              className={`w-6 h-6 rounded-full border flex items-center justify-center transition-colors ${
                                isDone
                                  ? 'bg-success border-success text-white'
                                  : 'bg-white border-slate-300 text-transparent hover:border-success hover:text-success'
                              }`}
                            >
                              <Icon name="check" className="text-[14px]" />
                            </button>
                          </div>

                          <h3
                            className={`font-title text-title-md ${
                              isDone ? 'line-through text-on-surface-variant' : 'text-on-surface'
                            }`}
                          >
                            {task.title}
                          </h3>

                          {task.description && (
                            <p className="text-body-sm text-on-surface-variant line-clamp-2">
                              {task.description}
                            </p>
                          )}

                          <div className="flex items-center justify-between pt-2.5 border-t border-outline-variant">
                            <div className="flex items-center gap-2 min-w-0">
                              <SafeImage
                                src={task.assigneeAvatar}
                                alt={task.assigneeName}
                                className="w-6 h-6 rounded-full object-cover shrink-0"
                              />
                              <span className="text-label-sm text-on-surface-variant truncate">
                                {task.assigneeName}
                              </span>
                            </div>
                            <span className="text-label-sm text-on-surface-variant tabular-nums shrink-0">
                              {task.dueDate}
                            </span>
                          </div>
                        </article>
                      );
                    })
                  )}
                </div>
              );
            })}
          </section>
        )}

        {/* List View */}
        {viewMode === 'list' && scopedTasks.length > 0 && (
          <section className="glass-panel rounded-2xl p-6 overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-outline text-label-md font-label text-on-surface-variant">
                  <th className="py-3 pr-4 w-10">Done</th>
                  <th className="py-3 pr-4">Task</th>
                  <th className="py-3 px-4">Assignee</th>
                  <th className="py-3 px-4">Priority</th>
                  <th className="py-3 px-4">Due Date</th>
                  <th className="py-3 pl-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant text-body-md text-on-surface">
                {filteredTasks.map((task) => {
                  const isDone = task.status === 'completed';
                  return (
                    <tr key={task.id} className="hover:bg-white/60 transition-colors">
                      <td className="py-3 pr-4">
                        <button
                          type="button"
                          aria-label={isDone ? 'Mark incomplete' : 'Tick complete'}
                          onClick={() => moveTaskStatus(task.id, isDone ? 'todo' : 'completed')}
                          className={`w-6 h-6 rounded-full border flex items-center justify-center transition-colors ${
                            isDone
                              ? 'bg-success border-success text-white'
                              : 'bg-white border-slate-300 text-transparent hover:border-success hover:text-success'
                          }`}
                        >
                          <Icon name="check" className="text-[14px]" />
                        </button>
                      </td>
                      <td className="py-3 pr-4">
                        <button
                          type="button"
                          onClick={() => setSelectedTaskId(task.id)}
                          className={`font-title text-title-md hover:text-primary text-left ${
                            isDone ? 'line-through text-on-surface-variant' : 'text-on-surface'
                          }`}
                        >
                          {task.title}
                        </button>
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2">
                          <SafeImage
                            src={task.assigneeAvatar}
                            alt={task.assigneeName}
                            className="w-6 h-6 rounded-full object-cover"
                          />
                          <span className="text-body-sm text-on-surface-variant">
                            {task.assigneeName}
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`font-label text-label-sm ${
                            task.priority === 'High'
                              ? 'text-danger'
                              : task.priority === 'Medium'
                                ? 'text-warning'
                                : 'text-on-surface-variant'
                          }`}
                        >
                          {task.priority}
                        </span>
                      </td>
                      <td className="py-3 px-4 tabular-nums text-body-sm text-on-surface-variant">
                        {task.dueDate}
                      </td>
                      <td className="py-3 pl-4">
                        <select
                          value={task.status}
                          onChange={(e) => moveTaskStatus(task.id, e.target.value as TaskStatus)}
                          className="rounded-lg bg-white border border-outline px-2.5 py-1.5 text-label-md text-on-surface focus:outline-none focus:border-primary"
                        >
                          <option value="todo">To Do</option>
                          <option value="in_progress">In Progress</option>
                          <option value="in_review">In Review</option>
                          <option value="completed">Completed</option>
                        </select>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </section>
        )}

        {/* Schedule View */}
        {viewMode === 'calendar' && scopedTasks.length > 0 && (
          <section className="glass-panel rounded-2xl p-6 flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <h2 className="font-title text-title-lg text-on-surface">Task Schedule</h2>
              <span className="text-body-sm text-on-surface-variant tabular-nums">
                {filteredTasks.length} scheduled items
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {calendarDates.map((day) => {
                const dayTasks = filteredTasks.filter((t) => t.dueDate === day);
                return (
                  <div
                    key={day}
                    className="bg-white/75 border border-outline rounded-xl p-3.5 min-h-28 flex flex-col gap-2"
                  >
                    <span className="font-mono text-label-sm text-on-surface-variant tabular-nums">
                      {day}
                    </span>
                    {dayTasks.length === 0 ? (
                      <span className="text-body-sm text-slate-400">No items</span>
                    ) : (
                      dayTasks.map((dt) => (
                        <button
                          key={dt.id}
                          type="button"
                          onClick={() => setSelectedTaskId(dt.id)}
                          className="text-left px-2.5 py-1.5 rounded-lg bg-primary/10 border border-primary/25 text-label-sm text-primary hover:bg-primary/15 truncate"
                        >
                          {dt.title}
                        </button>
                      ))
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        )}
      </main>

      {/* New Task Modal */}
      {newTaskOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/25 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setNewTaskOpen(false);
          }}
        >
          <div className="glass-modal rounded-2xl p-6 text-on-surface max-w-lg w-full">
            <header className="flex items-start justify-between gap-4 mb-5">
              <div>
                <h2 className="font-title text-title-lg text-on-surface">Create Board Task</h2>
                <p className="text-body-sm text-on-surface-variant">
                  Add a task to track across workflow stages.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setNewTaskOpen(false)}
                aria-label="Close dialog"
                className="p-1.5 rounded-lg text-on-surface-variant hover:text-on-surface hover:bg-slate-100"
              >
                <Icon name="close" className="text-[20px]" />
              </button>
            </header>

            <form onSubmit={handleCreateTask} className="flex flex-col gap-4">
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-on-surface">Task title</span>
                <input
                  type="text"
                  required
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="Enter task title..."
                  className="w-full rounded-xl bg-white border border-outline px-3.5 py-2.5 text-body-md text-on-surface focus:outline-none focus:border-primary"
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-on-surface">Description</span>
                <textarea
                  rows={2}
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  placeholder="Optional details..."
                  className="w-full rounded-xl bg-white border border-outline px-3.5 py-2.5 text-body-md text-on-surface focus:outline-none focus:border-primary"
                />
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-md text-on-surface">Assignee</span>
                  {activeTeam && activeTeam.members.length > 0 ? (
                    <select
                      value={newAssignee}
                      onChange={(e) => setNewAssignee(e.target.value)}
                      className="w-full rounded-xl bg-white border border-outline px-3 py-2.5 text-body-md text-on-surface focus:outline-none focus:border-primary"
                    >
                      {activeTeam.members.map((m) => (
                        <option key={m.id} value={m.name}>
                          {m.name}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type="text"
                      value={newAssignee}
                      onChange={(e) => setNewAssignee(e.target.value)}
                      placeholder="Member name"
                      className="w-full rounded-xl bg-white border border-outline px-3 py-2.5 text-body-md text-on-surface focus:outline-none focus:border-primary"
                    />
                  )}
                </label>

                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-md text-on-surface">Priority</span>
                  <select
                    value={newPriority}
                    onChange={(e) => setNewPriority(e.target.value as TaskPriority)}
                    className="w-full rounded-xl bg-white border border-outline px-3 py-2.5 text-body-md text-on-surface focus:outline-none focus:border-primary"
                  >
                    <option value="High">High</option>
                    <option value="Medium">Medium</option>
                    <option value="Low">Low</option>
                  </select>
                </label>

                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-md text-on-surface">Due Date</span>
                  <input
                    type="date"
                    value={newDue}
                    onChange={(e) => setNewDue(e.target.value)}
                    className="w-full rounded-xl bg-white border border-outline px-3 py-2.5 text-body-md text-on-surface focus:outline-none focus:border-primary"
                  />
                </label>
              </div>

              <footer className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setNewTaskOpen(false)}
                  className="px-4 py-2 rounded-xl bg-white border border-outline text-on-surface font-label text-label-md hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-primary text-on-primary font-label text-label-md hover:bg-primary/90 shadow-sm"
                >
                  Create Task
                </button>
              </footer>
            </form>
          </div>
        </div>
      )}

      {/* Task Detail Modal */}
      {selectedTask && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/25 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedTaskId(null);
          }}
        >
          <div className="glass-modal rounded-2xl p-6 text-on-surface max-w-lg w-full flex flex-col gap-4">
            <header className="flex items-start justify-between gap-4">
              <div>
                <h2 className="font-title text-title-lg text-on-surface">{selectedTask.title}</h2>
                <p className="text-body-sm text-on-surface-variant">
                  Assigned to {selectedTask.assigneeName} · Due {selectedTask.dueDate}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedTaskId(null)}
                aria-label="Close dialog"
                className="p-1.5 rounded-lg text-on-surface-variant hover:text-on-surface hover:bg-slate-100"
              >
                <Icon name="close" className="text-[20px]" />
              </button>
            </header>

            {selectedTask.description && (
              <p className="text-body-md text-on-surface-variant">{selectedTask.description}</p>
            )}

            <div className="flex items-center justify-between gap-4">
              <label className="flex items-center gap-2">
                <span className="font-label text-label-md text-on-surface">Stage:</span>
                <select
                  value={selectedTask.status}
                  onChange={(e) => moveTaskStatus(selectedTask.id, e.target.value as TaskStatus)}
                  className="rounded-lg bg-white border border-outline px-2.5 py-1.5 text-body-sm text-on-surface"
                >
                  <option value="todo">To Do</option>
                  <option value="in_progress">In Progress</option>
                  <option value="in_review">In Review</option>
                  <option value="completed">Completed</option>
                </select>
              </label>

              <button
                type="button"
                onClick={() => {
                  deleteTask(selectedTask.id);
                  setSelectedTaskId(null);
                }}
                className="text-danger hover:underline font-label text-label-md"
              >
                Delete Task
              </button>
            </div>

            <div className="border-t border-outline-variant pt-4 flex flex-col gap-3">
              <h3 className="font-label text-label-md text-on-surface">
                Notes ({selectedTask.comments.length})
              </h3>
              <div className="flex flex-col gap-2 max-h-40 overflow-y-auto">
                {selectedTask.comments.length === 0 ? (
                  <p className="text-body-sm text-on-surface-variant">No notes added yet.</p>
                ) : (
                  selectedTask.comments.map((c) => (
                    <div
                      key={c.id}
                      className="flex items-start gap-2.5 bg-slate-50 border border-outline-variant p-2.5 rounded-xl"
                    >
                      <SafeImage
                        src={c.authorAvatar}
                        alt={c.authorName}
                        className="w-7 h-7 rounded-full object-cover shrink-0"
                      />
                      <div>
                        <p className="text-label-sm font-label text-on-surface">
                          {c.authorName}{' '}
                          <span className="text-on-surface-variant font-normal">{c.createdAt}</span>
                        </p>
                        <p className="text-body-sm text-on-surface-variant">{c.text}</p>
                      </div>
                    </div>
                  ))
                )}
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!commentText.trim()) return;
                  addTaskComment(selectedTask.id, commentText);
                  setCommentText('');
                }}
                className="flex items-center gap-2"
              >
                <input
                  type="text"
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                  placeholder="Write a note..."
                  className="flex-1 rounded-xl bg-white border border-outline px-3 py-2 text-body-sm text-on-surface focus:outline-none focus:border-primary"
                />
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-primary text-on-primary font-label text-label-md hover:bg-primary/90"
                >
                  Save
                </button>
              </form>
            </div>
          </div>
        </div>
      )}
    </WorkspaceShell>
  );
};
