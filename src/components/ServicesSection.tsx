import React from 'react';
import { motion } from 'framer-motion';
import {
  Activity,
  ArrowUpRight,
  Brain,
  Eye,
  FlaskConical,
  HeartPulse,
  Mic,
  Pill,
  Scan,
  ShieldCheck,
  Smile,
  Stethoscope,
  UserCheck,
  Waves,
  Wind,
} from 'lucide-react';
import {
  ADDITIONAL_FACILITY_HIGHLIGHTS,
  ADVANCED_DIAGNOSTIC_HIGHLIGHTS,
  CLINIC_PHOTOS,
  VerifiedServiceHighlight,
} from '../data/clinicDefaults';
import { BookingCategory, ClinicService, DoctorProfile } from '../types/clinic';

interface ServicesSectionProps {
  services: ClinicService[];
  doctors: DoctorProfile[];
  onBookService: (
    serviceId: string,
    doctorId?: string,
    category?: BookingCategory,
    diagnosticServiceId?: string,
  ) => void;
  eyebrow?: string;
  headline?: string;
  subheadline?: string;
  diagnosticsImageUrl?: string;
  diagnosticsImageAlt?: string;
  procedureImageUrl?: string;
  procedureImageAlt?: string;
}

const ICONS = {
  stethoscope: Stethoscope,
  heart: HeartPulse,
  flask: FlaskConical,
  activity: Activity,
  shield: ShieldCheck,
  user: UserCheck,
};

const HIGHLIGHT_ICONS: Record<VerifiedServiceHighlight['iconKey'], React.ComponentType<{ className?: string }>> = {
  scan: Scan,
  brain: Brain,
  xray: Activity,
  ultrasound: Waves,
  heart: HeartPulse,
  activity: Activity,
  mic: Mic,
  wind: Wind,
  flask: FlaskConical,
  stethoscope: Stethoscope,
  tooth: Smile,
  eye: Eye,
  pill: Pill,
  endoscopy: Scan,
};

