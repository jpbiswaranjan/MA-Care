import React, { useMemo } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowUpRight,
  CalendarCheck,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  ClipboardList,
  Clock,
  FileSpreadsheet,
  FlaskConical,
  Globe,
  Kanban,
  Phone,
  Stethoscope,
  TestTube2,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  AppointmentRecord,
  AppointmentStatus,
  DoctorProfile,
  LabStatus,
  LaboratoryRequest,
  StaffRole,
} from '../../types/clinic';
import { compareAppointmentsChronologically } from '../../lib/queueEngine';
import { formatIstDateTime, getIstTodayIso } from '../../lib/timeIst';
import { deriveLabStage, deriveOpdStage } from './AdminKanbanTab';

interface AdminOverviewTabProps {
  role: StaffRole;
  appointments: AppointmentRecord[];
  doctors: DoctorProfile[];
  labRequests: LaboratoryRequest[];
  online: boolean;
  pendingOfflineCount: number;
  lastSheetsSyncAt?: string;
  hasSheetsToken: boolean;
  onNavigateTab: (tab: string) => void;
}

const STATUS_BAR_COLORS: Record<string, string> = {
  'Pending Approval': '#f59e0b',
  Booked: '#14b8a6',
  Confirmed: '#10b981',
  'Checked In': '#38bdf8',
  Waiting: '#fbbf24',
  'In Consultation': '#a78bfa',
  Completed: '#22d3ee',
  Cancelled: '#f43f5e',
  Denied: '#e11d48',
  'No Show': '#64748b',
};

const STATUS_BADGE_STYLES: Record<string, string> = {
  'Pending Approval': 'bg-amber-500/15 text-amber-300 border-amber-500/35',
  Confirmed: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35',
  Booked: 'bg-teal-500/15 text-teal-300 border-teal-500/35',
  'Checked In': 'bg-sky-500/15 text-sky-300 border-sky-500/35',
  Waiting: 'bg-amber-500/15 text-amber-200 border-amber-500/35',
  'In Consultation': 'bg-violet-500/15 text-violet-300 border-violet-500/35',
  Completed: 'bg-cyan-500/15 text-cyan-200 border-cyan-500/35',
  Denied: 'bg-rose-500/15 text-rose-300 border-rose-500/35',
  Cancelled: 'bg-red-500/15 text-red-300 border-red-500/35',
  'No Show': 'bg-slate-700/40 text-slate-300 border-slate-600/50',
};

function calcWaitMinutes(isoOrMs?: string | number): number | null {
  if (!isoOrMs) return null;
  const ts = typeof isoOrMs === 'number' ? isoOrMs : Date.parse(isoOrMs);
  if (!Number.isFinite(ts)) return null;
  const mins = Math.round((Date.now() - ts) / 60000);
  if (mins < 0 || mins > 1440) return null;
  return mins;
}

