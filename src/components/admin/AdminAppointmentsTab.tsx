import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ChevronDown,
  ChevronUp,
  History,
  Plus,
  Search,
  X,
} from 'lucide-react';
import {
  ActivityLogRecord,
  AppointmentRecord,
  AppointmentStatus,
  ConfirmationMessageStatus,
  DoctorProfile,
} from '../../types/clinic';
import {
  buildPatientConfirmationWhatsAppText,
  buildWhatsAppClickToChat,
} from '../../lib/booking';
import { getBookingType, computeCombinedQueue } from '../../lib/queueEngine';
import { formatIstDateTime, getIstTodayIso } from '../../lib/timeIst';
import { CLINIC_TIME_SLOTS } from '../../data/clinicDefaults';

interface AdminAppointmentsTabProps {
  appointments: AppointmentRecord[];
  doctors: DoctorProfile[];
  activityLogs: ActivityLogRecord[];
  tokenPadding: number;
  onUpdateStatus: (apt: AppointmentRecord, newStatus: AppointmentStatus) => Promise<void>;
  onUpdateConfirmationStatus?: (
    referenceId: string,
    status: ConfirmationMessageStatus,
  ) => Promise<void>;
  onCreateWalkIn: (params: {
    patientName: string;
    mobileNumber: string;
    age: number;
    doctor: DoctorProfile;
    date: string;
    timeSlot: string;
    reason: string;
    notes?: string;
  }) => Promise<{
    referenceId: string;
    appointmentNumber: string;
    tokenDisplay: string;
    offlineQueued: boolean;
  }>;
  initialTypeFilter?: 'all' | 'ONLINE' | 'OFFLINE';
  initialStatusFilter?: string;
  initialSearch?: string;
}

const STATUS_OPTIONS = Object.values(AppointmentStatus);

