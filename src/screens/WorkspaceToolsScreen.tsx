import React, { useEffect, useRef, useState } from 'react';
import { ExportBackupModal, triggerTextDownload } from '../components/ExportBackupModal';
import { Icon } from '../components/SafeMedia';
import { WorkspaceShell } from '../components/WorkspaceShell';
import { useWorkspace } from '../context/WorkspaceContext';
import type { SharedFileItem } from '../types/teamhub';
import {
  buildBackupData,
  buildBackupFilename,
  serializeBackupCsv,
  serializeBackupJson,
} from '../utils/exportBackup';

export const SharedFilesScreen: React.FC = () => {
  const { activeTeam, files, addSharedFile, deleteSharedFile, searchQuery } = useWorkspace();
  const [filterType, setFilterType] = useState<'All' | SharedFileItem['type']>('All');
  const [notice, setNotice] = useState<string | null>(null);
  const uploadRef = useRef<HTMLInputElement>(null);

  const scopedFiles = activeTeam
    ? files.filter((f) => f.teamId === activeTeam.id || f.teamId === 'personal')
    : files;

  const q = searchQuery.trim().toLowerCase();
  const visibleFiles = scopedFiles.filter((f) => {
    if (filterType !== 'All' && f.type !== filterType) return false;
    if (q && !f.name.toLowerCase().includes(q) && !f.uploadedBy.toLowerCase().includes(q)) {
      return false;
    }
    return true;
  });

  const handleUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const kb = Math.max(1, Math.round(file.size / 1024));
    const size = kb > 1024 ? `${(kb / 1024).toFixed(1)} MB` : `${kb} KB`;
    const lower = file.name.toLowerCase();
    const type: SharedFileItem['type'] = lower.endsWith('.pdf')
      ? 'PDF'
      : lower.match(/\.(png|jpg|jpeg|webp|svg)$/)
        ? 'Design'
        : lower.match(/\.(ts|tsx|js|json|py|md)$/)
          ? 'Code'
          : 'Deck';
    addSharedFile({ teamId: activeTeam?.id || 'personal', name: file.name, size, type });
    setNotice(`Added ${file.name} to Shared Files.`);
    e.target.value = '';
  };

  return (
    <WorkspaceShell searchPlaceholder="Search shared files...">
      <main className="flex-1 p-5 sm:p-8 max-w-7xl w-full mx-auto flex flex-col gap-6">
        <section className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="font-headline text-headline-lg text-on-surface">Shared Files</h1>
            <p className="text-body-md text-on-surface-variant mt-0.5">
              {activeTeam
                ? `Documents, design files, and assets for ${activeTeam.name}.`
                : 'Upload and organize your workspace documents locally.'}
            </p>
          </div>
          <div>
            <input ref={uploadRef} type="file" onChange={handleUpload} className="hidden" />
            <button
              type="button"
              onClick={() => uploadRef.current?.click()}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-primary text-on-primary font-label text-label-md hover:bg-primary/90 shadow-sm shadow-primary/20 whitespace-nowrap"
            >
              <Icon name="cloud_upload" className="text-[18px]" />
              <span>Upload File</span>
            </button>
          </div>
        </section>

        <div className="flex flex-wrap items-center gap-2">
          {(['All', 'PDF', 'Design', 'Deck', 'Code'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setFilterType(t)}
              className={`px-3.5 py-1.5 rounded-lg border font-label text-label-md transition-colors ${
                filterType === t
                  ? 'bg-primary/10 border-primary/40 text-primary'
                  : 'bg-white/70 border-outline text-on-surface-variant hover:text-on-surface hover:bg-white'
              }`}
            >
              {t}
            </button>
          ))}
        </div>

        {notice && (
          <div className="rounded-xl bg-success/10 border border-success/30 px-4 py-2.5 text-body-sm text-success font-medium">
            {notice}
          </div>
        )}

        {visibleFiles.length === 0 ? (
          <section className="glass-panel rounded-2xl p-10 text-center flex flex-col items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center">
              <Icon name="folder_open" className="text-[26px]" />
            </div>
            <h2 className="font-title text-title-lg text-on-surface">No files uploaded yet</h2>
            <p className="text-body-md text-on-surface-variant max-w-md">
              Upload documents, designs, or specs to keep your team resources organized in one place.
            </p>
            <button
              type="button"
              onClick={() => uploadRef.current?.click()}
              className="mt-1 inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-primary text-on-primary font-label text-label-lg hover:bg-primary/90 transition-colors"
            >
              <Icon name="cloud_upload" className="text-[18px]" />
              <span>Upload First File</span>
            </button>
          </section>
        ) : (
          <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {visibleFiles.map((file) => (
              <article
                key={file.id}
                className="glass-panel rounded-2xl p-5 flex flex-col justify-between gap-4"
              >
                <div className="flex items-start gap-3.5">
                  <div className="w-11 h-11 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary shrink-0">
                    <Icon
                      name={
                        file.type === 'PDF'
                          ? 'picture_as_pdf'
                          : file.type === 'Design'
                            ? 'image'
                            : 'description'
                      }
                      className="text-[22px]"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h2 className="font-title text-title-md text-on-surface truncate">
                      {file.name}
                    </h2>
                    <p className="text-body-sm text-on-surface-variant">
                      {file.type} · {file.size}
                    </p>
                    <p className="text-label-sm text-on-surface-variant mt-1">
                      Added by {file.uploadedBy} · {file.uploadedAt}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setNotice(`Selected ${file.name} (${file.size})`)}
                    className="flex-1 py-2 rounded-xl bg-white/80 border border-outline hover:border-primary/40 text-on-surface font-label text-label-md transition-colors"
                  >
                    Inspect
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteSharedFile(file.id)}
                    aria-label={`Remove ${file.name}`}
                    className="p-2 rounded-xl bg-white/80 border border-outline text-on-surface-variant hover:text-danger hover:border-danger/40 transition-colors"
                  >
                    <Icon name="delete_outline" className="text-[18px]" />
                  </button>
                </div>
              </article>
            ))}
          </section>
        )}
      </main>
    </WorkspaceShell>
  );
};