export const AdminOverviewTab: React.FC<AdminOverviewTabProps> = ({
  role,
  appointments,
  doctors,
  labRequests,
  online,
  pendingOfflineCount,
  lastSheetsSyncAt,
  hasSheetsToken,
  onNavigateTab,
}) => {
  const todayIso = getIstTodayIso();

  const stats = useMemo(() => {
    const todayAppts = appointments
      .filter((a) => a.date === todayIso)
      .sort(compareAppointmentsChronologically);

    const pendingRequests = appointments.filter(
      (a) => a.status === AppointmentStatus.PENDING_APPROVAL,
    );
    const confirmedCount = appointments.filter(
      (a) =>
        a.status === AppointmentStatus.CONFIRMED ||
        a.status === AppointmentStatus.BOOKED,
    ).length;
    const confirmedTodayCount = todayAppts.filter(
      (a) =>
        a.status === AppointmentStatus.CONFIRMED ||
        a.status === AppointmentStatus.BOOKED,
    ).length;
    const waitingTodayList = todayAppts.filter(
      (a) =>
        a.status === AppointmentStatus.WAITING ||
        a.status === AppointmentStatus.CHECKED_IN ||
        a.status === AppointmentStatus.IN_CONSULTATION,
    );
    const waitingPatientsCount = todayAppts.filter(
      (a) =>
        a.status === AppointmentStatus.WAITING ||
        a.status === AppointmentStatus.CHECKED_IN ||
        a.kanbanStage === 'checked_in' ||
        a.kanbanStage === 'vitals_triage',
    ).length;
    const completedTodayCount = todayAppts.filter(
      (a) => a.status === AppointmentStatus.COMPLETED,
    ).length;
    const availableDoctors = doctors.filter(
      (d) =>
        d.active &&
        d.availabilityStatus !== 'On Leave' &&
        d.availabilityStatus !== 'Unavailable',
    );

    const waitSamples = todayAppts
      .filter((a) => {
        const st = deriveOpdStage(a);
        return st === 'checked_in' || st === 'vitals_triage';
      })
      .map((a) => calcWaitMinutes(a.checkedInAtIso || a.confirmedAtIso || a.createdAtMs))
      .filter((m): m is number => m !== null);
    const avgWaitMins =
      waitSamples.length > 0
        ? Math.round(waitSamples.reduce((sum, m) => sum + m, 0) / waitSamples.length)
        : 0;

    const labByStage = {
      ordered: labRequests.filter((l) => deriveLabStage(l) === 'ordered').length,
      sampleCollected: labRequests.filter((l) => deriveLabStage(l) === 'sample_collected').length,
      testing: labRequests.filter((l) => deriveLabStage(l) === 'testing_processing').length,
      reportReady: labRequests.filter((l) => deriveLabStage(l) === 'report_ready').length,
    };
    const pendingLab = labRequests.filter((l) => l.status !== LabStatus.COMPLETED).length;

    const activeQueueToday = waitingTodayList
      .slice()
      .sort((a, b) => a.tokenNumber - b.tokenNumber);

    const doctorQueues = doctors
      .filter((d) => d.active)
      .map((doc) => {
        const docToday = todayAppts.filter(
          (a) =>
            a.doctorId === doc.id &&
            a.status !== AppointmentStatus.PENDING_APPROVAL &&
            a.status !== AppointmentStatus.DENIED &&
            a.status !== AppointmentStatus.CANCELLED,
        );
        const current = docToday.find(
          (a) => a.status === AppointmentStatus.IN_CONSULTATION,
        );
        const waiting = docToday.filter(
          (a) =>
            a.status === AppointmentStatus.WAITING ||
            a.status === AppointmentStatus.CHECKED_IN ||
            a.status === AppointmentStatus.CONFIRMED ||
            a.status === AppointmentStatus.BOOKED,
        ).length;
        const completed = docToday.filter(
          (a) => a.status === AppointmentStatus.COMPLETED,
        ).length;
        return {
          doctor: doc,
          currentToken: current?.tokenDisplay || '—',
          currentPatient: current?.patientName || '',
          waiting,
          completed,
          total: docToday.length,
        };
      });

    const statusCounts: Array<{ label: string; count: number; color: string }> =
      Object.values(AppointmentStatus)
        .map((st) => ({
          label: st,
          count: appointments.filter((a) => a.status === st).length,
          color: STATUS_BAR_COLORS[st] || '#14b8a6',
        }))
        .filter((item) => item.count > 0);

    return {
      todayAppts,
      todayCount: todayAppts.length,
      pendingRequests,
      pendingApprovals: pendingRequests.length,
      confirmedCount,
      confirmedTodayCount,
      waitingTodayList,
      waitingPatientsCount,
      completedTodayCount,
      availableDoctorsCount: availableDoctors.length,
      totalActiveDoctors: doctors.filter((d) => d.active).length,
      avgWaitMins,
      pendingLab,
      labByStage,
      currentServing: activeQueueToday[0]?.tokenDisplay || '—',
      doctorQueues,
      statusCounts,
    };
  }, [appointments, doctors, labRequests, todayIso]);

  const maxStatus = Math.max(1, ...stats.statusCounts.map((s) => s.count));
  const recentBookings = appointments.slice(0, 8);

  const sheetsSyncLabel = !online
    ? 'Offline Mode'
    : pendingOfflineCount > 0
      ? `${pendingOfflineCount} Pending Sync`
      : hasSheetsToken && lastSheetsSyncAt
        ? 'Synced'
        : hasSheetsToken
          ? 'Ready to Sync'
          : 'Optional — Not Linked';

  const kpiCards =
    role === 'lab_staff'
      ? [
          { label: 'Pending Lab Tests', value: stats.pendingLab, sub: `${labRequests.length} total orders`, icon: FlaskConical, tone: 'text-amber-300 bg-amber-500/15', target: 'kanban' },
          { label: 'Samples Collected', value: stats.labByStage.sampleCollected, sub: 'Ready for processing', icon: TestTube2, tone: 'text-cyan-300 bg-cyan-500/15', target: 'kanban' },
          { label: 'Tests in Processing', value: stats.labByStage.testing, sub: 'Active analyzer work', icon: Clock, tone: 'text-sky-300 bg-sky-500/15', target: 'kanban' },
          { label: 'Reports Ready', value: stats.labByStage.reportReady, sub: 'Completed reports', icon: CheckCircle2, tone: 'text-emerald-300 bg-emerald-500/15', target: 'lab' },
        ]
      : role === 'receptionist'
        ? [
            { label: "Today's Appointments", value: stats.todayCount, sub: todayIso, icon: CalendarCheck, tone: 'text-teal-300 bg-teal-500/15', target: 'appointments' },
            { label: 'New Requests', value: stats.pendingApprovals, sub: 'Awaiting verification', icon: ClipboardCheck, tone: 'text-amber-300 bg-amber-500/15', target: 'pending' },
            { label: 'Confirmed', value: stats.confirmedCount, sub: `${stats.confirmedTodayCount} scheduled today`, icon: CheckCircle2, tone: 'text-emerald-300 bg-emerald-500/15', target: 'confirmed' },
            { label: 'Waiting Patients', value: stats.waitingPatientsCount, sub: stats.avgWaitMins > 0 ? `~${stats.avgWaitMins}m avg wait` : 'In queue today', icon: Clock, tone: 'text-sky-300 bg-sky-500/15', target: 'queue' },
            { label: 'Completed Today', value: stats.completedTodayCount, sub: 'Consultations finished', icon: UserCheck, tone: 'text-cyan-300 bg-cyan-500/15', target: 'appointments' },
            { label: 'Available Doctors', value: stats.availableDoctorsCount, sub: `${stats.totalActiveDoctors} active profiles`, icon: Stethoscope, tone: 'text-teal-200 bg-teal-500/15', target: 'schedules' },
          ]
        : [
            { label: "Today's Appointments", value: stats.todayCount, sub: todayIso, icon: CalendarCheck, tone: 'text-teal-300 bg-teal-500/15', target: 'appointments' },
            { label: 'New Requests', value: stats.pendingApprovals, sub: 'Need verification', icon: ClipboardCheck, tone: 'text-amber-300 bg-amber-500/15', target: 'pending' },
            { label: 'Confirmed Appointments', value: stats.confirmedCount, sub: `${stats.confirmedTodayCount} for today`, icon: CheckCircle2, tone: 'text-emerald-300 bg-emerald-500/15', target: 'confirmed' },
            { label: 'Waiting Patients', value: stats.waitingPatientsCount, sub: stats.avgWaitMins > 0 ? `~${stats.avgWaitMins}m avg wait` : 'Checked in today', icon: Clock, tone: 'text-sky-300 bg-sky-500/15', target: 'queue' },
            { label: 'Completed Consultations', value: stats.completedTodayCount, sub: 'Finished today', icon: UserCheck, tone: 'text-cyan-300 bg-cyan-500/15', target: 'reports' },
            { label: 'Available Doctors', value: stats.availableDoctorsCount, sub: `${stats.totalActiveDoctors} active total`, icon: Stethoscope, tone: 'text-teal-200 bg-teal-500/15', target: 'doctors' },
            { label: 'Pending Lab Tests', value: stats.pendingLab, sub: `${stats.labByStage.reportReady} report(s) ready`, icon: FlaskConical, tone: 'text-violet-300 bg-violet-500/15', target: 'lab' },
          ];

  const quickActions =
    role === 'lab_staff'
      ? [
          { label: 'Open Lab Board', icon: Kanban, target: 'kanban' },
          { label: 'Laboratory Orders', icon: FlaskConical, target: 'lab' },
        ]
      : role === 'receptionist'
        ? [
            { label: 'Review New Requests', icon: ClipboardCheck, target: 'pending', badge: stats.pendingApprovals },
            { label: 'Add Offline Booking', icon: UserPlus, target: 'offline' },
            { label: 'Live Kanban Board', icon: Kanban, target: 'kanban' },
            { label: 'Combined Queue', icon: Users, target: 'queue' },
            { label: 'Doctor Schedules', icon: CalendarClock, target: 'schedules' },
          ]
        : [
            { label: 'Review New Requests', icon: ClipboardCheck, target: 'pending', badge: stats.pendingApprovals },
            { label: 'Add Offline Booking', icon: UserPlus, target: 'offline' },
            { label: 'Doctor Queue', icon: Stethoscope, target: 'doctorQueue' },
            { label: 'Manage Doctors', icon: CalendarClock, target: 'doctors' },
            { label: 'Lab Board', icon: FlaskConical, target: 'lab' },
            { label: 'Website Editor', icon: Globe, target: 'websiteEditor' },
          ];

  return (
    <div className="space-y-6">
      {/* Attention Banner when Pending Online Requests Exist */}
      {role !== 'lab_staff' && stats.pendingApprovals > 0 && (
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.22 }}
          className="flex flex-col gap-3 rounded-2xl border border-amber-500/35 bg-amber-500/10 p-4 sm:flex-row sm:items-center sm:justify-between"
        >
          <div>
            <p className="text-sm font-semibold text-amber-200">
              {stats.pendingApprovals} new appointment request{stats.pendingApprovals === 1 ? '' : 's'} waiting for review
            </p>
            <p className="text-xs text-amber-100/75">
              Verify patient details and confirm to issue an official ON number and token, or reject to free the slot.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab('pending')}
            className="w-fit rounded-xl bg-amber-500 px-4 py-2 text-xs font-semibold text-slate-950 transition hover:bg-amber-400"
          >
            Review Now
          </button>
        </motion.div>
      )}

      {/* Top Glass Hero Summary Row */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
          className="flex items-center justify-between gap-4 rounded-2xl border border-teal-500/30 bg-gradient-to-br from-[#0f2f2e] via-[#0d2226] to-[#111720] p-5 text-slate-100 shadow-lg sm:p-6"
        >
          <div>
            <p className="text-[11px] font-medium uppercase tracking-wider text-teal-300/80">
              {role === 'lab_staff' ? 'Pending Lab Queue' : 'Active Queue Token Today'}
            </p>
            <p className="mt-1.5 font-mono text-3xl font-bold tabular-nums text-white sm:text-4xl">
              {role === 'lab_staff' ? stats.pendingLab : stats.currentServing}
            </p>
            <p className="mt-1.5 text-xs text-slate-300/80">
              {role === 'lab_staff'
                ? `${stats.labByStage.testing} processing · ${stats.labByStage.reportReady} report(s) ready`
                : `${stats.todayCount} appointment${stats.todayCount === 1 ? '' : 's'} scheduled · ${stats.waitingPatientsCount} waiting`}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab('kanban')}
            className="inline-flex min-h-[42px] shrink-0 items-center gap-1.5 rounded-xl border border-teal-400/40 bg-teal-500/20 px-4 py-2 text-xs font-semibold text-teal-100 transition hover:bg-teal-500/30"
          >
            <Kanban className="h-3.5 w-3.5" />
            Live Board
          </button>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, delay: 0.04, ease: [0.16, 1, 0.3, 1] }}
          className="admin-glass-surface flex items-center justify-between gap-4 rounded-2xl p-5 sm:p-6"
        >
          <div className="min-w-0">
            <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
              Google Sheets Backup
            </p>
            <p className="mt-1.5 flex items-center gap-2 font-display text-xl font-semibold text-slate-100 sm:text-2xl">
              <FileSpreadsheet
                className={`h-5 w-5 shrink-0 ${
                  !online
                    ? 'text-rose-400'
                    : pendingOfflineCount > 0
                      ? 'text-amber-400'
                      : hasSheetsToken && lastSheetsSyncAt
                        ? 'text-emerald-400'
                        : 'text-teal-400'
                }`}
              />
              <span className="truncate">{sheetsSyncLabel}</span>
            </p>
            <p className="mt-1.5 truncate text-xs text-slate-400">
              {lastSheetsSyncAt
                ? `Last synced: ${formatIstDateTime(lastSheetsSyncAt)}`
                : 'Optional spreadsheet copy — all clinic records live in Firestore'}
            </p>
          </div>
          {role === 'super_admin' && (
            <button
              type="button"
              onClick={() => onNavigateTab('sync')}
              className="btn-tactile-secondary inline-flex min-h-[40px] shrink-0 items-center gap-1 rounded-xl px-3.5 py-2 text-xs font-semibold"
            >
              Manage
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          )}
        </motion.div>
      </div>

      {/* Quick Actions Bar */}
      <div className="admin-glass-surface rounded-2xl p-4">
        <p className="mb-2.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          Quick Actions
        </p>
        <div className="flex flex-wrap gap-2">
          {quickActions.map((act) => {
            const Icon = act.icon;
            return (
              <button
                key={act.label}
                type="button"
                onClick={() => onNavigateTab(act.target)}
                className="inline-flex min-h-[38px] items-center gap-2 rounded-xl border border-slate-700/70 bg-[#161e29] px-3.5 text-xs font-semibold text-slate-200 transition hover:border-teal-400/50 hover:bg-teal-500/12 hover:text-teal-100"
              >
                <Icon className="h-3.5 w-3.5 text-teal-400" />
                <span>{act.label}</span>
                {typeof act.badge === 'number' && act.badge > 0 && (
                  <span className="rounded-md bg-amber-500 px-1.5 py-0.5 font-mono text-[10px] font-bold tabular-nums text-slate-950">
                    {act.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Compact Live KPI Cards */}
      <div
        className={`grid grid-cols-2 gap-3 sm:gap-4 ${
          role === 'super_admin'
            ? 'md:grid-cols-4 xl:grid-cols-7'
            : role === 'receptionist'
              ? 'md:grid-cols-3 xl:grid-cols-6'
              : 'lg:grid-cols-4'
        }`}
      >
        {kpiCards.map((card, idx) => {
          const Icon = card.icon;
          return (
            <motion.button
              key={card.label}
              type="button"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{
                duration: 0.22,
                delay: Math.min(idx * 0.025, 0.14),
                ease: [0.16, 1, 0.3, 1],
              }}
              onClick={() => onNavigateTab(card.target)}
              className="admin-glass-card flex flex-col items-start rounded-2xl p-4 text-left"
            >
              <span className={`inline-flex h-9 w-9 items-center justify-center rounded-xl ${card.tone}`}>
                <Icon className="h-4 w-4" />
              </span>
              <p className="mt-2.5 font-mono text-2xl font-bold tabular-nums text-slate-100">
                {card.value}
              </p>
              <p className="mt-0.5 text-xs font-semibold leading-snug text-slate-200">
                {card.label}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-400">
                {card.sub}
              </p>
            </motion.button>
          );
        })}
      </div>

      {/* Live Management Workspace */}
      {role !== 'lab_staff' ? (
        <>
          {/* Pending Requests + Current Waiting Patients */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            {/* Pending Requests Requiring Verification */}
            <div className="admin-glass-surface overflow-hidden rounded-2xl">
              <div className="flex items-center justify-between border-b border-slate-700/50 px-5 py-4">
                <div>
                  <h3 className="flex items-center gap-2 font-display text-base font-semibold text-slate-100 sm:text-lg">
                    <ClipboardCheck className="h-4 w-4 text-amber-400" />
                    Pending Requests ({stats.pendingApprovals})
                  </h3>
                  <p className="text-xs text-slate-400">
                    Online submissions awaiting staff verification
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigateTab('pending')}
                  className="text-xs font-semibold text-amber-300 hover:underline"
                >
                  Open Queue
                </button>
              </div>
              {stats.pendingRequests.length === 0 ? (
                <p className="px-5 py-6 text-xs text-slate-400">
                  All online appointment requests have been reviewed.
                </p>
              ) : (
                <div className="divide-y divide-slate-700/40">
                  {stats.pendingRequests.slice(0, 5).map((req) => (
                    <div
                      key={req.referenceId}
                      className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-slate-100">
                          {req.patientName}
                          <span className="ml-2 font-mono text-[11px] font-normal text-amber-300">
                            {req.bookingCategory === 'LAB' ? 'Lab' : 'OPD'}
                          </span>
                        </p>
                        <p className="truncate text-xs text-slate-400">
                          {req.bookingCategory === 'LAB' ? req.testName || req.doctorName : req.doctorName}
                          {' · '}
                          <span className="font-mono">{req.date} {req.timeSlot}</span>
                        </p>
                        <p className="mt-0.5 flex items-center gap-1 font-mono text-[11px] text-slate-500">
                          <Phone className="h-3 w-3" /> {req.mobileNumber}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onNavigateTab('pending')}
                        className="rounded-lg border border-amber-500/40 bg-amber-500/15 px-3 py-1.5 text-xs font-semibold text-amber-200 transition hover:bg-amber-500/25"
                      >
                        Verify
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Current Waiting Patients */}
            <div className="admin-glass-surface overflow-hidden rounded-2xl">
              <div className="flex items-center justify-between border-b border-slate-700/50 px-5 py-4">
                <div>
                  <h3 className="flex items-center gap-2 font-display text-base font-semibold text-slate-100 sm:text-lg">
                    <Clock className="h-4 w-4 text-sky-400" />
                    Current Waiting Patients ({stats.waitingTodayList.length})
                  </h3>
                  <p className="text-xs text-slate-400">
                    Active checked-in, waiting, and in-consultation visits today
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigateTab('queue')}
                  className="text-xs font-semibold text-teal-300 hover:underline"
                >
                  View Queue
                </button>
              </div>
              {stats.waitingTodayList.length === 0 ? (
                <p className="px-5 py-6 text-xs text-slate-400">
                  No patients are currently checked in or waiting for {todayIso}.
                </p>
              ) : (
                <div className="divide-y divide-slate-700/40">
                  {stats.waitingTodayList.slice(0, 6).map((apt) => {
                    const waited = calcWaitMinutes(
                      apt.checkedInAtIso || apt.confirmedAtIso || apt.createdAtMs,
                    );
                    return (
                      <div
                        key={apt.referenceId}
                        className="flex flex-wrap items-center justify-between gap-3 px-5 py-3"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <span className="inline-flex h-9 min-w-[42px] items-center justify-center rounded-lg bg-teal-500/15 px-2 font-mono text-xs font-bold text-teal-200 ring-1 ring-teal-500/30">
                            {apt.tokenDisplay || '—'}
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-slate-100">
                              {apt.patientName}
                            </p>
                            <p className="truncate text-xs text-slate-400">
                              {apt.doctorName} · {apt.timeSlot}
                              {waited !== null ? ` · ~${waited}m elapsed` : ''}
                            </p>
                          </div>
                        </div>
                        <span
                          className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold ${
                            STATUS_BADGE_STYLES[apt.status] ||
                            'border-slate-600/50 bg-slate-800 text-slate-200'
                          }`}
                        >
                          {apt.status}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Today's Appointment Schedule + Doctor-Wise Queue Overview */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            {/* Today's Schedule */}
            <div className="admin-glass-surface overflow-hidden rounded-2xl">
              <div className="flex items-center justify-between border-b border-slate-700/50 px-5 py-4">
                <div>
                  <h3 className="flex items-center gap-2 font-display text-base font-semibold text-slate-100 sm:text-lg">
                    <CalendarCheck className="h-4 w-4 text-teal-400" />
                    Today&apos;s Appointment Schedule ({stats.todayCount})
                  </h3>
                  <p className="text-xs text-slate-400">
                    Chronological bookings for {todayIso}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigateTab('appointments')}
                  className="text-xs font-semibold text-teal-300 hover:underline"
                >
                  All Bookings
                </button>
              </div>
              {stats.todayAppts.length === 0 ? (
                <p className="px-5 py-6 text-xs text-slate-400">
                  No appointments are scheduled for today ({todayIso}).
                </p>
              ) : (
                <div className="divide-y divide-slate-700/40">
                  {stats.todayAppts.slice(0, 7).map((apt) => (
                    <div
                      key={apt.referenceId}
                      className="flex items-center justify-between gap-3 px-5 py-3 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-slate-100">
                          <span className="mr-2 font-mono text-xs text-teal-300">
                            {apt.tokenDisplay || 'PEND'}
                          </span>
                          {apt.patientName}
                        </p>
                        <p className="truncate text-slate-400">
                          {apt.bookingCategory === 'LAB' ? apt.testName || apt.doctorName : apt.doctorName}
                          {' · '}
                          <span className="font-mono">{apt.timeSlot}</span>
                        </p>
                      </div>
                      <span
                        className={`shrink-0 rounded-md border px-2 py-0.5 text-[11px] font-semibold ${
                          STATUS_BADGE_STYLES[apt.status] ||
                          'border-slate-600/50 bg-slate-800 text-slate-200'
                        }`}
                      >
                        {apt.status}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Doctor-Wise Queue Overview */}
            <div className="admin-glass-surface overflow-hidden rounded-2xl">
              <div className="flex items-center justify-between border-b border-slate-700/50 px-5 py-4">
                <div>
                  <h3 className="flex items-center gap-2 font-display text-base font-semibold text-slate-100 sm:text-lg">
                    <Stethoscope className="h-4 w-4 text-cyan-400" />
                    Doctor-Wise Queue Overview
                  </h3>
                  <p className="text-xs text-slate-400">
                    Active token, waiting, and completed counts per doctor today
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigateTab('doctorQueue')}
                  className="text-xs font-semibold text-cyan-300 hover:underline"
                >
                  Open Queue
                </button>
              </div>
              {stats.doctorQueues.length === 0 ? (
                <p className="px-5 py-6 text-xs text-slate-400">
                  No active doctor profiles found. Add doctors under Doctors &amp; Availability.
                </p>
              ) : (
                <div className="divide-y divide-slate-700/40">
                  {stats.doctorQueues.slice(0, 6).map((row) => {
                    const statusBadge =
                      row.doctor.availabilityStatus === 'On Leave'
                        ? 'border-amber-500/35 bg-amber-500/15 text-amber-300'
                        : row.doctor.availabilityStatus === 'Unavailable'
                          ? 'border-rose-500/35 bg-rose-500/15 text-rose-300'
                          : 'border-emerald-500/35 bg-emerald-500/15 text-emerald-300';
                    return (
                      <div
                        key={row.doctor.id}
                        className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-slate-100">
                            {row.doctor.fullName}
                          </p>
                          <p className="truncate text-xs text-slate-400">
                            {row.doctor.specialization}
                          </p>
                          <span
                            className={`mt-1 inline-flex rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${statusBadge}`}
                          >
                            {row.doctor.availabilityStatus || 'Available'}
                          </span>
                        </div>
                        <div className="flex items-center gap-3 text-center font-mono text-xs">
                          <div>
                            <p className="text-[10px] uppercase text-slate-500">Active</p>
                            <p className="font-bold text-teal-300">{row.currentToken}</p>
                          </div>
                          <div>
                            <p className="text-[10px] uppercase text-slate-500">Wait</p>
                            <p className="font-bold text-amber-300">{row.waiting}</p>
                          </div>
                          <div>
                            <p className="text-[10px] uppercase text-slate-500">Done</p>
                            <p className="font-bold text-emerald-300">{row.completed}</p>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Analytics Breakdown + Laboratory Work Status */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <div className="admin-glass-surface rounded-2xl p-5 sm:p-6">
              <h3 className="font-display text-base font-semibold text-slate-100 sm:text-lg">
                Appointment Status Breakdown
              </h3>
              <p className="mt-0.5 text-xs text-slate-400">
                Live totals calculated from stored Firestore appointment records
              </p>
              {stats.statusCounts.length === 0 ? (
                <p className="mt-6 text-xs text-slate-400">
                  No appointments recorded yet.
                </p>
              ) : (
                <div className="mt-5 space-y-3">
                  {stats.statusCounts.map((row) => {
                    const widthPct = Math.max(4, Math.round((row.count / maxStatus) * 100));
                    return (
                      <div key={row.label}>
                        <div className="mb-1 flex items-center justify-between text-xs">
                          <span className="font-medium text-slate-200">{row.label}</span>
                          <span className="font-mono font-semibold tabular-nums text-slate-400">
                            {row.count}
                          </span>
                        </div>
                        <svg
                          className="h-2.5 w-full overflow-hidden rounded-full bg-slate-800/80"
                          role="img"
                          aria-label={`${row.label}: ${row.count}`}
                        >
                          <rect x="0" y="0" width={`${widthPct}%`} height="100%" rx="5" fill={row.color} />
                        </svg>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="admin-glass-surface rounded-2xl p-5 sm:p-6">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="font-display text-base font-semibold text-slate-100 sm:text-lg">
                    Laboratory Work Status
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-400">
                    {labRequests.length} total lab order{labRequests.length === 1 ? '' : 's'} tracked
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigateTab('lab')}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-cyan-300 hover:underline"
                >
                  <ClipboardList className="h-3.5 w-3.5" /> Open Lab
                </button>
              </div>
              <div className="mt-5 space-y-3">
                {[
                  { label: 'Ordered', count: stats.labByStage.ordered, color: '#94a3b8' },
                  { label: 'Sample Collected', count: stats.labByStage.sampleCollected, color: '#f59e0b' },
                  { label: 'Testing / Processing', count: stats.labByStage.testing, color: '#22d3ee' },
                  { label: 'Report Ready', count: stats.labByStage.reportReady, color: '#10b981' },
                ].map((row) => {
                  const denom = Math.max(1, labRequests.length);
                  const pct = row.count > 0 ? Math.max(6, Math.round((row.count / denom) * 100)) : 2;
                  return (
                    <div key={row.label}>
                      <div className="mb-1 flex items-center justify-between text-xs">
                        <span className="font-medium text-slate-200">{row.label}</span>
                        <span className="font-mono font-semibold tabular-nums text-slate-400">
                          {row.count}
                        </span>
                      </div>
                      <svg className="h-2.5 w-full overflow-hidden rounded-full bg-slate-800/80">
                        <rect x="0" y="0" width={`${pct}%`} height="100%" rx="5" fill={row.color} />
                      </svg>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Recent Appointment Activity (Table on Desktop, Cards on Mobile) */}
          <div className="admin-glass-surface overflow-hidden rounded-2xl">
            <div className="flex items-center justify-between border-b border-slate-700/50 px-5 py-4 sm:px-6">
              <div>
                <h3 className="font-display text-base font-semibold text-slate-100 sm:text-lg">
                  Recent Appointment Activity
                </h3>
                <p className="text-xs text-slate-400">
                  Booking timestamp (IST) separated from appointment slot
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigateTab('appointments')}
                className="whitespace-nowrap text-xs font-semibold text-teal-300 hover:underline"
              >
                View all
              </button>
            </div>
            {recentBookings.length === 0 ? (
              <p className="px-6 py-8 text-sm text-slate-400">
                No appointments have been recorded yet.
              </p>
            ) : (
              <>
                <div className="hidden overflow-x-auto md:block">
                  <table className="w-full min-w-[680px] text-left text-xs sm:text-sm">
                    <thead className="bg-[#0d131b] text-[11px] uppercase tracking-wider text-slate-400">
                      <tr>
                        <th className="px-5 py-3 font-semibold">Token</th>
                        <th className="px-4 py-3 font-semibold">Patient</th>
                        <th className="px-4 py-3 font-semibold">Doctor / Test</th>
                        <th className="px-4 py-3 font-semibold">Booked At (IST)</th>
                        <th className="px-4 py-3 font-semibold">Appointment</th>
                        <th className="px-5 py-3 font-semibold">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-700/40">
                      {recentBookings.map((apt) => (
                        <tr key={apt.referenceId} className="transition-colors hover:bg-slate-800/40">
                          <td className="px-5 py-3 font-mono font-bold tabular-nums text-teal-300">
                            {apt.tokenDisplay || '—'}
                          </td>
                          <td className="px-4 py-3">
                            <p className="font-semibold text-slate-100">{apt.patientName}</p>
                            <p className="font-mono text-[11px] text-slate-400">{apt.referenceId}</p>
                          </td>
                          <td className="px-4 py-3">
                            <p className="text-slate-200">
                              {apt.bookingCategory === 'LAB'
                                ? apt.testName || apt.doctorName
                                : apt.doctorName}
                            </p>
                            <p className="text-[11px] text-slate-400">
                              {apt.bookingCategory === 'LAB'
                                ? apt.testCategory || 'Laboratory & Diagnostic'
                                : apt.specialization}
                            </p>
                          </td>
                          <td className="px-4 py-3 font-mono text-xs text-slate-400">
                            {formatIstDateTime(apt.createdAtMs)}
                          </td>
                          <td className="px-4 py-3 font-mono text-xs font-medium text-slate-200">
                            {apt.date} · {apt.timeSlot}
                          </td>
                          <td className="px-5 py-3">
                            <span
                              className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-semibold ${
                                STATUS_BADGE_STYLES[apt.status] ||
                                'border-slate-600/50 bg-slate-800 text-slate-200'
                              }`}
                            >
                              {apt.status}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Mobile card view */}
                <div className="divide-y divide-slate-700/40 md:hidden">
                  {recentBookings.map((apt) => (
                    <div key={apt.referenceId} className="space-y-1.5 px-4 py-3.5 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-semibold text-slate-100">
                          <span className="mr-2 font-mono text-teal-300">
                            {apt.tokenDisplay || 'PEND'}
                          </span>
                          {apt.patientName}
                        </p>
                        <span
                          className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold ${
                            STATUS_BADGE_STYLES[apt.status] ||
                            'border-slate-600/50 bg-slate-800 text-slate-200'
                          }`}
                        >
                          {apt.status}
                        </span>
                      </div>
                      <p className="text-slate-300">
                        {apt.bookingCategory === 'LAB'
                          ? apt.testName || apt.doctorName
                          : apt.doctorName}
                      </p>
                      <p className="font-mono text-[11px] text-slate-400">
                        {apt.date} · {apt.timeSlot} · {apt.referenceId}
                      </p>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        </>
      ) : (
        <div className="admin-glass-surface rounded-2xl p-5 sm:p-6">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-display text-lg font-semibold text-slate-100">
                Laboratory Workflow Snapshot
              </h3>
              <p className="mt-0.5 text-xs text-slate-400">
                Current distribution across laboratory Kanban stages
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('kanban')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-cyan-300 hover:underline"
            >
              <ClipboardList className="h-3.5 w-3.5" /> Open Lab Board
            </button>
          </div>
          <div className="mt-5 space-y-3">
            {[
              { label: 'Ordered', count: stats.labByStage.ordered, color: '#94a3b8' },
              { label: 'Sample Collected', count: stats.labByStage.sampleCollected, color: '#f59e0b' },
              { label: 'Testing / Processing', count: stats.labByStage.testing, color: '#22d3ee' },
              { label: 'Report Ready', count: stats.labByStage.reportReady, color: '#10b981' },
            ].map((row) => {
              const denom = Math.max(1, labRequests.length);
              const pct = row.count > 0 ? Math.max(6, Math.round((row.count / denom) * 100)) : 2;
              return (
                <div key={row.label}>
                  <div className="mb-1 flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-200">{row.label}</span>
                    <span className="font-mono font-semibold tabular-nums text-slate-400">
                      {row.count}
                    </span>
                  </div>
                  <svg className="h-2.5 w-full overflow-hidden rounded-full bg-slate-800/80">
                    <rect x="0" y="0" width={`${pct}%`} height="100%" rx="5" fill={row.color} />
                  </svg>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
