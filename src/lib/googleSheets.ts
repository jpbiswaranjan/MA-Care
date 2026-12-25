import {
  ActivityLogRecord,
  AppointmentRecord,
  DoctorProfile,
  LaboratoryRequest,
  SyncLogRecord,
} from '../types/clinic';
import { getSheetsAccessToken } from './firebase';
import { formatIstDateTime } from './timeIst';

export const MA_CARE_SHEET_TABS = [
  'Patients',
  'Appointments',
  'Tokens',
  'Doctors',
  'Doctor Schedules',
  'Laboratory Requests',
  'Activity Logs',
  'Sync Logs',
] as const;

export type MaCareSheetTab = (typeof MA_CARE_SHEET_TABS)[number];

export interface SheetSyncResult {
  ok: boolean;
  status: 'Synced' | 'Google Sheets Unavailable' | 'Sync Failed';
  spreadsheetId?: string;
  spreadsheetUrl?: string;
  updatedRows?: number;
  appendedRows?: number;
  error?: string;
  needsReauth?: boolean;
}

export function buildAllTabPayloads(params: {
  appointments: AppointmentRecord[];
  doctors: DoctorProfile[];
  labRequests: LaboratoryRequest[];
  activityLogs: ActivityLogRecord[];
  syncLogs: SyncLogRecord[];
}): Array<{ tabName: MaCareSheetTab; headers: string[]; rows: string[][] }> {
  const { appointments, doctors, labRequests, activityLogs, syncLogs } = params;

  // Deduplicate patients by normalized mobile number
  const patientMap = new Map<string, string[]>();
  appointments.forEach((a) => {
    const key = a.mobileNumber.trim();
    if (!patientMap.has(key)) {
      patientMap.set(key, [
        key,
        a.patientName,
        a.mobileNumber,
        String(a.age),
        a.date,
        a.referenceId,
        a.bookingType ||
          (a.source === 'walk_in' || a.source === 'offline' ? 'OFFLINE' : 'ONLINE'),
      ]);
    }
  });

  // Compute live combined chronological queue positions per date
  const queuePositions = new Map<string, number>();
  const confirmedByDate = new Map<string, AppointmentRecord[]>();
  appointments.forEach((a) => {
    if (
      a.status !== 'Pending Approval' &&
      a.status !== 'Denied' &&
      a.status !== 'Cancelled'
    ) {
      const list = confirmedByDate.get(a.date) || [];
      list.push(a);
      confirmedByDate.set(a.date, list);
    }
  });
  confirmedByDate.forEach((list) => {
    list
      .sort((a, b) => {
        if (a.timeSlot !== b.timeSlot) {
          const toMin = (s: string) => {
            const m = /^(\d{1,2}):(\d{2})\s*(AM|PM)$/i.exec(s.trim());
            if (!m) return 9999;
            let h = Number(m[1]);
            const min = Number(m[2]);
            if (m[3].toUpperCase() === 'PM' && h !== 12) h += 12;
            if (m[3].toUpperCase() === 'AM' && h === 12) h = 0;
            return h * 60 + min;
          };
          return toMin(a.timeSlot) - toMin(b.timeSlot);
        }
        return (a.confirmedAtMs || a.createdAtMs || 0) - (b.confirmedAtMs || b.createdAtMs || 0);
      })
      .forEach((apt, idx) => queuePositions.set(apt.referenceId, idx + 1));
  });

  const appointmentsRows = appointments.map((a) => [
    a.referenceId,
    a.appointmentNumber || '',
    a.bookingType || (a.source === 'walk_in' || a.source === 'offline' ? 'OFFLINE' : 'ONLINE'),
    a.bookingCategory === 'LAB' ? 'Laboratory & Diagnostic' : 'Doctor Appointment',
    a.tokenDisplay || '',
    queuePositions.has(a.referenceId) ? String(queuePositions.get(a.referenceId)) : '',
    a.patientName,
    a.mobileNumber,
    String(a.age),
    a.bookingCategory === 'LAB' ? a.testName || a.doctorName : a.doctorName,
    a.bookingCategory === 'LAB' ? a.testCategory || a.specialization : a.specialization,
    a.referringDoctor || '',
    a.appointmentDay,
    a.date,
    a.timeSlot,
    a.reason || '',
    a.status,
    a.confirmationMessageStatus || 'NOT SENT',
    a.whatsappStatus,
    formatIstDateTime(a.createdAtMs),
    formatIstDateTime(a.updatedAtMs),
    a.decidedBy || a.updatedBy || 'patient-web',
    String(a.version || 1),
  ]);

  const tokenRows = appointments.map((a) => [
    a.referenceId,
    a.appointmentNumber || '',
    a.bookingType || (a.source === 'walk_in' || a.source === 'offline' ? 'OFFLINE' : 'ONLINE'),
    a.bookingCategory === 'LAB' ? 'Laboratory & Diagnostic' : 'Doctor Appointment',
    a.queueId,
    a.tokenDisplay || '',
    a.tokenNumber ? String(a.tokenNumber) : '',
    queuePositions.has(a.referenceId) ? String(queuePositions.get(a.referenceId)) : '',
    a.patientName,
    a.bookingCategory === 'LAB' ? a.testName || a.doctorName : a.doctorName,
    a.bookingCategory === 'LAB' ? a.testCategory || a.specialization : a.specialization,
    a.date,
    a.timeSlot,
    a.status,
    a.confirmationMessageStatus || 'NOT SENT',
  ]);

  const doctorRows = doctors.map((d) => [
    d.id,
    d.fullName,
    d.designation || '',
    d.specialization,
    d.availabilityStatus || (d.active ? 'Available' : 'Unavailable'),
    d.active ? 'Active' : 'Inactive',
    d.startTime || '',
    d.endTime || '',
    String(d.slotDurationMinutes || 30),
    String(d.defaultSlotCapacity || 1),
  ]);

  const scheduleRows = doctors.map((d) => [
    d.id,
    d.fullName,
    d.specialization,
    (d.availableWeekdays || []).join(','),
    (d.availableDates || []).join(','),
    (d.blockedDates || []).join(','),
    (d.timeSlots || []).join(', '),
    String(d.defaultSlotCapacity || 1),
    d.active ? 'Active' : 'Inactive',
  ]);

  const labRows = labRequests.map((l) => [
    l.id,
    l.patientName,
    l.patientReference || '',
    l.requestedTest,
    l.requestDate,
    l.status,
    l.assignedStaffName || l.assignedStaffEmail || '',
    l.completedBy || '',
    l.completedAtIso ? formatIstDateTime(l.completedAtIso) : '',
    l.notes || '',
  ]);

  const activityRows = activityLogs.map((log) => [
    log.id,
    log.entityType,
    log.entityId,
    log.action,
    log.summary,
    log.actorEmail,
    log.actorRole || '',
    log.previousValue || '',
    log.newValue || '',
    formatIstDateTime(log.timestampIso || log.createdAtMs),
    log.syncStatus || 'Synced',
  ]);

  const syncRows = syncLogs.map((s) => [
    s.operationId,
    s.recordType,
    s.recordId,
    s.action || '',
    s.status,
    s.target,
    String(s.retryCount || 0),
    s.actorEmail || '',
    s.details || '',
    formatIstDateTime(s.timestampIso || s.createdAtMs),
  ]);

  return [
    {
      tabName: 'Patients',
      headers: [
        'Patient ID (Mobile)',
        'Patient Name',
        'Mobile Number',
        'Age',
        'Latest Visit Date',
        'Latest Reference',
        'Source',
      ],
      rows: Array.from(patientMap.values()),
    },
    {
      tabName: 'Appointments',
      headers: [
        'Request Reference',
        'Appointment Number',
        'Booking Type',
        'Booking Category',
        'Token',
        'Queue Position',
        'Patient Name',
        'Mobile',
        'Age',
        'Doctor / Lab Test',
        'Specialization / Category',
        'Referring Doctor',
        'Day',
        'Appointment Date',
        'Time Slot',
        'Reason / Notes',
        'Approval Status',
        'Confirmation Message Status',
        'WhatsApp Status',
        'Booking Timestamp (IST)',
        'Last Updated (IST)',
        'Handled By',
        'Version',
      ],
      rows: appointmentsRows,
    },
    {
      tabName: 'Tokens',
      headers: [
        'Request Reference',
        'Appointment Number',
        'Booking Type',
        'Booking Category',
        'Queue ID',
        'Token',
        'Token Sequence',
        'Queue Position',
        'Patient Name',
        'Doctor / Lab Test',
        'Specialization / Category',
        'Date',
        'Time Slot',
        'Queue Status',
        'Confirmation Message Status',
      ],
      rows: tokenRows,
    },
    {
      tabName: 'Doctors',
      headers: [
        'Doctor ID',
        'Doctor Name',
        'Designation',
        'Specialization',
        'Availability Status',
        'Record Status',
        'Start Time',
        'End Time',
        'Slot Duration (min)',
        'Slot Capacity',
      ],
      rows: doctorRows,
    },
    {
      tabName: 'Doctor Schedules',
      headers: [
        'Doctor ID',
        'Doctor Name',
        'Specialization',
        'Weekdays (0=Sun)',
        'Explicit Dates',
        'Blocked Dates',
        'Time Slots',
        'Slot Capacity',
        'Status',
      ],
      rows: scheduleRows,
    },
    {
      tabName: 'Laboratory Requests',
      headers: [
        'Lab ID',
        'Patient Name',
        'Patient Reference',
        'Requested Test',
        'Request Date',
        'Status',
        'Assigned Staff',
        'Completed By',
        'Completion Timestamp (IST)',
        'Notes',
      ],
      rows: labRows,
    },
    {
      tabName: 'Activity Logs',
      headers: [
        'Log ID',
        'Entity Type',
        'Entity ID',
        'Action',
        'Summary',
        'Actor Email',
        'Actor Role',
        'Previous Value',
        'New Value',
        'Timestamp (IST)',
        'Sync Status',
      ],
      rows: activityRows,
    },
    {
      tabName: 'Sync Logs',
      headers: [
        'Operation ID',
        'Record Type',
        'Record ID',
        'Operation',
        'Sync Status',
        'Target',
        'Retry Count',
        'Actor Email',
        'Last Error / Details',
        'Attempt Timestamp (IST)',
      ],
      rows: syncRows,
    },
  ];
}

