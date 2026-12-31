import type { FollowKind } from './subject';
import { count, price as money } from '../format';
import { lineKey } from '../own-price';

/**
 * What counts as news about something followed. Pure, tested in
 * tests/follow-news.test.ts.
 *
 * Each followed thing keeps one memory, shared by everybody who follows it,
 * and a daily reading is compared with that memory, not with the catalog's
 * log of changes: measured on 200 places (2026-12-28), 455 of the 2,054
 * "added" lines of that log were lines the menu had already had. The rules:
 *
 * - The first reading is the starting point, never news.
 * - Prices are compared before discounts, so a promotion that comes and goes
 *   says nothing.
 * - A price seen in the last PRICE_MEMORY_DAYS is not news again: one that
 *   goes up and comes back is silent.
 * - Small moves are not told, but they add up: the comparison is with the last
 *   price told.
 * - What disappears is never news and is never forgotten at once: most of the
 *   time a reading missed it. When it returns it is not new.
 * - An empty reading over a menu that had lines is a failed reading.
 */

/** A price told or seen in these days is not news again. */
export const PRICE_MEMORY_DAYS = 45;
/** The cheapest price of a dish or a search is compared with the lowest of these days. */
export const LOW_MEMORY_DAYS = 30;
/** Lines and places not seen for this long are forgotten: back after that, they are new. */
export const FORGET_DAYS = 365;
/** A menu line moved when its price changed at least this much, in percent. */
export const MIN_MOVE_PCT = 3;
/** The cheapest price dropped when it went down at least this much, in percent. */
export const MIN_DROP_PCT = 5;
/** Beyond these it is another portion or product under the same name (the limits of comparableChanges, lib/data.ts). */
const LARGEST_DROP_PCT = -60;
const LARGEST_RISE_PCT = 300;
/** Lines or places kept per piece of news; the rest are counted. */
export const LINES_KEPT = 5;

export interface NewsLine {
  name: string;
  price: number | null;
  /** The price it had. */
  before?: number;
  /** Who sells it, for news about a dish or a search. */
  place?: string;
  /** That place's page. */
  href?: string;
  /** A gluten-free line of a business that warns people with coeliac disease. */
  warns?: true;
}

export type NewsKind =
  /** Lines of a menu that cost less, or more. */
  | 'baja'
  | 'sube'
  /** Lines a menu did not have. */
  | 'nuevo'
  /** A place that had no menu with prices has one. */
  | 'carta'
  /** The cheapest place for a dish or a search costs less than in the last month. */
  | 'minimo'
  /** Places that did not sell it, or were not in the results. */
  | 'lugar';

export interface News {
  kind: NewsKind;
  /** How many there are; `lines` holds the first LINES_KEPT. */
  total: number;
  lines: NewsLine[];
  /** The prices were read from a picture of the menu. */
  photo?: true;
  /** The prices are for one piece (sushi, empanadas). */
  piece?: true;
  /** How many of them all warn people with coeliac disease (NewsLine.warns). */
  warned?: number;
}

export interface Outcome<M> {
  memory: M;
  news: News[];
  /** When the catalog read what the news is about: somebody who started following later already saw it. */
  at: string;
}

/** Days since the epoch on Uruguay's clock (UTC-3, no daylight saving). */
export const uyDay = (ms: number) => Math.floor((ms - 3 * 3_600_000) / 86_400_000);

type Dated = [price: number, day: number];

const pctOf = (before: number, now: number) => ((now - before) / before) * 100;
const recent = (prices: Dated[], today: number, days: number) => prices.filter(([, day]) => today - day <= days);
/** The price added, or its day brought up to date. */
const withPrice = (prices: Dated[], price: number, today: number, days: number): Dated[] => [...recent(prices, today, days).filter(([known]) => known !== price), [price, today]];

/** Keys come from names ("constructor" is a word like any other), so nothing may be inherited. */
const dict = <T>(entries: Iterable<[string, T]> = []): Record<string, T> => {
  const made = Object.create(null) as Record<string, T>;
  for (const [key, value] of entries) made[key] = value;
  return made;
};

