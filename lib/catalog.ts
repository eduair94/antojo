import 'server-only';
import { AsyncLocalStorage } from 'node:async_hooks';
import type { AdminProgress, HarvestStatus } from './admin/report';
import { REWRITE_AFTER_MS, sharedAnswerStore, storable } from './answer-store';
import { BUILD_REQUESTS_PER_WORKER } from './build-load';
import { http1Dispatcher, type Dispatcher } from './http1';
import { limitConcurrency } from './limit';
import { rememberPlaces } from './seen-places';
import { within } from './within';

/**
 * Server-side client for the Uruguay food catalog API.
 * The key never reaches the browser: this module is server-only and the
 * variables have no NEXT_PUBLIC_ prefix.
 */

export interface Product {
  id: string;
  name: string;
  description: string | null;
  section: string | null;
  price: number | null;
  originalPrice: number | null;
  discountPct: number | null;
  currency: string;
  available: boolean | null;
  hasOptions: boolean | null;
  mostOrdered: boolean | null;
  image: string | null;
  /** When the catalog first saw the line in this menu: it stays when the line leaves and comes back. */
  firstSeenAt?: string;
  observedAt: string;
  /** Pieces the line sells ("x6", "docena" → 6); null when the name does not say. */
  units?: number | null;
  /** price / (units ?? 1). */
  unitPrice?: number | null;
}

export interface Address {
  street?: string | null;
  locality?: string | null;
}

export interface Vendor {
  id: string;
  name: string | null;
  city: string | null;
  url: string | null;
  address: Address | null;
  lat: number | null;
  lng: number | null;
  distanceMeters: number | null;
  rating: number | null;
  ratingCount: number | null;
  deliveryMethods: string[];
  logo: string | null;
  menuObservedAt: string | null;
  menuProducts: number;
  /** What the app says it cooks ("Pizzas"); lists of branches have it, the branch of a product does not. */
  cuisines?: string[];
}

export interface OpeningHours {
  days: string[];
  opens: string | null;
  closes: string | null;
}

export interface VendorDetail extends Vendor {
  cuisines: string[];
  openingHours: OpeningHours[];
  reviews: { text: string; date: string | null }[];
  /** The same branch on Google Maps, when the catalog matched it (name and distance). */
  googlePlace?: PlaceDetail | null;
}

export type PlaceKind =
  'restaurant' | 'pizzeria' | 'burger' | 'sushi' | 'parrilla' | 'fast_food' | 'rotiseria' | 'takeaway' | 'cafe' | 'bakery' | 'ice_cream' | 'bar' | 'liquor_store';

/** A place to eat as Google Maps lists it, with or without a delivery-app branch. */
export interface Place {
  /** Google cid. */
  id: string;
  name: string;
  kind: PlaceKind;
  category: string | null;
  address: string | null;
  street: string | null;
  /** City slug. */
  city: string | null;
  cityName: string | null;
  department: string | null;
  lat: number;
  lng: number;
  distanceMeters: number | null;
  rating: number | null;
  ratingCount: number | null;
  priceRange: string | null;
  phone: string | null;
  website: string | null;
  instagram: string | null;
  /** Profile picture of its Instagram. */
  logo?: string | null;
  /** Catalog branches (with menus) that are this place. */
  vendorIds: string[];
  closed: 'permanent' | 'temporary' | null;
  /** Priced items read from the place's own menu (its website or its Instagram pictures; 0 when none). */
  menuItems?: number;
  /** When the menu was last looked for (website, Instagram, link pages) and whether it turned up; null before the first look. */
  menuSearch?: Pick<MenuResearch, 'status' | 'checkedAt' | 'incomplete'> | null;
}

/** Where a place's menu was looked for: one entry per page or account tried. */
export interface MenuResearchSource {
  kind: 'website' | 'google_menu' | 'menu_platform' | 'link_page' | 'pdf' | 'instagram' | 'facebook' | 'delivery_app' | 'other';
  url: string;
  /** menu: priced items read; no_menu: read, no prices; unreadable: could not be read; not_read: known but not read (Facebook). */
  outcome: 'menu' | 'no_menu' | 'unreadable' | 'not_read';
  items: number;
  /** How an Instagram account found by searching was confirmed as this place's own. */
  proof?: 'google' | 'phone' | 'website' | 'locality';
}

