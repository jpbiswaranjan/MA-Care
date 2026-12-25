import React, { useEffect, useState } from 'react';
import { MotionConfig, motion } from 'framer-motion';
import {
  ArrowRight,
  CalendarCheck,
  ExternalLink,
  Hash,
  MapPin,
  MessageCircle,
  Phone,
  ShieldCheck,
} from 'lucide-react';
import { BookingModal } from './components/BookingModal';
import { ClinicMapSection } from './components/ClinicMapSection';
import { ConfirmationPage } from './components/ConfirmationPage';
import { DoctorsSection } from './components/DoctorsSection';
import { Footer } from './components/Footer';
import { GallerySection } from './components/GallerySection';
import { MaCareLogo } from './components/MaCareLogo';
import { Navbar } from './components/Navbar';
import { ServicesSection } from './components/ServicesSection';
import { StatusTrackerSection } from './components/StatusTrackerSection';
import { TokenStatusModal } from './components/TokenStatusModal';
import { AdminDashboard } from './components/admin/AdminDashboard';
import {
  CLINIC_PHOTOS,
  DEFAULT_CLINIC_INFO,
  DEFAULT_DIAGNOSTIC_SERVICES,
  DEFAULT_DOCTORS,
  DEFAULT_GALLERY_ITEMS,
  DEFAULT_SERVICES,
  DEFAULT_SOCIAL_LINKS,
  DEFAULT_WEBSITE_CONTENT,
  OFFICIAL_MAPS_URL,
} from './data/clinicDefaults';
import { fetchClinicContent, loadPublishedWebsiteContent } from './lib/booking';
import {
  BookingCategory,
  ClinicInfo,
  ClinicService,
  ConfirmedAppointment,
  DiagnosticService,
  DoctorProfile,
  GalleryItem,
  SocialLinkItem,
  WebsiteContent,
} from './types/clinic';

interface BookingSelection {
  bookingCategory?: BookingCategory;
  specialization?: string;
  doctorId?: string;
  diagnosticServiceId?: string;
  date?: string;
  timeSlot?: string;
  nonce: number;
}

