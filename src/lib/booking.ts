import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  runTransaction,
  serverTimestamp,
  where,
} from 'firebase/firestore';
import {
  CLINIC_TIME_SLOTS,
  DEFAULT_CLINIC_INFO,
  DEFAULT_DIAGNOSTIC_SERVICES,
  DEFAULT_DOCTORS,
  DEFAULT_SERVICES,
  DEFAULT_SOCIAL_LINKS,
  DEFAULT_WEBSITE_CONTENT,
} from '../data/clinicDefaults';
import {
  AppointmentStatus,
  BookingCategory,
  BookingDraft,
  ClinicInfo,
  ClinicService,
  ConfirmedAppointment,
  DiagnosticService,
  DoctorProfile,
  FIELD_LIMITS,
  GalleryCategory,
  GalleryItem,
  PublicStatusRecord,
  SlotAvailabilityInfo,
  SocialLinkItem,
  WebsiteContent,
} from '../types/clinic';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  formatFullDateFromIso,
  getDoctorSlotsForDate,
  getWeekdayNameFromIso,
} from './schedule';

const REF_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function sanitizeSlotToken(slot: string): string {
  return slot.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
}

export function buildSlotLockId(
  doctorId: string,
  date: string,
  timeSlot: string,
): string {
  return `${doctorId}_${date}_${sanitizeSlotToken(timeSlot)}`.slice(0, 120);
}

export function buildQueueId(date: string): string {
  return `queue_${date}`;
}

export function generateAppointmentReference(date: string): string {
  const compactDate = date.replace(/-/g, '').slice(2, 8);
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  let suffix = '';
  for (let i = 0; i < 8; i++) {
    suffix += REF_ALPHABET[bytes[i] % REF_ALPHABET.length];
  }
  return `MC-${compactDate}-${suffix}`;
}

/** Formats sequential queue token as #01, #02, #03... */
export function formatTokenDisplay(sequence: number): string {
  return `#${String(sequence).padStart(2, '0')}`;
}

export function normalizePhoneNumber(input: string): string {
  const trimmed = input.trim().replace(/[\s\-()]/g, '');
  if (/^\d{10}$/.test(trimmed)) {
    return `+91${trimmed}`;
  }
  if (/^0\d{10}$/.test(trimmed)) {
    return `+91${trimmed.slice(1)}`;
  }
  if (/^91\d{10}$/.test(trimmed)) {
    return `+${trimmed}`;
  }
  return trimmed;
}

/** Converts a phone number to pure digits suitable for https://wa.me/{digits} */
export function toWhatsAppDigits(input: string): string {
  const normalized = normalizePhoneNumber(input);
  return normalized.replace(/[^\d]/g, '');
}

export function formatBookingCategoryLabel(category?: BookingCategory): string {
  return category === 'LAB' ? 'Laboratory & Diagnostic' : 'Doctor Appointment';
}

export function buildWhatsAppClickToChat(params: {
  destinationPhone?: string;
  clinicWhatsappDigits?: string;
  message: string;
}): string {
  const raw = params.destinationPhone || params.clinicWhatsappDigits || '919078347740';
  const digits = toWhatsAppDigits(raw) || '919078347740';
  return `https://wa.me/${digits}?text=${encodeURIComponent(params.message)}`;
}