export interface MenuResearch {
  status: 'found' | 'none';
  checkedAt: string;
  sources: MenuResearchSource[];
  /** Instagram did not answer during the look: "none" is not a result yet, the place is looked at again. */
  incomplete?: boolean;
}

/** An item on a restaurant's own menu (its website or PDF), usually the dine-in price. */
export interface PlaceProduct {
  id: string;
  section: string | null;
  name: string;
  description: string | null;
  price: number;
  currency: 'UYU' | 'USD';
  units: number | null;
  unitPrice: number | null;
  /** The price was found written on the source page (false for scanned PDFs and menu photos, read with AI). */
  verified: boolean;
  /** The dish's own photo on the restaurant's site; show it with referrerPolicy="no-referrer" (checked that way). */
  image?: string | null;
  sourceUrl: string;
  seenAt: string;
  firstSeenAt: string;
  previousPrice: number | null;
}

/** One difference between two readings of a restaurant's own menu. */
export interface PlaceMenuChange {
  kind: 'price' | 'added' | 'removed';
  at: string;
  previousObservedAt: string | null;
  product: { id: string; name: string; section: string | null };
  currency: 'UYU' | 'USD';
  /** Null when the dish left the menu. */
  price: number | null;
  /** Null when the dish is new. */
  previousPrice: number | null;
  changePct: number | null;
}

export interface PlaceMenu {
  url: string | null;
  checkedAt: string | null;
  /** When the place published the pictures the menu was read from (Instagram only). */
  publishedAt?: string | null;
  items: PlaceProduct[];
  /** Newest first, the last 100. */
  changes?: PlaceMenuChange[];
}

export interface PlaceProductHit {
  product: PlaceProduct;
  place: Place | null;
  /** Places sharing this menu (a chain's site). */
  branches: number;
}

/** A dish a place names without saying what it costs, on its website, its Instagram or a menu without prices. */
export interface PlaceDish {
  id: string;
  name: string;
  section: string | null;
  description: string | null;
  /** `picture`: read from a photo of the menu by a model; `text`: written like that on the page. */
  readFrom: 'text' | 'picture';
  sourceUrl: string;
  /** When the place published it (an Instagram post); null for a website. */
  publishedAt: string | null;
  seenAt: string;
  firstSeenAt: string;
}

export interface PlaceDishHit {
  dish: PlaceDish;
  place: Place | null;
  /** Places that share the source (a chain's site). */
  branches: number;
}

export interface PlaceProductQuery extends Location {
  q?: string;
  match?: 'name' | 'menu' | 'full';
  exclude?: string[];
  placeIds?: string[];
  minPrice?: number;
  maxPrice?: number;
  sort?: 'price_asc' | 'price_desc' | 'unit_price_asc' | 'unit_price_desc' | 'distance';
  page?: number;
  limit?: number;
}

export interface PlaceLink {
  url: string;
  source: string;
}

export interface PlaceDetail extends Place {
  placeId: string | null;
  facebook: string | null;
  postalCode: string | null;
  reservations: PlaceLink[];
  orderOnline: PlaceLink[];
  menuUrl: string | null;
  /** Spanish day name → time ranges as Google writes them. */
  openingHours: Record<string, string[]> | null;
  description: string | null;
  services: string[];
  mapsUrl: string;
  firstSeenAt: string;
  lastSeenAt: string;
  /** Menu read from its own website or Instagram, in the order it lists it; null when it publishes none. */
  menu?: PlaceMenu | null;
  /** What it says it makes and does not price; its priced menu's dishes left out. */
  dishes?: PlaceDish[];
  /** Where its menu was looked for; null before the first look. */
  menuResearch?: MenuResearch | null;
  /** True when the catalog did not answer and only the place's row of the listing is known (lib/listed-places.ts): hours, services and menu are unread, not missing. */
  partial?: true;
  /** What it shows of itself on Instagram; null when it has no account or it was not read yet. */
  media?: PlaceMedia | null;
}

export interface PlaceMedia {
  /** The Instagram account. */
  url: string;
  bio: string | null;
  logo: string | null;
  /** Its best photos of food and premises, best first. */
  photos: { url: string; shows: 'food' | 'place'; alt: string; width: number; height: number; postUrl: string; takenAt: string }[];
  checkedAt: string;
}

