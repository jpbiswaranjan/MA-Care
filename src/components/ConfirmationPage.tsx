import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Check,
  Clock,
  Copy,
  Home,
  MessageCircle,
  Phone,
  Printer,
} from 'lucide-react';
import {
  buildPatientRequestWhatsAppText,
  buildWhatsAppClickToChat,
  formatBookingCategoryLabel,
} from '../lib/booking';
import { formatFullDateFromIso } from '../lib/schedule';
import { AppointmentStatus, ConfirmedAppointment } from '../types/clinic';
import { MaCareLogo } from './MaCareLogo';

interface ConfirmationPageProps {
  appointment: ConfirmedAppointment;
  clinicPhone: string;
  onReturnHome: () => void;
}

export const ConfirmationPage: React.FC<ConfirmationPageProps> = ({
  appointment,
  clinicPhone,
  onReturnHome,
}) => {
  const [copiedRef, setCopiedRef] = useState(false);
  const [redirectState, setRedirectState] = useState<'scheduled' | 'attempted' | 'blocked'>('scheduled');
  const autoRedirectedRef = useRef<string | null>(null);

  const isPending = appointment.status === AppointmentStatus.PENDING_APPROVAL;
  const isLab = appointment.bookingCategory === 'LAB';
  const categoryLabel = formatBookingCategoryLabel(appointment.bookingCategory);
  const doctorOrTestLabel = isLab
    ? appointment.testName || appointment.doctorName
    : appointment.doctorName;
  const officialPhoneDisplay = '+91 90783 47740';
  const officialPhoneTel = 'tel:+919078347740';
  const formattedAppointmentDate = `${appointment.appointmentDay}, ${formatFullDateFromIso(appointment.date)}`;

  const requestWhatsappUrl =
    appointment.whatsappResult.clickToChatUrl ||
    buildWhatsAppClickToChat({
      clinicWhatsappDigits: '919078347740',
      message: buildPatientRequestWhatsAppText({
        patientName: appointment.patientName,
        mobileNumber: appointment.mobileNumber,
        referenceId: appointment.referenceId,
        bookingCategory: appointment.bookingCategory || 'DOCTOR',
        doctorOrTestName: doctorOrTestLabel,
        specialization: appointment.specialization,
        date: appointment.date,
        timeSlot: appointment.timeSlot,
      }),
    });

  // Automatically open WhatsApp to Ma Care (+91 90783 47740) once after saving a pending request
  useEffect(() => {
    if (!isPending) return;
    if (autoRedirectedRef.current === appointment.referenceId) return;
    autoRedirectedRef.current = appointment.referenceId;

    const timer = window.setTimeout(() => {
      try {
        const opened = window.open(requestWhatsappUrl, '_blank', 'noopener,noreferrer');
        setRedirectState(opened ? 'attempted' : 'blocked');
      } catch {
        setRedirectState('blocked');
      }
    }, 1400);

    return () => window.clearTimeout(timer);
  }, [isPending, appointment.referenceId, requestWhatsappUrl]);

  const handleCopyRef = async () => {
    try {
      await navigator.clipboard.writeText(appointment.referenceId);
      setCopiedRef(true);
      setTimeout(() => setCopiedRef(false), 2000);
    } catch {
      setCopiedRef(false);
    }
  };

  return (
    <main className="min-h-[calc(100vh-4rem)] bg-[var(--color-canvas)] py-10 sm:py-16">
      <div className="mx-auto max-w-2xl px-4 sm:px-6">
        <motion.article
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
          className="print-sheet card-soft-depth overflow-hidden rounded-3xl p-6 sm:p-10"
        >
          {/* Official Ma Care Logo & Success State */}
          <div className="flex flex-col items-center text-center">
            <MaCareLogo size={68} className="shadow-sm" />

            <motion.div
              initial={{ scale: 0.72, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{
                type: 'spring',
                stiffness: 320,
                damping: 22,
                delay: 0.08,
              }}
              className={`mt-5 inline-flex h-14 w-14 items-center justify-center rounded-full ring-4 ${
                isPending
                  ? 'bg-amber-100 text-amber-800 ring-amber-100/60'
                  : 'bg-[var(--color-teal-soft)] text-[var(--color-teal-primary)] ring-[var(--color-teal-soft)]/60'
              }`}
            >
              {isPending ? (
                <Clock className="h-7 w-7" aria-hidden="true" />
              ) : (
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="h-7 w-7"
                  aria-hidden="true"
                >
                  <motion.path
                    d="M20 6 9 17l-5-5"
                    initial={{ pathLength: 0 }}
                    animate={{ pathLength: 1 }}
                    transition={{
                      duration: 0.48,
                      delay: 0.2,
                      ease: [0.16, 1, 0.3, 1],
                    }}
                  />
                </svg>
              )}
            </motion.div>

            <motion.h1
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.32, delay: 0.16, ease: [0.16, 1, 0.3, 1] }}
              className="mt-4 font-display text-2xl font-semibold tracking-tight text-[var(--color-ink)] sm:text-3xl"
            >
              {isPending
                ? 'Your Appointment Request Has Been Received!'
                : 'Congratulations! Your Appointment Is Confirmed.'}
            </motion.h1>
            <motion.p
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.32, delay: 0.22, ease: [0.16, 1, 0.3, 1] }}
              className="mt-2.5 max-w-lg text-sm leading-relaxed text-[var(--color-ink-muted)] sm:text-base"
            >
              {isPending
                ? 'Your request has been successfully submitted to Ma Care. It is currently in the waiting list and is awaiting approval from the clinic administrator. Your appointment is not confirmed yet.'
                : 'Your appointment has been officially confirmed by Ma Care.'}
            </motion.p>
          </div>

          {/* Request Number (Pending) or Official Token (Confirmed) */}
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.42, delay: 0.28, ease: [0.16, 1, 0.3, 1] }}
            className={`mt-8 rounded-2xl border px-6 py-6 text-center ${
              isPending
                ? 'border-amber-200 bg-amber-50'
                : 'border-[var(--color-teal-primary)]/20 bg-[var(--color-teal-soft)]'
            }`}
          >
            <p
              className={`text-xs font-semibold tracking-wider ${
                isPending ? 'text-amber-800' : 'text-[var(--color-teal-primary)]'
              }`}
            >
              {isPending ? 'WAITING LIST – PENDING APPROVAL' : 'YOUR APPOINTMENT TOKEN'}
            </p>
            <motion.p
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.38, delay: 0.36, ease: [0.16, 1, 0.3, 1] }}
              className={`mt-1 font-mono font-semibold tracking-tight tabular-nums ${
                isPending
                  ? 'text-2xl text-amber-950 sm:text-3xl'
                  : 'text-5xl text-[var(--color-teal-primary)] sm:text-6xl'
              }`}
            >
              {isPending ? appointment.referenceId : appointment.tokenDisplay}
            </motion.p>
            {isPending ? (
              <p className="mt-2 text-xs text-amber-800">
                Request Number shown above. Official appointment number and token are assigned only after clinic approval.
              </p>
            ) : appointment.appointmentNumber ? (
              <p className="mt-2 font-mono text-sm font-semibold text-[var(--color-teal-primary)]">
                Official Appointment No: {appointment.appointmentNumber}
              </p>
            ) : null}
          </motion.div>

          {/* Auto-Redirect Status Banner (Pending Only) */}
          {isPending && (
            <div className="mt-5 rounded-xl border border-[#b6dfd9] bg-[#eef8f6] p-4 text-xs leading-relaxed text-[#084c46] sm:text-sm">
              <p className="font-semibold text-[var(--color-teal-primary)]">
                {redirectState === 'scheduled'
                  ? 'Opening WhatsApp to Ma Care (+91 90783 47740)…'
                  : redirectState === 'attempted'
                    ? 'WhatsApp opened for Ma Care (+91 90783 47740).'
                    : 'Automatic WhatsApp popup was blocked by your browser.'}
              </p>
              <p className="mt-1">
                {redirectState === 'blocked'
                  ? 'Your request is safely saved in the Ma Care waiting list. Tap Open WhatsApp below to send your request details to +91 90783 47740.'
                  : 'Please review the pre-filled message in WhatsApp and press Send. Opening WhatsApp does not send a message automatically or confirm your appointment; your request remains safely saved.'}
              </p>
            </div>
          )}

          {/* Current Patient Appointment Details Only */}
          <motion.dl
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, delay: 0.4, ease: [0.16, 1, 0.3, 1] }}
            className="mt-8 grid grid-cols-1 gap-x-6 gap-y-5 border-y border-[var(--color-border-hairline)] py-6 text-sm sm:grid-cols-2"
          >
            <div>
              <dt className="text-xs font-medium text-[var(--color-ink-muted)]">
                Patient Name
              </dt>
              <dd className="mt-1 font-semibold text-[var(--color-ink)]">
                {appointment.patientName}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-[var(--color-ink-muted)]">
                {isPending ? 'Request Status' : 'Booking Status'}
              </dt>
              <dd
                className={`mt-1 font-semibold ${
                  isPending ? 'text-amber-800' : 'text-[var(--color-teal-primary)]'
                }`}
              >
                {isPending ? 'WAITING LIST – PENDING APPROVAL' : 'CONFIRMED'}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-[var(--color-ink-muted)]">
                Booking Category
              </dt>
              <dd className="mt-1 font-semibold text-[var(--color-ink)]">
                {categoryLabel}
              </dd>
            </div>
            {!isPending && appointment.appointmentNumber && (
              <div>
                <dt className="text-xs font-medium text-[var(--color-ink-muted)]">
                  Official Appointment Number
                </dt>
                <dd className="mt-1 font-mono font-semibold text-[var(--color-ink)]">
                  {appointment.appointmentNumber}
                </dd>
              </div>
            )}
            <div>
              <dt className="text-xs font-medium text-[var(--color-ink-muted)]">
                {isLab ? 'Selected Test / Service' : 'Doctor’s Name'}
              </dt>
              <dd className="mt-1 font-medium text-[var(--color-ink)]">
                {doctorOrTestLabel}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-[var(--color-ink-muted)]">
                {isLab ? 'Test Category' : 'Specialization'}
              </dt>
              <dd className="mt-1 font-medium text-[var(--color-ink)]">
                {isLab ? appointment.testCategory || appointment.specialization : appointment.specialization}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-[var(--color-ink-muted)]">
                Appointment Day &amp; Date
              </dt>
              <dd className="mt-1 font-medium text-[var(--color-ink)]">
                {formattedAppointmentDate}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-[var(--color-ink-muted)]">
                Appointment Time
              </dt>
              <dd className="mt-1 font-mono font-semibold tabular-nums text-[var(--color-ink)]">
                {appointment.timeSlot}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-[var(--color-ink-muted)]">
                Request Number
              </dt>
              <dd className="mt-1 flex items-center gap-2">
                <span className="font-mono text-sm font-semibold tabular-nums text-[var(--color-ink)]">
                  {appointment.referenceId}
                </span>
                <button
                  type="button"
                  onClick={handleCopyRef}
                  className="no-print inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--color-border-hairline)] bg-white text-[var(--color-ink-muted)] hover:bg-[var(--color-surface-muted)]"
                  aria-label="Copy request number"
                >
                  {copiedRef ? (
                    <Check className="h-3.5 w-3.5 text-[var(--color-teal-primary)]" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                </button>
              </dd>
            </div>
            {isLab && appointment.referringDoctor ? (
              <div>
                <dt className="text-xs font-medium text-[var(--color-ink-muted)]">
                  Referring Doctor
                </dt>
                <dd className="mt-1 text-[var(--color-ink)]">
                  {appointment.referringDoctor}
                </dd>
              </div>
            ) : null}
            <div className="sm:col-span-2">
              <dt className="text-xs font-medium text-[var(--color-ink-muted)]">
                {isLab ? 'Additional Information' : 'Reason for Checkup'}
              </dt>
              <dd className="mt-1 text-[var(--color-ink)]">
                {appointment.reason?.trim() || 'Not specified'}
              </dd>
            </div>
          </motion.dl>

          {/* Honest Queue Explanation */}
          <p className="mt-5 text-xs leading-relaxed text-[var(--color-ink-muted)]">
            {isPending
              ? `Keep your Request Number (${appointment.referenceId}) to check approval status anytime in the Status Tracker below.`
              : `Please note: Your token (${appointment.tokenDisplay}) represents your booking’s queue reference for ${formattedAppointmentDate}, not a guaranteed exact consultation time.`}{' '}
            For help, call Ma Care at{' '}
            <a
              href={`tel:${clinicPhone.replace(/[^\d+]/g, '')}`}
              className="font-semibold text-[var(--color-teal-primary)] hover:underline"
            >
              {clinicPhone}
            </a>
            .
          </p>

          {/* Actions */}
          <div className="no-print mt-8 flex flex-col gap-3 sm:flex-row">
            <button
              type="button"
              onClick={onReturnHome}
              className="btn-tactile-primary flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold"
            >
              <Home className="h-4 w-4" />
              Return to Home
            </button>
            <a
              href={requestWhatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-tactile-secondary flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold"
            >
              <MessageCircle className="h-4 w-4 text-[var(--color-teal-primary)]" />
              {isPending ? 'Open WhatsApp (+91 90783 47740)' : 'Message Ma Care'}
            </a>
            <button
              type="button"
              onClick={() => window.print()}
              className="btn-tactile-secondary flex min-h-[48px] items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold"
            >
              <Printer className="h-4 w-4" />
              Print
            </button>
          </div>
        </motion.article>

        {/* Visually Separate Inquiry Contact Section (Waiting List Only) */}
        {isPending && (
          <motion.section
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, delay: 0.2, ease: [0.16, 1, 0.3, 1] }}
            aria-labelledby="waiting-list-contact-heading"
            className="no-print card-soft-depth mt-6 rounded-3xl border border-[var(--color-border-hairline)] bg-white p-6 sm:p-8"
          >
            <div className="text-center sm:text-left">
              <h2
                id="waiting-list-contact-heading"
                className="font-display text-xl font-semibold tracking-tight text-[var(--color-ink)] sm:text-2xl"
              >
                Need More Information or Have Any Questions?
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-[var(--color-ink-muted)]">
                For further information, appointment-related inquiries or assistance, please contact Ma Care.
              </p>
            </div>

            <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <a
                href={officialPhoneTel}
                className="btn-tactile-primary flex min-h-[54px] items-center justify-center gap-2.5 rounded-xl px-5 py-3 text-sm font-semibold"
              >
                <Phone className="h-4 w-4 shrink-0" />
                <span className="flex flex-col items-start leading-tight">
                  <span>Call Ma Care</span>
                  <span className="font-mono text-xs font-medium opacity-90">
                    {officialPhoneDisplay}
                  </span>
                </span>
              </a>
              <a
                href={requestWhatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex min-h-[54px] items-center justify-center gap-2.5 rounded-xl border border-[#16794B]/25 bg-[#16794B] px-5 py-3 text-sm font-semibold text-white shadow-sm transition-all hover:opacity-95 active:scale-[0.98]"
              >
                <MessageCircle className="h-4 w-4 shrink-0" />
                <span className="flex flex-col items-start leading-tight">
                  <span>Chat on WhatsApp</span>
                  <span className="font-mono text-xs font-medium opacity-90">
                    {officialPhoneDisplay}
                  </span>
                </span>
              </a>
            </div>

            <p className="mt-4 text-center text-xs leading-relaxed text-[var(--color-ink-muted)] sm:text-left">
              This WhatsApp option is for notifications and inquiries only and does not confirm your appointment. Opening WhatsApp does not send a message automatically—please tap <strong>Send</strong> inside WhatsApp. Your appointment stays <strong>WAITING LIST – PENDING APPROVAL</strong> until approved by the Ma Care administrator.
            </p>
          </motion.section>
        )}
      </div>
    </main>
  );
};