/* ---------- A place's menu ---------- */

export interface MenuLineRead {
  /** The product's id in the catalog: a line that only changed its name is not new. */
  id: string;
  name: string;
  /** Before any discount, in pesos. */
  price: number;
}

export interface MenuReading {
  /** Which menu it is: 'app' or 'propia' (the place's own). Another one is another starting point. */
  source: 'app' | 'propia';
  /** Read from pictures of the menu: names vary between readings, so only prices are compared. */
  photo?: boolean;
  at: string;
  lines: MenuLineRead[];
}

interface LineMemory {
  id: string;
  /** The last price told; null when the menu lists the name at several prices (sizes). */
  told: number | null;
  prices: Dated[];
  seen: number;
}

export interface MenuMemory {
  source: MenuReading['source'] | null;
  at: string;
  lines: Record<string, LineMemory>;
}

/** The menu by line: two spellings are one line, and a name at several prices has none to compare. */
function byLine(lines: MenuLineRead[]): Map<string, MenuLineRead & { single: boolean }> {
  const found = new Map<string, MenuLineRead & { single: boolean }>();
  for (const line of lines) {
    const key = lineKey(line.name);
    if (!key || !(line.price > 0)) continue;
    const known = found.get(key);
    if (!known) found.set(key, { ...line, single: true });
    else if (known.price !== line.price) known.single = false;
  }
  return found;
}

export function compareMenu(before: MenuMemory | null, reading: MenuReading, today: number): Outcome<MenuMemory> {
  const lines = byLine(reading.lines);
  const none = (memory: MenuMemory): Outcome<MenuMemory> => ({ memory, news: [], at: reading.at });
  const known = before ? Object.keys(before.lines).length : 0;
  if (lines.size === 0) return none(before ?? { source: null, at: reading.at, lines: {} });

  const start = (): MenuMemory => ({
    source: reading.source,
    at: reading.at,
    lines: dict([...lines].map(([key, line]) => [key, { id: line.id, told: line.single ? line.price : null, prices: [[line.price, today]], seen: today }])),
  });
  if (!before) return none(start());
  if (known === 0) return { memory: start(), news: [{ kind: 'carta', total: lines.size, lines: [] }], at: reading.at };
  if (before.source !== reading.source) return none(start());

  const memory = dict(Object.entries(before.lines).filter(([, line]) => today - line.seen <= FORGET_DAYS));
  const keyOfId = new Map(Object.entries(memory).map(([key, line]) => [line.id, key]));
  const moves: { line: NewsLine; pct: number }[] = [];
  const added: { key: string; line: NewsLine }[] = [];

  for (const [key, line] of lines) {
    const oldKey = memory[key] ? key : keyOfId.get(line.id);
    // The id of a line still on the menu under its old name is another line's.
    const old = oldKey !== undefined && (oldKey === key || !lines.has(oldKey)) ? memory[oldKey] : undefined;
    if (old && oldKey !== key) delete memory[oldKey!];
    if (!old) added.push({ key, line: { name: line.name, price: line.single ? line.price : null } });
    const price = line.single ? line.price : null;
    const prices = old?.prices ?? [];
    let told = old?.told ?? null;
    if (price !== null && told !== null && price !== told) {
      const pct = pctOf(told, price);
      if (recent(prices, today, PRICE_MEMORY_DAYS).some(([seen]) => seen === price)) told = price;
      else if (Math.abs(pct) >= MIN_MOVE_PCT) {
        if (pct >= LARGEST_DROP_PCT && pct <= LARGEST_RISE_PCT) moves.push({ line: { name: line.name, price, before: told }, pct });
        told = price;
      }
    } else if (price !== null) told = price;
    memory[key] = { id: line.id, told, prices: price === null ? prices : withPrice(prices, price, today, PRICE_MEMORY_DAYS), seen: today };
  }

  // More new lines than the menu had: the first reading was cut short, or this is another menu.
  const believable = !reading.photo && added.length <= Math.max(10, known);
  const kept = (kind: NewsKind, rows: NewsLine[]): News[] =>
    rows.length ? [{ kind, total: rows.length, lines: rows.slice(0, LINES_KEPT), ...(reading.photo ? { photo: true as const } : {}) }] : [];
  const down = moves.filter(({ pct }) => pct < 0).sort((a, b) => a.pct - b.pct);
  const up = moves.filter(({ pct }) => pct > 0).sort((a, b) => b.pct - a.pct);
  return {
    memory: { source: reading.source, at: reading.at, lines: memory },
    news: [
      ...kept(
        'baja',
        down.map(({ line }) => line),
      ),
      ...kept('nuevo', believable ? added.map(({ line }) => line) : []),
      ...kept(
        'sube',
        up.map(({ line }) => line),
      ),
    ],
    at: reading.at,
  };
}

