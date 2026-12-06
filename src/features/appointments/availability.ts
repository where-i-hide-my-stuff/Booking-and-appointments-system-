import { TZDate } from "@date-fns/tz";

export interface Interval {
  start: Date;
  end: Date;
}

/** A working window in clinic-local minutes from midnight (e.g. 9:00–13:00 = 540–780). */
export interface WorkingWindow {
  startMinute: number;
  endMinute: number;
}

export interface SlotQuery {
  /** Clinic-local calendar date, `YYYY-MM-DD`. */
  date: string;
  timeZone: string;
  /** Working windows that apply to this date's weekday. */
  windows: WorkingWindow[];
  durationMinutes: number;
  /** Existing booked appointments and time off. Anything overlapping is unavailable. */
  busy: Interval[];
  now: Date;
  /** Granularity at which slots are offered. Default 15. */
  stepMinutes?: number;
  /** Earliest bookable moment is `now + minNoticeMinutes`. Default 60. */
  minNoticeMinutes?: number;
}

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function parseLocalDate(date: string) {
  const m = DATE_RE.exec(date);
  if (!m) throw new Error(`Invalid date "${date}", expected YYYY-MM-DD`);
  const [year, month, day] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const probe = new Date(Date.UTC(year, month - 1, day));
  if (probe.getUTCMonth() !== month - 1 || probe.getUTCDate() !== day) {
    throw new Error(`Invalid calendar date "${date}"`);
  }
  return { year, month, day };
}

/** Day of week (0 = Sunday) for a clinic-local calendar date. */
export function weekdayOf(date: string): number {
  const { year, month, day } = parseLocalDate(date);
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
}

/** Absolute instant for `minutes` after local midnight on `date` in `timeZone`. DST-safe. */
export function localMinuteToInstant(date: string, minutes: number, timeZone: string): Date {
  const { year, month, day } = parseLocalDate(date);
  const tz = new TZDate(year, month - 1, day, Math.floor(minutes / 60), minutes % 60, 0, timeZone);
  return new Date(tz.getTime());
}

/** Start and end instants of a clinic-local calendar day. */
export function dayBounds(date: string, timeZone: string): Interval {
  const { year, month, day } = parseLocalDate(date);
  const start = new TZDate(year, month - 1, day, 0, 0, 0, timeZone);
  const end = new TZDate(year, month - 1, day + 1, 0, 0, 0, timeZone);
  return { start: new Date(start.getTime()), end: new Date(end.getTime()) };
}

export function overlaps(a: Interval, b: Interval): boolean {
  return a.start < b.end && a.end > b.start;
}

/**
 * Every start time a patient could book for a given day.
 * Pure function: no database, no clock, no timezone of the host machine.
 */
export function computeSlots(q: SlotQuery): Date[] {
  const step = q.stepMinutes ?? 15;
  const notice = q.minNoticeMinutes ?? 60;
  const earliest = new Date(q.now.getTime() + notice * 60_000);
  const durationMs = q.durationMinutes * 60_000;

  const slots = new Map<number, Date>();
  for (const w of q.windows) {
    for (let m = w.startMinute; m + q.durationMinutes <= w.endMinute; m += step) {
      const start = localMinuteToInstant(q.date, m, q.timeZone);
      const slot: Interval = { start, end: new Date(start.getTime() + durationMs) };
      if (start < earliest) continue;
      if (q.busy.some((b) => overlaps(slot, b))) continue;
      slots.set(start.getTime(), start); // de-dupes overlapping windows
    }
  }
  return [...slots.values()].sort((a, b) => a.getTime() - b.getTime());
}

/** Clinic-local calendar date (`YYYY-MM-DD`) of an absolute instant. */
export function localDateOf(instant: Date, timeZone: string): string {
  const d = new TZDate(instant.getTime(), timeZone);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Converts a clinic-local `YYYY-MM-DDTHH:mm` (as from `<input type="datetime-local">`) to an instant. */
export function localDateTimeToInstant(value: string, timeZone: string): Date {
  const m = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})$/.exec(value);
  if (!m) throw new Error(`Invalid date-time "${value}", expected YYYY-MM-DDTHH:mm`);
  const hours = Number(m[2]);
  const minutes = Number(m[3]);
  if (hours > 23 || minutes > 59) throw new Error(`Invalid time in "${value}"`);
  return localMinuteToInstant(m[1], hours * 60 + minutes, timeZone);
}

/** Clinic-local `YYYY-MM-DDTHH:mm` for an instant, the inverse of `localDateTimeToInstant`. */
export function instantToLocalDateTime(instant: Date, timeZone: string): string {
  const d = new TZDate(instant.getTime(), timeZone);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${localDateOf(instant, timeZone)}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
