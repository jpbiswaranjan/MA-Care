import React, { useMemo, useState } from 'react';
import { BarChart3, Filter } from 'lucide-react';
import {
  AppointmentRecord,
  AppointmentStatus,
  DoctorProfile,
  PendingSyncOperation,
  SyncLogRecord,
} from '../../types/clinic';
import { getBookingType, parseTimeSlotToMinutes } from '../../lib/queueEngine';
import { getIstTodayIso } from '../../lib/timeIst';

interface AdminReportsTabProps {
  appointments: AppointmentRecord[];
  doctors: DoctorProfile[];
  offlineQueue: PendingSyncOperation[];
  syncLogs: SyncLogRecord[];
}

export const AdminReportsTab: React.FC<AdminReportsTabProps> = ({
  appointments,
  doctors,
  offlineQueue,
  syncLogs,
}) => {
  const todayIso = getIstTodayIso();
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [typeFilter, setTypeFilter] = useState<'ALL' | 'ONLINE' | 'OFFLINE'>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | 'DOCTOR' | 'LAB'>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | AppointmentStatus>('ALL');
  const [doctorFilter, setDoctorFilter] = useState('all');

  const stats = useMemo(() => {
    const totalOnline = appointments.filter((a) => getBookingType(a) === 'ONLINE').length;
    const pendingApprovals = appointments.filter(
      (a) => a.status === AppointmentStatus.PENDING_APPROVAL,
    ).length;
    const confirmedOnline = appointments.filter(
      (a) =>
        getBookingType(a) === 'ONLINE' &&
        (a.status === AppointmentStatus.CONFIRMED ||
          a.status === AppointmentStatus.CHECKED_IN ||
          a.status === AppointmentStatus.COMPLETED),
    ).length;
    const confirmedOffline = appointments.filter(
      (a) =>
        getBookingType(a) === 'OFFLINE' &&
        (a.status === AppointmentStatus.CONFIRMED ||
          a.status === AppointmentStatus.CHECKED_IN ||
          a.status === AppointmentStatus.COMPLETED),
    ).length;
    const todayTotal = appointments.filter((a) => a.date === todayIso).length;
    const completed = appointments.filter(
      (a) => a.status === AppointmentStatus.COMPLETED,
    ).length;
    const denied = appointments.filter((a) => a.status === AppointmentStatus.DENIED).length;
    const cancelled = appointments.filter(
      (a) => a.status === AppointmentStatus.CANCELLED,
    ).length;
    const pendingSync = offlineQueue.filter(
      (o) => o.status === 'Pending Sync',
    ).length;
    const failedSync =
      offlineQueue.filter((o) => o.status === 'Sync Failed' || o.status === 'Conflict').length +
      syncLogs.filter((l) => l.status === 'Sync Failed').length;

    return {
      totalOnline,
      pendingApprovals,
      confirmedOnline,
      confirmedOffline,
      todayTotal,
      completed,
      denied,
      cancelled,
      pendingSync,
      failedSync,
    };
  }, [appointments, offlineQueue, syncLogs, todayIso]);

  const filteredRows = useMemo(() => {
    return appointments
      .filter((a) => (!fromDate || a.date >= fromDate))
      .filter((a) => (!toDate || a.date <= toDate))
      .filter((a) => categoryFilter === 'ALL' || (a.bookingCategory || 'DOCTOR') === categoryFilter)
      .filter((a) => typeFilter === 'ALL' || getBookingType(a) === typeFilter)
      .filter((a) => statusFilter === 'ALL' || a.status === statusFilter)
      .filter((a) => doctorFilter === 'all' || a.doctorId === doctorFilter)
      .sort((a, b) => {
        if (a.date !== b.date) return b.date.localeCompare(a.date);
        return parseTimeSlotToMinutes(a.timeSlot) - parseTimeSlotToMinutes(b.timeSlot);
      });
  }, [appointments, fromDate, toDate, categoryFilter, typeFilter, statusFilter, doctorFilter]);

  const kpis = [
    { label: 'Total Online Requests', value: stats.totalOnline, tone: 'bg-sky-50 text-sky-900 border-sky-200' },
    { label: 'Pending Approvals', value: stats.pendingApprovals, tone: 'bg-amber-50 text-amber-900 border-amber-200' },
    { label: 'Confirmed Online', value: stats.confirmedOnline, tone: 'bg-emerald-50 text-emerald-900 border-emerald-200' },
    { label: 'Confirmed Offline', value: stats.confirmedOffline, tone: 'bg-teal-50 text-teal-900 border-teal-200' },
    { label: "Today's Appointments", value: stats.todayTotal, tone: 'bg-white text-[var(--color-ink)] border-[var(--color-border-hairline)]' },
    { label: 'Completed', value: stats.completed, tone: 'bg-white text-[var(--color-ink)] border-[var(--color-border-hairline)]' },
    { label: 'Denied Requests', value: stats.denied, tone: 'bg-rose-50 text-rose-900 border-rose-200' },
    { label: 'Cancelled', value: stats.cancelled, tone: 'bg-slate-50 text-slate-800 border-slate-200' },
    { label: 'Pending Sync', value: stats.pendingSync, tone: 'bg-amber-50/70 text-amber-900 border-amber-200' },
    { label: 'Failed Sync / Alerts', value: stats.failedSync, tone: stats.failedSync > 0 ? 'bg-red-50 text-red-900 border-red-200' : 'bg-white text-[var(--color-ink)] border-[var(--color-border-hairline)]' },
  ];

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-[var(--color-border-hairline)] bg-white p-4 sm:p-5">
        <div className="flex items-center gap-2">
          <BarChart3 className="h-5 w-5 text-[var(--color-teal-primary)]" />
          <div>
            <h2 className="font-display text-lg font-semibold text-[var(--color-ink)]">
              Daily History &amp; Reports
            </h2>
            <p className="text-xs text-[var(--color-ink-muted)]">
              Operational figures derived from stored MA Care Polyclinic records (up to 120 most recent appointments).
            </p>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {kpis.map((item) => (
            <div
              key={item.label}
              className={`rounded-xl border p-3 ${item.tone}`}
            >
              <p className="text-[11px] font-medium opacity-80">{item.label}</p>
              <p className="mt-1 font-display text-2xl font-bold tabular-nums">
                {item.value}
              </p>
            </div>
          ))}
        </div>
      </div>

      {/* Filters */}
      <div className="rounded-2xl border border-[var(--color-border-hairline)] bg-white p-4 sm:p-5">
        <div className="flex items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2">
            <Filter className="h-4 w-4 text-[var(--color-teal-primary)]" />
            <h3 className="font-display text-sm font-semibold text-[var(--color-ink)]">
              Appointment History ({filteredRows.length} records)
            </h3>
          </div>
          {(fromDate || toDate || typeFilter !== 'ALL' || statusFilter !== 'ALL' || doctorFilter !== 'all') && (
            <button
              type="button"
              onClick={() => {
                setFromDate('');
                setToDate('');
                setTypeFilter('ALL');
                setStatusFilter('ALL');
                setDoctorFilter('all');
              }}
              className="text-xs font-semibold text-[var(--color-teal-primary)] hover:underline"
            >
              Clear Filters
            </button>
          )}
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <input
            type="date"
            aria-label="From date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className="rounded-xl border border-[var(--color-border-hairline)] bg-[var(--color-canvas)] px-3 py-2 text-xs"
          />
          <input
            type="date"
            aria-label="To date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className="rounded-xl border border-[var(--color-border-hairline)] bg-[var(--color-canvas)] px-3 py-2 text-xs"
          />
          <select
            aria-label="Category filter"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as 'ALL' | 'DOCTOR' | 'LAB')}
            className="rounded-xl border border-[var(--color-border-hairline)] bg-[var(--color-canvas)] px-3 py-2 text-xs"
          >
            <option value="ALL">All Categories</option>
            <option value="DOCTOR">Doctor Appointment</option>
            <option value="LAB">Laboratory &amp; Diagnostic</option>
          </select>
          <select
            aria-label="Booking type filter"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as 'ALL' | 'ONLINE' | 'OFFLINE')}
            className="rounded-xl border border-[var(--color-border-hairline)] bg-[var(--color-canvas)] px-3 py-2 text-xs"
          >
            <option value="ALL">All Types (Online &amp; Offline)</option>
            <option value="ONLINE">ONLINE Only</option>
            <option value="OFFLINE">OFFLINE Only</option>
          </select>
          <select
            aria-label="Status filter"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'ALL' | AppointmentStatus)}
            className="rounded-xl border border-[var(--color-border-hairline)] bg-[var(--color-canvas)] px-3 py-2 text-xs"
          >
            <option value="ALL">All Statuses</option>
            {Object.values(AppointmentStatus).map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>
          <select
            aria-label="Doctor filter"
            value={doctorFilter}
            onChange={(e) => setDoctorFilter(e.target.value)}
            className="rounded-xl border border-[var(--color-border-hairline)] bg-[var(--color-canvas)] px-3 py-2 text-xs"
          >
            <option value="all">All Doctors</option>
            {doctors.map((d) => (
              <option key={d.id} value={d.id}>
                {d.fullName}
              </option>
            ))}
          </select>
        </div>

        <div className="mt-4 overflow-x-auto">
          {filteredRows.length === 0 ? (
            <p className="py-10 text-center text-xs text-[var(--color-ink-muted)]">
              No appointment history matches the selected filters.
            </p>
          ) : (
            <table className="w-full min-w-[780px] text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--color-border-hairline)] text-[var(--color-ink-muted)]">
                  <th className="py-2.5 pr-3 font-medium">Date &amp; Slot</th>
                  <th className="py-2.5 pr-3 font-medium">Type</th>
                  <th className="py-2.5 pr-3 font-medium">Appt No. / Ref</th>
                  <th className="py-2.5 pr-3 font-medium">Token</th>
                  <th className="py-2.5 pr-3 font-medium">Patient</th>
                  <th className="py-2.5 pr-3 font-medium">Doctor / Test</th>
                  <th className="py-2.5 pr-3 font-medium">Status</th>
                  <th className="py-2.5 pr-3 font-medium">Msg Status</th>
                  <th className="py-2.5 font-medium">Reviewed By</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border-hairline)]">
                {filteredRows.map((a) => {
                  const type = getBookingType(a);
                  return (
                    <tr key={a.referenceId}>
                      <td className="py-2.5 pr-3 whitespace-nowrap">
                        <div className="font-medium">{a.date}</div>
                        <div className="font-mono text-[11px] text-[var(--color-ink-muted)]">
                          {a.timeSlot}
                        </div>
                      </td>
                      <td className="py-2.5 pr-3">
                        <span
                          className={`inline-flex rounded-md px-2 py-0.5 text-[10px] font-semibold ${
                            type === 'ONLINE'
                              ? 'bg-sky-50 text-sky-800 border border-sky-200'
                              : 'bg-teal-50 text-teal-800 border border-teal-200'
                          }`}
                        >
                          {type}
                        </span>
                      </td>
                      <td className="py-2.5 pr-3 font-mono">
                        <div className="font-semibold">{a.appointmentNumber || '—'}</div>
                        <div className="text-[10px] text-[var(--color-ink-muted)]">
                          {a.referenceId}
                        </div>
                      </td>
                      <td className="py-2.5 pr-3 font-mono font-semibold text-[var(--color-teal-primary)]">
                        {a.tokenDisplay || '—'}
                      </td>
                      <td className="py-2.5 pr-3">
                        <div className="font-medium">{a.patientName}</div>
                        <div className="text-[11px] text-[var(--color-ink-muted)]">
                          {a.mobileNumber}
                        </div>
                      </td>
                      <td className="py-2.5 pr-3">
                        {a.bookingCategory === 'LAB'
                          ? `${a.testName || a.doctorName} (Lab)`
                          : a.doctorName}
                      </td>
                      <td className="py-2.5 pr-3 font-semibold">{a.status}</td>
                      <td className="py-2.5 pr-3 font-mono text-[10px] text-[var(--color-ink-muted)]">
                        {a.confirmationMessageStatus || 'NOT SENT'}
                      </td>
                      <td className="py-2.5 text-[var(--color-ink-muted)]">
                        {a.decidedBy || a.updatedBy || '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
};