/* ---------- A dish, or a search ---------- */

export interface SellerRow {
  /** The place: a branch id or `carta:<Google id>`. */
  place: string;
  name: string;
  product: string;
  /** What is compared, before discounts: the price, or the price of one piece for what is sold by the piece. */
  value: number;
  href: string;
  at: string;
  /** NewsLine.warns. */
  warns?: true;
}

export interface SellersReading {
  rows: SellerRow[];
  /** Every place that sells it was read: only then a place not seen before is a new one. */
  whole: boolean;
  /** `value` is the price of one piece. */
  piece?: boolean;
  at: string;
}

export interface SellersMemory {
  /** Day each place was last seen, by id and by name: a place that joins the app keeps its name, not its id. */
  places: Record<string, number>;
  names: Record<string, number>;
  /** The cheapest value of each day read. */
  lows: Dated[];
  /** A whole reading was made: the places in memory are all there were. */
  whole: boolean;
  /** What was read, when it is not what the followed id says word for word (`memoryOf`). */
  of?: string;
}

/**
 * What is remembered of a followed thing, or null when it was read as another
 * one. "pizza sin gluten" was three words in the names of products and is now
 * pizza with a diet: comparing both would tell as news every place the first
 * reading could not see, so the new one starts over.
 */
export const memoryOf = (memory: SellersMemory | null, followed: string, reads: string): SellersMemory | null => (memory && (memory.of ?? followed) === reads ? memory : null);

const newsLine = ({ product, value, name, href, warns }: SellerRow): NewsLine => ({ name: product, price: value, place: name, href, ...(warns ? { warns } : {}) });

export function compareSellers(before: SellersMemory | null, reading: SellersReading, today: number): Outcome<SellersMemory> {
  const cheapest = reading.rows.reduce<SellerRow | null>((low, row) => (row.value > 0 && (!low || row.value < low.value) ? row : low), null);
  const alive = (days: Record<string, number> = {}) => dict(Object.entries(days).filter(([, day]) => today - day <= FORGET_DAYS));
  const places = alive(before?.places);
  const names = alive(before?.names);
  const news: News[] = [];
  const dates: string[] = [];
  const unit = reading.piece ? { piece: true as const } : {};

  const lows = recent(before?.lows ?? [], today, LOW_MEMORY_DAYS);
  // After weeks without a reading the last one still stands.
  const reference = lows.length ? Math.min(...lows.map(([value]) => value)) : before?.lows.at(-1)?.[0];
  if (cheapest && reference !== undefined && pctOf(reference, cheapest.value) <= -MIN_DROP_PCT && pctOf(reference, cheapest.value) >= LARGEST_DROP_PCT) {
    news.push({ kind: 'minimo', total: 1, lines: [{ ...newsLine(cheapest), before: reference }], ...unit });
    dates.push(cheapest.at);
  }

  const fresh = new Map<string, SellerRow>();
  // Asked of the memory as it was: a place has several lines, and the first one must not make the others known.
  const [knownPlaces, knownNames] = [{ ...places }, { ...names }];
  for (const row of reading.rows) {
    const name = lineKey(row.name);
    const isKnown = Object.hasOwn(knownPlaces, row.place) || Object.hasOwn(knownNames, name);
    if (!isKnown && before?.whole) {
      // One place once, at its cheapest line.
      const other = fresh.get(name);
      if (!other || row.value < other.value) fresh.set(name, row);
      // Told only when nothing is missing from the reading; until then it stays unknown.
      if (!reading.whole) continue;
    }
    places[row.place] = today;
    names[name] = today;
  }
  if (reading.whole && fresh.size > 0) {
    const rows = [...fresh.values()].sort((a, b) => a.value - b.value);
    const warned = rows.filter(({ warns }) => warns).length;
    news.push({
      kind: 'lugar',
      total: rows.length,
      lines: rows.slice(0, LINES_KEPT).map(newsLine),
      ...unit,
      ...(warned > 0 ? { warned } : {}),
    });
    dates.push(...rows.map(({ at }) => at));
  }

  return {
    memory: { places, names, lows: cheapest ? withPrice(lows, cheapest.value, today, LOW_MEMORY_DAYS) : (before?.lows ?? []), whole: (before?.whole ?? false) || reading.whole },
    news,
    at: dates.sort().at(-1) ?? reading.at,
  };
}

