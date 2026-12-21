/**
 * What we know about a branch's phone after looking for it on Google Maps
 * (data/google-phones.json, written by scripts/contacts/google-phones.ts),
 * and the words that say so. Pure: the server reads the file (lib/contacts.ts),
 * cards and pages only get the outcome.
 */

/** One branch of the catalog in data/google-phones.json. */
export interface PhoneSearchEntry {
  /**
   * `catalog`: the catalog had already matched the branch to a Google Maps
   * place (its own harvest); `search`: we searched Google Maps for the branch
   * by name around its point.
   */
  via: 'catalog' | 'search';
  /** Day of our search (YYYY-MM-DD); absent for `catalog` entries, whose date is the place's own. */
  at?: string;
  /** The place's name on Google Maps. Absent: the search found no listing for the branch. */
  name?: string;
  /**
   * The listing has another name and stands on the branch's own point: the
   * place a delivery brand works in ("Club Del Poke - Lagomar" at "Columbia
   * Market"). The phone is that place's, and pages say so.
   */
  host?: true;
  /** Meters from the branch's point to the listing (searches only), to audit the match. */
  meters?: number;
  /** The branch's name when it was searched, to audit the match. */
  branch?: string;
  phone?: string;
  website?: string;
  instagram?: string;
  /** The listing on Google Maps. */
  maps?: string;
}

export interface PhoneSearchFile {
  generatedAt: string;
  source: 'Google Maps';
  vendors: Record<string, PhoneSearchEntry>;
}

/**
 * A search that ended without a phone: Google Maps lists the place but no
 * number for it (`listed`), or does not list the place at all (`unlisted`).
 */
export type NoPhone = 'listed' | 'unlisted';

/** The outcome when the branch was searched and has no phone; null when it has one or was never searched. */
export function noPhoneOf(entry: PhoneSearchEntry | undefined): NoPhone | null {
  if (!entry || entry.phone) return null;
  return entry.name ? 'listed' : 'unlisted';
}

/** A search without a phone, with what a page needs to say it. */
export interface PhoneSearch {
  kind: NoPhone;
  /** When Google Maps was read, ISO date or day; null when unknown. */
  at: string | null;
  /** The listing's name on Google Maps (`listed`). */
  name?: string;
  /** The listing is the place at the branch's address, under another name (`PhoneSearchEntry.host`). */
  host?: true;
  mapsUrl?: string;
}

/** For a card: one short line, the same for both outcomes (Google Maps has no number either way). */
export const NO_PHONE_LABEL = 'Sin teléfono en Google Maps';

/** For a quick view: the label and that it was looked for. */
export const NO_PHONE_DETAIL = 'Sin teléfono para pedir directo: lo buscamos en Google Maps y no figura ningún número.';

const DAY = new Intl.DateTimeFormat('es-UY', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'America/Montevideo' });

/** "21 dic 2026", or null for a date that cannot be read. */
export function searchDay(at: string | null): string | null {
  if (!at) return null;
  // A bare day is noon in Uruguay, so the time zone never moves it to the day before.
  const date = new Date(/^\d{4}-\d{2}-\d{2}$/.test(at) ? `${at}T15:00:00Z` : at);
  return Number.isNaN(date.getTime()) ? null : DAY.format(date).replace(/\./g, '');
}

/** The full sentence for a place page or a quick view. */
export function noPhoneSentence(search: Pick<PhoneSearch, 'kind' | 'at' | 'name' | 'host'>): string {
  const day = searchDay(search.at);
  const when = day ? ` el ${day}` : '';
  if (search.kind === 'unlisted') return `Buscamos este local en Google Maps${when} y no lo encontramos en esa dirección, así que no tenemos un teléfono.`;
  return search.host && search.name
    ? `Buscamos su teléfono en Google Maps${when}: en su dirección figura «${search.name}», que no publica ningún número.`
    : `Buscamos su teléfono en Google Maps${when}: el local figura, pero no publica ningún número.`;
}
