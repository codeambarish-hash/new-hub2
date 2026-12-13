import React, { useMemo, useRef, useState } from 'react';
import { PriorityBadge, PrioritySelector } from '../components/PriorityBadge';
import { Icon } from '../components/SafeMedia';
import { WorkspaceShell } from '../components/WorkspaceShell';
import { useWorkspace } from '../context/WorkspaceContext';
import type { TaskPriority, TodoItem } from '../types/teamhub';
import {
  computeTodoStats,
  cyclePriority,
  filterTodos,
  type TodoPriorityFilter,
  type TodoStatusFilter,
} from '../utils/workspaceLogic';

export const TodoListScreen: React.FC = () => {
  const {
    activeTeam,
    todos,
    addTodo,
    updateTodo,
    toggleTodo,
    deleteTodo,
    clearCompletedTodos,
    searchQuery,
  } = useWorkspace();

  const writerInputRef = useRef<HTMLInputElement>(null);

  const [composerOpen, setComposerOpen] = useState(true);
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [priority, setPriority] = useState<TaskPriority>('Medium');
  const [dueDate, setDueDate] = useState('');
  const [assigneeName, setAssigneeName] = useState('');
  const [filter, setFilter] = useState<TodoStatusFilter>('all');
  const [priorityFilter, setPriorityFilter] = useState<TodoPriorityFilter>('All');

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [editPriority, setEditPriority] = useState<TaskPriority>('Medium');
  const [editDueDate, setEditDueDate] = useState('');
  const [editAssignee, setEditAssignee] = useState('');

  const scopedTodos = useMemo(
    () =>
      filterTodos(todos, {
        statusFilter: filter,
        priorityFilter,
        searchQuery,
      }),
    [todos, filter, priorityFilter, searchQuery]
  );

  const stats = useMemo(() => computeTodoStats(todos), [todos]);

  const focusPenWriter = () => {
    setComposerOpen(true);
    setTimeout(() => writerInputRef.current?.focus(), 0);
  };

  const handleWriteTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    addTodo({
      title,
      notes,
      priority,
      dueDate,
      assigneeName,
      teamId: activeTeam?.id ?? null,
    });
    setTitle('');
    setNotes('');
    setDueDate('');
    setAssigneeName('');
    setPriority('Medium');
    writerInputRef.current?.focus();
  };

  const startPenEdit = (item: TodoItem) => {
    setEditingId(item.id);
    setEditTitle(item.title);
    setEditNotes(item.notes);
    setEditPriority(item.priority);
    setEditDueDate(item.dueDate);
    setEditAssignee(item.assigneeName);
  };

  const savePenEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingId || !editTitle.trim()) return;
    updateTodo(editingId, {
      title: editTitle,
      notes: editNotes,
      priority: editPriority,
      dueDate: editDueDate,
      assigneeName: editAssignee,
    });
    setEditingId(null);
  };

  return (
    <WorkspaceShell
      searchPlaceholder="Search your to-do tasks..."
      headerRightExtra={
        <button
          type="button"
          onClick={focusPenWriter}
          className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded bg-primary text-on-primary font-label text-label-md hover:bg-primary/90 transition-colors whitespace-nowrap shrink-0"
        >
          <Icon name="edit" className="text-title-md" />
          <span>Write Task</span>
        </button>
      }
    >
      <main className="flex-1 p-gutter-lg max-w-5xl w-full mx-auto flex flex-col gap-gutter-lg">
        {/* Header & Live Progress Summary */}
        <section className="flex flex-col sm:flex-row sm:items-end justify-between gap-gutter-md">
          <div>
            <h1 className="font-headline text-headline-lg text-on-surface">To-Do List</h1>
            <p className="text-body-md text-on-surface-variant">
              Use the pen option to write or edit tasks and the tick option to mark them complete.
            </p>
          </div>
          <div className="flex items-center gap-gutter-md text-body-sm text-on-surface-variant tabular-nums">
            <span>
              <strong className="text-on-surface font-semibold">{stats.remaining}</strong> remaining
            </span>
            <span aria-hidden="true">·</span>
            <span>
              <strong className="text-success font-semibold">{stats.completed}</strong> completed
            </span>
            <span aria-hidden="true">·</span>
            <span>
              <strong className="text-primary font-semibold">{stats.completionPct}%</strong> done
            </span>
          </div>
        </section>

        {/* Progress Bar */}
        <div className="w-full h-2 rounded-full bg-slate-200/80 overflow-hidden">
          <div
            className="h-full bg-success rounded-full transition-all duration-200"
            style={{ width: `${stats.completionPct}%` }}
          />
        </div>

        {/* Pen Task Writer Card */}
        <section className="glass-panel rounded-xl p-gutter-lg flex flex-col gap-gutter-md">
          <div className="flex items-center justify-between gap-gutter-sm">
            <div className="flex items-center gap-gutter-sm">
              <div className="w-9 h-9 rounded-md bg-primary-container text-primary flex items-center justify-center shrink-0">
                <Icon name="edit" className="text-title-md" />
              </div>
              <div>
                <h2 className="font-title text-title-md text-on-surface">Write a Task</h2>
                <p className="text-body-sm text-on-surface-variant">
                  {activeTeam ? `Linked to ${activeTeam.name}` : 'Personal workspace list'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setComposerOpen((v) => !v)}
              className="text-label-md font-label text-on-surface-variant hover:text-on-surface whitespace-nowrap"
            >
              {composerOpen ? 'Hide writer' : 'Open pen writer'}
            </button>
          </div>

          {composerOpen && (
            <form onSubmit={handleWriteTask} className="flex flex-col gap-gutter-md">
              <div className="flex flex-col sm:flex-row gap-gutter-sm">
                <div className="relative flex-1 flex items-center">
                  <Icon
                    name="edit"
                    className="absolute left-gutter-md text-primary text-title-md pointer-events-none"
                  />
                  <input
                    ref={writerInputRef}
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Write a new task here..."
                    aria-label="Write a new task"
                    className="w-full rounded-md bg-white/90 border border-outline px-gutter-md pl-10 py-gutter-sm text-body-md text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  className="inline-flex items-center justify-center gap-gutter-xs px-gutter-lg py-gutter-sm rounded-md bg-primary text-on-primary font-label text-label-lg hover:bg-primary/90 transition-colors whitespace-nowrap shrink-0"
                >
                  <Icon name="edit_note" className="text-title-md" />
                  <span>Add Task</span>
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-gutter-sm">
                <div className="flex items-center gap-gutter-xs">
                  <span className="text-label-md font-label text-on-surface-variant whitespace-nowrap">
                    Priority:
                  </span>
                  <PrioritySelector
                    value={priority}
                    onChange={setPriority}
                    ariaLabel="New task priority"
                  />
                </div>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Optional notes..."
                  aria-label="Task notes"
                  className="flex-1 min-w-[180px] rounded-md bg-white/80 border border-outline/80 px-gutter-md py-gutter-xs text-body-sm text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:outline-none"
                />
                <input
                  type="text"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  placeholder="Due date (optional)"
                  aria-label="Task due date"
                  className="w-full sm:w-44 rounded-md bg-white/80 border border-outline/80 px-gutter-sm py-gutter-xs text-body-sm text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:outline-none"
                />
              </div>

              {activeTeam && activeTeam.members.length > 0 && (
                <div className="flex items-center gap-gutter-sm">
                  <label htmlFor="todo-assignee" className="text-label-md font-label text-on-surface-variant">
                    Assign to:
                  </label>
                  <select
                    id="todo-assignee"
                    value={assigneeName}
                    onChange={(e) => setAssigneeName(e.target.value)}
                    className="rounded-md bg-white/80 border border-outline/80 px-gutter-sm py-gutter-xs text-body-sm text-on-surface focus:border-primary focus:outline-none"
                  >
                    <option value="">Unassigned</option>
                    {activeTeam.members.map((m) => (
                      <option key={m.id} value={m.name}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </form>
          )}
        </section>

        {/* Filter Tabs (All / Active / Completed) + Priority Filter */}
        <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
          <div
            role="tablist"
            aria-label="Filter to-do tasks by status"
            className="inline-flex items-center gap-1 p-1 rounded-xl glass-subtle"
          >
            {(
              [
                { id: 'all', label: 'All', count: stats.total },
                { id: 'active', label: 'Active', count: stats.remaining },
                { id: 'completed', label: 'Completed', count: stats.completed },
              ] as const
            ).map((tab) => {
              const selected = filter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setFilter(tab.id)}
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

          <div className="flex flex-wrap items-center gap-gutter-sm">
            <select
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value as TodoPriorityFilter)}
              aria-label="Filter by priority level"
              className="rounded-lg bg-white/80 border border-outline/80 px-gutter-sm py-gutter-xs text-label-md font-label text-on-surface focus:border-primary focus:outline-none"
            >
              <option value="All">All priorities</option>
              <option value="High">High priority</option>
              <option value="Medium">Medium priority</option>
              <option value="Low">Low priority</option>
            </select>

            {stats.completed > 0 && (
              <button
                type="button"
                onClick={clearCompletedTodos}
                className="text-label-md font-label text-on-surface-variant hover:text-danger transition-colors whitespace-nowrap"
              >
                Clear completed
              </button>
            )}
          </div>
        </div>

        {/* To-Do Items List */}
        <section aria-label="To-do tasks" className="flex flex-col gap-gutter-sm">
          {scopedTodos.length === 0 ? (
            <div className="glass-panel rounded-xl p-gutter-xl text-center flex flex-col items-center gap-gutter-sm">
              <div className="w-12 h-12 rounded-full bg-primary-container text-primary flex items-center justify-center">
                <Icon name="checklist" className="text-headline-md" />
              </div>
              <h2 className="font-title text-title-md text-on-surface">
                {todos.length === 0 ? 'Your To-Do List is empty' : 'No tasks match this filter'}
              </h2>
              <p className="text-body-md text-on-surface-variant max-w-md">
                {todos.length === 0
                  ? 'Click Write Task above to jot down your first action item, then tick it off once complete.'
                  : 'Switch filters or clear your search to view your other tasks.'}
              </p>
              {todos.length === 0 && (
                <button
                  type="button"
                  onClick={focusPenWriter}
                  className="mt-gutter-xs inline-flex items-center gap-gutter-xs px-gutter-lg py-gutter-sm rounded-md bg-primary text-on-primary font-label text-label-md hover:bg-primary/90"
                >
                  <Icon name="edit" className="text-title-md" />
                  <span>Write First Task</span>
                </button>
              )}
            </div>
          ) : (
            scopedTodos.map((item) => {
              const isEditing = editingId === item.id;

              return (
                <article
                  key={item.id}
                  className={`glass-panel rounded-xl p-gutter-md transition-colors ${
                    item.completed ? 'bg-white/55 border-success/30' : 'hover:border-primary/40'
                  }`}
                >
                  {isEditing ? (
                    <form onSubmit={savePenEdit} className="flex flex-col gap-gutter-sm">
                      <div className="flex items-center gap-gutter-sm">
                        <Icon name="edit" className="text-primary text-title-md shrink-0" />
                        <input
                          type="text"
                          required
                          value={editTitle}
                          onChange={(e) => setEditTitle(e.target.value)}
                          aria-label="Edit task title"
                          className="flex-1 rounded-md bg-white border border-primary/60 px-gutter-md py-gutter-xs text-body-md text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/20"
                        />
                      </div>
                      <div className="flex flex-wrap items-center gap-gutter-sm">
                        <PrioritySelector
                          value={editPriority}
                          onChange={setEditPriority}
                          ariaLabel="Edit task priority"
                          compact
                        />
                        <input
                          type="text"
                          value={editNotes}
                          onChange={(e) => setEditNotes(e.target.value)}
                          placeholder="Notes..."
                          aria-label="Edit task notes"
                          className="flex-1 min-w-[160px] rounded-md bg-white border border-outline px-gutter-sm py-gutter-xs text-body-sm text-on-surface"
                        />
                        <input
                          type="text"
                          value={editDueDate}
                          onChange={(e) => setEditDueDate(e.target.value)}
                          placeholder="Due date"
                          aria-label="Edit task due date"
                          className="w-full sm:w-40 rounded-md bg-white border border-outline px-gutter-sm py-gutter-xs text-body-sm text-on-surface"
                        />
                      </div>
                      <div className="flex items-center justify-end gap-gutter-sm pt-gutter-xs">
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="px-gutter-md py-gutter-xs rounded-md bg-surface-container-high border border-outline text-on-surface font-label text-label-md"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          className="px-gutter-md py-gutter-xs rounded-md bg-primary text-on-primary font-label text-label-md"
                        >
                          Save Task
                        </button>
                      </div>
                    </form>
                  ) : (
                    <div className="flex items-start justify-between gap-gutter-md">
                      <div className="flex items-start gap-gutter-md min-w-0 flex-1">
                        {/* Tick Option to Complete / Uncomplete Task */}
                        <button
                          type="button"
                          onClick={() => toggleTodo(item.id)}
                          aria-label={
                            item.completed
                              ? `Mark "${item.title}" incomplete`
                              : `Tick complete "${item.title}"`
                          }
                          aria-pressed={item.completed}
                          title={item.completed ? 'Completed — click to undo' : 'Tick to complete task'}
                          className={`mt-0.5 w-8 h-8 rounded-full border-2 flex items-center justify-center shrink-0 transition-all ${
                            item.completed
                              ? 'bg-success border-success text-on-success shadow-sm'
                              : 'bg-white border-outline hover:border-success hover:text-success text-slate-400'
                          }`}
                        >
                          <Icon name="check" className="text-title-md" />
                        </button>

                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <p
                              className={`font-title text-title-md break-words ${
                                item.completed ? 'line-through text-on-surface-variant' : 'text-on-surface'
                              }`}
                            >
                              {item.title}
                            </p>
                            <PriorityBadge
                              priority={item.priority}
                              onClick={() =>
                                updateTodo(item.id, { priority: cyclePriority(item.priority) })
                              }
                              ariaLabel={`Change priority for "${item.title}", currently ${item.priority}`}
                              title={`Priority: ${item.priority} — click to cycle`}
                            />
                          </div>
                          {item.notes && (
                            <p className="text-body-sm text-on-surface-variant mt-gutter-xs">
                              {item.notes}
                            </p>
                          )}
                          {(item.dueDate || item.assigneeName || item.completed) && (
                            <div className="flex flex-wrap items-center gap-gutter-xs mt-gutter-xs text-body-sm text-on-surface-variant">
                              {item.dueDate && (
                                <span className="tabular-nums">Due {item.dueDate}</span>
                              )}
                              {item.dueDate && item.assigneeName && <span aria-hidden="true">·</span>}
                              {item.assigneeName && <span>{item.assigneeName}</span>}
                              {(item.dueDate || item.assigneeName) && item.completed && (
                                <span aria-hidden="true">·</span>
                              )}
                              {item.completed && (
                                <span className="text-success font-label">Completed</span>
                              )}
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Pen Edit Option & Delete */}
                      <div className="flex items-center gap-gutter-xs shrink-0">
                        <button
                          type="button"
                          onClick={() => startPenEdit(item)}
                          aria-label={`Edit "${item.title}"`}
                          title="Edit task with pen"
                          className="w-9 h-9 rounded-md bg-white/80 border border-outline/80 hover:border-primary hover:text-primary text-on-surface-variant flex items-center justify-center transition-colors"
                        >
                          <Icon name="edit" className="text-title-md" />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteTodo(item.id)}
                          aria-label={`Delete "${item.title}"`}
                          title="Delete task"
                          className="w-9 h-9 rounded-md bg-white/80 border border-outline/80 hover:border-danger hover:text-danger text-on-surface-variant flex items-center justify-center transition-colors"
                        >
                          <Icon name="delete" className="text-title-md" />
                        </button>
                      </div>
                    </div>
                  )}
                </article>
              );
            })
          )}
        </section>
      </main>
    </WorkspaceShell>
  );
};