export const ExpensesScreen: React.FC = () => {
  const {
    profile,
    activeTeam,
    expenses,
    addExpense,
    toggleExpenseStatus,
    deleteExpense,
  } = useWorkspace();
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Operations');
  const [amount, setAmount] = useState('');
  const [paidBy, setPaidBy] = useState(
    activeTeam?.members[0]?.name || profile.displayName || ''
  );

  useEffect(() => {
    setPaidBy(activeTeam?.members[0]?.name || profile.displayName || '');
  }, [activeTeam?.id, activeTeam?.members, profile.displayName]);

  const scopedExpenses = activeTeam
    ? expenses.filter((e) => e.teamId === activeTeam.id || e.teamId === 'personal')
    : expenses;

  const totalSpend = scopedExpenses.reduce((sum, e) => sum + e.amount, 0);
  const memberCount = Math.max(activeTeam?.members.length || 1, 1);
  const perMember = totalSpend / memberCount;

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const numeric = parseFloat(amount);
    if (!title.trim() || isNaN(numeric) || numeric <= 0) return;
    addExpense({
      teamId: activeTeam?.id || 'personal',
      title,
      category,
      amount: numeric,
      paidBy: paidBy.trim() || profile.displayName.trim() || 'You',
    });
    setTitle('');
    setAmount('');
  };

  return (
    <WorkspaceShell searchPlaceholder="Search expenses...">
      <main className="flex-1 p-5 sm:p-8 max-w-7xl w-full mx-auto flex flex-col gap-6">
        <div>
          <h1 className="font-headline text-headline-lg text-on-surface">Shared Expenses</h1>
          <p className="text-body-md text-on-surface-variant mt-0.5">
            {activeTeam
              ? `Log and split costs for ${activeTeam.name}.`
              : 'Track workspace expenses manually.'}
          </p>
        </div>

        <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <article className="glass-panel rounded-2xl p-5">
            <p className="font-label text-label-md text-on-surface-variant">Total Spend</p>
            <p className="font-headline text-headline-lg text-on-surface tabular-nums mt-1">
              ${totalSpend.toFixed(2)}
            </p>
          </article>
          <article className="glass-panel rounded-2xl p-5">
            <p className="font-label text-label-md text-on-surface-variant">Split Per Member</p>
            <p className="font-headline text-headline-lg text-primary tabular-nums mt-1">
              ${perMember.toFixed(2)}
            </p>
          </article>
          <article className="glass-panel rounded-2xl p-5">
            <p className="font-label text-label-md text-on-surface-variant">Pending Settlements</p>
            <p className="font-headline text-headline-lg text-warning tabular-nums mt-1">
              {scopedExpenses.filter((e) => e.status === 'Pending Split').length}
            </p>
          </article>
        </section>

        <form
          onSubmit={handleAdd}
          className="glass-panel rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-5 gap-3"
        >
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Expense description..."
            className="sm:col-span-2 rounded-xl bg-white border border-outline px-3.5 py-2.5 text-body-md text-on-surface focus:outline-none focus:border-primary"
          />
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="rounded-xl bg-white border border-outline px-3 py-2.5 text-body-md text-on-surface focus:outline-none focus:border-primary"
          >
            <option>Operations</option>
            <option>Software</option>
            <option>Hosting</option>
            <option>Supplies</option>
          </select>
          <input
            type="number"
            step="0.01"
            min="0.01"
            required
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="Amount ($)"
            className="rounded-xl bg-white border border-outline px-3.5 py-2.5 text-body-md text-on-surface tabular-nums focus:outline-none focus:border-primary"
          />
          <button
            type="submit"
            className="rounded-xl bg-primary text-on-primary font-label text-label-md py-2.5 px-4 hover:bg-primary/90 shadow-sm shadow-primary/20"
          >
            Add Expense
          </button>
        </form>

        <section className="glass-panel rounded-2xl p-6 overflow-x-auto">
          {scopedExpenses.length === 0 ? (
            <p className="text-body-md text-on-surface-variant text-center py-6">
              No expenses recorded yet. Use the form above to add one manually.
            </p>
          ) : (
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-outline text-label-md font-label text-on-surface-variant">
                  <th className="py-3 pr-4">Item</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4">Paid By</th>
                  <th className="py-3 px-4">Amount</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 pl-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant text-body-md text-on-surface">
                {scopedExpenses.map((exp) => (
                  <tr key={exp.id} className="hover:bg-white/60 transition-colors">
                    <td className="py-3 pr-4 font-medium">{exp.title}</td>
                    <td className="py-3 px-4 text-on-surface-variant">{exp.category}</td>
                    <td className="py-3 px-4 text-on-surface-variant">{exp.paidBy}</td>
                    <td className="py-3 px-4 font-mono tabular-nums">${exp.amount.toFixed(2)}</td>
                    <td className="py-3 px-4">
                      <button
                        type="button"
                        onClick={() => toggleExpenseStatus(exp.id)}
                        className={`font-label text-label-sm ${
                          exp.status === 'Settled' ? 'text-success' : 'text-warning'
                        }`}
                      >
                        {exp.status}
                      </button>
                    </td>
                    <td className="py-3 pl-4 text-right">
                      <button
                        type="button"
                        onClick={() => deleteExpense(exp.id)}
                        aria-label={`Delete ${exp.title}`}
                        className="text-on-surface-variant hover:text-danger p-1 rounded-lg"
                      >
                        <Icon name="delete_outline" className="text-[18px]" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      </main>
    </WorkspaceShell>
  );
};

export const NotificationsScreen: React.FC = () => {
  const { notifications, markNotificationRead, markAllNotificationsRead, navigate } =
    useWorkspace();
  return (
    <WorkspaceShell searchPlaceholder="Search notifications...">
      <main className="flex-1 p-5 sm:p-8 max-w-4xl w-full mx-auto flex flex-col gap-6">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h1 className="font-headline text-headline-lg text-on-surface">Notifications</h1>
            <p className="text-body-md text-on-surface-variant mt-0.5">
              Updates generated from your workspace activity.
            </p>
          </div>
          {notifications.length > 0 && (
            <button
              type="button"
              onClick={markAllNotificationsRead}
              className="px-4 py-2 rounded-xl bg-white/80 border border-outline text-on-surface font-label text-label-md hover:border-primary/40 transition-colors"
            >
              Mark all read
            </button>
          )}
        </div>

        {notifications.length === 0 ? (
          <section className="glass-panel rounded-2xl p-10 text-center flex flex-col items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-slate-100 text-on-surface-variant flex items-center justify-center">
              <Icon name="notifications_none" className="text-[26px]" />
            </div>
            <h2 className="font-title text-title-lg text-on-surface">No notifications yet</h2>
            <p className="text-body-md text-on-surface-variant">
              When you create teams, add members, or manage tasks, alerts will appear here.
            </p>
          </section>
        ) : (
          <div className="flex flex-col gap-3">
            {notifications.map((n) => (
              <button
                key={n.id}
                type="button"
                onClick={() => {
                  markNotificationRead(n.id);
                  navigate(n.route);
                }}
                className={`text-left rounded-2xl border p-4 flex items-center justify-between gap-4 transition-colors ${
                  n.unread
                    ? 'bg-primary/5 border-primary/30 backdrop-blur-md'
                    : 'glass-panel hover:bg-white/90'
                }`}
              >
                <div>
                  <p className="font-title text-title-md text-on-surface">{n.title}</p>
                  <p className="text-body-sm text-on-surface-variant">{n.description}</p>
                </div>
                <span className="text-label-sm font-label text-on-surface-variant shrink-0">
                  {n.timeAgo}
                </span>
              </button>
            ))}
          </div>
        )}
      </main>
    </WorkspaceShell>
  );
};

export const SettingsScreen: React.FC = () => {
  const {
    profile,
    updateProfile,
    teams,
    activeTeam,
    projects,
    tasks,
    todos,
    theme,
    setTheme,
    storageProvider,
    updateTeamSettings,
    rotateInviteCode,
    isVaultUnlocked,
    unlockTeamVault,
    lockTeamVault,
    rotateTeamVaultKey,
    createServerBackup,
    listServerBackups,
    revokeDeviceSession,
    clearAllData,
    navigate,
  } = useWorkspace();

  const [displayName, setDisplayName] = useState(profile.displayName);
  const [username, setUsername] = useState(profile.username);
  const [email, setEmail] = useState(profile.email);
  const [teamName, setTeamName] = useState(activeTeam?.name || '');
  const [teamDesc, setTeamDesc] = useState(activeTeam?.description || '');
  const [maxMembers, setMaxMembers] = useState(activeTeam?.maxMembers || 15);
  const [requireApproval, setRequireApproval] = useState(activeTeam?.requireApproval ?? true);
  const [savedBanner, setSavedBanner] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [exportModalOpen, setExportModalOpen] = useState(false);

  // Vault Encryption Controls
  const [unlockPassphrase, setUnlockPassphrase] = useState('');
  const [rotatePassphrase, setRotatePassphrase] = useState('');
  const [serverBackups, setServerBackups] = useState<string[]>([]);
  const [loadingBackup, setLoadingBackup] = useState(false);

  const totalMembersCount = teams.reduce((sum, t) => sum + t.members.length, 0);
  const totalTasksCount = tasks.length + todos.length;
  const vaultUnlocked = activeTeam ? isVaultUnlocked(activeTeam.id) : false;
  const canAdmin = Boolean(
    activeTeam &&
      (activeTeam.myRole === 'Team Owner' ||
        activeTeam.myRole === 'Team Leader' ||
        activeTeam.myRole === 'Team Admin')
  );

  const showNotice = (msg: string) => {
    setErrorBanner(null);
    setSavedBanner(msg);
    setTimeout(() => setSavedBanner(null), 3500);
  };

  const handleQuickExport = (format: 'json' | 'csv') => {
    const payload = buildBackupData(
      { teams, activeTeamId: activeTeam?.id ?? null, projects, tasks, todos },
      { scope: 'all', selection: { tasks: true, projects: true, members: true } }
    );
    const filename = buildBackupFilename(payload.scopeName, format);
    if (format === 'json') {
      triggerTextDownload(filename, serializeBackupJson(payload), 'application/json;charset=utf-8');
    } else {
      triggerTextDownload(filename, serializeBackupCsv(payload, 'all'), 'text/csv;charset=utf-8');
    }
    showNotice(`Downloaded ${filename} (${payload.counts.totalRecords} records).`);
  };

  useEffect(() => {
    setDisplayName(profile.displayName);
    setUsername(profile.username);
    setEmail(profile.email);
  }, [profile.displayName, profile.username, profile.email]);

  useEffect(() => {
    setTeamName(activeTeam?.name || '');
    setTeamDesc(activeTeam?.description || '');
    setMaxMembers(activeTeam?.maxMembers || 15);
    setRequireApproval(activeTeam?.requireApproval ?? true);
    if (activeTeam) {
      void listServerBackups(activeTeam.id)
        .then(setServerBackups)
        .catch(() => setServerBackups([]));
    } else {
      setServerBackups([]);
    }
  }, [
    activeTeam?.id,
    activeTeam?.name,
    activeTeam?.description,
    activeTeam?.maxMembers,
    activeTeam?.requireApproval,
    listServerBackups,
  ]);

  const handleSaveAll = async (e: React.FormEvent) => {
    e.preventDefault();
    updateProfile({ displayName, username, email });
    if (activeTeam && canAdmin && teamName.trim()) {
      await updateTeamSettings(activeTeam.id, {
        name: teamName.trim(),
        description: teamDesc.trim(),
        maxMembers,
        requireApproval,
      });
    }
    showNotice('Saved workspace and profile settings.');
  };

  const handleUnlockVault = async () => {
    if (!activeTeam || !unlockPassphrase.trim()) return;
    try {
      await unlockTeamVault(activeTeam.id, unlockPassphrase);
      setUnlockPassphrase('');
      showNotice('Team Vault unlocked in memory with Web Crypto AES-256-GCM.');
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Incorrect vault passphrase.');
    }
  };

  const handleRotateVaultKey = async () => {
    if (!activeTeam || rotatePassphrase.trim().length < 6) {
      setErrorBanner('Enter a new passphrase with at least 6 characters.');
      return;
    }
    try {
      const nextVersion = await rotateTeamVaultKey(activeTeam.id, rotatePassphrase);
      setRotatePassphrase('');
      showNotice(`Rotated AES-256-GCM Team Vault key to version v${nextVersion}.`);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Unable to rotate vault key.');
    }
  };

  const handleCreateServerBackup = async () => {
    if (!activeTeam) return;
    setLoadingBackup(true);
    try {
      const res = await createServerBackup(activeTeam.id);
      const list = await listServerBackups(activeTeam.id);
      setServerBackups(list);
      showNotice(`Created shared storage backup snapshot (${res.backupId}).`);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Failed to create server backup.');
    } finally {
      setLoadingBackup(false);
    }
  };

  return (
    <WorkspaceShell searchPlaceholder="Search settings...">
      <main className="flex-1 p-5 sm:p-8 max-w-4xl w-full mx-auto flex flex-col gap-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <h1 className="font-headline text-headline-lg text-on-surface">
              Workspace, Security &amp; Vault Settings
            </h1>
            <p className="text-body-md text-on-surface-variant mt-0.5">
              Shared storage backend:{' '}
              <strong className="text-on-surface">
                {storageProvider === 'vercel-blob' ? 'Vercel Blob (Connected)' : 'Shared Local Server Vault (Vercel Blob ready)'}
              </strong>
            </p>
          </div>

          <div className="inline-flex items-center gap-1 p-1 rounded-xl glass-subtle self-start">
            <button
              type="button"
              onClick={() => setTheme('light')}
              className={`px-3 py-1.5 rounded-lg font-label text-xs inline-flex items-center gap-1.5 ${
                theme === 'light' ? 'bg-primary text-on-primary' : 'text-on-surface-variant'
              }`}
            >
              <Icon name="light_mode" className="text-[15px]" />
              <span>Light</span>
            </button>
            <button
              type="button"
              onClick={() => setTheme('dark')}
              className={`px-3 py-1.5 rounded-lg font-label text-xs inline-flex items-center gap-1.5 ${
                theme === 'dark' ? 'bg-primary text-on-primary' : 'text-on-surface-variant'
              }`}
            >
              <Icon name="dark_mode" className="text-[15px]" />
              <span>Dark</span>
            </button>
          </div>
        </div>

        {savedBanner && (
          <div className="rounded-xl bg-success/10 border border-success/30 px-4 py-2.5 text-body-sm text-success font-medium">
            {savedBanner}
          </div>
        )}
        {errorBanner && (
          <div className="rounded-xl bg-danger/10 border border-danger/30 px-4 py-2.5 text-body-sm text-danger font-medium">
            {errorBanner}
          </div>
        )}

        <form onSubmit={(e) => void handleSaveAll(e)} className="flex flex-col gap-6">
          <section className="glass-panel rounded-2xl p-6 flex flex-col gap-4">
            <h2 className="font-title text-title-lg text-on-surface">Your Profile Preference</h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-on-surface">Display Name</span>
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Your full name"
                  className="rounded-xl bg-white border border-outline px-3.5 py-2.5 text-body-md text-on-surface focus:outline-none focus:border-primary"
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-on-surface">Handle</span>
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="@handle"
                  className="rounded-xl bg-white border border-outline px-3.5 py-2.5 text-body-md text-on-surface focus:outline-none focus:border-primary"
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-on-surface">Email</span>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@domain.com"
                  className="rounded-xl bg-white border border-outline px-3.5 py-2.5 text-body-md text-on-surface focus:outline-none focus:border-primary"
                />
              </label>
            </div>
          </section>

          {activeTeam ? (
            <>
              <section className="glass-panel rounded-2xl p-6 flex flex-col gap-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="font-title text-title-lg text-on-surface">
                      Active Team ({activeTeam.name})
                    </h2>
                    <p className="font-mono text-xs text-on-surface-variant mt-0.5">
                      Team ID: {activeTeam.id} · Your role: {activeTeam.myRole}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-mono text-mono-md text-primary tabular-nums">
                      Code: {activeTeam.inviteCode}
                    </span>
                    {canAdmin && (
                      <button
                        type="button"
                        onClick={() => void rotateInviteCode(activeTeam.id)}
                        className="text-label-sm font-label text-primary hover:underline"
                      >
                        Rotate Code
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <label className="flex flex-col gap-1.5">
                    <span className="font-label text-label-md text-on-surface">Team Name</span>
                    <input
                      type="text"
                      disabled={!canAdmin}
                      value={teamName}
                      onChange={(e) => setTeamName(e.target.value)}
                      className="rounded-xl bg-white border border-outline px-3.5 py-2.5 text-body-md text-on-surface disabled:opacity-60 focus:outline-none focus:border-primary"
                    />
                  </label>
                  <label className="flex flex-col gap-1.5">
                    <span className="font-label text-label-md text-on-surface">Max Capacity</span>
                    <input
                      type="number"
                      disabled={!canAdmin}
                      min={2}
                      max={200}
                      value={maxMembers}
                      onChange={(e) => setMaxMembers(Number(e.target.value) || 15)}
                      className="rounded-xl bg-white border border-outline px-3.5 py-2.5 text-body-md text-on-surface tabular-nums disabled:opacity-60 focus:outline-none focus:border-primary"
                    />
                  </label>
                </div>

                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-md text-on-surface">Description</span>
                  <textarea
                    rows={2}
                    disabled={!canAdmin}
                    value={teamDesc}
                    onChange={(e) => setTeamDesc(e.target.value)}
                    placeholder="Describe your team's focus..."
                    className="rounded-xl bg-white border border-outline px-3.5 py-2.5 text-body-md text-on-surface disabled:opacity-60 focus:outline-none focus:border-primary"
                  />
                </label>

                <label className="glass-subtle rounded-xl p-3.5 flex items-center justify-between gap-3 cursor-pointer">
                  <div>
                    <p className="font-label text-label-md text-on-surface">Require leader approval to join</p>
                    <p className="text-xs text-on-surface-variant">
                      When enabled, new joiners wait in the Member Management queue until approved.
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    disabled={!canAdmin}
                    checked={requireApproval}
                    onChange={(e) => setRequireApproval(e.target.checked)}
                    className="w-5 h-5 rounded border-outline text-primary"
                  />
                </label>
              </section>

              {/* Web Crypto Team Vault Encryption & Key Rotation */}
              <section className="glass-panel rounded-2xl p-6 flex flex-col gap-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Icon name="enhanced_encryption" className="text-primary text-title-lg" />
                    <div>
                      <h2 className="font-title text-title-lg text-on-surface">
                        Client-Side Team Vault (AES-256-GCM)
                      </h2>
                      <p className="text-xs text-on-surface-variant">
                        PBKDF2-SHA256 key wrapping · Key Version v{activeTeam.encryptionKeyVersion || 1} ·{' '}
                        {vaultUnlocked ? 'Unlocked in memory' : activeTeam.wrappedVaultKey ? 'Locked' : 'Not configured yet'}
                      </p>
                    </div>
                  </div>
                  {vaultUnlocked && (
                    <button
                      type="button"
                      onClick={() => {
                        lockTeamVault(activeTeam.id);
                        showNotice('Team Vault locked and cleared from memory.');
                      }}
                      className="px-3 py-1.5 rounded-lg bg-white border border-outline text-on-surface font-label text-xs"
                    >
                      Lock Vault
                    </button>
                  )}
                </div>

                {activeTeam.wrappedVaultKey && !vaultUnlocked && (
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="password"
                      value={unlockPassphrase}
                      onChange={(e) => setUnlockPassphrase(e.target.value)}
                      placeholder="Enter team vault passphrase to unlock..."
                      className="flex-1 rounded-xl bg-white border border-outline px-3.5 py-2 text-body-sm text-on-surface"
                    />
                    <button
                      type="button"
                      onClick={() => void handleUnlockVault()}
                      className="px-4 py-2 rounded-xl bg-primary text-on-primary font-label text-label-md whitespace-nowrap"
                    >
                      Unlock Vault
                    </button>
                  </div>
                )}

                {canAdmin && (
                  <div className="glass-subtle rounded-xl p-4 flex flex-col gap-2">
                    <p className="font-label text-label-md text-on-surface">
                      {activeTeam.wrappedVaultKey ? 'Rotate Vault Encryption Key' : 'Enable Team Vault Encryption'}
                    </p>
                    <p className="text-xs text-on-surface-variant">
                      Generates a fresh 256-bit AES-GCM key locally in your browser and stores only the PBKDF2-wrapped envelope in shared storage.
                    </p>
                    <div className="flex flex-col sm:flex-row gap-2 mt-1">
                      <input
                        type="password"
                        value={rotatePassphrase}
                        onChange={(e) => setRotatePassphrase(e.target.value)}
                        placeholder="New vault passphrase (min 6 chars)"
                        className="flex-1 rounded-xl bg-white border border-outline px-3.5 py-2 text-body-sm text-on-surface"
                      />
                      <button
                        type="button"
                        onClick={() => void handleRotateVaultKey()}
                        className="px-4 py-2 rounded-xl bg-secondary text-on-secondary font-label text-label-md whitespace-nowrap"
                      >
                        {activeTeam.wrappedVaultKey ? 'Rotate Key' : 'Enable Vault'}
                      </button>
                    </div>
                  </div>
                )}
              </section>
            </>
          ) : (
            <section className="glass-subtle rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="font-title text-title-md text-on-surface">No active team yet</h2>
                <p className="text-body-sm text-on-surface-variant">
                  Create a shared team vault or join one with a 6-digit code.
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigate('create-team')}
                className="px-4 py-2 rounded-xl bg-primary text-on-primary font-label text-label-md hover:bg-primary/90 whitespace-nowrap"
              >
                Create Team
              </button>
            </section>
          )}

          {/* Backups & Export */}
          <section className="glass-panel rounded-2xl p-6 flex flex-col gap-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="font-title text-title-lg text-on-surface">Backup &amp; Recovery</h2>
                <p className="text-body-sm text-on-surface-variant mt-0.5">
                  Download JSON/CSV backups locally or create a snapshot in shared server storage.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setExportModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-on-surface font-label text-xs hover:border-primary/40 transition-colors whitespace-nowrap self-start sm:self-auto"
              >
                <Icon name="tune" className="text-[16px] text-primary" />
                <span>Configure Export</span>
              </button>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="glass-subtle rounded-xl p-3">
                <p className="text-xs text-on-surface-variant">Tasks &amp; To-Dos</p>
                <p className="font-headline text-title-lg text-on-surface tabular-nums mt-0.5">
                  {totalTasksCount}
                </p>
              </div>
              <div className="glass-subtle rounded-xl p-3">
                <p className="text-xs text-on-surface-variant">Projects</p>
                <p className="font-headline text-title-lg text-on-surface tabular-nums mt-0.5">
                  {projects.length}
                </p>
              </div>
              <div className="glass-subtle rounded-xl p-3">
                <p className="text-xs text-on-surface-variant">Members</p>
                <p className="font-headline text-title-lg text-on-surface tabular-nums mt-0.5">
                  {totalMembersCount}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => handleQuickExport('json')}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-primary text-on-primary font-label text-label-md hover:bg-primary/90 shadow-sm shadow-primary/20 transition-colors whitespace-nowrap"
              >
                <Icon name="data_object" className="text-[18px]" />
                <span>Export JSON</span>
              </button>
              <button
                type="button"
                onClick={() => handleQuickExport('csv')}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-primary/40 text-primary font-label text-label-md hover:bg-primary/5 transition-colors whitespace-nowrap"
              >
                <Icon name="table_view" className="text-[18px]" />
                <span>Export CSV</span>
              </button>
              {activeTeam && canAdmin && (
                <button
                  type="button"
                  disabled={loadingBackup}
                  onClick={() => void handleCreateServerBackup()}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-secondary text-on-secondary font-label text-label-md hover:bg-secondary/90 disabled:opacity-60 whitespace-nowrap"
                >
                  <Icon name="cloud_done" className="text-[18px]" />
                  <span>{loadingBackup ? 'Saving Snapshot...' : 'Create Shared Storage Backup'}</span>
                </button>
              )}
            </div>

            {serverBackups.length > 0 && (
              <div className="glass-subtle rounded-xl p-3 flex flex-col gap-1">
                <p className="text-xs font-label text-on-surface-variant">
                  Shared Storage Snapshots ({serverBackups.length})
                </p>
                <ul className="text-xs font-mono text-on-surface space-y-0.5 max-h-24 overflow-y-auto">
                  {serverBackups.slice(0, 6).map((path) => (
                    <li key={path} className="truncate">{path}</li>
                  ))}
                </ul>
              </div>
            )}
          </section>

          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3">
              {activeTeam && (
                <button
                  type="button"
                  onClick={async () => {
                    await revokeDeviceSession(activeTeam.id);
                    navigate('welcome');
                  }}
                  className="px-4 py-2.5 rounded-xl bg-white border border-warning/50 text-warning font-label text-label-md hover:bg-warning/5 transition-colors"
                >
                  Sign Out of {activeTeam.name}
                </button>
              )}
              <button
                type="button"
                onClick={async () => {
                  await clearAllData();
                  navigate('welcome');
                }}
                className="px-4 py-2.5 rounded-xl bg-white border border-danger/40 text-danger font-label text-label-md hover:bg-danger/5 transition-colors"
              >
                Clear Local Cache &amp; Sessions
              </button>
            </div>

            <button
              type="submit"
              className="px-6 py-2.5 rounded-xl bg-primary text-on-primary font-label text-label-lg hover:bg-primary/90 shadow-sm shadow-primary/20 transition-colors"
            >
              Save Changes
            </button>
          </div>
        </form>
      </main>

      <ExportBackupModal
        open={exportModalOpen}
        onClose={() => setExportModalOpen(false)}
      />
    </WorkspaceShell>
  );
};
