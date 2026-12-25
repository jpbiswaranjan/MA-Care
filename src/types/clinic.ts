export enum AppointmentStatus {
  PENDING_APPROVAL = 'Pending Approval',
  CONFIRMED = 'Confirmed',
  BOOKED = 'Booked',
  CHECKED_IN = 'Checked In',
  WAITING = 'Waiting',
  IN_CONSULTATION = 'In Consultation',
  COMPLETED = 'Completed',
  DENIED = 'Denied',
  CANCELLED = 'Cancelled',
  NO_SHOW = 'No Show',
}

export type BookingType = 'ONLINE' | 'OFFLINE';

export type BookingCategory = 'DOCTOR' | 'LAB';

export type ConfirmationMessageStatus =
  | 'NOT SENT'
  | 'OPENED / AWAITING SEND'
  | 'SENT'
  | 'FAILED';

export enum LabStatus {
  TEST_REQUESTED = 'Test Requested',
  PENDING = 'Pending',
  IN_PROGRESS = 'In Progress',
  COMPLETED = 'Completed',
}

export type OpdKanbanStage =
  | 'checked_in'
  | 'vitals_triage'
  | 'with_doctor'
  | 'billing_pharmacy';

export type LabKanbanStage =
  | 'ordered'
  | 'sample_collected'
  | 'testing_processing'
  | 'report_ready';

export type BillingStatus = 'Pending' | 'Paid' | 'Not Required';

export type EditableSectionKey =
  | 'about'
  | 'services'
  | 'doctors'
  | 'gallery'
  | 'contact';

export interface WebsiteAnnouncement {
  id: string;
  text: string;
  active: boolean;
  linkLabel?: string;
  linkUrl?: string;
  tone?: 'teal' | 'amber' | 'info';
}

export interface WebsiteSectionConfig {
  id: EditableSectionKey;
  label: string;
  visible: boolean;
}

export interface WebsiteContent {
  heroEyebrow: string;
  heroHeadline: string;
  heroSubheadline: string;
  primaryCtaLabel: string;
  secondaryCtaLabel: string;
  callCtaLabel: string;
  heroImageUrl: string;
  heroImageAlt: string;
  aboutEyebrow: string;
  aboutHeadline: string;
  aboutImageUrl: string;
  aboutImageAlt: string;
  introduction: string;
  mission: string;
  vision: string;
  approach: string;
  facilitiesSummary: string;
  servicesEyebrow: string;
  servicesHeadline: string;
  servicesSubheadline: string;
  diagnosticsImageUrl: string;
  diagnosticsImageAlt: string;
  procedureImageUrl: string;
  procedureImageAlt: string;
  doctorsEyebrow: string;
  doctorsHeadline: string;
  doctorsSubheadline: string;
  galleryEyebrow: string;
  galleryHeadline: string;
  gallerySubheadline: string;
  contactHeadline: string;
  contactSubheadline: string;
  email: string;
  address: string;
  landmark: string;
  openingHoursLabel: string;
  mapsUrl: string;
  announcements: WebsiteAnnouncement[];
  sectionOrder: WebsiteSectionConfig[];
  seoTitle: string;
  seoDescription: string;
  ogTitle: string;
  ogDescription: string;
  publishedVersion?: number;
  publishedAtIso?: string;
  updatedBy?: string;
}

export interface WebsiteVersionRecord {
  id: string;
  version: number;
  label: string;
  content: WebsiteContent;
  publishedBy: string;
  publishedAtIso: string;
  createdAtMs?: number;
}

export enum GalleryCategory {
  ALL = 'All Areas',
  EXTERIOR = 'Exterior',
  RECEPTION = 'Reception',
  WAITING = 'Waiting Area',
  CONSULTATION = 'Consultation Rooms',
  DOCTOR_CABIN = 'Doctor Cabins',
  TREATMENT = 'Treatment Rooms',
  LABORATORY = 'Laboratory',
}

export type StaffRole = 'super_admin' | 'receptionist' | 'lab_staff' | 'doctor';

export type SyncStatus =
  | 'Synced'
  | 'Pending Sync'
  | 'Sync Failed'
  | 'Server Unavailable'
  | 'Google Sheets Unavailable';

export interface AvailableDateOption {
  isoDate: string;
  weekday: string;
  fullDate: string;
  displayLabel: string;
}

export interface SlotScheduleOverride {
  doctorId: string;
  date: string;
  timeSlot: string;
  capacity: number;
  enabled: boolean;
  bookedCount: number;
  pendingCount: number;
  status: 'open' | 'full' | 'blocked';
}

export type TimePeriod = 'Morning' | 'Afternoon' | 'Evening' | 'Night';

