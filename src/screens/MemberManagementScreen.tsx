import React, { useState } from 'react';
import { Icon, SafeImage } from '../components/SafeMedia';
import { WorkspaceShell } from '../components/WorkspaceShell';
import { useWorkspace } from '../context/WorkspaceContext';
import type { MemberRole } from '../types/teamhub';

export const MemberManagementScreen: React.FC = () => {
  const {
    activeTeam,
    addMember,
    updateMemberRole,
    removeMember,
    approveJoinRequest,
    declineJoinRequest,
    searchQuery,
    navigate,
  } = useWorkspace();

  const [addOpen, setAddOpen] = useState(false);
  const [memberName, setMemberName] = useState('');
  const [memberEmail, setMemberEmail] = useState('');
  const [memberRole, setMemberRole] = useState<MemberRole>('Member');

  if (!activeTeam) {
    return (
      <WorkspaceShell searchPlaceholder="Search members...">
        <main className="flex-1 p-gutter-lg max-w-4xl w-full mx-auto flex flex-col items-center justify-center py-section">
          <div className="glass-panel rounded-xl p-gutter-xl text-center flex flex-col items-center gap-gutter-md w-full">
            <div className="w-14 h-14 rounded-full bg-primary-container text-primary flex items-center justify-center">
              <Icon name="manage_accounts" className="text-headline-md" />
            </div>
            <h1 className="font-headline text-headline-md text-on-surface">Create a team to manage members</h1>
            <p className="text-body-md text-on-surface-variant max-w-md">
              Once you create a team, you can manually add members, assign Team Leads or Admins, and manage roles.
            </p>
            <button
              type="button"
              onClick={() => navigate('create-team')}
              className="px-gutter-lg py-gutter-sm rounded-md bg-primary text-on-primary font-label text-label-lg"
            >
              Create a Team
            </button>
          </div>
        </main>
      </WorkspaceShell>
    );
  }

  const q = searchQuery.trim().toLowerCase();
  const filteredMembers = q
    ? activeTeam.members.filter(
        (m) =>
          m.name.toLowerCase().includes(q) ||
          m.email.toLowerCase().includes(q) ||
          m.role.toLowerCase().includes(q)
      )
    : activeTeam.members;

  const handleAddMember = (e: React.FormEvent) => {
    e.preventDefault();
    if (!memberName.trim() && !memberEmail.trim()) return;
    addMember(activeTeam.id, {
      name: memberName,
      email: memberEmail,
      role: memberRole,
    });
    setMemberName('');
    setMemberEmail('');
    setMemberRole('Member');
    setAddOpen(false);
  };

  return (
    <WorkspaceShell searchPlaceholder="Search members by name or role...">
      <main className="flex-1 p-gutter-lg max-w-7xl w-full mx-auto flex flex-col gap-gutter-lg">
        {/* Page Header */}
        <section className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
          <div>
            <h1 className="font-headline text-headline-lg text-on-surface">Member Management</h1>
            <p className="text-body-md text-on-surface-variant">
              Add and manage {activeTeam.name} members, assign Team Leads, and configure roles.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setAddOpen(true)}
            className="inline-flex items-center gap-gutter-xs px-gutter-lg py-gutter-sm rounded-md bg-primary text-on-primary font-label text-label-lg hover:bg-primary/90 whitespace-nowrap self-start sm:self-auto shadow-sm"
          >
            <Icon name="person_add" className="text-title-md" />
            <span>Add Member</span>
          </button>
        </section>

        {/* Pending Requests Queue */}
        {activeTeam.pendingRequests.length > 0 && (
          <section className="glass-panel rounded-xl p-gutter-lg flex flex-col gap-gutter-md border-primary/30">
            <h2 className="font-title text-title-lg text-on-surface">
              Pending Join Requests ({activeTeam.pendingRequests.length})
            </h2>
            <div className="flex flex-col gap-gutter-sm">
              {activeTeam.pendingRequests.map((req) => (
                <div
                  key={req.id}
                  className="glass-subtle rounded-md p-gutter-md flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md"
                >
                  <div className="flex items-center gap-gutter-md">
                    <SafeImage
                      src={req.avatarUrl}
                      alt={req.name}
                      fallbackText={req.name}
                      className="w-10 h-10 rounded-full object-cover"
                    />
                    <div>
                      <p className="font-title text-title-md text-on-surface">{req.name}</p>
                      <p className="text-body-sm text-on-surface-variant">
                        {req.email || 'Local request'} · {req.requestedAt}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-gutter-sm">
                    <button
                      type="button"
                      onClick={() => declineJoinRequest(activeTeam.id, req.id)}
                      className="px-gutter-md py-gutter-xs rounded-md bg-white border border-outline text-on-surface-variant hover:text-danger font-label text-label-md"
                    >
                      Decline
                    </button>
                    <button
                      type="button"
                      onClick={() => approveJoinRequest(activeTeam.id, req.id)}
                      className="px-gutter-md py-gutter-xs rounded-md bg-success text-on-success font-label text-label-md"
                    >
                      Approve
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Member Cards Grid */}
        <section
          aria-label="Team members"
          className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-gutter-lg items-stretch"
        >
          {filteredMembers.map((member) => {
            const isOwner = member.role === 'Team Owner';
            const canManage =
              activeTeam.myRole === 'Team Owner' ||
              activeTeam.myRole === 'Team Leader' ||
              activeTeam.myRole === 'Team Admin';
            const roleTextColor =
              member.role === 'Team Owner'
                ? 'text-primary'
                : member.role === 'Team Leader' || member.role === 'Team Admin'
                  ? 'text-secondary'
                  : member.role === 'Team Lead'
                    ? 'text-tertiary'
                    : 'text-on-surface-variant';

            return (
              <article
                key={member.id}
                className="glass-panel rounded-xl p-gutter-lg flex flex-col justify-between gap-gutter-md h-full"
              >
                <div className="flex items-start justify-between gap-gutter-sm">
                  <div className="flex items-center gap-gutter-md min-w-0">
                    <SafeImage
                      src={member.avatarUrl}
                      alt={member.name}
                      fallbackText={member.name}
                      className="w-12 h-12 rounded-full object-cover border border-slate-200 shrink-0"
                    />
                    <div className="min-w-0">
                      <h2 className="font-title text-title-md text-on-surface truncate">{member.name}</h2>
                      <p className="text-body-sm text-on-surface-variant truncate">
                        {member.email || 'No email added'}
                      </p>
                    </div>
                  </div>
                  <span className={`font-label text-label-sm shrink-0 ${roleTextColor}`}>{member.role}</span>
                </div>

                {isOwner || !canManage ? (
                  <div className="flex items-center justify-between text-body-sm text-on-surface-variant pt-gutter-sm border-t border-slate-200/80">
                    <span>Joined {member.joinedAt}</span>
                    <span className="text-success font-label">{member.status}</span>
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-gutter-sm pt-gutter-sm border-t border-slate-200/80">
                    <select
                      aria-label={`Change role for ${member.name}`}
                      value={member.role}
                      onChange={(e) =>
                        void updateMemberRole(activeTeam.id, member.id, e.target.value as MemberRole)
                      }
                      className="rounded-md bg-white border border-outline px-gutter-sm py-gutter-xs text-label-md text-on-surface focus:border-primary focus:outline-none"
                    >
                      <option value="Team Leader">Team Leader</option>
                      <option value="Team Admin">Team Admin</option>
                      <option value="Team Lead">Team Lead</option>
                      <option value="Member">Member</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => void removeMember(activeTeam.id, member.id)}
                      aria-label={`Remove ${member.name}`}
                      className="text-danger hover:underline font-label text-label-md"
                    >
                      Remove
                    </button>
                  </div>
                )}
              </article>
            );
          })}
        </section>

        {/* Role Permissions Matrix */}
        <section className="glass-panel rounded-xl p-gutter-lg flex flex-col gap-gutter-md">
          <h2 className="font-title text-title-lg text-on-surface">Server-Enforced Role Permissions</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-label-md font-label text-on-surface-variant">
                  <th className="py-gutter-sm pr-gutter-md">Capability</th>
                  <th className="py-gutter-sm px-gutter-md">Team Owner</th>
                  <th className="py-gutter-sm px-gutter-md">Team Leader</th>
                  <th className="py-gutter-sm pl-gutter-md">Member</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70 text-body-md text-on-surface">
                <tr>
                  <td className="py-gutter-sm pr-gutter-md">Delete team &amp; rotate vault key</td>
                  <td className="py-gutter-sm px-gutter-md text-success font-medium">Allowed</td>
                  <td className="py-gutter-sm px-gutter-md text-on-surface-variant">Key rotation only</td>
                  <td className="py-gutter-sm pl-gutter-md text-on-surface-variant">—</td>
                </tr>
                <tr>
                  <td className="py-gutter-sm pr-gutter-md">Approve requests, manage members &amp; invites</td>
                  <td className="py-gutter-sm px-gutter-md text-success font-medium">Allowed</td>
                  <td className="py-gutter-sm px-gutter-md text-success font-medium">Allowed</td>
                  <td className="py-gutter-sm pl-gutter-md text-on-surface-variant">—</td>
                </tr>
                <tr>
                  <td className="py-gutter-sm pr-gutter-md">Collaborate on tasks, to-dos, chat &amp; files</td>
                  <td className="py-gutter-sm px-gutter-md text-success font-medium">Allowed</td>
                  <td className="py-gutter-sm px-gutter-md text-success font-medium">Allowed</td>
                  <td className="py-gutter-sm pl-gutter-md text-success font-medium">Allowed</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      </main>

      {/* Add Member Modal */}
      {addOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-gutter-md bg-slate-900/30 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setAddOpen(false);
          }}
        >
          <div className="glass-modal rounded-xl p-gutter-lg text-on-surface max-w-md w-full">
            <header className="flex items-start justify-between gap-gutter-md mb-gutter-md">
              <div>
                <h2 className="font-title text-title-lg text-on-surface">Add Member to {activeTeam.name}</h2>
                <p className="text-body-sm text-on-surface-variant">
                  Invite code: <span className="font-mono text-primary">{activeTeam.inviteCode}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAddOpen(false)}
                aria-label="Close dialog"
                className="p-gutter-xs rounded text-on-surface-variant hover:text-on-surface"
              >
                <Icon name="close" className="text-title-lg" />
              </button>
            </header>

            <form onSubmit={handleAddMember} className="flex flex-col gap-gutter-md">
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-on-surface">Full name</span>
                <input
                  type="text"
                  required
                  value={memberName}
                  onChange={(e) => setMemberName(e.target.value)}
                  placeholder="Enter teammate name"
                  className="w-full rounded-md bg-white border border-outline px-gutter-md py-gutter-sm text-body-md text-on-surface"
                />
              </label>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-on-surface">Email (optional)</span>
                <input
                  type="email"
                  value={memberEmail}
                  onChange={(e) => setMemberEmail(e.target.value)}
                  placeholder="teammate@example.com"
                  className="w-full rounded-md bg-white border border-outline px-gutter-md py-gutter-sm text-body-md text-on-surface"
                />
              </label>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-on-surface">Assign role</span>
                <select
                  value={memberRole}
                  onChange={(e) => setMemberRole(e.target.value as MemberRole)}
                  className="w-full rounded-md bg-white border border-outline px-gutter-md py-gutter-sm text-body-md text-on-surface"
                >
                  <option value="Member">Member</option>
                  <option value="Team Lead">Team Lead</option>
                  <option value="Team Admin">Team Admin</option>
                </select>
              </label>

              <footer className="flex items-center justify-end gap-gutter-sm pt-gutter-sm">
                <button
                  type="button"
                  onClick={() => setAddOpen(false)}
                  className="px-gutter-md py-gutter-sm rounded-md bg-white border border-outline text-on-surface font-label text-label-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-gutter-lg py-gutter-sm rounded-md bg-primary text-on-primary font-label text-label-lg"
                >
                  Add Member
                </button>
              </footer>
            </form>
          </div>
        </div>
      )}
    </WorkspaceShell>
  );
};
