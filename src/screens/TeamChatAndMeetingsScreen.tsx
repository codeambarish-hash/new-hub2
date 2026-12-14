import React, { useEffect, useMemo, useState } from 'react';
import { Icon } from '../components/SafeMedia';
import { WorkspaceShell } from '../components/WorkspaceShell';
import { useWorkspace } from '../context/WorkspaceContext';
import { formatActivityTime } from '../utils/workspaceLogic';

export const TeamChatScreen: React.FC = () => {
  const {
    activeTeam,
    chatMessages,
    sendChatMessage,
    forceSyncActiveTeam,
    isSyncing,
    isVaultUnlocked,
    decryptVaultEnvelope,
    navigate,
  } = useWorkspace();

  const [messageText, setMessageText] = useState('');
  const [encryptMessage, setEncryptMessage] = useState(false);
  const [sending, setSending] = useState(false);
  const [decryptedMap, setDecryptedMap] = useState<Record<string, string>>({});

  const teamMessages = useMemo(() => {
    if (!activeTeam) return [];
    return chatMessages.filter((m) => m.teamId === activeTeam.id);
  }, [chatMessages, activeTeam]);

  const vaultUnlocked = activeTeam ? isVaultUnlocked(activeTeam.id) : false;

  useEffect(() => {
    if (!activeTeam || !vaultUnlocked) {
      setDecryptedMap({});
      return;
    }
    let cancelled = false;
    const run = async () => {
      const next: Record<string, string> = {};
      for (const msg of teamMessages) {
        if (msg.encryptedText) {
          const plain = await decryptVaultEnvelope(activeTeam.id, msg.encryptedText);
          if (plain !== null) {
            next[msg.id] = plain;
          }
        }
      }
      if (!cancelled) setDecryptedMap(next);
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [activeTeam, vaultUnlocked, teamMessages, decryptVaultEnvelope]);

  if (!activeTeam) {
    return (
      <WorkspaceShell searchPlaceholder="Search messages...">
        <main className="flex-1 p-gutter-lg max-w-4xl w-full mx-auto flex flex-col items-center justify-center py-section">
          <div className="glass-panel rounded-xl p-gutter-xl text-center flex flex-col items-center gap-gutter-md w-full">
            <div className="w-14 h-14 rounded-full bg-primary-container text-primary flex items-center justify-center">
              <Icon name="chat" className="text-headline-md" />
            </div>
            <h1 className="font-headline text-headline-md text-on-surface">Join or create a team to chat</h1>
            <p className="text-body-md text-on-surface-variant max-w-md">
              Team Chat syncs messages across all authorized team devices through shared storage.
            </p>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => navigate('create-team')}
                className="px-gutter-lg py-gutter-sm rounded-md bg-primary text-on-primary font-label text-label-md"
              >
                Create Team
              </button>
              <button
                type="button"
                onClick={() => navigate('join-team')}
                className="px-gutter-lg py-gutter-sm rounded-md bg-white border border-outline text-on-surface font-label text-label-md"
              >
                Join by Code
              </button>
            </div>
          </div>
        </main>
      </WorkspaceShell>
    );
  }

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!messageText.trim()) return;
    setSending(true);
    try {
      await sendChatMessage(activeTeam.id, messageText, encryptMessage && vaultUnlocked);
      setMessageText('');
    } finally {
      setSending(false);
    }
  };

  return (
    <WorkspaceShell searchPlaceholder="Search team chat...">
      <main className="flex-1 p-gutter-lg max-w-5xl w-full mx-auto flex flex-col gap-gutter-lg">
        <section className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
          <div>
            <h1 className="font-headline text-headline-lg text-on-surface">
              {activeTeam.name} · Team Chat
            </h1>
            <p className="text-body-md text-on-surface-variant">
              Shared team messages synced across connected devices every few seconds.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void forceSyncActiveTeam()}
              disabled={isSyncing}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-white border border-outline text-on-surface font-label text-label-md hover:border-primary/50"
            >
              <Icon name="sync" className="text-[18px] text-primary" />
              <span>{isSyncing ? 'Syncing...' : 'Refresh'}</span>
            </button>
            {activeTeam.wrappedVaultKey && !vaultUnlocked && (
              <button
                type="button"
                onClick={() => navigate('settings')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-primary-container text-primary font-label text-label-md"
              >
                <Icon name="lock" className="text-[16px]" />
                <span>Unlock Vault</span>
              </button>
            )}
          </div>
        </section>

        <section className="glass-panel rounded-xl p-gutter-lg flex flex-col gap-gutter-md min-h-[420px]">
          <div className="flex-1 flex flex-col gap-3 max-h-[54vh] overflow-y-auto pr-1">
            {teamMessages.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center py-12 gap-2">
                <Icon name="forum" className="text-headline-lg text-slate-400" />
                <p className="font-title text-title-md text-on-surface">No messages yet</p>
                <p className="text-body-sm text-on-surface-variant max-w-sm">
                  Start the conversation—every authorized member of {activeTeam.name} will see your message on their device.
                </p>
              </div>
            ) : (
              teamMessages.map((msg) => {
                const isEncrypted = Boolean(msg.encryptedText);
                const resolvedText = isEncrypted
                  ? decryptedMap[msg.id] || '🔒 Encrypted with Team Vault AES-256-GCM (unlock Vault in Settings to decrypt)'
                  : msg.text;
                const isMine = msg.authorId === activeTeam.currentMemberId;
                return (
                  <article
                    key={msg.id}
                    className={`rounded-xl p-3.5 border max-w-2xl ${
                      isMine
                        ? 'ml-auto bg-primary-container/70 border-primary/25'
                        : 'glass-subtle'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-4 mb-1">
                      <span className="font-label text-label-md text-on-surface">
                        {msg.authorName}{' '}
                        <span className="text-xs font-normal text-primary">· {msg.authorRole}</span>
                      </span>
                      <span className="text-xs text-on-surface-variant tabular-nums">
                        {formatActivityTime(msg.timestamp, msg.createdAt)}
                      </span>
                    </div>
                    <p className="text-body-md text-on-surface break-words">{resolvedText}</p>
                    {isEncrypted && (
                      <span className="inline-flex items-center gap-1 mt-1.5 text-[11px] font-label text-primary">
                        <Icon name="enhanced_encryption" className="text-[13px]" />
                        <span>AES-256-GCM v{msg.encryptedText?.keyVersion}</span>
                      </span>
                    )}
                  </article>
                );
              })
            )}
          </div>

          <form onSubmit={(e) => void handleSend(e)} className="pt-3 border-t border-slate-200/80 flex flex-col gap-2.5">
            <div className="flex items-center gap-2 min-w-0">
              <input
                type="text"
                value={messageText}
                onChange={(e) => setMessageText(e.target.value)}
                placeholder={`Message ${activeTeam.name}...`}
                aria-label="Team chat message"
                className="flex-1 min-w-0 rounded-md bg-white border border-outline px-gutter-md py-gutter-sm text-body-md text-on-surface focus:border-primary focus:outline-none"
              />
              <button
                type="submit"
                disabled={sending || !messageText.trim()}
                className="inline-flex items-center gap-1.5 px-gutter-md sm:px-gutter-lg py-gutter-sm rounded-md bg-primary text-on-primary font-label text-label-md hover:bg-primary/90 disabled:opacity-50 shrink-0"
              >
                <Icon name="send" className="text-[18px]" />
                <span>Send</span>
              </button>
            </div>
            {vaultUnlocked && (
              <label className="inline-flex items-center gap-2 text-xs font-label text-primary cursor-pointer self-start">
                <input
                  type="checkbox"
                  checked={encryptMessage}
                  onChange={(e) => setEncryptMessage(e.target.checked)}
                  className="rounded border-outline text-primary"
                />
                <span>Encrypt this message client-side with Team Vault AES-256-GCM</span>
              </label>
            )}
          </form>
        </section>
      </main>
    </WorkspaceShell>
  );
};

export const MeetingsScreen: React.FC = () => {
  const { activeTeam, meetings, createMeeting, deleteMeeting, navigate } = useWorkspace();
  const [title, setTitle] = useState('');
  const [scheduledFor, setScheduledFor] = useState('');
  const [agenda, setAgenda] = useState('');
  const [meetingLink, setMeetingLink] = useState('');
  const [saving, setSaving] = useState(false);

  if (!activeTeam) {
    return (
      <WorkspaceShell searchPlaceholder="Search meetings...">
        <main className="flex-1 p-gutter-lg max-w-4xl w-full mx-auto flex flex-col items-center justify-center py-section">
          <div className="glass-panel rounded-xl p-gutter-xl text-center flex flex-col items-center gap-gutter-md w-full">
            <div className="w-14 h-14 rounded-full bg-primary-container text-primary flex items-center justify-center">
              <Icon name="event" className="text-headline-md" />
            </div>
            <h1 className="font-headline text-headline-md text-on-surface">Create or join a team for meetings</h1>
            <p className="text-body-md text-on-surface-variant max-w-md">
              Share meeting schedules, agendas, and external video call links with everyone in your team.
            </p>
            <button
              type="button"
              onClick={() => navigate('create-team')}
              className="px-gutter-lg py-gutter-sm rounded-md bg-primary text-on-primary font-label text-label-md"
            >
              Create Team
            </button>
          </div>
        </main>
      </WorkspaceShell>
    );
  }

  const teamMeetings = meetings.filter((m) => m.teamId === activeTeam.id);

  const handleSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    try {
      await createMeeting({
        teamId: activeTeam.id,
        title: title.trim(),
        scheduledFor: scheduledFor.trim() || 'TBD',
        agenda: agenda.trim(),
        meetingLink: meetingLink.trim(),
      });
      setTitle('');
      setScheduledFor('');
      setAgenda('');
      setMeetingLink('');
    } finally {
      setSaving(false);
    }
  };

  return (
    <WorkspaceShell searchPlaceholder="Search meetings...">
      <main className="flex-1 p-gutter-lg max-w-5xl w-full mx-auto flex flex-col gap-gutter-lg">
        <div>
          <h1 className="font-headline text-headline-lg text-on-surface">
            {activeTeam.name} · Meetings &amp; Agendas
          </h1>
          <p className="text-body-md text-on-surface-variant">
            Coordinate shared meeting times, agendas, and external call links (e.g. Google Meet or Zoom). Live in-app audio/video calling is not hosted in this serverless deployment.
          </p>
        </div>

        <form onSubmit={(e) => void handleSchedule(e)} className="glass-panel rounded-xl p-gutter-lg grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
          <label className="flex flex-col gap-1">
            <span className="font-label text-label-md text-on-surface">Meeting title *</span>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Weekly Sprint Sync"
              className="rounded-md bg-white border border-outline px-3 py-2 text-body-md text-on-surface"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="font-label text-label-md text-on-surface">Date &amp; time</span>
            <input
              type="text"
              value={scheduledFor}
              onChange={(e) => setScheduledFor(e.target.value)}
              placeholder="e.g. Friday 10:00 AM UTC"
              className="rounded-md bg-white border border-outline px-3 py-2 text-body-md text-on-surface"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="font-label text-label-md text-on-surface">Agenda</span>
            <input
              type="text"
              value={agenda}
              onChange={(e) => setAgenda(e.target.value)}
              placeholder="Key topics and decisions..."
              className="rounded-md bg-white border border-outline px-3 py-2 text-body-md text-on-surface"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="font-label text-label-md text-on-surface">External call link (https://)</span>
            <input
              type="url"
              value={meetingLink}
              onChange={(e) => setMeetingLink(e.target.value)}
              placeholder="https://meet.google.com/..."
              className="rounded-md bg-white border border-outline px-3 py-2 text-body-md text-on-surface"
            />
          </label>
          <div className="md:col-span-2 flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-gutter-lg py-gutter-sm rounded-md bg-primary text-on-primary font-label text-label-md hover:bg-primary/90 disabled:opacity-60"
            >
              <Icon name="event_available" className="text-[18px]" />
              <span>{saving ? 'Scheduling...' : 'Add Meeting'}</span>
            </button>
          </div>
        </form>

        <section className="flex flex-col gap-gutter-sm">
          {teamMeetings.length === 0 ? (
            <div className="glass-panel rounded-xl p-gutter-xl text-center">
              <p className="font-title text-title-md text-on-surface">No meetings scheduled yet</p>
              <p className="text-body-sm text-on-surface-variant mt-1">
                Schedule a meeting above to share times and agendas across all team devices.
              </p>
            </div>
          ) : (
            teamMeetings.map((m) => (
              <article
                key={m.id}
                className="glass-panel rounded-xl p-gutter-lg flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-title text-title-md text-on-surface">{m.title}</h2>
                    <span className="font-mono text-xs text-primary">{m.scheduledFor}</span>
                  </div>
                  {m.agenda && <p className="text-body-sm text-on-surface-variant mt-1">{m.agenda}</p>}
                  <p className="text-xs text-on-surface-variant mt-1">
                    Scheduled by {m.hostName} · {m.createdAt}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {m.meetingLink && /^https?:\/\//i.test(m.meetingLink) && (
                    <a
                      href={m.meetingLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md bg-primary text-on-primary font-label text-label-sm hover:bg-primary/90"
                    >
                      <Icon name="open_in_new" className="text-[15px]" />
                      <span>Join Link</span>
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => void deleteMeeting(activeTeam.id, m.id)}
                    aria-label={`Delete ${m.title}`}
                    className="p-2 rounded-md bg-white border border-outline text-on-surface-variant hover:text-danger"
                  >
                    <Icon name="delete_outline" className="text-[18px]" />
                  </button>
                </div>
              </article>
            ))
          )}
        </section>
      </main>
    </WorkspaceShell>
  );
};
