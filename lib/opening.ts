/**
 * "Is it open now?" from the hours a branch publishes: the delivery app's
 * (English day names, "HH:MM") or Google Maps' (Spanish day names, times as
 * Google writes them: "7:30 p. m.–12 a. m.", "12–3 p. m.", "Abierto las 24
 * horas"). Pure, tested in tests/opening.test.ts. Uruguay's clock is used
 * whatever the visitor's time zone.
 */
import type { OpeningHours } from './catalog';

const DAY = 24 * 60;
const WEEK = 7 * DAY;

/** A span of the week in minutes from Monday 00:00; `end` may pass the week's end (Sunday night to Monday). */
export interface Interval {
  start: number;
  end: number;
}

export interface WeeklyHours {
  intervals: Interval[];
  source: 'app' | 'google';
}

export type OpenStatus =
  | { state: 'unknown' }
  | { state: 'open'; always: true }
  | { state: 'open'; always: false; closes: string; minutesLeft: number }
  | { state: 'closed'; opens: { when: string; time: string; minutesUntil: number } | null };

const ENGLISH = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
const SPANISH = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];
const SPANISH_PLAIN = ['lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado', 'domingo'];

function dayIndex(day: string): number {
  const word = day.trim().toLowerCase();
  const found = [ENGLISH, SPANISH, SPANISH_PLAIN].map((names) => names.indexOf(word)).find((index) => index >= 0);
  return found ?? -1;
}

/** "19:30" → 1170; null when it is not a 24-hour time. */
function clockMinutes(value: string | null): number | null {
  const match = value?.match(/^(\d{1,2}):(\d{2})/);
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  return hours <= 24 && minutes < 60 ? hours * 60 + minutes : null;
}

/** One side of a Google range: hours, minutes and the meridiem when written. */
function side(value: string): { minutes: number; meridiem: 'am' | 'pm' | null } | null {
  const match = value.match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?$/);
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2] ?? 0);
  if (hours > 24 || minutes > 59) return null;
  return { minutes: hours * 60 + minutes, meridiem: (match[3] as 'am' | 'pm' | undefined) ?? null };
}

/** 12-hour clock to minutes of the day: 12 a. m. is midnight, 12 p. m. noon. */
function to24(minutes: number, meridiem: 'am' | 'pm' | null): number {
  if (!meridiem) return minutes;
  const hours = Math.floor(minutes / 60) % 12;
  return (hours + (meridiem === 'pm' ? 12 : 0)) * 60 + (minutes % 60);
}

/**
 * One Google range as minutes of the day; `end` past 1440 when it closes after
 * midnight. A side without a meridiem takes the other's ("12–3 p. m." is noon
 * to three), unless that makes it run past midnight and the other reading
 * does not ("11–2 p. m.").
 */
export function parseGoogleRange(text: string): Interval | null {
  const clean = text
    .toLowerCase()
    .replace(/a\.\s*m\.?/g, 'am')
    .replace(/p\.\s*m\.?/g, 'pm')
    .replace(/\s+/g, ' ')
    .trim();
  if (/24 horas|24 hs|abierto todo el día/.test(clean)) return { start: 0, end: DAY };
  const parts = clean.split(/\s*[–—-]\s*/);
  if (parts.length !== 2) return null;
  const open = side(parts[0]);
  const close = side(parts[1]);
  if (!open || !close) return null;
  const closeMinutes = to24(close.minutes, close.meridiem);
  let openMinutes = to24(open.minutes, open.meridiem ?? close.meridiem);
  if (!open.meridiem && close.meridiem && openMinutes > closeMinutes) {
    const other = to24(open.minutes, close.meridiem === 'am' ? 'pm' : 'am');
    if (other < closeMinutes) openMinutes = other;
  }
  const end = closeMinutes <= openMinutes ? closeMinutes + DAY : closeMinutes;
  return { start: openMinutes, end };
}

/** Joins spans that touch or overlap, sorted by start. */
function merge(intervals: Interval[]): Interval[] {
  const sorted = [...intervals].sort((a, b) => a.start - b.start);
  const out: Interval[] = [];
  for (const interval of sorted) {
    const last = out[out.length - 1];
    if (last && interval.start <= last.end) last.end = Math.max(last.end, interval.end);
    else out.push({ ...interval });
  }
  return out;
}

/** The delivery app's hours as week spans; [] when it publishes days without times. */
export function appIntervals(hours: OpeningHours[]): Interval[] {
  const out: Interval[] = [];
  for (const slot of hours) {
    const opens = clockMinutes(slot.opens);
    const closes = clockMinutes(slot.closes);
    if (opens == null || closes == null) continue;
    for (const day of slot.days) {
      const index = dayIndex(day);
      if (index < 0) continue;
      const end = closes <= opens ? closes + DAY : closes;
      out.push({ start: index * DAY + opens, end: index * DAY + end });
    }
  }
  return merge(out);
}

