import React, { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { ActivityLogRecord } from '../../types/clinic';
import { formatIstDateTime } from '../../lib/timeIst';

interface AdminLogsTabProps {
  logs: ActivityLogRecord[];
}

export const AdminLogsTab: React.FC<AdminLogsTabProps> = ({ logs }) => {
  const [search, setSearch] = useState('');
  const [entityFilter, setEntityFilter] = useState('all');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return logs.filter((log) => {
      if (entityFilter !== 'all' && log.entityType !== entityFilter) return false;
      if (q) {
        return (
          log.summary.toLowerCase().includes(q) ||
          log.action.toLowerCase().includes(q) ||
          log.actorEmail.toLowerCase().includes(q) ||
          log.entityId.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [logs, search, entityFilter]);

  return (
    <div className="space-y-4">
      <div className="admin-glass-surface flex flex-col gap-3 rounded-2xl p-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-display text-lg font-semibold text-slate-100">
            Audit Logs (Super Admin Only)
          </h2>
          <p className="text-xs text-slate-400">
            Immutable operational record of appointments, laboratory updates, staff access changes, and Website Editor publishes.
          </p>
        </div>
      </div>

      <div className="admin-glass-surface flex flex-wrap items-center gap-3 rounded-2xl p-4">
        <div className="relative min-w-[200px] max-w-md flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search logs by actor, action, or record ID…"
            className="admin-dark-input min-h-[40px] w-full rounded-xl pl-9 pr-3 text-xs sm:text-sm"
          />
        </div>
        <select
          value={entityFilter}
          onChange={(e) => setEntityFilter(e.target.value)}
          aria-label="Filter log entity type"
          className="admin-dark-input min-h-[40px] rounded-xl px-3 text-xs font-medium"
        >
          <option value="all">All Modules</option>
          <option value="appointment">Appointments</option>
          <option value="lab">Laboratory</option>
          <option value="doctor">Doctors</option>
          <option value="gallery">Gallery</option>
          <option value="staff">Staff</option>
          <option value="settings">Settings &amp; Website</option>
        </select>
      </div>

      <div className="admin-glass-surface overflow-hidden rounded-2xl">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] text-left text-xs">
            <thead className="bg-[var(--color-canvas)] text-[11px] uppercase tracking-wider text-[var(--color-ink-muted)]">
              <tr>
                <th className="px-4 py-3 font-semibold">Timestamp (IST)</th>
                <th className="px-3 py-3 font-semibold">Actor</th>
                <th className="px-3 py-3 font-semibold">Action & Summary</th>
                <th className="px-4 py-3 font-semibold">Change</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--color-border-hairline)]">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-6 py-10 text-center text-sm text-[var(--color-ink-muted)]">
                    No activity logs match your filter.
                  </td>
                </tr>
              ) : (
                filtered.map((log) => (
                  <tr key={log.id} className="hover:bg-[var(--color-canvas)]/60">
                    <td className="px-4 py-3 text-[var(--color-ink-muted)] whitespace-nowrap">
                      {formatIstDateTime(log.timestampIso || log.createdAtMs)}
                    </td>
                    <td className="px-3 py-3">
                      <p className="font-mono text-[11px] font-medium text-[var(--color-ink)]">
                        {log.actorEmail}
                      </p>
                      <p className="text-[10px] uppercase text-[var(--color-ink-muted)]">
                        {log.actorRole || 'staff'}
                      </p>
                    </td>
                    <td className="px-3 py-3">
                      <p className="font-semibold text-[var(--color-ink)]">
                        {log.action}
                      </p>
                      <p className="text-[11px] text-[var(--color-ink-muted)]">
                        {log.summary}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-[11px]">
                      {log.previousValue || log.newValue ? (
                        <span className="font-mono text-[var(--color-ink-muted)]">
                          {log.previousValue || '—'} →{' '}
                          <strong className="text-[var(--color-ink)]">
                            {log.newValue || '—'}
                          </strong>
                        </span>
                      ) : (
                        '—'
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
