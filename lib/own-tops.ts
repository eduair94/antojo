import { parseItems, parsePending, resolveItems, storedTime, type SavedBook, type SavedItem } from './saved-list';
import { slugify } from './text';

/**
 * The tops people make: a title and places or dishes in order. They are
 * private (this browser, and the account) until the person shares one: then a
 * copy goes to a public document, whose page is /tops/compartido/<address>.
 * Pure, tested in tests/own-tops.test.ts. firestore.rules enforces the same
 * numbers.
 *
 * What a stranger wrote is never trusted: `parseSharedTop` reads the public
 * copy as if anybody could have written anything in it, because whoever owns
 * an account can write to the database without this site's forms.
 */

/** One thing of a top: a place, a dish or, without a page here, a brand. */
export interface TopPick {
  name: string;
  /** Its page on this site. */
  href?: string;
  /** Where it is, or what it is. */
  detail?: string;
  image?: string;
  note?: string;
}

/** The public copy, as the account remembers it. */
export interface SharedMark {
  /** Which of the account's public documents holds it (0 to MAX_SHARED - 1). */
  slot: number;
  /** The name it is signed with. */
  author: string;
  /** `savedAt` of the version that was published: another one means unpublished changes. */
  version: number;
}

export interface OwnTop extends SavedItem {
  title: string;
  intro?: string;
  entries: TopPick[];
  shared?: SharedMark;
}

export type OwnTopBook = SavedBook<OwnTop>;

/** Tops a person can make. Two devices that meet for the first time may bring this many each: the account takes both. */
export const MAX_OWN_TOPS = 30;
export const STORED_TOPS = MAX_OWN_TOPS * 2;
export const MAX_ENTRIES = 20;
export const MAX_SHARED = 10;
/** With one entry there is nothing to rank. */
export const MIN_SHARED_ENTRIES = 2;
/** What a top started from a ranking of the site begins with: short enough to put in order. */
export const STARTING_ENTRIES = 10;
export const TOP_TEXT = { title: 80, intro: 280, note: 160, author: 40, name: 120, detail: 120 } as const;

/* ---------- Text ---------- */

/** Characters that draw nothing, or turn the text around them the other way. */
const INVISIBLE = /[\u0000-\u001f\u007f-\u009f\u00ad\u061c\u180e\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff\ufff9-\ufffb]/g;

