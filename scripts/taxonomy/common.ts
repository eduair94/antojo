import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { photoId, photoWords, type PhotoInsight } from '../../lib/photo-insight';

export const ROOT = process.cwd();
export const CACHE_DIR = join(ROOT, '.cache', 'taxonomy');
export const PRODUCTS_FILE = join(CACHE_DIR, 'products.json');
/** Committed: product key → classification. Grows; only new names are sent to the model. */
export const NAMES_FILE = join(ROOT, 'data', 'taxonomy', 'names.json');
/** Committed: canonical dish slug → one-sentence description. */
export const SUMMARIES_FILE = join(ROOT, 'data', 'taxonomy', 'summaries.json');
/** Committed: the dish index the site reads. */
export const DISHES_FILE = join(ROOT, 'data', 'taxonomy', 'dishes.json');
/** Hand fixes to the classifier, applied on every build (see Overrides in build-index.ts). */
export const OVERRIDES_FILE = join(ROOT, 'data', 'taxonomy', 'overrides.json');
/** Committed: dish name → the name it merges into (consolidate.ts). */
export const ALIASES_FILE = join(ROOT, 'data', 'taxonomy', 'aliases.json');
/** Committed: Claude's second look at each dish and at misgrouped product names (review.ts). */
export const REVIEWS_FILE = join(ROOT, 'data', 'taxonomy', 'reviews.json');
/** Committed: dish slug → its family and which variant of it it is (families.ts). */
export const FAMILIES_FILE = join(ROOT, 'data', 'taxonomy', 'families.json');
/** Committed: product key → the base dish it stays under, because its name says no variant (split.ts): not asked again. */
export const PLAIN_FILE = join(ROOT, 'data', 'taxonomy', 'plain.json');
/** Committed, read by the site: menu line → the diets it may be of without saying so (diet-asks.ts). */
export const DIET_ASKS_FILE = join(ROOT, 'data', 'taxonomy', 'diet-asks.json');
/** Committed, read by the site: photo id → what the model saw in it (photos.ts). */
export const PHOTOS_FILE = join(ROOT, 'data', 'taxonomy', 'photos.json');
/** Committed, read by the site: slug of a merged dish → slug of the dish it joined (301). */
export const REDIRECTS_FILE = join(ROOT, 'data', 'taxonomy', 'redirects.json');

export interface DumpedProduct {
  id: string;
  vendorId: string;
  city: string | null;
  name: string;
  description: string | null;
  section: string | null;
  price: number | null;
  image: string | null;
  /** Read from the restaurant's own menu, not from the delivery app (own-menus.ts). */
  ownMenu?: true;
  /** The place names it and nobody publishes its price: it never counts among the places that sell the dish. */
  unpriced?: true;
  /** A liquor store's: it counts only for what nobody else sells, like the rows of a dish's page (linesOffApp in lib/dish-places.ts). */
  shop?: true;
  /** Whether the place delivers, as the delivery app says; null or absent when no source does. */
  delivers?: boolean | null;
}

/** Loads KEY=VALUE lines from .env.local and .env.taxonomy (git-ignored) without overriding the environment. */
function loadEnvFiles() {
  for (const file of ['.env.local', '.env.taxonomy']) {
    const path = join(ROOT, file);
    if (!existsSync(path)) continue;
    for (const line of readFileSync(path, 'utf8').split(/\r?\n/)) {
      const match = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line);
      if (match && process.env[match[1]] === undefined) process.env[match[1]] = match[2].replace(/^(['"])(.*)\1$/, '$2');
    }
  }
}
loadEnvFiles();

export function env(name: string, fallback?: string): string {
  const value = process.env[name] ?? fallback;
  if (!value) throw new Error(`${name} is not set`);
  return value;
}

export function readJson<T>(path: string, fallback: T): T {
  return existsSync(path) ? (JSON.parse(readFileSync(path, 'utf8')) as T) : fallback;
}

/** The words of a product with what its photo shows, when it has been looked at: what the site reads for its diets (dietsOfLine). */
export function pictured(product: DumpedProduct, photos: Record<string, PhotoInsight>): DumpedProduct & { photo: string | null } {
  const id = product.image ? photoId(product.image) : null;
  return { ...product, photo: photoWords(id ? photos[id] : undefined) };
}

/** Stable JSON: sorted keys, so regenerated files diff cleanly. */
export function stableJson(value: Record<string, unknown>): string {
  const sorted = Object.fromEntries(
    Object.keys(value)
      .sort()
      .map((key) => [key, value[key]]),
  );
  return JSON.stringify(sorted, null, 1) + '\n';
}
