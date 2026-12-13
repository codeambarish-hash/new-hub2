import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useWorkspace } from '../context/WorkspaceContext';
import {
  buildBackupData,
  buildBackupFilename,
  serializeBackupCsv,
  serializeBackupJson,
  type CsvTableKind,
  type ExportScope,
  type ExportSelection,
} from '../utils/exportBackup';
import { Icon } from './SafeMedia';

export function triggerTextDownload(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

interface ExportBackupModalProps {
  open: boolean;
  onClose: () => void;
  initialScope?: ExportScope;
}

export const ExportBackupModal: React.FC<ExportBackupModalProps> = ({
  open,
  onClose,
  initialScope = 'all',
}) => {
  const { teams, activeTeam, projects, tasks, todos } = useWorkspace();

  const [scope, setScope] = useState<ExportScope>(
    initialScope === 'activeTeam' && activeTeam ? 'activeTeam' : 'all'
  );
  const [selection, setSelection] = useState<ExportSelection>({
    tasks: true,
    projects: true,
    members: true,
  });
  const [isLocked, setIsLocked] = useState(true);
  const [lockNotice, setLockNotice] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const effectiveScope: ExportScope =
    scope === 'activeTeam' && activeTeam ? 'activeTeam' : 'all';

  const backupPreview = useMemo(
    () =>
      buildBackupData(
        {
          teams,
          activeTeamId: activeTeam?.id ?? null,
          projects,
          tasks,
          todos,
        },
        {
          scope: effectiveScope,
          selection,
        }
      ),
    [teams, activeTeam?.id, projects, tasks, todos, effectiveScope, selection]
  );

  // Full counts for the selected scope (even if a checkbox is currently toggled off)
  const availableCounts = useMemo(
    () =>
      buildBackupData(
        {
          teams,
          activeTeamId: activeTeam?.id ?? null,
          projects,
          tasks,
          todos,
        },
        {
          scope: effectiveScope,
          selection: { tasks: true, projects: true, members: true },
        }
      ).counts,
    [teams, activeTeam?.id, projects, tasks, todos, effectiveScope]
  );

  if (!open) return null;

  const nothingSelected = !selection.tasks && !selection.projects && !selection.members;

  const handleDownloadJson = () => {
    if (nothingSelected) return;
    const filename = buildBackupFilename(backupPreview.scopeName, 'json');
    const jsonText = serializeBackupJson(backupPreview);
    triggerTextDownload(filename, jsonText, 'application/json;charset=utf-8');
    setStatusMessage(
      `Exported ${filename} (${backupPreview.counts.totalRecords} record${backupPreview.counts.totalRecords === 1 ? '' : 's'}).`
    );
  };

  const handleDownloadCsv = (table: CsvTableKind = 'all') => {
    if (nothingSelected) return;
    if (table === 'tasks' && !selection.tasks) return;
    if (table === 'projects' && !selection.projects) return;
    if (table === 'members' && !selection.members) return;

    const filename = buildBackupFilename(backupPreview.scopeName, 'csv', table);
    const csvText = serializeBackupCsv(backupPreview, table);
    triggerTextDownload(filename, csvText, 'text/csv;charset=utf-8');
    const countForTable =
      table === 'tasks'
        ? backupPreview.counts.totalTasks
        : table === 'projects'
          ? backupPreview.counts.projects
          : table === 'members'
            ? backupPreview.counts.members
            : backupPreview.counts.totalRecords;
    setStatusMessage(
      `Exported ${filename} (${countForTable} row${countForTable === 1 ? '' : 's'}).`
    );
  };

  const handleBackdropClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget) return;
    if (isLocked) {
      setLockNotice(true);
      return;
    }
    onClose();
  };

  const modalContent = (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/35 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-backup-title"
      data-locked={isLocked ? 'true' : 'false'}
      onClick={handleBackdropClick}
    >
      <div className="glass-modal rounded-2xl p-6 text-on-surface max-w-lg w-full flex flex-col gap-5">
        {/* Header */}
        <header className="flex items-start justify-between gap-3 border-b border-slate-200/80 pb-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <div className="w-9 h-9 rounded-xl bg-primary-container text-primary flex items-center justify-center shrink-0">
                <Icon name="download" className="text-[20px]" />
              </div>
              <div>
                <h2 id="export-backup-title" className="font-title text-title-lg text-on-surface">
                  Export Team Backup
                </h2>
                <p className="text-xs text-on-surface-variant">
                  Download tasks, projects, and members as JSON or CSV.
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                setIsLocked((prev) => !prev);
                setLockNotice(false);
              }}
              aria-pressed={isLocked}
              aria-label={isLocked ? 'Unlock export dialog' : 'Lock export dialog'}
              title={
                isLocked
                  ? 'Popup is locked against outside clicks. Click to unlock.'
                  : 'Click to lock popup against outside clicks.'
              }
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-label transition-colors whitespace-nowrap ${
                isLocked
                  ? 'bg-primary-container border-primary/30 text-primary'
                  : 'bg-white border-slate-200 text-on-surface-variant hover:text-on-surface'
              }`}
            >
              <Icon name={isLocked ? 'lock' : 'lock_open'} className="text-[15px]" />
              <span>{isLocked ? 'Locked' : 'Unlocked'}</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close export dialog"
              className="p-1.5 rounded-lg text-on-surface-variant hover:text-on-surface hover:bg-slate-100 transition-colors"
            >
              <Icon name="close" className="text-[20px]" />
            </button>
          </div>
        </header>

        {/* Scope Selector */}
        {activeTeam && (
          <div className="flex flex-col gap-1.5">
            <span className="font-label text-label-sm text-on-surface-variant">Backup Scope</span>
            <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-100/80 border border-slate-200/80">
              <button
                type="button"
                onClick={() => setScope('all')}
                aria-pressed={effectiveScope === 'all'}
                className={`px-3 py-2 rounded-lg font-label text-xs transition-colors truncate ${
                  effectiveScope === 'all'
                    ? 'bg-white text-primary shadow-xs border border-slate-200/70'
                    : 'text-on-surface-variant hover:text-on-surface'
                }`}
              >
                All Workspace ({teams.length} {teams.length === 1 ? 'team' : 'teams'})
              </button>
              <button
                type="button"
                onClick={() => setScope('activeTeam')}
                aria-pressed={effectiveScope === 'activeTeam'}
                className={`px-3 py-2 rounded-lg font-label text-xs transition-colors truncate ${
                  effectiveScope === 'activeTeam'
                    ? 'bg-white text-primary shadow-xs border border-slate-200/70'
                    : 'text-on-surface-variant hover:text-on-surface'
                }`}
              >
                Active Team: {activeTeam.name}
              </button>
            </div>
          </div>
        )}

        {/* Categories to Include */}
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <span className="font-label text-label-sm text-on-surface-variant">Include Data</span>
            <span className="font-mono text-xs text-primary tabular-nums">
              {backupPreview.counts.totalRecords} total records
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <label
              className={`rounded-xl border p-3 flex flex-col gap-1 cursor-pointer transition-colors ${
                selection.tasks
                  ? 'bg-primary/5 border-primary/35'
                  : 'bg-white/70 border-slate-200 opacity-75'
              }`}
            >
              <span className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-label text-xs text-on-surface">
                  <input
                    type="checkbox"
                    checked={selection.tasks}
                    onChange={(e) => setSelection((s) => ({ ...s, tasks: e.target.checked }))}
                    className="rounded border-slate-300 text-primary focus:ring-primary"
                  />
                  Tasks &amp; To-Dos
                </span>
              </span>
              <span className="font-headline text-title-lg text-on-surface tabular-nums pl-5">
                {availableCounts.totalTasks}
              </span>
              <span className="text-[11px] text-on-surface-variant pl-5">
                {availableCounts.boardTasks} board · {availableCounts.todoItems} to-do
              </span>
            </label>

            <label
              className={`rounded-xl border p-3 flex flex-col gap-1 cursor-pointer transition-colors ${
                selection.projects
                  ? 'bg-primary/5 border-primary/35'
                  : 'bg-white/70 border-slate-200 opacity-75'
              }`}
            >
              <span className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-label text-xs text-on-surface">
                  <input
                    type="checkbox"
                    checked={selection.projects}
                    onChange={(e) => setSelection((s) => ({ ...s, projects: e.target.checked }))}
                    className="rounded border-slate-300 text-primary focus:ring-primary"
                  />
                  Projects
                </span>
              </span>
              <span className="font-headline text-title-lg text-on-surface tabular-nums pl-5">
                {availableCounts.projects}
              </span>
              <span className="text-[11px] text-on-surface-variant pl-5">
                Milestones &amp; leads
              </span>
            </label>

            <label
              className={`rounded-xl border p-3 flex flex-col gap-1 cursor-pointer transition-colors ${
                selection.members
                  ? 'bg-primary/5 border-primary/35'
                  : 'bg-white/70 border-slate-200 opacity-75'
              }`}
            >
              <span className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-label text-xs text-on-surface">
                  <input
                    type="checkbox"
                    checked={selection.members}
                    onChange={(e) => setSelection((s) => ({ ...s, members: e.target.checked }))}
                    className="rounded border-slate-300 text-primary focus:ring-primary"
                  />
                  Members
                </span>
              </span>
              <span className="font-headline text-title-lg text-on-surface tabular-nums pl-5">
                {availableCounts.members}
              </span>
              <span className="text-[11px] text-on-surface-variant pl-5">
                Roles &amp; emails
              </span>
            </label>
          </div>
        </div>

        {/* Primary Download Buttons */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            disabled={nothingSelected}
            onClick={handleDownloadJson}
            className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-primary text-on-primary font-label text-label-md hover:bg-primary/90 disabled:opacity-45 disabled:cursor-not-allowed shadow-sm shadow-primary/20 transition-colors whitespace-nowrap"
          >
            <Icon name="data_object" className="text-[18px]" />
            <span>Download JSON Backup</span>
          </button>

          <button
            type="button"
            disabled={nothingSelected}
            onClick={() => handleDownloadCsv('all')}
            className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-white border border-primary/40 text-primary font-label text-label-md hover:bg-primary/5 disabled:opacity-45 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
          >
            <Icon name="table_view" className="text-[18px]" />
            <span>Download CSV Backup</span>
          </button>
        </div>

        {/* Individual Table CSV Exports */}
        <div className="flex flex-col gap-2 pt-1 border-t border-slate-200/80">
          <span className="text-xs text-on-surface-variant">
            Or download an individual spreadsheet table:
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={!selection.tasks}
              onClick={() => handleDownloadCsv('tasks')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-label text-on-surface hover:border-primary/40 disabled:opacity-40 transition-colors"
            >
              <Icon name="checklist" className="text-[15px] text-primary" />
              <span>Tasks CSV</span>
            </button>
            <button
              type="button"
              disabled={!selection.projects}
              onClick={() => handleDownloadCsv('projects')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-label text-on-surface hover:border-primary/40 disabled:opacity-40 transition-colors"
            >
              <Icon name="folder_open" className="text-[15px] text-primary" />
              <span>Projects CSV</span>
            </button>
            <button
              type="button"
              disabled={!selection.members}
              onClick={() => handleDownloadCsv('members')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-label text-on-surface hover:border-primary/40 disabled:opacity-40 transition-colors"
            >
              <Icon name="group" className="text-[15px] text-primary" />
              <span>Members CSV</span>
            </button>
          </div>
        </div>

        {/* Notices */}
        {statusMessage && (
          <div
            role="status"
            className="rounded-xl bg-success/10 border border-success/30 px-3.5 py-2.5 text-xs text-success font-medium flex items-center gap-2"
          >
            <Icon name="check_circle" className="text-[16px] shrink-0" />
            <span className="truncate">{statusMessage}</span>
          </div>
        )}

        {lockNotice && isLocked && (
          <div className="rounded-xl bg-primary/5 border border-primary/25 px-3.5 py-2 text-xs text-primary flex items-center gap-2">
            <Icon name="lock" className="text-[15px] shrink-0" />
            <span>This backup popup is locked. Click Close or Done to dismiss it.</span>
          </div>
        )}

        <footer className="flex items-center justify-between gap-3 pt-1">
          <span className="text-xs text-on-surface-variant">
            {isLocked ? 'Locked open until closed' : 'Click outside to close'}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200/80 text-on-surface font-label text-xs transition-colors"
          >
            Done
          </button>
        </footer>
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
};
