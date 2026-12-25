import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertCircle,
  Calendar,
  Clock,
  FlaskConical,
  Loader2,
  RefreshCw,
  Stethoscope,
} from 'lucide-react';
import {
  createAppointmentTransaction,
  fetchSlotAvailability,
  normalizePhoneNumber,
} from '../lib/booking';
import {
  getDoctorAvailableDates,
  getDoctorSlotsForDate,
  groupSlotsByPeriod,
} from '../lib/schedule';
import {
  BookingCategory,
  BookingDraft,
  ConfirmedAppointment,
  DiagnosticService,
  DoctorProfile,
  FIELD_LIMITS,
  SlotAvailabilityInfo,
} from '../types/clinic';

interface BookingSectionProps {
  doctors: DoctorProfile[];
  diagnosticServices: DiagnosticService[];
  clinicWhatsappNumber: string;
  selection?: {
    bookingCategory?: BookingCategory;
    specialization?: string;
    doctorId?: string;
    diagnosticServiceId?: string;
    date?: string;
    timeSlot?: string;
    nonce: number;
  };
  modalMode?: boolean;
  forcedCategory?: BookingCategory;
  onBookingConfirmed: (appointment: ConfirmedAppointment) => void;
}

export const BookingSection: React.FC<BookingSectionProps> = ({
  doctors,
  diagnosticServices,
  clinicWhatsappNumber,
  selection,
  modalMode = false,
  forcedCategory,
  onBookingConfirmed,
}) => {
  const specializations = useMemo(() => {
    const unique = new Set<string>();
    doctors.forEach((d) => unique.add(d.specialization));
    return Array.from(unique);
  }, [doctors]);

  const activeDiagnosticServices = useMemo(
    () => diagnosticServices.filter((s) => s.active !== false),
    [diagnosticServices],
  );

  const labCategories = useMemo(() => {
    const unique = new Set<string>();
    activeDiagnosticServices.forEach((s) => unique.add(s.category));
    return Array.from(unique);
  }, [activeDiagnosticServices]);

  const initialSpec = specializations[0] || '';
  const initialDoctor =
    doctors.find((d) => d.specialization === initialSpec) || doctors[0];
  const initialDates = getDoctorAvailableDates(initialDoctor, 21, 6);

  const initialLabCategory = labCategories[0] || '';
  const initialLabService =
    activeDiagnosticServices.find((s) => s.category === initialLabCategory) ||
    activeDiagnosticServices[0];

  const [category, setCategory] = useState<BookingCategory>(forcedCategory || 'DOCTOR');
  const [draft, setDraft] = useState<BookingDraft>({
    bookingCategory: forcedCategory || 'DOCTOR',
    patientName: '',
    mobileNumber: '',
    age: '',
    specialization: initialSpec,
    doctorId: initialDoctor?.id || '',
    testCategory: initialLabCategory,
    diagnosticServiceId: initialLabService?.id || '',
    referringDoctor: '',
    date: initialDates[0]?.isoDate || '',
    timeSlot: '',
    reason: '',
  });

  const [slots, setSlots] = useState<SlotAvailabilityInfo[]>([]);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [slotsError, setSlotsError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);

  // Sync doctors loaded dynamically from Firestore
  useEffect(() => {
    if (!doctors.length) return;
    setDraft((prev) => {
      const doctorExists = doctors.some((d) => d.id === prev.doctorId);
      if (doctorExists) return prev;
      const firstDoc = doctors[0];
      const dates = getDoctorAvailableDates(firstDoc, 21, 6);
      return {
        ...prev,
        specialization: firstDoc.specialization,
        doctorId: firstDoc.id,
        date: prev.bookingCategory === 'LAB' ? prev.date : dates[0]?.isoDate || '',
        timeSlot: prev.bookingCategory === 'LAB' ? prev.timeSlot : '',
      };
    });
  }, [doctors]);

  // Sync diagnostic services loaded dynamically from Firestore
  useEffect(() => {
    if (!activeDiagnosticServices.length) return;
    setDraft((prev) => {
      const exists = activeDiagnosticServices.some(
        (s) => s.id === prev.diagnosticServiceId,
      );
      if (exists) return prev;
      const first = activeDiagnosticServices[0];
      return {
        ...prev,
        testCategory: first.category,
        diagnosticServiceId: first.id,
      };
    });
  }, [activeDiagnosticServices]);

  // Apply external pre-selection from Doctors / Services cards or modal step choice
  useEffect(() => {
    if (forcedCategory && (!selection || !selection.bookingCategory)) {
      if (forcedCategory !== category) {
        setCategory(forcedCategory);
      }
    }
    if (!selection) return;
    if (selection.bookingCategory === 'LAB' && activeDiagnosticServices.length > 0) {
      const targetLab =
        (selection.diagnosticServiceId
          ? activeDiagnosticServices.find((s) => s.id === selection.diagnosticServiceId)
          : undefined) || activeDiagnosticServices[0];
      const labAsDoctor = {
        id: targetLab.id,
        fullName: targetLab.name,
        specialization: targetLab.category,
        availableWeekdays: targetLab.availableWeekdays || [1, 2, 3, 4, 5, 6],
        timeSlots: targetLab.timeSlots,
        defaultSlotCapacity: targetLab.defaultSlotCapacity,
        active: targetLab.active,
        sortOrder: targetLab.sortOrder,
      };
      const dates = getDoctorAvailableDates(labAsDoctor, 21, 6);
      setCategory('LAB');
      setDraft((prev) => ({
        ...prev,
        bookingCategory: 'LAB',
        testCategory: targetLab.category,
        diagnosticServiceId: targetLab.id,
        date: dates[0]?.isoDate || '',
        timeSlot: '',
      }));
      setFormError(null);
      return;
    }

    const targetDoctor =
      doctors.find((d) => d.id === selection.doctorId) ||
      doctors.find((d) => d.specialization === selection.specialization) ||
      doctors[0];
    if (!targetDoctor) return;
    const dates = getDoctorAvailableDates(targetDoctor, 21, 6);
    const chosenDate =
      selection.date && dates.some((d) => d.isoDate === selection.date)
        ? selection.date
        : dates[0]?.isoDate || '';
    const validSlotsForChosenDate = getDoctorSlotsForDate(targetDoctor, chosenDate);
    setCategory('DOCTOR');
    setDraft((prev) => ({
      ...prev,
      bookingCategory: 'DOCTOR',
      specialization: targetDoctor.specialization,
      doctorId: targetDoctor.id,
      date: chosenDate,
      timeSlot:
        selection.timeSlot && validSlotsForChosenDate.includes(selection.timeSlot)
          ? selection.timeSlot
          : '',
    }));
    setFormError(null);
  }, [selection, doctors, activeDiagnosticServices]);

  const doctorsForSpecialization = useMemo(
    () =>
      draft.specialization
        ? doctors.filter((d) => d.specialization === draft.specialization)
        : doctors,
    [doctors, draft.specialization],
  );

  const selectedDoctor = useMemo(
    () =>
      doctorsForSpecialization.find((d) => d.id === draft.doctorId) ||
      doctorsForSpecialization[0],
    [doctorsForSpecialization, draft.doctorId],
  );

  const labServicesForCategory = useMemo(
    () =>
      draft.testCategory
        ? activeDiagnosticServices.filter((s) => s.category === draft.testCategory)
        : activeDiagnosticServices,
    [activeDiagnosticServices, draft.testCategory],
  );

  const selectedLabService = useMemo(
    () =>
      labServicesForCategory.find((s) => s.id === draft.diagnosticServiceId) ||
      labServicesForCategory[0],
    [labServicesForCategory, draft.diagnosticServiceId],
  );

  // Adapter so diagnostic services reuse the exact doctor date-generation engine
  const activeScheduleProfile: DoctorProfile | undefined = useMemo(() => {
    if (category === 'LAB') {
      if (!selectedLabService) return undefined;
      return {
        id: selectedLabService.id,
        fullName: selectedLabService.name,
        specialization: selectedLabService.category,
        availableWeekdays: selectedLabService.availableWeekdays || [1, 2, 3, 4, 5, 6],
        timeSlots: selectedLabService.timeSlots,
        defaultSlotCapacity: selectedLabService.defaultSlotCapacity,
        active: selectedLabService.active,
        sortOrder: selectedLabService.sortOrder,
      };
    }
    return selectedDoctor;
  }, [category, selectedLabService, selectedDoctor]);

  const availableDates = useMemo(
    () => getDoctorAvailableDates(activeScheduleProfile, 21, 6),
    [activeScheduleProfile],
  );

  const loadAvailability = async (profile: DoctorProfile, date: string) => {
    if (!profile?.id || !FIELD_LIMITS.dateRegex.test(date)) {
      setSlots([]);
      return;
    }
    setLoadingSlots(true);
    setSlotsError(null);
    try {
      const candidateSlots = getDoctorSlotsForDate(profile, date);
      const result = await fetchSlotAvailability(
        profile.id,
        date,
        candidateSlots,
        profile.defaultSlotCapacity || 1,
      );
      setSlots(result);
      setDraft((prev) => {
        if (!prev.timeSlot) return prev;
        const stillOpen = result.some(
          (s) => s.timeSlot === prev.timeSlot && s.available,
        );
        return stillOpen ? prev : { ...prev, timeSlot: '' };
      });
    } catch (err) {
      setSlots([]);
      setSlotsError(
        err instanceof Error
          ? err.message
          : 'Unable to check available slots right now.',
      );
    } finally {
      setLoadingSlots(false);
    }
  };

  useEffect(() => {
    if (activeScheduleProfile && draft.date) {
      void loadAvailability(activeScheduleProfile, draft.date);
    }
  }, [activeScheduleProfile?.id, draft.date]);

  const handleCategorySwitch = (nextCategory: BookingCategory) => {
    if (nextCategory === category) return;
    setCategory(nextCategory);
    setFormError(null);
    if (nextCategory === 'LAB') {
      const lab = selectedLabService || activeDiagnosticServices[0];
      const nextDates = lab
        ? getDoctorAvailableDates(
            {
              id: lab.id,
              fullName: lab.name,
              specialization: lab.category,
              availableWeekdays: lab.availableWeekdays || [1, 2, 3, 4, 5, 6],
              timeSlots: lab.timeSlots,
              defaultSlotCapacity: lab.defaultSlotCapacity,
              active: lab.active,
              sortOrder: lab.sortOrder,
            },
            21,
            6,
          )
        : [];
      setDraft((prev) => ({
        ...prev,
        bookingCategory: 'LAB',
        testCategory: lab?.category || prev.testCategory || '',
        diagnosticServiceId: lab?.id || prev.diagnosticServiceId || '',
        date: nextDates[0]?.isoDate || '',
        timeSlot: '',
      }));
    } else {
      const doc = selectedDoctor || doctors[0];
      const nextDates = getDoctorAvailableDates(doc, 21, 6);
      setDraft((prev) => ({
        ...prev,
        bookingCategory: 'DOCTOR',
        specialization: doc?.specialization || prev.specialization,
        doctorId: doc?.id || prev.doctorId,
        date: nextDates[0]?.isoDate || '',
        timeSlot: '',
      }));
    }
  };

  const handleSpecializationChange = (newSpec: string) => {
    const matchingDoctors = doctors.filter((d) => d.specialization === newSpec);
    const nextDoctor = matchingDoctors[0];
    const nextDates = getDoctorAvailableDates(nextDoctor, 21, 6);
    setFormError(null);
    setDraft((prev) => ({
      ...prev,
      specialization: newSpec,
      doctorId: nextDoctor?.id || '',
      date: nextDates[0]?.isoDate || '',
      timeSlot: '',
    }));
  };

  const handleDoctorChange = (newDoctorId: string) => {
    const nextDoctor = doctors.find((d) => d.id === newDoctorId);
    const nextDates = getDoctorAvailableDates(nextDoctor, 21, 6);
    setFormError(null);
    setDraft((prev) => ({
      ...prev,
      doctorId: newDoctorId,
      specialization: nextDoctor?.specialization || prev.specialization,
      date: nextDates[0]?.isoDate || '',
      timeSlot: '',
    }));
  };

  const handleLabCategoryChange = (newCat: string) => {
    const matches = activeDiagnosticServices.filter((s) => s.category === newCat);
    const nextLab = matches[0];
    const nextDates = nextLab
      ? getDoctorAvailableDates(
          {
            id: nextLab.id,
            fullName: nextLab.name,
            specialization: nextLab.category,
            availableWeekdays: nextLab.availableWeekdays || [1, 2, 3, 4, 5, 6],
            timeSlots: nextLab.timeSlots,
            defaultSlotCapacity: nextLab.defaultSlotCapacity,
            active: nextLab.active,
            sortOrder: nextLab.sortOrder,
          },
          21,
          6,
        )
      : [];
    setFormError(null);
    setDraft((prev) => ({
      ...prev,
      testCategory: newCat,
      diagnosticServiceId: nextLab?.id || '',
      date: nextDates[0]?.isoDate || '',
      timeSlot: '',
    }));
  };

  const handleLabServiceChange = (newId: string) => {
    const nextLab = activeDiagnosticServices.find((s) => s.id === newId);
    const nextDates = nextLab
      ? getDoctorAvailableDates(
          {
            id: nextLab.id,
            fullName: nextLab.name,
            specialization: nextLab.category,
            availableWeekdays: nextLab.availableWeekdays || [1, 2, 3, 4, 5, 6],
            timeSlots: nextLab.timeSlots,
            defaultSlotCapacity: nextLab.defaultSlotCapacity,
            active: nextLab.active,
            sortOrder: nextLab.sortOrder,
          },
          21,
          6,
        )
      : [];
    setFormError(null);
    setDraft((prev) => ({
      ...prev,
      diagnosticServiceId: newId,
      testCategory: nextLab?.category || prev.testCategory,
      date: nextDates[0]?.isoDate || '',
      timeSlot: '',
    }));
  };

  const handleDateChange = (newDate: string) => {
    setFormError(null);
    setDraft((prev) => ({
      ...prev,
      date: newDate,
      timeSlot: '',
    }));
  };

  const validateForm = (): string | null => {
    const name = draft.patientName.trim();
    const phone = normalizePhoneNumber(draft.mobileNumber);
    const ageNum = Number(draft.age);

    if (
      name.length < FIELD_LIMITS.patientNameMin ||
      name.length > FIELD_LIMITS.patientNameMax
    ) {
      return 'Please enter the patient’s full name (2–120 characters).';
    }
    if (!FIELD_LIMITS.phoneRegex.test(phone)) {
      return 'Please enter a valid 10-digit mobile number (e.g. 9078347740 or +919078347740).';
    }
    if (
      draft.age.trim() === '' ||
      !Number.isInteger(ageNum) ||
      ageNum < FIELD_LIMITS.ageMin ||
      ageNum > FIELD_LIMITS.ageMax
    ) {
      return 'Please enter a valid age between 0 and 120.';
    }

    if (category === 'DOCTOR') {
      if (!draft.specialization) {
        return 'Please select a specialization.';
      }
      if (!selectedDoctor) {
        return 'Please select a doctor.';
      }
    } else {
      if (!draft.testCategory) {
        return 'Please select a test category.';
      }
      if (!selectedLabService) {
        return 'Please select a laboratory or diagnostic test.';
      }
    }

    if (
      !draft.date ||
      !availableDates.some((d) => d.isoDate === draft.date)
    ) {
      return 'Please select one of the available appointment dates.';
    }
    if (!draft.timeSlot) {
      return 'Please select an available time slot.';
    }
    const chosenSlot = slots.find((s) => s.timeSlot === draft.timeSlot);
    if (chosenSlot && !chosenSlot.available) {
      return 'That time slot has reached capacity. Please choose another slot.';
    }
    return null;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingRef.current) return;
    setFormError(null);
    const validationErr = validateForm();
    if (validationErr || !activeScheduleProfile) {
      setFormError(validationErr || 'Please complete all required fields.');
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);
    try {
      const confirmed = await createAppointmentTransaction({
        draft: { ...draft, bookingCategory: category },
        doctor: category === 'DOCTOR' ? selectedDoctor : undefined,
        diagnosticService: category === 'LAB' ? selectedLabService : undefined,
        clinicWhatsappNumber,
      });
      onBookingConfirmed(confirmed);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Could not save your appointment. Please try again.';
      setFormError(msg);
      if (msg.toLowerCase().includes('slot')) {
        void loadAvailability(activeScheduleProfile, draft.date);
      }
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  return (
    <section
      id={modalMode ? undefined : 'book'}
      className={
        modalMode
          ? ''
          : 'border-t border-[var(--color-border-hairline)] bg-[var(--color-surface-muted)]/65 py-14 sm:py-20'
      }
    >
      <div className={modalMode ? 'w-full' : 'mx-auto max-w-3xl px-4 sm:px-6 lg:px-8'}>
        {!modalMode && (
          <>
            <div className="max-w-xl">
              <p className="text-sm font-semibold text-[var(--color-teal-primary)]">
                Appointment Booking
              </p>
              <h2 className="mt-1.5 font-display text-2xl font-semibold tracking-tight text-[var(--color-ink)] sm:text-3xl">
                Book your appointment at Ma Care
              </h2>
              <p className="mt-2.5 text-sm leading-relaxed text-[var(--color-ink-muted)] sm:text-base">
                Select either a <strong>Doctor Appointment</strong> or a{' '}
                <strong>Laboratory &amp; Diagnostic Test</strong>. Online requests enter the waiting list as{' '}
                <strong>Pending Approval</strong>; Ma Care confirms your slot and issues your official appointment number and token after review.
              </p>
            </div>

            {/* Two Clearly Separated Booking Categories */}
            <div
              role="tablist"
              aria-label="Booking category"
              className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2"
            >
              <button
                type="button"
                role="tab"
                aria-selected={category === 'DOCTOR'}
                onClick={() => handleCategorySwitch('DOCTOR')}
                className={`flex min-h-[60px] items-center gap-3 rounded-2xl border p-4 text-left transition-all ${
                  category === 'DOCTOR'
                    ? 'border-[var(--color-teal-primary)] bg-white text-[var(--color-teal-primary)] shadow-[0_6px_18px_-10px_rgba(11,107,100,0.45)] ring-1 ring-[var(--color-teal-primary)]/20'
                    : 'border-[var(--color-border-hairline)] bg-white/70 text-[var(--color-ink)] hover:border-[var(--color-teal-accent)]'
                }`}
              >
                <div
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                    category === 'DOCTOR'
                      ? 'bg-[var(--color-teal-soft)] text-[var(--color-teal-primary)]'
                      : 'bg-[var(--color-surface-muted)] text-[var(--color-ink-muted)]'
                  }`}
                >
                  <Stethoscope className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-sm font-semibold leading-tight">Doctor Appointment</p>
                  <p className="mt-0.5 text-xs text-[var(--color-ink-muted)]">
                    Consultation by specialization &amp; doctor
                  </p>
                </div>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={category === 'LAB'}
                onClick={() => handleCategorySwitch('LAB')}
                className={`flex min-h-[60px] items-center gap-3 rounded-2xl border p-4 text-left transition-all ${
                  category === 'LAB'
                    ? 'border-[var(--color-teal-primary)] bg-white text-[var(--color-teal-primary)] shadow-[0_6px_18px_-10px_rgba(11,107,100,0.45)] ring-1 ring-[var(--color-teal-primary)]/20'
                    : 'border-[var(--color-border-hairline)] bg-white/70 text-[var(--color-ink)] hover:border-[var(--color-teal-accent)]'
                }`}
              >
                <div
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                    category === 'LAB'
                      ? 'bg-[var(--color-teal-soft)] text-[var(--color-teal-primary)]'
                      : 'bg-[var(--color-surface-muted)] text-[var(--color-ink-muted)]'
                  }`}
                >
                  <FlaskConical className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-sm font-semibold leading-tight">
                    Laboratory &amp; Diagnostic Test
                  </p>
                  <p className="mt-0.5 text-xs text-[var(--color-ink-muted)]">
                    Blood, urine, imaging &amp; diagnostic slots
                  </p>
                </div>
              </button>
            </div>
          </>
        )}

        <form
          onSubmit={handleSubmit}
          noValidate
          className={
            modalMode
              ? 'space-y-5'
              : 'card-soft-depth mt-5 space-y-6 rounded-2xl p-5 sm:p-8'
          }
        >
          <AnimatePresence mode="wait">
            {formError && (
              <motion.div
                key={formError}
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                role="alert"
                className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" />
                <span>{formError}</span>
              </motion.div>
            )}
          </AnimatePresence>

          {/* 1. Full Name */}
          <div>
            <label
              htmlFor="booking-name"
              className="block text-sm font-semibold text-[var(--color-ink)]"
            >
              Patient’s full name *
            </label>
            <input
              id="booking-name"
              type="text"
              autoComplete="name"
              maxLength={FIELD_LIMITS.patientNameMax}
              value={draft.patientName}
              onChange={(e) =>
                setDraft({ ...draft, patientName: e.target.value })
              }
              placeholder="Enter patient’s full name"
              className="input-field mt-1.5 h-12 w-full rounded-xl border border-[var(--color-border-hairline)] bg-[var(--color-canvas)] px-4 text-base text-[var(--color-ink)] placeholder:text-[var(--color-ink-muted)]/60 sm:text-sm"
            />
          </div>

          {/* 2 & 3. Mobile Number + Age */}
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label
                htmlFor="booking-phone"
                className="block text-sm font-semibold text-[var(--color-ink)]"
              >
                Mobile number *
              </label>
              <input
                id="booking-phone"
                type="tel"
                autoComplete="tel"
                inputMode="tel"
                maxLength={16}
                value={draft.mobileNumber}
                onChange={(e) =>
                  setDraft({ ...draft, mobileNumber: e.target.value })
                }
                placeholder="10-digit mobile number"
                className="input-field mt-1.5 h-12 w-full rounded-xl border border-[var(--color-border-hairline)] bg-[var(--color-canvas)] px-4 font-mono text-base tabular-nums text-[var(--color-ink)] placeholder:font-sans placeholder:text-[var(--color-ink-muted)]/60 sm:text-sm"
              />
            </div>

            <div>
              <label
                htmlFor="booking-age"
                className="block text-sm font-semibold text-[var(--color-ink)]"
              >
                Age *
              </label>
              <input
                id="booking-age"
                type="number"
                min={0}
                max={120}
                inputMode="numeric"
                value={draft.age}
                onChange={(e) => setDraft({ ...draft, age: e.target.value })}
                placeholder="Years"
                className="input-field mt-1.5 h-12 w-full rounded-xl border border-[var(--color-border-hairline)] bg-[var(--color-canvas)] px-4 font-mono text-base tabular-nums text-[var(--color-ink)] placeholder:font-sans placeholder:text-[var(--color-ink-muted)]/60 sm:text-sm"
              />
            </div>
          </div>

          {/* 4 & 5. Category-specific selects */}
          {category === 'DOCTOR' ? (
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="booking-specialization"
                  className="block text-sm font-semibold text-[var(--color-ink)]"
                >
                  Select specialization *
                </label>
                <select
                  id="booking-specialization"
                  value={draft.specialization}
                  onChange={(e) => handleSpecializationChange(e.target.value)}
                  className="input-field mt-1.5 h-12 w-full rounded-xl border border-[var(--color-border-hairline)] bg-[var(--color-canvas)] px-3.5 text-base text-[var(--color-ink)] sm:text-sm"
                >
                  {specializations.map((spec) => (
                    <option key={spec} value={spec}>
                      {spec}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="booking-doctor"
                  className="block text-sm font-semibold text-[var(--color-ink)]"
                >
                  Select doctor *
                </label>
                <select
                  id="booking-doctor"
                  value={selectedDoctor?.id || ''}
                  onChange={(e) => handleDoctorChange(e.target.value)}
                  className="input-field mt-1.5 h-12 w-full rounded-xl border border-[var(--color-border-hairline)] bg-[var(--color-canvas)] px-3.5 text-base text-[var(--color-ink)] sm:text-sm"
                >
                  {doctorsForSpecialization.map((doc) => (
                    <option key={doc.id} value={doc.id}>
                      {doc.fullName}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {selectedLabService?.isPlaceholder && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs leading-relaxed text-amber-900">
                  Note: Diagnostic service listings shown here are editable categories managed by Ma Care. Availability of each specific test will be confirmed by clinic reception upon approval.
                </div>
              )}
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="booking-test-category"
                    className="block text-sm font-semibold text-[var(--color-ink)]"
                  >
                    Test category *
                  </label>
                  <select
                    id="booking-test-category"
                    value={draft.testCategory || ''}
                    onChange={(e) => handleLabCategoryChange(e.target.value)}
                    className="input-field mt-1.5 h-12 w-full rounded-xl border border-[var(--color-border-hairline)] bg-[var(--color-canvas)] px-3.5 text-base text-[var(--color-ink)] sm:text-sm"
                  >
                    {labCategories.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="booking-test-name"
                    className="block text-sm font-semibold text-[var(--color-ink)]"
                  >
                    Select test / service *
                  </label>
                  <select
                    id="booking-test-name"
                    value={selectedLabService?.id || ''}
                    onChange={(e) => handleLabServiceChange(e.target.value)}
                    className="input-field mt-1.5 h-12 w-full rounded-xl border border-[var(--color-border-hairline)] bg-[var(--color-canvas)] px-3.5 text-base text-[var(--color-ink)] sm:text-sm"
                  >
                    {labServicesForCategory.map((svc) => (
                      <option key={svc.id} value={svc.id}>
                        {svc.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label
                  htmlFor="booking-referring-doctor"
                  className="block text-sm font-semibold text-[var(--color-ink)]"
                >
                  Referring doctor name{' '}
                  <span className="font-normal text-[var(--color-ink-muted)]">
                    (optional)
                  </span>
                </label>
                <input
                  id="booking-referring-doctor"
                  type="text"
                  maxLength={120}
                  value={draft.referringDoctor || ''}
                  onChange={(e) =>
                    setDraft({ ...draft, referringDoctor: e.target.value })
                  }
                  placeholder="Enter referring doctor if prescribed"
                  className="input-field mt-1.5 h-12 w-full rounded-xl border border-[var(--color-border-hairline)] bg-[var(--color-canvas)] px-4 text-base text-[var(--color-ink)] placeholder:text-[var(--color-ink-muted)]/60 sm:text-sm"
                />
              </div>
            </div>
          )}

          {/* 6. Appointment Date (Weekday + Full Date) */}
          <div>
            <label
              htmlFor="booking-date-select"
              className="flex items-center gap-1.5 text-sm font-semibold text-[var(--color-ink)]"
            >
              <Calendar className="h-4 w-4 text-[var(--color-teal-primary)]" />
              {category === 'LAB'
                ? 'Select preferred test date *'
                : 'Select appointment date *'}
            </label>
            <select
              id="booking-date-select"
              value={draft.date}
              onChange={(e) => handleDateChange(e.target.value)}
              className="input-field mt-1.5 h-12 w-full rounded-xl border border-[var(--color-border-hairline)] bg-[var(--color-canvas)] px-3.5 text-base text-[var(--color-ink)] sm:text-sm"
            >
              {availableDates.map((d) => (
                <option key={d.isoDate} value={d.isoDate}>
                  {d.displayLabel}
                </option>
              ))}
            </select>

            <motion.div
              key={activeScheduleProfile?.id || 'no-profile'}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2"
            >
              {availableDates.slice(0, 4).map((d) => {
                const isSelected = draft.date === d.isoDate;
                return (
                  <button
                    key={d.isoDate}
                    type="button"
                    onClick={() => handleDateChange(d.isoDate)}
                    className={`tap-chip min-h-[44px] rounded-xl border px-3.5 py-2 text-left text-xs font-medium ${
                      isSelected
                        ? 'border-[var(--color-teal-primary)] bg-[var(--color-teal-soft)] text-[var(--color-teal-primary)] shadow-[0_2px_8px_-3px_rgba(11,107,100,0.28)]'
                        : 'border-[var(--color-border-hairline)] bg-[var(--color-canvas)] text-[var(--color-ink)] hover:border-[var(--color-teal-accent)]'
                    }`}
                  >
                    {d.displayLabel}
                  </button>
                );
              })}
            </motion.div>
          </div>

          {/* 7. Available Time Slots (Live Multi-Patient Capacity) */}
          <div>
            <div className="flex items-center justify-between gap-3">
              <span className="flex items-center gap-1.5 text-sm font-semibold text-[var(--color-ink)]">
                <Clock className="h-4 w-4 text-[var(--color-teal-primary)]" />
                {category === 'LAB'
                  ? 'Select preferred time slot *'
                  : 'Select available time slot *'}
              </span>
              <button
                type="button"
                onClick={() =>
                  activeScheduleProfile &&
                  loadAvailability(activeScheduleProfile, draft.date)
                }
                disabled={loadingSlots}
                className="inline-flex min-h-[36px] items-center gap-1.5 text-xs font-semibold text-[var(--color-teal-primary)] hover:underline disabled:opacity-50"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${loadingSlots ? 'animate-spin' : ''}`}
                />
                Refresh
              </button>
            </div>

            {loadingSlots ? (
              <div className="mt-3 flex items-center gap-2 rounded-xl border border-[var(--color-border-hairline)] bg-[var(--color-canvas)] px-4 py-5 text-sm text-[var(--color-ink-muted)]">
                <Loader2 className="h-4 w-4 animate-spin text-[var(--color-teal-primary)]" />
                Checking available slots…
              </div>
            ) : slotsError ? (
              <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-4 text-sm text-amber-900">
                {slotsError}
              </div>
            ) : (
              <motion.div
                key={`${activeScheduleProfile?.id}-${draft.date}`}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                className="mt-3 space-y-3"
              >
                {groupSlotsByPeriod(slots, (s) => s.timeSlot).map((group) => (
                  <div
                    key={group.period}
                    className="rounded-xl border border-[var(--color-border-hairline)] bg-[var(--color-canvas)]/70 p-3"
                  >
                    <p className="mb-2 flex items-center justify-between text-[11px] font-semibold text-[var(--color-ink)]">
                      <span>{group.label}</span>
                      <span className="font-normal text-[var(--color-ink-muted)]">
                        {group.rangeLabel}
                      </span>
                    </p>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                      {group.items.map((slot) => {
                        const isSelected = draft.timeSlot === slot.timeSlot;
                        return (
                          <button
                            key={slot.timeSlot}
                            type="button"
                            disabled={!slot.available}
                            onClick={() =>
                              setDraft((prev) => ({
                                ...prev,
                                timeSlot: slot.timeSlot,
                              }))
                            }
                            className={`tap-chip min-h-[44px] rounded-xl px-2.5 py-2 font-mono text-xs font-semibold tabular-nums ${
                              !slot.available
                                ? 'cursor-not-allowed border border-[var(--color-border-hairline)] bg-[var(--color-surface-muted)] text-[var(--color-ink-muted)]/60 line-through'
                                : isSelected
                                  ? 'btn-tactile-primary'
                                  : 'btn-tactile-secondary'
                            }`}
                          >
                            {slot.timeSlot}
                            {!slot.available ? (
                              <span className="block font-sans text-[10px] font-normal no-underline">
                                {slot.reason === 'blocked' || slot.reason === 'disabled'
                                  ? 'Unavailable'
                                  : 'Booked'}
                              </span>
                            ) : slot.capacity > 1 ? (
                              <span className="block font-sans text-[10px] font-normal opacity-80">
                                {slot.remaining} of {slot.capacity} left
                              </span>
                            ) : null}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
                {slots.length === 0 && (
                  <p className="rounded-xl border border-[var(--color-border-hairline)] bg-[var(--color-canvas)] px-4 py-4 text-xs text-[var(--color-ink-muted)]">
                    No appointment slots are configured for this date. Please select another available date.
                  </p>
                )}
              </motion.div>
            )}
          </div>

          {/* 8. Optional Reason / Additional Information */}
          <div>
            <label
              htmlFor="booking-reason"
              className="block text-sm font-semibold text-[var(--color-ink)]"
            >
              {category === 'LAB'
                ? 'Additional information / test notes'
                : 'Reason for visit / checkup'}{' '}
              <span className="font-normal text-[var(--color-ink-muted)]">
                (optional)
              </span>
            </label>
            <textarea
              id="booking-reason"
              rows={2}
              maxLength={FIELD_LIMITS.reasonMax}
              value={draft.reason}
              onChange={(e) => setDraft({ ...draft, reason: e.target.value })}
              placeholder={
                category === 'LAB'
                  ? 'Any specific test name or fasting/preparation note'
                  : 'Briefly describe your checkup or visit reason'
              }
              className="input-field mt-1.5 w-full rounded-xl border border-[var(--color-border-hairline)] bg-[var(--color-canvas)] px-4 py-3 text-base text-[var(--color-ink)] placeholder:text-[var(--color-ink-muted)]/60 sm:text-sm"
            />
          </div>

          {/* 9. Single Book Appointment Submit Button */}
          <div className="pt-2">
            <button
              type="submit"
              disabled={submitting || loadingSlots}
              className="btn-tactile-primary flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl px-6 py-3 text-base font-semibold disabled:opacity-65"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-5 w-5 animate-spin" />
                  Submitting Request…
                </>
              ) : (
                'Book Appointment'
              )}
            </button>
            <p className="mt-3 text-center text-xs leading-relaxed text-[var(--color-ink-muted)]">
              After saving your request, you will receive a Request Number and WhatsApp will open automatically to notify Ma Care (+91 90783 47740). Your official appointment number and token are sent after clinic approval.
            </p>
          </div>
        </form>
      </div>
    </section>
  );
};