export const AdminAppointmentsTab: React.FC<AdminAppointmentsTabProps> = ({
  appointments,
  doctors,
  activityLogs,
  tokenPadding,
  onUpdateStatus,
  onUpdateConfirmationStatus,
  onCreateWalkIn,
  initialTypeFilter = 'all',
  initialStatusFilter = 'all',
  initialSearch = '',
}) => {
  const [search, setSearch] = useState(initialSearch);
  const [dateFilter, setDateFilter] = useState('');
  const [doctorFilter, setDoctorFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState<'all' | 'DOCTOR' | 'LAB'>('all');
  const [typeFilter, setTypeFilter] = useState<'all' | 'ONLINE' | 'OFFLINE'>(initialTypeFilter);
  const [statusFilter, setStatusFilter] = useState(initialStatusFilter);
  const [expandedRef, setExpandedRef] = useState<string | null>(null);
  const [updatingRef, setUpdatingRef] = useState<string | null>(null);

  React.useEffect(() => {
    setTypeFilter(initialTypeFilter);
  }, [initialTypeFilter]);

  React.useEffect(() => {
    setStatusFilter(initialStatusFilter);
  }, [initialStatusFilter]);

  React.useEffect(() => {
    if (initialSearch) setSearch(initialSearch);
  }, [initialSearch]);

  // Offline / Walk-In Modal state
  const [walkInOpen, setWalkInOpen] = useState(false);
  const [walkInSaving, setWalkInSaving] = useState(false);
  const [walkInError, setWalkInError] = useState<string | null>(null);
  const [walkInSuccess, setWalkInSuccess] = useState<string | null>(null);
  const [wiName, setWiName] = useState('');
  const [wiPhone, setWiPhone] = useState('');
  const [wiAge, setWiAge] = useState('');
  const [wiDoctorId, setWiDoctorId] = useState(doctors[0]?.id || '');
  const [wiDate, setWiDate] = useState(getIstTodayIso());
  const [wiSlot, setWiSlot] = useState(
    doctors[0]?.timeSlots?.[0] || CLINIC_TIME_SLOTS[0],
  );
  const [wiReason, setWiReason] = useState('');
  const [wiNotes, setWiNotes] = useState('');

  // Map queue position per confirmed appointment by date
  const queuePosMap = useMemo(() => {
    const map = new Map<string, number>();
    const dates = new Set(appointments.map((a) => a.date));
    dates.forEach((d) => {
      computeCombinedQueue(appointments, { date: d }).confirmed.forEach((entry) => {
        map.set(entry.referenceId, entry.queuePosition);
      });
    });
    return map;
  }, [appointments]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return appointments.filter((a) => {
      if (dateFilter && a.date !== dateFilter) return false;
      if (categoryFilter !== 'all' && (a.bookingCategory || 'DOCTOR') !== categoryFilter) return false;
      if (doctorFilter !== 'all' && a.doctorId !== doctorFilter) return false;
      if (typeFilter !== 'all' && getBookingType(a) !== typeFilter) return false;
      if (statusFilter !== 'all' && a.status !== statusFilter) return false;
      if (q) {
        return (
          a.patientName.toLowerCase().includes(q) ||
          a.referenceId.toLowerCase().includes(q) ||
          (a.appointmentNumber || '').toLowerCase().includes(q) ||
          a.mobileNumber.toLowerCase().includes(q) ||
          (a.tokenDisplay || '').toLowerCase().includes(q) ||
          (a.testName || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [appointments, search, dateFilter, categoryFilter, doctorFilter, typeFilter, statusFilter]);

  const selectedWalkInDoc = doctors.find((d) => d.id === wiDoctorId) || doctors[0];

  const handleWalkInSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setWalkInError(null);
    if (!selectedWalkInDoc) {
      setWalkInError('Please select an active doctor.');
      return;
    }
    if (wiName.trim().length < 2) {
      setWalkInError('Patient name must be at least 2 characters.');
      return;
    }
    if (!/^\+?[0-9]{10,15}$/.test(wiPhone.replace(/[\s\-()]/g, ''))) {
      setWalkInError('Enter a valid 10–15 digit mobile number.');
      return;
    }
    const ageNum = Number(wiAge);
    if (!Number.isFinite(ageNum) || ageNum < 0 || ageNum > 120) {
      setWalkInError('Enter a valid age between 0 and 120.');
      return;
    }

    setWalkInSaving(true);
    try {
      const result = await onCreateWalkIn({
        patientName: wiName.trim(),
        mobileNumber: wiPhone.trim(),
        age: ageNum,
        doctor: selectedWalkInDoc,
        date: wiDate,
        timeSlot: wiSlot,
        reason: wiReason.trim(),
        notes: wiNotes.trim(),
      });
      if (result.offlineQueued) {
        setWalkInSuccess(
          `Saved offline (${result.referenceId}) — status: PENDING SYNC. Official OFF number and queue token will be assigned automatically upon reconnect.`,
        );
      } else {
        setWalkInSuccess(
          `Confirmed offline appointment ${result.appointmentNumber} · Token ${result.tokenDisplay} (${result.referenceId}).`,
        );
      }
      setWiName('');
      setWiPhone('');
      setWiAge('');
      setWiReason('');
      setWiNotes('');
      setWalkInOpen(false);
    } catch (err) {
      setWalkInError(
        err instanceof Error ? err.message : 'Could not register offline appointment.',
      );
    } finally {
      setWalkInSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      {walkInSuccess && (
        <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-900">
          <span>{walkInSuccess}</span>
          <button
            type="button"
            onClick={() => setWalkInSuccess(null)}
            className="ml-3 text-emerald-700 hover:text-emerald-950"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Search & Filters */}
      <div className="card-soft-depth rounded-2xl bg-white p-4 sm:p-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-ink-muted)]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search patient, ON/OFF #, ref ID, mobile, or token…"
              className="min-h-[42px] w-full rounded-xl border border-[var(--color-border-hairline)] bg-[var(--color-canvas)] pl-9 pr-3 text-xs text-[var(--color-ink)] outline-none focus:border-[var(--color-teal-primary)] sm:text-sm"
            />
          </div>

          <button
            type="button"
            onClick={() => {
              setWalkInError(null);
              if (doctors.length > 0 && !wiDoctorId) {
                setWiDoctorId(doctors[0].id);
                setWiSlot(doctors[0].timeSlots?.[0] || CLINIC_TIME_SLOTS[0]);
              }
              setWalkInOpen(true);
            }}
            className="btn-tactile-primary inline-flex min-h-[42px] shrink-0 items-center justify-center gap-1.5 rounded-xl px-4 text-xs font-semibold sm:text-sm"
          >
            <Plus className="h-4 w-4" />
            Add Offline Appointment
          </button>
        </div>

        <div className="mt-3 flex flex-wrap gap-1.5">
          {[
            {
              label: 'All Appointments',
              active: typeFilter === 'all' && statusFilter === 'all',
              onClick: () => {
                setTypeFilter('all');
                setStatusFilter('all');
              },
            },
            {
              label: 'Confirmed Online',
              active: typeFilter === 'ONLINE' && statusFilter === AppointmentStatus.CONFIRMED,
              onClick: () => {
                setTypeFilter('ONLINE');
                setStatusFilter(AppointmentStatus.CONFIRMED);
              },
            },
            {
              label: 'Offline Appointments',
              active: typeFilter === 'OFFLINE' && statusFilter === 'all',
              onClick: () => {
                setTypeFilter('OFFLINE');
                setStatusFilter('all');
              },
            },
            {
              label: 'Waiting List (Pending)',
              active: statusFilter === AppointmentStatus.PENDING_APPROVAL,
              onClick: () => {
                setTypeFilter('all');
                setStatusFilter(AppointmentStatus.PENDING_APPROVAL);
              },
            },
          ].map((btn) => (
            <button
              key={btn.label}
              type="button"
              onClick={btn.onClick}
              className={`min-h-[34px] rounded-lg border px-3 text-xs font-semibold transition ${
                btn.active
                  ? 'border-[var(--color-teal-primary)] bg-[#e6f2f1] text-[var(--color-teal-primary)]'
                  : 'border-[var(--color-border-hairline)] bg-[var(--color-canvas)] text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]'
              }`}
            >
              {btn.label}
            </button>
          ))}
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-5">
          <input
            type="date"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            aria-label="Filter by appointment date"
            className="min-h-[38px] rounded-xl border border-[var(--color-border-hairline)] bg-white px-2.5 font-mono text-xs text-[var(--color-ink)]"
          />
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as 'all' | 'DOCTOR' | 'LAB')}
            aria-label="Filter by booking category"
            className="min-h-[38px] rounded-xl border border-[var(--color-border-hairline)] bg-white px-2.5 text-xs text-[var(--color-ink)]"
          >
            <option value="all">All Categories</option>
            <option value="DOCTOR">Doctor Appointment</option>
            <option value="LAB">Laboratory &amp; Diagnostic</option>
          </select>
          <select
            value={doctorFilter}
            onChange={(e) => setDoctorFilter(e.target.value)}
            aria-label="Filter by doctor"
            className="min-h-[38px] rounded-xl border border-[var(--color-border-hairline)] bg-white px-2.5 text-xs text-[var(--color-ink)]"
          >
            <option value="all">All Doctors</option>
            {doctors.map((d) => (
              <option key={d.id} value={d.id}>
                {d.fullName}
              </option>
            ))}
          </select>
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as 'all' | 'ONLINE' | 'OFFLINE')}
            aria-label="Filter by booking type"
            className="min-h-[38px] rounded-xl border border-[var(--color-border-hairline)] bg-white px-2.5 text-xs text-[var(--color-ink)]"
          >
            <option value="all">All Types</option>
            <option value="ONLINE">ONLINE</option>
            <option value="OFFLINE">OFFLINE</option>
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter by status"
            className="min-h-[38px] rounded-xl border border-[var(--color-border-hairline)] bg-white px-2.5 text-xs text-[var(--color-ink)]"
          >
            <option value="all">All Statuses</option>
            {STATUS_OPTIONS.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Results Table */}
      <div className="card-soft-depth overflow-hidden rounded-2xl bg-white">
        <div className="flex items-center justify-between border-b border-[var(--color-border-hairline)] px-5 py-3.5">
          <p className="text-xs font-semibold text-[var(--color-ink)]">
            Showing {filtered.length} of {appointments.length} appointments
          </p>
          {(dateFilter || doctorFilter !== 'all' || typeFilter !== 'all' || statusFilter !== 'all' || search) && (
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setDateFilter('');
                setDoctorFilter('all');
                setTypeFilter('all');
                setStatusFilter('all');
              }}
              className="text-xs font-medium text-[var(--color-teal-primary)] hover:underline"
            >
              Reset filters
            </button>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[920px] text-left text-xs">
            <thead className="bg-[var(--color-canvas)] text-[11px] uppercase tracking-wider text-[var(--color-ink-muted)]">
              <tr>
                <th className="px-4 py-3 font-semibold">Appt # / Token</th>
                <th className="px-3 py-3 font-semibold">Type &amp; Pos</th>
                <th className="px-3 py-3 font-semibold">Patient &amp; Mobile</th>
                <th className="px-3 py-3 font-semibold">Doctor / Dept</th>
                <th className="px-3 py-3 font-semibold">Booked At (IST)</th>
                <th className="px-3 py-3 font-semibold">Appointment Slot</th>
                <th className="px-3 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 font-semibold text-right">History</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--color-border-hairline)]">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-6 py-10 text-center text-sm text-[var(--color-ink-muted)]">
                    No matching appointments found.
                  </td>
                </tr>
              ) : (
                filtered.map((apt) => {
                  const isExpanded = expandedRef === apt.referenceId;
                  const bType = getBookingType(apt);
                  const qPos = queuePosMap.get(apt.referenceId);
                  const timeline = activityLogs.filter(
                    (log) => log.entityId === apt.referenceId,
                  );
                  return (
                    <React.Fragment key={apt.referenceId}>
                      <tr className="hover:bg-[var(--color-canvas)]/60">
                        <td className="px-4 py-3">
                          <span className="font-mono text-sm font-bold text-[var(--color-teal-primary)]">
                            {apt.tokenDisplay && apt.tokenDisplay !== 'PENDING'
                              ? apt.tokenDisplay
                              : 'Pending'}
                          </span>
                          <span className="block font-mono text-[11px] font-semibold text-[var(--color-ink)]">
                            {apt.appointmentNumber || '—'}
                          </span>
                        </td>
                        <td className="px-3 py-3">
                          <span
                            className={`inline-flex rounded px-2 py-0.5 text-[10px] font-semibold ${
                              bType === 'ONLINE'
                                ? 'bg-sky-50 text-sky-800 border border-sky-200'
                                : 'bg-teal-50 text-teal-800 border border-teal-200'
                            }`}
                          >
                            {bType}
                          </span>
                          {qPos ? (
                            <span className="mt-0.5 block font-mono text-[10px] text-[var(--color-ink-muted)]">
                              Queue #{qPos}
                            </span>
                          ) : null}
                        </td>
                        <td className="px-3 py-3">
                          <p className="font-semibold text-[var(--color-ink)]">
                            {apt.patientName} ({apt.age}y)
                          </p>
                          <p className="font-mono text-[11px] text-[var(--color-ink-muted)]">
                            {apt.mobileNumber} · {apt.referenceId}
                          </p>
                        </td>
                        <td className="px-3 py-3">
                          <p className="font-medium text-[var(--color-ink)]">
                            {apt.doctorName}
                          </p>
                          <p className="text-[11px] text-[var(--color-ink-muted)]">
                            {apt.specialization}
                          </p>
                        </td>
                        <td className="px-3 py-3 text-[var(--color-ink-muted)]">
                          {formatIstDateTime(apt.createdAtMs)}
                        </td>
                        <td className="px-3 py-3">
                          <p className="font-semibold text-[var(--color-ink)]">
                            {apt.appointmentDay}, {apt.date}
                          </p>
                          <p className="font-mono text-[11px] text-[var(--color-teal-primary)]">
                            {apt.timeSlot}
                          </p>
                        </td>
                        <td className="px-3 py-3">
                          <select
                            disabled={updatingRef === apt.referenceId}
                            value={apt.status}
                            aria-label={`Update status for ${apt.patientName}`}
                            onChange={async (e) => {
                              setUpdatingRef(apt.referenceId);
                              try {
                                await onUpdateStatus(
                                  apt,
                                  e.target.value as AppointmentStatus,
                                );
                              } finally {
                                setUpdatingRef(null);
                              }
                            }}
                            className="min-h-[34px] rounded-lg border border-[var(--color-border-hairline)] bg-white px-2 text-[11px] font-semibold text-[var(--color-ink)]"
                          >
                            {STATUS_OPTIONS.map((st) => (
                              <option key={st} value={st}>
                                {st}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedRef(isExpanded ? null : apt.referenceId)
                            }
                            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-[var(--color-teal-primary)] hover:bg-[#e6f2f1]"
                          >
                            <History className="h-3.5 w-3.5" />
                            {isExpanded ? (
                              <ChevronUp className="h-3.5 w-3.5" />
                            ) : (
                              <ChevronDown className="h-3.5 w-3.5" />
                            )}
                          </button>
                        </td>
                      </tr>
                      {isExpanded && (
                        <tr className="bg-[var(--color-canvas)]">
                          <td colSpan={8} className="px-5 py-4">
                            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                              <div>
                                <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-ink-muted)]">
                                  Visit Notes / Reason
                                </p>
                                <p className="mt-1 text-xs text-[var(--color-ink)]">
                                  {apt.reason || 'No reason provided.'}
                                </p>
                                {apt.notes && (
                                  <p className="mt-1.5 text-xs text-[var(--color-ink-muted)]">
                                    <strong>Admin Notes:</strong> {apt.notes}
                                  </p>
                                )}
                                <p className="mt-2 text-[11px] text-[var(--color-ink-muted)]">
                                  Category: <strong>{apt.bookingCategory === 'LAB' ? 'Laboratory & Diagnostic' : 'Doctor Appointment'}</strong>
                                  {' · '}Confirmation Msg: <strong className="font-mono">{apt.confirmationMessageStatus || 'NOT SENT'}</strong>
                                  {apt.decidedBy ? ` · Decided by ${apt.decidedBy}` : ''}
                                  {' · '}v{apt.version || 1}
                                </p>
                                {apt.status !== AppointmentStatus.PENDING_APPROVAL &&
                                  apt.status !== AppointmentStatus.DENIED &&
                                  apt.status !== AppointmentStatus.CANCELLED &&
                                  apt.appointmentNumber && (
                                    <div className="mt-2.5 flex flex-wrap gap-2">
                                      <a
                                        href={buildWhatsAppClickToChat({
                                          destinationPhone: apt.mobileNumber,
                                          message: buildPatientConfirmationWhatsAppText({
                                            patientName: apt.patientName,
                                            appointmentNumber: apt.appointmentNumber,
                                            tokenDisplay: apt.tokenDisplay,
                                            bookingCategory: apt.bookingCategory || 'DOCTOR',
                                            doctorOrTestName:
                                              apt.bookingCategory === 'LAB'
                                                ? apt.testName || apt.doctorName
                                                : apt.doctorName,
                                            specialization: apt.specialization,
                                            date: apt.date,
                                            timeSlot: apt.timeSlot,
                                            referenceId: apt.referenceId,
                                          }),
                                        })}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        onClick={() => {
                                          if (
                                            onUpdateConfirmationStatus &&
                                            apt.confirmationMessageStatus !== 'SENT'
                                          ) {
                                            void onUpdateConfirmationStatus(
                                              apt.referenceId,
                                              'OPENED / AWAITING SEND',
                                            );
                                          }
                                        }}
                                        className="inline-flex items-center gap-1 rounded-lg bg-[#16794B] px-3 py-1.5 text-[11px] font-semibold text-white hover:opacity-95"
                                      >
                                        Re-open Patient WhatsApp
                                      </a>
                                      {onUpdateConfirmationStatus &&
                                        apt.confirmationMessageStatus !== 'SENT' && (
                                          <button
                                            type="button"
                                            onClick={() =>
                                              void onUpdateConfirmationStatus(
                                                apt.referenceId,
                                                'SENT',
                                              )
                                            }
                                            className="rounded-lg border border-emerald-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-50"
                                          >
                                            Mark Sent
                                          </button>
                                        )}
                                    </div>
                                  )}
                              </div>
                              <div>
                                <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-ink-muted)]">
                                  Activity Timeline (IST)
                                </p>
                                {timeline.length === 0 ? (
                                  <p className="mt-1 text-xs text-[var(--color-ink-muted)]">
                                    No staff status updates logged yet.
                                  </p>
                                ) : (
                                  <ul className="mt-1.5 space-y-1.5">
                                    {timeline.map((log) => (
                                      <li
                                        key={log.id}
                                        className="rounded-lg border border-[var(--color-border-hairline)] bg-white px-3 py-1.5 text-[11px]"
                                      >
                                        <span className="font-semibold text-[var(--color-ink)]">
                                          {log.action}
                                        </span>{' '}
                                        <span className="text-[var(--color-ink-muted)]">
                                          by {log.actorEmail} · {formatIstDateTime(log.timestampIso || log.createdAtMs)}
                                        </span>
                                      </li>
                                    ))}
                                  </ul>
                                )}
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Offline / Walk-In Appointment Modal */}
      <AnimatePresence>
        {walkInOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#0c1d1f]/60 p-4 backdrop-blur-[2px]"
            role="dialog"
            aria-modal="true"
            onClick={() => !walkInSaving && setWalkInOpen(false)}
          >
            <motion.form
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 12 }}
              onClick={(e) => e.stopPropagation()}
              onSubmit={handleWalkInSubmit}
              className="relative max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl"
            >
              <button
                type="button"
                disabled={walkInSaving}
                onClick={() => setWalkInOpen(false)}
                className="absolute right-4 top-4 inline-flex h-8 w-8 items-center justify-center rounded-full text-[var(--color-ink-muted)] hover:bg-[var(--color-surface-muted)]"
                aria-label="Close offline appointment modal"
              >
                <X className="h-4 w-4" />
              </button>

              <h3 className="font-display text-xl font-semibold text-[var(--color-ink)]">
                Add Offline / Walk-In Appointment
              </h3>
              <p className="mt-1 text-xs text-[var(--color-ink-muted)]">
                Confirms immediately with atomic capacity check, separate <span className="font-mono font-semibold">OFF-xxx</span> number, and sequential token ({tokenPadding >= 3 ? '#001' : '#01'}). Falls back to local queue if offline.
              </p>

              {walkInError && (
                <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
                  {walkInError}
                </div>
              )}

              <div className="mt-4 grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-semibold text-[var(--color-ink)]">
                    Patient Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={wiName}
                    onChange={(e) => setWiName(e.target.value)}
                    className="min-h-[42px] w-full rounded-xl border border-[var(--color-border-hairline)] px-3 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[var(--color-ink)]">
                    Mobile Number *
                  </label>
                  <input
                    type="tel"
                    required
                    value={wiPhone}
                    onChange={(e) => setWiPhone(e.target.value)}
                    placeholder="+91..."
                    className="min-h-[42px] w-full rounded-xl border border-[var(--color-border-hairline)] px-3 font-mono text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[var(--color-ink)]">
                    Age *
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={120}
                    required
                    value={wiAge}
                    onChange={(e) => setWiAge(e.target.value)}
                    className="min-h-[42px] w-full rounded-xl border border-[var(--color-border-hairline)] px-3 text-sm"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-semibold text-[var(--color-ink)]">
                    Doctor &amp; Specialization *
                  </label>
                  <select
                    value={wiDoctorId}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setWiDoctorId(nextId);
                      const doc = doctors.find((d) => d.id === nextId);
                      if (doc?.timeSlots?.[0]) setWiSlot(doc.timeSlots[0]);
                    }}
                    className="min-h-[42px] w-full rounded-xl border border-[var(--color-border-hairline)] bg-white px-3 text-sm"
                  >
                    {doctors.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.fullName} — {d.specialization}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[var(--color-ink)]">
                    Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={wiDate}
                    onChange={(e) => setWiDate(e.target.value)}
                    className="min-h-[42px] w-full rounded-xl border border-[var(--color-border-hairline)] px-3 font-mono text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[var(--color-ink)]">
                    Time Slot *
                  </label>
                  <select
                    value={wiSlot}
                    onChange={(e) => setWiSlot(e.target.value)}
                    className="min-h-[42px] w-full rounded-xl border border-[var(--color-border-hairline)] bg-white px-3 text-sm"
                  >
                    {(selectedWalkInDoc?.timeSlots?.length
                      ? selectedWalkInDoc.timeSlots
                      : CLINIC_TIME_SLOTS
                    ).map((slot) => (
                      <option key={slot} value={slot}>
                        {slot}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-semibold text-[var(--color-ink)]">
                    Reason for Visit
                  </label>
                  <input
                    type="text"
                    value={wiReason}
                    onChange={(e) => setWiReason(e.target.value)}
                    placeholder="e.g., Follow-up, fever, consultation"
                    className="min-h-[40px] w-full rounded-xl border border-[var(--color-border-hairline)] px-3 text-sm"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-semibold text-[var(--color-ink)]">
                    Admin Notes (internal)
                  </label>
                  <textarea
                    rows={2}
                    value={wiNotes}
                    onChange={(e) => setWiNotes(e.target.value)}
                    placeholder="Optional reception note"
                    className="w-full rounded-xl border border-[var(--color-border-hairline)] px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="mt-5 flex justify-end gap-2.5">
                <button
                  type="button"
                  disabled={walkInSaving}
                  onClick={() => setWalkInOpen(false)}
                  className="btn-tactile-secondary min-h-[42px] rounded-xl px-4 text-sm font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={walkInSaving}
                  className="btn-tactile-primary min-h-[42px] rounded-xl px-5 text-sm font-semibold disabled:opacity-60"
                >
                  {walkInSaving ? 'Saving…' : 'Confirm Offline Appointment'}
                </button>
              </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
