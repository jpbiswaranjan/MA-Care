import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Hash,
  Play,
  Search,
  UserCheck,
  UserX,
  XCircle,
} from 'lucide-react';
import {
  AppointmentRecord,
  AppointmentStatus,
  DoctorProfile,
} from '../../types/clinic';
import { computeCombinedQueue, getBookingType } from '../../lib/queueEngine';
import { getIstTodayIso } from '../../lib/timeIst';

interface AdminQueueTabProps {
  appointments: AppointmentRecord[];
  doctors: DoctorProfile[];
  onUpdateStatus: (apt: AppointmentRecord, newStatus: AppointmentStatus) => Promise<void>;
  onNavigatePending?: () => void;
}

const STATUS_STYLE: Record<string, string> = {
  Booked: 'border-slate-200 bg-slate-50 text-slate-800',
  Confirmed: 'border-teal-200 bg-teal-50 text-teal-800',
  'Checked In': 'border-sky-200 bg-sky-50 text-sky-800',
  Waiting: 'border-amber-200 bg-amber-50 text-amber-900',
  'In Consultation': 'border-purple-200 bg-purple-50 text-purple-900',
  Completed: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  Cancelled: 'border-rose-200 bg-rose-50 text-rose-800',
  'No Show': 'border-zinc-200 bg-zinc-100 text-zinc-700',
};