/** Places to eat; only `kinds` also counts liquor stores. */
export interface PlaceFacets {
  total: number;
  onPedidosYa: number;
  kinds: { kind: PlaceKind; places: number }[];
  cities: { city: string; name: string; department: string | null; places: number }[];
}

export type PlaceSort = 'score' | 'rating' | 'reviews' | 'name' | 'distance';

export interface PlaceQuery extends Location {
  q?: string;
  department?: string;
  /** Without kinds, words or category the catalog answers places to eat, no liquor stores. */
  kinds?: PlaceKind[];
  /** Text of Google's category ("chino" finds "Restaurante chino"). */
  category?: string;
  /** false: only places without a delivery-app branch. */
  onApp?: boolean;
  minRating?: number;
  hasPhone?: boolean;
  /** true: only places whose own menu (website, Instagram) has prices; false: only places without one. */
  hasMenu?: boolean;
  sort?: PlaceSort;
  page?: number;
  limit?: number;
}

export interface ProductHit {
  product: Product;
  vendor: Vendor;
}

export interface PriceSummary {
  products: number;
  vendors: number;
  min: number | null;
  max: number | null;
  avg: number | null;
  median: number | null;
}

export interface PriceGroup extends PriceSummary {
  city?: string;
  vendor?: { id: string; name: string | null; city: string | null };
}

export interface PriceChange {
  kind: 'price' | 'added' | 'removed';
  at: string;
  previousObservedAt: string | null;
  product: { id: string; name: string };
  price: number | null;
  previousPrice: number | null;
  /** List price while an offer runs, after and before the change; null without an offer. */
  originalPrice?: number | null;
  previousOriginalPrice?: number | null;
  /** False for the rows before 2026-12-26: nobody can tell an offer from a new price. */
  discountKnown?: boolean;
  changePct: number | null;
  vendor: { id: string; name: string | null; city: string | null };
}

export interface City {
  city: string;
  vendors: number;
  vendorsWithMenu: number;
  products: number;
}

export interface Zone {
  id: string;
  name: string;
  kind: string;
  city: string;
  lat: number;
  lng: number;
}

export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
}

export interface ProductSearch extends Page<ProductHit> {
  stats?: PriceSummary;
}

export interface Location {
  city?: string;
  zone?: string;
  lat?: number;
  lng?: number;
  radiusKm?: number;
}

export type ProductSort = 'price_asc' | 'price_desc' | 'unit_price_asc' | 'unit_price_desc' | 'distance' | 'discount' | 'newest';

export interface ProductQuery extends Location {
  q?: string;
  match?: 'smart' | 'name' | 'all' | 'menu' | 'full';
  minPrice?: number;
  maxPrice?: number;
  onSale?: boolean;
  /** Pieces per line (1-100); a line that does not say counts as 1. */
  minUnits?: number;
  maxUnits?: number;
  /** Words that drop a product when its name contains them ("canela" for sushi rolls). */
  exclude?: string[];
  /** Only lines with a photo. */
  withImage?: boolean;
  vendorId?: string;
  perVendor?: number;
  sort?: ProductSort;
  page?: number;
  limit?: number;
}

export class CatalogError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'CatalogError';
  }
}

/** Seconds a catalog answer may be served from Next's data cache. Menus refresh weekly. */
const REVALIDATE_SECONDS = 60 * 30;

function config(): { base: string; key: string } {
  const base = process.env.CATALOG_API_URL ?? 'https://menuapi.digitalshopuy.com';
  const key = process.env.CATALOG_API_KEY;
  if (!key) throw new CatalogError(500, 'CATALOG_API_KEY is not set');
  return { base: base.replace(/\/+$/, ''), key };
}

type Params = Record<string, string | number | boolean | undefined>;

function locationParams(loc: Location): Params {
  return { city: loc.city, zone: loc.zone, lat: loc.lat, lng: loc.lng, radius_km: loc.radiusKm };
}

