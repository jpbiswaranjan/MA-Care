import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Cloud,
  ExternalLink,
  FileSpreadsheet,
  RefreshCw,
  WifiOff,
} from 'lucide-react';
import {
  ActivityLogRecord,
  AppointmentRecord,
  ClinicSettings,
  DoctorProfile,
  LaboratoryRequest,
  PendingSyncOperation,
  SyncLogRecord,
} from '../../types/clinic';
import {
  MA_CARE_SHEET_TABS,
  buildAllTabPayloads,
  createClinicSpreadsheet,
  syncTabsToGoogleSheets,
} from '../../lib/googleSheets';
import { formatIstDateTime } from '../../lib/timeIst';
import { ConfirmModal } from './ConfirmModal';

interface AdminSyncTabProps {
  online: boolean;
  hasSheetsToken: boolean;
  settings: ClinicSettings;
  appointments: AppointmentRecord[];
  doctors: DoctorProfile[];
  labRequests: LaboratoryRequest[];
  activityLogs: ActivityLogRecord[];
  syncLogs: SyncLogRecord[];
  offlineQueue: PendingSyncOperation[];
  onSaveSettings: (next: ClinicSettings) => Promise<void>;
  onReconnectSheets: () => Promise<void>;
  onRetryOfflineQueue: () => Promise<void>;
  onResolveConflict: (op: PendingSyncOperation, choice: 'keep_local' | 'keep_server') => Promise<void>;
  onRecordSheetsLog: (details: string, status: SyncLogRecord['status']) => Promise<void>;
}