export default function App() {
  const [clinicInfo, setClinicInfo] = useState<ClinicInfo>(DEFAULT_CLINIC_INFO);
  const [doctors, setDoctors] = useState<DoctorProfile[]>(DEFAULT_DOCTORS);
  const [services, setServices] = useState<ClinicService[]>(DEFAULT_SERVICES);
  const [diagnosticServices, setDiagnosticServices] = useState<DiagnosticService[]>(
    DEFAULT_DIAGNOSTIC_SERVICES,
  );
  const [socialLinks, setSocialLinks] =
    useState<SocialLinkItem[]>(DEFAULT_SOCIAL_LINKS);
  const [managedGallery, setManagedGallery] = useState<GalleryItem[]>([]);
  const [websiteContent, setWebsiteContent] = useState<WebsiteContent>(
    DEFAULT_WEBSITE_CONTENT,
  );
  const [isAdminRoute, setIsAdminRoute] = useState(
    () => typeof window !== 'undefined' && window.location.hash === '#admin',
  );

  const [activeSection, setActiveSection] = useState('home');
  const [bookingModalOpen, setBookingModalOpen] = useState(false);
  const [tokenModalOpen, setTokenModalOpen] = useState(false);
  const [bookingSelection, setBookingSelection] = useState<
    BookingSelection | undefined
  >(undefined);
  const [confirmedAppointment, setConfirmedAppointment] =
    useState<ConfirmedAppointment | null>(null);
  const [latestReferenceId, setLatestReferenceId] = useState<
    string | undefined
  >(undefined);

  // Listen for #admin hash routing
  useEffect(() => {
    const syncHash = () => {
      setIsAdminRoute(window.location.hash === '#admin');
    };
    window.addEventListener('hashchange', syncHash);
    window.addEventListener('popstate', syncHash);
    return () => {
      window.removeEventListener('hashchange', syncHash);
      window.removeEventListener('popstate', syncHash);
    };
  }, []);

  // Load managed clinic records once from Firestore (preserving all existing records)
  useEffect(() => {
    let active = true;
    fetchClinicContent()
      .then((data) => {
        if (!active) return;
        setClinicInfo({
          ...data.clinicInfo,
          mapsUrl: data.clinicInfo.mapsUrl || OFFICIAL_MAPS_URL,
        });
        setDoctors(data.doctors);
        setServices(data.services);
        setDiagnosticServices(data.diagnosticServices);
        setSocialLinks(data.socialLinks);
        if (data.galleryItems && data.galleryItems.length > 0) {
          setManagedGallery(data.galleryItems);
        }
      })
      .catch(() => {
        // Default verified clinic details remain visible cleanly
      });

    loadPublishedWebsiteContent()
      .then((published) => {
        if (!active || !published) return;
        setWebsiteContent({ ...DEFAULT_WEBSITE_CONTENT, ...published });
      })
      .catch(() => {
        // Keep DEFAULT_WEBSITE_CONTENT gracefully
      });

    return () => {
      active = false;
    };
  }, []);

  // Dynamically sync SEO title & meta tags from published Website Editor content
  useEffect(() => {
    if (isAdminRoute) return;
    if (websiteContent.seoTitle) {
      document.title = websiteContent.seoTitle;
    }
    const setMeta = (selector: string, content: string) => {
      const el = document.querySelector(selector);
      if (el && content) el.setAttribute('content', content);
    };
    setMeta('meta[name="description"]', websiteContent.seoDescription);
    setMeta('meta[property="og:title"]', websiteContent.ogTitle || websiteContent.seoTitle);
    setMeta(
      'meta[property="og:description"]',
      websiteContent.ogDescription || websiteContent.seoDescription,
    );
  }, [websiteContent, isAdminRoute]);

  // Browser back button closes confirmation view cleanly
  useEffect(() => {
    const onPopState = () => {
      if (window.location.hash !== '#confirmation') {
        setConfirmedAppointment(null);
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Scroll-spy for clean active nav indicator
  useEffect(() => {
    if (confirmedAppointment) return;
    const ids = [
      'home',
      'status',
      'about',
      'services',
      'doctors',
      'gallery',
      'contact',
    ];
    const onScroll = () => {
      const marker = window.scrollY + 140;
      for (let i = ids.length - 1; i >= 0; i--) {
        const el = document.getElementById(ids[i]);
        if (el && el.offsetTop <= marker) {
          setActiveSection(ids[i]);
          break;
        }
      }
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener('scroll', onScroll);
  }, [confirmedAppointment]);

  const scrollToSection = (sectionId: string) => {
    if (sectionId === 'book') {
      openBookingModal();
      return;
    }
    if (sectionId === 'status') {
      setTokenModalOpen(true);
      return;
    }
    if (sectionId === 'admin') {
      openAdminAccess();
      return;
    }
    if (confirmedAppointment) {
      setConfirmedAppointment(null);
      if (window.location.hash === '#confirmation') {
        window.history.replaceState(null, '', `#${sectionId}`);
      }
      setTimeout(() => {
        const el = document.getElementById(sectionId);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        } else {
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }
      }, 60);
      return;
    }
    const el = document.getElementById(sectionId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const openBookingModal = (selection?: BookingSelection) => {
    setBookingSelection(selection);
    setBookingModalOpen(true);
  };

  const openAdminAccess = () => {
    setBookingModalOpen(false);
    setTokenModalOpen(false);
    if (window.location.hash !== '#admin') {
      window.location.hash = 'admin';
    }
    setIsAdminRoute(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSelectDoctorSlot = (params: {
    specialization: string;
    doctorId: string;
    date?: string;
    timeSlot?: string;
  }) => {
    openBookingModal({
      bookingCategory: 'DOCTOR',
      ...params,
      nonce: Date.now(),
    });
  };

  const handleBookService = (
    serviceId: string,
    doctorId?: string,
    category?: BookingCategory,
    diagnosticServiceId?: string,
  ) => {
    if (category === 'LAB' || serviceId === 'diagnostic-lab') {
      openBookingModal({
        bookingCategory: 'LAB',
        diagnosticServiceId,
        nonce: Date.now(),
      });
      return;
    }
    const matchedDoctor = doctorId
      ? doctors.find((d) => d.id === doctorId)
      : undefined;
    openBookingModal({
      bookingCategory: 'DOCTOR',
      specialization: matchedDoctor?.specialization,
      doctorId: matchedDoctor?.id,
      nonce: Date.now(),
    });
  };

  const handleBookingConfirmed = (appointment: ConfirmedAppointment) => {
    setBookingModalOpen(false);
    setLatestReferenceId(appointment.referenceId);
    setConfirmedAppointment(appointment);
    if (window.location.hash !== '#confirmation') {
      window.history.pushState({ view: 'confirmation' }, '', '#confirmation');
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleReturnHome = () => {
    setConfirmedAppointment(null);
    setActiveSection('home');
    if (window.location.hash === '#confirmation') {
      window.history.replaceState(null, '', '#home');
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const telHref = `tel:${clinicInfo.phone.replace(/[^\d+]/g, '')}`;
  const whatsappHeroHref = `https://wa.me/${clinicInfo.whatsappNumber.replace(/[^\d]/g, '')}?text=${encodeURIComponent('Hello MA Care Polyclinic, I would like to ask about an appointment or diagnostic service.')}`;
  const mapsUrl = clinicInfo.mapsUrl || OFFICIAL_MAPS_URL;

  const handleExitAdmin = () => {
    setIsAdminRoute(false);
    if (window.location.hash === '#admin') {
      window.history.replaceState(null, '', '#home');
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  if (isAdminRoute) {
    return (
      <MotionConfig reducedMotion="user">
        <AdminDashboard
          clinicInfoInitial={clinicInfo}
          onClinicInfoChange={setClinicInfo}
          onGalleryChange={setManagedGallery}
          onDiagnosticServicesChange={setDiagnosticServices}
          onWebsiteContentChange={(next) =>
            setWebsiteContent({ ...DEFAULT_WEBSITE_CONTENT, ...next })
          }
          onExitAdmin={handleExitAdmin}
        />
      </MotionConfig>
    );
  }

  const activeAnnouncements = (websiteContent.announcements || []).filter((a) => a.active);
  const mergedClinicInfo: ClinicInfo = {
    ...clinicInfo,
    introduction: websiteContent.introduction || clinicInfo.introduction,
    mission: websiteContent.mission || clinicInfo.mission,
    vision: websiteContent.vision || clinicInfo.vision,
    approach: websiteContent.approach || clinicInfo.approach,
    facilitiesSummary: websiteContent.facilitiesSummary || clinicInfo.facilitiesSummary,
    email: websiteContent.email || clinicInfo.email,
    address: websiteContent.address || clinicInfo.address,
    landmark: websiteContent.landmark || clinicInfo.landmark,
    openingHoursLabel: websiteContent.openingHoursLabel || clinicInfo.openingHoursLabel,
    mapsUrl: websiteContent.mapsUrl || mapsUrl,
  };
  const sectionOrder =
    websiteContent.sectionOrder && websiteContent.sectionOrder.length > 0
      ? websiteContent.sectionOrder
      : DEFAULT_WEBSITE_CONTENT.sectionOrder;

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen bg-[var(--color-canvas)] text-[var(--color-ink)]">
        <Navbar
          onNavigate={scrollToSection}
          onOpenBooking={() => openBookingModal()}
          onOpenTokenStatus={() => setTokenModalOpen(true)}
          onOpenAdmin={openAdminAccess}
          activeSection={activeSection}
        />

        {confirmedAppointment ? (
          <ConfirmationPage
            appointment={confirmedAppointment}
            clinicPhone={clinicInfo.phone}
            onReturnHome={handleReturnHome}
          />
        ) : (
          <main>
            {/* Active Website Editor Announcements Strip */}
            {activeAnnouncements.length > 0 && (
              <div className="w-full">
                {activeAnnouncements.map((ann) => (
                  <div
                    key={ann.id}
                    className={`px-4 py-2.5 text-center text-xs font-medium sm:text-sm ${
                      ann.tone === 'amber'
                        ? 'bg-amber-600 text-white'
                        : ann.tone === 'info'
                          ? 'bg-sky-700 text-white'
                          : 'bg-[var(--color-teal-primary)] text-white'
                    }`}
                  >
                    <span>{ann.text}</span>
                    {ann.linkLabel && ann.linkUrl && /^https:\/\//.test(ann.linkUrl) && (
                      <a
                        href={ann.linkUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="ml-2 underline underline-offset-2 font-semibold"
                      >
                        {ann.linkLabel}
                      </a>
                    )}
                  </div>
                ))}
              </div>
            )}

            {/* 1. MOBILE-FIRST HERO SECTION */}
            <section
              id="home"
              className="relative overflow-hidden bg-[var(--color-canvas)] pb-14 pt-8 sm:pt-12 lg:pb-16 lg:pt-14"
            >
              <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
                <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12 lg:gap-12">
                  {/* Left Editorial Proposition */}
                  <motion.div
                    initial={{ opacity: 0, y: 14 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
                    className="flex flex-col justify-center lg:col-span-6"
                  >
                    <div className="flex items-center gap-3">
                      <MaCareLogo size={44} className="shrink-0 shadow-sm" />
                      <div>
                        <p className="font-display text-lg font-semibold leading-tight text-[var(--color-ink)]">
                          {clinicInfo.clinicName}
                        </p>
                        <p className="text-xs font-medium text-[var(--color-teal-primary)] sm:text-sm">
                          {websiteContent.heroEyebrow || clinicInfo.tagline} · Balasore district, Odisha
                        </p>
                      </div>
                    </div>

                    <h1 className="mt-6 font-display text-[clamp(2rem,4.5vw,3.45rem)] font-semibold leading-[1.1] tracking-tight text-[var(--color-ink)]">
                      {websiteContent.heroHeadline}
                    </h1>

                    <p className="mt-4 max-w-xl text-base leading-relaxed text-[var(--color-ink-muted)] sm:mt-5 sm:text-lg">
                      {websiteContent.heroSubheadline}
                    </p>

                    <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
                      <button
                        type="button"
                        onClick={() => openBookingModal()}
                        className="btn-tactile-primary inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl px-6 py-3 text-sm font-semibold whitespace-nowrap sm:w-auto"
                      >
                        {websiteContent.primaryCtaLabel || 'Book Appointment'}
                        <ArrowRight className="h-4 w-4" />
                      </button>

                      <a
                        href={whatsappHeroHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn-tactile-secondary inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold whitespace-nowrap sm:w-auto"
                      >
                        <MessageCircle className="h-4 w-4 text-[var(--color-teal-primary)]" />
                        {websiteContent.secondaryCtaLabel || 'Chat on WhatsApp'}
                      </a>

                      <a
                        href={telHref}
                        className="btn-tactile-secondary inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold whitespace-nowrap sm:w-auto"
                      >
                        <Phone className="h-4 w-4 text-[var(--color-teal-primary)]" />
                        {websiteContent.callCtaLabel || 'Call Now'}
                      </a>
                    </div>

                    <div className="mt-5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--color-ink-muted)]">
                      <span>Official Helpline:</span>
                      <a
                        href={telHref}
                        className="font-mono font-semibold tabular-nums text-[var(--color-ink)] hover:text-[var(--color-teal-primary)]"
                      >
                        {clinicInfo.phone}
                      </a>
                    </div>
                  </motion.div>

                  {/* Right Lightweight Clinic Visual Card */}
                  <motion.div
                    initial={{ opacity: 0, y: 14 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{
                      duration: 0.45,
                      delay: 0.06,
                      ease: [0.16, 1, 0.3, 1],
                    }}
                    className="card-soft-depth overflow-hidden rounded-3xl lg:col-span-6"
                  >
                    <div className="aspect-[16/9] w-full overflow-hidden bg-[var(--color-ink)]/5">
                      <img
                        src={websiteContent.heroImageUrl || CLINIC_PHOTOS.entryGate}
                        alt={
                          websiteContent.heroImageAlt ||
                          'MA Care Diagnostics & Polyclinic exterior building entrance and pharmacy front view'
                        }
                        loading="eager"
                        className="h-full w-full object-cover object-center"
                      />
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--color-border-hairline)] bg-white px-5 py-3.5 text-xs text-[var(--color-ink-muted)]">
                      <a
                        href={mapsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 font-medium text-[var(--color-ink)] hover:text-[var(--color-teal-primary)]"
                      >
                        <MapPin className="h-3.5 w-3.5 text-[var(--color-teal-primary)]" />
                        Balasore district, Odisha
                        <ExternalLink className="h-3 w-3" />
                      </a>
                      <button
                        type="button"
                        onClick={() => setTokenModalOpen(true)}
                        className="shrink-0 whitespace-nowrap font-semibold text-[var(--color-teal-primary)] hover:underline"
                      >
                        Check Token Status
                      </button>
                    </div>
                  </motion.div>
                </div>

                {/* 4-Column Feature Strip */}
                <div className="mt-10 grid grid-cols-1 gap-4 border-t border-[var(--color-border-hairline)] pt-7 sm:grid-cols-2 lg:mt-12 lg:grid-cols-4 lg:gap-8">
                  <div className="flex items-start gap-3">
                    <CalendarCheck className="mt-0.5 h-5 w-5 shrink-0 text-[var(--color-teal-primary)]" />
                    <div>
                      <p className="text-sm font-semibold text-[var(--color-ink)]">
                        Doctor &amp; Diagnostic Booking
                      </p>
                      <p className="mt-0.5 text-xs leading-relaxed text-[var(--color-ink-muted)]">
                        Choose consultations or imaging &amp; laboratory tests in one quick modal.
                      </p>
                    </div>
                  </div>
                  <div className="flex items-start gap-3">
                    <Hash className="mt-0.5 h-5 w-5 shrink-0 text-[var(--color-teal-primary)]" />
                    <div>
                      <p className="text-sm font-semibold text-[var(--color-ink)]">
                        Queue Token Tracking
                      </p>
                      <p className="mt-0.5 text-xs leading-relaxed text-[var(--color-ink-muted)]">
                        Official appointment numbers and tokens assigned after clinic approval.
                      </p>
                    </div>
                  </div>
                  <div className="flex items-start gap-3">
                    <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[var(--color-teal-primary)]" />
                    <div>
                      <p className="text-sm font-semibold text-[var(--color-ink)]">
                        Patient Privacy First
                      </p>
                      <p className="mt-0.5 text-xs leading-relaxed text-[var(--color-ink-muted)]">
                        Personal details and booking records are isolated from public view.
                      </p>
                    </div>
                  </div>
                  <div className="flex items-start gap-3">
                    <MapPin className="mt-0.5 h-5 w-5 shrink-0 text-[var(--color-teal-primary)]" />
                    <div>
                      <p className="text-sm font-semibold text-[var(--color-ink)]">
                        Verified Google Maps Pin
                      </p>
                      <p className="mt-0.5 text-xs leading-relaxed text-[var(--color-ink-muted)]">
                        <a
                          href={mapsUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[var(--color-teal-primary)] hover:underline"
                        >
                          Get directions
                        </a>{' '}
                        directly to MA Care Polyclinic in Balasore.
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </section>

            {/* 2. PROMINENT TOKEN STATUS CHECKING SYSTEM NEAR TOP */}
            <StatusTrackerSection onOpenTokenStatus={() => setTokenModalOpen(true)} />

            {/* 3. ORDERED & TOGGLEABLE PUBLIC SECTIONS (managed by Website Editor) */}
            {sectionOrder
              .filter((sec) => sec.visible)
              .map((sec) => {
                if (sec.id === 'about') {
                  return (
                    <section
                      key="about"
                      id="about"
                      className="bg-[var(--color-surface)] py-16 sm:py-20 lg:py-24"
                    >
                      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
                        <div className="grid grid-cols-1 items-stretch gap-8 lg:grid-cols-12 lg:gap-12">
                          <motion.div
                            initial={{ opacity: 0, y: 14 }}
                            whileInView={{ opacity: 1, y: 0 }}
                            viewport={{ once: true, amount: 0.15 }}
                            transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
                            className="overflow-hidden rounded-2xl border border-[var(--color-border-hairline)] bg-[var(--color-surface-muted)] shadow-sm lg:col-span-6"
                          >
                            <div className="aspect-[4/3] h-full w-full overflow-hidden">
                              <img
                                src={websiteContent.aboutImageUrl || CLINIC_PHOTOS.receptionDesk}
                                alt={
                                  websiteContent.aboutImageAlt ||
                                  'MA Care Polyclinic main reception desk and sample collection area'
                                }
                                loading="lazy"
                                className="h-full w-full object-cover object-center"
                              />
                            </div>
                          </motion.div>

                          <motion.div
                            initial={{ opacity: 0, y: 14 }}
                            whileInView={{ opacity: 1, y: 0 }}
                            viewport={{ once: true, amount: 0.15 }}
                            transition={{
                              duration: 0.4,
                              delay: 0.06,
                              ease: [0.16, 1, 0.3, 1],
                            }}
                            className="flex flex-col justify-center lg:col-span-6"
                          >
                            <p className="text-sm font-semibold text-[var(--color-teal-primary)]">
                              {websiteContent.aboutEyebrow}
                            </p>
                            <h2 className="mt-2 font-display text-2xl font-semibold tracking-tight text-[var(--color-ink)] sm:text-3xl lg:text-4xl">
                              {websiteContent.aboutHeadline}
                            </h2>
                            <p className="mt-4 text-sm leading-relaxed text-[var(--color-ink-muted)] sm:text-base">
                              {mergedClinicInfo.introduction}
                            </p>

                            <div className="mt-7 grid grid-cols-1 gap-5 border-t border-[var(--color-border-hairline)] pt-6 sm:grid-cols-2">
                              <div>
                                <h3 className="font-display text-lg font-semibold text-[var(--color-ink)]">
                                  Our Mission
                                </h3>
                                <p className="mt-1.5 text-sm leading-relaxed text-[var(--color-ink-muted)]">
                                  {mergedClinicInfo.mission}
                                </p>
                              </div>
                              <div>
                                <h3 className="font-display text-lg font-semibold text-[var(--color-ink)]">
                                  Our Vision
                                </h3>
                                <p className="mt-1.5 text-sm leading-relaxed text-[var(--color-ink-muted)]">
                                  {mergedClinicInfo.vision}
                                </p>
                              </div>
                            </div>

                            <div className="mt-6 space-y-3 border-t border-[var(--color-border-hairline)] pt-5 text-sm leading-relaxed text-[var(--color-ink-muted)]">
                              <p>
                                <strong className="font-semibold text-[var(--color-ink)]">
                                  Patient-Care Approach:
                                </strong>{' '}
                                {mergedClinicInfo.approach}
                              </p>
                              <p>
                                <strong className="font-semibold text-[var(--color-ink)]">
                                  Clinic Facilities:
                                </strong>{' '}
                                {mergedClinicInfo.facilitiesSummary}
                              </p>
                            </div>
                          </motion.div>
                        </div>
                      </div>
                    </section>
                  );
                }

                if (sec.id === 'services') {
                  return (
                    <ServicesSection
                      key="services"
                      services={services}
                      doctors={doctors}
                      onBookService={handleBookService}
                      eyebrow={websiteContent.servicesEyebrow}
                      headline={websiteContent.servicesHeadline}
                      subheadline={websiteContent.servicesSubheadline}
                      diagnosticsImageUrl={websiteContent.diagnosticsImageUrl}
                      diagnosticsImageAlt={websiteContent.diagnosticsImageAlt}
                      procedureImageUrl={websiteContent.procedureImageUrl}
                      procedureImageAlt={websiteContent.procedureImageAlt}
                    />
                  );
                }

                if (sec.id === 'doctors') {
                  return (
                    <DoctorsSection
                      key="doctors"
                      doctors={doctors}
                      onSelectDoctorSlot={handleSelectDoctorSlot}
                      eyebrow={websiteContent.doctorsEyebrow}
                      headline={websiteContent.doctorsHeadline}
                      subheadline={websiteContent.doctorsSubheadline}
                    />
                  );
                }

                if (sec.id === 'gallery') {
                  return (
                    <GallerySection
                      key="gallery"
                      items={
                        managedGallery.length > 0
                          ? managedGallery
                          : DEFAULT_GALLERY_ITEMS
                      }
                      eyebrow={websiteContent.galleryEyebrow}
                      headline={websiteContent.galleryHeadline}
                      subheadline={websiteContent.gallerySubheadline}
                    />
                  );
                }

                return (
                  <ClinicMapSection
                    key="contact"
                    clinicInfo={mergedClinicInfo}
                    headline={websiteContent.contactHeadline}
                    subheadline={websiteContent.contactSubheadline}
                  />
                );
              })}
          </main>
        )}

        <Footer
          clinicInfo={mergedClinicInfo}
          socialLinks={socialLinks}
          onNavigate={scrollToSection}
        />

        {/* Animated Booking Modal (hidden by default; no permanent form on page) */}
        <BookingModal
          open={bookingModalOpen}
          doctors={doctors}
          diagnosticServices={diagnosticServices}
          clinicWhatsappNumber={clinicInfo.whatsappNumber}
          selection={bookingSelection}
          onClose={() => setBookingModalOpen(false)}
          onBookingConfirmed={handleBookingConfirmed}
        />

        {/* Animated Token Status Checking Modal */}
        <TokenStatusModal
          open={tokenModalOpen}
          latestReferenceId={latestReferenceId}
          clinicPhone={clinicInfo.phone}
          onClose={() => setTokenModalOpen(false)}
        />
      </div>
    </MotionConfig>
  );
}
