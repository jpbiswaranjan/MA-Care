import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Facebook,
  Instagram,
  Lock,
  MessageCircle,
  X,
  Youtube,
} from 'lucide-react';
import { ClinicInfo, SocialLinkItem } from '../types/clinic';
import { MaCareLogo } from './MaCareLogo';

interface FooterProps {
  clinicInfo: ClinicInfo;
  socialLinks: SocialLinkItem[];
  onNavigate: (sectionId: string) => void;
}

const SOCIAL_ICONS = {
  instagram: Instagram,
  facebook: Facebook,
  youtube: Youtube,
  whatsapp: MessageCircle,
};

const QUICK_LINKS = [
  { id: 'home', label: 'Home' },
  { id: 'about', label: 'About' },
  { id: 'services', label: 'Services' },
  { id: 'doctors', label: 'Doctors' },
  { id: 'gallery', label: 'Gallery' },
  { id: 'book', label: 'Book Appointment' },
  { id: 'status', label: 'Check Token Status' },
  { id: 'contact', label: 'Contact' },
];

export const Footer: React.FC<FooterProps> = ({
  clinicInfo,
  socialLinks,
  onNavigate,
}) => {
  const [legalModal, setLegalModal] = useState<'privacy' | 'terms' | null>(
    null,
  );

  return (
    <footer className="border-t border-[var(--color-border-hairline)] bg-[#0f1f21] text-[#e6eeed]">
      <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-10 md:grid-cols-2 lg:grid-cols-12">
          {/* Brand Column */}
          <div className="lg:col-span-4">
            <div className="flex items-center gap-2.5">
              <MaCareLogo size={36} />
              <span className="font-display text-2xl font-semibold text-white">
                {clinicInfo.clinicName}
              </span>
            </div>
            <p className="mt-3 text-sm font-medium text-[#8fc9c3]">
              {clinicInfo.tagline}
            </p>
            <p className="mt-4 max-w-sm text-sm leading-relaxed text-[#b2c4c3]">
              {clinicInfo.address}
            </p>
            <a
              href={clinicInfo.mapsUrl || 'https://maps.app.goo.gl/cDnrn17K81P4ARNw7'}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-2 inline-block text-xs font-semibold text-[#8fc9c3] hover:underline"
            >
              Get Directions on Google Maps →
            </a>
          </div>

          {/* Quick Links */}
          <div className="lg:col-span-3">
            <h3 className="text-sm font-semibold text-white">Quick Links</h3>
            <ul className="mt-4 space-y-2.5 text-sm text-[#b2c4c3]">
              {QUICK_LINKS.map((item) => (
                <li key={item.id}>
                  <a
                    href={`#${item.id}`}
                    onClick={(e) => {
                      e.preventDefault();
                      onNavigate(item.id);
                    }}
                    className="transition-colors hover:text-white"
                  >
                    {item.label}
                  </a>
                </li>
              ))}
            </ul>
          </div>

          {/* Contact & Hours */}
          <div className="lg:col-span-3">
            <h3 className="text-sm font-semibold text-white">Contact</h3>
            <div className="mt-4 space-y-2.5 text-sm text-[#b2c4c3]">
              <p>
                <span className="block text-[11px] uppercase tracking-wider text-[#839a99]">
                  Phone & WhatsApp
                </span>
                <a
                  href={`tel:${clinicInfo.phone.replace(/[^\d+]/g, '')}`}
                  className="font-mono tabular-nums hover:text-white"
                >
                  {clinicInfo.phone}
                </a>
              </p>
              <p className="break-all text-xs leading-relaxed">
                {clinicInfo.email}
              </p>
              <p className="pt-2 text-xs leading-relaxed">
                {clinicInfo.openingHoursLabel}
              </p>
            </div>
          </div>

          {/* Social Links */}
          <div className="lg:col-span-2">
            <h3 className="text-sm font-semibold text-white">Connect</h3>
            <ul className="mt-4 space-y-3 text-sm text-[#b2c4c3]">
              {socialLinks.map((social) => {
                const Icon = SOCIAL_ICONS[social.platform] || MessageCircle;
                return (
                  <li key={social.id}>
                    <a
                      href={social.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 transition-colors hover:text-white"
                    >
                      <Icon className="h-4 w-4 shrink-0 text-[#8fc9c3]" />
                      <span className="truncate">{social.label}</span>
                    </a>
                    {social.isPlaceholder && (
                      <p className="pl-6 text-[11px] text-[#839a99]">
                        Editable placeholder
                      </p>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        </div>

        <div className="mt-14 flex flex-col items-start justify-between gap-4 border-t border-white/10 pt-8 text-xs text-[#9cb1b0] sm:flex-row sm:items-center">
          <div className="flex flex-wrap items-center gap-3 sm:gap-4">
            <p>© 2026 MA Care Polyclinic. All Rights Reserved.</p>
            <a
              href="#admin"
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:border-[#8fc9c3]/60 hover:bg-white/15 hover:text-[#8fc9c3]"
            >
              <Lock className="h-3.5 w-3.5 text-[#8fc9c3]" />
              Admin Access
            </a>
          </div>
          <div className="flex flex-wrap items-center gap-6">
            <button
              type="button"
              onClick={() => setLegalModal('privacy')}
              className="hover:text-white"
            >
              Privacy Policy
            </button>
            <button
              type="button"
              onClick={() => setLegalModal('terms')}
              className="hover:text-white"
            >
              Terms and Conditions
            </button>
          </div>
        </div>
      </div>

      {/* Inline Legal Modal */}
      <AnimatePresence>
        {legalModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4"
            role="dialog"
            aria-modal="true"
            onClick={() => setLegalModal(null)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              onClick={(e) => e.stopPropagation()}
              className="relative max-h-[80vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-6 text-[var(--color-ink)] shadow-2xl sm:p-8"
            >
              <button
                type="button"
                onClick={() => setLegalModal(null)}
                className="absolute right-4 top-4 inline-flex h-9 w-9 items-center justify-center rounded-full border border-[var(--color-border-hairline)] text-[var(--color-ink)] hover:bg-[var(--color-surface-muted)]"
                aria-label="Close dialog"
              >
                <X className="h-4 w-4" />
              </button>
              <h3 className="font-display text-2xl font-semibold">
                {legalModal === 'privacy'
                  ? 'Privacy Policy'
                  : 'Terms and Conditions'}
              </h3>
              <div className="mt-4 space-y-3 text-sm leading-relaxed text-[var(--color-ink-muted)]">
                {legalModal === 'privacy' ? (
                  <>
                    <p>
                      Ma Care collects only the details required to schedule and confirm your outpatient appointment: patient full name, mobile number, age, preferred specialization/doctor, date, time slot, and optional reason for visit.
                    </p>
                    <p>
                      Private appointment records are isolated from public access. The live status tracker displays only non-identifying token, date, time, doctor, specialization, and queue status details when queried with an exact booking reference.
                    </p>
                    <p>
                      Clinic location maps integrate Google Maps Platform features and are subject to Google Maps End User Terms and the Google Privacy Policy.
                    </p>
                  </>
                ) : (
                  <>
                    <p>
                      Booking an appointment online reserves your place in the selected Ma Care daily queue and generates a sequential token (#01, #02, #03…). A token represents your order in the queue rather than a guaranteed exact consultation minute.
                    </p>
                    <p>
                      Placeholder doctor schedules, opening hours, and service notes displayed during Phase 1 remain subject to confirmation by Ma Care management.
                    </p>
                    <p>
                      For urgent or emergency medical situations, please seek immediate emergency hospital services rather than using online appointment scheduling.
                    </p>
                  </>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </footer>
  );
};