/** Exact Patient -> Clinic (+91 90783 47740) pre-filled request message */
export function buildPatientRequestWhatsAppText(params: {
  patientName: string;
  mobileNumber: string;
  referenceId: string;
  bookingCategory: BookingCategory;
  doctorOrTestName: string;
  specialization?: string;
  date: string;
  timeSlot: string;
}): string {
  const fullDate = formatFullDateFromIso(params.date);
  const categoryLabel = formatBookingCategoryLabel(params.bookingCategory);
  const lines = [
    'HELLO MA CARE – APPOINTMENT REQUEST',
    '',
    'Dear Ma Care Team,',
    '',
    'I have submitted an appointment request through your website.',
    '',
    'My Details:',
    '',
    `- Patient Name: ${params.patientName}`,
    `- Patient Mobile Number: ${params.mobileNumber}`,
    `- Request Number: ${params.referenceId}`,
    `- Booking Category: ${categoryLabel}`,
    `- Doctor / Test Name: ${params.doctorOrTestName}`,
  ];
  if (params.specialization && params.specialization.trim()) {
    lines.push(`- Specialization: ${params.specialization.trim()}`);
  }
  lines.push(
    `- Appointment Date: ${fullDate}`,
    `- Appointment Time: ${params.timeSlot}`,
    '',
    'My appointment request is currently awaiting approval.',
    '',
    'Please assist me with the further process.',
    '',
    'Thank you.',
  );
  return lines.join('\n');
}

/** Exact Admin Approval -> Patient Registered Mobile pre-filled confirmation message */
export function buildPatientConfirmationWhatsAppText(params: {
  patientName: string;
  appointmentNumber: string;
  tokenDisplay: string;
  bookingCategory?: BookingCategory;
  doctorOrTestName: string;
  specialization?: string;
  date: string;
  timeSlot: string;
  referenceId: string;
}): string {
  const fullDate = formatFullDateFromIso(params.date);
  const categoryLabel = formatBookingCategoryLabel(params.bookingCategory);
  const lines = [
    'MA CARE – APPOINTMENT CONFIRMATION',
    '',
    `Dear ${params.patientName},`,
    '',
    'Your appointment at Ma Care has been confirmed!',
    '',
    'Appointment Details:',
    '',
    `- Patient Name: ${params.patientName}`,
    `- Appointment Number: ${params.appointmentNumber}`,
    `- Token Number: ${params.tokenDisplay}`,
    `- Booking Category: ${categoryLabel}`,
    `- Doctor / Test Name: ${params.doctorOrTestName}`,
  ];
  if (params.specialization && params.specialization.trim()) {
    lines.push(`- Specialization: ${params.specialization.trim()}`);
  }
  lines.push(
    `- Appointment Date: ${fullDate}`,
    `- Appointment Time: ${params.timeSlot}`,
    `- Request Number: ${params.referenceId}`,
    '- Status: CONFIRMED',
    '',
    'Thank you for choosing Ma Care.',
    '',
    'For assistance, contact: +91 90783 47740.',
  );
  return lines.join('\n');
}

export function buildClinicNotificationText(params: {
  patientName: string;
  mobileNumber: string;
  tokenDisplay: string;
  reason: string;
  doctorName: string;
  specialization: string;
  appointmentDay: string;
  date: string;
  timeSlot: string;
  referenceId: string;
  bookingCategory?: BookingCategory;
}): string {
  const isPending =
    !params.tokenDisplay ||
    params.tokenDisplay === 'PENDING' ||
    params.tokenDisplay === 'Pending Approval';

  if (isPending) {
    return buildPatientRequestWhatsAppText({
      patientName: params.patientName,
      mobileNumber: params.mobileNumber,
      referenceId: params.referenceId,
      bookingCategory: params.bookingCategory || 'DOCTOR',
      doctorOrTestName: params.doctorName,
      specialization: params.specialization,
      date: params.date,
      timeSlot: params.timeSlot,
    });
  }

  return buildPatientConfirmationWhatsAppText({
    patientName: params.patientName,
    appointmentNumber: '',
    tokenDisplay: params.tokenDisplay,
    bookingCategory: params.bookingCategory || 'DOCTOR',
    doctorOrTestName: params.doctorName,
    specialization: params.specialization,
    date: params.date,
    timeSlot: params.timeSlot,
    referenceId: params.referenceId,
  });
}