/** Google's hours (Spanish day → ranges) as week spans. */
export function googleIntervals(hours: Record<string, string[]> | null | undefined): Interval[] {
  if (!hours) return [];
  const out: Interval[] = [];
  for (const [day, ranges] of Object.entries(hours)) {
    const index = dayIndex(day);
    if (index < 0) continue;
    for (const text of ranges) {
      const range = parseGoogleRange(text);
      if (range) out.push({ start: index * DAY + range.start, end: index * DAY + range.end });
    }
  }
  return merge(out);
}

/** The delivery app's hours when it publishes times, else Google's; null when neither does. */
export function weeklyHours(app: OpeningHours[] | null | undefined, google: Record<string, string[]> | null | undefined): WeeklyHours | null {
  const fromApp = appIntervals(app ?? []);
  if (fromApp.length) return { intervals: fromApp, source: 'app' };
  const fromGoogle = googleIntervals(google);
  return fromGoogle.length ? { intervals: fromGoogle, source: 'google' } : null;
}

/** Minutes since Monday 00:00 on Uruguay's clock. */
export function minuteOfWeek(now: Date): number {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Montevideo', weekday: 'long', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' }).formatToParts(now);
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? '';
  const day = ENGLISH.indexOf(get('weekday').toLowerCase());
  return Math.max(0, day) * DAY + (Number(get('hour')) % 24) * 60 + Number(get('minute'));
}

function clock(minutes: number): string {
  const inDay = ((minutes % DAY) + DAY) % DAY;
  return `${String(Math.floor(inDay / 60)).padStart(2, '0')}:${String(inDay % 60).padStart(2, '0')}`;
}

/** "hoy", "mañana" or "el jueves" for a moment `ahead` minutes after `now` (minute of the week). */
function when(now: number, ahead: number): string {
  const today = Math.floor(now / DAY);
  const target = Math.floor((now + ahead) / DAY);
  const days = target - today;
  if (days === 0) return 'hoy';
  if (days === 1) return 'mañana';
  return `el ${SPANISH[target % 7]}`;
}

/**
 * Open or closed at `now`, with when it closes or opens next. The week wraps:
 * a span from Sunday 20:00 to Monday 01:00 covers Monday 00:30.
 */
export function openStatus(hours: WeeklyHours | null, now: Date): OpenStatus {
  if (!hours?.intervals.length) return { state: 'unknown' };
  const minute = minuteOfWeek(now);
  // Every span seen from three weeks so the wrap-around needs no special case.
  const spans = merge(hours.intervals.flatMap((span) => [-WEEK, 0, WEEK].map((shift) => ({ start: span.start + shift, end: span.end + shift }))));
  if (spans.some((span) => span.end - span.start >= WEEK)) return { state: 'open', always: true };
  const current = spans.find((span) => span.start <= minute && minute < span.end);
  if (current) return { state: 'open', always: false, closes: clock(current.end), minutesLeft: current.end - minute };
  const next = spans.find((span) => span.start > minute);
  if (!next) return { state: 'closed', opens: null };
  const ahead = next.start - minute;
  return { state: 'closed', opens: { when: when(minute, ahead), time: clock(next.start), minutesUntil: ahead } };
}

/** A status in a line: until when it is open, or when it opens. `open` is null when nobody publishes the hours. */
export function openWords(status: OpenStatus): { text: string; open: boolean | null } {
  if (status.state === 'open') return { text: status.always ? 'Abierto las 24 horas' : `Abierto según su horario, hasta las ${status.closes}`, open: true };
  if (status.state === 'closed') return { text: status.opens ? `Cerrado ahora, abre ${status.opens.when} a las ${status.opens.time}` : 'Cerrado ahora', open: false };
  return { text: 'No sabemos si está abierto ahora', open: null };
}

/** Week spans as schema.org hours, one row per day and span; {} when there are none. A span past midnight belongs to the day it opens. */
export function openingSpec(intervals: readonly Interval[]): { openingHoursSpecification?: { '@type': string; dayOfWeek: string; opens: string; closes: string }[] } {
  const rows = intervals.flatMap(({ start, end }) => {
    const row = (day: number, opens: string, closes: string) => ({
      '@type': 'OpeningHoursSpecification',
      dayOfWeek: ENGLISH[day % 7].replace(/^./, (letter) => letter.toUpperCase()),
      opens,
      closes,
    });
    const first = Math.floor(start / DAY);
    // Spans of a day or more are days open around the clock joined together: "00:00 to 23:59" says that.
    if (end - start < DAY) return [row(first, clock(start), clock(end))];
    return Array.from({ length: Math.ceil(end / DAY) - first }, (_, index) => {
      const day = first + index;
      return row(day, clock(Math.max(start, day * DAY)), end >= (day + 1) * DAY ? '23:59' : clock(end));
    });
  });
  return rows.length ? { openingHoursSpecification: rows } : {};
}