export interface DoctorProfile {
  id: string;
  fullName: string;
  designation?: string;
  qualification?: string;
  experience?: string;
  specialization: string;
  consultationCategory?: string;
  consultationLocation?: string;
  description?: string;
  photoUrl?: string;
  availabilityLabel?: string;
  availableDays?: string;
  /** Optional explicit YYYY-MM-DD dates from Firestore */
  availableDates?: string[];
  /** Weekday numbers (0 = Sunday ... 6 = Saturday) for dynamic upcoming dates */
  availableWeekdays?: number[];
  /** Holidays / unavailable YYYY-MM-DD dates */
  blockedDates?: string[];
  /** Optional schedule validity window (YYYY-MM-DD) */
  scheduleStartDate?: string;
  scheduleEndDate?: string;
  /** Optional per-date custom time slots (YYYY-MM-DD -> slot[]) */
  dateSchedules?: Record<string, string[]>;
  /** Optional per-weekday custom time slots ("0".."6" -> slot[]) */
  weekdaySchedules?: Record<string, string[]>;
  /** Default slot times offered by this doctor */
  timeSlots: string[];
  startTime?: string;
  endTime?: string;
  slotDurationMinutes?: number;
  /** Maximum patients allowed per time slot (default 1, configurable by admin) */
  defaultSlotCapacity?: number;
  availabilityStatus?: 'Available' | 'On Leave' | 'Unavailable';
  isPlaceholder?: boolean;
  active: boolean;
  sortOrder: number;
  version?: number;
}

export interface SpecializationRecord {
  id: string;
  name: string;
  description?: string;
  active: boolean;
  sortOrder: number;
}

export interface ClinicService {
  id: string;
  name: string;
  description: string;
  details: string;
  iconKey: 'stethoscope' | 'heart' | 'flask' | 'activity' | 'shield' | 'user';
  relatedDoctorId?: string;
  isPlaceholder?: boolean;
  active: boolean;
  sortOrder: number;
}

export interface DiagnosticService {
  id: string;
  category: string;
  name: string;
  description: string;
  availableWeekdays?: number[];
  timeSlots: string[];
  defaultSlotCapacity: number;
  isPlaceholder?: boolean;
  active: boolean;
  sortOrder: number;
}

export interface ClinicInfo {
  clinicName: string;
  tagline: string;
  introduction: string;
  mission: string;
  vision: string;
  approach: string;
  facilitiesSummary: string;
  additionalInfo: string;
  phone: string;
  whatsappDisplay: string;
  whatsappNumber: string;
  email: string;
  address: string;
  landmark: string;
  openingHoursLabel: string;
  mapsUrl?: string;
}

export interface ClinicSettings {
  tokenPrefix: string;
  tokenPadding: number;
  tokenResetPolicy: 'daily' | 'monthly' | 'never';
  onlineNumberPrefix?: string;
  offlineNumberPrefix?: string;
  numberPadding?: number;
  defaultSlotCapacity?: number;
  whatsappDestination: string;
  whatsappTemplate: string;
  googleSpreadsheetId: string;
  googleSpreadsheetUrl: string;
  lastSheetsSyncAt: string;
  timeZone: string;
  updatedBy?: string;
}

export interface SocialLinkItem {
  id: string;
  platform: 'instagram' | 'facebook' | 'youtube' | 'whatsapp';
  label: string;
  handle: string;
  url: string;
  isPlaceholder: boolean;
  active: boolean;
}

export interface GalleryItem {
  id: string;
  title: string;
  category: Exclude<GalleryCategory, GalleryCategory.ALL>;
  caption: string;
  imageUrl: string;
  isPlaceholderNotice: boolean;
  isRealPhoto?: boolean;
  active?: boolean;
  sortOrder?: number;
}

export interface BookingDraft {
  bookingCategory?: BookingCategory;
  patientName: string;
  mobileNumber: string;
  age: string;
  specialization: string;
  doctorId: string;
  testCategory?: string;
  diagnosticServiceId?: string;
  referringDoctor?: string;
  date: string;
  timeSlot: string;
  reason: string;
}

export interface ConfirmedAppointment {
  referenceId: string;
  queueId: string;
  slotLockId: string;
  tokenNumber: number;
  tokenDisplay: string;
  appointmentNumber?: string;
  bookingType?: BookingType;
  bookingCategory?: BookingCategory;
  testCategory?: string;
  testName?: string;
  referringDoctor?: string;
  queuePosition?: number;
  patientName: string;
  mobileNumber: string;
  age: number;
  doctorId: string;
  doctorName: string;
  specialization: string;
  serviceId: string;
  serviceName: string;
  date: string;
  appointmentDay: string;
  timeSlot: string;
  reason: string;
  status: AppointmentStatus;
  confirmationMessageStatus?: ConfirmationMessageStatus;
  whatsappResult: {
    configured: boolean;
    delivered: boolean;
    status: 'sent' | 'unconfigured' | 'failed';
    destinationNumber: string;
    message?: string;
    error?: string;
    clickToChatUrl: string;
  };
}

