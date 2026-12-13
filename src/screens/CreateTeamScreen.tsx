import React, { useMemo, useRef, useState } from 'react';
import { DashboardMenuButton } from '../components/DashboardMenuButton';
import { Icon, SafeImage } from '../components/SafeMedia';
import { useWorkspace } from '../context/WorkspaceContext';
import { generateInviteCode, generateTeamCode } from '../utils/workspaceLogic';

const STEPS = [
  { num: 1, label: 'Basic Info' },
  { num: 2, label: 'Configure' },
  { num: 3, label: 'Add Members' },
  { num: 4, label: 'Access Code' },
  { num: 5, label: 'Complete' },
];

export const CreateTeamScreen: React.FC = () => {
  const { navigate, createTeam } = useWorkspace();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [step, setStep] = useState(1);
  const [name, setName] = useState('');
  const [category, setCategory] = useState('Product Team');
  const [description, setDescription] = useState('');
  const [logoUrl, setLogoUrl] = useState('');
  const [maxMembers, setMaxMembers] = useState(10);
  const [privacy, setPrivacy] = useState<'Private' | 'Public'>('Private');
  const [requireApproval, setRequireApproval] = useState(false);
  const [inviteInput, setInviteInput] = useState('');
  const [invitees, setInvitees] = useState<string[]>([]);
  const [inviteCode, setInviteCode] = useState(() => generateInviteCode());
  const [copied, setCopied] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [createdTeamName, setCreatedTeamName] = useState<string | null>(null);

  const uniqueTeamId = useMemo(
    () => generateTeamCode(name, inviteCode),
    [name, inviteCode]
  );

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setLogoUrl(reader.result);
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

  const handleCopyCode = () => {
    navigator.clipboard?.writeText(inviteCode).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleNext = () => {
    if (step === 1 && !name.trim()) {
      setErrorMsg('Please enter a team name to continue.');
      return;
    }
    setErrorMsg(null);

    if (step === 4) {
      const team = createTeam({
        name,
        category,
        description,
        logoUrl,
        maxMembers,
        privacy,
        requireApproval,
        invitees,
        code: uniqueTeamId,
        inviteCode,
      });
      setCreatedTeamName(team.name);
      setStep(5);
      return;
    }
    if (step < 5) setStep((s) => s + 1);
  };

  return (
    <div className="min-h-screen flex flex-col">
      {/* Top Onboarding Header */}
      <header className="w-full border-b border-slate-200/80 bg-white/75 backdrop-blur-xl">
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
          <h1 className="font-headline text-headline-lg text-on-surface">Create a new team</h1>
          <p className="text-body-md text-on-surface-variant">
            Enter your team details manually, add initial members, and generate a 6-digit invite code.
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
                    <span className="font-label text-label-md whitespace-nowrap truncate">{s.label}</span>
                  </button>
                </li>
              );
            })}
          </ol>
        </nav>

        {/* Wizard Card */}
        <section className="glass-panel rounded-xl p-gutter-xl flex flex-col gap-gutter-lg">
          {errorMsg && (
            <div className="rounded-md bg-danger/10 border border-danger/30 px-gutter-md py-gutter-sm text-body-sm text-danger">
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
                  <h2 className="font-title text-title-lg text-on-surface">Basic Information</h2>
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
                  <span className="font-label text-label-md text-on-surface">Team name</span>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => {
                      setName(e.target.value);
                      if (errorMsg) setErrorMsg(null);
                    }}
                    placeholder="Enter your team name"
                    required
                    className="w-full rounded-md bg-white border border-outline px-gutter-md py-gutter-sm text-body-md text-on-surface focus:border-primary focus:ring-2 focus:ring-primary/15 focus:outline-none"
                  />
                </label>

                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-md text-on-surface">Category</span>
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
              </div>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-on-surface">Team description (optional)</span>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Describe your team's goals or focus area..."
                  className="w-full rounded-md bg-white border border-outline px-gutter-md py-gutter-sm text-body-md text-on-surface focus:border-primary focus:ring-2 focus:ring-primary/15 focus:outline-none"
                />
              </label>
            </div>
          )}

          {step === 2 && (
            <div className="flex flex-col gap-gutter-lg">
              <h2 className="font-title text-title-lg text-on-surface">Team Configuration</h2>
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
                  <span className="font-label text-label-md text-on-surface">Privacy setting</span>
                  <select
                    value={privacy}
                    onChange={(e) => setPrivacy(e.target.value as 'Private' | 'Public')}
                    className="w-full rounded-md bg-white border border-outline px-gutter-md py-gutter-sm text-body-md text-on-surface focus:border-primary focus:outline-none"
                  >
                    <option value="Private">Private — Invite code required</option>
                    <option value="Public">Public — Open directory</option>
                  </select>
                </label>
              </div>

              <label className="glass-subtle rounded-lg p-gutter-md flex items-center justify-between gap-gutter-md cursor-pointer">
                <div>
                  <p className="font-title text-title-md text-on-surface">Require leader approval to join</p>
                  <p className="text-body-sm text-on-surface-variant">
                    New join requests wait in the Members queue until approved.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={requireApproval}
                  onChange={(e) => setRequireApproval(e.target.checked)}
                  className="w-5 h-5 rounded border-outline text-primary focus:ring-primary"
                />
              </label>
            </div>
          )}

          {step === 3 && (
            <div className="flex flex-col gap-gutter-lg">
              <h2 className="font-title text-title-lg text-on-surface">Add Team Members (Optional)</h2>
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
                    No members added yet. You can add members now or anytime from the Members screen.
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
              <div className="flex items-center justify-between gap-gutter-md">
                <h2 className="font-title text-title-lg text-on-surface">Team Access &amp; Invitation Code</h2>
                <button
                  type="button"
                  onClick={() => setInviteCode(generateInviteCode())}
                  className="text-primary hover:underline font-label text-label-md"
                >
                  Regenerate Code
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-lg">
                <div className="glass-subtle rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
                  <div>
                    <p className="font-label text-label-md text-on-surface-variant">Unique Team ID</p>
                    <p className="font-mono text-mono-md text-primary mt-gutter-xs">{uniqueTeamId}</p>
                  </div>
                  <div>
                    <p className="font-label text-label-md text-on-surface-variant">6-Digit Invitation Code</p>
                    <div className="flex items-center justify-between gap-gutter-sm mt-gutter-xs">
                      <span className="font-mono text-headline-lg text-on-surface tracking-widest tabular-nums">
                        {inviteCode}
                      </span>
                      <button
                        type="button"
                        onClick={handleCopyCode}
                        className="px-gutter-md py-gutter-xs rounded-md bg-white border border-outline text-on-surface font-label text-label-md hover:border-primary/50 whitespace-nowrap"
                      >
                        {copied ? 'Copied' : 'Copy Code'}
                      </button>
                    </div>
                  </div>
                </div>

                <div className="glass-subtle rounded-lg p-gutter-lg flex items-center gap-gutter-lg">
                  <div className="w-24 h-24 rounded-md bg-slate-900 text-white flex items-center justify-center shrink-0">
                    <Icon name="qr_code_2" className="text-display-lg" />
                  </div>
                  <div className="flex flex-col gap-gutter-xs">
                    <p className="font-title text-title-md text-on-surface">Shareable QR &amp; Code</p>
                    <p className="text-body-sm text-on-surface-variant">
                      Share code <span className="font-mono text-on-surface">{inviteCode}</span> for teammates to open this workspace on the Join Team screen.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {step === 5 && (
            <div className="flex flex-col items-center text-center gap-gutter-md py-gutter-lg">
              <div className="w-16 h-16 rounded-full bg-success/15 border border-success/40 text-success flex items-center justify-center">
                <Icon name="check_circle" className="text-headline-lg" />
              </div>
              <h2 className="font-headline text-headline-md text-on-surface">
                {createdTeamName || name} is ready
              </h2>
              <p className="text-body-md text-on-surface-variant max-w-md">
                Your team workspace has been saved locally. Head into your dashboard to add projects, manage
                members, and track tasks on your To-Do List.
              </p>
              <button
                type="button"
                onClick={() => navigate('dashboard')}
                className="mt-gutter-sm inline-flex items-center gap-gutter-sm px-gutter-xl py-gutter-md rounded-md bg-primary text-on-primary font-label text-label-lg hover:bg-primary/90 transition-colors"
              >
                <span>Enter Workspace</span>
                <Icon name="arrow_forward" className="text-title-md" />
              </button>
            </div>
          )}

          {/* Wizard Footer Controls */}
          {step < 5 && (
            <footer className="flex items-center justify-between pt-gutter-md border-t border-slate-200/80">
              <button
                type="button"
                onClick={() => setStep((s) => Math.max(1, s - 1))}
                disabled={step === 1}
                className="px-gutter-lg py-gutter-sm rounded-md bg-white border border-outline text-on-surface-variant font-label text-label-lg disabled:opacity-40 disabled:cursor-not-allowed hover:text-on-surface"
              >
                Previous
              </button>
              <button
                type="button"
                onClick={handleNext}
                className="px-gutter-xl py-gutter-sm rounded-md bg-primary text-on-primary font-label text-label-lg hover:bg-primary/90 transition-colors"
              >
                {step === 4 ? 'Create Workspace' : 'Continue'}
              </button>
            </footer>
          )}
        </section>
      </main>
    </div>
  );
};
