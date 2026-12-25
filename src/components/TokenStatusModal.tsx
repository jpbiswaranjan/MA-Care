import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertCircle, Hash, Loader2, Phone, Search, ShieldCheck, X } from 'lucide-react';
import { lookupAppointmentStatus } from '../lib/booking';
import { PublicStatusRecord } from '../types/clinic';

interface TokenStatusModalProps {
  open: boolean;
  latestReferenceId?: string;
  clinicPhone: string;
  onClose: () => void;
}

export const TokenStatusModal: React.FC<TokenStatusModalProps> = ({
  open,
  latestReferenceId,
  clinicPhone,
  onClose,
}) => {
  const [referenceInput, setReferenceInput] = useState(latestReferenceId || '');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [record, setRecord] = useState<PublicStatusRecord | null>(null);

  useEffect(() => {
    if (latestReferenceId) {
      setReferenceInput(latestReferenceId);
    }
  }, [latestReferenceId]);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = referenceInput.trim().toUpperCase();
    setError(null);
    setNotFound(false);
    setRecord(null);

    if (!cleaned) {
      setError('Please enter your Request Number (for example, MC-261224-ABCD2345).');
      return;
    }

    // Honest privacy notice if user enters a non-unique token or appointment prefix
    if (/^(#|ON-|OFF-)/i.test(cleaned)) {
      setError(
        `For patient privacy, online lookup requires your unique Request Number (MC-…). Please check your confirmation message or call ${clinicPhone} for desk assistance.`,
      );
      return;
    }

    setLoading(true);
    try {
      const result = await lookupAppointmentStatus(cleaned);
      if (!result) {
        setNotFound(true);
      } else {
        setRecord(result);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not look up that booking reference right now.',
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#091516]/65 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="token-modal-title"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 14 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 10 }}
            transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="relative max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-[var(--color-border-hairline)] bg-white p-6 shadow-2xl sm:p-8"
          >
            <button
              type="button"
              onClick={onClose}
              className="absolute right-4 top-4 inline-flex h-10 w-10 items-center justify-center rounded-full border border-[var(--color-border-hairline)] bg-white text-[var(--color-ink)] transition-colors hover:bg-[var(--color-surface-muted)]"
              aria-label="Close token status checker"
            >
              <X className="h-5 w-5" />
            </button>

            <div className="flex items-center gap-3 pr-10">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[var(--color-teal-soft)] text-[var(--color-teal-primary)]">
                <Hash className="h-5 w-5" />
              </div>
              <div>
                <h2
                  id="token-modal-title"
                  className="font-display text-2xl font-semibold text-[var(--color-ink)]"
                >
                  Check Token Status
                </h2>
                <p className="text-xs text-[var(--color-ink-muted)]">
                  Enter your Request Number (e.g., MC-261224-ABCD2345)
                </p>
              </div>
            </div>

            <form
              onSubmit={handleLookup}
              className="mt-6 flex flex-col gap-3 sm:flex-row"
            >
              <label htmlFor="modal-status-ref-input" className="sr-only">
                Request Number
              </label>
              <input
                id="modal-status-ref-input"
                type="text"
                value={referenceInput}
                onChange={(e) => setReferenceInput(e.target.value.toUpperCase())}
                placeholder="Enter Request Number (MC-...)"
                autoFocus
                className="input-field h-12 flex-1 rounded-xl border border-[var(--color-border-hairline)] bg-[var(--color-canvas)] px-4 font-mono text-sm uppercase tracking-wide text-[var(--color-ink)] placeholder:font-sans placeholder:normal-case placeholder:tracking-normal placeholder:text-[var(--color-ink-muted)]/60"
              />
              <button
                type="submit"
                disabled={loading}
                className="btn-tactile-primary inline-flex h-12 shrink-0 items-center justify-center gap-2 rounded-xl px-6 text-sm font-semibold whitespace-nowrap disabled:opacity-60"
              >
                {loading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Search className="h-4 w-4" />
                )}
                Check Status
              </button>
            </form>

            <p className="mt-3 flex items-center gap-1.5 text-xs text-[var(--color-ink-muted)]">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[var(--color-teal-primary)]" />
              Patient names, mobile numbers, and private notes are protected and never exposed publicly.
            </p>

            <AnimatePresence mode="wait">
              {error && (
                <motion.div
                  key="modal-status-error"
                  initial={{ opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.18 }}
                  role="alert"
                  className="mt-5 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" />
                  <span>{error}</span>
                </motion.div>
              )}

              {notFound && (
                <motion.div
                  key="modal-status-notfound"
                  initial={{ opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.18 }}
                  className="mt-5 rounded-xl border border-[var(--color-border-hairline)] bg-[var(--color-canvas)] px-4 py-4 text-sm text-[var(--color-ink-muted)]"
                >
                  No appointment record matched that Request Number. Double-check the code from your request screen or contact MA Care Polyclinic at{' '}
                  <a
                    href={`tel:${clinicPhone.replace(/[^\d+]/g, '')}`}
                    className="font-mono font-semibold text-[var(--color-teal-primary)] hover:underline"
                  >
                    {clinicPhone}
                  </a>
                  .
                </motion.div>
              )}

              {record && (
                <motion.div
                  key="modal-status-record"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
                  className="mt-6 rounded-2xl border border-[var(--color-border-hairline)] bg-[var(--color-canvas)] p-5 sm:p-6"
                >
                  <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--color-border-hairline)] pb-4">
                    <div>
                      <p className="text-xs font-medium text-[var(--color-ink-muted)]">
                        {record.status === 'Pending Approval'
                          ? 'Waiting List Status'
                          : record.status === 'Denied'
                            ? 'Request Outcome'
                            : 'Assigned Queue Token'}
                      </p>
                      <p
                        className={`mt-1 font-mono font-semibold tabular-nums ${
                          record.status === 'Pending Approval'
                            ? 'text-lg text-amber-800 sm:text-xl'
                            : record.status === 'Denied'
                              ? 'text-lg text-rose-700 sm:text-xl'
                              : 'text-3xl text-[var(--color-teal-primary)]'
                        }`}
                      >
                        {record.status === 'Pending Approval'
                          ? 'WAITING LIST – PENDING APPROVAL'
                          : record.status === 'Denied'
                            ? 'DENIED'
                            : record.tokenDisplay || '—'}
                      </p>
                      {record.appointmentNumber && (
                        <p className="mt-1 font-mono text-xs font-semibold text-[var(--color-ink)]">
                          Official Appointment No: {record.appointmentNumber}
                          {record.bookingType ? ` · ${record.bookingType}` : ''}
                        </p>
                      )}
                    </div>
                    <div className="text-left sm:text-right">
                      <p className="text-xs font-medium text-[var(--color-ink-muted)]">
                        Request Number
                      </p>
                      <p className="mt-1 font-mono text-sm font-semibold text-[var(--color-ink)]">
                        {record.referenceId}
                      </p>
                    </div>
                  </div>

                  {record.status === 'Pending Approval' && (
                    <p className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs leading-relaxed text-amber-900">
                      Your appointment is not confirmed yet. It is awaiting approval from the MA Care clinic administrator. Your official appointment number and token will appear here after approval.
                    </p>
                  )}

                  {record.status === 'Denied' && (
                    <p className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs leading-relaxed text-rose-900">
                      This request was not approved. Please call {clinicPhone} or submit a new request for an open slot.
                    </p>
                  )}

                  {record.status === 'Confirmed' && (
                    <p className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-900">
                      Your Appointment Is Confirmed.
                    </p>
                  )}

                  <dl className="mt-4 grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
                    <div>
                      <dt className="text-xs text-[var(--color-ink-muted)]">
                        Appointment Date &amp; Time
                      </dt>
                      <dd className="mt-0.5 font-mono font-medium tabular-nums text-[var(--color-ink)]">
                        {record.appointmentDay
                          ? `${record.appointmentDay}, ${record.date} · ${record.timeSlot}`
                          : `${record.date} · ${record.timeSlot}`}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-[var(--color-ink-muted)]">
                        Queue Progress ({record.date})
                      </dt>
                      <dd className="mt-0.5 font-mono font-medium tabular-nums text-[var(--color-ink)]">
                        {record.status === 'Pending Approval'
                          ? 'Assigned after approval'
                          : record.status === 'Denied'
                            ? 'No token assigned'
                            : record.currentServingSequence && record.tokenNumber > 0
                              ? `${record.tokenNumber} of ${record.currentServingSequence} issued`
                              : `Token ${record.tokenDisplay || '—'}`}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-[var(--color-ink-muted)]">
                        Booking Category
                      </dt>
                      <dd className="mt-0.5 font-medium text-[var(--color-ink)]">
                        {record.bookingCategory === 'LAB'
                          ? 'Laboratory & Diagnostic'
                          : 'Doctor Appointment'}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-[var(--color-ink-muted)]">
                        {record.bookingCategory === 'LAB' ? 'Test / Service' : 'Doctor'}
                      </dt>
                      <dd className="mt-0.5 font-medium text-[var(--color-ink)]">
                        {record.bookingCategory === 'LAB'
                          ? record.testName || record.doctorName
                          : record.doctorName}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-[var(--color-ink-muted)]">
                        {record.bookingCategory === 'LAB'
                          ? 'Test Category'
                          : record.specialization
                            ? 'Specialization'
                            : 'Service'}
                      </dt>
                      <dd className="mt-0.5 font-medium text-[var(--color-ink)]">
                        {record.bookingCategory === 'LAB'
                          ? record.testCategory || record.serviceName
                          : record.specialization || record.serviceName}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-[var(--color-ink-muted)]">
                        Status
                      </dt>
                      <dd className="mt-0.5 font-semibold text-[var(--color-ink)]">
                        {record.status}
                      </dd>
                    </div>
                  </dl>
                </motion.div>
              )}
            </AnimatePresence>

            <div className="mt-6 flex items-center justify-between gap-3 border-t border-[var(--color-border-hairline)] pt-4 text-xs text-[var(--color-ink-muted)]">
              <span>Need help finding your Request Number?</span>
              <a
                href={`tel:${clinicPhone.replace(/[^\d+]/g, '')}`}
                className="inline-flex items-center gap-1.5 font-semibold text-[var(--color-teal-primary)] hover:underline whitespace-nowrap shrink-0"
              >
                <Phone className="h-3.5 w-3.5" />
                {clinicPhone}
              </a>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
