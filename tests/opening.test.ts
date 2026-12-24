import { describe, expect, it } from 'vitest';
import { openingSpec, appIntervals, googleIntervals, minuteOfWeek, openStatus, parseGoogleRange, weeklyHours } from '@/lib/opening';

const DAY = 1440;
// 2026-12-17 is a Thursday; Uruguay is UTC-3 all year.
const at = (iso: string) => new Date(`${iso}-03:00`);

describe('parseGoogleRange', () => {
  it('reads the times Google writes', () => {
    expect(parseGoogleRange('10 a. m.–8 p. m.')).toEqual({ start: 600, end: 1200 });
    expect(parseGoogleRange('7:30 p. m.–12:30 a. m.')).toEqual({ start: 1170, end: DAY + 30 });
    expect(parseGoogleRange('8 p.m.–1:30 a.m.')).toEqual({ start: 1200, end: DAY + 90 });
    expect(parseGoogleRange('12 p. m.–12 a. m.')).toEqual({ start: 720, end: DAY });
  });

  it('gives a side without a meridiem the other one', () => {
    expect(parseGoogleRange('12–3 p. m.')).toEqual({ start: 720, end: 900 });
    expect(parseGoogleRange('7:20–11:30 p. m.')).toEqual({ start: 1160, end: 1410 });
    expect(parseGoogleRange('12–2 a. m.')).toEqual({ start: 0, end: 120 });
    // Read as 23:00 it would run past midnight; 11:00 to 14:00 is meant.
    expect(parseGoogleRange('11–2 p. m.')).toEqual({ start: 660, end: 840 });
  });

  it('knows open all day, 24-hour times, and refuses the rest', () => {
    expect(parseGoogleRange('Abierto las 24 horas')).toEqual({ start: 0, end: DAY });
    expect(parseGoogleRange('12:00–15:30')).toEqual({ start: 720, end: 930 });
    expect(parseGoogleRange('Cerrado')).toBeNull();
    expect(parseGoogleRange('')).toBeNull();
  });
});

describe('week spans', () => {
  it('places the app hours on the week, past midnight included', () => {
    expect(appIntervals([{ days: ['Monday', 'Sunday'], opens: '20:00', closes: '01:00' }])).toEqual([
      { start: 1200, end: DAY + 60 },
      { start: 6 * DAY + 1200, end: 7 * DAY + 60 },
    ]);
    expect(appIntervals([{ days: ['Monday'], opens: null, closes: null }])).toEqual([]);
  });

  it('merges ranges that touch and prefers the app when it has times', () => {
    expect(googleIntervals({ martes: ['12–3 p. m.', '3–11 p. m.'], lunes: [] })).toEqual([{ start: DAY + 720, end: DAY + 1380 }]);
    const google = { lunes: ['12–3 p. m.'] };
    expect(weeklyHours([{ days: ['Monday'], opens: '11:00', closes: '15:00' }], google)?.source).toBe('app');
    expect(weeklyHours([{ days: ['Monday'], opens: null, closes: null }], google)?.source).toBe('google');
    expect(weeklyHours([], {})).toBeNull();
  });
});

describe('openStatus', () => {
  const lunch = weeklyHours([], { jueves: ['12–3 p. m.', '8 p. m.–12:30 a. m.'], viernes: ['12–3 p. m.'], domingo: ['8 p. m.–1 a. m.'] });

  it('uses Uruguay’s clock', () => {
    expect(minuteOfWeek(at('2026-12-17T13:05:00'))).toBe(3 * DAY + 785);
    expect(minuteOfWeek(new Date('2026-12-14T03:00:00Z'))).toBe(0);
  });

  it('says when an open place closes', () => {
    expect(openStatus(lunch, at('2026-12-17T13:00:00'))).toEqual({ state: 'open', always: false, closes: '15:00', minutesLeft: 120 });
    expect(openStatus(lunch, at('2026-12-18T00:10:00'))).toEqual({ state: 'open', always: false, closes: '00:30', minutesLeft: 20 });
  });

  it('says when a closed place opens next', () => {
    expect(openStatus(lunch, at('2026-12-17T16:00:00'))).toEqual({ state: 'closed', opens: { when: 'hoy', time: '20:00', minutesUntil: 240 } });
    expect(openStatus(lunch, at('2026-12-17T23:59:00'))).toMatchObject({ state: 'open' });
    expect(openStatus(lunch, at('2026-12-18T02:00:00'))).toEqual({ state: 'closed', opens: { when: 'hoy', time: '12:00', minutesUntil: 600 } });
    expect(openStatus(lunch, at('2026-12-18T16:00:00'))).toMatchObject({ state: 'closed', opens: { when: 'el domingo', time: '20:00' } });
  });

  it('wraps from Sunday night into Monday', () => {
    expect(openStatus(lunch, at('2026-12-21T00:30:00'))).toEqual({ state: 'open', always: false, closes: '01:00', minutesLeft: 30 });
    expect(openStatus(lunch, at('2026-12-21T09:00:00'))).toMatchObject({ state: 'closed', opens: { when: 'el jueves', time: '12:00' } });
  });

  it('knows places that never close and places without hours', () => {
    const always = weeklyHours([], Object.fromEntries(['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'].map((day) => [day, ['Abierto las 24 horas']])));
    expect(openStatus(always, at('2026-12-17T04:00:00'))).toEqual({ state: 'open', always: true });
    expect(openStatus(null, at('2026-12-17T04:00:00'))).toEqual({ state: 'unknown' });
    expect(openStatus(weeklyHours([], { lunes: ['12–3 p. m.'] }), at('2026-12-17T13:00:00'))).toMatchObject({ state: 'closed', opens: { when: 'el lunes' } });
  });
});

describe('hours for search engines', () => {
  const HOUR = 60;
  const DAY = 24 * HOUR;

  it('puts a span past midnight on the day it opens', () => {
    expect(openingSpec([{ start: 6 * DAY + 20 * HOUR, end: 7 * DAY + HOUR }]).openingHoursSpecification).toEqual([
      { '@type': 'OpeningHoursSpecification', dayOfWeek: 'Sunday', opens: '20:00', closes: '01:00' },
    ]);
  });

  it('says a place open around the clock day by day, and nothing without hours', () => {
    const rows = openingSpec([{ start: 0, end: 7 * DAY }]).openingHoursSpecification;
    expect(rows).toHaveLength(7);
    expect(rows![0]).toMatchObject({ dayOfWeek: 'Monday', opens: '00:00', closes: '23:59' });
    expect(openingSpec([])).toEqual({});
  });
});
