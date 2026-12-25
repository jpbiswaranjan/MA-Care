import React from 'react';
import { motion } from 'framer-motion';
import { Hash, Search, ShieldCheck } from 'lucide-react';

interface StatusTrackerSectionProps {
  onOpenTokenStatus: () => void;
}

export const StatusTrackerSection: React.FC<StatusTrackerSectionProps> = ({
  onOpenTokenStatus,
}) => {
  return (
    <section
      id="status"
      className="border-y border-[var(--color-border-hairline)] bg-[var(--color-teal-soft)]/45 py-10 sm:py-12"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
          className="flex flex-col items-start justify-between gap-6 rounded-2xl border border-[var(--color-border-hairline)] bg-white p-6 shadow-xs sm:p-8 lg:flex-row lg:items-center"
        >
          <div className="flex max-w-2xl items-start gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[var(--color-teal-soft)] text-[var(--color-teal-primary)]">
              <Hash className="h-6 w-6" />
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-[var(--color-teal-primary)]">
                MA Care Token Status Checking System
              </p>
              <h2 className="mt-1 font-display text-2xl font-semibold tracking-tight text-[var(--color-ink)] sm:text-3xl">
                Check your appointment &amp; token status online
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-[var(--color-ink-muted)]">
                Enter your unique Request Number to view real-time confirmation status, official appointment number, assigned queue token, date, time, and selected doctor or diagnostic test.
              </p>
              <p className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-[var(--color-ink-muted)]">
                <ShieldCheck className="h-3.5 w-3.5 text-[var(--color-teal-primary)]" />
                Live database lookup · Pending requests stay separate from confirmed appointments
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenTokenStatus}
            className="btn-tactile-primary inline-flex min-h-[50px] w-full shrink-0 items-center justify-center gap-2 rounded-xl px-6 py-3 text-sm font-semibold whitespace-nowrap lg:w-auto"
          >
            <Search className="h-4 w-4" />
            Check Token Status
          </button>
        </motion.div>
      </div>
    </section>
  );
};