/** During `next build` every page fetches at once; waiting out a rate limit beats baking an error into a page. */
const BUILDING = process.env.NEXT_PHASE === 'phase-production-build';
const RETRIES = BUILDING ? 4 : 1;
const MAX_WAIT_SECONDS = BUILDING ? 60 : 2;
/**
 * Node's fetch talked HTTP/2 to the catalog, so one reset connection failed every
 * request riding on it (box13, 2026-12-19: bursts of 100-150 at once, and a
 * single retry 0.2 s later on the next connection often died too). Requests now
 * go over HTTP/1.1 (lib/http1.ts); dropped connections still get two more tries,
 * spread out, and at most MAX_IN_FLIGHT requests ride at once.
 */
const DROP_RETRIES = BUILDING ? 4 : 2;
const MAX_IN_FLIGHT = BUILDING ? BUILD_REQUESTS_PER_WORKER : 16;
/** A request that hangs gives its slot back after this long (and is not sent again). */
const TIMEOUT_MS = BUILDING ? 60_000 : 15_000;
const inFlight = limitConcurrency(MAX_IN_FLIGHT);
/** This many failed requests in a row, with no answer between them, and the catalog is down. */
const DOWN_AFTER = 5;
/** Failures farther apart than this are not one outage. */
const SAME_OUTAGE_MS = 60_000;
/** While it is down a page waits this long for a request: enough for Next's cache (a few ms) and for a catalog that is back (0.36 s). */
const DOWN_TIMEOUT_MS = 1_000;
/** While it is down, this long after the last one, a request keeps the whole deadline behind the page that made it: it tells when the catalog is back, also a slow one. */
const PROBE_EVERY_MS = 5_000;
/** Next's fetch does not say which answers are from its cache. The catalog's own take 0.36 s and up. */
const FROM_CATALOG_MS = 200;
/** What nobody is waiting for takes at most these of the slots, so pages always have the rest. */
const BACKGROUND_IN_FLIGHT = 6;
const inBackground = limitConcurrency(BACKGROUND_IN_FLIGHT);
const background = new AsyncLocalStorage<true>();

/**
 * Runs work of a job, not of a page: its catalog reads ask the catalog and wait
 * for today's answer, never a stored one, and leave most of the slots to the
 * visitors. A read that fails, fails. What they bring takes the place of the
 * stored answer to the same request, for the pages that make it too.
 */
export const catalogNow = <T>(work: () => Promise<T>): Promise<T> => background.run(true, work);
/** Out of a job for a moment: what it reads is also for the pages (kept in memory), or hardly ever changes. */
export const catalogAsPage = <T>(work: () => Promise<T>): Promise<T> => background.exit(work);

function retryable(status: number): boolean {
  return status === 429 || status === 502 || status === 503 || status === 504;
}

/**
 * Node's fetch rejects with a TypeError ("fetch failed", or "terminated" while
 * reading the body) when the socket drops, typically a pooled keep-alive
 * connection the far side already closed (ECONNRESET, "other side closed").
 * Every catalog call is a GET, so sending it again on a fresh connection is safe.
 */
function droppedConnection(error: unknown): boolean {
  return error instanceof TypeError;
}

/** Seconds before resending after a dropped connection: 0.5, 1.5, 4.5... plus pause()'s jitter. */
export function dropWait(attempt: number): number {
  return 0.5 * 3 ** attempt;
}

function pause(seconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, seconds * 1000 + Math.random() * 500));
}

/** Catalog requests go over HTTP/1.1 (see lib/http1.ts); built on first use, undefined = fetch's default. */
let dispatcher: Dispatcher | undefined | null = null;

/**
 * Whether the catalog answers, from every request of this process. With it down,
 * a search read several things one after the other, each to the deadline and
 * holding its slot, so even the searches in Next's cache queued (over 40 s,
 * 2026-12-31).
 */
const health = { failures: 0, failedAt: 0, answeredAt: 0, probing: false, probedAt: 0 };
const isDown = () => health.failures >= DOWN_AFTER;

/** The catalog itself answered something, be it that it has no such thing (404) or that we ask too much (429). */
function noteAnswer(): void {
  if (isDown()) console.warn('[catalog] it answers again');
  health.failures = 0;
  health.answeredAt = Date.now();
}

