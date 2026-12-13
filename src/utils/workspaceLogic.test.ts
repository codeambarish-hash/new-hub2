import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addMemberToTeam,
  addTodoInState,
  appendActivity,
  computeActivitySummary,
  computeTodoStats,
  createEmptyWorkspaceState,
  createTeamInState,
  cyclePriority,
  deleteTeamInState,
  deleteTodoInState,
  filterActivities,
  filterTodos,
  toggleTodoInState,
  updateTodoInState,
} from './workspaceLogic';

test('initial state starts completely empty with zero demo values', () => {
  const state = createEmptyWorkspaceState();
  assert.equal(state.teams.length, 0);
  assert.equal(state.projects.length, 0);
  assert.equal(state.tasks.length, 0);
  assert.equal(state.todos.length, 0);
  assert.equal(state.files.length, 0);
  assert.equal(state.expenses.length, 0);
  assert.equal(state.profile.displayName, '');
  assert.equal(state.activeTeamId, null);
});

test('manual team creation, member management, and deletion work cleanly', () => {
  let state = createEmptyWorkspaceState();
  state.profile.displayName = 'Riya Sharma';
  state.profile.email = 'riya@example.com';

  const created = createTeamInState(
    state,
    {
      name: 'Apex Studio',
      category: 'Product Team',
      description: 'Core engineering team',
      maxMembers: 12,
      privacy: 'Private',
      requireApproval: false,
      invitees: ['dev@apex.io'],
      inviteCode: '654321',
    },
    1000
  );

  state = created.state;
  assert.equal(state.teams.length, 1);
  assert.equal(state.activeTeamId, created.team.id);
  assert.equal(created.team.name, 'Apex Studio');
  assert.equal(created.team.inviteCode, '654321');
  assert.equal(created.team.members.length, 2);

  state = addMemberToTeam(
    state,
    created.team.id,
    { name: 'Samira Patel', email: 'samira@apex.io', role: 'Team Lead' },
    2000
  );
  assert.equal(state.teams[0].members.length, 3);
  assert.equal(state.teams[0].members[2].role, 'Team Lead');

  state = deleteTeamInState(state, created.team.id);
  assert.equal(state.teams.length, 0);
  assert.equal(state.activeTeamId, null);
});

test('to-do list supports pen write/edit, tick complete/uncomplete, and delete', () => {
  let state = createEmptyWorkspaceState();
  const added = addTodoInState(
    state,
    {
      title: 'Draft Q3 roadmap',
      notes: 'Include milestones',
      priority: 'High',
      dueDate: 'Dec 20',
    },
    3000
  );
  state = added.state;
  assert.equal(state.todos.length, 1);
  assert.equal(state.todos[0].completed, false);

  // Pen edit
  state = updateTodoInState(state, added.todo.id, {
    title: 'Finalize Q3 product roadmap',
    notes: 'Include milestones & owners',
  });
  assert.equal(state.todos[0].title, 'Finalize Q3 product roadmap');
  assert.equal(state.todos[0].notes, 'Include milestones & owners');

  // Tick complete
  state = toggleTodoInState(state, added.todo.id, 4000);
  assert.equal(state.todos[0].completed, true);
  assert.deepEqual(computeTodoStats(state.todos), {
    total: 1,
    completed: 1,
    remaining: 0,
    completionPct: 100,
  });

  // Tick uncomplete
  state = toggleTodoInState(state, added.todo.id, 5000);
  assert.equal(state.todos[0].completed, false);
  assert.equal(computeTodoStats(state.todos).remaining, 1);

  // Delete
  state = deleteTodoInState(state, added.todo.id);
  assert.equal(state.todos.length, 0);
});

test('to-do priority levels, priority cycling, and All/Active/Completed filter tabs work accurately', () => {
  let state = createEmptyWorkspaceState();
  const highTask = addTodoInState(state, { title: 'Fix billing outage', priority: 'High' }, 6000);
  state = highTask.state;
  const medTask = addTodoInState(state, { title: 'Prepare sprint notes', priority: 'Medium' }, 6001);
  state = medTask.state;
  const lowTask = addTodoInState(state, { title: 'Tidy shared folder', priority: 'Low' }, 6002);
  state = lowTask.state;

  // Complete the low-priority task
  state = toggleTodoInState(state, lowTask.todo.id, 6003);

  assert.equal(filterTodos(state.todos, { statusFilter: 'all' }).length, 3);
  assert.equal(filterTodos(state.todos, { statusFilter: 'active' }).length, 2);
  assert.equal(filterTodos(state.todos, { statusFilter: 'completed' }).length, 1);
  assert.equal(filterTodos(state.todos, { statusFilter: 'completed' })[0].title, 'Tidy shared folder');

  // Filter by priority combined with status
  assert.equal(filterTodos(state.todos, { statusFilter: 'active', priorityFilter: 'High' }).length, 1);
  assert.equal(filterTodos(state.todos, { statusFilter: 'completed', priorityFilter: 'High' }).length, 0);

  // Cycle priority High -> Medium -> Low -> High
  assert.equal(cyclePriority('High'), 'Medium');
  assert.equal(cyclePriority('Medium'), 'Low');
  assert.equal(cyclePriority('Low'), 'High');

  // Update task priority directly
  state = updateTodoInState(state, medTask.todo.id, { priority: cyclePriority('Medium') });
  assert.equal(state.todos.find((t) => t.id === medTask.todo.id)?.priority, 'Low');
});

test('activity timeline tracks task completions, project creation, and member updates with filtering', () => {
  let state = createEmptyWorkspaceState();
  const teamRes = createTeamInState(
    state,
    {
      name: 'Orbit Works',
      category: 'Product Team',
      description: 'Release squad',
      maxMembers: 10,
      privacy: 'Private',
      requireApproval: false,
      invitees: [],
    },
    7000
  );
  state = teamRes.state;
  state = addMemberToTeam(
    state,
    teamRes.team.id,
    { name: 'Devon Brooks', role: 'Team Lead' },
    7001
  );

  // Add project activity
  state = {
    ...state,
    activities: appendActivity(
      state.activities,
      {
        icon: 'folder_open',
        iconTone: 'primary',
        category: 'projects',
        teamId: teamRes.team.id,
        teamName: teamRes.team.name,
        actor: 'You',
        action: 'created project',
        target: 'Q4 Launch',
        detail: 'Lead: Devon Brooks',
      },
      'act-7002',
      7002
    ),
  };

  // Add and complete a to-do task
  const todoRes = addTodoInState(
    state,
    { title: 'Ship release notes', priority: 'High', teamId: teamRes.team.id },
    7003
  );
  state = toggleTodoInState(todoRes.state, todoRes.todo.id, 7004);

  const summary = computeActivitySummary(state.activities);
  assert.equal(summary.total, 5);
  assert.equal(summary.tasks, 2);
  assert.equal(summary.projects, 1);
  assert.equal(summary.members, 2);
  assert.equal(summary.completions, 1);

  assert.equal(filterActivities(state.activities, { category: 'projects' }).length, 1);
  assert.equal(filterActivities(state.activities, { category: 'tasks' }).length, 2);
  assert.equal(filterActivities(state.activities, { category: 'members' }).length, 2);
  assert.equal(
    filterActivities(state.activities, { searchQuery: 'Q4 Launch' })[0].target,
    'Q4 Launch'
  );
});