export async function createClinicSpreadsheet(
  title = 'Ma Care Clinic Management Backup',
): Promise<SheetSyncResult> {
  const token = getSheetsAccessToken();
  if (!token) {
    return {
      ok: false,
      status: 'Google Sheets Unavailable',
      needsReauth: true,
      error: 'Please sign in with Google again to authorize Google Sheets access.',
    };
  }
  try {
    const res = await fetch('/api/sheets/create', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ title }),
    });
    const json = (await res.json().catch(() => ({}))) as {
      spreadsheetId?: string;
      spreadsheetUrl?: string;
      error?: string;
    };
    if (res.status === 401) {
      return {
        ok: false,
        status: 'Google Sheets Unavailable',
        needsReauth: true,
        error: 'Google Sheets authorization expired. Please sign in again.',
      };
    }
    if (!res.ok || !json.spreadsheetId) {
      return {
        ok: false,
        status: 'Sync Failed',
        error: json.error || 'Could not create Google Sheet.',
      };
    }
    return {
      ok: true,
      status: 'Synced',
      spreadsheetId: json.spreadsheetId,
      spreadsheetUrl: json.spreadsheetUrl,
    };
  } catch {
    return {
      ok: false,
      status: 'Google Sheets Unavailable',
      error: 'Network error contacting the Sheets sync service.',
    };
  }
}

