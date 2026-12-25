import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { DEFAULT_CLINIC_INFO } from '../data/clinicDefaults';
import {
  ActivityLogRecord,
  AppointmentRecord,
  AppointmentStatus,
  BillingStatus,
  BookingCategory,
  ClinicInfo,
  ClinicService,
  ClinicSettings,
  ConfirmationMessageStatus,
  DiagnosticService,
  DoctorProfile,
  GalleryCategory,
  GalleryItem,
  LabHistoryEntry,
  LabKanbanStage,
  LabStatus,
  LaboratoryRequest,
  OpdKanbanStage,
  PendingSyncOperation,
  SocialLinkItem,
  SpecializationRecord,
  StaffMember,
  StaffRole,
  SyncLogRecord,
  SyncStatus,
  WebsiteContent,
  WebsiteVersionRecord,
} from '../types/clinic';
import {
  buildPatientConfirmationWhatsAppText,
  buildQueueId,
  buildSlotLockId,
  buildWhatsAppClickToChat,
  formatTokenDisplay,
  generateAppointmentReference,
  normalizePhoneNumber,
  toWhatsAppDigits,
} from './booking';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  createOperationId,
  enqueueOfflineOperation,
  loadOfflineQueue,
  removeOfflineOperation,
  updateOfflineOperation,
} from './offlineQueue';
import {
  buildAppointmentCounterId,
  computeRetryDelayMs,
  formatAppointmentNumber,
  getBookingType,
} from './queueEngine';
import { getWeekdayNameFromIso } from './schedule';
import { CLINIC_TIMEZONE, getIstTimestampIso, getIstTodayIso } from './timeIst';

export const PRIMARY_SUPER_ADMIN_EMAIL = 'jpbiswaranjan04@gmail.com';

export const DEFAULT_CLINIC_SETTINGS: ClinicSettings = {
  tokenPrefix: '#',
  tokenPadding: 2, // Preserves Phase 1 #01, #02 format unless Super Admin changes to 3 (#001)
  tokenResetPolicy: 'daily',
  onlineNumberPrefix: 'ON',
  offlineNumberPrefix: 'OFF',
  numberPadding: 3,
  defaultSlotCapacity: 1,
  whatsappDestination: '919078347740',
  whatsappTemplate:
    'NEW APPOINTMENT – MA CARE\n\nPatient Name: {patientName}\nPatient Mobile: {mobileNumber}\nAppointment No: {appointmentNumber}\nToken: {tokenDisplay}\nReason for Checkup: {reason}\nDoctor: {doctorName}\nSpecialization: {specialization}\nAppointment Day and Date: {appointmentDay}, {date}\nAppointment Time: {timeSlot}\nBooking Reference: {referenceId}',
  googleSpreadsheetId: '',
  googleSpreadsheetUrl: '',
  lastSheetsSyncAt: '',
  timeZone: CLINIC_TIMEZONE,
};

function toMillis(val: unknown): number | undefined {
  if (val && typeof val === 'object' && 'toMillis' in val && typeof (val as { toMillis: () => number }).toMillis === 'function') {
    return (val as { toMillis: () => number }).toMillis();
  }
  return undefined;
}

export function sanitizeSlugId(input: string, prefix = 'id'): string {
  const cleaned = input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return cleaned || `${prefix}-${Date.now()}`;
}

export async function resolveStaffRole(
  email?: string | null,
  emailVerified?: boolean,
): Promise<{ role: StaffRole | null; displayName?: string; linkedDoctorId?: string }> {
  if (!email || !emailVerified) {
    return { role: null };
  }
  const normalized = email.trim().toLowerCase();
  if (normalized === PRIMARY_SUPER_ADMIN_EMAIL) {
    return { role: 'super_admin', displayName: 'Super Admin' };
  }
  try {
    const snap = await getDoc(doc(db, 'staffDirectory', normalized));
    if (snap.exists()) {
      const data = snap.data() as Partial<StaffMember>;
      if (
        data.active &&
        (data.role === 'super_admin' ||
          data.role === 'receptionist' ||
          data.role === 'lab_staff' ||
          data.role === 'doctor')
      ) {
        return {
          role: data.role,
          displayName: data.displayName,
          linkedDoctorId:
            typeof data.linkedDoctorId === 'string' && data.linkedDoctorId.trim()
              ? data.linkedDoctorId.trim()
              : undefined,
        };
      }
    }
  } catch (err) {
    console.warn('Staff lookup error:', err);
  }
  return { role: null };
}

