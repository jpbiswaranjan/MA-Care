import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Calendar,
  ChevronDown,
  Loader2,
  MapPin,
  Moon,
  RefreshCw,
  Sun,
  Sunrise,
  Sunset,
} from 'lucide-react';
import { fetchSlotAvailability } from '../lib/booking';
import {
  formatCompactDateParts,
  formatDayAndFullDate,
  getDoctorAvailableDates,
  getDoctorSlotsForDate,
  groupSlotsByPeriod,
} from '../lib/schedule';
import {
  DoctorProfile,
  SlotAvailabilityInfo,
  TimePeriod,
} from '../types/clinic';

interface DoctorsSectionProps {
  doctors: DoctorProfile[];
  onSelectDoctorSlot: (params: {
    specialization: string;
    doctorId: string;
    date?: string;
    timeSlot?: string;
  }) => void;
  eyebrow?: string;
  headline?: string;
  subheadline?: string;
}

const PERIOD_ICON: Record<TimePeriod, React.ComponentType<{ className?: string }>> = {
  Morning: Sunrise,
  Afternoon: Sun,
  Evening: Sunset,
  Night: Moon,
};

function getDoctorInitials(name: string): string {
  const cleaned = name
    .replace(/^dr\.?\s+/i, '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (cleaned.length === 0) return 'DR';
  if (cleaned.length === 1) return cleaned[0].slice(0, 2).toUpperCase();
  return `${cleaned[0][0]}${cleaned[cleaned.length - 1][0]}`.toUpperCase();
}

interface CompactDoctorCardProps {
  doctor: DoctorProfile;
  index: number;
  onSelectDoctorSlot: DoctorsSectionProps['onSelectDoctorSlot'];
}

const CompactDoctorCard: React.FC<CompactDoctorCardProps> = ({
  doctor,
  index,
  onSelectDoctorSlot,
}) => {
  const dates = useMemo(() => getDoctorAvailableDates(doctor, 28, 6), [doctor]);
  const [selectedDate, setSelectedDate] = useState<string>(dates[0]?.isoDate || '');
  const [selectedSlot, setSelectedSlot] = useState<string>('');
  const [slotStates, setSlotStates] = useState<SlotAvailabilityInfo[]>([]);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [slotsError, setSlotsError] = useState(false);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [expandedPeriod, setExpandedPeriod] = useState<TimePeriod | null>(null);
  const [photoFailed, setPhotoFailed] = useState(false);

  // Keep selectedDate valid when doctor schedule updates from Admin
  useEffect(() => {
    setSelectedDate((prev) =>
      prev && dates.some((d) => d.isoDate === prev) ? prev : dates[0]?.isoDate || '',
    );
    setSelectedSlot('');
  }, [dates]);

  useEffect(() => {
    setPhotoFailed(false);
  }, [doctor.photoUrl]);

  const candidateSlots = useMemo(
    () => getDoctorSlotsForDate(doctor, selectedDate),
    [doctor, selectedDate],
  );

  useEffect(() => {
    if (!selectedDate || candidateSlots.length === 0) {
      setSlotStates([]);
      setSlotsError(false);
      setLoadingSlots(false);
      return;
    }

    let cancelled = false;
    setLoadingSlots(true);
    setSlotsError(false);

    fetchSlotAvailability(
      doctor.id,
      selectedDate,
      candidateSlots,
      doctor.defaultSlotCapacity || 1,
    )
      .then((res) => {
        if (cancelled) return;
        setSlotStates(res);
        setSelectedSlot((prev) =>
          prev && res.some((s) => s.timeSlot === prev && s.available) ? prev : '',
        );
      })
      .catch(() => {
        if (cancelled) return;
        // Fall back to configured slot list as selectable while marking refresh option
        setSlotStates(
          candidateSlots.map((timeSlot) => ({
            timeSlot,
            available: true,
            capacity: doctor.defaultSlotCapacity || 1,
            bookedCount: 0,
            pendingCount: 0,
            remaining: doctor.defaultSlotCapacity || 1,
            enabled: true,
          })),
        );
        setSlotsError(true);
      })
      .finally(() => {
        if (!cancelled) setLoadingSlots(false);
      });

    return () => {
      cancelled = true;
    };
  }, [doctor.id, doctor.defaultSlotCapacity, selectedDate, candidateSlots, reloadNonce]);

  const periodGroups = useMemo(
    () => groupSlotsByPeriod(slotStates, (s) => s.timeSlot),
    [slotStates],
  );

  // Open only the first non-empty period by default to keep cards compact
  useEffect(() => {
    if (periodGroups.length === 0) {
      setExpandedPeriod(null);
      return;
    }
    setExpandedPeriod((prev) =>
      prev && periodGroups.some((g) => g.period === prev)
        ? prev
        : periodGroups[0].period,
    );
  }, [selectedDate, periodGroups]);

  const isUnavailableStatus =
    doctor.availabilityStatus === 'On Leave' ||
    doctor.availabilityStatus === 'Unavailable';

  const openSlotCount = slotStates.filter((s) => s.available).length;

  return (
    <motion.article
      initial={{ opacity: 0, y: 12 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.1 }}
      transition={{
        duration: 0.28,
        delay: Math.min(index * 0.04, 0.16),
        ease: [0.16, 1, 0.3, 1],
      }}
      className="card-soft-depth flex h-full flex-col rounded-2xl bg-white p-3.5 transition-shadow duration-200 hover:shadow-[0_10px_24px_-12px_rgba(11,107,100,0.22)]"
    >
      {/* Compact Header: Photo / Monogram + Name + Specialization */}
      <div className="flex items-start gap-2.5">
        {doctor.photoUrl && !photoFailed ? (
          <img
            src={doctor.photoUrl}
            alt={doctor.fullName}
            loading="lazy"
            onError={() => setPhotoFailed(true)}
            className="h-10 w-10 shrink-0 rounded-xl border border-[var(--color-border-hairline)] object-cover"
          />
        ) : (
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--color-teal-soft)] font-display text-xs font-semibold text-[var(--color-teal-primary)] ring-1 ring-[var(--color-teal-primary)]/15">
            {getDoctorInitials(doctor.fullName)}
          </div>
        )}

        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-1.5">
            <h3 className="truncate font-display text-[15px] font-semibold leading-snug text-[var(--color-ink)]">
              {doctor.fullName}
            </h3>
            <span
              className={`shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${
                isUnavailableStatus
                  ? 'bg-rose-50 text-rose-700'
                  : 'bg-emerald-50 text-emerald-700'
              }`}
            >
              {isUnavailableStatus ? doctor.availabilityStatus : 'Available'}
            </span>
          </div>
          <p className="truncate text-[11px] font-semibold text-[var(--color-teal-primary)]">
            {doctor.specialization}
            {doctor.consultationCategory ? ` · ${doctor.consultationCategory}` : ''}
          </p>
          {doctor.consultationLocation && (
            <p className="mt-0.5 flex items-center gap-1 truncate text-[10px] text-[var(--color-ink-muted)]">
              <MapPin className="h-2.5 w-2.5 shrink-0" />
              {doctor.consultationLocation}
            </p>
          )}
        </div>
      </div>

      {doctor.description && (
        <p className="mt-2 line-clamp-2 text-[11px] leading-relaxed text-[var(--color-ink-muted)]">
          {doctor.description}
        </p>
      )}

      {/* Compact Date Strip */}
      <div className="mt-3 border-t border-[var(--color-border-hairline)] pt-2.5">
        <div className="flex items-center justify-between gap-2">
          <p className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-[var(--color-ink-muted)]">
            <Calendar className="h-3 w-3 text-[var(--color-teal-primary)]" />
            Select Date
          </p>
          {selectedDate && (
            <span className="truncate text-[10px] font-medium text-[var(--color-ink)]">
              {formatDayAndFullDate(selectedDate).split('–')[0]?.trim()}
            </span>
          )}
        </div>

        {dates.length > 0 ? (
          <div className="mt-1.5 flex gap-1.5 overflow-x-auto pb-0.5">
            {dates.map((d) => {
              const parts = formatCompactDateParts(d.isoDate);
              const isActive = selectedDate === d.isoDate;
              return (
                <button
                  key={d.isoDate}
                  type="button"
                  onClick={() => {
                    setSelectedDate(d.isoDate);
                    setSelectedSlot('');
                  }}
                  title={d.displayLabel}
                  className={`flex min-w-[44px] shrink-0 flex-col items-center rounded-lg border px-1.5 py-1 text-center transition ${
                    isActive
                      ? 'border-[var(--color-teal-primary)] bg-[var(--color-teal-primary)] text-white shadow-xs'
                      : 'border-[var(--color-border-hairline)] bg-[var(--color-canvas)] text-[var(--color-ink)] hover:border-[var(--color-teal-primary)]/50 hover:bg-[var(--color-teal-soft)]/50'
                  }`}
                >
                  <span
                    className={`text-[9px] font-medium uppercase leading-none ${
                      isActive ? 'text-white/85' : 'text-[var(--color-ink-muted)]'
                    }`}
                  >
                    {parts.shortDay}
                  </span>
                  <span className="mt-0.5 font-mono text-xs font-bold leading-none tabular-nums">
                    {parts.dayNum}
                  </span>
                  <span
                    className={`mt-0.5 text-[9px] leading-none ${
                      isActive ? 'text-white/80' : 'text-[var(--color-ink-muted)]'
                    }`}
                  >
                    {parts.shortMonth}
                  </span>
                </button>
              );
            })}
          </div>
        ) : (
          <p className="mt-1.5 rounded-lg bg-[var(--color-surface-muted)] px-2.5 py-2 text-[11px] text-[var(--color-ink-muted)]">
            {isUnavailableStatus
              ? `Currently marked ${doctor.availabilityStatus?.toLowerCase()}.`
              : 'No upcoming dates published yet.'}
          </p>
        )}
      </div>

      {/* Time-Period Expandable Slot Groups */}
      {dates.length > 0 && (
        <div className="mt-2.5 border-t border-[var(--color-border-hairline)] pt-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-semibold uppercase tracking-wide text-[var(--color-ink-muted)]">
              Time Slots {!loadingSlots && slotStates.length > 0 ? `(${openSlotCount} open)` : ''}
            </span>
            {slotsError && (
              <button
                type="button"
                onClick={() => setReloadNonce((n) => n + 1)}
                className="inline-flex items-center gap-1 text-[10px] font-semibold text-amber-700 hover:underline"
              >
                <RefreshCw className="h-2.5 w-2.5" />
                Retry live status
              </button>
            )}
          </div>

          {loadingSlots ? (
            <div className="mt-2 flex items-center gap-1.5 rounded-lg bg-[var(--color-canvas)] px-2.5 py-2 text-[11px] text-[var(--color-ink-muted)]">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--color-teal-primary)]" />
              Checking slots…
            </div>
          ) : periodGroups.length > 0 ? (
            <div className="mt-1.5 space-y-1.5">
              {periodGroups.map((group) => {
                const Icon = PERIOD_ICON[group.period];
                const isOpen = expandedPeriod === group.period;
                const groupOpenCount = group.items.filter((s) => s.available).length;
                const hasSelectedInside = group.items.some(
                  (s) => s.timeSlot === selectedSlot,
                );

                return (
                  <div
                    key={group.period}
                    className={`overflow-hidden rounded-lg border transition ${
                      isOpen || hasSelectedInside
                        ? 'border-[var(--color-teal-primary)]/35 bg-[var(--color-canvas)]/70'
                        : 'border-[var(--color-border-hairline)] bg-[var(--color-canvas)]/40'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedPeriod((prev) =>
                          prev === group.period ? null : group.period,
                        )
                      }
                      aria-expanded={isOpen}
                      className="flex w-full items-center justify-between gap-2 px-2.5 py-1.5 text-left"
                    >
                      <span className="flex min-w-0 items-center gap-1.5">
                        <Icon className="h-3 w-3 shrink-0 text-[var(--color-teal-primary)]" />
                        <span className="text-[11px] font-semibold text-[var(--color-ink)]">
                          {group.label}
                        </span>
                        <span className="hidden truncate text-[10px] text-[var(--color-ink-muted)] sm:inline">
                          {group.rangeLabel}
                        </span>
                      </span>
                      <span className="flex shrink-0 items-center gap-1.5">
                        <span
                          className={`font-mono text-[10px] font-semibold tabular-nums ${
                            groupOpenCount > 0
                              ? 'text-[var(--color-teal-primary)]'
                              : 'text-[var(--color-ink-muted)]'
                          }`}
                        >
                          {groupOpenCount}/{group.items.length}
                        </span>
                        <ChevronDown
                          className={`h-3.5 w-3.5 text-[var(--color-ink-muted)] transition-transform duration-150 ${
                            isOpen ? 'rotate-180' : ''
                          }`}
                        />
                      </span>
                    </button>

                    <AnimatePresence initial={false}>
                      {isOpen && (
                        <motion.div
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: 'auto', opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                          className="overflow-hidden"
                        >
                          <div className="grid grid-cols-3 gap-1 border-t border-[var(--color-border-hairline)]/70 p-2">
                            {group.items.map((slot) => {
                              const isSelected = selectedSlot === slot.timeSlot;
                              const isBlocked =
                                slot.reason === 'blocked' || slot.reason === 'disabled';
                              const isBooked = !slot.available && !isBlocked;
                              return (
                                <button
                                  key={slot.timeSlot}
                                  type="button"
                                  disabled={!slot.available}
                                  title={
                                    isBlocked
                                      ? `${slot.timeSlot} — Unavailable`
                                      : isBooked
                                        ? `${slot.timeSlot} — Fully booked`
                                        : slot.capacity > 1
                                          ? `${slot.timeSlot} — ${slot.remaining} of ${slot.capacity} left`
                                          : `${slot.timeSlot} — Available`
                                  }
                                  onClick={() => setSelectedSlot(slot.timeSlot)}
                                  className={`min-h-[30px] rounded-md border px-1 py-1 text-center font-mono text-[10px] font-semibold leading-tight tabular-nums transition ${
                                    isBlocked
                                      ? 'cursor-not-allowed border-dashed border-[var(--color-border-hairline)] bg-[var(--color-surface-muted)]/70 text-[var(--color-ink-muted)]/55 line-through'
                                      : isBooked
                                        ? 'cursor-not-allowed border-amber-200/80 bg-amber-50/70 text-amber-700/75 line-through'
                                        : isSelected
                                          ? 'border-[var(--color-teal-primary)] bg-[var(--color-teal-primary)] text-white shadow-xs'
                                          : 'border-[var(--color-border-hairline)] bg-white text-[var(--color-ink)] hover:border-[var(--color-teal-primary)] hover:bg-[var(--color-teal-soft)] hover:text-[var(--color-teal-primary)]'
                                  }`}
                                >
                                  {slot.timeSlot}
                                </button>
                              );
                            })}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="mt-1.5 rounded-lg bg-[var(--color-surface-muted)] px-2.5 py-2 text-[11px] text-[var(--color-ink-muted)]">
              No slots configured for this date.
            </p>
          )}
        </div>
      )}

      {/* Compact Action Footer */}
      <div className="mt-auto pt-3">
        <button
          type="button"
          disabled={isUnavailableStatus || dates.length === 0}
          onClick={() =>
            onSelectDoctorSlot({
              specialization: doctor.specialization,
              doctorId: doctor.id,
              date: selectedDate || dates[0]?.isoDate,
              timeSlot: selectedSlot || undefined,
            })
          }
          className="btn-tactile-primary flex min-h-[38px] w-full items-center justify-center rounded-xl px-3 py-1.5 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-50"
        >
          {selectedSlot
            ? `Book ${selectedSlot}`
            : dates.length > 0 && !isUnavailableStatus
              ? 'Book Appointment'
              : 'Unavailable'}
        </button>
      </div>
    </motion.article>
  );
};

export const DoctorsSection: React.FC<DoctorsSectionProps> = ({
  doctors,
  onSelectDoctorSlot,
  eyebrow = 'Doctors & Availability',
  headline = 'Consultation schedules',
  subheadline = 'Pick a date and tap any open time slot to request an appointment directly with MA Care Polyclinic.',
}) => {
  return (
    <section
      id="doctors"
      className="border-t border-[var(--color-border-hairline)] bg-[var(--color-canvas)] py-12 sm:py-16"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-wide text-[var(--color-teal-primary)]">
              {eyebrow}
            </p>
            <h2 className="mt-1 font-display text-2xl font-semibold tracking-tight text-[var(--color-ink)] sm:text-3xl">
              {headline}
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-[var(--color-ink-muted)]">
              {subheadline}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-[11px] font-medium text-[var(--color-ink-muted)]">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs border border-[var(--color-border-hairline)] bg-white" />
              Available
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-[var(--color-teal-primary)]" />
              Selected
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs border border-amber-200 bg-amber-50" />
              Booked
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs border border-dashed border-[var(--color-border-hairline)] bg-[var(--color-surface-muted)]" />
              Unavailable
            </span>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {doctors.map((doctor, index) => (
            <CompactDoctorCard
              key={doctor.id}
              doctor={doctor}
              index={index}
              onSelectDoctorSlot={onSelectDoctorSlot}
            />
          ))}
        </div>
      </div>
    </section>
  );
};
