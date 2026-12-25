import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  ExternalLink,
  FlaskConical,
  MessageCircle,
  Search,
  Stethoscope,
  UserCheck,
  XCircle,
} from 'lucide-react';
import {
  AppointmentRecord,
  AppointmentStatus,
  ConfirmationMessageStatus,
  DoctorProfile,
} from '../../types/clinic';
import { parseTimeSlotToMinutes } from '../../lib/queueEngine';
import { formatFullDateFromIso } from '../../lib/schedule';
import { ConfirmModal } from './ConfirmModal';

interface ApproveResult {
  appointmentNumber: string;
  tokenDisplay: string;
  whatsappClickToChatUrl: string;
  patientWhatsappUrl: string;
  whatsappStatus: 'sent' | 'unconfigured' | 'failed';
  confirmationMessageStatus: ConfirmationMessageStatus;
}

interface AdminPendingTabProps {
  appointments: AppointmentRecord[];
  doctors: DoctorProfile[];
  onApprove: (appointment: AppointmentRecord) => Promise<ApproveResult>;
  onDeny: (appointment: AppointmentRecord, reason?: string) => Promise<void>;
  onUpdateConfirmationStatus: (
    referenceId: string,
    status: ConfirmationMessageStatus,
  ) => Promise<void>;
}