export async function writeActivityLog(params: {
  entityType: string;
  entityId: string;
  action: string;
  summary: string;
  actorEmail: string;
  actorName?: string;
  actorRole?: string;
  previousValue?: string;
  newValue?: string;
  syncStatus?: SyncStatus;
}): Promise<void> {
  const logId = createOperationId('act');
  try {
    await setDoc(doc(db, 'activityLogs', logId), {
      entityType: params.entityType.slice(0, 40),
      entityId: params.entityId.slice(0, 128),
      action: params.action.slice(0, 80),
      summary: params.summary.slice(0, 400),
      actorEmail: params.actorEmail.slice(0, 160),
      actorName: (params.actorName || '').slice(0, 120),
      actorRole: (params.actorRole || '').slice(0, 40),
      previousValue: (params.previousValue || '').slice(0, 400),
      newValue: (params.newValue || '').slice(0, 400),
      timestampIso: getIstTimestampIso(),
      syncStatus: params.syncStatus || 'Synced',
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    console.warn('Could not write activity log:', err);
  }
}

export async function writeSyncLog(params: {
  operationId: string;
  recordType: string;
  recordId: string;
  action?: string;
  status: SyncStatus;
  target: 'Firestore' | 'Google Sheets' | 'Both';
  retryCount?: number;
  actorEmail?: string;
  details?: string;
}): Promise<void> {
  const logId = createOperationId('syn');
  try {
    await setDoc(doc(db, 'syncLogs', logId), {
      operationId: params.operationId.slice(0, 80),
      recordType: params.recordType.slice(0, 40),
      recordId: params.recordId.slice(0, 128),
      action: (params.action || '').slice(0, 80),
      status: params.status,
      target: params.target,
      retryCount: Math.max(0, Math.min(1000, Number(params.retryCount || 0))),
      actorEmail: (params.actorEmail || '').slice(0, 160),
      details: (params.details || '').slice(0, 400),
      timestampIso: getIstTimestampIso(),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    console.warn('Could not write sync log:', err);
  }
}

// ---------- Mapping Helpers ----------
export function mapAppointmentDoc(id: string, raw: Record<string, unknown>): AppointmentRecord {
  const source =
    raw.source === 'offline'
      ? 'offline'
      : raw.source === 'walk_in'
        ? 'walk_in'
        : 'online';
  const bookingType =
    raw.bookingType === 'OFFLINE' || raw.bookingType === 'ONLINE'
      ? raw.bookingType
      : source === 'offline' || source === 'walk_in'
        ? 'OFFLINE'
        : 'ONLINE';
  const bookingCategory: BookingCategory =
    raw.bookingCategory === 'LAB' ? 'LAB' : 'DOCTOR';
  const confirmationMessageStatus: ConfirmationMessageStatus =
    raw.confirmationMessageStatus === 'OPENED / AWAITING SEND' ||
    raw.confirmationMessageStatus === 'SENT' ||
    raw.confirmationMessageStatus === 'FAILED'
      ? raw.confirmationMessageStatus
      : 'NOT SENT';
  return {
    id,
    referenceId: String(raw.referenceId || id),
    queueId: String(raw.queueId || ''),
    slotLockId: String(raw.slotLockId || ''),
    tokenNumber: Number(raw.tokenNumber || 0),
    tokenDisplay: String(raw.tokenDisplay || ''),
    appointmentNumber: typeof raw.appointmentNumber === 'string' ? raw.appointmentNumber : '',
    bookingType,
    bookingCategory,
    testCategory: typeof raw.testCategory === 'string' ? raw.testCategory : '',
    testName: typeof raw.testName === 'string' ? raw.testName : '',
    referringDoctor: typeof raw.referringDoctor === 'string' ? raw.referringDoctor : '',
    queuePosition: typeof raw.queuePosition === 'number' ? raw.queuePosition : undefined,
    patientName: String(raw.patientName || ''),
    mobileNumber: String(raw.mobileNumber || ''),
    age: Number(raw.age || 0),
    doctorId: String(raw.doctorId || ''),
    doctorName: String(raw.doctorName || ''),
    specialization: String(raw.specialization || raw.serviceName || ''),
    serviceId: String(raw.serviceId || ''),
    serviceName: String(raw.serviceName || ''),
    date: String(raw.date || ''),
    appointmentDay: String(raw.appointmentDay || getWeekdayNameFromIso(String(raw.date || ''))),
    timeSlot: String(raw.timeSlot || ''),
    reason: String(raw.reason || ''),
    source,
    status: (raw.status as AppointmentStatus) || AppointmentStatus.CONFIRMED,
    whatsappStatus: (raw.whatsappStatus as AppointmentRecord['whatsappStatus']) || 'pending',
    confirmationMessageStatus,
    confirmationOpenedAtIso:
      typeof raw.confirmationOpenedAtIso === 'string' ? raw.confirmationOpenedAtIso : undefined,
    notes: typeof raw.notes === 'string' ? raw.notes : '',
    decidedBy: typeof raw.decidedBy === 'string' ? raw.decidedBy : undefined,
    decidedAtIso: typeof raw.decidedAtIso === 'string' ? raw.decidedAtIso : undefined,
    confirmedAtIso: typeof raw.confirmedAtIso === 'string' ? raw.confirmedAtIso : undefined,
    confirmedAtMs: typeof raw.confirmedAtMs === 'number' ? raw.confirmedAtMs : undefined,
    clientOpId: typeof raw.clientOpId === 'string' ? raw.clientOpId : undefined,
    updatedBy: typeof raw.updatedBy === 'string' ? raw.updatedBy : undefined,
    version: Number(raw.version || 1),
    lastSyncOpId: typeof raw.lastSyncOpId === 'string' ? raw.lastSyncOpId : undefined,
    kanbanStage:
      raw.kanbanStage === 'checked_in' ||
      raw.kanbanStage === 'vitals_triage' ||
      raw.kanbanStage === 'with_doctor' ||
      raw.kanbanStage === 'billing_pharmacy'
        ? raw.kanbanStage
        : undefined,
    gender: typeof raw.gender === 'string' ? raw.gender : undefined,
    billingStatus:
      raw.billingStatus === 'Pending' ||
      raw.billingStatus === 'Paid' ||
      raw.billingStatus === 'Not Required'
        ? raw.billingStatus
        : undefined,
    checkedInAtIso: typeof raw.checkedInAtIso === 'string' ? raw.checkedInAtIso : undefined,
    vitalsDoneAtIso: typeof raw.vitalsDoneAtIso === 'string' ? raw.vitalsDoneAtIso : undefined,
    doctorStartedAtIso: typeof raw.doctorStartedAtIso === 'string' ? raw.doctorStartedAtIso : undefined,
    billingReadyAtIso: typeof raw.billingReadyAtIso === 'string' ? raw.billingReadyAtIso : undefined,
    createdAtMs: toMillis(raw.createdAt),
    updatedAtMs: toMillis(raw.updatedAt),
  };
}

export function mapLabDoc(id: string, raw: Record<string, unknown>): LaboratoryRequest {
  return {
    id,
    patientName: String(raw.patientName || ''),
    patientReference: String(raw.patientReference || ''),
    requestedTest: String(raw.requestedTest || ''),
    requestDate: String(raw.requestDate || getIstTodayIso()),
    status: (raw.status as LabStatus) || LabStatus.TEST_REQUESTED,
    assignedStaffEmail: typeof raw.assignedStaffEmail === 'string' ? raw.assignedStaffEmail : '',
    assignedStaffName: typeof raw.assignedStaffName === 'string' ? raw.assignedStaffName : '',
    completedBy: typeof raw.completedBy === 'string' ? raw.completedBy : '',
    completedAtIso: typeof raw.completedAtIso === 'string' ? raw.completedAtIso : '',
    notes: typeof raw.notes === 'string' ? raw.notes : '',
    statusHistory: Array.isArray(raw.statusHistory) ? (raw.statusHistory as LabHistoryEntry[]) : [],
    labKanbanStage:
      raw.labKanbanStage === 'ordered' ||
      raw.labKanbanStage === 'sample_collected' ||
      raw.labKanbanStage === 'testing_processing' ||
      raw.labKanbanStage === 'report_ready'
        ? raw.labKanbanStage
        : undefined,
    sampleCollectedAtIso: typeof raw.sampleCollectedAtIso === 'string' ? raw.sampleCollectedAtIso : undefined,
    testingStartedAtIso: typeof raw.testingStartedAtIso === 'string' ? raw.testingStartedAtIso : undefined,
    reportReadyAtIso: typeof raw.reportReadyAtIso === 'string' ? raw.reportReadyAtIso : undefined,
    reportUrl: typeof raw.reportUrl === 'string' ? raw.reportUrl : undefined,
    reportNotes: typeof raw.reportNotes === 'string' ? raw.reportNotes : undefined,
    version: Number(raw.version || 1),
    createdAtMs: toMillis(raw.createdAt),
    updatedAtMs: toMillis(raw.updatedAt),
  };
}

// ---------- Appointment Status Update (with Offline Queue Fallback) ----------
export async function updateAppointmentStatus(params: {
  appointment: AppointmentRecord;
  newStatus: AppointmentStatus;
  notes?: string;
  actorEmail: string;
  actorName: string;
  actorRole: StaffRole;
}): Promise<{ synced: boolean; offlineQueued: boolean; opId: string }> {
  const { appointment, newStatus, notes, actorEmail, actorName, actorRole } = params;
  const opId = createOperationId('apt');
  const nextVersion = (appointment.version || 1) + 1;

  if (!navigator.onLine) {
    enqueueOfflineOperation({
      entityType: 'appointment',
      entityId: appointment.referenceId,
      action: 'UPDATE_STATUS',
      payload: { status: newStatus, notes: notes ?? appointment.notes ?? '' },
      previousSnapshot: { status: appointment.status, version: appointment.version || 1 },
      baseVersion: appointment.version || 1,
      actorEmail,
      actorName,
      actorRole,
      error: 'Browser offline — queued locally for automatic sync.',
    });
    return { synced: false, offlineQueued: true, opId };
  }

  try {
    const apptRef = doc(db, 'appointments', appointment.referenceId);
    const pubRef = doc(db, 'publicStatus', appointment.referenceId);
    const wasConfirmedSlotHolder =
      appointment.status === AppointmentStatus.CONFIRMED ||
      appointment.status === AppointmentStatus.BOOKED ||
      appointment.status === AppointmentStatus.CHECKED_IN ||
      appointment.status === AppointmentStatus.WAITING;
    const isCancelling = newStatus === AppointmentStatus.CANCELLED;
    const shouldReleaseCapacity =
      Boolean(appointment.slotLockId) && wasConfirmedSlotHolder && isCancelling;

    if (shouldReleaseCapacity) {
      const slotRef = doc(db, 'availability', appointment.slotLockId);
      await runTransaction(db, async (tx) => {
        const slotSnap = await tx.get(slotRef);
        if (slotSnap.exists()) {
          const sData = slotSnap.data() as {
            capacity?: number;
            bookedCount?: number;
            pendingCount?: number;
            enabled?: boolean;
            status?: string;
          };
          const isLegacyLock = sData.capacity === undefined && sData.status === 'booked';
          const cap = isLegacyLock ? 1 : Math.max(1, Number(sData.capacity ?? 1));
          const booked = isLegacyLock ? 1 : Math.max(0, Number(sData.bookedCount ?? 0));
          const pending = Math.max(0, Number(sData.pendingCount ?? 0));
          const nextBooked = Math.max(0, booked - 1);
          const enabled = sData.enabled !== false && sData.status !== 'blocked';
          tx.update(slotRef, {
            bookedCount: nextBooked,
            status: !enabled ? 'blocked' : nextBooked + pending >= cap ? 'full' : 'open',
            updatedAt: serverTimestamp(),
          });
        }
        tx.update(apptRef, {
          status: newStatus,
          notes: (notes ?? appointment.notes ?? '').slice(0, 600),
          updatedBy: actorEmail.slice(0, 160),
          version: nextVersion,
          lastSyncOpId: opId,
          updatedAt: serverTimestamp(),
        });
        tx.update(pubRef, {
          status: newStatus,
          updatedAt: serverTimestamp(),
        });
      });
    } else {
      const batch = writeBatch(db);
      batch.update(apptRef, {
        status: newStatus,
        notes: (notes ?? appointment.notes ?? '').slice(0, 600),
        updatedBy: actorEmail.slice(0, 160),
        version: nextVersion,
        lastSyncOpId: opId,
        updatedAt: serverTimestamp(),
      });
      batch.update(pubRef, {
        status: newStatus,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
    }

    await writeActivityLog({
      entityType: 'appointment',
      entityId: appointment.referenceId,
      action: `Status → ${newStatus}`,
      summary: `${appointment.tokenDisplay} (${appointment.patientName}) changed from ${appointment.status} to ${newStatus}`,
      actorEmail,
      actorName,
      actorRole,
      previousValue: appointment.status,
      newValue: newStatus,
      syncStatus: 'Synced',
    });
    await writeSyncLog({
      operationId: opId,
      recordType: 'Appointment',
      recordId: appointment.referenceId,
      action: 'UPDATE_STATUS',
      status: 'Synced',
      target: 'Firestore',
      actorEmail,
      details: `Updated status to ${newStatus}`,
    });

    return { synced: true, offlineQueued: false, opId };
  } catch (err) {
    enqueueOfflineOperation({
      entityType: 'appointment',
      entityId: appointment.referenceId,
      action: 'UPDATE_STATUS',
      payload: { status: newStatus, notes: notes ?? appointment.notes ?? '' },
      previousSnapshot: { status: appointment.status, version: appointment.version || 1 },
      baseVersion: appointment.version || 1,
      actorEmail,
      actorName,
      actorRole,
      error: err instanceof Error ? err.message : 'Network error updating appointment.',
    });
    return { synced: false, offlineQueued: true, opId };
  }
}

// ---------- Private Doctor Consultation Queue (Single-Active Guard + Token Recall) ----------
export async function doctorQueueTransition(params: {
  appointment: AppointmentRecord;
  action: 'start' | 'complete' | 'skip' | 'recall';
  actorEmail: string;
  actorName: string;
  actorRole: StaffRole;
  notes?: string;
}): Promise<void> {
  const { appointment, action, actorEmail, actorName, actorRole, notes } = params;
  const nowIso = getIstTimestampIso();

  const nextStatusMap: Record<typeof action, AppointmentStatus> = {
    start: AppointmentStatus.IN_CONSULTATION,
    complete: AppointmentStatus.COMPLETED,
    skip: AppointmentStatus.NO_SHOW,
    recall: AppointmentStatus.WAITING,
  };
  const nextStatus = nextStatusMap[action];
  const nextKanbanStage: OpdKanbanStage | undefined =
    action === 'start'
      ? 'with_doctor'
      : action === 'complete'
        ? 'billing_pharmacy'
        : action === 'recall'
          ? 'vitals_triage'
          : undefined;

  // Enforce single active consultation per doctor on the same date before starting
  if (action === 'start') {
    const activeSnap = await getDocs(
      query(
        collection(db, 'appointments'),
        where('doctorId', '==', appointment.doctorId),
        where('date', '==', appointment.date),
        where('status', '==', AppointmentStatus.IN_CONSULTATION),
        limit(5),
      ),
    );
    const conflict = activeSnap.docs.find((d) => d.id !== appointment.referenceId);
    if (conflict) {
      const cData = conflict.data() as { tokenDisplay?: string; patientName?: string };
      throw new Error(
        `Please complete or skip ${cData.tokenDisplay || ''} (${cData.patientName || 'current patient'}) before starting the next consultation.`,
      );
    }
  }

  const apptRef = doc(db, 'appointments', appointment.referenceId);
  const pubRef = doc(db, 'publicStatus', appointment.referenceId);

  await runTransaction(db, async (tx) => {
    const apptSnap = await tx.get(apptRef);
    if (!apptSnap.exists()) {
      throw new Error('Appointment record was not found.');
    }
    const current = apptSnap.data() as Record<string, unknown>;
    const patch: Record<string, unknown> = {
      status: nextStatus,
      updatedBy: actorEmail.slice(0, 160),
      version: Number(current.version || 1) + 1,
      updatedAt: serverTimestamp(),
    };
    if (typeof notes === 'string') {
      patch.notes = notes.slice(0, 600);
    }
    if (nextKanbanStage) {
      patch.kanbanStage = nextKanbanStage;
    }
    if (action === 'start') {
      patch.doctorStartedAtIso = nowIso;
    }
    if (action === 'complete') {
      patch.billingReadyAtIso = nowIso;
    }
    // Recall intentionally leaves tokenNumber, tokenDisplay, and appointmentNumber untouched!
    tx.update(apptRef, patch);
    tx.update(pubRef, {
      status: nextStatus,
      updatedAt: serverTimestamp(),
    });
  });

  const actionLabelMap: Record<typeof action, string> = {
    start: 'Consultation Started',
    complete: 'Consultation Completed',
    skip: 'Patient Skipped',
    recall: 'Patient Recalled (Token Reused)',
  };

  await writeActivityLog({
    entityType: 'appointment',
    entityId: appointment.referenceId,
    action: actionLabelMap[action],
    summary: `${appointment.tokenDisplay || appointment.referenceId} (${appointment.patientName}) — ${actionLabelMap[action]}`,
    actorEmail,
    actorName,
    actorRole,
    previousValue: appointment.status,
    newValue: nextStatus,
  });
}

// ---------- Approve Pending Online Request (Atomic Capacity + ON-xxx + Token) ----------
export async function approveOnlineAppointment(params: {
  appointment: AppointmentRecord;
  settings: ClinicSettings;
  doctorDefaultCapacity?: number;
  actorEmail: string;
  actorName: string;
  actorRole: StaffRole;
}): Promise<{
  appointmentNumber: string;
  tokenDisplay: string;
  whatsappClickToChatUrl: string;
  patientWhatsappUrl: string;
  whatsappStatus: 'sent' | 'unconfigured' | 'failed';
  confirmationMessageStatus: ConfirmationMessageStatus;
}> {
  const { appointment, settings, actorEmail, actorName, actorRole } = params;
  const resetPolicy = settings.tokenResetPolicy || 'daily';
  const tokenPadding = settings.tokenPadding || 2;
  const numPadding = settings.numberPadding || 3;
  const nowIso = getIstTimestampIso();
  const nowMs = Date.now();
  const defaultCap = Math.max(1, Number(params.doctorDefaultCapacity ?? settings.defaultSlotCapacity ?? 1));

  const apptRef = doc(db, 'appointments', appointment.referenceId);
  const pubRef = doc(db, 'publicStatus', appointment.referenceId);
  const slotRef = doc(db, 'availability', appointment.slotLockId);
  const queueId = appointment.queueId || buildQueueId(appointment.date);
  const tokenCounterRef = doc(db, 'tokenCounters', queueId);
  const onCounterId = buildAppointmentCounterId('ONLINE', appointment.date, resetPolicy);
  const onCounterRef = doc(db, 'appointmentCounters', onCounterId);

  let assignedSeq = 0;
  let assignedToken = '#01';
  let assignedApptNumber = 'ON-001';

  await runTransaction(db, async (tx) => {
    const [apptSnap, slotSnap, tokenSnap, onCounterSnap] = await Promise.all([
      tx.get(apptRef),
      tx.get(slotRef),
      tx.get(tokenCounterRef),
      tx.get(onCounterRef),
    ]);

    if (!apptSnap.exists()) {
      throw new Error('Appointment request no longer exists.');
    }
    const current = apptSnap.data() as Record<string, unknown>;
    if (current.status !== AppointmentStatus.PENDING_APPROVAL) {
      throw new Error(`Request is already ${String(current.status)}.`);
    }

    // Atomic capacity transition: pendingCount -> bookedCount
    if (slotSnap.exists()) {
      const sData = slotSnap.data() as {
        capacity?: number;
        bookedCount?: number;
        pendingCount?: number;
        enabled?: boolean;
        status?: string;
      };
      const cap = Math.max(1, Number(sData.capacity ?? defaultCap));
      const booked = Math.max(0, Number(sData.bookedCount ?? 0));
      const pending = Math.max(0, Number(sData.pendingCount ?? 0));
      if (booked + 1 > cap) {
        throw new Error('No confirmed slot capacity remains for this time slot.');
      }
      const nextBooked = booked + 1;
      const nextPending = Math.max(0, pending - 1);
      tx.update(slotRef, {
        bookedCount: nextBooked,
        pendingCount: nextPending,
        status: nextBooked + nextPending >= cap ? 'full' : 'open',
        updatedAt: serverTimestamp(),
      });
    } else {
      tx.set(slotRef, {
        doctorId: appointment.doctorId,
        date: appointment.date,
        timeSlot: appointment.timeSlot,
        status: 1 >= defaultCap ? 'full' : 'open',
        tokenNumber: 0,
        capacity: defaultCap,
        bookedCount: 1,
        pendingCount: 0,
        enabled: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    // Official sequential token
    const currentTok = tokenSnap.exists()
      ? Number((tokenSnap.data() as { currentSequence?: number }).currentSequence || 0)
      : 0;
    assignedSeq = currentTok + 1;
    assignedToken =
      tokenPadding >= 3
        ? `#${String(assignedSeq).padStart(tokenPadding, '0')}`
        : formatTokenDisplay(assignedSeq);

    if (tokenSnap.exists()) {
      tx.update(tokenCounterRef, {
        currentSequence: assignedSeq,
        updatedAt: serverTimestamp(),
      });
    } else {
      tx.set(tokenCounterRef, {
        queueId,
        currentSequence: 1,
        prefix: '#',
        periodDate: appointment.date,
        updatedAt: serverTimestamp(),
      });
    }

    // Independent ONLINE appointment number (ON-001, ON-002...)
    const currentOn = onCounterSnap.exists()
      ? Number((onCounterSnap.data() as { currentSequence?: number }).currentSequence || 0)
      : 0;
    const nextOn = currentOn + 1;
    assignedApptNumber = formatAppointmentNumber('ONLINE', nextOn, numPadding);

    if (onCounterSnap.exists()) {
      tx.update(onCounterRef, {
        currentSequence: nextOn,
        updatedAt: serverTimestamp(),
      });
    } else {
      tx.set(onCounterRef, {
        counterId: onCounterId,
        bookingType: 'ONLINE',
        currentSequence: 1,
        prefix: 'ON',
        periodDate: appointment.date,
        updatedAt: serverTimestamp(),
      });
    }

    tx.update(apptRef, {
      status: AppointmentStatus.CONFIRMED,
      appointmentNumber: assignedApptNumber,
      tokenNumber: assignedSeq,
      tokenDisplay: assignedToken,
      confirmationMessageStatus: 'NOT SENT',
      decidedBy: actorEmail,
      decidedAtIso: nowIso,
      confirmedAtIso: nowIso,
      confirmedAtMs: nowMs,
      updatedBy: actorEmail,
      version: Number(current.version || 1) + 1,
      updatedAt: serverTimestamp(),
    });

    tx.update(pubRef, {
      status: AppointmentStatus.CONFIRMED,
      appointmentNumber: assignedApptNumber,
      tokenNumber: assignedSeq,
      tokenDisplay: assignedToken,
      bookingType: 'ONLINE',
      updatedAt: serverTimestamp(),
    });
  });

  // Build exact Admin Approval -> PATIENT'S registered mobile WhatsApp confirmation (NEVER clinic number!)
  const patientDigits = toWhatsAppDigits(appointment.mobileNumber);
  const doctorOrTestName =
    appointment.bookingCategory === 'LAB'
      ? appointment.testName || appointment.doctorName
      : appointment.doctorName;
  const confirmationText = buildPatientConfirmationWhatsAppText({
    patientName: appointment.patientName,
    appointmentNumber: assignedApptNumber,
    tokenDisplay: assignedToken,
    bookingCategory: appointment.bookingCategory || 'DOCTOR',
    doctorOrTestName,
    specialization: appointment.specialization,
    date: appointment.date,
    timeSlot: appointment.timeSlot,
    referenceId: appointment.referenceId,
  });
  let patientWhatsappUrl = buildWhatsAppClickToChat({
    destinationPhone: patientDigits,
    message: confirmationText,
  });
  let whatsappStatus: 'sent' | 'unconfigured' | 'failed' = 'unconfigured';
  let confirmationMessageStatus: ConfirmationMessageStatus = 'NOT SENT';

  try {
    const res = await fetch('/api/whatsapp/send-confirmation', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        patientName: appointment.patientName,
        mobileNumber: normalizePhoneNumber(appointment.mobileNumber),
        tokenDisplay: assignedToken,
        appointmentNumber: assignedApptNumber,
        bookingCategory: appointment.bookingCategory || 'DOCTOR',
        testName: appointment.testName || '',
        confirmationRecipient: 'patient',
        doctorName: appointment.doctorName,
        specialization: appointment.specialization,
        appointmentDay: appointment.appointmentDay,
        date: appointment.date,
        timeSlot: appointment.timeSlot,
        reason: appointment.reason,
        referenceId: appointment.referenceId,
      }),
    });
    const json = (await res.json().catch(() => ({}))) as {
      status?: string;
      delivered?: boolean;
      clickToChatUrl?: string;
    };
    if (json.clickToChatUrl) patientWhatsappUrl = json.clickToChatUrl;
    if (json.delivered) {
      whatsappStatus = 'sent';
      confirmationMessageStatus = 'SENT';
    } else if (json.status === 'failed') {
      whatsappStatus = 'failed';
      confirmationMessageStatus = 'FAILED';
    } else {
      whatsappStatus = 'unconfigured';
      confirmationMessageStatus = 'NOT SENT';
    }
  } catch {
    whatsappStatus = 'failed';
    confirmationMessageStatus = 'FAILED';
  }

  await updateDoc(apptRef, {
    whatsappStatus,
    confirmationMessageStatus,
    updatedAt: serverTimestamp(),
  }).catch(() => {});

  await writeActivityLog({
    entityType: 'appointment',
    entityId: appointment.referenceId,
    action: 'Online Request Approved',
    summary: `Approved ${appointment.patientName} → ${assignedApptNumber} · Token ${assignedToken}`,
    actorEmail,
    actorName,
    actorRole,
    previousValue: AppointmentStatus.PENDING_APPROVAL,
    newValue: `${AppointmentStatus.CONFIRMED} (${assignedApptNumber}, ${assignedToken})`,
  });
  await writeSyncLog({
    operationId: createOperationId('apr'),
    recordType: 'Appointment',
    recordId: appointment.referenceId,
    action: 'APPROVE_ONLINE',
    status: 'Synced',
    target: 'Firestore',
    actorEmail,
    details: `Confirmed as ${assignedApptNumber} / ${assignedToken}`,
  });

  return {
    appointmentNumber: assignedApptNumber,
    tokenDisplay: assignedToken,
    whatsappClickToChatUrl: patientWhatsappUrl,
    patientWhatsappUrl,
    whatsappStatus,
    confirmationMessageStatus,
  };
}

export async function updateConfirmationMessageStatus(params: {
  referenceId: string;
  status: ConfirmationMessageStatus;
  actorEmail: string;
}): Promise<void> {
  const apptRef = doc(db, 'appointments', params.referenceId);
  const nowIso = getIstTimestampIso();
  const patch: Record<string, unknown> = {
    confirmationMessageStatus: params.status,
    updatedBy: params.actorEmail.slice(0, 160),
    updatedAt: serverTimestamp(),
  };
  if (params.status === 'OPENED / AWAITING SEND' || params.status === 'SENT') {
    patch.confirmationOpenedAtIso = nowIso;
  }
  await updateDoc(apptRef, patch);
  await writeActivityLog({
    entityType: 'appointment',
    entityId: params.referenceId,
    action: 'Patient WhatsApp Status Updated',
    summary: `Confirmation message marked ${params.status}`,
    actorEmail: params.actorEmail,
    newValue: params.status,
  });
}

// ---------- Deny Pending Online Request (Releases Reserved Capacity, Keeps History) ----------
export async function denyOnlineAppointment(params: {
  appointment: AppointmentRecord;
  reason?: string;
  actorEmail: string;
  actorName: string;
  actorRole: StaffRole;
}): Promise<void> {
  const { appointment, reason, actorEmail, actorName, actorRole } = params;
  const nowIso = getIstTimestampIso();
  const apptRef = doc(db, 'appointments', appointment.referenceId);
  const pubRef = doc(db, 'publicStatus', appointment.referenceId);
  const slotRef = doc(db, 'availability', appointment.slotLockId);

  await runTransaction(db, async (tx) => {
    const [apptSnap, slotSnap] = await Promise.all([tx.get(apptRef), tx.get(slotRef)]);
    if (!apptSnap.exists()) {
      throw new Error('Appointment request no longer exists.');
    }
    const current = apptSnap.data() as Record<string, unknown>;
    if (current.status !== AppointmentStatus.PENDING_APPROVAL) {
      throw new Error(`Request is already ${String(current.status)}.`);
    }

    if (slotSnap.exists()) {
      const sData = slotSnap.data() as {
        capacity?: number;
        bookedCount?: number;
        pendingCount?: number;
        enabled?: boolean;
      };
      const cap = Math.max(1, Number(sData.capacity ?? 1));
      const booked = Math.max(0, Number(sData.bookedCount ?? 0));
      const nextPending = Math.max(0, Number(sData.pendingCount ?? 0) - 1);
      const enabled = sData.enabled !== false;
      tx.update(slotRef, {
        pendingCount: nextPending,
        status: !enabled ? 'blocked' : booked + nextPending >= cap ? 'full' : 'open',
        updatedAt: serverTimestamp(),
      });
    }

    tx.update(apptRef, {
      status: AppointmentStatus.DENIED,
      notes: (reason?.trim() || appointment.notes || '').slice(0, 600),
      decidedBy: actorEmail,
      decidedAtIso: nowIso,
      updatedBy: actorEmail,
      version: Number(current.version || 1) + 1,
      updatedAt: serverTimestamp(),
    });
    tx.update(pubRef, {
      status: AppointmentStatus.DENIED,
      updatedAt: serverTimestamp(),
    });
  });

  await writeActivityLog({
    entityType: 'appointment',
    entityId: appointment.referenceId,
    action: 'Online Request Denied',
    summary: `Denied request for ${appointment.patientName} (${appointment.referenceId}). Reserved slot released.`,
    actorEmail,
    actorName,
    actorRole,
    previousValue: AppointmentStatus.PENDING_APPROVAL,
    newValue: AppointmentStatus.DENIED,
  });
}

// ---------- Offline / Walk-In Appointment Registration (Atomic OFF-xxx + Token + Offline Queue) ----------
export async function createWalkInAppointment(params: {
  patientName: string;
  mobileNumber: string;
  age: number;
  doctor: DoctorProfile;
  date: string;
  timeSlot: string;
  reason: string;
  notes?: string;
  tokenPadding: number;
  resetPolicy?: 'daily' | 'monthly' | 'never';
  numberPadding?: number;
  actorEmail: string;
  actorName: string;
  actorRole: StaffRole;
  clientOpId?: string;
}): Promise<{
  referenceId: string;
  appointmentNumber: string;
  tokenDisplay: string;
  offlineQueued: boolean;
}> {
  const {
    doctor,
    date,
    timeSlot,
    tokenPadding,
    resetPolicy = 'daily',
    numberPadding = 3,
    actorEmail,
    actorName,
    actorRole,
  } = params;
  const normalizedPhone = normalizePhoneNumber(params.mobileNumber);
  const clientOpId = params.clientOpId || createOperationId('off');

  // Durable offline storage if device has no internet connection
  if (!navigator.onLine) {
    const tempRef = `TMP-OFF-${Date.now()}`;
    enqueueOfflineOperation({
      entityType: 'offline_appointment',
      entityId: tempRef,
      action: 'CREATE_OFFLINE_APPOINTMENT',
      payload: {
        patientName: params.patientName.trim(),
        mobileNumber: normalizedPhone,
        age: params.age,
        doctorId: doctor.id,
        doctorName: doctor.fullName,
        specialization: doctor.specialization,
        defaultSlotCapacity: doctor.defaultSlotCapacity || 1,
        date,
        timeSlot,
        reason: params.reason.trim().slice(0, 500),
        notes: (params.notes || '').trim().slice(0, 600),
        tokenPadding,
        resetPolicy,
        numberPadding,
        clientOpId,
      },
      baseVersion: 0,
      actorEmail,
      actorName,
      actorRole,
      error: 'Saved locally while offline — will receive official OFF number and token when server syncs.',
    });
    return {
      referenceId: tempRef,
      appointmentNumber: 'PENDING SYNC',
      tokenDisplay: 'PENDING',
      offlineQueued: true,
    };
  }

  const queueId = buildQueueId(date);
  const slotLockId = buildSlotLockId(doctor.id, date, timeSlot);
  const referenceId = generateAppointmentReference(date);
  const appointmentDay = getWeekdayNameFromIso(date);
  const defaultCap = Math.max(1, Math.min(50, Number(doctor.defaultSlotCapacity || 1)));
  const offCounterId = buildAppointmentCounterId('OFFLINE', date, resetPolicy);
  const nowIso = getIstTimestampIso();
  const nowMs = Date.now();

  const tokenCounterRef = doc(db, 'tokenCounters', queueId);
  const offCounterRef = doc(db, 'appointmentCounters', offCounterId);
  const slotRef = doc(db, 'availability', slotLockId);
  const apptRef = doc(db, 'appointments', referenceId);
  const statusRef = doc(db, 'publicStatus', referenceId);

  let assignedSeq = 0;
  let assignedToken = '#01';
  let assignedApptNumber = 'OFF-001';

  await runTransaction(db, async (tx) => {
    const [slotSnap, tokenSnap, offSnap] = await Promise.all([
      tx.get(slotRef),
      tx.get(tokenCounterRef),
      tx.get(offCounterRef),
    ]);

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
        throw new Error('This time slot is disabled or blocked by admin schedule.');
      }
      if (booked + pending + 1 > cap) {
        throw new Error(`Slot capacity reached (${booked + pending}/${cap}). Increase capacity in Schedules to add more.`);
      }
      const nextBooked = booked + 1;
      tx.update(slotRef, {
        bookedCount: nextBooked,
        status: nextBooked + pending >= cap ? 'full' : 'open',
        updatedAt: serverTimestamp(),
      });
    } else {
      tx.set(slotRef, {
        doctorId: doctor.id,
        date,
        timeSlot,
        status: 1 >= defaultCap ? 'full' : 'open',
        tokenNumber: 0,
        capacity: defaultCap,
        bookedCount: 1,
        pendingCount: 0,
        enabled: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    // Sequential official token
    const currentTok = tokenSnap.exists()
      ? Number((tokenSnap.data() as { currentSequence?: number }).currentSequence || 0)
      : 0;
    assignedSeq = currentTok + 1;
    assignedToken =
      tokenPadding >= 3
        ? `#${String(assignedSeq).padStart(tokenPadding, '0')}`
        : formatTokenDisplay(assignedSeq);

    if (tokenSnap.exists()) {
      tx.update(tokenCounterRef, { currentSequence: assignedSeq, updatedAt: serverTimestamp() });
    } else {
      tx.set(tokenCounterRef, {
        queueId,
        currentSequence: 1,
        prefix: '#',
        periodDate: date,
        updatedAt: serverTimestamp(),
      });
    }

    // Independent OFFLINE appointment number (OFF-001, OFF-002...)
    const currentOff = offSnap.exists()
      ? Number((offSnap.data() as { currentSequence?: number }).currentSequence || 0)
      : 0;
    const nextOff = currentOff + 1;
    assignedApptNumber = formatAppointmentNumber('OFFLINE', nextOff, numberPadding);

    if (offSnap.exists()) {
      tx.update(offCounterRef, { currentSequence: nextOff, updatedAt: serverTimestamp() });
    } else {
      tx.set(offCounterRef, {
        counterId: offCounterId,
        bookingType: 'OFFLINE',
        currentSequence: 1,
        prefix: 'OFF',
        periodDate: date,
        updatedAt: serverTimestamp(),
      });
    }

    tx.set(apptRef, {
      referenceId,
      queueId,
      slotLockId,
      tokenNumber: assignedSeq,
      tokenDisplay: assignedToken,
      appointmentNumber: assignedApptNumber,
      bookingType: 'OFFLINE',
      patientName: params.patientName.trim(),
      mobileNumber: normalizedPhone,
      age: params.age,
      doctorId: doctor.id,
      doctorName: doctor.fullName,
      specialization: doctor.specialization,
      serviceId: doctor.id,
      serviceName: doctor.specialization,
      date,
      appointmentDay,
      timeSlot,
      reason: params.reason.trim().slice(0, 500),
      notes: (params.notes || '').trim().slice(0, 600),
      source: 'offline',
      status: AppointmentStatus.CONFIRMED,
      whatsappStatus: 'pending',
      decidedBy: actorEmail,
      decidedAtIso: nowIso,
      confirmedAtIso: nowIso,
      confirmedAtMs: nowMs,
      clientOpId,
      updatedBy: actorEmail,
      version: 1,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    tx.set(statusRef, {
      referenceId,
      queueId,
      tokenNumber: assignedSeq,
      tokenDisplay: assignedToken,
      appointmentNumber: assignedApptNumber,
      bookingType: 'OFFLINE',
      doctorId: doctor.id,
      doctorName: doctor.fullName,
      specialization: doctor.specialization,
      serviceName: doctor.specialization,
      date,
      appointmentDay,
      timeSlot,
      status: AppointmentStatus.CONFIRMED,
      updatedAt: serverTimestamp(),
    });
  });

  await writeActivityLog({
    entityType: 'appointment',
    entityId: referenceId,
    action: 'Offline Appointment Confirmed',
    summary: `Offline entry ${assignedApptNumber} · Token ${assignedToken} for ${params.patientName.trim()} with ${doctor.fullName}`,
    actorEmail,
    actorName,
    actorRole,
    newValue: `${assignedApptNumber} · ${assignedToken} · ${date} ${timeSlot}`,
    syncStatus: 'Synced',
  });

  return {
    referenceId,
    appointmentNumber: assignedApptNumber,
    tokenDisplay: assignedToken,
    offlineQueued: false,
  };
}

// ---------- Admin Slot Capacity & Schedule Override Management ----------
export async function fetchDoctorSlotRecords(
  doctorId: string,
  date: string,
): Promise<Array<{
  slotLockId: string;
  doctorId: string;
  date: string;
  timeSlot: string;
  capacity: number;
  bookedCount: number;
  pendingCount: number;
  enabled: boolean;
  status: 'open' | 'booked' | 'full' | 'blocked';
}>> {
  const snap = await getDocs(query(collection(db, 'availability'), limit(200)));
  return snap.docs
    .map((d) => {
      const raw = d.data() as Record<string, unknown>;
      return {
        slotLockId: d.id,
        doctorId: String(raw.doctorId || ''),
        date: String(raw.date || ''),
        timeSlot: String(raw.timeSlot || ''),
        capacity: Math.max(1, Number(raw.capacity ?? 1)),
        bookedCount: Math.max(0, Number(raw.bookedCount ?? (raw.status === 'booked' ? 1 : 0))),
        pendingCount: Math.max(0, Number(raw.pendingCount ?? 0)),
        enabled: raw.enabled !== false && raw.status !== 'blocked',
        status: (raw.status as 'open' | 'booked' | 'full' | 'blocked') || 'open',
      };
    })
    .filter((r) => r.doctorId === doctorId && r.date === date);
}

export async function saveSlotScheduleOverride(params: {
  doctorId: string;
  date: string;
  timeSlot: string;
  capacity: number;
  enabled: boolean;
  actorEmail: string;
  actorName: string;
}): Promise<void> {
  const slotLockId = buildSlotLockId(params.doctorId, params.date, params.timeSlot);
  const slotRef = doc(db, 'availability', slotLockId);
  const safeCap = Math.max(1, Math.min(50, Math.round(params.capacity)));

  await runTransaction(db, async (tx) => {
    const snap = await tx.get(slotRef);
    const prev = snap.exists() ? (snap.data() as Record<string, unknown>) : null;
    const booked = prev
      ? Math.max(0, Number(prev.bookedCount ?? (prev.status === 'booked' ? 1 : 0)))
      : 0;
    const pending = prev ? Math.max(0, Number(prev.pendingCount ?? 0)) : 0;
    const nextStatus = !params.enabled
      ? 'blocked'
      : booked + pending >= safeCap
        ? 'full'
        : 'open';

    if (snap.exists()) {
      tx.update(slotRef, {
        capacity: safeCap,
        bookedCount: booked,
        pendingCount: pending,
        enabled: params.enabled,
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
    } else {
      tx.set(slotRef, {
        doctorId: params.doctorId,
        date: params.date,
        timeSlot: params.timeSlot,
        capacity: safeCap,
        bookedCount: 0,
        pendingCount: 0,
        enabled: params.enabled,
        status: nextStatus,
        tokenNumber: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  });

  await writeActivityLog({
    entityType: 'doctor',
    entityId: slotLockId,
    action: 'Slot Schedule Updated',
    summary: `${params.date} ${params.timeSlot}: capacity ${safeCap}, ${params.enabled ? 'Open' : 'Closed'}`,
    actorEmail: params.actorEmail,
    actorName: params.actorName,
    actorRole: 'super_admin',
    newValue: `cap=${safeCap}, enabled=${params.enabled}`,
  });
}

export async function deleteUnusedSlotOverride(params: {
  doctorId: string;
  date: string;
  timeSlot: string;
  actorEmail: string;
  actorName: string;
}): Promise<void> {
  const slotLockId = buildSlotLockId(params.doctorId, params.date, params.timeSlot);
  const slotRef = doc(db, 'availability', slotLockId);

  await runTransaction(db, async (tx) => {
    const snap = await tx.get(slotRef);
    if (!snap.exists()) return;
    const data = snap.data() as Record<string, unknown>;
    const booked = Math.max(0, Number(data.bookedCount ?? (data.status === 'booked' ? 1 : 0)));
    const pending = Math.max(0, Number(data.pendingCount ?? 0));
    if (booked > 0 || pending > 0) {
      throw new Error('Cannot delete a slot that has active confirmed bookings or pending requests. Close the slot instead.');
    }
    tx.delete(slotRef);
  });

  await writeActivityLog({
    entityType: 'doctor',
    entityId: slotLockId,
    action: 'Unused Slot Override Deleted',
    summary: `Removed unused schedule override for ${params.date} ${params.timeSlot}`,
    actorEmail: params.actorEmail,
    actorName: params.actorName,
    actorRole: 'super_admin',
  });
}

// ---------- Laboratory Requests ----------
export async function createLabRequest(params: {
  patientName: string;
  patientReference: string;
  requestedTest: string;
  requestDate: string;
  notes: string;
  actorEmail: string;
  actorName: string;
  actorRole: StaffRole;
}): Promise<string> {
  const labId = createOperationId('lab');
  const history: LabHistoryEntry[] = [
    {
      status: LabStatus.TEST_REQUESTED,
      actorEmail: params.actorEmail,
      actorName: params.actorName,
      timestampIso: getIstTimestampIso(),
      note: 'Initial lab request created',
    },
  ];
  await setDoc(doc(db, 'laboratoryRequests', labId), {
    patientName: params.patientName.trim().slice(0, 120),
    patientReference: params.patientReference.trim().slice(0, 64),
    requestedTest: params.requestedTest.trim().slice(0, 200),
    requestDate: params.requestDate,
    status: LabStatus.TEST_REQUESTED,
    notes: params.notes.trim().slice(0, 600),
    statusHistory: history,
    version: 1,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  await writeActivityLog({
    entityType: 'lab',
    entityId: labId,
    action: 'Lab Test Requested',
    summary: `${params.requestedTest} requested for ${params.patientName}`,
    actorEmail: params.actorEmail,
    actorName: params.actorName,
    actorRole: params.actorRole,
    newValue: LabStatus.TEST_REQUESTED,
  });
  return labId;
}

export async function updateLabRequestStatus(params: {
  request: LaboratoryRequest;
  newStatus: LabStatus;
  notes?: string;
  actorEmail: string;
  actorName: string;
  actorRole: StaffRole;
}): Promise<{ synced: boolean; offlineQueued: boolean }> {
  const { request, newStatus, notes, actorEmail, actorName, actorRole } = params;
  const nowIso = getIstTimestampIso();
  const nextHistory: LabHistoryEntry[] = [
    ...(request.statusHistory || []).slice(-28),
    {
      status: newStatus,
      actorEmail,
      actorName,
      timestampIso: nowIso,
      note: notes?.trim() || undefined,
    },
  ];
  const patch: Record<string, unknown> = {
    status: newStatus,
    assignedStaffEmail: actorEmail,
    assignedStaffName: actorName,
    notes: (notes ?? request.notes ?? '').slice(0, 600),
    statusHistory: nextHistory,
    version: (request.version || 1) + 1,
    updatedAt: serverTimestamp(),
  };
  if (newStatus === LabStatus.COMPLETED) {
    patch.completedBy = actorEmail;
    patch.completedAtIso = nowIso;
  }

  if (!navigator.onLine) {
    enqueueOfflineOperation({
      entityType: 'lab',
      entityId: request.id,
      action: 'UPDATE_LAB_STATUS',
      payload: {
        status: newStatus,
        notes: notes ?? request.notes ?? '',
        completedBy: newStatus === LabStatus.COMPLETED ? actorEmail : request.completedBy || '',
        completedAtIso: newStatus === LabStatus.COMPLETED ? nowIso : request.completedAtIso || '',
        statusHistory: nextHistory,
      },
      previousSnapshot: { status: request.status, version: request.version || 1 },
      baseVersion: request.version || 1,
      actorEmail,
      actorName,
      actorRole,
      error: 'Offline — queued for automatic sync.',
    });
    return { synced: false, offlineQueued: true };
  }

  try {
    await updateDoc(doc(db, 'laboratoryRequests', request.id), patch);
    await writeActivityLog({
      entityType: 'lab',
      entityId: request.id,
      action: `Lab → ${newStatus}`,
      summary: `${request.requestedTest} for ${request.patientName} marked ${newStatus}`,
      actorEmail,
      actorName,
      actorRole,
      previousValue: request.status,
      newValue: newStatus,
    });
    await writeSyncLog({
      operationId: createOperationId('synlab'),
      recordType: 'LaboratoryRequest',
      recordId: request.id,
      action: 'UPDATE_LAB_STATUS',
      status: 'Synced',
      target: 'Firestore',
      actorEmail,
      details: `Lab status updated to ${newStatus}`,
    });
    return { synced: true, offlineQueued: false };
  } catch (err) {
    enqueueOfflineOperation({
      entityType: 'lab',
      entityId: request.id,
      action: 'UPDATE_LAB_STATUS',
      payload: {
        status: newStatus,
        notes: notes ?? request.notes ?? '',
        statusHistory: nextHistory,
      },
      previousSnapshot: { status: request.status, version: request.version || 1 },
      baseVersion: request.version || 1,
      actorEmail,
      actorName,
      actorRole,
      error: err instanceof Error ? err.message : 'Failed to update lab request.',
    });
    return { synced: false, offlineQueued: true };
  }
}

// ---------- Doctors & Specializations ----------
export async function saveDoctorRecord(params: {
  doctor: DoctorProfile;
  actorEmail: string;
  actorName: string;
  auditSummary?: string;
}): Promise<void> {
  const id = params.doctor.id || sanitizeSlugId(params.doctor.fullName, 'doc');
  const sanitizeSlotMap = (
    input: Record<string, string[]> | undefined,
    maxKeys: number,
  ): Record<string, string[]> => {
    if (!input || typeof input !== 'object') return {};
    const out: Record<string, string[]> = {};
    Object.entries(input)
      .slice(0, maxKeys)
      .forEach(([key, list]) => {
        if (Array.isArray(list)) {
          out[key] = list
            .map((s) => String(s).trim())
            .filter(Boolean)
            .slice(0, 48);
        }
      });
    return out;
  };
  const dateSchedules = sanitizeSlotMap(params.doctor.dateSchedules, 90);
  const weekdaySchedules = sanitizeSlotMap(params.doctor.weekdaySchedules, 7);

  try {
    await setDoc(doc(db, 'doctors', id), {
      fullName: params.doctor.fullName.trim().slice(0, 120),
      designation: (params.doctor.designation || '').trim().slice(0, 120),
      specialization: params.doctor.specialization.trim().slice(0, 120),
      consultationCategory: (params.doctor.consultationCategory || '').trim().slice(0, 80),
      consultationLocation: (params.doctor.consultationLocation || '').trim().slice(0, 120),
      description: (params.doctor.description || '').trim().slice(0, 600),
      photoUrl: (params.doctor.photoUrl || '').trim().slice(0, 300000),
      availableDays: (params.doctor.availableDays || '').trim().slice(0, 120),
      availableWeekdays: (params.doctor.availableWeekdays || []).slice(0, 7),
      availableDates: (params.doctor.availableDates || []).slice(0, 90),
      blockedDates: (params.doctor.blockedDates || []).slice(0, 90),
      scheduleStartDate: (params.doctor.scheduleStartDate || '').trim().slice(0, 10),
      scheduleEndDate: (params.doctor.scheduleEndDate || '').trim().slice(0, 10),
      dateSchedules,
      weekdaySchedules,
      timeSlots: (params.doctor.timeSlots || []).slice(0, 48),
      startTime: (params.doctor.startTime || '09:30').slice(0, 16),
      endTime: (params.doctor.endTime || '18:00').slice(0, 16),
      slotDurationMinutes: Math.min(180, Math.max(5, Number(params.doctor.slotDurationMinutes || 30))),
      defaultSlotCapacity: Math.min(50, Math.max(1, Number(params.doctor.defaultSlotCapacity || 1))),
      availabilityStatus: params.doctor.availabilityStatus || 'Available',
      isPlaceholder: Boolean(params.doctor.isPlaceholder),
      active: Boolean(params.doctor.active),
      sortOrder: Number(params.doctor.sortOrder || 0),
      version: Number(params.doctor.version || 1) + 1,
      updatedAt: serverTimestamp(),
    });
    await writeActivityLog({
      entityType: 'doctor',
      entityId: id,
      action: 'Doctor Saved',
      summary:
        params.auditSummary ||
        `Saved schedule for ${params.doctor.fullName} (${params.doctor.specialization})`,
      actorEmail: params.actorEmail,
      actorName: params.actorName,
      actorRole: 'super_admin',
      newValue: `${params.doctor.availabilityStatus || 'Available'} · ${params.doctor.timeSlots.length} default slots`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `doctors/${id}`);
  }
}

export async function removeDoctorRecord(
  doctor: DoctorProfile,
  actorEmail: string,
  actorName: string,
): Promise<void> {
  await deleteDoc(doc(db, 'doctors', doctor.id));
  await writeActivityLog({
    entityType: 'doctor',
    entityId: doctor.id,
    action: 'Doctor Removed',
    summary: `Removed doctor record ${doctor.fullName} (existing appointments preserved)`,
    actorEmail,
    actorName,
    actorRole: 'super_admin',
  });
}

export async function saveSpecialization(
  spec: SpecializationRecord,
  actorEmail: string,
): Promise<void> {
  const id = spec.id || sanitizeSlugId(spec.name, 'spec');
  await setDoc(doc(db, 'specializations', id), {
    name: spec.name.trim().slice(0, 120),
    description: (spec.description || '').trim().slice(0, 400),
    active: Boolean(spec.active),
    sortOrder: Number(spec.sortOrder || 0),
    updatedAt: serverTimestamp(),
  });
  await writeActivityLog({
    entityType: 'doctor',
    entityId: id,
    action: 'Specialization Saved',
    summary: `Specialization "${spec.name}" updated`,
    actorEmail,
    actorRole: 'super_admin',
  });
}

// ---------- Staff Directory ----------
export async function saveStaffMember(
  member: StaffMember,
  actorEmail: string,
  previous?: StaffMember | null,
): Promise<void> {
  const emailKey = member.email.trim().toLowerCase();
  const nowIso = getIstTimestampIso();
  const docRef = doc(db, 'staffDirectory', emailKey);
  const existsSnap = await getDoc(docRef);

  const cleanedLinkedDoctorId =
    member.role === 'doctor' ? (member.linkedDoctorId || '').trim().slice(0, 128) : '';

  if (existsSnap.exists()) {
    await updateDoc(docRef, {
      displayName: member.displayName.trim().slice(0, 120),
      role: member.role,
      active: Boolean(member.active),
      linkedDoctorId: cleanedLinkedDoctorId,
      lastUpdatedBy: actorEmail.slice(0, 160),
      statusNote: (member.statusNote || '').trim().slice(0, 300),
      updatedAt: serverTimestamp(),
    });
  } else {
    await setDoc(docRef, {
      email: emailKey,
      displayName: member.displayName.trim().slice(0, 120),
      role: member.role,
      active: Boolean(member.active),
      linkedDoctorId: cleanedLinkedDoctorId,
      createdBy: actorEmail.slice(0, 160),
      invitedAtIso: nowIso,
      lastUpdatedBy: actorEmail.slice(0, 160),
      statusNote: (member.statusNote || '').trim().slice(0, 300),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }
  await writeActivityLog({
    entityType: 'staff',
    entityId: emailKey,
    action: existsSnap.exists() ? 'Staff Access Updated' : 'Staff Invited',
    summary: `${emailKey} assigned role ${member.role}${cleanedLinkedDoctorId ? ` (linked: ${cleanedLinkedDoctorId})` : ''} (${member.active ? 'Active' : 'Inactive'})`,
    actorEmail,
    actorRole: 'super_admin',
    previousValue: previous
      ? `${previous.role} (${previous.active ? 'Active' : 'Inactive'})`
      : '',
    newValue: `${member.role} (${member.active ? 'Active' : 'Inactive'})`,
  });
}

export async function deleteStaffMember(email: string, actorEmail: string): Promise<void> {
  const emailKey = email.trim().toLowerCase();
  await deleteDoc(doc(db, 'staffDirectory', emailKey));
  await writeActivityLog({
    entityType: 'staff',
    entityId: emailKey,
    action: 'Staff Access Revoked',
    summary: `Revoked dashboard access for ${emailKey}`,
    actorEmail,
    actorRole: 'super_admin',
    previousValue: 'Authorized',
    newValue: 'Revoked',
  });
}

// ---------- Gallery Manager ----------
export async function saveGalleryItem(
  item: {
    id?: string;
    title: string;
    category: Exclude<GalleryCategory, GalleryCategory.ALL>;
    caption: string;
    imageUrl: string;
    isRealPhoto: boolean;
    active: boolean;
    sortOrder: number;
  },
  actorEmail: string,
): Promise<void> {
  const id = item.id || createOperationId('gal');
  const trimmedUrl = item.imageUrl.trim();
  const isSafe =
    trimmedUrl.startsWith('https://') ||
    trimmedUrl.startsWith('http://') ||
    trimmedUrl.startsWith('/') ||
    trimmedUrl.startsWith('data:image/jpeg;base64,') ||
    trimmedUrl.startsWith('data:image/png;base64,') ||
    trimmedUrl.startsWith('data:image/webp;base64,');
  if (!isSafe) {
    throw new Error('Only https:// URLs or compressed JPEG/PNG/WebP images are permitted.');
  }
  await setDoc(doc(db, 'galleryItems', id), {
    title: item.title.trim().slice(0, 120),
    category: item.category,
    caption: item.caption.trim().slice(0, 500),
    imageUrl: trimmedUrl,
    isRealPhoto: Boolean(item.isRealPhoto),
    active: Boolean(item.active),
    sortOrder: Number(item.sortOrder || 0),
    updatedAt: serverTimestamp(),
    updatedBy: actorEmail,
  });
  await writeActivityLog({
    entityType: 'gallery',
    entityId: id,
    action: 'Gallery Photo Saved',
    summary: `Updated clinic photo "${item.title}" (${item.category})`,
    actorEmail,
    actorRole: 'super_admin',
  });
}

export async function deleteGalleryItem(id: string, title: string, actorEmail: string): Promise<void> {
  await deleteDoc(doc(db, 'galleryItems', id));
  await writeActivityLog({
    entityType: 'gallery',
    entityId: id,
    action: 'Gallery Photo Removed',
    summary: `Removed photo "${title}"`,
    actorEmail,
    actorRole: 'super_admin',
  });
}

// ---------- Clinic Settings & Clinic Info ----------
export async function loadClinicSettings(): Promise<ClinicSettings> {
  try {
    const snap = await getDoc(doc(db, 'clinicSettings', 'main'));
    if (snap.exists()) {
      return { ...DEFAULT_CLINIC_SETTINGS, ...(snap.data() as Partial<ClinicSettings>) };
    }
  } catch (err) {
    console.warn('Could not load clinicSettings:', err);
  }
  return DEFAULT_CLINIC_SETTINGS;
}

export async function saveClinicSettings(
  settings: ClinicSettings,
  actorEmail: string,
): Promise<void> {
  await setDoc(doc(db, 'clinicSettings', 'main'), {
    tokenPrefix: settings.tokenPrefix.slice(0, 4) || '#',
    tokenPadding: Math.min(4, Math.max(2, Number(settings.tokenPadding || 2))),
    tokenResetPolicy: settings.tokenResetPolicy,
    onlineNumberPrefix: (settings.onlineNumberPrefix || 'ON').slice(0, 8),
    offlineNumberPrefix: (settings.offlineNumberPrefix || 'OFF').slice(0, 8),
    numberPadding: Math.min(6, Math.max(2, Number(settings.numberPadding || 3))),
    defaultSlotCapacity: Math.min(50, Math.max(1, Number(settings.defaultSlotCapacity || 1))),
    whatsappDestination: settings.whatsappDestination.replace(/[^\d]/g, '') || '919078347740',
    whatsappTemplate: settings.whatsappTemplate.slice(0, 1200),
    googleSpreadsheetId: settings.googleSpreadsheetId.trim().slice(0, 120),
    googleSpreadsheetUrl: settings.googleSpreadsheetUrl.trim().slice(0, 300),
    lastSheetsSyncAt: settings.lastSheetsSyncAt || '',
    timeZone: CLINIC_TIMEZONE,
    updatedAt: serverTimestamp(),
    updatedBy: actorEmail,
  });
  await writeActivityLog({
    entityType: 'settings',
    entityId: 'main',
    action: 'Settings Updated',
    summary: `Updated clinic OS settings (token padding: ${settings.tokenPadding}, reset: ${settings.tokenResetPolicy})`,
    actorEmail,
    actorRole: 'super_admin',
  });
}

export async function saveClinicInfo(
  info: ClinicInfo,
  actorEmail: string,
): Promise<void> {
  await setDoc(doc(db, 'clinicInformation', 'main'), {
    clinicName: 'MA Care Polyclinic',
    tagline: info.tagline.slice(0, 180),
    introduction: info.introduction.slice(0, 1200),
    mission: info.mission.slice(0, 800),
    vision: info.vision.slice(0, 800),
    approach: info.approach.slice(0, 800),
    facilitiesSummary: info.facilitiesSummary.slice(0, 800),
    phone: '+91 90783 47740',
    whatsappNumber: '919078347740',
    whatsappDisplay: '+91 90783 47740',
    email: info.email.slice(0, 160),
    address: info.address.slice(0, 400),
    landmark: info.landmark.slice(0, 200),
    openingHoursLabel: info.openingHoursLabel.slice(0, 300),
    mapsUrl: (info.mapsUrl || 'https://maps.app.goo.gl/cDnrn17K81P4ARNw7').slice(0, 400),
    updatedAt: serverTimestamp(),
  });
  await writeActivityLog({
    entityType: 'settings',
    entityId: 'clinicInformation',
    action: 'Clinic Info Updated',
    summary: 'Updated public MA Care Polyclinic overview and opening hours',
    actorEmail,
    actorRole: 'super_admin',
  });
}

// ---------- Offline Queue Replay + Version Conflict Detection ----------
export async function replayOfflineQueue(): Promise<{
  syncedCount: number;
  conflictCount: number;
  failedCount: number;
  remaining: PendingSyncOperation[];
}> {
  const queue = loadOfflineQueue();
  let syncedCount = 0;
  let conflictCount = 0;
  let failedCount = 0;

  if (!navigator.onLine || queue.length === 0) {
    return { syncedCount, conflictCount, failedCount, remaining: queue };
  }

  for (const op of queue) {
    if (op.status === 'Conflict') {
      conflictCount += 1;
      continue;
    }

    try {
      if (op.entityType === 'offline_appointment') {
        const p = op.payload as {
          patientName: string;
          mobileNumber: string;
          age: number;
          doctorId: string;
          doctorName: string;
          specialization: string;
          defaultSlotCapacity?: number;
          date: string;
          timeSlot: string;
          reason: string;
          notes?: string;
          tokenPadding?: number;
          resetPolicy?: 'daily' | 'monthly' | 'never';
          numberPadding?: number;
          clientOpId?: string;
        };
        await createWalkInAppointment({
          patientName: p.patientName,
          mobileNumber: p.mobileNumber,
          age: Number(p.age || 0),
          doctor: {
            id: p.doctorId,
            fullName: p.doctorName,
            specialization: p.specialization,
            timeSlots: [p.timeSlot],
            defaultSlotCapacity: p.defaultSlotCapacity || 1,
            active: true,
            sortOrder: 0,
          },
          date: p.date,
          timeSlot: p.timeSlot,
          reason: p.reason || '',
          notes: p.notes || '',
          tokenPadding: Number(p.tokenPadding || 2),
          resetPolicy: p.resetPolicy || 'daily',
          numberPadding: Number(p.numberPadding || 3),
          actorEmail: op.actorEmail,
          actorName: op.actorName,
          actorRole: op.actorRole,
          clientOpId: p.clientOpId || op.operationId,
        });
      } else if (op.entityType === 'appointment') {
        const ref = doc(db, 'appointments', op.entityId);
        const snap = await getDoc(ref);
        if (!snap.exists()) {
          removeOfflineOperation(op.operationId);
          continue;
        }
        const remote = snap.data() as Record<string, unknown>;
        const remoteVersion = Number(remote.version || 1);
        if (remoteVersion > op.baseVersion) {
          updateOfflineOperation(op.operationId, {
            status: 'Conflict',
            remoteSnapshot: {
              status: remote.status,
              notes: remote.notes,
              updatedBy: remote.updatedBy,
              version: remoteVersion,
            },
            lastError: `Server has newer version (v${remoteVersion} vs local base v${op.baseVersion}). Review required.`,
          });
          conflictCount += 1;
          continue;
        }
        const batch = writeBatch(db);
        batch.update(ref, {
          status: op.payload.status,
          notes: String(op.payload.notes || '').slice(0, 600),
          updatedBy: op.actorEmail,
          version: remoteVersion + 1,
          lastSyncOpId: op.operationId,
          updatedAt: serverTimestamp(),
        });
        batch.update(doc(db, 'publicStatus', op.entityId), {
          status: op.payload.status,
          updatedAt: serverTimestamp(),
        });
        await batch.commit();
      } else if (op.entityType === 'lab') {
        const ref = doc(db, 'laboratoryRequests', op.entityId);
        const snap = await getDoc(ref);
        if (!snap.exists()) {
          removeOfflineOperation(op.operationId);
          continue;
        }
        const remote = snap.data() as Record<string, unknown>;
        const remoteVersion = Number(remote.version || 1);
        if (remoteVersion > op.baseVersion) {
          updateOfflineOperation(op.operationId, {
            status: 'Conflict',
            remoteSnapshot: {
              status: remote.status,
              notes: remote.notes,
              version: remoteVersion,
            },
            lastError: `Lab record changed remotely (v${remoteVersion} vs base v${op.baseVersion}). Review required.`,
          });
          conflictCount += 1;
          continue;
        }
        await updateDoc(ref, {
          status: op.payload.status,
          notes: String(op.payload.notes || '').slice(0, 600),
          statusHistory: op.payload.statusHistory,
          version: remoteVersion + 1,
          updatedAt: serverTimestamp(),
        });
      }

      await writeSyncLog({
        operationId: op.operationId,
        recordType: op.entityType,
        recordId: op.entityId,
        action: op.action,
        status: 'Synced',
        target: 'Firestore',
        retryCount: op.attempts,
        actorEmail: op.actorEmail,
        details: 'Replayed offline operation cleanly',
      });
      removeOfflineOperation(op.operationId);
      syncedCount += 1;
    } catch (err) {
      const nextAttempts = op.attempts + 1;
      updateOfflineOperation(op.operationId, {
        status: 'Sync Failed',
        attempts: nextAttempts,
        nextRetryAtMs: Date.now() + computeRetryDelayMs(nextAttempts),
        lastError: err instanceof Error ? err.message : 'Retry failed',
      });
      failedCount += 1;
    }
  }

  return {
    syncedCount,
    conflictCount,
    failedCount,
    remaining: loadOfflineQueue(),
  };
}

export async function resolveConflict(
  op: PendingSyncOperation,
  choice: 'keep_local' | 'keep_server',
  actorEmail: string,
): Promise<void> {
  if (choice === 'keep_server') {
    removeOfflineOperation(op.operationId);
    await writeActivityLog({
      entityType: op.entityType,
      entityId: op.entityId,
      action: 'Conflict Resolved (Server)',
      summary: `Kept server version for ${op.entityId}`,
      actorEmail,
      actorRole: 'super_admin',
      previousValue: JSON.stringify(op.payload),
      newValue: JSON.stringify(op.remoteSnapshot || {}),
    });
    return;
  }

  if (op.entityType === 'appointment') {
    const ref = doc(db, 'appointments', op.entityId);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const nextVer = Number(snap.data().version || 1) + 1;
      const batch = writeBatch(db);
      batch.update(ref, {
        status: op.payload.status,
        notes: String(op.payload.notes || '').slice(0, 600),
        updatedBy: actorEmail,
        version: nextVer,
        lastSyncOpId: op.operationId,
        updatedAt: serverTimestamp(),
      });
      batch.update(doc(db, 'publicStatus', op.entityId), {
        status: op.payload.status,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
    }
  } else if (op.entityType === 'lab') {
    const ref = doc(db, 'laboratoryRequests', op.entityId);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const nextVer = Number(snap.data().version || 1) + 1;
      await updateDoc(ref, {
        status: op.payload.status,
        notes: String(op.payload.notes || '').slice(0, 600),
        version: nextVer,
        updatedAt: serverTimestamp(),
      });
    }
  }

  removeOfflineOperation(op.operationId);
  await writeActivityLog({
    entityType: op.entityType,
    entityId: op.entityId,
    action: 'Conflict Resolved (Local)',
    summary: `Applied offline change over server version for ${op.entityId}`,
    actorEmail,
    actorRole: 'super_admin',
    previousValue: JSON.stringify(op.remoteSnapshot || {}),
    newValue: JSON.stringify(op.payload),
  });
}

// ---------- Convenience Collection Loaders ----------
export async function fetchAllSpecializations(): Promise<SpecializationRecord[]> {
  const snap = await getDocs(query(collection(db, 'specializations'), limit(50)));
  return snap.docs
    .map((d) => ({
      id: d.id,
      ...(d.data() as Omit<SpecializationRecord, 'id'>),
    }))
    .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));
}

export async function fetchAllStaff(): Promise<StaffMember[]> {
  const snap = await getDocs(query(collection(db, 'staffDirectory'), limit(50)));
  return snap.docs.map((d) => ({
    email: d.id,
    ...(d.data() as Omit<StaffMember, 'email'>),
  }));
}

export async function fetchAllGalleryAdmin(): Promise<GalleryItem[]> {
  const snap = await getDocs(query(collection(db, 'galleryItems'), limit(50)));
  return snap.docs
    .map((d) => {
      const raw = d.data() as Partial<GalleryItem>;
      return {
        id: d.id,
        title: raw.title || 'Untitled Photo',
        category: (raw.category as Exclude<GalleryCategory, GalleryCategory.ALL>) || GalleryCategory.RECEPTION,
        caption: raw.caption || '',
        imageUrl: raw.imageUrl || '',
        isPlaceholderNotice: !raw.isRealPhoto,
        isRealPhoto: Boolean(raw.isRealPhoto),
        active: Boolean(raw.active ?? true),
        sortOrder: Number(raw.sortOrder ?? 0),
      };
    })
    .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));
}

export async function fetchRecentLogs(): Promise<{
  activityLogs: ActivityLogRecord[];
  syncLogs: SyncLogRecord[];
}> {
  const [actSnap, synSnap] = await Promise.all([
    getDocs(query(collection(db, 'activityLogs'), orderBy('createdAt', 'desc'), limit(80))),
    getDocs(query(collection(db, 'syncLogs'), orderBy('createdAt', 'desc'), limit(80))),
  ]);
  return {
    activityLogs: actSnap.docs.map((d) => {
      const raw = d.data() as Record<string, unknown>;
      return {
        id: d.id,
        entityType: String(raw.entityType || ''),
        entityId: String(raw.entityId || ''),
        action: String(raw.action || ''),
        summary: String(raw.summary || ''),
        actorEmail: String(raw.actorEmail || ''),
        actorName: typeof raw.actorName === 'string' ? raw.actorName : '',
        actorRole: typeof raw.actorRole === 'string' ? raw.actorRole : '',
        previousValue: typeof raw.previousValue === 'string' ? raw.previousValue : '',
        newValue: typeof raw.newValue === 'string' ? raw.newValue : '',
        timestampIso: String(raw.timestampIso || ''),
        syncStatus: typeof raw.syncStatus === 'string' ? raw.syncStatus : 'Synced',
        createdAtMs: toMillis(raw.createdAt),
      };
    }),
    syncLogs: synSnap.docs.map((d) => {
      const raw = d.data() as Record<string, unknown>;
      return {
        id: d.id,
        operationId: String(raw.operationId || d.id),
        recordType: String(raw.recordType || ''),
        recordId: String(raw.recordId || ''),
        action: typeof raw.action === 'string' ? raw.action : '',
        status: (raw.status as SyncStatus) || 'Synced',
        target: (raw.target as SyncLogRecord['target']) || 'Firestore',
        retryCount: Number(raw.retryCount || 0),
        actorEmail: typeof raw.actorEmail === 'string' ? raw.actorEmail : '',
        details: typeof raw.details === 'string' ? raw.details : '',
        timestampIso: String(raw.timestampIso || ''),
        createdAtMs: toMillis(raw.createdAt),
      };
    }),
  };
}

export async function fetchAllDiagnosticServicesAdmin(): Promise<DiagnosticService[]> {
  const snap = await getDocs(query(collection(db, 'diagnosticServices'), limit(60)));
  return snap.docs
    .map((d) => {
      const raw = d.data() as Partial<DiagnosticService>;
      return {
        id: d.id,
        category: raw.category || 'Other',
        name: raw.name || 'Diagnostic Service',
        description: raw.description || '',
        availableWeekdays: Array.isArray(raw.availableWeekdays)
          ? raw.availableWeekdays
          : [1, 2, 3, 4, 5, 6],
        timeSlots: Array.isArray(raw.timeSlots) ? raw.timeSlots : [],
        defaultSlotCapacity: Math.max(1, Number(raw.defaultSlotCapacity ?? 2)),
        isPlaceholder: Boolean(raw.isPlaceholder),
        active: Boolean(raw.active ?? true),
        sortOrder: Number(raw.sortOrder ?? 0),
      };
    })
    .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));
}

export async function saveDiagnosticService(
  service: DiagnosticService,
  actorEmail: string,
): Promise<void> {
  const id = service.id || sanitizeSlugId(`${service.category}-${service.name}`, 'lab');
  try {
    await setDoc(doc(db, 'diagnosticServices', id), {
      category: service.category.trim().slice(0, 120),
      name: service.name.trim().slice(0, 160),
      description: (service.description || '').trim().slice(0, 500),
      availableWeekdays: (service.availableWeekdays || [1, 2, 3, 4, 5, 6]).slice(0, 7),
      timeSlots: (service.timeSlots || []).slice(0, 48),
      defaultSlotCapacity: Math.min(50, Math.max(1, Number(service.defaultSlotCapacity || 2))),
      isPlaceholder: Boolean(service.isPlaceholder),
      active: Boolean(service.active),
      sortOrder: Number(service.sortOrder || 0),
      updatedAt: serverTimestamp(),
    });
    await writeActivityLog({
      entityType: 'lab',
      entityId: id,
      action: 'Diagnostic Service Saved',
      summary: `Saved diagnostic service "${service.name}" (${service.category})`,
      actorEmail,
      actorRole: 'super_admin',
      newValue: service.active ? 'Active' : 'Inactive',
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `diagnosticServices/${id}`);
  }
}

export async function deleteDiagnosticService(
  service: DiagnosticService,
  actorEmail: string,
): Promise<void> {
  await deleteDoc(doc(db, 'diagnosticServices', service.id));
  await writeActivityLog({
    entityType: 'lab',
    entityId: service.id,
    action: 'Diagnostic Service Deleted',
    summary: `Removed diagnostic service "${service.name}" (${service.category})`,
    actorEmail,
    actorRole: 'super_admin',
  });
}

export async function seedInitialClinicInfoIfMissing(actorEmail: string): Promise<void> {
  const ref = doc(db, 'clinicInformation', 'main');
  const snap = await getDoc(ref);
  if (!snap.exists()) {
    await saveClinicInfo(DEFAULT_CLINIC_INFO, actorEmail);
  }
}

// ---------- OPD & Lab Kanban Stage Updates ----------
const OPD_STAGE_TO_STATUS: Record<OpdKanbanStage, AppointmentStatus> = {
  checked_in: AppointmentStatus.CHECKED_IN,
  vitals_triage: AppointmentStatus.WAITING,
  with_doctor: AppointmentStatus.IN_CONSULTATION,
  billing_pharmacy: AppointmentStatus.COMPLETED,
};

export async function updateOpdKanbanStage(params: {
  appointment: AppointmentRecord;
  stage: OpdKanbanStage;
  billingStatus?: BillingStatus;
  actorEmail: string;
  actorName: string;
  actorRole: StaffRole;
}): Promise<void> {
  const { appointment, stage, billingStatus, actorEmail, actorName, actorRole } = params;
  const nowIso = getIstTimestampIso();
  const nextStatus = OPD_STAGE_TO_STATUS[stage];
  const nextVersion = (appointment.version || 1) + 1;

  const patch: Record<string, unknown> = {
    kanbanStage: stage,
    status: nextStatus,
    updatedBy: actorEmail.slice(0, 160),
    version: nextVersion,
    updatedAt: serverTimestamp(),
  };
  if (stage === 'checked_in' && !appointment.checkedInAtIso) patch.checkedInAtIso = nowIso;
  if (stage === 'vitals_triage' && !appointment.vitalsDoneAtIso) patch.vitalsDoneAtIso = nowIso;
  if (stage === 'with_doctor' && !appointment.doctorStartedAtIso) patch.doctorStartedAtIso = nowIso;
  if (stage === 'billing_pharmacy') {
    if (!appointment.billingReadyAtIso) patch.billingReadyAtIso = nowIso;
    if (!appointment.billingStatus) patch.billingStatus = billingStatus || 'Pending';
  }
  if (billingStatus) patch.billingStatus = billingStatus;

  const batch = writeBatch(db);
  batch.update(doc(db, 'appointments', appointment.referenceId), patch);
  batch.update(doc(db, 'publicStatus', appointment.referenceId), {
    status: nextStatus,
    updatedAt: serverTimestamp(),
  });
  await batch.commit();

  await writeActivityLog({
    entityType: 'appointment',
    entityId: appointment.referenceId,
    action: `OPD Queue → ${stage.replace('_', ' ')}`,
    summary: `${appointment.tokenDisplay} (${appointment.patientName}) moved to ${stage.replace('_', ' ')}`,
    actorEmail,
    actorName,
    actorRole,
    previousValue: `${appointment.kanbanStage || appointment.status}`,
    newValue: `${stage} (${nextStatus})`,
  });
}

const LAB_STAGE_TO_STATUS: Record<LabKanbanStage, LabStatus> = {
  ordered: LabStatus.TEST_REQUESTED,
  sample_collected: LabStatus.PENDING,
  testing_processing: LabStatus.IN_PROGRESS,
  report_ready: LabStatus.COMPLETED,
};

export async function updateLabKanbanStage(params: {
  request: LaboratoryRequest;
  stage: LabKanbanStage;
  reportNotes?: string;
  reportUrl?: string;
  actorEmail: string;
  actorName: string;
  actorRole: StaffRole;
}): Promise<void> {
  const { request, stage, reportNotes, reportUrl, actorEmail, actorName, actorRole } = params;
  const nowIso = getIstTimestampIso();
  const nextStatus = LAB_STAGE_TO_STATUS[stage];
  const nextHistory: LabHistoryEntry[] = [
    ...(request.statusHistory || []).slice(-28),
    {
      status: nextStatus,
      actorEmail,
      actorName,
      timestampIso: nowIso,
      note: `Queue stage: ${stage.replace('_', ' ')}`,
    },
  ];
  const patch: Record<string, unknown> = {
    labKanbanStage: stage,
    status: nextStatus,
    assignedStaffEmail: actorEmail,
    assignedStaffName: actorName,
    statusHistory: nextHistory,
    version: (request.version || 1) + 1,
    updatedAt: serverTimestamp(),
  };
  if (stage === 'sample_collected' && !request.sampleCollectedAtIso) patch.sampleCollectedAtIso = nowIso;
  if (stage === 'testing_processing' && !request.testingStartedAtIso) patch.testingStartedAtIso = nowIso;
  if (stage === 'report_ready') {
    patch.reportReadyAtIso = nowIso;
    patch.completedBy = actorEmail;
    patch.completedAtIso = nowIso;
  }
  if (reportNotes !== undefined) patch.reportNotes = reportNotes.trim().slice(0, 800);
  if (reportUrl !== undefined) patch.reportUrl = reportUrl.trim().slice(0, 500);

  await updateDoc(doc(db, 'laboratoryRequests', request.id), patch);

  await writeActivityLog({
    entityType: 'lab',
    entityId: request.id,
    action: `Lab Queue → ${stage.replace('_', ' ')}`,
    summary: `${request.requestedTest} for ${request.patientName} moved to ${stage.replace('_', ' ')}`,
    actorEmail,
    actorName,
    actorRole,
    previousValue: `${request.labKanbanStage || request.status}`,
    newValue: `${stage} (${nextStatus})`,
  });
}

// ---------- Outpatient Services & Social Links Editors ----------
export async function fetchAllServicesAdmin(): Promise<ClinicService[]> {
  const snap = await getDocs(query(collection(db, 'services'), limit(50)));
  return snap.docs
    .map((d) => ({ id: d.id, ...(d.data() as Omit<ClinicService, 'id'>) }))
    .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));
}

export async function saveClinicServiceRecord(
  service: ClinicService,
  actorEmail: string,
): Promise<void> {
  const id = service.id || sanitizeSlugId(service.name, 'svc');
  await setDoc(doc(db, 'services', id), {
    name: service.name.trim().slice(0, 120),
    description: service.description.trim().slice(0, 500),
    details: (service.details || '').trim().slice(0, 600),
    iconKey: service.iconKey || 'stethoscope',
    relatedDoctorId: (service.relatedDoctorId || '').slice(0, 128),
    isPlaceholder: Boolean(service.isPlaceholder),
    active: Boolean(service.active),
    sortOrder: Number(service.sortOrder || 0),
  });
  await writeActivityLog({
    entityType: 'settings',
    entityId: id,
    action: 'Service Updated',
    summary: `Saved outpatient service "${service.name}"`,
    actorEmail,
    actorRole: 'super_admin',
  });
}

export async function deleteClinicServiceRecord(
  service: ClinicService,
  actorEmail: string,
): Promise<void> {
  await deleteDoc(doc(db, 'services', service.id));
  await writeActivityLog({
    entityType: 'settings',
    entityId: service.id,
    action: 'Service Deleted',
    summary: `Removed outpatient service "${service.name}"`,
    actorEmail,
    actorRole: 'super_admin',
  });
}

export async function fetchAllSocialLinksAdmin(): Promise<SocialLinkItem[]> {
  const snap = await getDocs(query(collection(db, 'socialLinks'), limit(20)));
  return snap.docs.map((d) => ({
    id: d.id,
    ...(d.data() as Omit<SocialLinkItem, 'id'>),
  }));
}

export async function saveSocialLinkRecord(
  link: SocialLinkItem,
  actorEmail: string,
): Promise<void> {
  const id = link.id || link.platform;
  await setDoc(doc(db, 'socialLinks', id), {
    platform: link.platform,
    label: link.label.trim().slice(0, 80),
    handle: (link.handle || '').trim().slice(0, 120),
    url: link.url.trim().slice(0, 300),
    isPlaceholder: Boolean(link.isPlaceholder),
    active: Boolean(link.active),
  });
  await writeActivityLog({
    entityType: 'settings',
    entityId: id,
    action: 'Social Link Updated',
    summary: `Updated social link ${link.label}`,
    actorEmail,
    actorRole: 'super_admin',
  });
}

// ---------- No-Code Website Editor Draft / Publish / Version History ----------
export async function fetchWebsiteEditorState(): Promise<{
  draft: WebsiteContent | null;
  published: WebsiteContent | null;
  versions: WebsiteVersionRecord[];
}> {
  const [draftSnap, pubSnap, verSnap] = await Promise.all([
    getDoc(doc(db, 'websiteContent', 'draft')).catch(() => null),
    getDoc(doc(db, 'websiteContent', 'published')).catch(() => null),
    getDocs(query(collection(db, 'websiteVersions'), orderBy('createdAt', 'desc'), limit(25))).catch(
      () => null,
    ),
  ]);

  const parseContent = (snap: typeof draftSnap): WebsiteContent | null => {
    if (!snap || !snap.exists()) return null;
    const raw = snap.data() as {
      content?: WebsiteContent;
      version?: number;
      publishedAtIso?: string;
      updatedBy?: string;
    };
    if (!raw.content) return null;
    return {
      ...raw.content,
      publishedVersion: typeof raw.version === 'number' ? raw.version : raw.content.publishedVersion,
      publishedAtIso: raw.publishedAtIso || raw.content.publishedAtIso,
      updatedBy: raw.updatedBy || raw.content.updatedBy,
    };
  };

  const versions: WebsiteVersionRecord[] = verSnap
    ? verSnap.docs.map((d) => {
        const raw = d.data() as Record<string, unknown>;
        return {
          id: d.id,
          version: Number(raw.version || 0),
          label: String(raw.label || 'Backup snapshot'),
          content: raw.content as WebsiteContent,
          publishedBy: String(raw.publishedBy || ''),
          publishedAtIso: String(raw.publishedAtIso || ''),
          createdAtMs: toMillis(raw.createdAt),
        };
      })
    : [];

  return {
    draft: parseContent(draftSnap),
    published: parseContent(pubSnap),
    versions,
  };
}

export async function saveWebsiteDraft(
  content: WebsiteContent,
  actorEmail: string,
): Promise<void> {
  await setDoc(doc(db, 'websiteContent', 'draft'), {
    content,
    status: 'draft',
    version: Number(content.publishedVersion || 0),
    updatedBy: actorEmail.slice(0, 160),
    updatedAt: serverTimestamp(),
  });
}

export async function publishWebsiteContent(params: {
  content: WebsiteContent;
  previousPublished: WebsiteContent | null;
  actorEmail: string;
  label?: string;
}): Promise<{ version: number; publishedAtIso: string }> {
  const { content, previousPublished, actorEmail, label } = params;
  const nowIso = getIstTimestampIso();
  const nextVersion = Number(previousPublished?.publishedVersion || content.publishedVersion || 0) + 1;

  // 1. Archive immutable backup of previous published version BEFORE overwriting
  if (previousPublished) {
    const verId = createOperationId('wver');
    await setDoc(doc(db, 'websiteVersions', verId), {
      version: Number(previousPublished.publishedVersion || 0),
      label: (label || `Backup before v${nextVersion}`).slice(0, 140),
      content: previousPublished,
      publishedBy: actorEmail.slice(0, 160),
      publishedAtIso: previousPublished.publishedAtIso || nowIso,
      createdAt: serverTimestamp(),
    });
  }

  const nextContent: WebsiteContent = {
    ...content,
    publishedVersion: nextVersion,
    publishedAtIso: nowIso,
    updatedBy: actorEmail,
  };

  // 2. Publish live + sync draft atomically
  const batch = writeBatch(db);
  batch.set(doc(db, 'websiteContent', 'published'), {
    content: nextContent,
    status: 'published',
    version: nextVersion,
    publishedAtIso: nowIso,
    updatedBy: actorEmail.slice(0, 160),
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'websiteContent', 'draft'), {
    content: nextContent,
    status: 'draft',
    version: nextVersion,
    updatedBy: actorEmail.slice(0, 160),
    updatedAt: serverTimestamp(),
  });
  await batch.commit();

  // 3. Audit trail
  await writeActivityLog({
    entityType: 'settings',
    entityId: 'websiteContent/published',
    action: 'Website Published',
    summary: `Published public website changes (v${nextVersion})`,
    actorEmail,
    actorRole: 'super_admin',
    newValue: `v${nextVersion} · ${nextContent.heroHeadline.slice(0, 80)}`,
  });

  return { version: nextVersion, publishedAtIso: nowIso };
}

export { addDoc, getBookingType };
