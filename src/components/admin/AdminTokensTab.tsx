import React, { useMemo } from 'react';
import { ArrowRight, Hash, Settings } from 'lucide-react';
import {
  AppointmentRecord,
  AppointmentStatus,
  ClinicSettings,
  DoctorProfile,
  StaffRole,
} from '../../types/clinic';
import { getIstTodayIso } from '../../lib/timeIst';
import { getBookingType } from '../../lib/queueEngine';

interface AdminTokensTabProps {
  role: StaffRole;
  appointments: AppointmentRecord[];
  doctors?: DoctorProfile[];
  settings: ClinicSettings;
  onNavigateTab: (tab: string) => void;
}

export const AdminTokensTab: React.FC<AdminTokensTabProps> = ({
  role,
  appointments,
  doctors = [],
  settings,
  onNavigateTab,
}) => {
  const todayIso = getIstTodayIso();

  const summary = useMemo(() => {
    const today = appointments.filter((a) => a.date === todayIso);
    const issuedToday = today
      .filter((a) => a.tokenNumber > 0)
      .sort((a, b) => a.tokenNumber - b.tokenNumber);
    const activeServing = issuedToday.find(
      (a) =>
        a.status === AppointmentStatus.IN_CONSULTATION ||
        a.status === AppointmentStatus.WAITING ||
        a.status === AppointmentStatus.CHECKED_IN,
    );
    const onlineToday = today.filter((a) => getBookingType(a) === 'ONLINE');
    const offlineToday = today.filter((a) => getBookingType(a) === 'OFFLINE');
    const pendingUnissued = appointments.filter(
      (a) => a.status === AppointmentStatus.PENDING_APPROVAL,
    );
    const doctorBreakdown = doctors.map((doc) => {
      const docIssued = issuedToday.filter((a) => a.doctorId === doc.id);
      const docActive = docIssued.find(
        (a) => a.status === AppointmentStatus.IN_CONSULTATION,
      );
      const docWaiting = docIssued.filter(
        (a) =>
          a.status === AppointmentStatus.WAITING ||
          a.status === AppointmentStatus.CHECKED_IN ||
          a.status === AppointmentStatus.CONFIRMED ||
          a.status === AppointmentStatus.BOOKED,
      );
      return {
        doctor: doc,
        totalIssued: docIssued.length,
        activeToken: docActive?.tokenDisplay || '—',
        lastToken: docIssued[docIssued.length - 1]?.tokenDisplay || '—',
        waitingCount: docWaiting.length,
      };
    });
    return {
      todayCount: today.length,
      issuedToday,
      currentToken: activeServing?.tokenDisplay || '—',
      lastIssued: issuedToday[issuedToday.length - 1]?.tokenDisplay || '—',
      onlineCount: onlineToday.length,
      offlineCount: offlineToday.length,
      pendingUnissued: pendingUnissued.length,
      doctorBreakdown,
    };
  }, [appointments, doctors, todayIso]);

  return (
    <div className="space-y-5">
      <div className="admin-glass-surface flex flex-col gap-3 rounded-2xl p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-display text-lg font-semibold text-slate-100">
            Token Management
          </h2>
          <p className="text-xs text-slate-400">
            Live queue sequence overview for {todayIso} (IST) using official ON-xxx and OFF-xxx numbering rules.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => onNavigateTab('queue')}
            className="btn-tactile-primary inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-4 text-xs font-semibold"
          >
            Open Combined Queue
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
          {role === 'super_admin' && (
            <button
              type="button"
              onClick={() => onNavigateTab('settings')}
              className="btn-tactile-secondary inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-4 text-xs font-semibold"
            >
              <Settings className="h-3.5 w-3.5" />
              Token Rules
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="admin-glass-card rounded-2xl p-4">
          <p className="text-[11px] uppercase tracking-wider text-slate-400">Current Active Token</p>
          <p className="mt-1 font-mono text-3xl font-bold tabular-nums text-teal-300">
            {summary.currentToken}
          </p>
        </div>
        <div className="admin-glass-card rounded-2xl p-4">
          <p className="text-[11px] uppercase tracking-wider text-slate-400">Last Issued Today</p>
          <p className="mt-1 font-mono text-3xl font-bold tabular-nums text-cyan-300">
            {summary.lastIssued}
          </p>
        </div>
        <div className="admin-glass-card rounded-2xl p-4">
          <p className="text-[11px] uppercase tracking-wider text-slate-400">Online / Offline Today</p>
          <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-slate-100">
            {summary.onlineCount} <span className="text-slate-500">/</span> {summary.offlineCount}
          </p>
        </div>
        <div className="admin-glass-card rounded-2xl p-4">
          <p className="text-[11px] uppercase tracking-wider text-slate-400">Awaiting Token</p>
          <p className="mt-1 font-mono text-3xl font-bold tabular-nums text-amber-300">
            {summary.pendingUnissued}
          </p>
        </div>
      </div>

      {/* Active Policy Readout */}
      <div className="admin-glass-surface rounded-2xl p-5">
        <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-100">
          <Hash className="h-4 w-4 text-teal-400" />
          Configured Numbering Policy
        </h3>
        <div className="mt-3 grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
          <div className="rounded-xl border border-slate-700/50 bg-[#0d131b] p-3">
            <p className="text-slate-400">Token Prefix</p>
            <p className="mt-1 font-mono text-sm font-bold text-slate-100">
              {settings.tokenPrefix || 'T'} (pad {settings.tokenPadding || 2})
            </p>
          </div>
          <div className="rounded-xl border border-slate-700/50 bg-[#0d131b] p-3">
            <p className="text-slate-400">Reset Policy</p>
            <p className="mt-1 text-sm font-semibold capitalize text-slate-100">
              {settings.tokenResetPolicy || 'daily'}
            </p>
          </div>
          <div className="rounded-xl border border-slate-700/50 bg-[#0d131b] p-3">
            <p className="text-slate-400">Online Prefix</p>
            <p className="mt-1 font-mono text-sm font-bold text-cyan-300">
              {settings.onlineNumberPrefix || 'ON'}-{'0'.repeat(Math.max(1, (settings.numberPadding || 3) - 1))}1
            </p>
          </div>
          <div className="rounded-xl border border-slate-700/50 bg-[#0d131b] p-3">
            <p className="text-slate-400">Offline Prefix</p>
            <p className="mt-1 font-mono text-sm font-bold text-teal-300">
              {settings.offlineNumberPrefix || 'OFF'}-{'0'.repeat(Math.max(1, (settings.numberPadding || 3) - 1))}1
            </p>
          </div>
        </div>
      </div>

      {/* Doctor-Wise Daily Queue Breakdown */}
      {summary.doctorBreakdown.length > 0 && (
        <div className="admin-glass-surface rounded-2xl p-5">
          <h3 className="text-sm font-semibold text-slate-100">
            Doctor-Wise Queue Overview ({todayIso})
          </h3>
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {summary.doctorBreakdown.map((item) => (
              <div
                key={item.doctor.id}
                className="rounded-xl border border-slate-700/50 bg-[#0d131b] p-3.5 text-xs"
              >
                <p className="truncate font-semibold text-slate-100">
                  {item.doctor.fullName}
                </p>
                <p className="truncate text-[11px] text-teal-400">
                  {item.doctor.specialization}
                </p>
                <div className="mt-2.5 flex items-center justify-between gap-2 font-mono text-[11px]">
                  <span className="text-slate-400">
                    Active: <strong className="text-teal-300">{item.activeToken}</strong>
                  </span>
                  <span className="text-slate-400">
                    Waiting: <strong className="text-amber-300">{item.waitingCount}</strong>
                  </span>
                  <span className="text-slate-400">
                    Issued: <strong className="text-slate-200">{item.totalIssued}</strong>
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Today's Issued Token Log */}
      <div className="admin-glass-surface overflow-hidden rounded-2xl">
        <div className="border-b border-slate-700/50 px-5 py-3.5">
          <h3 className="text-sm font-semibold text-slate-100">
            Tokens Issued Today ({summary.issuedToday.length})
          </h3>
        </div>
        {summary.issuedToday.length === 0 ? (
          <p className="px-5 py-8 text-sm text-slate-400">
            No queue tokens have been issued for {todayIso} yet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[620px] text-left text-xs">
              <thead className="bg-[#0d131b] text-[11px] uppercase tracking-wider text-slate-400">
                <tr>
                  <th className="px-5 py-3 font-semibold">Token</th>
                  <th className="px-3 py-3 font-semibold">Number</th>
                  <th className="px-3 py-3 font-semibold">Patient</th>
                  <th className="px-3 py-3 font-semibold">Slot</th>
                  <th className="px-5 py-3 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-700/40">
                {summary.issuedToday.map((apt) => (
                  <tr key={apt.referenceId} className="hover:bg-slate-800/40">
                    <td className="px-5 py-3 font-mono font-bold tabular-nums text-teal-300">
                      {apt.tokenDisplay}
                    </td>
                    <td className="px-3 py-3 font-mono text-slate-300">
                      {apt.appointmentNumber || getBookingType(apt)}
                    </td>
                    <td className="px-3 py-3 font-medium text-slate-100">
                      {apt.patientName}
                    </td>
                    <td className="px-3 py-3 font-mono text-slate-400">
                      {apt.timeSlot}
                    </td>
                    <td className="px-5 py-3 text-slate-200">{apt.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
