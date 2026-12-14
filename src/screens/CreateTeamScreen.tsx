import React, { useRef, useState } from 'react';
import { DashboardMenuButton } from '../components/DashboardMenuButton';
import { QrCodeCanvas } from '../components/QrCodeCanvas';
import { Icon, SafeImage } from '../components/SafeMedia';
import { useWorkspace, type CreateTeamV2Result } from '../context/WorkspaceContext';

const STEPS = [
  { num: 1, label: 'Team & Leader' },
  { num: 2, label: 'Security & Rules' },
  { num: 3, label: 'Initial Members' },
  { num: 4, label: 'Review & Launch' },
  { num: 5, label: 'Team Vault Ready' },
];

export const CreateTeamScreen: React.FC = () => {
  const { navigate, profile, theme, toggleTheme, createTeam } = useWorkspace();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [step, setStep] = useState(1);
  const [name, setName] = useState('');
  const [category, setCategory] = useState('Product Team');
  const [description, setDescription] = useState('');
  const [logoUrl, setLogoUrl] = useState('');
  const [leaderName, setLeaderName] = useState(profile.displayName || '');
  const [leaderEmail, setLeaderEmail] = useState(profile.email || '');
  const [maxMembers, setMaxMembers] = useState(15);
  const [privacy, setPrivacy] = useState<'Private' | 'Public'>('Private');
  const [requireApproval, setRequireApproval] = useState(true);
  const [vaultPassphrase, setVaultPassphrase] = useState('');
  const [inviteInput, setInviteInput] = useState('');
  const [invitees, setInvitees] = useState<string[]>([]);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [createdResult, setCreatedResult] = useState<CreateTeamV2Result | null>(null);
  const [copiedField, setCopiedField] = useState<'code' | 'link' | 'cred' | null>(null);

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 400_000) {
      setErrorMsg('Please choose a logo image under 400 KB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setLogoUrl(reader.result);
        setErrorMsg(null);
      }
    };
    reader.readAsDataURL(file);
  };

  const addInvitee = () => {
    const clean = inviteInput.trim();
    if (!clean) return;
    if (!invitees.includes(clean)) {
      setInvitees((prev) => [...prev, clean]);
    }
    setInviteInput('');
  };

  const copyText = (value: string, field: 'code' | 'link' | 'cred') => {
    navigator.clipboard?.writeText(value).catch(() => {});
    setCopiedField(field);
    setTimeout(() => setCopiedField(null), 1800);
  };

  const handleNext = async () => {
    if (step === 1) {
      if (!name.trim()) {
        setErrorMsg('Please enter a team name to continue.');
        return;
      }
      if (!leaderName.trim()) {
        setErrorMsg('Please enter the Team Leader name.');
        return;
      }
    }
    if (step === 2 && vaultPassphrase.trim() && vaultPassphrase.trim().length < 6) {
      setErrorMsg('Vault encryption passphrase must be at least 6 characters (or leave blank).');
      return;
    }
    setErrorMsg(null);

    if (step === 4) {
      setIsSubmitting(true);
      try {
        const result = await createTeam({
          name: name.trim(),
          category,
          description: description.trim(),
          logoUrl,
          leaderName: leaderName.trim(),
          leaderEmail: leaderEmail.trim(),
          maxMembers,
          privacy,
          requireApproval,
          invitees,
          vaultPassphrase: vaultPassphrase.trim() || undefined,
        });
        setCreatedResult(result);
        setStep(5);
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Unable to create team in shared storage.');
      } finally {
        setIsSubmitting(false);
      }
      return;
    }
    if (step < 5) setStep((s) => s + 1);
  };

  return (
    <div className="min-h-screen flex flex-col">
      {/* Top Onboarding Header */}
      <header className="w-full border-b border-slate-200/80 bg-white/75 backdrop-blur-xl sticky top-0 z-20">
        <div className="max-w-5xl mx-auto px-gutter-lg py-gutter-md flex items-center justify-between gap-gutter-md">
          <button
            type="button"
            onClick={() => navigate('welcome')}
            className="inline-flex items-center gap-gutter-xs text-on-surface-variant hover:text-on-surface font-label text-label-md transition-colors whitespace-nowrap shrink-0"
          >
            <Icon name="arrow_back" className="text-title-md" />
            <span>Back to Welcome</span>
          </button>

          <div className="flex items-center gap-gutter-sm shrink-0">
            <div className="w-8 h-8 rounded-md bg-primary text-on-primary flex items-center justify-center shadow-sm">
              <Icon name="hub" className="text-title-md" />
            </div>
            <span className="font-headline text-title-md text-on-surface">TEAM HUB</span>
          </div>

          <div className="flex items-center gap-gutter-sm shrink-0">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              className="w-9 h-9 rounded-md bg-white/85 border border-slate-200 flex items-center justify-center text-on-surface-variant hover:text-primary"
            >
              <Icon name={theme === 'dark' ? 'light_mode' : 'dark_mode'} className="text-title-md" />
            </button>
            <button
              type="button"
              onClick={() => navigate('join-team')}
              className="text-primary hover:text-primary/80 font-label text-label-md whitespace-nowrap shrink-0"
            >
              Join a Team instead
            </button>
            <DashboardMenuButton />
          </div>
        </div>
      </header>

      {/* Wizard Container */}
      <main className="flex-1 max-w-4xl w-full mx-auto px-gutter-lg py-section flex flex-col gap-gutter-xl">
        <div className="flex flex-col gap-gutter-xs">
          <h1 className="font-headline text-headline-lg text-on-surface">Create a Shared Team Vault</h1>
          <p className="text-body-md text-on-surface-variant">
            Provision a shared team workspace stored on the server so teammates on any device can join with your 6-digit code.
          </p>
        </div>

        {/* 5-Step Progress Indicator */}
        <nav aria-label="Team creation steps" className="glass-panel rounded-xl p-gutter-md">
          <ol className="grid grid-cols-2 sm:grid-cols-5 gap-gutter-sm">
            {STEPS.map((s) => {
              const active = s.num === step;
              const completed = s.num < step;
              return (
                <li key={s.num}>
                  <button
                    type="button"
                    disabled={step === 5 || s.num > step}
                    onClick={() => s.num < step && step < 5 && setStep(s.num)}
                    className={`w-full flex items-center gap-gutter-sm p-gutter-sm rounded-md border transition-colors ${
                      active
                        ? 'bg-primary-container border-primary/30 text-primary'
                        : completed
                          ? 'bg-white border-slate-200 text-on-surface hover:border-primary/40'
                          : 'bg-slate-50/70 border-slate-200/70 text-on-surface-variant'
                    }`}
                  >
                    <span
                      className={`w-6 h-6 rounded-full font-label text-label-sm flex items-center justify-center shrink-0 tabular-nums ${
                        active
                          ? 'bg-primary text-on-primary'
                          : completed
                            ? 'bg-success text-on-success'
                            : 'bg-slate-200 text-slate-600'
                      }`}
                    >
                      {completed ? '✓' : s.num}
                    </span>
                    <span className="font-label text-label-sm whitespace-nowrap truncate">{s.label}</span>
                  </button>
                </li>
              );
            })}
          </ol>
        </nav>

        {/* Wizard Card */}
        <section className="glass-panel rounded-xl p-gutter-xl flex flex-col gap-gutter-lg">
          {errorMsg && (
            <div role="alert" className="rounded-md bg-danger/10 border border-danger/30 px-gutter-md py-gutter-sm text-body-sm text-danger">
              {errorMsg}
            </div>
          )}

          {step === 1 && (
            <div className="flex flex-col gap-gutter-lg">
              <div className="flex flex-wrap items-center gap-gutter-md">
                <div className="w-16 h-16 rounded-lg overflow-hidden border border-slate-200 bg-white shrink-0">
                  <SafeImage
                    src={logoUrl}
                    alt={name || 'Team logo'}
                    fallbackText={name || 'TM'}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="flex flex-col gap-gutter-xs">
                  <h2 className="font-title text-title-lg text-on-surface">Team &amp; Leader Information</h2>
                  <div className="flex items-center gap-gutter-sm">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      onChange={handleLogoUpload}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="px-gutter-md py-gutter-xs rounded-md bg-white border border-outline text-on-surface font-label text-label-md hover:border-primary/50 transition-colors"
                    >
                      Upload team logo (optional)
                    </button>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-lg">
                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-md text-on-surface">Team name *</span>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => {
                      setName(e.target.value);
                      if (errorMsg) setErrorMsg(null);
                    }}
                    placeholder="e.g. INVICTUS"
                    required
                    className="w-full rounded-md bg-white border border-outline px-gutter-md py-gutter-sm text-body-md text-on-surface focus:border-primary focus:ring-2 focus:ring-primary/15 focus:outline-none"
                  />
                </label>

                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-md text-on-surface">Team category</span>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full rounded-md bg-white border border-outline px-gutter-md py-gutter-sm text-body-md text-on-surface focus:border-primary focus:ring-2 focus:ring-primary/15 focus:outline-none"
                  >
                    <option>Product Team</option>
                    <option>Engineering Team</option>
                    <option>Design Studio</option>
                    <option>Student / Project Group</option>
                    <option>Operations</option>
                  </select>
                </label>

                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-md text-on-surface">Team leader name *</span>
                  <input
                    type="text"
                    value={leaderName}
                    onChange={(e) => {
                      setLeaderName(e.target.value);
                      if (errorMsg) setErrorMsg(null);
                    }}
                    placeholder="e.g. Ambarish"
                    required
                    className="w-full rounded-md bg-white border border-outline px-gutter-md py-gutter-sm text-body-md text-on-surface focus:border-primary focus:ring-2 focus:ring-primary/15 focus:outline-none"
                  />
                </label>

                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-md text-on-surface">Team leader email</span>
                  <input
                    type="email"
                    value={leaderEmail}
                    onChange={(e) => setLeaderEmail(e.target.value)}
                    placeholder="leader@team.org"
                    className="w-full rounded-md bg-white border border-outline px-gutter-md py-gutter-sm text-body-md text-on-surface focus:border-primary focus:ring-2 focus:ring-primary/15 focus:outline-none"
                  />
                </label>
              </div>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-on-surface">Team description</span>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Describe your team's mission or project scope (shown safely when teammates look up your code)..."
                  className="w-full rounded-md bg-white border border-outline px-gutter-md py-gutter-sm text-body-md text-on-surface focus:border-primary focus:ring-2 focus:ring-primary/15 focus:outline-none"
                />
              </label>
            </div>
          )}

          {step === 2 && (
            <div className="flex flex-col gap-gutter-lg">
              <h2 className="font-title text-title-lg text-on-surface">Access Control &amp; Vault Security</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-lg">
                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-md text-on-surface">Maximum member capacity</span>
                  <input
                    type="number"
                    value={maxMembers}
                    min={2}
                    max={200}
                    onChange={(e) => setMaxMembers(Math.max(2, Math.min(200, Number(e.target.value) || 2)))}
                    className="w-full rounded-md bg-white border border-outline px-gutter-md py-gutter-sm text-body-md text-on-surface tabular-nums focus:border-primary focus:outline-none"
                  />
                </label>

                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-md text-on-surface">Team privacy</span>
                  <select
                    value={privacy}
                    onChange={(e) => setPrivacy(e.target.value as 'Private' | 'Public')}
                    className="w-full rounded-md bg-white border border-outline px-gutter-md py-gutter-sm text-body-md text-on-surface focus:border-primary focus:outline-none"
                  >
                    <option value="Private">Private — 6-digit invite code required</option>
                    <option value="Public">Public — Open code joining</option>
                  </select>
                </label>
              </div>

              <label className="glass-subtle rounded-lg p-gutter-md flex items-center justify-between gap-gutter-md cursor-pointer">
                <div>
                  <p className="font-title text-title-md text-on-surface">Require leader approval to join</p>
                  <p className="text-body-sm text-on-surface-variant">
                    Recommended: Teammates who enter the 6-digit code submit a joining request that you approve or reject in Member Management.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={requireApproval}
                  onChange={(e) => setRequireApproval(e.target.checked)}
                  className="w-5 h-5 rounded border-outline text-primary focus:ring-primary shrink-0"
                />
              </label>

              <div className="glass-subtle rounded-lg p-gutter-md flex flex-col gap-gutter-sm">
                <div className="flex items-center gap-gutter-xs">
                  <Icon name="enhanced_encryption" className="text-primary text-title-md" />
                  <p className="font-title text-title-md text-on-surface">
                    Client-Side Vault Encryption Passphrase (Optional)
                  </p>
                </div>
                <p className="text-body-sm text-on-surface-variant">
                  Generates a 256-bit AES-GCM Team Vault key in your browser wrapped via PBKDF2-SHA256. Share the passphrase securely with teammates to encrypt chat messages and sensitive announcements.
                </p>
                <input
                  type="password"
                  value={vaultPassphrase}
                  onChange={(e) => setVaultPassphrase(e.target.value)}
                  placeholder="Optional passphrase (min 6 characters)"
                  className="w-full rounded-md bg-white border border-outline px-gutter-md py-gutter-sm text-body-md text-on-surface focus:border-primary focus:outline-none"
                />
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="flex flex-col gap-gutter-lg">
              <h2 className="font-title text-title-lg text-on-surface">Pre-Add Team Members (Optional)</h2>
              <p className="text-body-sm text-on-surface-variant">
                Teammates can also join anytime from any device using the 6-digit code generated in the final step.
              </p>
              <div className="flex flex-col sm:flex-row gap-gutter-sm">
                <input
                  type="text"
                  value={inviteInput}
                  onChange={(e) => setInviteInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addInvitee();
                    }
                  }}
                  placeholder="Enter teammate name or email"
                  aria-label="Teammate name or email"
                  className="flex-1 rounded-md bg-white border border-outline px-gutter-md py-gutter-sm text-body-md text-on-surface focus:border-primary focus:outline-none"
                />
                <button
                  type="button"
                  onClick={addInvitee}
                  className="px-gutter-lg py-gutter-sm rounded-md bg-secondary text-on-secondary font-label text-label-lg shrink-0 hover:bg-secondary/90"
                >
                  Add Member
                </button>
              </div>

              <div className="flex flex-col gap-gutter-sm">
                {invitees.length === 0 ? (
                  <p className="text-body-sm text-on-surface-variant">
                    No pre-added members. Share your 6-digit joining code after launch so teammates can request access from their own devices.
                  </p>
                ) : (
                  invitees.map((inv) => (
                    <div
                      key={inv}
                      className="flex items-center justify-between bg-white border border-slate-200 rounded-md px-gutter-md py-gutter-sm"
                    >
                      <span className="text-body-md text-on-surface">{inv}</span>
                      <button
                        type="button"
                        onClick={() => setInvitees((prev) => prev.filter((item) => item !== inv))}
                        className="text-on-surface-variant hover:text-danger text-label-md font-label"
                      >
                        Remove
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="flex flex-col gap-gutter-lg">
              <h2 className="font-title text-title-lg text-on-surface">Review &amp; Provision Shared Team</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
                <div className="glass-subtle rounded-lg p-gutter-md flex flex-col gap-2">
                  <p className="text-label-sm font-label text-on-surface-variant">Team Name</p>
                  <p className="font-title text-title-md text-on-surface">{name}</p>
                  <p className="text-body-sm text-on-surface-variant">
                    {category} · {privacy} · Max {maxMembers} members
                  </p>
                </div>
                <div className="glass-subtle rounded-lg p-gutter-md flex flex-col gap-2">
                  <p className="text-label-sm font-label text-on-surface-variant">Team Owner</p>
                  <p className="font-title text-title-md text-on-surface">{leaderName}</p>
                  <p className="text-body-sm text-on-surface-variant">
                    {leaderEmail || 'No email specified'}
                  </p>
                </div>
                <div className="glass-subtle rounded-lg p-gutter-md flex flex-col gap-1">
                  <p className="text-label-sm font-label text-on-surface-variant">Joining Policy</p>
                  <p className="font-title text-title-md text-on-surface">
                    {requireApproval ? 'Leader Approval Required' : 'Direct Code Join'}
                  </p>
                </div>
                <div className="glass-subtle rounded-lg p-gutter-md flex flex-col gap-1">
                  <p className="text-label-sm font-label text-on-surface-variant">Vault Encryption</p>
                  <p className="font-title text-title-md text-on-surface">
                    {vaultPassphrase.trim() ? 'AES-256-GCM Enabled' : 'Configure anytime in Settings'}
                  </p>
                </div>
              </div>
              <p className="text-body-sm text-on-surface-variant">
                Clicking <strong>Create Shared Team</strong> registers a cryptographically unique Team ID, a global 6-digit joining code, a scannable QR code, and a one-time management recovery credential in shared storage.
              </p>
            </div>
          )}

          {step === 5 && createdResult && (
            <div className="flex flex-col gap-gutter-lg py-gutter-sm">
              <div className="flex flex-col items-center text-center gap-gutter-sm">
                <div className="w-14 h-14 rounded-full bg-success/15 border border-success/40 text-success flex items-center justify-center">
                  <Icon name="verified_user" className="text-headline-md" />
                </div>
                <h2 className="font-headline text-headline-md text-on-surface">
                  {createdResult.team.name} is live in Shared Storage
                </h2>
                <p className="text-body-md text-on-surface-variant max-w-lg">
                  Share the 6-digit code or QR code with teammates on any device. Save your Management Recovery Credential securely—it is shown only once.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-gutter-lg items-center">
                <div className="md:col-span-7 flex flex-col gap-gutter-md">
                  <div className="glass-subtle rounded-xl p-gutter-md flex flex-col gap-gutter-sm">
                    <div>
                      <p className="font-label text-label-sm text-on-surface-variant">Unique Team ID</p>
                      <p className="font-mono text-mono-md text-primary mt-0.5 break-all" data-testid="created-team-id">
                        {createdResult.teamId}
                      </p>
                    </div>
                    <div className="pt-2 border-t border-slate-200/70">
                      <p className="font-label text-label-sm text-on-surface-variant">6-Digit Joining Code</p>
                      <div className="flex items-center justify-between gap-2 mt-1">
                        <span
                          data-testid="created-invite-code"
                          className="font-mono text-headline-lg text-on-surface tracking-widest tabular-nums"
                        >
                          {createdResult.inviteCode}
                        </span>
                        <button
                          type="button"
                          onClick={() => copyText(createdResult.inviteCode, 'code')}
                          className="px-3 py-1.5 rounded-md bg-white border border-outline text-on-surface font-label text-label-md hover:border-primary/50"
                        >
                          {copiedField === 'code' ? 'Copied' : 'Copy Code'}
                        </button>
                      </div>
                    </div>
                    <div className="pt-2 border-t border-slate-200/70">
                      <p className="font-label text-label-sm text-on-surface-variant">Shareable Invite Link</p>
                      <div className="flex items-center gap-2 mt-1">
                        <input
                          type="text"
                          readOnly
                          value={createdResult.inviteUrl}
                          aria-label="Shareable invite link"
                          className="flex-1 rounded-md bg-white border border-outline px-2.5 py-1.5 font-mono text-xs text-on-surface"
                        />
                        <button
                          type="button"
                          onClick={() => copyText(createdResult.inviteUrl, 'link')}
                          className="px-3 py-1.5 rounded-md bg-white border border-outline text-on-surface font-label text-label-sm hover:border-primary/50 shrink-0"
                        >
                          {copiedField === 'link' ? 'Copied' : 'Copy Link'}
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Management Recovery Credential */}
                  <div className="rounded-xl bg-warning/10 border border-warning/40 p-gutter-md flex flex-col gap-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-label text-label-md text-warning inline-flex items-center gap-1.5">
                        <Icon name="key" className="text-[16px]" />
                        <span>Management Recovery Credential (Save Once)</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => copyText(createdResult.managementCredential, 'cred')}
                        className="px-2.5 py-1 rounded bg-white border border-warning/40 text-on-surface font-label text-xs"
                      >
                        {copiedField === 'cred' ? 'Copied' : 'Copy'}
                      </button>
                    </div>
                    <p
                      data-testid="created-management-credential"
                      className="font-mono text-xs text-on-surface break-all select-all"
                    >
                      {createdResult.managementCredential}
                    </p>
                    <p className="text-xs text-on-surface-variant">
                      Use this credential + Team ID on the Join screen if you ever need to restore Team Owner access on a new browser.
                    </p>
                  </div>
                </div>

                <div className="md:col-span-5 glass-subtle rounded-xl p-gutter-lg flex flex-col items-center text-center gap-gutter-sm">
                  <QrCodeCanvas
                    value={createdResult.inviteUrl}
                    size={168}
                    label={`QR code to join ${createdResult.team.name}`}
                  />
                  <p className="font-title text-title-md text-on-surface">Scan to Join Team</p>
                  <p className="text-body-sm text-on-surface-variant">
                    Scanning opens the Join Team screen pre-filled with code{' '}
                    <span className="font-mono text-primary">{createdResult.inviteCode}</span>.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-gutter-md pt-gutter-sm">
                <button
                  type="button"
                  onClick={() => navigate('dashboard')}
                  className="inline-flex items-center gap-gutter-sm px-gutter-xl py-gutter-md rounded-md bg-primary text-on-primary font-label text-label-lg hover:bg-primary/90 transition-colors"
                >
                  <span>Enter Team Dashboard</span>
                  <Icon name="arrow_forward" className="text-title-md" />
                </button>
                <button
                  type="button"
                  onClick={() => navigate('settings')}
                  className="inline-flex items-center gap-gutter-xs px-gutter-lg py-gutter-md rounded-md bg-white border border-outline text-on-surface font-label text-label-md hover:border-primary/50"
                >
                  <Icon name="tune" className="text-title-md text-primary" />
                  <span>Team Management Settings</span>
                </button>
              </div>
            </div>
          )}

          {/* Wizard Footer Controls */}
          {step < 5 && (
            <footer className="flex items-center justify-between pt-gutter-md border-t border-slate-200/80">
              <button
                type="button"
                onClick={() => setStep((s) => Math.max(1, s - 1))}
                disabled={step === 1 || isSubmitting}
                className="px-gutter-lg py-gutter-sm rounded-md bg-white border border-outline text-on-surface-variant font-label text-label-lg disabled:opacity-40 disabled:cursor-not-allowed hover:text-on-surface"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => void handleNext()}
                className="px-gutter-xl py-gutter-sm rounded-md bg-primary text-on-primary font-label text-label-lg hover:bg-primary/90 disabled:opacity-60 transition-colors"
              >
                {isSubmitting ? 'Creating Team...' : step === 4 ? 'Create Shared Team' : 'Continue'}
              </button>
            </footer>
          )}
        </section>
      </main>
    </div>
  );
};
