import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import type { Place, Vendor } from '../../lib/catalog';
import { normalize } from '../../lib/text';
import { ROOT } from '../taxonomy/common';

/** What was read (threads with names of people): git-ignored, never published. */
export const TOPS_CACHE = join(ROOT, '.cache', 'tops');

export interface ThreadComment {
  id: string;
  parent: string | null;
  author: string;
  score: number;
  /** YYYY-MM-DD. */
  at: string;
  text: string;
}

/** A conversation about food: a Reddit thread, a video with its comments, an article (no comments). */
export interface Thread {
  id: string;
  source: 'reddit' | 'youtube' | 'press';
  /** "r/uruguay", the channel or the publication. */
  channel: string;
  url: string;
  title: string;
  text: string;
  author: string;
  score: number;
  at: string;
  /** Comments the source says it has. */
  total: number;
  comments: ThreadComment[];
}

/** Reddit's credentials, next to the taxonomy's (all git-ignored). */
const file = join(ROOT, '.env.tops');
if (existsSync(file)) {
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    const match = /^([A-Z0-9_]+)=(.*)$/.exec(line);
    if (match) process.env[match[1]] ??= match[2];
  }
}

/** One person's opinion of one place for one food, as Claude read it (extract.ts). */
export interface RawVote {
  food: string;
  /** The place or brand as written there. */
  name: string;
  kind: 'local' | 'marca';
  product: string | null;
  stance: 'mejor' | 'bueno' | 'regular' | 'malo';
  where: string | null;
  /** Null: the post or the video itself. */
  comment: string | null;
  author: string;
  score: number;
  at: string;
}

export interface ThreadVotes extends Pick<Thread, 'id' | 'source' | 'channel' | 'url' | 'title' | 'at'> {
  /** Articles: who judged. */
  kind?: Article['kind'];
  /** Comments it had when it was read. */
  comments: number;
  votes: RawVote[];
}

export interface CatalogPlace extends Pick<Place, 'id' | 'name' | 'kind' | 'street' | 'rating' | 'ratingCount' | 'vendorIds' | 'closed' | 'instagram' | 'logo' | 'lat' | 'lng'> {
  city: string | null;
  /** Priced items of its own menu. */
  menuItems: number;
  /** Whether its own menu was looked for, and found. */
  menuSearch: 'found' | 'none' | null;
}

export type CatalogBranch = Pick<Vendor, 'id' | 'city' | 'rating' | 'ratingCount' | 'menuProducts' | 'logo' | 'lat' | 'lng' | 'deliveryMethods'> & { name: string };

export interface CatalogPlaces {
  places: CatalogPlace[];
  vendors: CatalogBranch[];
}

/** A line of a menu that is one of the foods ranked from the menus (read by catalog.ts). */
export interface MenuLine {
  name: string;
  /** The branch of the delivery app, or the place whose own menu it is on. */
  vendorId: string | null;
  placeId: string | null;
  /** The delivery app marks it as one of the most ordered there. */
  popular: boolean;
  /** Only in the foods by diet: its photo, for the ranking of dishes. */
  image?: string | null;
}

/** Who sells the foods ranked from the menus (menu-lines.json, written by catalog.ts). */
export interface MenuLines {
  lines: Record<string, MenuLine[]>;
  /** Per diet, the places that are about it: Google says so in their category. Their menu need not write it on every line. */
  about: Record<string, string[]>;
  /** Branches and places whose menu warns people with coeliac disease on some line (`warnsCoeliacs`). */
  warned: string[];
}

/** An article that names the best places (press.json, collected by hand and by search). */
export interface Article {
  url: string;
  publisher: string;
  title: string;
  at: string;
  kind: 'jury' | 'public_vote' | 'critic' | 'list' | 'forum';
  judges: string;
  picks: { food: string; place: string; product: string | null; where: string | null; position: number | null; stance: 'best' | 'good' | 'bad'; note: string }[];
}

const FROM_PRESS = { best: 'mejor', good: 'bueno', bad: 'malo' } as const;

/** Everything read so far: threads and videos by Claude, articles as they are. */
export function allVotes(): ThreadVotes[] {
  const dir = join(TOPS_CACHE, 'votes');
  const read = existsSync(dir)
    ? readdirSync(dir)
        .filter((file) => file.endsWith('.json'))
        .map((file) => JSON.parse(readFileSync(join(dir, file), 'utf8')) as ThreadVotes)
    : [];
  const pressFile = join(TOPS_CACHE, 'press.json');
  const articles = existsSync(pressFile) ? (JSON.parse(readFileSync(pressFile, 'utf8')) as Article[]) : [];
  const press = articles.map(({ url, publisher, title, at, kind, picks }): ThreadVotes => ({
    id: `press:${url}`,
    source: 'press',
    channel: publisher,
    url,
    title,
    at,
    kind,
    comments: 0,
    votes: picks.map(({ food, place, product, where, position, stance }) => ({
      food: food === 'restaurante' ? 'otra' : food,
      name: place,
      kind: food === 'alfajor' ? 'marca' : 'local',
      product,
      // In an ordered list only the first is "the best" of that jury.
      stance: stance === 'best' && position !== null && position > 1 ? 'bueno' : FROM_PRESS[stance],
      where,
      comment: null,
      author: publisher,
      score: 0,
      at,
    })),
  }));
  return [...read, ...press];
}

/** What a written name is (resolve.ts). Both lists empty: a place the catalog does not have, or a brand. */
export interface ResolvedName {
  name: string;
  status: 'local' | 'marca' | 'ninguno';
  placeIds: string[];
  vendorIds: string[];
  /** The written name is one of the brand's products ("Black", of Portezuelo). */
  line?: string;
}

const SWEET = new Set(['helado', 'alfajor', 'torta', 'bizcochos', 'cafe', 'tortas-fritas']);

/**
 * Under what a written name is decided. "García" is a steakhouse and an ice
 * cream shop: sweet and savoury are asked apart.
 */
export const nameId = ({ name, food }: Pick<RawVote, 'name' | 'food'>): string => `${normalize(name)}${SWEET.has(food) ? '|dulce' : ''}`;
