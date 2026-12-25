import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  FastForward,
  Play,
  RotateCcw,
  Stethoscope,
  UserCheck,
} from 'lucide-react';
import {
  AppointmentRecord,
  AppointmentStatus,
  DoctorProfile,
  StaffRole,
} from '../../types/clinic';
import { compareAppointmentsChronologically } from '../../lib/queueEngine';
import { getIstTodayIso } from '../../lib/timeIst';

interface AdminDoctorQueueTabProps {
  role: StaffRole;
  linkedDoctorId?: string;
  doctors: DoctorProfile[];
  appointments: AppointmentRecord[];
  onTransition: (
    apt: AppointmentRecord,
    action: 'start' | 'complete' | 'skip' | 'recall',
  ) => Promise<void>;
}

export const AdminDoctorQueueTab: React.FC<AdminDoctorQueueTabProps> = ({
  role,
  linkedDoctorId,
  doctors,
  appointments,
  onTransition,
}) => {
  const isDoctorRole = role === 'doctor';
  const canControlConsultation = role === 'doctor' || role === 'super_admin';

  const [selectedDate, setSelectedDate] = useState(getIstTodayIso());
  const [pickedDoctorId, setPickedDoctorId] = useState<string>(
    isDoctorRole ? linkedDoctorId || '' : doctors[0]?.id || '',
  );
  const [busyId, setBusyId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const activeDoctorId = isDoctorRole
    ? linkedDoctorId || ''
    : pickedDoctorId || doctors[0]?.id || '';

  const activeDoctor = useMemo(
    () => doctors.find((d) => d.id === activeDoctorId),
    [doctors, activeDoctorId],
  );

  const avgMinutesPerPatient = Math.max(
    5,
    Math.min(60, Number(activeDoctor?.slotDurationMinutes || 15)),
  );

  const queues = useMemo(() => {
    const scoped = appointments
      .filter(
        (a) =>
          a.doctorId === activeDoctorId &&
          a.date === selectedDate &&
          a.status !== AppointmentStatus.PENDING_APPROVAL &&
          a.status !== AppointmentStatus.DENIED &&
          a.status !== AppointmentStatus.CANCELLED,
      )
      .sort(compareAppointmentsChronologically);

    const currentPatient = scoped.find(
      (a) => a.status === AppointmentStatus.IN_CONSULTATION,
    );
    const waiting = scoped.filter(
      (a) =>
        a.status === AppointmentStatus.WAITING ||
        a.status === AppointmentStatus.CHECKED_IN ||
        a.status === AppointmentStatus.CONFIRMED ||
        a.status === AppointmentStatus.BOOKED,
    );
    const skipped = scoped.filter((a) => a.status === AppointmentStatus.NO_SHOW);
    const completed = scoped.filter((a) => a.status === AppointmentStatus.COMPLETED);

    return {
      total: scoped.length,
      currentPatient,
      waiting,
      skipped,
      completed,
    };
  }, [appointments, activeDoctorId, selectedDate]);

  const handleAction = async (
    apt: AppointmentRecord,
    action: 'start' | 'complete' | 'skip' | 'recall',
  ) => {
    if (!canControlConsultation || busyId) return;
    setBusyId(apt.referenceId);
    setErrorMsg(null);
    try {
      await onTransition(apt, action);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to update consultation queue.',
      );
    } finally {
      setBusyId(null);
    }
  };

  if (isDoctorRole && !linkedDoctorId) {
    return (
      <div className="admin-glass-surface rounded-2xl p-6 text-center">
        <Stethoscope className="mx-auto h-10 w-10 text-amber-400" />
        <h3 className="mt-3 font-display text-lg font-semibold text-slate-100">
          Doctor Profile Not Linked Yet
        </h3>
        <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-slate-400">
          Please ask the clinic owner (Super Admin) to open <strong>Staff &amp; Access</strong> and link your Gmail account to your doctor profile. Once linked, only your own consultation queue will appear here.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header Controls */}
      <div className="admin-glass-surface flex flex-col gap-3 rounded-2xl p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div>
          <h2 className="font-display text-lg font-semibold text-slate-100">
            {isDoctorRole
              ? `My Consultation Queue`
              : activeDoctor
                ? `${activeDoctor.fullName} — Queue`
                : 'Doctor Consultation Queue'}
          </h2>
          <p className="text-xs text-slate-400">
            {canControlConsultation
              ? 'Only one patient may be in active consultation at a time per doctor. Recalled patients keep their original token.'
              : 'Read-only live view for reception coordination. Doctor-only consultation controls are restricted.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {!isDoctorRole && (
            <select
              value={activeDoctorId}
              onChange={(e) => setPickedDoctorId(e.target.value)}
              aria-label="Select doctor queue"
              className="admin-dark-input h-10 rounded-xl px-3 text-xs sm:text-sm"
            >
              {doctors.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.fullName} ({d.specialization})
                </option>
              ))}
            </select>
          )}
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            aria-label="Consultation date"
            className="admin-dark-input h-10 rounded-xl px-3 font-mono text-xs sm:text-sm"
          />
        </div>
      </div>

      {errorMsg && (
        <div className="flex items-start gap-2 rounded-xl border border-amber-500/40 bg-amber-500/12 px-4 py-3 text-xs font-medium text-amber-100">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Summary Metrics */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="admin-glass-card rounded-2xl p-4">
          <p className="text-[11px] uppercase tracking-wider text-slate-400">Today’s Queue</p>
          <p className="mt-1 font-mono text-3xl font-bold tabular-nums text-slate-100">
            {queues.total}
          </p>
        </div>
        <div className="admin-glass-card rounded-2xl p-4">
          <p className="text-[11px] uppercase tracking-wider text-slate-400">Waiting</p>
          <p className="mt-1 font-mono text-3xl font-bold tabular-nums text-amber-300">
            {queues.waiting.length}
          </p>
        </div>
        <div className="admin-glass-card rounded-2xl p-4">
          <p className="text-[11px] uppercase tracking-wider text-slate-400">Skipped</p>
          <p className="mt-1 font-mono text-3xl font-bold tabular-nums text-rose-300">
            {queues.skipped.length}
          </p>
        </div>
        <div className="admin-glass-card rounded-2xl p-4">
          <p className="text-[11px] uppercase tracking-wider text-slate-400">Completed</p>
          <p className="mt-1 font-mono text-3xl font-bold tabular-nums text-emerald-300">
            {queues.completed.length}
          </p>
        </div>
      </div>

      {/* Current Active Consultation Panel */}
      <div className="rounded-2xl border border-teal-500/35 bg-gradient-to-br from-[#10383a] via-[#13252f] to-[#111924] p-5 shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-teal-300">
            Current Patient in Consultation
          </p>
          {!queues.currentPatient && queues.waiting.length > 0 && canControlConsultation && (
            <button
              type="button"
              disabled={Boolean(busyId)}
              onClick={() => void handleAction(queues.waiting[0], 'start')}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-teal-400 px-4 text-xs font-bold text-slate-950 transition hover:bg-teal-300 disabled:opacity-50"
            >
              <Play className="h-3.5 w-3.5" />
              Call Next ({queues.waiting[0].tokenDisplay || queues.waiting[0].patientName})
            </button>
          )}
        </div>

        {queues.currentPatient ? (
          <div className="mt-3 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-4">
              <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-teal-400/20 font-mono text-2xl font-bold text-teal-200 ring-1 ring-teal-400/40">
                {queues.currentPatient.tokenDisplay || '—'}
              </div>
              <div className="min-w-0">
                <h3 className="font-display text-xl font-semibold text-white">
                  {queues.currentPatient.patientName}
                </h3>
                <p className="mt-0.5 text-xs text-slate-300">
                  Age {queues.currentPatient.age} · {queues.currentPatient.timeSlot}
                  {queues.currentPatient.appointmentNumber
                    ? ` · ${queues.currentPatient.appointmentNumber}`
                    : ''}
                </p>
                {queues.currentPatient.reason && (
                  <p className="mt-1 text-xs text-teal-100/80">
                    Visit reason: {queues.currentPatient.reason}
                  </p>
                )}
              </div>
            </div>

            {canControlConsultation && (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={busyId === queues.currentPatient.referenceId}
                  onClick={() => void handleAction(queues.currentPatient!, 'complete')}
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-emerald-500 px-4 text-xs font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  Complete Consultation
                </button>
                <button
                  type="button"
                  disabled={busyId === queues.currentPatient.referenceId}
                  onClick={() => void handleAction(queues.currentPatient!, 'skip')}
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-amber-500/40 bg-amber-500/15 px-4 text-xs font-semibold text-amber-200 hover:bg-amber-500/25 disabled:opacity-50"
                >
                  <FastForward className="h-4 w-4" />
                  Skip Patient
                </button>
              </div>
            )}
          </div>
        ) : (
          <p className="mt-3 text-sm text-slate-300">
            No patient is currently inside the consultation room.
            {queues.waiting.length > 0
              ? ' Use “Call Next” to begin the next waiting patient.'
              : ''}
          </p>
        )}
      </div>

      {/* Waiting Queue */}
      <div className="admin-glass-surface overflow-hidden rounded-2xl">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-700/50 px-5 py-3.5">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-100">
            <Clock className="h-4 w-4 text-amber-400" />
            Waiting Queue ({queues.waiting.length})
          </h3>
          <span className="text-[11px] text-slate-400">
            Wait times are estimates (~{avgMinutesPerPatient} min/patient), not guarantees.
          </span>
        </div>

        {queues.waiting.length === 0 ? (
          <p className="px-5 py-6 text-xs text-slate-400">No waiting patients for {selectedDate}.</p>
        ) : (
          <div className="divide-y divide-slate-700/40">
            {queues.waiting.map((apt, idx) => {
              const estWaitMins = (idx + (queues.currentPatient ? 1 : 0)) * avgMinutesPerPatient;
              const isBusy = busyId === apt.referenceId;
              return (
                <div
                  key={apt.referenceId}
                  className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="inline-flex h-10 min-w-[44px] items-center justify-center rounded-xl bg-teal-500/15 px-2 font-mono text-sm font-bold text-teal-200 ring-1 ring-teal-500/25">
                      {apt.tokenDisplay || `#${idx + 1}`}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-100">
                        {apt.patientName}
                        <span className="ml-2 text-xs font-normal text-slate-400">
                          Age {apt.age}
                        </span>
                      </p>
                      <p className="text-[11px] text-slate-400">
                        Pos #{idx + 1} · {apt.timeSlot} · {apt.status}
                        {estWaitMins > 0 ? ` · ~${estWaitMins} min est.` : ' · Next up'}
                      </p>
                    </div>
                  </div>

                  {canControlConsultation && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={isBusy || Boolean(queues.currentPatient)}
                        title={
                          queues.currentPatient
                            ? 'Complete or skip current patient first'
                            : 'Start consultation'
                        }
                        onClick={() => void handleAction(apt, 'start')}
                        className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-teal-500/20 px-3 text-xs font-semibold text-teal-200 ring-1 ring-teal-500/35 hover:bg-teal-500/30 disabled:opacity-40"
                      >
                        <Play className="h-3 w-3" />
                        Start
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleAction(apt, 'skip')}
                        className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-slate-700 bg-slate-800/80 px-3 text-xs font-semibold text-slate-300 hover:border-amber-400/50 hover:text-amber-200 disabled:opacity-40"
                      >
                        <FastForward className="h-3 w-3" />
                        Skip
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Skipped & Completed Grid */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="admin-glass-surface overflow-hidden rounded-2xl">
          <div className="border-b border-slate-700/50 px-5 py-3.5">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-100">
              <RotateCcw className="h-4 w-4 text-rose-400" />
              Skipped Patients ({queues.skipped.length})
            </h3>
          </div>
          {queues.skipped.length === 0 ? (
            <p className="px-5 py-5 text-xs text-slate-400">No skipped patients.</p>
          ) : (
            <div className="divide-y divide-slate-700/40">
              {queues.skipped.map((apt) => (
                <div
                  key={apt.referenceId}
                  className="flex items-center justify-between gap-3 px-5 py-3"
                >
                  <div>
                    <p className="text-sm font-semibold text-slate-200">
                      <span className="mr-2 font-mono text-rose-300">{apt.tokenDisplay}</span>
                      {apt.patientName}
                    </p>
                    <p className="text-[11px] text-slate-400">{apt.timeSlot}</p>
                  </div>
                  {canControlConsultation && (
                    <button
                      type="button"
                      disabled={busyId === apt.referenceId}
                      onClick={() => void handleAction(apt, 'recall')}
                      className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-teal-500/35 bg-teal-500/15 px-3 text-xs font-semibold text-teal-200 hover:bg-teal-500/25"
                    >
                      <RotateCcw className="h-3 w-3" />
                      Recall (Same Token)
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="admin-glass-surface overflow-hidden rounded-2xl">
          <div className="border-b border-slate-700/50 px-5 py-3.5">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-100">
              <UserCheck className="h-4 w-4 text-emerald-400" />
              Completed ({queues.completed.length})
            </h3>
          </div>
          {queues.completed.length === 0 ? (
            <p className="px-5 py-5 text-xs text-slate-400">No completed consultations yet.</p>
          ) : (
            <div className="divide-y divide-slate-700/40">
              {queues.completed.map((apt) => (
                <div
                  key={apt.referenceId}
                  className="flex items-center justify-between gap-3 px-5 py-3 text-xs"
                >
                  <div>
                    <p className="font-semibold text-slate-200">
                      <span className="mr-2 font-mono text-emerald-300">{apt.tokenDisplay}</span>
                      {apt.patientName}
                    </p>
                    <p className="text-slate-400">{apt.timeSlot}</p>
                  </div>
                  <span className="rounded-md bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                    Done
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
