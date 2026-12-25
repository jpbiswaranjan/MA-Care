import { AvailableDateOption, DoctorProfile, TimePeriod } from '../types/clinic';

export const WEEKDAY_NAMES = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];

export const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const MONTH_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

export const TIME_PERIOD_META: Array<{
  id: TimePeriod;
  label: string;
  rangeLabel: string;
}> = [
  { id: 'Morning', label: 'Morning', rangeLabel: '5:00 AM – 11:59 AM' },
  { id: 'Afternoon', label: 'Afternoon', rangeLabel: '12:00 PM – 3:59 PM' },
  { id: 'Evening', label: 'Evening', rangeLabel: '4:00 PM – 8:59 PM' },
  { id: 'Night', label: 'Night', rangeLabel: '9:00 PM – 4:59 AM' },
];

export function formatIsoDateLocal(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getWeekdayIndexFromIso(isoDate: string): number {
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return -1;
  return new Date(y, m - 1, d).getDay();
}

export function getWeekdayNameFromIso(isoDate: string): string {
  const idx = getWeekdayIndexFromIso(isoDate);
  return idx >= 0 ? WEEKDAY_NAMES[idx] || '' : '';
}

export function formatFullDateFromIso(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return isoDate;
  return `${d} ${MONTH_NAMES[m - 1] || ''} ${y}`;
}

export function formatCompactDateParts(isoDate: string): {
  shortDay: string;
  dayNum: string;
  shortMonth: string;
} {
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) {
    return { shortDay: '', dayNum: isoDate, shortMonth: '' };
  }
  const dt = new Date(y, m - 1, d);
  return {
    shortDay: WEEKDAY_SHORT[dt.getDay()] || '',
    dayNum: String(d),
    shortMonth: MONTH_SHORT[m - 1] || '',
  };
}

export function formatDayAndFullDate(isoDate: string): string {
  const weekday = getWeekdayNameFromIso(isoDate);
  const fullDate = formatFullDateFromIso(isoDate);
  return weekday ? `${weekday} – ${fullDate}` : fullDate;
}

/**
 * Parses a slot label such as "09:30 AM", "12:00 PM", "05:15 PM", or "14:30"
 * into minutes since midnight (0..1439). Returns null if unparseable.
 */
export function parseTimeSlotToMinutes(slot: string): number | null {
  const cleaned = slot.trim().toUpperCase();
  const match12 = cleaned.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/);
  if (match12) {
    let hours = Number(match12[1]);
    const mins = Number(match12[2]);
    const meridiem = match12[3];
    if (hours < 1 || hours > 12 || mins < 0 || mins > 59) return null;
    if (meridiem === 'AM') {
      hours = hours === 12 ? 0 : hours;
    } else {
      hours = hours === 12 ? 12 : hours + 12;
    }
    return hours * 60 + mins;
  }
  const match24 = cleaned.match(/^(\d{1,2}):(\d{2})$/);
  if (match24) {
    const hours = Number(match24[1]);
    const mins = Number(match24[2]);
    if (hours < 0 || hours > 23 || mins < 0 || mins > 59) return null;
    return hours * 60 + mins;
  }
  return null;
}

