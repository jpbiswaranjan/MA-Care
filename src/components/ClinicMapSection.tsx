import React from 'react';
import {
  Clock,
  ExternalLink,
  MapPin,
  MessageCircle,
  Navigation,
  Phone,
} from 'lucide-react';
import { OFFICIAL_MAPS_URL } from '../data/clinicDefaults';
import { ClinicInfo } from '../types/clinic';

interface ClinicMapSectionProps {
  clinicInfo: ClinicInfo;
  headline?: string;
  subheadline?: string;
}

export const ClinicMapSection: React.FC<ClinicMapSectionProps> = ({
  clinicInfo,
  headline,
  subheadline = 'Reach our reception desk directly by phone or WhatsApp for scheduling inquiries, diagnostic tests, or directions in the Balasore district.',
}) => {
  const telHref = `tel:${clinicInfo.phone.replace(/[^\d+]/g, '')}`;
  const whatsappHref = `https://wa.me/${clinicInfo.whatsappNumber.replace(/[^\d]/g, '')}?text=${encodeURIComponent('Hello MA Care Polyclinic, I would like to inquire about appointments.')}`;
  const mapsUrl = clinicInfo.mapsUrl || OFFICIAL_MAPS_URL;

  return (
    <section
      id="contact"
      className="border-t border-[var(--color-border-hairline)] bg-[var(--color-canvas)] py-20 lg:py-24"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 items-stretch gap-8 lg:grid-cols-12">
          {/* Contact Details Column */}
          <div className="flex flex-col justify-between rounded-2xl border border-[var(--color-border-hairline)] bg-white p-7 shadow-xs sm:p-9 lg:col-span-5">
            <div>
              <p className="text-sm font-semibold text-[var(--color-teal-primary)]">
                Contact &amp; Location
              </p>
              <h2 className="mt-2 font-display text-3xl font-semibold tracking-tight text-[var(--color-ink)]">
                {headline || `Visit ${clinicInfo.clinicName}`}
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-[var(--color-ink-muted)]">
                {subheadline}
              </p>

              <div className="mt-8 space-y-5 text-sm">
                <div className="flex items-start gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--color-teal-soft)] text-[var(--color-teal-primary)]">
                    <MapPin className="h-4 w-4" />
                  </div>
                  <div>
                    <p className="font-semibold text-[var(--color-ink)]">
                      Official Clinic Location
                    </p>
                    <p className="mt-0.5 leading-relaxed text-[var(--color-ink-muted)]">
                      {clinicInfo.address}
                    </p>
                    <a
                      href={mapsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-[var(--color-teal-primary)] hover:underline"
                    >
                      Open exact pin on Google Maps
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--color-teal-soft)] text-[var(--color-teal-primary)]">
                    <Phone className="h-4 w-4" />
                  </div>
                  <div>
                    <p className="font-semibold text-[var(--color-ink)]">
                      Phone &amp; WhatsApp
                    </p>
                    <a
                      href={telHref}
                      className="mt-0.5 block font-mono text-sm font-semibold tabular-nums text-[var(--color-ink)] hover:text-[var(--color-teal-primary)]"
                    >
                      {clinicInfo.phone}
                    </a>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--color-teal-soft)] text-[var(--color-teal-primary)]">
                    <Clock className="h-4 w-4" />
                  </div>
                  <div>
                    <p className="font-semibold text-[var(--color-ink)]">
                      Opening Hours
                    </p>
                    <p className="mt-0.5 leading-relaxed text-[var(--color-ink-muted)]">
                      {clinicInfo.openingHoursLabel}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-8 flex flex-col gap-3">
              <a
                href={whatsappHref}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-tactile-primary inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold"
              >
                <MessageCircle className="h-4 w-4" />
                Chat on WhatsApp
              </a>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <a
                  href={telHref}
                  className="btn-tactile-secondary inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold"
                >
                  <Phone className="h-4 w-4 text-[var(--color-teal-primary)]" />
                  Call Now
                </a>
                <a
                  href={mapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-tactile-secondary inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold"
                >
                  <Navigation className="h-4 w-4 text-[var(--color-teal-primary)]" />
                  Get Directions
                </a>
              </div>
            </div>
          </div>

          {/* Official Google Maps Location Card (exact link, no guessed coordinates) */}
          <div className="flex flex-col justify-between overflow-hidden rounded-2xl border border-[var(--color-border-hairline)] bg-white lg:col-span-7">
            <div className="relative flex min-h-[300px] flex-1 flex-col items-center justify-center bg-gradient-to-br from-[#e7f4f2] via-[#f4faf8] to-[#dfece9] p-8 text-center">
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-[var(--color-teal-primary)]/20 bg-white text-[var(--color-teal-primary)] shadow-md">
                <MapPin className="h-8 w-8" />
              </div>
              <h3 className="mt-5 font-display text-2xl font-semibold text-[var(--color-ink)]">
                MA Care Polyclinic — Official Map Pin
              </h3>
              <p className="mt-2 max-w-md text-sm leading-relaxed text-[var(--color-ink-muted)]">
                Open our verified Google Maps location directly for exact pin coordinates, live traffic, and turn-by-turn navigation to MA Care Polyclinic in Balasore district.
              </p>
              <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                <a
                  href={mapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-tactile-primary inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl px-6 py-3 text-sm font-semibold"
                >
                  <Navigation className="h-4 w-4" />
                  Get Directions on Google Maps
                  <ExternalLink className="h-4 w-4" />
                </a>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--color-border-hairline)] bg-white px-6 py-4 text-xs text-[var(--color-ink-muted)]">
              <span className="truncate font-mono text-[11px]">{mapsUrl}</span>
              <a
                href={mapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-[var(--color-teal-primary)] hover:underline whitespace-nowrap shrink-0"
              >
                Open Maps
              </a>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
