import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft, ArrowRight, FlaskConical, Stethoscope, X } from 'lucide-react';
import {
  BookingCategory,
  ConfirmedAppointment,
  DiagnosticService,
  DoctorProfile,
} from '../types/clinic';
import { BookingSection } from './BookingSection';

interface BookingModalProps {
  open: boolean;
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
  onClose: () => void;
  onBookingConfirmed: (appointment: ConfirmedAppointment) => void;
}

export const BookingModal: React.FC<BookingModalProps> = ({
  open,
  doctors,
  diagnosticServices,
  clinicWhatsappNumber,
  selection,
  onClose,
  onBookingConfirmed,
}) => {
  const [step, setStep] = useState<'category' | 'form'>('category');
  const [selectedCategory, setSelectedCategory] = useState<BookingCategory>('DOCTOR');
  const [localSelection, setLocalSelection] = useState(selection);

  // Sync step whenever modal opens
  useEffect(() => {
    if (!open) return;
    if (selection?.bookingCategory) {
      setSelectedCategory(selection.bookingCategory);
      setLocalSelection(selection);
      setStep('form');
    } else if (selection?.doctorId || selection?.specialization) {
      setSelectedCategory('DOCTOR');
      setLocalSelection({ ...selection, bookingCategory: 'DOCTOR' });
      setStep('form');
    } else {
      setLocalSelection(undefined);
      setStep('category');
    }
  }, [open, selection]);

  // Lock background scrolling & handle Escape key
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

  const handleChooseCategory = (cat: BookingCategory) => {
    setSelectedCategory(cat);
    setLocalSelection({
      bookingCategory: cat,
      nonce: Date.now(),
    });
    setStep('form');
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-[#091516]/65 p-3 backdrop-blur-sm sm:items-center sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-labelledby="booking-modal-title"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 18 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            transition={{ duration: 0.26, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="relative my-4 flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-[var(--color-border-hairline)] bg-white shadow-2xl"
          >
            {/* Sticky Modal Header */}
            <div className="flex items-start justify-between gap-4 border-b border-[var(--color-border-hairline)] bg-[var(--color-canvas)] px-5 py-4 sm:px-7 sm:py-5">
              <div className="min-w-0">
                {step === 'form' && (
                  <button
                    type="button"
                    onClick={() => setStep('category')}
                    className="mb-1.5 inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--color-teal-primary)] hover:underline"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    Back to categories
                  </button>
                )}
                <h2
                  id="booking-modal-title"
                  className="font-display text-xl font-semibold tracking-tight text-[var(--color-ink)] sm:text-2xl"
                >
                  {step === 'category'
                    ? 'Book an Appointment'
                    : selectedCategory === 'LAB'
                      ? 'Laboratory & Diagnostic Test'
                      : 'Doctor Appointment'}
                </h2>
                <p className="mt-0.5 text-xs text-[var(--color-ink-muted)] sm:text-sm">
                  {step === 'category'
                    ? 'Choose a booking category to continue.'
                    : 'Requests enter our waiting list as Pending Approval until confirmed by MA Care.'}
                </p>
              </div>

              <button
                type="button"
                onClick={onClose}
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[var(--color-border-hairline)] bg-white text-[var(--color-ink)] transition-colors hover:bg-[var(--color-surface-muted)]"
                aria-label="Close booking modal"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Scrollable Modal Body */}
            <div className="overflow-y-auto px-5 py-6 sm:px-7 sm:py-7">
              <AnimatePresence mode="wait">
                {step === 'category' ? (
                  <motion.div
                    key="booking-step-category"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                    className="grid grid-cols-1 gap-4 sm:grid-cols-2"
                  >
                    <button
                      type="button"
                      onClick={() => handleChooseCategory('DOCTOR')}
                      className="group flex flex-col items-start rounded-2xl border border-[var(--color-border-hairline)] bg-[var(--color-canvas)] p-6 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-[var(--color-teal-primary)] hover:bg-[var(--color-teal-soft)]/45 hover:shadow-md"
                    >
                      <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-[var(--color-teal-primary)] shadow-xs ring-1 ring-[var(--color-border-hairline)] transition-colors group-hover:bg-[var(--color-teal-primary)] group-hover:text-white">
                        <Stethoscope className="h-6 w-6" />
                      </div>
                      <h3 className="mt-5 font-display text-lg font-semibold text-[var(--color-ink)]">
                        Doctor Appointment
                      </h3>
                      <p className="mt-1.5 text-sm leading-relaxed text-[var(--color-ink-muted)]">
                        Book outpatient and specialist consultations by specialization, doctor, date, and available time slot.
                      </p>
                      <span className="mt-5 inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--color-teal-primary)]">
                        Select category
                        <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleChooseCategory('LAB')}
                      className="group flex flex-col items-start rounded-2xl border border-[var(--color-border-hairline)] bg-[var(--color-canvas)] p-6 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-[var(--color-teal-primary)] hover:bg-[var(--color-teal-soft)]/45 hover:shadow-md"
                    >
                      <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-[var(--color-teal-primary)] shadow-xs ring-1 ring-[var(--color-border-hairline)] transition-colors group-hover:bg-[var(--color-teal-primary)] group-hover:text-white">
                        <FlaskConical className="h-6 w-6" />
                      </div>
                      <h3 className="mt-5 font-display text-lg font-semibold text-[var(--color-ink)]">
                        Laboratory &amp; Diagnostic Test Appointment
                      </h3>
                      <p className="mt-1.5 text-sm leading-relaxed text-[var(--color-ink-muted)]">
                        Request slots for Ultrasound / USG, CT, MRI, X-Ray, ECHO, TMT, PFT, Video Laryngoscopy, and laboratory tests.
                      </p>
                      <span className="mt-5 inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--color-teal-primary)]">
                        Select category
                        <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                      </span>
                    </button>
                  </motion.div>
                ) : (
                  <motion.div
                    key={`booking-step-form-${selectedCategory}`}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                  >
                    <BookingSection
                      doctors={doctors}
                      diagnosticServices={diagnosticServices}
                      clinicWhatsappNumber={clinicWhatsappNumber}
                      selection={localSelection}
                      modalMode
                      forcedCategory={selectedCategory}
                      onBookingConfirmed={onBookingConfirmed}
                    />
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