export async function fetchClinicContent(): Promise<{
  clinicInfo: ClinicInfo;
  doctors: DoctorProfile[];
  services: ClinicService[];
  diagnosticServices: DiagnosticService[];
  socialLinks: SocialLinkItem[];
  galleryItems: GalleryItem[];
}> {
  const [infoSnap, doctorsSnap, servicesSnap, diagSnap, socialsSnap, gallerySnap] =
    await Promise.allSettled([
      getDoc(doc(db, 'clinicInformation', 'main')),
      getDocs(
        query(collection(db, 'doctors'), where('active', '==', true), limit(24)),
      ),
      getDocs(
        query(
          collection(db, 'services'),
          where('active', '==', true),
          limit(24),
        ),
      ),
      getDocs(
        query(
          collection(db, 'diagnosticServices'),
          where('active', '==', true),
          limit(48),
        ),
      ),
      getDocs(
        query(
          collection(db, 'socialLinks'),
          where('active', '==', true),
          limit(12),
        ),
      ),
      getDocs(
        query(
          collection(db, 'galleryItems'),
          where('active', '==', true),
          limit(30),
        ),
      ),
    ]);

  const rawInfo =
    infoSnap.status === 'fulfilled' && infoSnap.value.exists()
      ? (infoSnap.value.data() as Partial<ClinicInfo>)
      : null;

  const clinicInfo: ClinicInfo = rawInfo
    ? {
        ...DEFAULT_CLINIC_INFO,
        ...rawInfo,
        // Preserve official clinic branding & sole official contact number
        clinicName: 'MA Care Polyclinic',
        phone: DEFAULT_CLINIC_INFO.phone,
        whatsappNumber: DEFAULT_CLINIC_INFO.whatsappNumber,
        whatsappDisplay: DEFAULT_CLINIC_INFO.whatsappDisplay,
      }
    : DEFAULT_CLINIC_INFO;

  const doctors: DoctorProfile[] =
    doctorsSnap.status === 'fulfilled' && !doctorsSnap.value.empty
      ? doctorsSnap.value.docs
          .map((d) => {
            const raw = d.data() as Partial<DoctorProfile>;
            return {
              id: d.id,
              fullName: raw.fullName || 'Doctor Slot',
              designation: raw.designation || undefined,
              qualification: raw.qualification || undefined,
              experience: raw.experience || undefined,
              specialization: raw.specialization || 'General Consultation',
              consultationCategory: raw.consultationCategory || undefined,
              consultationLocation: raw.consultationLocation || undefined,
              description: raw.description || undefined,
              photoUrl: raw.photoUrl || undefined,
              availabilityLabel: raw.availabilityLabel || undefined,
              availableDays: raw.availableDays || undefined,
              availableDates: Array.isArray(raw.availableDates)
                ? raw.availableDates
                : undefined,
              availableWeekdays: Array.isArray(raw.availableWeekdays)
                ? raw.availableWeekdays
                : undefined,
              blockedDates: Array.isArray(raw.blockedDates)
                ? raw.blockedDates
                : undefined,
              scheduleStartDate: raw.scheduleStartDate || undefined,
              scheduleEndDate: raw.scheduleEndDate || undefined,
              dateSchedules:
                raw.dateSchedules && typeof raw.dateSchedules === 'object'
                  ? raw.dateSchedules
                  : undefined,
              weekdaySchedules:
                raw.weekdaySchedules && typeof raw.weekdaySchedules === 'object'
                  ? raw.weekdaySchedules
                  : undefined,
              timeSlots:
                Array.isArray(raw.timeSlots) && raw.timeSlots.length > 0
                  ? raw.timeSlots
                  : CLINIC_TIME_SLOTS,
              startTime: raw.startTime,
              endTime: raw.endTime,
              slotDurationMinutes: raw.slotDurationMinutes,
              defaultSlotCapacity: Math.max(1, Number(raw.defaultSlotCapacity ?? 1)),
              availabilityStatus: raw.availabilityStatus || 'Available',
              isPlaceholder: Boolean(raw.isPlaceholder),
              active: Boolean(raw.active ?? true),
              sortOrder: Number(raw.sortOrder ?? 0),
              version: Number(raw.version ?? 1),
            };
          })
          .sort((a, b) => a.sortOrder - b.sortOrder)
      : DEFAULT_DOCTORS;

  const services: ClinicService[] =
    servicesSnap.status === 'fulfilled' && !servicesSnap.value.empty
      ? servicesSnap.value.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<ClinicService, 'id'>) }))
          .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
      : DEFAULT_SERVICES;

  const diagnosticServices: DiagnosticService[] =
    diagSnap.status === 'fulfilled' && !diagSnap.value.empty
      ? diagSnap.value.docs
          .map((d) => {
            const raw = d.data() as Partial<DiagnosticService>;
            return {
              id: d.id,
              category: raw.category || 'Other',
              name: raw.name || 'Diagnostic Test',
              description: raw.description || '',
              availableWeekdays: Array.isArray(raw.availableWeekdays)
                ? raw.availableWeekdays
                : [1, 2, 3, 4, 5, 6],
              timeSlots:
                Array.isArray(raw.timeSlots) && raw.timeSlots.length > 0
                  ? raw.timeSlots
                  : CLINIC_TIME_SLOTS,
              defaultSlotCapacity: Math.max(1, Number(raw.defaultSlotCapacity ?? 2)),
              isPlaceholder: Boolean(raw.isPlaceholder),
              active: Boolean(raw.active ?? true),
              sortOrder: Number(raw.sortOrder ?? 0),
            };
          })
          .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
      : DEFAULT_DIAGNOSTIC_SERVICES;

  const socialLinks: SocialLinkItem[] =
    socialsSnap.status === 'fulfilled' && !socialsSnap.value.empty
      ? socialsSnap.value.docs.map((d) => {
          const item = {
            id: d.id,
            ...(d.data() as Omit<SocialLinkItem, 'id'>),
          };
          if (item.platform === 'whatsapp') {
            return {
              ...item,
              handle: DEFAULT_CLINIC_INFO.whatsappDisplay,
              url: `https://wa.me/${DEFAULT_CLINIC_INFO.whatsappNumber}`,
            };
          }
          return item;
        })
      : DEFAULT_SOCIAL_LINKS;

  const galleryItems: GalleryItem[] =
    gallerySnap.status === 'fulfilled' && !gallerySnap.value.empty
      ? gallerySnap.value.docs
          .map((d) => {
            const raw = d.data() as {
              title?: string;
              category?: Exclude<GalleryCategory, GalleryCategory.ALL>;
              caption?: string;
              imageUrl?: string;
              isRealPhoto?: boolean;
              active?: boolean;
              sortOrder?: number;
            };
            return {
              id: d.id,
              title: raw.title || 'Ma Care Facility',
              category: raw.category || GalleryCategory.RECEPTION,
              caption: raw.caption || '',
              imageUrl: raw.imageUrl || '',
              isPlaceholderNotice: !raw.isRealPhoto,
              isRealPhoto: Boolean(raw.isRealPhoto),
              active: Boolean(raw.active ?? true),
              sortOrder: Number(raw.sortOrder ?? 0),
            };
          })
          .filter((item) => Boolean(item.imageUrl))
          .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
      : [];

  return { clinicInfo, doctors, services, diagnosticServices, socialLinks, galleryItems };
}

