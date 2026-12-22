const money = new Intl.NumberFormat('es-UY', { maximumFractionDigits: 0 });
const integer = new Intl.NumberFormat('es-UY');
const decimal = new Intl.NumberFormat('es-UY', { maximumFractionDigits: 1 });

/** "$1.290" (UYU, no decimals). */
export function price(value: number | null | undefined): string {
  return value == null ? '—' : `$${money.format(Math.round(value))}`;
}

/** A price in its own currency: "$1.290" for pesos, "US$ 12" for dollars. */
export function amount(value: number | null | undefined, currency: 'UYU' | 'USD' = 'UYU'): string {
  return currency === 'USD' && value != null ? `US$ ${decimal.format(value)}` : price(value);
}

export function count(value: number): string {
  return integer.format(value);
}

/** "130 m", "1,2 km". */
export function distance(meters: number | null | undefined): string | null {
  if (meters == null) return null;
  if (meters < 1000) return `${Math.max(10, Math.round(meters / 10) * 10)} m`;
  return `${decimal.format(meters / 1000)} km`;
}

export function percent(value: number | null | undefined): string {
  return value == null ? '—' : `${value > 0 ? '+' : ''}${decimal.format(value)} %`;
}

const DAY = 24 * 60 * 60 * 1000;
const UY_OFFSET = 3 * 60 * 60 * 1000; // UTC-3, no daylight saving

function uyDay(ms: number): number {
  return Math.floor((ms - UY_OFFSET) / DAY);
}

/** "visto hoy", "visto ayer", "visto hace 5 días", "visto el 3 nov". */
export function seen(iso: string | null | undefined, now = Date.now()): string {
  if (!iso) return 'sin fecha';
  const at = new Date(iso);
  const days = uyDay(now) - uyDay(at.getTime());
  if (days <= 0) return 'visto hoy';
  if (days === 1) return 'visto ayer';
  if (days < 14) return `visto hace ${days} días`;
  return `visto el ${at.toLocaleDateString('es-UY', { day: 'numeric', month: 'short', timeZone: 'America/Montevideo' })}`;
}

/** "jul 2022": month and year of a date, on Uruguay's clock. */
export function monthYear(iso: string | null | undefined): string {
  if (!iso) return 'sin fecha';
  return new Date(iso).toLocaleDateString('es-UY', { month: 'short', year: 'numeric', timeZone: 'America/Montevideo' }).replace('.', '');
}

/** "17 dic 2026": a day, on Uruguay's clock. */
export function shortDate(iso: string): string {
  return `${new Date(iso).toLocaleDateString('es-UY', { day: 'numeric', timeZone: 'America/Montevideo' })} ${monthYear(iso)}`;
}

/**
 * When two readings were made: "en jul 2022" and "en dic 2026", or the days
 * ("el 17 dic 2026", "el 22 dic 2026") when both fall in the same month.
 */
export function readingDates(before: string | null | undefined, after: string): { before: string | null; after: string } {
  if (!before) return { before: null, after: `en ${monthYear(after)}` };
  if (monthYear(before) === monthYear(after)) return { before: `el ${shortDate(before)}`, after: `el ${shortDate(after)}` };
  return { before: `en ${monthYear(before)}`, after: `en ${monthYear(after)}` };
}

const CITY_NAMES: Record<string, string> = {
  montevideo: 'Montevideo',
  'ciudad-de-la-costa': 'Ciudad de la Costa',
  'punta-del-este': 'Punta del Este',
  maldonado: 'Maldonado',
  'las-piedras': 'Las Piedras',
  paysandu: 'Paysandú',
  tacuarembo: 'Tacuarembó',
  'san-jose-de-mayo': 'San José de Mayo',
  'treinta-y-tres': 'Treinta y Tres',
  piriapolis: 'Piriápolis',
  'colonia-del-sacramento': 'Colonia del Sacramento',
};

/** Display name for a city slug, falling back to a title-cased slug. */
export function cityName(slug: string | null | undefined): string {
  if (!slug) return '';
  if (CITY_NAMES[slug]) return CITY_NAMES[slug];
  return slug
    .split('-')
    .map((word, i) => (i > 0 && ['de', 'del', 'la', 'las', 'los', 'y'].includes(word) ? word : word[0].toUpperCase() + word.slice(1)))
    .join(' ');
}

const WEEKDAYS: Record<string, string> = {
  Monday: 'lun',
  Tuesday: 'mar',
  Wednesday: 'mié',
  Thursday: 'jue',
  Friday: 'vie',
  Saturday: 'sáb',
  Sunday: 'dom',
};

export function weekdays(days: string[]): string {
  if (days.length === 7) return 'Todos los días';
  return days.map((day) => WEEKDAYS[day] ?? day).join(', ');
}

/**
 * A thumbnail at the size it is shown (2x for sharp screens). PedidosYa's CDN
 * resizes itself; photos from restaurants' own sites (often full-size
 * originals) go through the wsrv.nl image proxy, which falls back to the
 * original if it cannot fetch them (`default=1`). Local paths stay as they are.
 */
export function thumbnail(url: string, cssPixels: number): string {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return url;
  }
  if (parsed.hostname === 'pedidosya.dhmedia.io') {
    parsed.searchParams.set('width', String(cssPixels * 2));
    parsed.searchParams.set('quality', '75');
    return parsed.toString();
  }
  if (parsed.protocol !== 'https:') return url;
  const size = String(cssPixels * 2);
  return `https://wsrv.nl/?${new URLSearchParams({ url, w: size, h: size, fit: 'inside', we: '', output: 'webp', q: '75', default: '1' })}`;
}

/** "x6 · $100 c/u" when the line sells several pieces; null for a single item or when the menu does not say. */
export function perUnit(product: { units?: number | null; unitPrice?: number | null; price: number | null }): string | null {
  if (!product.units || product.units <= 1) return null;
  const each = product.unitPrice ?? (product.price != null ? product.price / product.units : null);
  return `x${product.units} · ${price(each)} c/u`;
}
