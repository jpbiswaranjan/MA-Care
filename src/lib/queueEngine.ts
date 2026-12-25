import {
  AppointmentRecord,
  AppointmentStatus,
  BookingType,
} from '../types/clinic';

/** Converts "09:45 AM" / "5:00 PM" / "17:00" into minutes from midnight for chronological sorting. */
export function parseTimeSlotToMinutes(timeSlot: string): number {
  const cleaned = timeSlot.trim().toUpperCase();
  const ampmMatch = /^(\d{1,2}):(\d{2})\s*(AM|PM)$/.exec(cleaned);
  if (ampmMatch) {
    let h = Number(ampmMatch[1]);
    const m = Number(ampmMatch[2]);
    const period = ampmMatch[3];
    if (period === 'PM' && h !== 12) h += 12;
    if (period === 'AM' && h === 12) h = 0;
    return h * 60 + m;
  }
  const h24Match = /^(\d{1,2}):(\d{2})$/.exec(cleaned);
  if (h24Match) {
    return Number(h24Match[1]) * 60 + Number(h24Match[2]);
  }
  return 24 * 60 + 99;
}

/** Formats an official independent appointment number (e.g., ON-001 or OFF-001). */
export function formatAppointmentNumber(
  bookingType: BookingType,
  sequence: number,
  padding = 3,
): string {
  const prefix = bookingType === 'OFFLINE' ? 'OFF' : 'ON';
  return `${prefix}-${String(sequence).padStart(Math.max(2, padding), '0')}`;
}

/** Builds a separate Firestore counter document ID per bookingType & reset policy. */
export function buildAppointmentCounterId(
  bookingType: BookingType,
  dateIso: string,
  resetPolicy: 'daily' | 'monthly' | 'never' = 'daily',
): string {
  const prefix = bookingType === 'OFFLINE' ? 'offline' : 'online';
  if (resetPolicy === 'never') return `${prefix}_global`;
  if (resetPolicy === 'monthly') return `${prefix}_${dateIso.slice(0, 7)}`;
  return `${prefix}_${dateIso}`;
}

/** Returns normalized booking type ('ONLINE' | 'OFFLINE') for both new and legacy records. */
export function getBookingType(apt: Pick<AppointmentRecord, 'bookingType' | 'source'>): BookingType {
  if (apt.bookingType === 'OFFLINE' || apt.source === 'offline' || apt.source === 'walk_in') {
    return 'OFFLINE';
  }
  return 'ONLINE';
}

/** Returns true if an appointment belongs in the active confirmed chronological queue. */
export function isConfirmedQueueStatus(status: AppointmentStatus): boolean {
  return (
    status !== AppointmentStatus.PENDING_APPROVAL &&
    status !== AppointmentStatus.DENIED &&
    status !== AppointmentStatus.CANCELLED
  );
}

/** Deterministic comparator for chronological clinic-wide or doctor-wise queues. */
export function compareAppointmentsChronologically(
  a: AppointmentRecord,
  b: AppointmentRecord,
): number {
  if (a.date !== b.date) {
    return a.date.localeCompare(b.date);
  }
  const timeDiff = parseTimeSlotToMinutes(a.timeSlot) - parseTimeSlotToMinutes(b.timeSlot);
  if (timeDiff !== 0) {
    return timeDiff;
  }
  const aConfirm = a.confirmedAtMs || a.createdAtMs || 0;
  const bConfirm = b.confirmedAtMs || b.createdAtMs || 0;
  if (aConfirm !== bConfirm) {
    return aConfirm - bConfirm;
  }
  return a.referenceId.localeCompare(b.referenceId);
}

/**
 * Computes combined chronological queue positions grouped by appointment date.
 * Pending Approval, Denied, and Cancelled records are excluded from confirmed positions.
 */
export function computeCombinedQueue(
  appointments: AppointmentRecord[],
  options?: { date?: string; doctorId?: string },
): {
  confirmed: Array<AppointmentRecord & { queuePosition: number }>;
  pending: AppointmentRecord[];
  positionByRef: Map<string, number>;
} {
  const scoped = appointments.filter((a) => {
    if (options?.date && a.date !== options.date) return false;
    if (options?.doctorId && options.doctorId !== 'all' && a.doctorId !== options.doctorId) {
      return false;
    }
    return true;
  });

  const pending = scoped
    .filter((a) => a.status === AppointmentStatus.PENDING_APPROVAL)
    .sort((a, b) => (a.createdAtMs || 0) - (b.createdAtMs || 0));

  const eligible = scoped
    .filter((a) => isConfirmedQueueStatus(a.status))
    .sort(compareAppointmentsChronologically);

  const positionByRef = new Map<string, number>();
  const dateCounters = new Map<string, number>();

  const confirmed = eligible.map((apt) => {
    const key = options?.doctorId && options.doctorId !== 'all'
      ? `${apt.date}__${apt.doctorId}`
      : apt.date;
    const nextPos = (dateCounters.get(key) || 0) + 1;
    dateCounters.set(key, nextPos);
    positionByRef.set(apt.referenceId, nextPos);
    return {
      ...apt,
      queuePosition: nextPos,
    };
  });

  return { confirmed, pending, positionByRef };
}

/** Exponential backoff in milliseconds (5s, 15s, 45s, capped at 5m). */
export function computeRetryDelayMs(attempts: number): number {
  const delay = 5000 * Math.pow(3, Math.max(0, attempts));
  return Math.min(delay, 5 * 60 * 1000);
}