export interface AppointmentRecord {
  id: string;
  referenceId: string;
  queueId: string;
  slotLockId: string;
  tokenNumber: number;
  tokenDisplay: string;
  /** Independent official appointment number (ON-001 or OFF-001), blank while Pending Approval */
  appointmentNumber?: string;
  bookingType?: BookingType;
  bookingCategory?: BookingCategory;
  testCategory?: string;
  testName?: string;
  referringDoctor?: string;
  /** Calculated combined chronological queue position for confirmed appointments */
  queuePosition?: number;
  patientName: string;
  mobileNumber: string;
  age: number;
  doctorId: string;
  doctorName: string;
  specialization: string;
  serviceId: string;
  serviceName: string;
  date: string;
  appointmentDay: string;
  timeSlot: string;
  reason: string;
  source?: 'online' | 'walk_in' | 'offline';
  status: AppointmentStatus;
  whatsappStatus: 'pending' | 'sent' | 'unconfigured' | 'failed';
  confirmationMessageStatus?: ConfirmationMessageStatus;
  confirmationOpenedAtIso?: string;
  notes?: string;
  decidedBy?: string;
  decidedAtIso?: string;
  confirmedAtIso?: string;
  confirmedAtMs?: number;
  clientOpId?: string;
  updatedBy?: string;
  version?: number;
  lastSyncOpId?: string;
  kanbanStage?: OpdKanbanStage;
  gender?: string;
  billingStatus?: BillingStatus;
  checkedInAtIso?: string;
  vitalsDoneAtIso?: string;
  doctorStartedAtIso?: string;
  billingReadyAtIso?: string;
  createdAtMs?: number;
  updatedAtMs?: number;
}

export interface LabHistoryEntry {
  status: LabStatus;
  actorEmail: string;
  actorName: string;
  timestampIso: string;
  note?: string;
}

export interface LaboratoryRequest {
  id: string;
  patientName: string;
  patientReference: string;
  requestedTest: string;
  requestDate: string;
  status: LabStatus;
  assignedStaffEmail?: string;
  assignedStaffName?: string;
  completedBy?: string;
  completedAtIso?: string;
  notes?: string;
  statusHistory: LabHistoryEntry[];
  labKanbanStage?: LabKanbanStage;
  sampleCollectedAtIso?: string;
  testingStartedAtIso?: string;
  reportReadyAtIso?: string;
  reportUrl?: string;
  reportNotes?: string;
  version?: number;
  createdAtMs?: number;
  updatedAtMs?: number;
}

export interface ActivityLogRecord {
  id: string;
  entityType: string;
  entityId: string;
  action: string;
  summary: string;
  actorEmail: string;
  actorName?: string;
  actorRole?: string;
  previousValue?: string;
  newValue?: string;
  timestampIso: string;
  syncStatus?: string;
  createdAtMs?: number;
}

export interface SyncLogRecord {
  id: string;
  operationId: string;
  recordType: string;
  recordId: string;
  action?: string;
  status: SyncStatus;
  target: 'Firestore' | 'Google Sheets' | 'Both';
  retryCount?: number;
  actorEmail?: string;
  details?: string;
  timestampIso: string;
  createdAtMs?: number;
}

export interface StaffMember {
  email: string;
  displayName: string;
  role: StaffRole;
  active: boolean;
  /** Private link to doctors/{doctorId} when role === 'doctor' (never exposed publicly) */
  linkedDoctorId?: string;
  createdBy?: string;
  invitedAtIso?: string;
  lastUpdatedBy?: string;
  statusNote?: string;
}

export interface PendingSyncOperation {
  operationId: string;
  entityType: 'appointment' | 'offline_appointment' | 'lab' | 'doctor' | 'settings';
  entityId: string;
  action: string;
  payload: Record<string, unknown>;
  previousSnapshot?: Record<string, unknown>;
  baseVersion: number;
  actorEmail: string;
  actorName: string;
  actorRole: StaffRole;
  createdAtIso: string;
  status: 'Pending Sync' | 'Sync Failed' | 'Conflict';
  attempts: number;
  nextRetryAtMs?: number;
  lastError?: string;
  remoteSnapshot?: Record<string, unknown>;
}

export interface PublicStatusRecord {
  referenceId: string;
  queueId: string;
  tokenNumber: number;
  tokenDisplay: string;
  appointmentNumber?: string;
  bookingType?: BookingType;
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
  updatedAtLabel?: string;
  currentServingSequence?: number;
}

export interface SlotAvailabilityInfo {
  timeSlot: string;
  available: boolean;
  capacity: number;
  bookedCount: number;
  pendingCount: number;
  remaining: number;
  enabled: boolean;
  reason?: 'full' | 'booked' | 'blocked' | 'disabled';
}

export const FIELD_LIMITS = {
  patientNameMin: 2,
  patientNameMax: 120,
  phoneRegex: /^\+?[0-9]{10,15}$/,
  dateRegex: /^\d{4}-\d{2}-\d{2}$/,
  referenceRegex: /^MC-[0-9]{6}-[A-Z0-9]{8}$/,
  tokenRegex: /^#[0-9]{2,6}$/,
  reasonMax: 500,
  ageMin: 0,
  ageMax: 120,
} as const;