export function formatMinutesToSlot(totalMinutes: number): string {
  const normalized = ((totalMinutes % 1440) + 1440) % 1440;
  const h24 = Math.floor(normalized / 60);
  const mins = normalized % 60;
  const meridiem = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${String(h12).padStart(2, '0')}:${String(mins).padStart(2, '0')} ${meridiem}`;
}

export function formatPickerTimeToSlot(hh24: string): string {
  const mins = parseTimeSlotToMinutes(hh24);
  if (mins === null) return '';
  return formatMinutesToSlot(mins);
}

export function slotToPickerTime(slot: string): string {
  const mins = parseTimeSlotToMinutes(slot);
  if (mins === null) return '09:00';
  const h24 = Math.floor(mins / 60);
  const m = mins % 60;
  return `${String(h24).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function sortTimeSlots(slots: string[]): string[] {
  const unique = Array.from(new Set(slots.map((s) => s.trim()).filter(Boolean)));
  return unique.sort((a, b) => {
    const ma = parseTimeSlotToMinutes(a);
    const mb = parseTimeSlotToMinutes(b);
    if (ma === null && mb === null) return a.localeCompare(b);
    if (ma === null) return 1;
    if (mb === null) return -1;
    return ma - mb;
  });
}

/**
 * Classifies a slot strictly by its actual clock time:
 * Morning:   5:00 AM – 11:59 AM (300..719)
 * Afternoon: 12:00 PM – 3:59 PM (720..959)
 * Evening:   4:00 PM – 8:59 PM  (960..1259)
 * Night:     9:00 PM – 4:59 AM  (>=1260 || <300)
 */
export function getTimePeriod(slot: string): TimePeriod {
  const mins = parseTimeSlotToMinutes(slot);
  if (mins === null) return 'Morning';
  if (mins >= 300 && mins <= 719) return 'Morning';
  if (mins >= 720 && mins <= 959) return 'Afternoon';
  if (mins >= 960 && mins <= 1259) return 'Evening';
  return 'Night';
}

export interface PeriodSlotGroup<T = string> {
  period: TimePeriod;
  label: string;
  rangeLabel: string;
  items: T[];
}

export function groupSlotsByPeriod<T>(
  items: T[],
  getTimeLabel: (item: T) => string,
): Array<PeriodSlotGroup<T>> {
  const buckets: Record<TimePeriod, T[]> = {
    Morning: [],
    Afternoon: [],
    Evening: [],
    Night: [],
  };
  for (const item of items) {
    const period = getTimePeriod(getTimeLabel(item));
    buckets[period].push(item);
  }
  return TIME_PERIOD_META.map((meta) => ({
    period: meta.id,
    label: meta.label,
    rangeLabel: meta.rangeLabel,
    items: [...buckets[meta.id]].sort((a, b) => {
      const ma = parseTimeSlotToMinutes(getTimeLabel(a));
      const mb = parseTimeSlotToMinutes(getTimeLabel(b));
      if (ma === null && mb === null) return 0;
      if (ma === null) return 1;
      if (mb === null) return -1;
      return ma - mb;
    }),
  })).filter((g) => g.items.length > 0);
}

/**
 * Resolves the active slot list for a specific doctor and calendar date.
 * Priority: date-specific override -> weekday-specific override -> default doctor timeSlots.
 */
export function getDoctorSlotsForDate(
  doctor: DoctorProfile | undefined,
  isoDate?: string,
): string[] {
  if (!doctor) return [];
  if (isoDate && doctor.dateSchedules && Array.isArray(doctor.dateSchedules[isoDate])) {
    return sortTimeSlots(doctor.dateSchedules[isoDate]);
  }
  if (isoDate && doctor.weekdaySchedules) {
    const idx = getWeekdayIndexFromIso(isoDate);
    if (idx >= 0) {
      const weekdayList = doctor.weekdaySchedules[String(idx)];
      if (Array.isArray(weekdayList)) {
        return sortTimeSlots(weekdayList);
      }
    }
  }
  return sortTimeSlots(doctor.timeSlots || []);
}

/**
 * Dynamically computes upcoming available dates for a doctor based on
 * explicit Firestore `availableDates`, special `dateSchedules`, or `availableWeekdays`,
 * while honoring `blockedDates`, `scheduleStartDate`, and `scheduleEndDate`.
 */
export function getDoctorAvailableDates(
  doctor: DoctorProfile | undefined,
  horizonDays = 21,
  maxDates = 6,
): AvailableDateOption[] {
  if (!doctor || !doctor.active) return [];
  if (
    doctor.availabilityStatus === 'On Leave' ||
    doctor.availabilityStatus === 'Unavailable'
  ) {
    return [];
  }

  const blocked = new Set(doctor.blockedDates || []);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const todayIso = formatIsoDateLocal(today);
  const startIso =
    doctor.scheduleStartDate && /^\d{4}-\d{2}-\d{2}$/.test(doctor.scheduleStartDate)
      ? doctor.scheduleStartDate > todayIso
        ? doctor.scheduleStartDate
        : todayIso
      : todayIso;
  const endIso =
    doctor.scheduleEndDate && /^\d{4}-\d{2}-\d{2}$/.test(doctor.scheduleEndDate)
      ? doctor.scheduleEndDate
      : '';

  const isWithinWindow = (iso: string) =>
    iso >= startIso && (!endIso || iso <= endIso) && !blocked.has(iso);

  const hasSlotsOnDate = (iso: string) => {
    const list = getDoctorSlotsForDate(doctor, iso);
    return list.length > 0;
  };

  if (doctor.availableDates && doctor.availableDates.length > 0) {
    return Array.from(new Set(doctor.availableDates))
      .filter(
        (iso) =>
          /^\d{4}-\d{2}-\d{2}$/.test(iso) &&
          isWithinWindow(iso) &&
          hasSlotsOnDate(iso),
      )
      .sort()
      .slice(0, maxDates)
      .map((iso) => ({
        isoDate: iso,
        weekday: getWeekdayNameFromIso(iso),
        fullDate: formatFullDateFromIso(iso),
        displayLabel: formatDayAndFullDate(iso),
      }));
  }

  const allowedWeekdays =
    doctor.availableWeekdays && doctor.availableWeekdays.length > 0
      ? new Set(doctor.availableWeekdays)
      : new Set([1, 2, 3, 4, 5, 6]);

  const dateSet = new Set<string>();
  for (let offset = 0; offset < horizonDays; offset++) {
    const candidate = new Date(today);
    candidate.setDate(today.getDate() + offset);
    const iso = formatIsoDateLocal(candidate);
    if (allowedWeekdays.has(candidate.getDay()) && isWithinWindow(iso) && hasSlotsOnDate(iso)) {
      dateSet.add(iso);
    }
  }

  // Include special consultation dates explicitly configured via dateSchedules
  if (doctor.dateSchedules) {
    Object.keys(doctor.dateSchedules).forEach((iso) => {
      if (
        /^\d{4}-\d{2}-\d{2}$/.test(iso) &&
        isWithinWindow(iso) &&
        Array.isArray(doctor.dateSchedules?.[iso]) &&
        doctor.dateSchedules[iso].length > 0
      ) {
        dateSet.add(iso);
      }
    });
  }

  return Array.from(dateSet)
    .sort()
    .slice(0, maxDates)
    .map((iso) => ({
      isoDate: iso,
      weekday: getWeekdayNameFromIso(iso),
      fullDate: formatFullDateFromIso(iso),
      displayLabel: formatDayAndFullDate(iso),
    }));
}