export const AdminQueueTab: React.FC<AdminQueueTabProps> = ({
  appointments,
  doctors,
  onUpdateStatus,
  onNavigatePending,
}) => {
  const [selectedDate, setSelectedDate] = useState(getIstTodayIso());
  const [viewMode, setViewMode] = useState<'clinic' | 'doctor'>('clinic');
  const [selectedDoctorId, setSelectedDoctorId] = useState<string>('all');
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | 'DOCTOR' | 'LAB'>('ALL');
  const [typeFilter, setTypeFilter] = useState<'ALL' | 'ONLINE' | 'OFFLINE'>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | AppointmentStatus>('ALL');
  const [search, setSearch] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  const pendingForDate = useMemo(
    () =>
      appointments.filter(
        (a) =>
          a.date === selectedDate &&
          a.status === AppointmentStatus.PENDING_APPROVAL,
      ).length,
    [appointments, selectedDate],
  );

  // Combined chronological confirmed queue (ONLINE + OFFLINE sorted by scheduled date + time)
  const fullCombinedQueue = useMemo(
    () =>
      computeCombinedQueue(appointments, {
        date: selectedDate,
        doctorId: viewMode === 'doctor' ? selectedDoctorId : 'all',
      }).confirmed,
    [appointments, selectedDate, viewMode, selectedDoctorId],
  );

  const dayQueue = useMemo(() => {
    const q = search.trim().toLowerCase();
    return fullCombinedQueue.filter((a) => {
      if (categoryFilter !== 'ALL' && (a.bookingCategory || 'DOCTOR') !== categoryFilter) return false;
      if (typeFilter !== 'ALL' && getBookingType(a) !== typeFilter) return false;
      if (statusFilter !== 'ALL' && a.status !== statusFilter) return false;
      if (q) {
        return (
          a.patientName.toLowerCase().includes(q) ||
          a.tokenDisplay.toLowerCase().includes(q) ||
          (a.appointmentNumber || '').toLowerCase().includes(q) ||
          a.referenceId.toLowerCase().includes(q) ||
          (a.testName || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [fullCombinedQueue, categoryFilter, typeFilter, statusFilter, search]);

  const activeNow = fullCombinedQueue.find(
    (a) => a.status === AppointmentStatus.IN_CONSULTATION,
  );
  const nextWaiting = fullCombinedQueue.find(
    (a) =>
      a.status === AppointmentStatus.WAITING ||
      a.status === AppointmentStatus.CHECKED_IN ||
      a.status === AppointmentStatus.BOOKED ||
      a.status === AppointmentStatus.CONFIRMED,
  );

  const handleAction = async (apt: AppointmentRecord, next: AppointmentStatus) => {
    setBusyId(apt.referenceId);
    try {
      await onUpdateStatus(apt, next);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Provisional Pending Notice (Kept Separate From Official Queue) */}
      {pendingForDate > 0 && (
        <div className="flex flex-col gap-2 rounded-2xl border border-amber-200 bg-amber-50/90 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs font-medium text-amber-900">
            <strong>{pendingForDate}</strong> pending online request{pendingForDate === 1 ? '' : 's'} for{' '}
            <span className="font-mono">{selectedDate}</span> are held outside the confirmed queue until approved.
          </p>
          {onNavigatePending && (
            <button
              type="button"
              onClick={onNavigatePending}
              className="w-fit rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700"
            >
              Review Pending
            </button>
          )}
        </div>
      )}

      {/* Queue Controls */}
      <div className="card-soft-depth rounded-2xl bg-white p-4 sm:p-5 space-y-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl bg-[var(--color-surface-muted)] p-1">
              <button
                type="button"
                onClick={() => setViewMode('clinic')}
                className={`min-h-[36px] rounded-lg px-3.5 text-xs font-semibold transition ${
                  viewMode === 'clinic'
                    ? 'bg-white text-[var(--color-ink)] shadow-sm'
                    : 'text-[var(--color-ink-muted)]'
                }`}
              >
                Combined Clinic Queue
              </button>
              <button
                type="button"
                onClick={() => setViewMode('doctor')}
                className={`min-h-[36px] rounded-lg px-3.5 text-xs font-semibold transition ${
                  viewMode === 'doctor'
                    ? 'bg-white text-[var(--color-ink)] shadow-sm'
                    : 'text-[var(--color-ink-muted)]'
                }`}
              >
                Doctor-Wise Queue
              </button>
            </div>

            {viewMode === 'doctor' && (
              <select
                value={selectedDoctorId}
                onChange={(e) => setSelectedDoctorId(e.target.value)}
                className="min-h-[40px] rounded-xl border border-[var(--color-border-hairline)] bg-white px-3 text-xs font-medium text-[var(--color-ink)]"
                aria-label="Filter queue by doctor"
              >
                <option value="all">All Doctors</option>
                {doctors.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.fullName}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="flex items-center gap-2">
            <label
              htmlFor="queue-date-picker"
              className="text-xs font-medium text-[var(--color-ink-muted)]"
            >
              Queue Date
            </label>
            <input
              id="queue-date-picker"
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="min-h-[40px] rounded-xl border border-[var(--color-border-hairline)] bg-white px-3 font-mono text-xs text-[var(--color-ink)]"
            />
          </div>
        </div>

        <div className="grid gap-2.5 sm:grid-cols-4">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--color-ink-muted)]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, ON/OFF #, token…"
              className="min-h-[38px] w-full rounded-xl border border-[var(--color-border-hairline)] bg-[var(--color-canvas)] pl-8 pr-3 text-xs"
            />
          </div>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as 'ALL' | 'DOCTOR' | 'LAB')}
            aria-label="Filter queue by category"
            className="min-h-[38px] rounded-xl border border-[var(--color-border-hairline)] bg-white px-3 text-xs"
          >
            <option value="ALL">All Categories</option>
            <option value="DOCTOR">Doctor Appointment</option>
            <option value="LAB">Laboratory &amp; Diagnostic</option>
          </select>
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as 'ALL' | 'ONLINE' | 'OFFLINE')}
            aria-label="Filter queue by booking type"
            className="min-h-[38px] rounded-xl border border-[var(--color-border-hairline)] bg-white px-3 text-xs"
          >
            <option value="ALL">All Types (ONLINE &amp; OFFLINE)</option>
            <option value="ONLINE">ONLINE Only</option>
            <option value="OFFLINE">OFFLINE Only</option>
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'ALL' | AppointmentStatus)}
            aria-label="Filter queue by status"
            className="min-h-[38px] rounded-xl border border-[var(--color-border-hairline)] bg-white px-3 text-xs"
          >
            <option value="ALL">All Queue Statuses</option>
            <option value={AppointmentStatus.CONFIRMED}>Confirmed</option>
            <option value={AppointmentStatus.CHECKED_IN}>Checked In</option>
            <option value={AppointmentStatus.WAITING}>Waiting</option>
            <option value={AppointmentStatus.IN_CONSULTATION}>In Consultation</option>
            <option value={AppointmentStatus.COMPLETED}>Completed</option>
            <option value={AppointmentStatus.NO_SHOW}>No Show</option>
          </select>
        </div>
        <p className="text-[11px] text-[var(--color-ink-muted)]">
          Ordered chronologically by <strong>scheduled appointment date &amp; time slot</strong> (tie-breaker: confirmation timestamp, then reference ID).
        </p>
      </div>

      {/* Now Serving / Next Highlight */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="card-soft-depth rounded-2xl bg-gradient-to-br from-[#0b6b64] to-[#084c47] p-5 text-white">
          <p className="text-xs font-medium uppercase tracking-wider text-white/75">
            In Consultation Now
          </p>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <span className="font-mono text-4xl font-bold tabular-nums">
              {activeNow ? activeNow.tokenDisplay : '—'}
            </span>
            <span className="truncate text-sm font-medium text-white/90">
              {activeNow ? activeNow.patientName : 'No patient in room'}
            </span>
          </div>
          {activeNow && (
            <p className="mt-1 text-xs text-white/75">
              {activeNow.appointmentNumber ? `${activeNow.appointmentNumber} · ` : ''}
              {activeNow.doctorName} · {activeNow.timeSlot}
            </p>
          )}
        </div>

        <div className="card-soft-depth rounded-2xl bg-white p-5">
          <p className="text-xs font-medium uppercase tracking-wider text-[var(--color-ink-muted)]">
            Next in Chronological Queue
          </p>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <span className="font-mono text-4xl font-bold tabular-nums text-[var(--color-ink)]">
              {nextWaiting ? nextWaiting.tokenDisplay : '—'}
            </span>
            <span className="truncate text-sm font-medium text-[var(--color-ink)]">
              {nextWaiting ? nextWaiting.patientName : 'Queue cleared'}
            </span>
          </div>
          {nextWaiting && (
            <p className="mt-1 text-xs text-[var(--color-ink-muted)]">
              Pos #{nextWaiting.queuePosition} · {nextWaiting.timeSlot} · {nextWaiting.doctorName}
            </p>
          )}
        </div>
      </div>

      {/* Combined Token Cards */}
      {dayQueue.length === 0 ? (
        <div className="card-soft-depth rounded-2xl bg-white px-6 py-12 text-center">
          <Hash className="mx-auto h-8 w-8 text-[var(--color-ink-muted)]/60" />
          <p className="mt-3 font-display text-lg font-semibold text-[var(--color-ink)]">
            No confirmed queue entries for {selectedDate}
          </p>
          <p className="mt-1 text-xs text-[var(--color-ink-muted)]">
            Approve pending online requests or add an offline appointment to populate the queue.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 xl:grid-cols-3">
          {dayQueue.map((apt) => {
            const isBusy = busyId === apt.referenceId;
            const bType = getBookingType(apt);
            return (
              <div
                key={apt.referenceId}
                className="card-soft-depth flex flex-col justify-between rounded-2xl bg-white p-4 sm:p-5"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="inline-flex h-7 min-w-[28px] items-center justify-center rounded-lg bg-[var(--color-canvas)] px-1.5 font-mono text-xs font-bold text-[var(--color-ink)]">
                        #{apt.queuePosition}
                      </span>
                      <span className="font-mono text-2xl font-bold tabular-nums text-[var(--color-teal-primary)]">
                        {apt.tokenDisplay}
                      </span>
                    </div>
                    <div className="flex flex-col items-end gap-1">
                      <span
                        className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-semibold ${
                          STATUS_STYLE[apt.status] || STATUS_STYLE.Confirmed
                        }`}
                      >
                        {apt.status}
                      </span>
                      <span
                        className={`inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                          bType === 'ONLINE'
                            ? 'bg-sky-50 text-sky-800 border border-sky-200'
                            : 'bg-teal-50 text-teal-800 border border-teal-200'
                        }`}
                      >
                        {bType}
                      </span>
                    </div>
                  </div>
                  <p className="mt-2 font-display text-base font-semibold text-[var(--color-ink)]">
                    {apt.patientName}
                  </p>
                  <p className="text-xs text-[var(--color-ink-muted)]">
                    {apt.bookingCategory === 'LAB'
                      ? `${apt.testName || apt.doctorName} · ${apt.testCategory || 'Lab'}`
                      : `${apt.doctorName} · ${apt.specialization}`}
                  </p>
                  <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[var(--color-ink-muted)]">
                    <span className="inline-flex items-center gap-1 font-semibold text-[var(--color-ink)]">
                      <Clock className="h-3 w-3 text-[var(--color-teal-primary)]" />
                      {apt.timeSlot}
                    </span>
                    {apt.appointmentNumber && (
                      <span className="font-mono font-semibold text-[var(--color-teal-primary)]">
                        {apt.appointmentNumber}
                      </span>
                    )}
                    <span className="font-mono">{apt.referenceId}</span>
                  </div>
                  {(apt.status === AppointmentStatus.WAITING ||
                    apt.status === AppointmentStatus.CHECKED_IN ||
                    apt.status === AppointmentStatus.CONFIRMED ||
                    apt.status === AppointmentStatus.BOOKED) && (
                    <p className="mt-1.5 text-[11px] font-medium text-amber-800">
                      Est. wait: ~
                      {Math.max(
                        0,
                        (apt.queuePosition - 1) *
                          (doctors.find((d) => d.id === apt.doctorId)?.slotDurationMinutes || 15),
                      )}{' '}
                      min <span className="font-normal opacity-75">(estimate)</span>
                    </p>
                  )}
                </div>

                {/* One-Tap Queue Controls */}
                <div className="mt-4 flex flex-wrap gap-1.5 border-t border-[var(--color-border-hairline)] pt-3">
                  <button
                    type="button"
                    disabled={isBusy || apt.status === AppointmentStatus.CHECKED_IN}
                    onClick={() => handleAction(apt, AppointmentStatus.CHECKED_IN)}
                    className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-sky-200 bg-sky-50 px-2.5 text-[11px] font-semibold text-sky-800 hover:bg-sky-100 disabled:opacity-45"
                  >
                    <UserCheck className="h-3 w-3" />
                    Check In
                  </button>
                  <button
                    type="button"
                    disabled={isBusy || apt.status === AppointmentStatus.WAITING}
                    onClick={() => handleAction(apt, AppointmentStatus.WAITING)}
                    className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2.5 text-[11px] font-semibold text-amber-900 hover:bg-amber-100 disabled:opacity-45"
                  >
                    <Clock className="h-3 w-3" />
                    Waiting
                  </button>
                  <button
                    type="button"
                    disabled={isBusy || apt.status === AppointmentStatus.IN_CONSULTATION}
                    onClick={() => handleAction(apt, AppointmentStatus.IN_CONSULTATION)}
                    className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-purple-200 bg-purple-50 px-2.5 text-[11px] font-semibold text-purple-900 hover:bg-purple-100 disabled:opacity-45"
                  >
                    <Play className="h-3 w-3" />
                    Call In
                  </button>
                  <button
                    type="button"
                    disabled={isBusy || apt.status === AppointmentStatus.COMPLETED}
                    onClick={() => handleAction(apt, AppointmentStatus.COMPLETED)}
                    className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100 disabled:opacity-45"
                  >
                    <CheckCircle2 className="h-3 w-3" />
                    Complete
                  </button>
                  <button
                    type="button"
                    disabled={isBusy || apt.status === AppointmentStatus.NO_SHOW}
                    onClick={() => handleAction(apt, AppointmentStatus.NO_SHOW)}
                    className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 text-[11px] font-semibold text-zinc-700 hover:bg-zinc-100 disabled:opacity-45"
                  >
                    <UserX className="h-3 w-3" />
                    No Show
                  </button>
                  <button
                    type="button"
                    disabled={isBusy || apt.status === AppointmentStatus.CANCELLED}
                    onClick={() => handleAction(apt, AppointmentStatus.CANCELLED)}
                    className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 text-[11px] font-semibold text-rose-800 hover:bg-rose-100 disabled:opacity-45"
                  >
                    <XCircle className="h-3 w-3" />
                    Cancel
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
