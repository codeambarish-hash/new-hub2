import React, { useMemo, useRef, useState } from 'react';
import { DashboardMenuButton } from '../components/DashboardMenuButton';
import { Icon, SafeImage } from '../components/SafeMedia';
import { useWorkspace } from '../context/WorkspaceContext';

export const JoinTeamScreen: React.FC = () => {
  const { navigate, teams, joinTeamByCode } = useWorkspace();

  const [digits, setDigits] = useState<string[]>(['', '', '', '', '', '']);
  const [inviteLink, setInviteLink] = useState('');
  const [toastMessage, setToastMessage] = useState<{ text: string; tone: 'success' | 'error' } | null>(null);
  const inputRefs = useRef<(HTMLInputElement | null)[]>([]);

  const codeString = digits.join('');

  const matchedTeam = useMemo(() => {
    if (codeString.length === 6) {
      const byDigits = teams.find((t) => t.inviteCode === codeString);
      if (byDigits) return byDigits;
    }
    const cleanLink = inviteLink.trim();
    if (cleanLink) {
      const byLink = teams.find(
        (t) =>
          cleanLink.includes(t.inviteCode) ||
          cleanLink.toLowerCase().includes(t.code.toLowerCase())
      );
      if (byLink) return byLink;
    }
    return null;
  }, [codeString, inviteLink, teams]);

  const handleDigitChange = (idx: number, val: string) => {
    const clean = val.replace(/[^0-9A-Za-z]/g, '').slice(-1);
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

  const handleJoin = () => {
    const targetCode = matchedTeam?.inviteCode || codeString;
    const res = joinTeamByCode(targetCode, false);
    if (!res.ok) {
      setToastMessage({ text: res.message, tone: 'error' });
      return;
    }
    navigate('team-workspace');
  };

  const handleRequestJoin = () => {
    const targetCode = matchedTeam?.inviteCode || codeString;
    const res = joinTeamByCode(targetCode, true);
    setToastMessage({ text: res.message, tone: res.ok ? 'success' : 'error' });
  };

  return (
    <div className="min-h-screen flex flex-col">
      {/* Top Header */}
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
          <h1 className="font-headline text-headline-lg text-on-surface">Join a team by code</h1>
          <p className="text-body-md text-on-surface-variant">
            Enter a 6-digit invitation code or paste a workspace invite link.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-start">
          {/* Left: Code & Link Entry */}
          <section className="lg:col-span-7 glass-panel rounded-xl p-gutter-xl flex flex-col gap-gutter-lg">
            <div>
              <h2 className="font-title text-title-md text-on-surface mb-gutter-sm">6-Digit Invitation Code</h2>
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
              <span className="font-label text-label-md text-on-surface">Or paste invitation link</span>
              <div className="relative flex items-center">
                <Icon
                  name="link"
                  className="absolute left-gutter-md text-slate-400 text-title-md pointer-events-none"
                />
                <input
                  type="url"
                  value={inviteLink}
                  onChange={(e) => handleLinkChange(e.target.value)}
                  placeholder="https://teamhub.app/join/..."
                  className="w-full rounded-md bg-white border border-outline pl-10 pr-gutter-md py-gutter-sm text-body-md text-on-surface placeholder:text-slate-400 focus:border-primary focus:ring-2 focus:ring-primary/15 focus:outline-none"
                />
              </div>
            </label>

            {teams.length > 0 && (
              <div className="glass-subtle rounded-lg p-gutter-md flex flex-col gap-gutter-sm">
                <p className="font-label text-label-sm text-on-surface-variant">Your Created Teams</p>
                <div className="flex flex-wrap gap-gutter-sm">
                  {teams.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setDigits(t.inviteCode.split(''))}
                      className="px-gutter-md py-gutter-xs rounded-md bg-white border border-slate-200 hover:border-primary/50 text-label-md font-label text-on-surface"
                    >
                      {t.name} · <span className="font-mono text-primary">{t.inviteCode}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </section>

          {/* Right: Live Team Preview Card */}
          <aside className="lg:col-span-5 glass-panel rounded-xl p-gutter-xl flex flex-col gap-gutter-lg">
            <div className="flex items-center justify-between gap-gutter-sm">
              <span className="font-label text-label-md text-primary">Team Preview</span>
              {matchedTeam ? (
                <span className="font-label text-label-sm text-success">Valid Code · {matchedTeam.code}</span>
              ) : (
                <span className="font-label text-label-sm text-on-surface-variant">Waiting for code</span>
              )}
            </div>

            {matchedTeam ? (
              <>
                <div className="flex items-center gap-gutter-md">
                  <div className="w-14 h-14 rounded-lg overflow-hidden border border-slate-200 shrink-0">
                    <SafeImage
                      src={matchedTeam.logoUrl}
                      alt={matchedTeam.name}
                      fallbackText={matchedTeam.name}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="min-w-0">
                    <h2 className="font-title text-title-lg text-on-surface truncate">{matchedTeam.name}</h2>
                    <p className="text-body-sm text-on-surface-variant truncate">
                      Led by {matchedTeam.leadName} · {matchedTeam.category}
                    </p>
                  </div>
                </div>

                {matchedTeam.description && (
                  <p className="text-body-md text-on-surface-variant">{matchedTeam.description}</p>
                )}

                <div className="grid grid-cols-2 gap-gutter-md glass-subtle rounded-lg p-gutter-md">
                  <div>
                    <p className="font-label text-label-sm text-on-surface-variant">Members</p>
                    <p className="font-title text-title-md text-on-surface tabular-nums">
                      {matchedTeam.members.length} / {matchedTeam.maxMembers}
                    </p>
                  </div>
                  <div>
                    <p className="font-label text-label-sm text-on-surface-variant">Open Slots</p>
                    <p className="font-title text-title-md text-primary tabular-nums">
                      {Math.max(0, matchedTeam.maxMembers - matchedTeam.members.length)} available
                    </p>
                  </div>
                </div>

                <div className="flex flex-col gap-gutter-sm pt-gutter-xs">
                  <button
                    type="button"
                    onClick={handleJoin}
                    className="w-full inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-gutter-md rounded-md bg-primary text-on-primary font-label text-label-lg hover:bg-primary/90 transition-colors"
                  >
                    Open Team Workspace
                  </button>
                  <button
                    type="button"
                    onClick={handleRequestJoin}
                    className="w-full inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-gutter-sm rounded-md bg-white border border-outline text-on-surface font-label text-label-lg hover:border-primary/50 transition-colors"
                  >
                    Submit Join Request
                  </button>
                </div>
              </>
            ) : (
              <div className="glass-subtle rounded-lg p-gutter-lg text-center flex flex-col items-center gap-gutter-sm">
                <Icon name="pin" className="text-headline-lg text-slate-400" />
                <p className="font-title text-title-md text-on-surface">
                  {codeString.length === 6 ? `No team matched code ${codeString}` : 'Enter a 6-digit code'}
                </p>
                <p className="text-body-sm text-on-surface-variant">
                  {teams.length === 0
                    ? 'You have not created any teams yet. Create a team to generate an invitation code.'
                    : 'Enter one of your team codes above to preview and enter that workspace.'}
                </p>
                {teams.length === 0 && (
                  <button
                    type="button"
                    onClick={() => navigate('create-team')}
                    className="mt-gutter-xs px-gutter-md py-gutter-xs rounded-md bg-primary text-on-primary font-label text-label-md"
                  >
                    Create a Team
                  </button>
                )}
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