export const AdminSyncTab: React.FC<AdminSyncTabProps> = ({
  online,
  hasSheetsToken,
  settings,
  appointments,
  doctors,
  labRequests,
  activityLogs,
  syncLogs,
  offlineQueue,
  onSaveSettings,
  onReconnectSheets,
  onRetryOfflineQueue,
  onResolveConflict,
  onRecordSheetsLog,
}) => {
  const [sheetIdInput, setSheetIdInput] = useState(settings.googleSpreadsheetId || '');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: 'ok' | 'warn' | 'err'; text: string } | null>(null);
  const [confirmAction, setConfirmAction] = useState<'create' | 'sync' | null>(null);

  const conflicts = offlineQueue.filter((op) => op.status === 'Conflict');

  const handleSaveSheetId = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = sheetIdInput.trim();
    const url = cleaned ? `https://docs.google.com/spreadsheets/d/${cleaned}` : '';
    await onSaveSettings({
      ...settings,
      googleSpreadsheetId: cleaned,
      googleSpreadsheetUrl: url,
    });
    setFeedback({ tone: 'ok', text: 'Connected Spreadsheet ID saved.' });
  };

  const executeConfirmedSheetsAction = async () => {
    const action = confirmAction;
    if (!action) return;
    setBusy(true);
    setFeedback(null);
    try {
      if (action === 'create') {
        const created = await createClinicSpreadsheet('Ma Care Clinic Management Backup');
        if (!created.ok || !created.spreadsheetId) {
          setFeedback({
            tone: created.needsReauth ? 'warn' : 'err',
            text: created.error || 'Could not create spreadsheet.',
          });
          await onRecordSheetsLog(created.error || 'Create spreadsheet failed', created.status);
          return;
        }
        setSheetIdInput(created.spreadsheetId);
        await onSaveSettings({
          ...settings,
          googleSpreadsheetId: created.spreadsheetId,
          googleSpreadsheetUrl:
            created.spreadsheetUrl ||
            `https://docs.google.com/spreadsheets/d/${created.spreadsheetId}`,
        });
        setFeedback({
          tone: 'ok',
          text: `Created new spreadsheet with all 8 Ma Care tabs (${created.spreadsheetId}).`,
        });
        await onRecordSheetsLog(`Created spreadsheet ${created.spreadsheetId}`, 'Synced');
      } else {
        const targetId = sheetIdInput.trim() || settings.googleSpreadsheetId;
        const payloads = buildAllTabPayloads({
          appointments,
          doctors,
          labRequests,
          activityLogs,
          syncLogs,
        });
        const res = await syncTabsToGoogleSheets(targetId, payloads);
        if (!res.ok) {
          setFeedback({
            tone: res.needsReauth ? 'warn' : 'err',
            text: res.error || 'Sync failed.',
          });
          await onRecordSheetsLog(res.error || 'Sheets sync failed', res.status);
          return;
        }
        await onSaveSettings({
          ...settings,
          googleSpreadsheetId: targetId,
          googleSpreadsheetUrl:
            settings.googleSpreadsheetUrl ||
            `https://docs.google.com/spreadsheets/d/${targetId}`,
          lastSheetsSyncAt: new Date().toISOString(),
        });
        const msg = `Synced all 8 tabs cleanly (${res.updatedRows || 0} updated, ${res.appendedRows || 0} appended).`;
        setFeedback({ tone: 'ok', text: msg });
        await onRecordSheetsLog(msg, 'Synced');
      }
    } finally {
      setBusy(false);
      setConfirmAction(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Connection Status Banner */}
      <div className="card-soft-depth flex flex-col gap-4 rounded-2xl bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          {online ? (
            <Cloud className="mt-0.5 h-5 w-5 text-emerald-600" />
          ) : (
            <WifiOff className="mt-0.5 h-5 w-5 text-rose-600" />
          )}
          <div>
            <p className="font-display text-base font-semibold text-[var(--color-ink)]">
              {online ? 'Online' : 'Offline — Local Queue Active'}
            </p>
            <p className="text-xs text-[var(--color-ink-muted)]">
              Google Sheets session:{' '}
              <strong className={hasSheetsToken ? 'text-emerald-700' : 'text-amber-800'}>
                {hasSheetsToken ? 'Authorized in memory' : 'Needs Google re-auth'}
              </strong>
              {settings.lastSheetsSyncAt
                ? ` · Last sync: ${formatIstDateTime(settings.lastSheetsSyncAt)}`
                : ''}
            </p>
          </div>
        </div>
        {!hasSheetsToken && (
          <button
            type="button"
            onClick={onReconnectSheets}
            className="btn-tactile-secondary inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 rounded-xl px-4 text-xs font-semibold"
          >
            <FileSpreadsheet className="h-4 w-4 text-[var(--color-teal-primary)]" />
            Reconnect Google Sheets
          </button>
        )}
      </div>

      {feedback && (
        <div
          className={`rounded-xl border px-4 py-3 text-xs font-medium ${
            feedback.tone === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : feedback.tone === 'warn'
                ? 'border-amber-200 bg-amber-50 text-amber-950'
                : 'border-rose-200 bg-rose-50 text-rose-900'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Spreadsheet Connection & Sync */}
      <div className="card-soft-depth rounded-2xl bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-lg font-semibold text-[var(--color-ink)]">
              Google Sheets Backup (8 Tabs)
            </h3>
            <p className="mt-0.5 text-xs text-[var(--color-ink-muted)]">
              Uses idempotent Column-A matching so retries update existing rows without creating duplicates.
            </p>
          </div>
          {settings.googleSpreadsheetUrl && (
            <a
              href={settings.googleSpreadsheetUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--color-teal-primary)] hover:underline"
            >
              Open Spreadsheet
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          )}
        </div>

        <div className="mt-3 flex flex-wrap gap-1.5">
          {MA_CARE_SHEET_TABS.map((tab) => (
            <span
              key={tab}
              className="rounded-md border border-[var(--color-border-hairline)] bg-[var(--color-canvas)] px-2.5 py-1 text-[11px] font-medium text-[var(--color-ink)]"
            >
              {tab}
            </span>
          ))}
        </div>

        <form onSubmit={handleSaveSheetId} className="mt-4 flex flex-wrap gap-2">
          <input
            type="text"
            value={sheetIdInput}
            onChange={(e) => setSheetIdInput(e.target.value)}
            placeholder="Paste existing Google Spreadsheet ID…"
            className="min-h-[42px] flex-1 min-w-[220px] rounded-xl border border-[var(--color-border-hairline)] px-3 font-mono text-xs"
          />
          <button
            type="submit"
            className="btn-tactile-secondary min-h-[42px] rounded-xl px-4 text-xs font-semibold"
          >
            Save ID
          </button>
        </form>

        <div className="mt-4 flex flex-wrap gap-2.5">
          <button
            type="button"
            disabled={busy}
            onClick={() => setConfirmAction('create')}
            className="btn-tactile-secondary inline-flex min-h-[42px] items-center gap-1.5 rounded-xl px-4 text-xs font-semibold disabled:opacity-60"
          >
            <FileSpreadsheet className="h-4 w-4 text-[var(--color-teal-primary)]" />
            Create New Spreadsheet
          </button>
          <button
            type="button"
            disabled={busy || !sheetIdInput.trim()}
            onClick={() => setConfirmAction('sync')}
            className="btn-tactile-primary inline-flex min-h-[42px] items-center gap-1.5 rounded-xl px-5 text-xs font-semibold disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${busy ? 'animate-spin' : ''}`} />
            Sync All 8 Tabs Now
          </button>
        </div>
      </div>

      {/* Conflict Resolution Panel */}
      {conflicts.length > 0 && (
        <div className="card-soft-depth rounded-2xl border-2 border-amber-300 bg-amber-50/60 p-5">
          <h4 className="flex items-center gap-2 font-display text-base font-semibold text-amber-950">
            <AlertTriangle className="h-5 w-5 text-amber-700" />
            Sync Conflicts Requiring Review ({conflicts.length})
          </h4>
          <div className="mt-3 space-y-3">
            {conflicts.map((op) => (
              <div
                key={op.operationId}
                className="rounded-xl border border-amber-200 bg-white p-4"
              >
                <p className="text-xs font-semibold text-[var(--color-ink)]">
                  {op.entityType.toUpperCase()} · {op.entityId}
                </p>
                <p className="mt-0.5 text-[11px] text-amber-900">{op.lastError}</p>
                <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="rounded-lg bg-[var(--color-canvas)] p-3">
                    <p className="text-[10px] font-bold uppercase text-[var(--color-ink-muted)]">
                      Local Offline Change
                    </p>
                    <pre className="mt-1 overflow-x-auto font-mono text-[11px] text-[var(--color-ink)]">
                      {JSON.stringify(op.payload, null, 2)}
                    </pre>
                  </div>
                  <div className="rounded-lg bg-[var(--color-canvas)] p-3">
                    <p className="text-[10px] font-bold uppercase text-[var(--color-ink-muted)]">
                      Current Server Record
                    </p>
                    <pre className="mt-1 overflow-x-auto font-mono text-[11px] text-[var(--color-ink)]">
                      {JSON.stringify(op.remoteSnapshot || {}, null, 2)}
                    </pre>
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => onResolveConflict(op, 'keep_server')}
                    className="btn-tactile-secondary min-h-[36px] rounded-lg px-3 text-xs font-semibold"
                  >
                    Keep Server Version
                  </button>
                  <button
                    type="button"
                    onClick={() => onResolveConflict(op, 'keep_local')}
                    className="btn-tactile-primary min-h-[36px] rounded-lg px-3 text-xs font-semibold"
                  >
                    Apply Local Change
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Pending Offline Queue */}
      <div className="card-soft-depth rounded-2xl bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="font-display text-base font-semibold text-[var(--color-ink)]">
              Offline Queue ({offlineQueue.length})
            </h4>
            <p className="text-xs text-[var(--color-ink-muted)]">
              Operations queued during connectivity drops auto-retry when back online.
            </p>
          </div>
          {offlineQueue.length > 0 && (
            <button
              type="button"
              disabled={!online}
              onClick={onRetryOfflineQueue}
              className="btn-tactile-secondary inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold disabled:opacity-50"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Retry Queue Now
            </button>
          )}
        </div>
        {offlineQueue.length === 0 ? (
          <p className="mt-3 inline-flex items-center gap-1.5 text-xs text-emerald-700">
            <CheckCircle2 className="h-4 w-4" />
            All local operations are synced.
          </p>
        ) : (
          <ul className="mt-3 space-y-2">
            {offlineQueue.map((op) => (
              <li
                key={op.operationId}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--color-border-hairline)] bg-[var(--color-canvas)] px-3.5 py-2.5 text-xs"
              >
                <div>
                  <span className="font-semibold text-[var(--color-ink)]">
                    {op.action}
                  </span>{' '}
                  <span className="font-mono text-[var(--color-ink-muted)]">
                    {op.entityId}
                  </span>
                  {op.lastError && (
                    <p className="mt-0.5 text-[11px] text-amber-800">{op.lastError}</p>
                  )}
                </div>
                <span className="rounded-md bg-white px-2 py-0.5 text-[11px] font-semibold">
                  {op.status}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Sync Logs */}
      <div className="card-soft-depth overflow-hidden rounded-2xl bg-white">
        <div className="border-b border-[var(--color-border-hairline)] px-5 py-3.5">
          <h4 className="font-display text-base font-semibold text-[var(--color-ink)]">
            Recent Sync Logs
          </h4>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-xs">
            <thead className="bg-[var(--color-canvas)] text-[11px] uppercase text-[var(--color-ink-muted)]">
              <tr>
                <th className="px-4 py-2.5">Timestamp (IST)</th>
                <th className="px-3 py-2.5">Target</th>
                <th className="px-3 py-2.5">Type</th>
                <th className="px-3 py-2.5">Status</th>
                <th className="px-4 py-2.5">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--color-border-hairline)]">
              {syncLogs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-6 text-center text-[var(--color-ink-muted)]">
                    No sync events recorded yet.
                  </td>
                </tr>
              ) : (
                syncLogs.slice(0, 25).map((log) => (
                  <tr key={log.id}>
                    <td className="px-4 py-2.5 text-[var(--color-ink-muted)]">
                      {formatIstDateTime(log.timestampIso || log.createdAtMs)}
                    </td>
                    <td className="px-3 py-2.5 font-medium">{log.target}</td>
                    <td className="px-3 py-2.5">{log.recordType}</td>
                    <td className="px-3 py-2.5 font-semibold">{log.status}</td>
                    <td className="px-4 py-2.5 text-[var(--color-ink-muted)]">
                      {log.details || '—'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <ConfirmModal
        open={Boolean(confirmAction)}
        title={
          confirmAction === 'create'
            ? 'Create new Ma Care spreadsheet?'
            : 'Sync all 8 tabs to Google Sheets?'
        }
        description={
          confirmAction === 'create'
            ? 'This will create a new Google Sheet in your signed-in Google Drive with all 8 Ma Care clinic tabs initialized in IST.'
            : `This will upsert the latest patients, appointments, tokens, doctors, schedules, lab requests, activity logs, and sync logs into Spreadsheet ID "${sheetIdInput.trim()}".`
        }
        confirmLabel={confirmAction === 'create' ? 'Create Spreadsheet' : 'Sync Now'}
        busy={busy}
        onConfirm={executeConfirmedSheetsAction}
        onCancel={() => setConfirmAction(null)}
      />
    </div>
  );
};