export const ServicesSection: React.FC<ServicesSectionProps> = ({
  services,
  doctors,
  onBookService,
  eyebrow = 'Services & Facilities',
  headline = 'Multi-specialty diagnostics & healthcare',
  subheadline = 'Serving patients across the Balasore district with advanced imaging, laboratory testing, specialist consultations, and outpatient facilities.',
  diagnosticsImageUrl = CLINIC_PHOTOS.diagnosticLab,
  diagnosticsImageAlt = 'MA Care Polyclinic diagnostic laboratory',
  procedureImageUrl = CLINIC_PHOTOS.opdRoom,
  procedureImageAlt = 'MA Care Polyclinic outpatient treatment and procedure room',
}) => {
  const doctorNameById = (id?: string) =>
    doctors.find((d) => d.id === id)?.fullName;

  return (
    <section
      id="services"
      className="border-t border-[var(--color-border-hairline)] bg-[var(--color-surface)] py-20 lg:py-24"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Section Heading */}
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
          <div className="max-w-2xl">
            <p className="text-sm font-semibold text-[var(--color-teal-primary)]">
              {eyebrow}
            </p>
            <h2 className="mt-2 font-display text-3xl font-semibold tracking-tight text-[var(--color-ink)] sm:text-4xl">
              {headline}
            </h2>
          </div>
          <p className="max-w-md text-sm leading-relaxed text-[var(--color-ink-muted)]">
            {subheadline}
          </p>
        </div>

        {/* 1. Advanced Diagnostic Services */}
        <div className="mt-12">
          <div className="grid grid-cols-1 gap-4 pb-8 sm:grid-cols-2">
            <figure className="overflow-hidden rounded-2xl border border-[var(--color-border-hairline)] bg-[var(--color-canvas)] shadow-xs">
              <div className="aspect-[16/10] w-full overflow-hidden">
                <img
                  src={diagnosticsImageUrl}
                  alt={diagnosticsImageAlt}
                  loading="lazy"
                  className="h-full w-full object-cover object-center"
                />
              </div>
              <figcaption className="px-4 py-3 text-xs font-semibold text-[var(--color-ink)]">
                Diagnostic Laboratory — MA Care Polyclinic
              </figcaption>
            </figure>
            <figure className="overflow-hidden rounded-2xl border border-[var(--color-border-hairline)] bg-[var(--color-canvas)] shadow-xs">
              <div className="aspect-[16/10] w-full overflow-hidden">
                <img
                  src={procedureImageUrl}
                  alt={procedureImageAlt}
                  loading="lazy"
                  className="h-full w-full object-cover object-center"
                />
              </div>
              <figcaption className="px-4 py-3 text-xs font-semibold text-[var(--color-ink)]">
                Outpatient Treatment &amp; Procedure Room
              </figcaption>
            </figure>
          </div>

          <div className="flex items-center justify-between gap-3 border-b border-[var(--color-border-hairline)] pb-3">
            <h3 className="font-display text-xl font-semibold text-[var(--color-ink)] sm:text-2xl">
              Advanced Diagnostic Services
            </h3>
            <span className="font-mono text-xs text-[var(--color-ink-muted)]">
              {ADVANCED_DIAGNOSTIC_HIGHLIGHTS.length} Services
            </span>
          </div>

          <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {ADVANCED_DIAGNOSTIC_HIGHLIGHTS.map((item, idx) => {
              const Icon = HIGHLIGHT_ICONS[item.iconKey] || FlaskConical;
              return (
                <motion.article
                  key={item.id}
                  initial={{ opacity: 0, y: 12 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.12 }}
                  transition={{
                    duration: 0.35,
                    delay: Math.min(idx * 0.035, 0.18),
                    ease: [0.16, 1, 0.3, 1],
                  }}
                  className="group flex flex-col rounded-2xl border border-[var(--color-border-hairline)] bg-[var(--color-canvas)] p-6 transition-all duration-200 hover:-translate-y-0.5 hover:border-[var(--color-teal-accent)] hover:bg-white hover:shadow-sm"
                >
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-[var(--color-border-hairline)] bg-white text-[var(--color-teal-primary)] transition-colors group-hover:bg-[var(--color-teal-soft)]">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h4 className="mt-4 font-display text-lg font-semibold text-[var(--color-ink)]">
                    {item.name}
                  </h4>
                  <p className="mt-2 text-sm leading-relaxed text-[var(--color-ink-muted)]">
                    {item.description}
                  </p>
                  <div className="mt-auto pt-5">
                    <button
                      type="button"
                      onClick={() =>
                        onBookService(
                          'diagnostic-lab',
                          undefined,
                          'LAB',
                          item.serviceMatchId,
                        )
                      }
                      className="inline-flex min-h-[36px] items-center gap-1.5 text-xs font-semibold text-[var(--color-teal-primary)] hover:text-[var(--color-teal-hover)]"
                    >
                      Book Diagnostic Slot
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </motion.article>
              );
            })}
          </div>
        </div>

        {/* 2. Additional Healthcare Facilities */}
        <div className="mt-14">
          <div className="flex items-center justify-between gap-3 border-b border-[var(--color-border-hairline)] pb-3">
            <h3 className="font-display text-xl font-semibold text-[var(--color-ink)] sm:text-2xl">
              Additional Healthcare Facilities
            </h3>
            <span className="font-mono text-xs text-[var(--color-ink-muted)]">
              {ADDITIONAL_FACILITY_HIGHLIGHTS.length} Facilities
            </span>
          </div>

          <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {ADDITIONAL_FACILITY_HIGHLIGHTS.map((item, idx) => {
              const Icon = HIGHLIGHT_ICONS[item.iconKey] || Stethoscope;
              return (
                <motion.article
                  key={item.id}
                  initial={{ opacity: 0, y: 12 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.12 }}
                  transition={{
                    duration: 0.35,
                    delay: Math.min(idx * 0.04, 0.16),
                    ease: [0.16, 1, 0.3, 1],
                  }}
                  className="group flex flex-col rounded-2xl border border-[var(--color-border-hairline)] bg-[var(--color-teal-soft)]/35 p-6 transition-all duration-200 hover:-translate-y-0.5 hover:border-[var(--color-teal-accent)] hover:bg-white hover:shadow-sm"
                >
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-[var(--color-border-hairline)] bg-white text-[var(--color-teal-primary)]">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h4 className="mt-4 font-display text-lg font-semibold text-[var(--color-ink)]">
                    {item.name}
                  </h4>
                  <p className="mt-2 text-sm leading-relaxed text-[var(--color-ink-muted)]">
                    {item.description}
                  </p>
                  {item.id !== 'fac-pharmacy' && (
                    <div className="mt-auto pt-5">
                      <button
                        type="button"
                        onClick={() =>
                          onBookService(
                            item.bookingCategory === 'LAB'
                              ? 'diagnostic-lab'
                              : 'general-consultation',
                            undefined,
                            item.bookingCategory,
                            item.serviceMatchId,
                          )
                        }
                        className="inline-flex min-h-[36px] items-center gap-1.5 text-xs font-semibold text-[var(--color-teal-primary)] hover:text-[var(--color-teal-hover)]"
                      >
                        Request Appointment
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </motion.article>
              );
            })}
          </div>
        </div>

        {/* 3. Preserved Editable Outpatient Service Listings (from existing clinic records) */}
        {services.length > 0 && (
          <div className="mt-14">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--color-border-hairline)] pb-3">
              <h3 className="font-display text-xl font-semibold text-[var(--color-ink)]">
                Outpatient Service Directory
              </h3>
              <p className="text-xs text-[var(--color-ink-muted)]">
                Managed in the MA Care Admin Dashboard
              </p>
            </div>
            <div className="mt-6 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
              {services.map((service, index) => {
                const Icon = ICONS[service.iconKey] || Stethoscope;
                const relatedDoctor = doctorNameById(service.relatedDoctorId);
                return (
                  <article
                    key={service.id}
                    className="flex flex-col rounded-2xl border border-[var(--color-border-hairline)] bg-[var(--color-canvas)] p-6 transition-colors duration-200 hover:border-[var(--color-teal-accent)]"
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--color-border-hairline)] bg-white text-[var(--color-teal-primary)]">
                        <Icon className="h-5 w-5" />
                      </div>
                      <span className="font-mono text-xs tabular-nums text-[var(--color-ink-muted)]">
                        {String(index + 1).padStart(2, '0')}
                      </span>
                    </div>
                    <h4 className="mt-4 font-display text-lg font-semibold text-[var(--color-ink)]">
                      {service.name}
                    </h4>
                    <p className="mt-2 text-sm leading-relaxed text-[var(--color-ink-muted)]">
                      {service.description}
                    </p>
                    <div className="mt-auto pt-5">
                      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--color-border-hairline)] pt-3.5">
                        <span className="text-xs text-[var(--color-ink-muted)]">
                          {relatedDoctor ? `Assigned: ${relatedDoctor}` : 'Clinic Team'}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            onBookService(service.id, service.relatedDoctorId)
                          }
                          className="inline-flex min-h-[36px] items-center gap-1 text-xs font-semibold text-[var(--color-teal-primary)] hover:text-[var(--color-teal-hover)] whitespace-nowrap shrink-0"
                        >
                          Book Service
                          <ArrowUpRight className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
