import { describe, expect, it } from 'vitest';
import { holidayNote, specialDay } from '@/lib/holidays';

/** Noon in Uruguay. */
const on = (day: string) => specialDay(new Date(`${day}T12:00:00-03:00`))?.name ?? null;

describe('specialDay', () => {
  it('knows the holidays that keep their day', () => {
    expect(on('2027-01-01')).toBe('Año Nuevo');
    expect(on('2027-01-06')).toBe('Día de los Niños');
    expect(on('2027-08-25')).toBe('Declaratoria de la Independencia');
    expect(on('2027-12-25')).toBe('Navidad');
    for (const day of ['2027-01-02', '2027-01-07', '2027-08-24']) expect(on(day), day).toBeNull();
  });

  it('moves the ones the law moves to a Monday', () => {
    // 2027: 19 April is a Monday, 18 May and 12 October are Tuesdays.
    expect(on('2027-04-19')).toBe('Desembarco de los 33 Orientales');
    expect([on('2027-05-17'), on('2027-05-18')]).toEqual(['Batalla de las Piedras', null]);
    expect([on('2027-10-11'), on('2027-10-12')]).toEqual(['Día de la Diversidad Cultural', null]);
    // 2028: 18 May and 12 October are Thursdays, kept on the next Monday.
    expect([on('2028-05-18'), on('2028-05-22')]).toEqual([null, 'Batalla de las Piedras']);
    expect([on('2028-10-12'), on('2028-10-16')]).toEqual([null, 'Día de la Diversidad Cultural']);
    // 2026: 19 April is a Sunday, which stays.
    expect([on('2026-04-19'), on('2026-04-20')]).toEqual(['Desembarco de los 33 Orientales', null]);
  });

  it('finds Carnaval and Semana de Turismo from Easter', () => {
    // Easter: 28 March 2027, 16 April 2028.
    expect([on('2027-02-07'), on('2027-02-08'), on('2027-02-09'), on('2027-02-10')]).toEqual([null, 'Carnaval', 'Carnaval', null]);
    expect([on('2027-03-24'), on('2027-03-25'), on('2027-03-26'), on('2027-03-27')]).toEqual([null, 'Semana de Turismo', 'Semana de Turismo', null]);
    expect([on('2028-02-28'), on('2028-02-29'), on('2028-04-13')]).toEqual(['Carnaval', 'Carnaval', 'Semana de Turismo']);
  });

  it("counts the day on Uruguay's clock", () => {
    // 01:00 UTC on 2 January is still the evening of the 1st here.
    expect(specialDay(new Date('2027-01-02T01:00:00Z'))?.name).toBe('Año Nuevo');
    expect(specialDay(new Date('2027-01-01T02:00:00Z'))).toEqual({ name: 'fin de año', eve: true });
    expect(specialDay(new Date('2027-01-02T03:30:00Z'))).toBeNull();
  });
});

describe('holidayNote', () => {
  it('asks to confirm the hours, only on those days', () => {
    expect(holidayNote(new Date('2027-01-06T12:00:00-03:00'))).toBe('Hoy es feriado (Día de los Niños): confirmá el horario antes de ir.');
    expect(holidayNote(new Date('2027-12-24T12:00:00-03:00'))).toBe('Hoy es Nochebuena y muchos lugares cierran antes: confirmá el horario.');
    expect(holidayNote(new Date('2027-01-08T12:00:00-03:00'))).toBeNull();
  });
});
