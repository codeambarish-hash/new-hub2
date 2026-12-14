import React, { useEffect, useRef, useState } from 'react';
import { useWorkspace } from '../context/WorkspaceContext';
import type { AppRoute } from '../types/teamhub';
import { ExportBackupModal } from './ExportBackupModal';
import { Icon } from './SafeMedia';

const MENU_LOCK_STORAGE_KEY = 'teamhub_menu_locked';

function readInitialLockState(): boolean {
  try {
    return localStorage.getItem(MENU_LOCK_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

const QUICK_NAV_ITEMS: { route: AppRoute; label: string; icon: string; subtitle: string }[] = [
  { route: 'dashboard', label: 'Dashboard Overview', icon: 'dashboard', subtitle: 'Stats, teams & quick to-dos' },
  { route: 'todo', label: 'To-Do List', icon: 'checklist', subtitle: 'Write, prioritize & tick tasks' },
  { route: 'activity', label: 'Activity Timeline', icon: 'history', subtitle: 'Completions, projects & members' },
  { route: 'team-workspace', label: 'My Teams', icon: 'groups', subtitle: 'Workspaces, QR & invites' },
  { route: 'projects', label: 'Projects', icon: 'folder_open', subtitle: 'Milestones & progress' },
  { route: 'tasks', label: 'Task Board', icon: 'view_kanban', subtitle: 'Kanban, list & schedule' },
  { route: 'members', label: 'Members', icon: 'manage_accounts', subtitle: 'Roles & join approvals' },
  { route: 'chat', label: 'Team Chat', icon: 'chat', subtitle: 'Shared messages & vault encryption' },
  { route: 'meetings', label: 'Meetings', icon: 'event', subtitle: 'Shared schedules & agendas' },
  { route: 'files', label: 'Shared Files', icon: 'description', subtitle: 'Documents & assets' },
  { route: 'expenses', label: 'Expenses', icon: 'payments', subtitle: 'Costs & splits' },
  { route: 'settings', label: 'Settings', icon: 'settings', subtitle: 'Vault security, backups & theme' },
];

export const DashboardMenuButton: React.FC = () => {
  const { route, navigate, activeTeam, todos, activities } = useWorkspace();
  const [locked, setLocked] = useState<boolean>(readInitialLockState);
  const [open, setOpen] = useState<boolean>(readInitialLockState);
  const [exportOpen, setExportOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const openTodoCount = todos.filter((t) => !t.completed).length;

  const toggleLock = () => {
    setLocked((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(MENU_LOCK_STORAGE_KEY, next ? '1' : '0');
      } catch {
        // ignore storage errors
      }
      if (next) setOpen(true);
      return next;
    });
  };

  useEffect(() => {
    if (!open || locked) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open, locked]);

  const handleNavigate = (target: AppRoute) => {
    if (!locked) {
      setOpen(false);
    }
    navigate(target);
  };

  return (
    <>
      <div ref={containerRef} className="relative shrink-0">
        <button
          type="button"
          onClick={() => {
            if (locked && open) return;
            setOpen((prev) => !prev);
          }}
          aria-label={locked ? 'Dashboard quick navigation (locked)' : 'Dashboard quick navigation'}
          aria-expanded={open}
          aria-haspopup="menu"
          title={
            locked
              ? 'Dashboard menu is locked open — click Unlock inside the popup to close'
              : 'Dashboard quick navigation'
          }
          className={`relative w-10 h-10 rounded-lg border flex items-center justify-center transition-all shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${
            open
              ? 'bg-primary text-on-primary border-primary shadow-sm'
              : 'bg-white/90 border-slate-200 text-on-surface hover:border-primary/50 hover:text-primary shadow-xs'
          }`}
        >
          {locked && open ? (
            <Icon name="lock" className="text-[18px]" />
          ) : open ? (
            <svg
              width="18"
              height="18"
              viewBox="0 0 18 18"
              fill="none"
              aria-hidden="true"
            >
              <path
                d="M4.5 4.5L13.5 13.5M13.5 4.5L4.5 13.5"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
              />
            </svg>
          ) : (
            <svg
              width="18"
              height="18"
              viewBox="0 0 18 18"
              fill="none"
              aria-hidden="true"
            >
              <path
                d="M3 6.25H15M3 11.75H15"
                stroke="currentColor"
                strokeWidth="2.1"
                strokeLinecap="round"
              />
            </svg>
          )}
        </button>

        {open && (
          <div
            role="menu"
            aria-label="Quick navigation menu"
            data-locked={locked ? 'true' : 'false'}
            className="absolute right-0 top-12 w-72 sm:w-80 glass-modal rounded-2xl p-3 z-40 flex flex-col gap-2"
          >
            <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 border-b border-slate-200/80">
              <div className="min-w-0">
                <p className="font-title text-title-sm text-on-surface">Dashboard Menu</p>
                <p className="text-xs text-on-surface-variant truncate">
                  {activeTeam ? `Active team: ${activeTeam.name}` : 'Personal workspace'}
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={toggleLock}
                  aria-pressed={locked}
                  aria-label={locked ? 'Unlock popup' : 'Lock popup'}
                  title={
                    locked
                      ? 'Popup locked open across clicks & navigation. Click to unlock.'
                      : 'Lock popup open so it stays visible while navigating.'
                  }
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[11px] font-label transition-colors whitespace-nowrap ${
                    locked
                      ? 'bg-primary text-on-primary border-primary shadow-xs'
                      : 'bg-white border-slate-200 text-on-surface-variant hover:border-primary/40 hover:text-primary'
                  }`}
                >
                  <Icon name={locked ? 'lock' : 'lock_open'} className="text-[14px]" />
                  <span>{locked ? 'Locked' : 'Lock'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleNavigate('welcome')}
                  className="text-xs font-label text-primary hover:underline whitespace-nowrap"
                >
                  Home
                </button>
              </div>
            </div>

            {locked && (
              <div className="mx-1 px-2.5 py-1.5 rounded-lg bg-primary/8 border border-primary/20 flex items-center justify-between gap-2 text-[11px] text-primary">
                <span className="inline-flex items-center gap-1 font-medium">
                  <Icon name="push_pin" className="text-[13px]" />
                  <span>Popup locked open</span>
                </span>
                <button
                  type="button"
                  onClick={toggleLock}
                  className="font-label underline hover:no-underline shrink-0"
                >
                  Unlock
                </button>
              </div>
            )}

            <div className="flex flex-col gap-0.5 max-h-[60vh] overflow-y-auto pr-0.5">
              {QUICK_NAV_ITEMS.map((item) => {
                const active = route === item.route;
                const count =
                  item.route === 'todo'
                    ? openTodoCount
                    : item.route === 'activity'
                      ? activities.length
                      : 0;
                return (
                  <button
                    key={item.route}
                    type="button"
                    role="menuitem"
                    onClick={() => handleNavigate(item.route)}
                    className={`w-full flex items-center justify-between gap-3 px-2.5 py-1.5 rounded-xl text-left transition-colors ${
                      active
                        ? 'bg-primary-container text-primary border border-primary/20'
                        : 'text-on-surface hover:bg-slate-100/85 border border-transparent'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                          active
                            ? 'bg-primary text-on-primary'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        <Icon name={item.icon} className="text-[18px]" />
                      </span>
                      <span className="min-w-0">
                        <span className="block font-label text-label-md leading-tight truncate">
                          {item.label}
                        </span>
                        <span className="block text-xs text-on-surface-variant truncate">
                          {item.subtitle}
                        </span>
                      </span>
                    </span>
                    {count > 0 && (
                      <span className="font-mono text-xs text-primary tabular-nums shrink-0">
                        {count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="pt-1.5 border-t border-slate-200/80 flex flex-col gap-1.5 px-1">
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  if (!locked) setOpen(false);
                  setExportOpen(true);
                }}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-primary/30 text-primary font-label text-xs hover:bg-primary/5 transition-colors whitespace-nowrap"
              >
                <Icon name="download" className="text-[16px]" />
                <span>Export Backup (JSON / CSV)</span>
              </button>

              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => handleNavigate('create-team')}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-primary text-on-primary font-label text-xs hover:bg-primary/90 transition-colors whitespace-nowrap"
                >
                  <Icon name="add_circle" className="text-[16px]" />
                  <span>Create Team</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => handleNavigate('join-team')}
                  className="inline-flex items-center justify-center gap-1 px-3 py-2 rounded-xl bg-white border border-slate-200 text-on-surface font-label text-xs hover:border-primary/40 transition-colors whitespace-nowrap"
                >
                  <Icon name="qr_code_scanner" className="text-[16px] text-primary" />
                  <span>Join</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      <ExportBackupModal
        open={exportOpen}
        onClose={() => setExportOpen(false)}
      />
    </>
  );
};