export async function syncTabsToGoogleSheets(
  spreadsheetId: string,
  tabs: Array<{ tabName: MaCareSheetTab; headers: string[]; rows: string[][] }>,
): Promise<SheetSyncResult> {
  const token = getSheetsAccessToken();
  if (!token) {
    return {
      ok: false,
      status: 'Google Sheets Unavailable',
      needsReauth: true,
      error: 'Google Sheets access token is missing in this session. Please sign in with Google.',
    };
  }
  if (!spreadsheetId.trim()) {
    return {
      ok: false,
      status: 'Google Sheets Unavailable',
      error: 'No Google Spreadsheet ID is connected yet.',
    };
  }

  try {
    const res = await fetch('/api/sheets/sync-tabs', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ spreadsheetId: spreadsheetId.trim(), tabs }),
    });
    const json = (await res.json().catch(() => ({}))) as {
      updatedRows?: number;
      appendedRows?: number;
      error?: string;
    };
    if (res.status === 401) {
      return {
        ok: false,
        status: 'Google Sheets Unavailable',
        needsReauth: true,
        error: 'Google Sheets session expired. Re-authenticate with Google to resume sync.',
      };
    }
    if (!res.ok) {
      return {
        ok: false,
        status: 'Sync Failed',
        error: json.error || 'Google Sheets sync failed.',
      };
    }
    return {
      ok: true,
      status: 'Synced',
      spreadsheetId,
      updatedRows: json.updatedRows || 0,
      appendedRows: json.appendedRows || 0,
    };
  } catch {
    return {
      ok: false,
      status: 'Google Sheets Unavailable',
      error: 'Unable to reach Google Sheets sync endpoint.',
    };
  }
}