/* ---------- In words ---------- */

/** `note`: about the ones only counted. */
const list = (parts: string[], total: number, note = ''): string => {
  const rest = total - parts.length;
  if (rest > 0) return `${parts.join(', ')} y ${count(rest)} más${note}`;
  return parts.length > 1 ? `${parts.slice(0, -1).join(', ')} y ${parts.at(-1)}` : (parts[0] ?? '');
};

/** What a gluten-free line's business warns of: never told without it. */
const WARNS = 'avisa de gluten o trazas';

/** Lines named in a sentence; the others are counted. */
const NAMED = 3;

/** One piece of news as a sentence without its full stop: "Bajó Muzzarella: de $450 a $390". */
export function newsText({ kind, total, lines, photo, piece, warned = 0 }: News, follow: FollowKind): string {
  const named = lines.slice(0, NAMED);
  const [first] = lines;
  const doubt = photo ? ' (leído de una foto de la carta: confirmalo con el local)' : '';
  const each = piece ? ' la unidad' : '';
  const moves = named.map((line) => `${line.name} (de ${money(line.before)} a ${money(line.price)})`);
  switch (kind) {
    case 'baja':
      return (total === 1 ? `Bajó ${first.name}: de ${money(first.before)} a ${money(first.price)}` : `Bajaron ${count(total)} precios: ${list(moves, total)}`) + doubt;
    case 'sube':
      return (total === 1 ? `Subió ${first.name}: de ${money(first.before)} a ${money(first.price)}` : `Subieron ${count(total)} precios: ${list(moves, total)}`) + doubt;
    case 'nuevo': {
      const added = named.map((line) => (line.price === null ? line.name : `${line.name} (${money(line.price)})`));
      return total === 1 ? `Nuevo en la carta: ${added[0]}` : `${count(total)} nuevos en la carta: ${list(added, total)}`;
    }
    case 'carta':
      return `Ya tiene carta con precios: ${count(total)} ${total === 1 ? 'producto' : 'productos'}`;
    case 'minimo':
      return `Ahora desde ${money(first.price)}${each} en ${first.place}${first.warns ? ` (${WARNS})` : ''}. Lo más barato del último mes era ${money(first.before)}`;
    case 'lugar': {
      const places = named.map((line) => `${line.place} (${money(line.price)}${each}${line.warns ? `, ${WARNS}` : ''})`);
      const unnamed = warned - named.filter(({ warns }) => warns).length;
      const note = unnamed > 0 ? ` (${count(unnamed)} ${unnamed === 1 ? WARNS : 'avisan de gluten o trazas'})` : '';
      if (follow === 'busqueda')
        return total === 1 ? `Un lugar nuevo en los resultados: ${places[0]}` : `${count(total)} lugares nuevos en los resultados: ${list(places, total, note)}`;
      return total === 1 ? `Un lugar más lo vende: ${places[0]}` : `${count(total)} lugares más lo venden: ${list(places, total, note)}`;
    }
  }
}