/** A request failed for good. One sent before the last answer says nothing of the catalog since, and while it is down only the probes count. */
function noteFailure(sentAt: number): void {
  if (isDown() || sentAt < health.answeredAt) return;
  const now = Date.now();
  health.failures = now - health.failedAt > SAME_OUTAGE_MS ? 1 : health.failures + 1;
  health.failedAt = now;
  if (!isDown()) return;
  health.probedAt = now;
  console.warn(`[catalog] down: ${DOWN_AFTER} requests in a row failed, pages wait ${DOWN_TIMEOUT_MS} ms for it until it answers`);
}

/** What a page's request is while the catalog is down: the probe when one is due, else a short one. */
function whileDown(): 'probe' | 'short' {
  if (health.probing || Date.now() - health.probedAt < PROBE_EVERY_MS) return 'short';
  health.probing = true;
  return 'probe';
}

/** One request with its body read, holding an in-flight slot until the body is in or the time runs out. */
function send(url: URL, key: string): Promise<{ response: Response; body: unknown }> {
  if (dispatcher === null) {
    dispatcher = http1Dispatcher();
    if (!dispatcher) console.warn('[catalog] no HTTP/1.1 agent on this Node; using fetch defaults');
  }
  const job = background.getStore() === true;
  const ask = async (timeout: number) => {
    const start = performance.now();
    const response = await fetch(url, {
      headers: { 'X-API-Key': key, Accept: 'application/json' },
      ...(job ? { cache: 'no-store' } : { next: { revalidate: REVALIDATE_SECONDS, tags: ['catalog'] } }),
      signal: AbortSignal.timeout(timeout),
      // Node's fetch option; Next's fetch passes it through untouched.
      ...(dispatcher ? { dispatcher } : {}),
    } as RequestInit);
    const fromCatalog = performance.now() - start >= FROM_CATALOG_MS;
    const body: unknown = response.ok ? await response.json() : await response.json().catch(() => null);
    if (fromCatalog && response.status < 500) noteAnswer();
    return { response, body, fromCatalog };
  };
  if (job) return inBackground(() => inFlight(() => ask(TIMEOUT_MS)));
  return new Promise((resolve, reject) => {
    void inFlight(async () => {
      // Decided with the slot in hand: what queued before the outage was noticed does not wait it out either.
      const mode = !BUILDING && isDown() ? whileDown() : 'whole';
      const asked = ask(mode === 'short' ? DOWN_TIMEOUT_MS : TIMEOUT_MS);
      asked.then(resolve, reject);
      if (mode !== 'probe') return void (await asked.catch(() => {}));
      // The page goes on after a moment; the probe keeps its slot until it knows.
      const late = setTimeout(reject, DOWN_TIMEOUT_MS, new DOMException('The catalog is down', 'TimeoutError'));
      const answer = await asked.catch(() => null);
      clearTimeout(late);
      health.probing = false;
      // An answer out of Next's cache proved nothing: the next request tries again.
      health.probedAt = answer && !answer.fromCatalog ? 0 : Date.now();
    });
  });
}

/** The catalog is down or too slow, as opposed to an answer it gave on purpose (400, 404). */
export function unavailable(error: unknown): boolean {
  if (error instanceof CatalogError) return error.status === 429 || error.status >= 500;
  return droppedConnection(error) || (error instanceof Error && error.name === 'TimeoutError');
}

