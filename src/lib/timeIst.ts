export const CLINIC_TIMEZONE = 'Asia/Kolkata';

/** Formats a Date or epoch ms in Indian Standard Time (Asia/Kolkata). */
export function formatIstDateTime(input?: Date | number | string | null): string {
  if (!input) return '—';
  const date =
    typeof input === 'number' || typeof input === 'string'
      ? new Date(input)
      : input;
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: CLINIC_TIMEZONE,
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(date);
}

/** Formats time only in IST (e.g., 12:37 PM). */
export function formatIstTime(input?: Date | number | string | null): string {
  if (!input) return '—';
  const date =
    typeof input === 'number' || typeof input === 'string'
      ? new Date(input)
      : input;
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: CLINIC_TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(date);
}

/** Returns today's YYYY-MM-DD date in Asia/Kolkata. */
export function getIstTodayIso(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: CLINIC_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const y = parts.find((p) => p.type === 'year')?.value || '2026';
  const m = parts.find((p) => p.type === 'month')?.value || '01';
  const d = parts.find((p) => p.type === 'day')?.value || '01';
  return `${y}-${m}-${d}`;
}

/** Returns a formatted ISO-like timestamp string in IST for records & audit logs. */
export function getIstTimestampIso(): string {
  return new Date().toISOString();
}

/** Generates slot times between HH:MM start & end using duration minutes (e.g. 30). */
export function generateSlotsFromWindow(
  startHHMM: string,
  endHHMM: string,
  durationMinutes: number,
): string[] {
  const sMatch = /^(\d{1,2}):(\d{2})$/.exec(startHHMM.trim());
  const eMatch = /^(\d{1,2}):(\d{2})$/.exec(endHHMM.trim());
  if (!sMatch || !eMatch || durationMinutes < 5 || durationMinutes > 180) {
    return [];
  }
  const startMin = Number(sMatch[1]) * 60 + Number(sMatch[2]);
  const endMin = Number(eMatch[1]) * 60 + Number(eMatch[2]);
  if (endMin <= startMin) return [];

  const result: string[] = [];
  for (let m = startMin; m < endMin && result.length < 48; m += durationMinutes) {
    const h24 = Math.floor(m / 60);
    const min = m % 60;
    const period = h24 >= 12 ? 'PM' : 'AM';
    const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
    result.push(`${String(h12).padStart(2, '0')}:${String(min).padStart(2, '0')} ${period}`);
  }
  return result;
}
