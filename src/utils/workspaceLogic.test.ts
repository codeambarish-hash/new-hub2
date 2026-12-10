import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addMemberToTeam,
  addTodoInState,
  computeTodoStats,
  createEmptyWorkspaceState,
  createTeamInState,
  deleteTeamInState,
  deleteTodoInState,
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
