import React, { useCallback, useEffect, useRef, useState } from 'react';
import { DashboardMenuButton } from '../components/DashboardMenuButton';
import { Icon, SafeImage } from '../components/SafeMedia';
import { useWorkspace } from '../context/WorkspaceContext';
import type { PublicTeamPreview } from '../types/teamhub';

export const JoinTeamScreen: React.FC = () => {
  const {
    navigate,
    profile,
    theme,
    toggleTheme,
    lookupTeamByCode,
    joinTeamByCode,
    checkJoinApproval,
    recoverTeamCredential,
  } = useWorkspace();

  const [digits, setDigits] = useState<string[]>(['', '', '', '', '', '']);
  const [inviteLink, setInviteLink] = useState('');
  const [displayName, setDisplayName] = useState(profile.displayName || '');
  const [email, setEmail] = useState(profile.email || '');

  const [lookupLoading, setLookupLoading] = useState(false);
  const [preview, setPreview] = useState<PublicTeamPreview | null>(null);
  const [lookupError, setLookupError] = useState<string | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [pendingState, setPendingState] = useState<{
    teamId: string;
    teamName: string;
    requestId: string;
  } | null>(null);
  const [toastMessage, setToastMessage] = useState<{ text: string; tone: 'success' | 'error' } | null>(null);

  // Owner credential recovery panel
  const [recoveryOpen, setRecoveryOpen] = useState(false);
  const [recoveryTeamId, setRecoveryTeamId] = useState('');
  const [recoveryCredential, setRecoveryCredential] = useState('');
  const [recovering, setRecovering] = useState(false);

  const inputRefs = useRef<(HTMLInputElement | null)[]>([]);
  const lastLookedUpRef = useRef<string>('');

  const codeString = digits.join('');

  const runLookup = useCallback(
    async (sixDigitCode: string) => {
      if (!/^\d{6}$/.test(sixDigitCode)) {
        setPreview(null);
        setLookupError(null);
        return;
      }
      if (lastLookedUpRef.current === sixDigitCode) return;
      lastLookedUpRef.current = sixDigitCode;
      setLookupLoading(true);
      setLookupError(null);
      setToastMessage(null);
      try {
        const result = await lookupTeamByCode(sixDigitCode);
        setPreview(result);
      } catch (err) {
        setPreview(null);
        setLookupError(
          err instanceof Error ? err.message : 'No active team found for that 6-digit code.'
        );
      } finally {
        setLookupLoading(false);
      }
    },
    [lookupTeamByCode]
  );

  // Pre-fill code from URL query (?join=123456)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const joinParam = (params.get('join') || '').replace(/\D/g, '').slice(0, 6);
    if (joinParam.length === 6) {
      setDigits(joinParam.split(''));
      void runLookup(joinParam);
    }
  }, [runLookup]);

  // Trigger lookup whenever 6 digits are entered
  useEffect(() => {
    if (codeString.length === 6) {
      void runLookup(codeString);
    } else {
      lastLookedUpRef.current = '';
      setPreview(null);
      setLookupError(null);
    }
  }, [codeString, runLookup]);

  // Poll approval status while waiting for Team Leader decision
  useEffect(() => {
    if (!pendingState) return;
    let cancelled = false;

    const poll = async () => {
      try {
        const res = await checkJoinApproval(pendingState.teamId, pendingState.requestId);
        if (cancelled) return;
        if (res.status === 'approved') {
          setPendingState(null);
          setToastMessage({
            text: `Approved! Welcome to ${pendingState.teamName}.`,
            tone: 'success',
          });
          navigate('dashboard');
        } else if (res.status === 'rejected' || res.status === 'revoked') {
          setPendingState(null);
          setToastMessage({
            text: 'Your join request was declined by the team leader.',
            tone: 'error',
          });
        }
      } catch {
        // retry on next tick
      }
    };

    const interval = window.setInterval(() => {
      void poll();
    }, 2200);

    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [pendingState, checkJoinApproval, navigate]);

  const handleDigitChange = (idx: number, val: string) => {
    const clean = val.replace(/\D/g, '').slice(-1);
    const next = [...digits];
    next[idx] = clean;
    setDigits(next);
    setToastMessage(null);
    if (clean && idx < 5) {
      inputRefs.current[idx + 1]?.focus();
    }
  };

  const handleDigitKeyDown = (idx: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !digits[idx] && idx > 0) {
      inputRefs.current[idx - 1]?.focus();
    }
    if (e.key === 'ArrowLeft' && idx > 0) {
      inputRefs.current[idx - 1]?.focus();
    }
    if (e.key === 'ArrowRight' && idx < 5) {
      inputRefs.current[idx + 1]?.focus();
    }
  };

  const handlePaste = (e: React.ClipboardEvent) => {
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    if (pasted.length > 0) {
      e.preventDefault();
      const next = Array.from({ length: 6 }, (_, i) => pasted[i] || '');
      setDigits(next);
      inputRefs.current[Math.min(pasted.length, 5)]?.focus();
    }
  };

  const handleLinkChange = (val: string) => {
    setInviteLink(val);
    setToastMessage(null);
    const sixDigits = val.match(/(\d{6})/);
    if (sixDigits) {
      setDigits(sixDigits[1].split(''));
    }
  };

  const handleSubmitJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!preview) return;
    if (!displayName.trim()) {
      setToastMessage({ text: 'Please enter your display name to join.', tone: 'error' });
      return;
    }

    setSubmitting(true);
    setToastMessage(null);
    try {
      const res = await joinTeamByCode({
        code: codeString,
        displayName: displayName.trim(),
        email: email.trim() || undefined,
      });

      if (!res.ok) {
        setToastMessage({ text: res.message, tone: 'error' });
        return;
      }

      if (res.status === 'joined') {
        navigate('dashboard');
        return;
      }

      setPendingState({
        teamId: res.teamId,
        teamName: res.teamName,
        requestId: res.requestId,
      });
      setToastMessage({ text: res.message, tone: 'success' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleRecoverCredential = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!recoveryTeamId.trim() || !recoveryCredential.trim()) return;
    setRecovering(true);
    setToastMessage(null);
    try {
      await recoverTeamCredential(recoveryTeamId, recoveryCredential);
      navigate('dashboard');
    } catch (err) {
      setToastMessage({
        text: err instanceof Error ? err.message : 'Credential recovery failed.',
        tone: 'error',
      });
    } finally {
      setRecovering(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col">
      {/* Top Header */}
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
              onClick={() => navigate('create-team')}
              className="text-primary hover:text-primary/80 font-label text-label-md whitespace-nowrap shrink-0"
            >
              Create a Team
            </button>
            <DashboardMenuButton />
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-5xl w-full mx-auto px-gutter-lg py-section flex flex-col gap-gutter-xl">
        <div className="flex flex-col gap-gutter-xs">
          <h1 className="font-headline text-headline-lg text-on-surface">Join a Team from Any Device</h1>
          <p className="text-body-md text-on-surface-variant">
            Enter a 6-digit team joining code or paste an invitation link to look up the team in shared storage.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-start">
          {/* Left: Code & Link Entry */}
          <section className="lg:col-span-6 glass-panel rounded-xl p-gutter-xl flex flex-col gap-gutter-lg">
            <div>
              <h2 className="font-title text-title-md text-on-surface mb-gutter-sm">6-Digit Joining Code</h2>
              <div
                className="grid grid-cols-6 gap-gutter-sm"
                role="group"
                aria-label="Six-digit invitation code"
                onPaste={handlePaste}
              >
                {digits.map((digit, idx) => (
                  <input
                    key={idx}
                    ref={(el) => {
                      inputRefs.current[idx] = el;
                    }}
                    type="text"
                    inputMode="numeric"
                    maxLength={1}
                    value={digit}
                    onChange={(e) => handleDigitChange(idx, e.target.value)}
                    onKeyDown={(e) => handleDigitKeyDown(idx, e)}
                    aria-label={`Digit ${idx + 1}`}
                    placeholder="·"
                    className="h-14 text-center font-mono text-headline-md rounded-md bg-white border border-outline text-on-surface focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none tabular-nums"
                  />
                ))}
              </div>
            </div>

            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-on-surface">Or paste shareable invite link</span>
              <div className="relative flex items-center">
                <Icon
                  name="link"
                  className="absolute left-gutter-md text-slate-400 text-title-md pointer-events-none"
                />
                <input
                  type="url"
                  value={inviteLink}
                  onChange={(e) => handleLinkChange(e.target.value)}
                  placeholder="https://your-team-hub.vercel.app/?join=123456"
                  className="w-full rounded-md bg-white border border-outline pl-10 pr-gutter-md py-gutter-sm text-body-md text-on-surface placeholder:text-slate-400 focus:border-primary focus:ring-2 focus:ring-primary/15 focus:outline-none"
                />
              </div>
            </label>

            {/* Owner Credential Recovery Accordion */}
            <div className="pt-gutter-sm border-t border-slate-200/80">
              <button
                type="button"
                onClick={() => setRecoveryOpen((v) => !v)}
                className="inline-flex items-center gap-gutter-xs text-label-md font-label text-on-surface-variant hover:text-primary"
              >
                <Icon name="key" className="text-[16px]" />
                <span>{recoveryOpen ? 'Hide Owner Recovery' : 'Recover Owner Access with Management Credential'}</span>
              </button>

              {recoveryOpen && (
                <form
                  onSubmit={(e) => void handleRecoverCredential(e)}
                  className="mt-gutter-md glass-subtle rounded-lg p-gutter-md flex flex-col gap-gutter-sm"
                >
                  <input
                    type="text"
                    required
                    value={recoveryTeamId}
                    onChange={(e) => setRecoveryTeamId(e.target.value)}
                    placeholder="Team ID (e.g. team_...)"
                    className="w-full rounded-md bg-white border border-outline px-3 py-2 font-mono text-xs text-on-surface"
                  />
                  <input
                    type="password"
                    required
                    value={recoveryCredential}
                    onChange={(e) => setRecoveryCredential(e.target.value)}
                    placeholder="Management Recovery Credential (THV2-...)"
                    className="w-full rounded-md bg-white border border-outline px-3 py-2 font-mono text-xs text-on-surface"
                  />
                  <button
                    type="submit"
                    disabled={recovering}
                    className="px-4 py-2 rounded-md bg-secondary text-on-secondary font-label text-label-md hover:bg-secondary/90 disabled:opacity-60"
                  >
                    {recovering ? 'Verifying...' : 'Restore Owner Session'}
                  </button>
                </form>
              )}
            </div>
          </section>

          {/* Right: Live Server Team Preview & Join Request Form */}
          <aside className="lg:col-span-6 glass-panel rounded-xl p-gutter-xl flex flex-col gap-gutter-lg">
            <div className="flex items-center justify-between gap-gutter-sm">
              <span className="font-label text-label-md text-primary">Public Team Preview</span>
              {lookupLoading ? (
                <span className="font-label text-label-sm text-on-surface-variant">Searching shared directory...</span>
              ) : preview ? (
                <span className="font-label text-label-sm text-success">Verified · {preview.code}</span>
              ) : (
                <span className="font-label text-label-sm text-on-surface-variant">Enter 6-digit code</span>
              )}
            </div>

            {pendingState ? (
              <div
                data-testid="pending-approval-card"
                className="glass-subtle rounded-xl p-gutter-lg flex flex-col items-center text-center gap-gutter-md"
              >
                <div className="w-12 h-12 rounded-full bg-primary-container text-primary flex items-center justify-center">
                  <Icon name="hourglass_top" className="text-headline-md" />
                </div>
                <h2 className="font-title text-title-lg text-on-surface">
                  Waiting for {pendingState.teamName} Leader Approval
                </h2>
                <p className="text-body-sm text-on-surface-variant">
                  Your join request has been submitted to shared storage. Keep this page open—access unlocks automatically the moment the team leader approves your request.
                </p>
                <button
                  type="button"
                  onClick={async () => {
                    const res = await checkJoinApproval(pendingState.teamId, pendingState.requestId);
                    if (res.status === 'approved') {
                      setPendingState(null);
                      navigate('dashboard');
                    }
                  }}
                  className="px-4 py-2 rounded-md bg-white border border-outline text-on-surface font-label text-label-md hover:border-primary/50"
                >
                  Check Approval Status Now
                </button>
              </div>
            ) : preview ? (
              <form onSubmit={(e) => void handleSubmitJoin(e)} className="flex flex-col gap-gutter-md">
                <div className="flex items-center gap-gutter-md">
                  <div className="w-14 h-14 rounded-lg overflow-hidden border border-slate-200 shrink-0">
                    <SafeImage
                      src={preview.logoUrl}
                      alt={preview.name}
                      fallbackText={preview.name}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="min-w-0">
                    <h2 data-testid="preview-team-name" className="font-title text-title-lg text-on-surface truncate">
                      {preview.name}
                    </h2>
                    <p className="text-body-sm text-on-surface-variant truncate">
                      {preview.category} · {preview.privacy}
                    </p>
                  </div>
                </div>

                {preview.description && (
                  <p className="text-body-md text-on-surface-variant">{preview.description}</p>
                )}

                <div className="grid grid-cols-2 gap-gutter-md glass-subtle rounded-lg p-gutter-md">
                  <div>
                    <p className="font-label text-label-sm text-on-surface-variant">Team Size</p>
                    <p className="font-title text-title-md text-on-surface tabular-nums">
                      {preview.memberCount} / {preview.maxMembers}
                    </p>
                  </div>
                  <div>
                    <p className="font-label text-label-sm text-on-surface-variant">Access Mode</p>
                    <p className="font-title text-title-md text-primary">
                      {preview.requireApproval ? 'Leader Approval' : 'Direct Join'}
                    </p>
                  </div>
                </div>

                {!preview.acceptingMembers ? (
                  <div className="rounded-md bg-danger/10 border border-danger/30 p-gutter-sm text-body-sm text-danger">
                    {preview.invitationExpired
                      ? 'This invitation code has expired. Ask the team leader for a fresh code.'
                      : 'This team has reached its maximum member capacity.'}
                  </div>
                ) : (
                  <>
                    <label className="flex flex-col gap-gutter-xs">
                      <span className="font-label text-label-md text-on-surface">Your display name *</span>
                      <input
                        type="text"
                        required
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        placeholder="e.g. Boobesh"
                        className="w-full rounded-md bg-white border border-outline px-gutter-md py-gutter-sm text-body-md text-on-surface focus:border-primary focus:outline-none"
                      />
                    </label>

                    <label className="flex flex-col gap-gutter-xs">
                      <span className="font-label text-label-md text-on-surface">Your email (optional)</span>
                      <input
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="you@example.com"
                        className="w-full rounded-md bg-white border border-outline px-gutter-md py-gutter-sm text-body-md text-on-surface focus:border-primary focus:outline-none"
                      />
                    </label>

                    <button
                      type="submit"
                      disabled={submitting}
                      className="w-full inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-gutter-md rounded-md bg-primary text-on-primary font-label text-label-lg hover:bg-primary/90 disabled:opacity-60 transition-colors"
                    >
                      <Icon name={preview.requireApproval ? 'how_to_reg' : 'login'} className="text-title-md" />
                      <span>
                        {submitting
                          ? 'Submitting...'
                          : preview.requireApproval
                            ? 'Submit Joining Request'
                            : 'Join Team Workspace'}
                      </span>
                    </button>
                  </>
                )}
              </form>
            ) : (
              <div className="glass-subtle rounded-lg p-gutter-lg text-center flex flex-col items-center gap-gutter-sm">
                <Icon name="pin" className="text-headline-lg text-slate-400" />
                <p className="font-title text-title-md text-on-surface">
                  {lookupError ? 'Team Not Found' : 'Enter a 6-digit joining code'}
                </p>
                <p className="text-body-sm text-on-surface-variant">
                  {lookupError ||
                    'Only safe public details (team name, category, and open slots) are displayed before you are approved as a member.'}
                </p>
              </div>
            )}

            {toastMessage && (
              <div
                className={`rounded-md border p-gutter-sm font-body text-body-sm ${
                  toastMessage.tone === 'success'
                    ? 'bg-success/10 border-success/30 text-success'
                    : 'bg-danger/10 border-danger/30 text-danger'
                }`}
              >
                {toastMessage.text}
              </div>
            )}
          </aside>
        </div>
      </main>
    </div>
  );
};