export async function loadPublishedWebsiteContent(): Promise<WebsiteContent> {
  try {
    const snap = await getDoc(doc(db, 'websiteContent', 'published'));
    if (snap.exists()) {
      const data = snap.data() as {
        content?: Partial<WebsiteContent>;
        version?: number;
        publishedAtIso?: string;
        updatedBy?: string;
      };
      if (data.content && typeof data.content === 'object') {
        return {
          ...DEFAULT_WEBSITE_CONTENT,
          ...data.content,
          publishedVersion:
            typeof data.version === 'number'
              ? data.version
              : data.content.publishedVersion ?? 1,
          publishedAtIso: data.publishedAtIso || data.content.publishedAtIso,
          updatedBy: data.updatedBy || data.content.updatedBy,
          sectionOrder:
            Array.isArray(data.content.sectionOrder) &&
            data.content.sectionOrder.length > 0
              ? data.content.sectionOrder
              : DEFAULT_WEBSITE_CONTENT.sectionOrder,
          announcements: Array.isArray(data.content.announcements)
            ? data.content.announcements
            : [],
        };
      }
    }
  } catch {
    // Gracefully fall back to current live public defaults
  }
  return DEFAULT_WEBSITE_CONTENT;
}

export async function fetchSlotAvailability(
  doctorId: string,
  date: string,
  candidateSlots: string[] = CLINIC_TIME_SLOTS,
  defaultCapacity = 1,
): Promise<SlotAvailabilityInfo[]> {
  const safeDefaultCap = Math.max(1, Math.min(50, Number(defaultCapacity) || 1));
  if (!doctorId || !FIELD_LIMITS.dateRegex.test(date)) {
    return candidateSlots.map((timeSlot) => ({
      timeSlot,
      available: true,
      capacity: safeDefaultCap,
      bookedCount: 0,
      pendingCount: 0,
      remaining: safeDefaultCap,
      enabled: true,
    }));
  }

  const path = 'availability';
  try {
    const q = query(
      collection(db, path),
      where('date', '==', date),
      where('doctorId', '==', doctorId),
      where('status', 'in', ['open', 'booked', 'full', 'blocked']),
      limit(60),
    );
    const snap = await getDocs(q);
    const slotMap = new Map<
      string,
      {
        status: 'open' | 'booked' | 'full' | 'blocked';
        capacity: number;
        bookedCount: number;
        pendingCount: number;
        enabled: boolean;
      }
    >();
    snap.forEach((docSnap) => {
      const data = docSnap.data() as {
        timeSlot?: string;
        status?: 'open' | 'booked' | 'full' | 'blocked';
        capacity?: number;
        bookedCount?: number;
        pendingCount?: number;
        enabled?: boolean;
      };
      if (data.timeSlot && data.status) {
        const isLegacySingleLock =
          data.capacity === undefined && data.status === 'booked';
        const cap = isLegacySingleLock
          ? 1
          : Math.max(1, Number(data.capacity ?? safeDefaultCap));
        const booked = isLegacySingleLock
          ? 1
          : Math.max(0, Number(data.bookedCount ?? 0));
        const pending = Math.max(0, Number(data.pendingCount ?? 0));
        const enabled = data.enabled !== false && data.status !== 'blocked';
        slotMap.set(data.timeSlot, {
          status: data.status,
          capacity: cap,
          bookedCount: booked,
          pendingCount: pending,
          enabled,
        });
      }
    });

    return candidateSlots.map((timeSlot) => {
      const entry = slotMap.get(timeSlot);
      if (!entry) {
        return {
          timeSlot,
          available: true,
          capacity: safeDefaultCap,
          bookedCount: 0,
          pendingCount: 0,
          remaining: safeDefaultCap,
          enabled: true,
        };
      }
      const remaining = entry.enabled
        ? Math.max(0, entry.capacity - entry.bookedCount - entry.pendingCount)
        : 0;
      const reason = !entry.enabled
        ? entry.status === 'blocked'
          ? 'blocked'
          : 'disabled'
        : remaining <= 0
          ? 'full'
          : undefined;
      return {
        timeSlot,
        available: entry.enabled && remaining > 0,
        capacity: entry.capacity,
        bookedCount: entry.bookedCount,
        pendingCount: entry.pendingCount,
        remaining,
        enabled: entry.enabled,
        reason,
      };
    });
  } catch (error) {
    console.warn('Could not verify live slot availability:', error);
    throw new Error(
      'Unable to verify live slot availability right now. Please try again in a moment.',
    );
  }
}