function urlOf(path: string, params: Params, base: string): URL {
  const url = new URL(base + path);
  for (const [name, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') url.searchParams.set(name, String(value));
  }
  return url;
}

/** A stored answer this recent is shown without waiting for the catalog: menus are read again weekly. */
const RECENT_MS = 24 * 3_600_000;
/** Head start of the catalog over a recent stored answer: enough for Next's own cache (a few ms), not for a request (0.36 s and up). */
const RECENT_WAIT_MS = 50;
/** Over an older one: a normal request makes it, a catalog that hangs until the deadline does not. */
const OLD_WAIT_MS = 3_000;
/** After one of those waits runs out, the next reads show their stored answer at once: a page reads several, one after the other. */
const SLOW_FOR_MS = 30_000;
let slowUntil = 0;
/** Requests that may queue to refresh older answers. Under one round of slots, so a page with nothing stored waits for no more than that. */
const MAX_REFRESH_QUEUE = 8;

type Outcome<T> = { body: T } | { error: unknown };

/**
 * A catalog read. The last good answer to the same request (lib/answer-store.ts)
 * stands in when the catalog is slow or down, so the visitor does not wait for
 * it; the request goes on behind and its answer is there for the next render.
 * An answer a few hours old needs no request: crawlers open 150 pages a minute,
 * and asking again for each took a sixth more of the one thread that renders
 * them all (box13, 2026-12-25).
 * `publicPoint`: the coordinates are a place's own, not a visitor's, so the answer may be stored.
 */
async function get<T>(path: string, params: Params = {}, { publicPoint = false } = {}): Promise<T> {
  const { base, key } = config();
  const url = urlOf(path, params, base);
  const store = publicPoint || storable(url) ? sharedAnswerStore() : null;
  // A build waits for today's answers: its pages are the first ones everybody sees. So does a job (`catalogNow`).
  const age = BUILDING || background.getStore() ? null : ((await store?.age(url.href)) ?? null);
  const recent = age !== null && age <= RECENT_MS;
  // Requests are already queueing: one more to refresh an answer would only hold back the pages that have none.
  const enough = age !== null && (age < REWRITE_AFTER_MS || inFlight.waiting() > (recent ? 0 : MAX_REFRESH_QUEUE - 1));
  const kept = enough ? await store?.recall<T>(url.href) : null;
  if (kept) return kept.body;

  const job = background.getStore() === true;
  const asked = request<T>(path, url, key).then(
    (body): Outcome<T> => {
      void store?.keep(url.href, body, { always: job });
      return { body };
    },
    (error: unknown): Outcome<T> => ({ error }),
  );
  const patient = !recent && Date.now() >= slowUntil;
  const outcome = age === null ? await asked : await within(patient ? OLD_WAIT_MS : RECENT_WAIT_MS, asked, null);
  if (patient && !outcome) slowUntil = Date.now() + SLOW_FOR_MS;
  if (outcome && 'body' in outcome) return outcome.body;
  // A job compares today with yesterday: an older answer in place of a failure would be a wrong one.
  if (outcome && (job || !unavailable(outcome.error))) throw outcome.error;
  const last = await store?.recall<T>(url.href);
  if (!last) {
    const final = outcome ?? (await asked);
    if ('body' in final) return final.body;
    throw final.error;
  }
  // Said also when the visitor did not wait: these lines count how often the catalog fails.
  void asked.then((final) => {
    if ('error' in final) {
      const { error } = final;
      console.warn(`[catalog] last good answer (${Math.round(last.ageMs / 3_600_000)} h old) for ${path}: ${error instanceof Error ? error.message : error}`);
    }
  });
  return last.body;
}

/** One catalog request, and whether its failure says that the catalog is down. */
async function request<T>(path: string, url: URL, key: string): Promise<T> {
  const sentAt = Date.now();
  try {
    return await requestWithRetries<T>(path, url, key);
  } catch (error) {
    if (unavailable(error) && !(error instanceof CatalogError && error.status === 429)) noteFailure(sentAt);
    throw error;
  }
}

/** Sent again when the connection drops or the API asks to wait; not by a page while the catalog is down. */
async function requestWithRetries<T>(path: string, url: URL, key: string): Promise<T> {
  const mayRetry = () => BUILDING || background.getStore() === true || !isDown();
  for (let attempt = 0; ; attempt++) {
    let answer: { response: Response; body: unknown };
    try {
      answer = await send(url, key);
    } catch (error) {
      if (!droppedConnection(error) || attempt >= DROP_RETRIES || !mayRetry()) throw error;
      await pause(dropWait(attempt));
      continue;
    }
    const { response } = answer;
    if (response.ok) return answer.body as T;
    if (retryable(response.status) && attempt < RETRIES && mayRetry()) {
      const advised = Number(response.headers.get('retry-after'));
      await pause(Math.min(Number.isFinite(advised) && advised > 0 ? advised : 2 ** attempt, MAX_WAIT_SECONDS));
      continue;
    }
    const body = answer.body as { error?: string | { code?: string; message?: string } } | null;
    const detail = typeof body?.error === 'string' ? body.error : (body?.error?.message ?? body?.error?.code);
    throw new CatalogError(response.status, `Catalog API ${response.status} on ${path}${detail ? `: ${detail}` : ''}`);
  }
}

/** Filters shared by the product search and its statistics, so both count the same rows. */
function productFilters(query: ProductQuery): Params {
  return {
    ...locationParams(query),
    q: query.q,
    match: query.match,
    min_price: query.minPrice,
    max_price: query.maxPrice,
    on_sale: query.onSale,
    min_units: query.minUnits,
    max_units: query.maxUnits,
    exclude: query.exclude?.length ? query.exclude.slice(0, 20).join(',') : undefined,
    with_image: query.withImage,
  };
}

/**
 * The catalog answers 404 to a city without a single delivery-app branch
 * (Artigas, Atlántida). A search there found nothing; it did not fail.
 */
async function noneInUnknownCity<T>(answer: Promise<T>, none: T): Promise<T> {
  try {
    return await answer;
  } catch (error) {
    if (error instanceof CatalogError && error.status === 404 && error.message.includes('Unknown city')) return none;
    throw error;
  }
}

export function searchProducts(query: ProductQuery): Promise<ProductSearch> {
  const answer = get<ProductSearch>('/v1/products', {
    ...productFilters(query),
    vendor_id: query.vendorId,
    per_vendor: query.perVendor,
    sort: query.sort,
    page: query.page,
    limit: query.limit,
  });
  return noneInUnknownCity(answer, { items: [], total: 0, page: query.page ?? 1, limit: query.limit ?? 0 });
}

export function priceStats(query: ProductQuery, groupBy: 'none' | 'city' | 'vendor' = 'none'): Promise<{ overall: PriceSummary; groups: PriceGroup[] }> {
  const answer = get<{ overall: PriceSummary; groups: PriceGroup[] }>('/v1/products/stats', {
    ...productFilters(query),
    group_by: groupBy,
  });
  return noneInUnknownCity(answer, { overall: { products: 0, vendors: 0, min: null, max: null, avg: null, median: null }, groups: [] });
}

/** Branches of the delivery app whose menu the catalog holds, by name; `q` leaves those with these words in their name. */
export function vendorsWithMenu(query: { q?: string; page?: number; limit?: number } = {}): Promise<Page<Vendor>> {
  return get('/v1/vendors', { has_menu: true, q: query.q, sort: 'name', page: query.page, limit: query.limit });
}

export function vendor(id: string): Promise<VendorDetail> {
  return get(`/v1/vendors/${encodeURIComponent(id)}`);
}

export function priceChanges(params: {
  city?: string;
  kind?: PriceChange['kind'];
  minChangePct?: number;
  sort?: 'newest' | 'increase' | 'decrease';
  limit?: number;
  page?: number;
}): Promise<Page<PriceChange>> {
  return get('/v1/price-changes', {
    city: params.city,
    kind: params.kind,
    min_change_pct: params.minChangePct,
    sort: params.sort,
    limit: params.limit,
    page: params.page,
  });
}

export function cities(): Promise<{ items: City[] }> {
  return get('/v1/cities');
}

export function zones(city?: string): Promise<{ items: Zone[] }> {
  return get('/v1/zones', { city });
}

/** A menu page has no total: the API reports page and limit only. */
export interface MenuPage {
  items: Product[];
  page: number;
  limit: number;
  observedAt: string | null;
}

export function vendorMenu(id: string, params: { q?: string; limit?: number; page?: number } = {}): Promise<MenuPage> {
  return get(`/v1/vendors/${encodeURIComponent(id)}/menu`, { q: params.q, limit: params.limit, page: params.page });
}

export function vendorPriceChanges(id: string, params: { kind?: PriceChange['kind']; limit?: number } = {}): Promise<Page<PriceChange>> {
  return get(`/v1/vendors/${encodeURIComponent(id)}/price-changes`, { kind: params.kind, limit: params.limit });
}

export interface Overview {
  vendors: number;
  vendorsWithMenu: number;
  products: number;
  priceChanges: number;
  lastMenuObservedAt: string | null;
}

export function overview(): Promise<Overview> {
  return get('/v1/stats');
}

export interface CityCoverage {
  city: string;
  name: string;
  /** Branch pages the delivery app lists in the city. */
  pages: number;
  /** Pages read at least once. */
  visited: number;
  withMenu: number;
}

/** How far the menu harvest has got, per city (the API's public /status.json). */
export interface Coverage {
  generatedAt: string;
  coverage: { pages: number; visited: number; withMenu: number; cities: CityCoverage[] };
}

export function coverage(): Promise<Coverage> {
  return get('/status.json');
}

function placeParams(query: PlaceQuery): Params {
  return {
    ...locationParams(query),
    q: query.q,
    department: query.department,
    kind: query.kinds?.length ? query.kinds.join(',') : undefined,
    category: query.category,
    on_pedidosya: query.onApp,
    min_rating: query.minRating,
    has_phone: query.hasPhone,
    has_menu: query.hasMenu,
    sort: query.sort,
    page: query.page,
    limit: query.limit,
  };
}

/** Keeps the rows of a list that pages link to: each stands in for its place's own page when the catalog hangs (lib/listed-places.ts). */
function remembered(page: Page<Place>): Page<Place> {
  rememberPlaces(page.items);
  return page;
}

export async function searchPlaces(query: PlaceQuery): Promise<Page<Place>> {
  const page = await get<Page<Place>>('/v1/places', placeParams(query));
  // The whole listing by name is the sitemap's: it is on disk, and its 15,000 rows would push out the ones that are not.
  return query.sort === 'name' ? page : remembered(page);
}

/** Places within 1 km of a place, nearest first. The point is the place's own, so unlike a visitor's search the answer is stored. */
export async function placesAround({ lat, lng }: Pick<Place, 'lat' | 'lng'>, limit: number): Promise<Page<Place>> {
  return remembered(await get<Page<Place>>('/v1/places', placeParams({ lat, lng, radiusKm: 1, sort: 'distance', limit }), { publicPoint: true }));
}

/** The last good answer to a places search, read from disk without asking the catalog; null when there is none. */
export async function storedPlaces(query: PlaceQuery): Promise<Page<Place> | null> {
  const store = sharedAnswerStore();
  if (!store) return null;
  const last = await store.recall<Page<Place>>(urlOf('/v1/places', placeParams(query), config().base).href);
  return last?.body ?? null;
}

/** Places that name a dish and whose price nobody published, the nearest first when there is a point. */
export function searchPlaceDishes(query: Location & { q: string; exclude?: string[]; limit?: number }): Promise<Page<PlaceDishHit>> {
  return get('/v1/place-dishes', {
    ...locationParams(query),
    q: query.q,
    match: 'name',
    exclude: query.exclude?.length ? query.exclude.slice(0, 20).join(',') : undefined,
    limit: query.limit,
  });
}

/** Dishes on restaurants' own menus (places mostly off the delivery apps). */
export function searchPlaceProducts(query: PlaceProductQuery): Promise<Page<PlaceProductHit>> {
  return get('/v1/place-products', {
    ...locationParams(query),
    q: query.q,
    match: query.match,
    exclude: query.exclude?.length ? query.exclude.slice(0, 20).join(',') : undefined,
    place_id: query.placeIds?.length ? query.placeIds.join(',') : undefined,
    min_price: query.minPrice,
    max_price: query.maxPrice,
    sort: query.sort,
    page: query.page,
    limit: query.limit,
  });
}

export function place(id: string): Promise<PlaceDetail> {
  return get(`/v1/places/${encodeURIComponent(id)}`);
}

/** The owner's report behind /admin: how far places and menus have come, and what the watcher of the sources saw. Only this site's key may read it. */
export const adminProgress = (): Promise<AdminProgress> => get('/v1/admin/progress');
/** The open report of the delivery app's harvester. */
export const harvestStatus = (): Promise<HarvestStatus> => get('/status.json');

export function placeFacets(params: { city?: string; department?: string; onApp?: boolean } = {}): Promise<PlaceFacets> {
  return get('/v1/places/facets', { city: params.city, department: params.department, on_pedidosya: params.onApp });
}

/** A whole menu, page by page (the API serves at most 200 items a page). Stops at `maxItems`. */
export async function fullMenu(id: string, maxItems = 800): Promise<MenuPage> {
  const PAGE = 200;
  const first = await vendorMenu(id, { limit: PAGE, page: 1 });
  const items = [...first.items];
  let last = first.items.length;
  for (let page = 2; last === PAGE && items.length < maxItems; page++) {
    const next = await vendorMenu(id, { limit: PAGE, page });
    last = next.items.length;
    items.push(...next.items);
  }
  return { ...first, items };
}