export const AdminPendingTab: React.FC<AdminPendingTabProps> = ({
  appointments,
  doctors,
  onApprove,
  onDeny,
  onUpdateConfirmationStatus,
}) => {
  const [search, setSearch] = useState('');
  const [doctorFilter, setDoctorFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | 'DOCTOR' | 'LAB'>('ALL');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lastApproved, setLastApproved] = useState<{
    referenceId: string;
    patientName: string;
    mobileNumber: string;
    appointmentNumber: string;
    tokenDisplay: string;
    patientWhatsappUrl: string;
    whatsappStatus: 'sent' | 'unconfigured' | 'failed';
    confirmationMessageStatus: ConfirmationMessageStatus;
    popupBlocked: boolean;
  } | null>(null);

  const [approveTarget, setApproveTarget] = useState<AppointmentRecord | null>(null);
  const [denyTarget, setDenyTarget] = useState<AppointmentRecord | null>(null);
  const [denyReason, setDenyReason] = useState('');

  const pendingList = useMemo(() => {
    const q = search.trim().toLowerCase();
    return appointments
      .filter((a) => a.status === AppointmentStatus.PENDING_APPROVAL)
      .filter((a) => categoryFilter === 'ALL' || (a.bookingCategory || 'DOCTOR') === categoryFilter)
      .filter((a) => doctorFilter === 'all' || a.doctorId === doctorFilter)
      .filter((a) => {
        if (!q) return true;
        return (
          a.patientName.toLowerCase().includes(q) ||
          a.mobileNumber.toLowerCase().includes(q) ||
          a.referenceId.toLowerCase().includes(q) ||
          a.doctorName.toLowerCase().includes(q) ||
          (a.testName || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (a.date !== b.date) return a.date.localeCompare(b.date);
        return parseTimeSlotToMinutes(a.timeSlot) - parseTimeSlotToMinutes(b.timeSlot);
      });
  }, [appointments, categoryFilter, doctorFilter, search]);

  const recentDecisions = useMemo(
    () =>
      appointments
        .filter((a) => a.status === AppointmentStatus.DENIED)
        .slice(0, 8),
    [appointments],
  );

  const handleConfirmApprove = async () => {
    if (!approveTarget || busyId) return;
    const target = approveTarget;
    setBusyId(target.referenceId);
    setErrorMsg(null);
    try {
      const res = await onApprove(target);
      const waUrl = res.patientWhatsappUrl || res.whatsappClickToChatUrl;
      let popupBlocked = false;
      let finalMsgStatus: ConfirmationMessageStatus = res.confirmationMessageStatus;

      // Save succeeded first — now automatically open WhatsApp to the PATIENT'S registered number
      if (finalMsgStatus !== 'SENT') {
        try {
          const opened = window.open(waUrl, '_blank', 'noopener,noreferrer');
          if (opened) {
            finalMsgStatus = 'OPENED / AWAITING SEND';
            await onUpdateConfirmationStatus(target.referenceId, 'OPENED / AWAITING SEND').catch(() => {});
          } else {
            popupBlocked = true;
          }
        } catch {
          popupBlocked = true;
        }
      }

      setLastApproved({
        referenceId: target.referenceId,
        patientName: target.patientName,
        mobileNumber: target.mobileNumber,
        appointmentNumber: res.appointmentNumber,
        tokenDisplay: res.tokenDisplay,
        patientWhatsappUrl: waUrl,
        whatsappStatus: res.whatsappStatus,
        confirmationMessageStatus: finalMsgStatus,
        popupBlocked,
      });
      setApproveTarget(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to approve online request.');
      setApproveTarget(null);
    } finally {
      setBusyId(null);
    }
  };

  const handleMarkSent = async () => {
    if (!lastApproved) return;
    await onUpdateConfirmationStatus(lastApproved.referenceId, 'SENT');
    setLastApproved({ ...lastApproved, confirmationMessageStatus: 'SENT' });
  };

  const handleConfirmDeny = async () => {
    if (!denyTarget) return;
    setBusyId(denyTarget.referenceId);
    setErrorMsg(null);
    try {
      await onDeny(denyTarget, denyReason.trim() || undefined);
      setDenyTarget(null);
      setDenyReason('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to deny online request.');
      setDenyTarget(null);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-[var(--color-border-hairline)] bg-white p-4 sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-display text-lg font-semibold text-[var(--color-ink)]">
              Pending Online Requests
            </h2>
            <p className="mt-0.5 text-xs text-[var(--color-ink-muted)]">
              Approving atomically confirms the slot, issues an official <span className="font-mono font-semibold">ON-xxx</span> number and queue token, and opens WhatsApp addressed to the <strong>patient’s registered mobile number</strong>.
            </p>
          </div>
          <span className="inline-flex w-fit items-center gap-1.5 rounded-xl bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 border border-amber-200">
            <Clock className="h-3.5 w-3.5" />
            {pendingList.length} Awaiting Approval
          </span>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-ink-muted)]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search patient, mobile, test, or ref…"
              className="w-full rounded-xl border border-[var(--color-border-hairline)] bg-[var(--color-canvas)] py-2.5 pl-9 pr-3 text-sm focus:border-[var(--color-teal-primary)] focus:bg-white focus:outline-none"
            />
          </div>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as 'ALL' | 'DOCTOR' | 'LAB')}
            aria-label="Filter pending requests by category"
            className="w-full rounded-xl border border-[var(--color-border-hairline)] bg-[var(--color-canvas)] px-3 py-2.5 text-sm focus:border-[var(--color-teal-primary)] focus:bg-white focus:outline-none"
          >
            <option value="ALL">All Categories</option>
            <option value="DOCTOR">Doctor Appointment</option>
            <option value="LAB">Laboratory &amp; Diagnostic</option>
          </select>
          <select
            value={doctorFilter}
            onChange={(e) => setDoctorFilter(e.target.value)}
            aria-label="Filter pending requests by doctor"
            className="w-full rounded-xl border border-[var(--color-border-hairline)] bg-[var(--color-canvas)] px-3 py-2.5 text-sm focus:border-[var(--color-teal-primary)] focus:bg-white focus:outline-none"
          >
            <option value="all">All Doctors / Lab Services</option>
            {doctors.map((d) => (
              <option key={d.id} value={d.id}>
                {d.fullName} — {d.specialization}
              </option>
            ))}
          </select>
        </div>
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-800">
          {errorMsg}
        </div>
      )}

      {lastApproved && (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/90 p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" />
            <div>
              <p className="text-sm font-semibold text-emerald-900">
                Approved {lastApproved.patientName} ({lastApproved.mobileNumber}) —{' '}
                <span className="font-mono">{lastApproved.appointmentNumber}</span> · Token{' '}
                <span className="font-mono">{lastApproved.tokenDisplay}</span>
              </p>
              <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-emerald-800">
                <span className="rounded-md bg-white px-2 py-0.5 font-mono text-[10px] font-bold border border-emerald-200 text-emerald-900">
                  Patient WhatsApp: {lastApproved.confirmationMessageStatus}
                </span>
                {lastApproved.confirmationMessageStatus === 'SENT'
                  ? 'Confirmation marked sent.'
                  : lastApproved.popupBlocked
                    ? 'Browser blocked automatic popup — click Re-open Patient WhatsApp to send confirmation manually.'
                    : 'WhatsApp opened to the patient’s number. Review and press Send inside WhatsApp.'}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <a
              href={lastApproved.patientWhatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => {
                if (
                  lastApproved.confirmationMessageStatus === 'NOT SENT' ||
                  lastApproved.confirmationMessageStatus === 'FAILED'
                ) {
                  void onUpdateConfirmationStatus(
                    lastApproved.referenceId,
                    'OPENED / AWAITING SEND',
                  );
                  setLastApproved({
                    ...lastApproved,
                    confirmationMessageStatus: 'OPENED / AWAITING SEND',
                  });
                }
              }}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#16794B] px-3.5 py-2 text-xs font-semibold text-white hover:opacity-95"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              Re-open Patient WhatsApp
              <ExternalLink className="h-3 w-3" />
            </a>
            {lastApproved.confirmationMessageStatus !== 'SENT' && (
              <button
                type="button"
                onClick={() => void handleMarkSent()}
                className="rounded-xl border border-emerald-400 bg-white px-3 py-2 text-xs font-semibold text-emerald-900 hover:bg-emerald-100/60"
              >
                Mark as Sent
              </button>
            )}
            <button
              type="button"
              onClick={() => setLastApproved(null)}
              className="rounded-xl border border-emerald-300 bg-white px-3 py-2 text-xs font-medium text-emerald-800 hover:bg-emerald-100/50"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {pendingList.length === 0 ? (
        <div className="rounded-2xl border border-[var(--color-border-hairline)] bg-white px-6 py-12 text-center">
          <UserCheck className="mx-auto h-8 w-8 text-[var(--color-teal-primary)]/50" />
          <p className="mt-3 font-display text-base font-semibold text-[var(--color-ink)]">
            No pending online requests
          </p>
          <p className="mt-1 text-xs text-[var(--color-ink-muted)]">
            New online Doctor or Laboratory bookings from the Ma Care website will appear here for review before confirmation.
          </p>
        </div>
      ) : (
        <div className="grid gap-3">
          {pendingList.map((apt) => {
            const isLab = apt.bookingCategory === 'LAB';
            return (
              <div
                key={apt.referenceId}
                className="rounded-2xl border border-amber-200/80 bg-white p-4 shadow-xs sm:p-5"
              >
                <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center rounded-md bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-900">
                        Pending Approval
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold border ${
                          isLab
                            ? 'bg-purple-50 text-purple-800 border-purple-200'
                            : 'bg-teal-50 text-teal-800 border-teal-200'
                        }`}
                      >
                        {isLab ? <FlaskConical className="h-3 w-3" /> : <Stethoscope className="h-3 w-3" />}
                        {isLab ? 'Laboratory & Diagnostic' : 'Doctor Appointment'}
                      </span>
                      <span className="font-mono text-xs font-semibold text-[var(--color-ink-muted)]">
                        Ref: {apt.referenceId}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                      <h3 className="font-display text-base font-semibold text-[var(--color-ink)]">
                        {apt.patientName}
                      </h3>
                      <span className="text-xs font-medium text-[var(--color-ink-muted)]">
                        {apt.mobileNumber} · Age {apt.age}
                      </span>
                    </div>

                    <p className="text-xs text-[var(--color-ink)]">
                      <span className="font-semibold">
                        {isLab ? apt.testName || apt.doctorName : apt.doctorName}
                      </span>{' '}
                      ({isLab ? apt.testCategory || apt.specialization : apt.specialization})
                      {' · '}
                      <span className="font-medium">
                        {apt.appointmentDay}, {formatFullDateFromIso(apt.date)}
                      </span>
                      {' · '}
                      <span className="font-mono font-semibold text-[var(--color-teal-primary)]">
                        {apt.timeSlot}
                      </span>
                    </p>

                    {isLab && apt.referringDoctor && (
                      <p className="text-xs text-[var(--color-ink-muted)]">
                        Referring Doctor: {apt.referringDoctor}
                      </p>
                    )}

                    {apt.reason && (
                      <p className="text-xs text-[var(--color-ink-muted)]">
                        Notes / Reason: {apt.reason}
                      </p>
                    )}
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={busyId === apt.referenceId}
                      onClick={() => setApproveTarget(apt)}
                      className="btn-tactile-primary inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold disabled:opacity-50"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      Approve
                    </button>
                    <button
                      type="button"
                      disabled={busyId === apt.referenceId}
                      onClick={() => {
                        setDenyReason('');
                        setDenyTarget(apt);
                      }}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-red-200 bg-white px-4 py-2 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
                    >
                      <XCircle className="h-4 w-4" />
                      Deny
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {recentDecisions.length > 0 && (
        <div className="rounded-2xl border border-[var(--color-border-hairline)] bg-white p-4 sm:p-5">
          <h3 className="font-display text-sm font-semibold text-[var(--color-ink)]">
            Recently Denied Requests (Retained in History)
          </h3>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--color-border-hairline)] text-[var(--color-ink-muted)]">
                  <th className="py-2 pr-3 font-medium">Reference</th>
                  <th className="py-2 pr-3 font-medium">Patient</th>
                  <th className="py-2 pr-3 font-medium">Requested Slot</th>
                  <th className="py-2 pr-3 font-medium">Reviewed By</th>
                  <th className="py-2 font-medium">Note</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border-hairline)]">
                {recentDecisions.map((d) => (
                  <tr key={d.referenceId}>
                    <td className="py-2.5 pr-3 font-mono text-[var(--color-ink-muted)]">
                      {d.referenceId}
                    </td>
                    <td className="py-2.5 pr-3 font-medium">{d.patientName}</td>
                    <td className="py-2.5 pr-3">
                      {d.date} · {d.timeSlot}
                    </td>
                    <td className="py-2.5 pr-3 text-[var(--color-ink-muted)]">
                      {d.decidedBy || 'Admin'}
                    </td>
                    <td className="py-2.5 text-[var(--color-ink-muted)]">
                      {d.notes || '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(approveTarget)}
        title="Approve Online Appointment?"
        description={
          approveTarget
            ? `Approve ${approveTarget.patientName} (${approveTarget.mobileNumber}) for ${
                approveTarget.bookingCategory === 'LAB'
                  ? approveTarget.testName || approveTarget.doctorName
                  : approveTarget.doctorName
              } on ${approveTarget.date} at ${approveTarget.timeSlot}? This confirms the slot, issues ON-xxx and token, and opens WhatsApp addressed to the patient's mobile number.`
            : ''
        }
        confirmLabel="Approve & Open Patient WhatsApp"
        busy={Boolean(busyId)}
        onConfirm={() => void handleConfirmApprove()}
        onCancel={() => setApproveTarget(null)}
      />

      {denyTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0c1d1f]/60 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          onClick={() => !busyId && setDenyTarget(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-[var(--color-border-hairline)] bg-white p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="font-display text-lg font-semibold text-[var(--color-ink)]">
              Deny Online Request
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-[var(--color-ink-muted)]">
              Denying <span className="font-semibold text-[var(--color-ink)]">{denyTarget.patientName}</span> ({denyTarget.referenceId}) releases the reserved slot capacity immediately. The record stays preserved in clinic history.
            </p>
            <label className="mt-4 block text-xs font-medium text-[var(--color-ink)]">
              Reason / Note (optional)
              <textarea
                rows={3}
                value={denyReason}
                onChange={(e) => setDenyReason(e.target.value)}
                placeholder="e.g., Slot unavailable; requested patient to rebook."
                className="mt-1.5 w-full rounded-xl border border-[var(--color-border-hairline)] bg-[var(--color-canvas)] px-3 py-2 text-sm focus:border-[var(--color-teal-primary)] focus:bg-white focus:outline-none"
              />
            </label>
            <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                disabled={Boolean(busyId)}
                onClick={() => setDenyTarget(null)}
                className="btn-tactile-secondary min-h-[40px] rounded-xl px-4 py-2 text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={Boolean(busyId)}
                onClick={() => void handleConfirmDeny()}
                className="min-h-[40px] rounded-xl bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-60"
              >
                {busyId ? 'Denying…' : 'Deny Request'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