/** One line of plain text, cut without splitting an emoji. */
export function cleanText(value: unknown, max: number): string {
  if (typeof value !== 'string') return '';
  const text = value
    .slice(0, max * 4)
    .replace(INVISIBLE, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  let out = '';
  for (const letter of text) {
    if (out.length + letter.length > max) break;
    out += letter;
  }
  return out.trim();
}

/** Web addresses, emails and Uruguayan phones: a shared top is an opinion, not a noticeboard. */
const CONTACT = new RegExp(
  [
    String.raw`(?:https?:|www\.)\S*`,
    String.raw`[^\s@]+@[^\s@]+\.[^\s@]+`,
    String.raw`\b[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:com|net|org|uy|ar|br|info|app|xyz|site|online|shop|store|link)\b(?:/\S*)?`,
    // Short endings read like a sentence without a space ("rico.me gustó"): only with a path.
    String.raw`\b[a-z0-9-]+\.(?:me|co|io|tv|ly|gg|cc|to)/\S*`,
    String.raw`(?:\+?598[\s.-]*)?\b(?:0?9\d[\s.-]?\d{3}[\s.-]?\d{3}|[24]\d{3} ?\d{4})\b`,
  ].join('|'),
  'gi',
);

export const hasContact = (text: string): boolean => text.search(CONTACT) >= 0;
const withoutContacts = (text: string): string => text.replace(CONTACT, '…');

/* ---------- Entries ---------- */

/** Pages an entry may link to: a branch, a place, a dish or a drink of this site. */
const PAGE = /^\/(?:local\/\d{1,20}|(?:restaurante|plato|bebida)\/[a-z0-9-]{1,160})$/;
const OWN_PICTURE = /^\/(?:platos|ilustraciones)\/[\w-]{1,120}\.webp$/;
/** Where the catalog's logos and photos live. No other host: a picture of a stranger's server would see who looks. */
const PICTURE_HOSTS = new Set(['pedidosya.dhmedia.io', 'menuapi.digitalshopuy.com']);

function pagePath(value: unknown): string | undefined {
  const path = typeof value === 'string' ? value.split(/[?#]/)[0] : '';
  return PAGE.test(path) ? path : undefined;
}

function picture(value: unknown): string | undefined {
  if (typeof value !== 'string' || value.length > 400) return undefined;
  if (OWN_PICTURE.test(value)) return value;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && PICTURE_HOSTS.has(url.host) && !url.username ? url.href : undefined;
  } catch {
    return undefined;
  }
}

/** An entry from storage or from a page; null without a name. */
export function toPick(value: unknown): TopPick | null {
  if (!value || typeof value !== 'object') return null;
  const raw = value as Record<string, unknown>;
  const name = cleanText(raw.name, TOP_TEXT.name);
  if (!name) return null;
  const href = pagePath(raw.href);
  const detail = cleanText(raw.detail, TOP_TEXT.detail);
  const image = picture(raw.image);
  const note = cleanText(raw.note, TOP_TEXT.note);
  return { name, ...(href ? { href } : {}), ...(detail ? { detail } : {}), ...(image ? { image } : {}), ...(note ? { note } : {}) };
}

/** What makes two entries the same thing: its page or, for a brand, its name. */
export const pickKey = (pick: Pick<TopPick, 'name' | 'href'>): string => pick.href ?? `marca:${slugify(pick.name)}`;

function toPicks(value: unknown): TopPick[] {
  const byKey = new Map<string, TopPick>();
  for (const row of Array.isArray(value) ? value : []) {
    const pick = toPick(row);
    if (pick && !byKey.has(pickKey(pick))) byKey.set(pickKey(pick), pick);
    if (byKey.size === MAX_ENTRIES) break;
  }
  return [...byKey.values()];
}

/** The entries with one more at the end; the same ones when it is there already or there is no room. */
export function addPick(entries: TopPick[], pick: TopPick): TopPick[] {
  if (entries.length >= MAX_ENTRIES || entries.some((entry) => pickKey(entry) === pickKey(pick))) return entries;
  return [...entries, pick];
}

/** One entry to another position (both from 0), the rest closing ranks. */
export function movePick(entries: TopPick[], from: number, to: number): TopPick[] {
  const target = Math.min(Math.max(to, 0), entries.length - 1);
  if (from === target || !entries[from]) return entries;
  const next = entries.filter((_, index) => index !== from);
  next.splice(target, 0, entries[from]);
  return next;
}

/* ---------- Tops ---------- */

const ID = /^[a-z0-9]{10}$/;
const ALPHABET = 'abcdefghijkmnpqrstuvwxyz23456789';

/** A new top's id. It ends up in the public address, so it cannot be guessed. */
export function topId(random: Uint8Array): string {
  if (random.length < 10) throw new RangeError('topId needs 10 random bytes');
  return Array.from(random.slice(0, 10), (byte) => ALPHABET[byte % ALPHABET.length]).join('');
}

function toMark(value: unknown): SharedMark | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const raw = value as Record<string, unknown>;
  const slot = Number(raw.slot);
  if (!Number.isInteger(slot) || slot < 0 || slot >= MAX_SHARED) return undefined;
  return { slot, author: cleanText(raw.author, TOP_TEXT.author), version: storedTime(raw.version) };
}

export function toOwnTop(value: unknown): OwnTop | null {
  if (!value || typeof value !== 'object') return null;
  const raw = value as Record<string, unknown>;
  if (typeof raw.id !== 'string' || !ID.test(raw.id)) return null;
  const intro = cleanText(raw.intro, TOP_TEXT.intro);
  const shared = toMark(raw.shared);
  return {
    id: raw.id,
    title: cleanText(raw.title, TOP_TEXT.title),
    ...(intro ? { intro } : {}),
    entries: toPicks(raw.entries),
    ...(shared ? { shared } : {}),
    savedAt: storedTime(raw.savedAt),
  };
}

export function parseOwnTopBook(value: unknown): OwnTopBook {
  const raw = (value ?? {}) as Record<string, unknown>;
  return { items: parseItems(raw.items, toOwnTop, STORED_TOPS), pending: parsePending(raw.pending) };
}

export const OWN_TOPS_PATH = '/mis-tops';
/** Where a top is edited. */
export const ownTopPath = (id: string): string => `${OWN_TOPS_PATH}?top=${id}`;

/** What a top without a title is called in the lists. */
export const topTitle = (top: Pick<OwnTop, 'title'>): string => top.title.trim() || 'Mi top sin título';

/**
 * Whether a top is shared is only ever changed together with its public copy,
 * in the account: so that part always comes from there, also over a change made
 * here. The rest follows the rule of every saved list.
 */
export function resolveOwnTops(local: OwnTopBook, account: readonly OwnTop[], max: number): OwnTop[] {
  const marks = new Map(account.map((top) => [top.id, top.shared]));
  return resolveItems(local, account, max).map((top) => {
    const shared = marks.get(top.id);
    if (top.shared === shared) return top;
    const { shared: _, ...rest } = top;
    return shared ? { ...rest, shared } : rest;
  });
}

/* ---------- Sharing ---------- */

/** The public documents of the account that no top uses, in order. */
export function freeSlots(tops: readonly OwnTop[]): number[] {
  const taken = new Set(tops.flatMap(({ shared }) => (shared ? [shared.slot] : [])));
  return Array.from({ length: MAX_SHARED }, (_, slot) => slot).filter((slot) => !taken.has(slot));
}

/**
 * Id of one of an account's public documents. It is the hash of the account and
 * the slot, so firestore.rules can tell whose it is, and that there are no more
 * than MAX_SHARED, without the account's id being anywhere public.
 */
export async function slotId(uid: string, slot: number): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${uid}:${slot}`));
  return Array.from(new Uint8Array(digest).slice(0, 10), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

/** Address of a shared top: its document and its own id, so a slot used again for another top never answers at the old link. */
export const sharedAddress = (slot: string, id: string): string => `${slot}-${id}`;
export const SHARED_TOPS_PATH = '/tops/compartido/';
export const sharedPath = (address: string): string => `${SHARED_TOPS_PATH}${address}`;

export function parseSharedAddress(address: string): { document: string; id: string } | null {
  const match = /^([0-9a-f]{20})-([a-z0-9]{10})$/.exec(address);
  return match ? { document: match[1], id: match[2] } : null;
}

/** What has to change before sharing, or null. */
export function shareProblem(top: OwnTop, author: string): string | null {
  if (!top.title.trim()) return 'Ponele un título a tu top.';
  if (top.entries.length < MIN_SHARED_ENTRIES) return `Agregá al menos ${MIN_SHARED_ENTRIES} puestos.`;
  const texts = [top.title, top.intro ?? '', author, ...top.entries.map(({ note }) => note ?? '')];
  return texts.some(hasContact) ? 'Sacá los enlaces, correos y teléfonos de los textos: en un top compartido no van.' : null;
}

/** The public copy: nothing of the account but the name the person chose. */
export function toPublic(top: OwnTop, slot: number, author: string) {
  return {
    slot,
    key: top.id,
    author: cleanText(author, TOP_TEXT.author),
    title: cleanText(top.title, TOP_TEXT.title),
    intro: cleanText(top.intro, TOP_TEXT.intro),
    entries: toPicks(top.entries),
  };
}

export interface SharedTop {
  address: string;
  title: string;
  author: string | null;
  intro: string | null;
  entries: TopPick[];
  /** Milliseconds since the epoch. */
  updatedAt: number;
}

/** The public copy as the page shows it, whatever was written there; null when it is not the top of that address. */
export function parseSharedTop(address: string, value: unknown): SharedTop | null {
  const at = parseSharedAddress(address);
  if (!at || !value || typeof value !== 'object') return null;
  const raw = value as Record<string, unknown>;
  if (raw.key !== at.id || raw.hidden === true) return null;
  const say = (text: unknown, max: number) => withoutContacts(cleanText(text, max));
  const title = say(raw.title, TOP_TEXT.title);
  const entries = toPicks(raw.entries).map((pick) => ({
    ...pick,
    name: withoutContacts(pick.name),
    ...(pick.detail ? { detail: withoutContacts(pick.detail) } : {}),
    ...(pick.note ? { note: withoutContacts(pick.note) } : {}),
  }));
  if (!title || entries.length === 0) return null;
  const updatedAt = typeof raw.updatedAt === 'string' ? Date.parse(raw.updatedAt) : Number.NaN;
  return {
    address,
    title,
    author: say(raw.author, TOP_TEXT.author) || null,
    intro: say(raw.intro, TOP_TEXT.intro) || null,
    entries,
    updatedAt: Number.isFinite(updatedAt) ? updatedAt : 0,
  };
}

/** Who signs it, in a sentence. */
export const signedBy = (author: string | null): string => (author ? `El top de ${author}` : 'El top de alguien de Antojo');
