/**
 * Uruguay's public holidays: the day when the hours a place publishes are the
 * least to be trusted. Pure, tested in tests/holidays.test.ts.
 */

/** Holidays that keep their own day (Ley 16.805, art. 2), as MM-DD. */
const FIXED: Readonly<Record<string, string>> = {
  '01-01': 'Año Nuevo',
  '01-06': 'Día de los Niños',
  '05-01': 'Día de los Trabajadores',
  '06-19': 'Natalicio de Artigas',
  '07-18': 'Jura de la Constitución',
  '08-25': 'Declaratoria de la Independencia',
  '11-02': 'Día de los Difuntos',
  '12-25': 'Navidad',
};

/** Holidays that move to a Monday when they fall between Tuesday and Friday (Ley 16.805, art. 1). */
const MOVED: Readonly<Record<string, string>> = {
  '04-19': 'Desembarco de los 33 Orientales',
  '05-18': 'Batalla de las Piedras',
  '10-12': 'Día de la Diversidad Cultural',
};

/** Days from Easter Sunday. */
const AROUND_EASTER: Readonly<Record<number, string>> = { [-48]: 'Carnaval', [-47]: 'Carnaval', [-3]: 'Semana de Turismo', [-2]: 'Semana de Turismo' };

/** Nights when most places close early. */
const EVES: Readonly<Record<string, string>> = { '12-24': 'Nochebuena', '12-31': 'fin de año' };

const DAY_MS = 86_400_000;
const monthDay = (date: Date) => date.toISOString().slice(5, 10);

/** Easter Sunday at 00:00 UTC (the anonymous Gregorian algorithm). */
function easter(year: number): Date {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
  const e = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - d - (c % 4)) % 7;
  const f = d + e - 7 * Math.floor((a + 11 * d + 22 * e) / 451) + 114;
  return new Date(Date.UTC(year, Math.floor(f / 31) - 1, (f % 31) + 1));
}

/** Where a movable holiday is kept: Tuesday and Wednesday go back to Monday, Thursday and Friday on to the next one. */
function keptOn(date: Date): Date {
  const weekday = date.getUTCDay();
  const shift = weekday === 2 || weekday === 3 ? 1 - weekday : weekday === 4 || weekday === 5 ? 8 - weekday : 0;
  return new Date(date.getTime() + shift * DAY_MS);
}

/** What today is in Uruguay when places may not keep their usual hours; null on any other day. */
export function specialDay(now: Date): { name: string; eve: boolean } | null {
  // "2027-01-06" on Uruguay's clock, read back as that day at 00:00 UTC so the sums below have no time zone.
  const today = new Date(`${new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Montevideo' }).format(now)}T00:00:00Z`);
  const year = today.getUTCFullYear();
  const moved = Object.entries(MOVED).find(([day]) => keptOn(new Date(`${year}-${day}T00:00:00Z`)).getTime() === today.getTime());
  const name = FIXED[monthDay(today)] ?? moved?.[1] ?? AROUND_EASTER[Math.round((today.getTime() - easter(year).getTime()) / DAY_MS)];
  if (name) return { name, eve: false };
  const eve = EVES[monthDay(today)];
  return eve ? { name: eve, eve: true } : null;
}

/** "Hoy es feriado (Navidad): confirmá el horario antes de ir."; null on any other day. */
export function holidayNote(now: Date): string | null {
  const day = specialDay(now);
  if (!day) return null;
  return day.eve ? `Hoy es ${day.name} y muchos lugares cierran antes: confirmá el horario.` : `Hoy es feriado (${day.name}): confirmá el horario antes de ir.`;
}