export async function createAppointmentTransaction(params: {
  draft: BookingDraft;
  doctor?: DoctorProfile;
  diagnosticService?: DiagnosticService;
  clinicWhatsappNumber: string;
}): Promise<ConfirmedAppointment> {
  const { draft, doctor, diagnosticService, clinicWhatsappNumber } = params;
  const bookingCategory: BookingCategory =
    draft.bookingCategory === 'LAB' && diagnosticService ? 'LAB' : 'DOCTOR';

  const normalizedName = draft.patientName.trim();
  const normalizedPhone = normalizePhoneNumber(draft.mobileNumber);
  const parsedAge = Number(draft.age);
  const normalizedReason = draft.reason.trim().slice(0, FIELD_LIMITS.reasonMax);
  const referringDoctor = (draft.referringDoctor || '').trim().slice(0, 120);

  if (bookingCategory === 'DOCTOR' && !doctor) {
    throw new Error('Please select a doctor.');
  }
  if (bookingCategory === 'LAB' && !diagnosticService) {
    throw new Error('Please select a laboratory or diagnostic test.');
  }

  const targetId = bookingCategory === 'LAB' ? diagnosticService!.id : doctor!.id;
  const targetName = bookingCategory === 'LAB' ? diagnosticService!.name : doctor!.fullName;
  const targetCategory =
    bookingCategory === 'LAB' ? diagnosticService!.category : doctor!.specialization;
  const doctorDateSlots =
    bookingCategory === 'DOCTOR' ? getDoctorSlotsForDate(doctor, draft.date) : [];
  const allowedSlots =
    bookingCategory === 'LAB'
      ? diagnosticService!.timeSlots.length > 0
        ? diagnosticService!.timeSlots
        : CLINIC_TIME_SLOTS
      : doctorDateSlots.length > 0
        ? doctorDateSlots
        : CLINIC_TIME_SLOTS;
  const defaultCap = Math.max(
    1,
    Math.min(
      50,
      Number(
        bookingCategory === 'LAB'
          ? diagnosticService!.defaultSlotCapacity || 2
          : doctor!.defaultSlotCapacity || 1,
      ),
    ),
  );

  if (
    normalizedName.length < FIELD_LIMITS.patientNameMin ||
    normalizedName.length > FIELD_LIMITS.patientNameMax
  ) {
    throw new Error('Please enter the patient’s full name (2–120 characters).');
  }
  if (!FIELD_LIMITS.phoneRegex.test(normalizedPhone)) {
    throw new Error(
      'Please enter a valid 10-digit mobile number or international number with country code.',
    );
  }
  if (
    !Number.isInteger(parsedAge) ||
    parsedAge < FIELD_LIMITS.ageMin ||
    parsedAge > FIELD_LIMITS.ageMax
  ) {
    throw new Error('Please enter a valid age between 0 and 120.');
  }
  if (!FIELD_LIMITS.dateRegex.test(draft.date)) {
    throw new Error('Please select a valid appointment date.');
  }
  if (!allowedSlots.includes(draft.timeSlot)) {
    throw new Error(
      bookingCategory === 'LAB'
        ? 'Please select one of the available diagnostic time slots.'
        : 'Please select one of the doctor’s available time slots.',
    );
  }

  const appointmentDay = getWeekdayNameFromIso(draft.date);
  const queueId = buildQueueId(draft.date);
  const slotLockId = buildSlotLockId(targetId, draft.date, draft.timeSlot);
  const referenceId = generateAppointmentReference(draft.date);

  const slotRef = doc(db, 'availability', slotLockId);
  const appointmentRef = doc(db, 'appointments', referenceId);
  const publicStatusRef = doc(db, 'publicStatus', referenceId);

  try {
    await runTransaction(db, async (tx) => {
      const slotSnap = await tx.get(slotRef);
      if (slotSnap.exists()) {
        const sData = slotSnap.data() as {
          status?: string;
          capacity?: number;
          bookedCount?: number;
          pendingCount?: number;
          enabled?: boolean;
        };
        const isLegacyLock = sData.capacity === undefined && sData.status === 'booked';
        const cap = isLegacyLock ? 1 : Math.max(1, Number(sData.capacity ?? defaultCap));
        const booked = isLegacyLock ? 1 : Math.max(0, Number(sData.bookedCount ?? 0));
        const pending = Math.max(0, Number(sData.pendingCount ?? 0));
        const enabled = sData.enabled !== false && sData.status !== 'blocked';

        if (!enabled) {
          throw new Error('SLOT_UNAVAILABLE');
        }
        if (booked + pending + 1 > cap) {
          throw new Error('SLOT_FULL');
        }
        const nextPending = pending + 1;
        tx.update(slotRef, {
          pendingCount: nextPending,
          status: booked + nextPending >= cap ? 'full' : 'open',
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.set(slotRef, {
          doctorId: targetId,
          date: draft.date,
          timeSlot: draft.timeSlot,
          status: 1 >= defaultCap ? 'full' : 'open',
          tokenNumber: 0,
          capacity: defaultCap,
          bookedCount: 0,
          pendingCount: 1,
          enabled: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      // Online bookings ALWAYS enter as Pending Approval.
      // Official appointmentNumber (ON-001) & token (#01) are issued atomically on Admin Approval.
      tx.set(appointmentRef, {
        referenceId,
        queueId,
        slotLockId,
        tokenNumber: 0,
        tokenDisplay: '',
        appointmentNumber: '',
        bookingType: 'ONLINE',
        bookingCategory,
        testCategory: bookingCategory === 'LAB' ? targetCategory : '',
        testName: bookingCategory === 'LAB' ? targetName : '',
        referringDoctor: bookingCategory === 'LAB' ? referringDoctor : '',
        patientName: normalizedName,
        mobileNumber: normalizedPhone,
        age: parsedAge,
        doctorId: targetId,
        doctorName: targetName,
        specialization: targetCategory,
        serviceId: targetId,
        serviceName: targetCategory,
        date: draft.date,
        appointmentDay,
        timeSlot: draft.timeSlot,
        reason: normalizedReason,
        source: 'online',
        status: AppointmentStatus.PENDING_APPROVAL,
        whatsappStatus: 'pending',
        confirmationMessageStatus: 'NOT SENT',
        version: 1,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      tx.set(publicStatusRef, {
        referenceId,
        queueId,
        tokenNumber: 0,
        tokenDisplay: '',
        appointmentNumber: '',
        bookingType: 'ONLINE',
        bookingCategory,
        testCategory: bookingCategory === 'LAB' ? targetCategory : '',
        testName: bookingCategory === 'LAB' ? targetName : '',
        doctorId: targetId,
        doctorName: targetName,
        specialization: targetCategory,
        serviceName: targetCategory,
        date: draft.date,
        appointmentDay,
        timeSlot: draft.timeSlot,
        status: AppointmentStatus.PENDING_APPROVAL,
        updatedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    if (error instanceof Error && (error.message === 'SLOT_UNAVAILABLE' || error.message === 'SLOT_FULL')) {
      throw new Error(
        'That time slot has reached full capacity or is currently closed. Please pick another available slot.',
      );
    }
    const rawMsg = error instanceof Error ? error.message : String(error);
    if (rawMsg.includes('Quota exceeded')) {
      throw new Error(
        'The booking database has reached its daily free usage limit. Please call +91 90783 47740 to confirm your slot.',
      );
    }
    if (rawMsg.toLowerCase().includes('permission')) {
      handleFirestoreError(
        error,
        OperationType.WRITE,
        `appointments/${referenceId}`,
      );
    }
    throw new Error(
      'Unable to submit your appointment request right now. Please try again.',
    );
  }

  // Exact Patient -> Clinic (+91 90783 47740) WhatsApp request message
  const messageBody = buildPatientRequestWhatsAppText({
    patientName: normalizedName,
    mobileNumber: normalizedPhone,
    referenceId,
    bookingCategory,
    doctorOrTestName: targetName,
    specialization: targetCategory,
    date: draft.date,
    timeSlot: draft.timeSlot,
  });
  const fallbackClickUrl = buildWhatsAppClickToChat({
    clinicWhatsappDigits: clinicWhatsappNumber,
    message: messageBody,
  });

  const whatsappResult: ConfirmedAppointment['whatsappResult'] = {
    configured: false,
    delivered: false,
    status: 'unconfigured',
    destinationNumber: '+91 90783 47740',
    message:
      'Request submitted for Ma Care admin approval. Opening WhatsApp to alert the clinic desk (+91 90783 47740). Please review and press Send.',
    clickToChatUrl: fallbackClickUrl,
  };

  return {
    referenceId,
    queueId,
    slotLockId,
    tokenNumber: 0,
    tokenDisplay: '',
    appointmentNumber: '',
    bookingType: 'ONLINE',
    bookingCategory,
    testCategory: bookingCategory === 'LAB' ? targetCategory : '',
    testName: bookingCategory === 'LAB' ? targetName : '',
    referringDoctor: bookingCategory === 'LAB' ? referringDoctor : '',
    patientName: normalizedName,
    mobileNumber: normalizedPhone,
    age: parsedAge,
    doctorId: targetId,
    doctorName: targetName,
    specialization: targetCategory,
    serviceId: targetId,
    serviceName: targetCategory,
    date: draft.date,
    appointmentDay,
    timeSlot: draft.timeSlot,
    reason: normalizedReason,
    status: AppointmentStatus.PENDING_APPROVAL,
    confirmationMessageStatus: 'NOT SENT',
    whatsappResult,
  };
}

export async function lookupAppointmentStatus(
  rawReference: string,
): Promise<PublicStatusRecord | null> {
  const refId = rawReference.trim().toUpperCase();
  if (!FIELD_LIMITS.referenceRegex.test(refId)) {
    throw new Error(
      'Enter a valid booking reference (for example, MC-261224-ABCD2345).',
    );
  }

  try {
    const statusSnap = await getDoc(doc(db, 'publicStatus', refId));
    if (!statusSnap.exists()) {
      return null;
    }
    const data = statusSnap.data() as {
      referenceId: string;
      queueId: string;
      tokenNumber: number;
      tokenDisplay: string;
      appointmentNumber?: string;
      bookingType?: 'ONLINE' | 'OFFLINE';
      bookingCategory?: BookingCategory;
      testCategory?: string;
      testName?: string;
      queuePosition?: number;
      doctorId: string;
      doctorName: string;
      specialization?: string;
      serviceName: string;
      date: string;
      appointmentDay?: string;
      timeSlot: string;
      status: AppointmentStatus;
      updatedAt?: { toDate?: () => Date };
    };

    let totalIssuedForDate: number | undefined;
    try {
      const counterSnap = await getDoc(doc(db, 'tokenCounters', data.queueId));
      if (counterSnap.exists()) {
        totalIssuedForDate = Number(
          (counterSnap.data() as { currentSequence?: number }).currentSequence,
        );
      }
    } catch {
      totalIssuedForDate = undefined;
    }

    return {
      referenceId: data.referenceId,
      queueId: data.queueId,
      tokenNumber: data.tokenNumber,
      tokenDisplay: data.tokenDisplay,
      appointmentNumber: data.appointmentNumber || '',
      bookingType: data.bookingType,
      bookingCategory: data.bookingCategory || 'DOCTOR',
      testCategory: data.testCategory || '',
      testName: data.testName || '',
      queuePosition: data.queuePosition,
      doctorId: data.doctorId,
      doctorName: data.doctorName,
      specialization: data.specialization || data.serviceName,
      serviceName: data.serviceName,
      date: data.date,
      appointmentDay: data.appointmentDay || getWeekdayNameFromIso(data.date),
      timeSlot: data.timeSlot,
      status: data.status,
      updatedAtLabel: data.updatedAt?.toDate
        ? data.updatedAt.toDate().toLocaleString()
        : undefined,
      currentServingSequence: totalIssuedForDate,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `publicStatus/${refId}`);
  }
}
