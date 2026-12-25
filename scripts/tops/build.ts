/**
 * Counts every opinion and writes data/tops/tops.json: two ranked lists per
 * food, what people say and every source (broad.ts). Run after extract.ts and resolve.ts; it only pays Claude for the
 * sentence about each place, and only when its opinions changed.
 *
 *   npx tsx scripts/tops/build.ts [--no-why] [--only-menus | --foods bizcochos,shawarma]
 *
 * --only-menus counts the foods ranked from the menus (carta.ts) and leaves the other lists as they are.
 * --foods counts those foods and leaves the rest: for a correction in overrides.ts, or a new one.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { placePath } from '../../lib/places';
import { TOP_TIER_ORDER, type BroadList, type TopEntry, type TopLink, type TopList, type TopSource, type TopsData } from '../../lib/tops/schema';
import { slugify } from '../../lib/text';
import { ROOT } from '../taxonomy/common';
import {
  TOPS_CACHE,
  allVotes,
  nameId,
  type CatalogBranch,
  type CatalogPlace,
  type CatalogPlaces,
  type MenuLine,
  type RawVote,
  type ResolvedName,
  type Thread,
  type ThreadVotes,
} from './common';
import { MIN_REVIEWS, pooled, rankBroad, type Candidate } from './broad';
import { onMenu, rankCarta, sellers, whereSold, type Seller } from './carta';
import { entities, withoutNamesakes, type Entity } from './entities';
import { FOOD_SEARCHES, MENU_FOODS, type MenuFood } from './foods';
import { points } from './points';
import { products } from './products';
import { onePerPerson, rank, tally, type Opinion, type Tally } from './rank';
import { NOT_RANKED, OVERRIDES } from './overrides';
import { PACKAGED, isSpecialist, unnamedSpecialists } from './specialists';
import { describe, type Described, type Quote } from './why';

const OUT = join(ROOT, 'data', 'tops', 'tops.json');
/** A shorter list, or one out of fewer opinions, says nothing: the food has no page. */
const MIN_ENTRIES = 5;
const MIN_OPINIONS = 75;
const MAX_ENTRIES = 60;
/** Hundreds of places sell a carrot cake: further down a ranking from the menus they are all alike. */
const MAX_FROM_MENUS = 30;
const LINKS = { entry: 4, list: 12 };
/** Foods that are also bought packaged. In the others a brand is not a place to eat. */
const BRAND_FOODS = new Set(['alfajor', 'helado', 'choripan', 'pancho']);
/** Titles we do not print; their opinions count the same. */
const RUDE = /mierd|\bput[ao]s?\b|\bpija|\bconcha\b|\bculo|pelotud|\bforros?\b/i;
const DELETED = new Set(['[deleted]', '[removed]', 'undefined', '']);

type Vote = RawVote & { thread: ThreadVotes; entity: Entity };

const json = <T>(file: string): T => JSON.parse(readFileSync(file, 'utf8')) as T;
const today = new Date().toISOString().slice(0, 10);

const link = ({ title, url, channel, source, at }: ThreadVotes): TopLink => ({ title, url, channel, source, at });

const countBy = <T, K>(items: readonly T[], key: (item: T) => K): Map<K, number> => {
  const counts = new Map<K, number>();
  for (const item of items) counts.set(key(item), (counts.get(key(item)) ?? 0) + 1);
  return counts;
};
const byCount = <K>(counts: Map<K, number>) => [...counts].sort((a, b) => b[1] - a[1]);

/** Someone who deleted the account is one person per comment. */
const person = ({ author, comment, thread }: Vote) => (DELETED.has(author) ? `${thread.id}#${comment}` : author);

const opinion = (vote: Vote): Opinion => ({
  entity: vote.entity.id,
  person: person(vote),
  stance: vote.stance,
  source: vote.thread.source,
  press: vote.thread.kind,
  score: vote.score,
  at: vote.at,
});

/** The threads that say most about it, the newest first among equals. */
function links(votes: readonly Vote[], limit: number): TopLink[] {
  return [...countBy(votes, (vote) => vote.thread)]
    .filter(([{ title }]) => !RUDE.test(title))
    .sort((a, b) => b[1] - a[1] || b[0].at.localeCompare(a[0].at))
    .slice(0, limit)
    .map(([thread]) => link(thread));
}

/** What they praise there. */
const praised = (votes: readonly Vote[]) =>
  votes.flatMap((vote) => (vote.product && (vote.stance === 'mejor' || vote.stance === 'bueno') ? [{ product: vote.product, person: person(vote) }] : []));

/** Two businesses of a list may be called the same: their anchors may not. */
function uniqueSlugs(entries: TopEntry[]): TopEntry[] {
  const used = new Set<string>();
  for (const entry of entries) {
    while (used.has(entry.slug)) entry.slug += '-2';
    used.add(entry.slug);
  }
  return entries;
}

const tiersText = (entries: readonly TopEntry[]) =>
  TOP_TIER_ORDER.map(
    (tier) =>
      `${tier}: ${entries
        .filter((entry) => entry.tier === tier)
        .map((entry) => `${entry.name} ${entry.index}/${entry.people}-${entry.against}${entry.reviews ? ` (${entry.reviews.rating}, ${entry.reviews.count})` : ''}`)
        .join(', ')}`,
  ).join('\n  ');

const threadCache = new Map<string, Map<string, string>>();
/** The words of an opinion, for Claude to sum up. Never published. */
function words({ thread, comment }: Vote): string {
  if (thread.source === 'press') return '';
  let texts = threadCache.get(thread.id);
  if (!texts) {
    const [source, id] = [thread.source, thread.id.slice(thread.id.indexOf(':') + 1)];
    const full = json<Thread>(join(TOPS_CACHE, source, `${id}.json`));
    texts = new Map(full.comments.map(({ id: key, text }) => [key, text]));
    texts.set('', full.text);
    threadCache.set(thread.id, texts);
  }
  return texts.get(comment ?? '') ?? '';
}

function quotes(votes: readonly Vote[]): Quote[] {
  return [...votes]
    .filter((vote) => words(vote).length > 25)
    .sort((a, b) => b.score - a.score || b.at.localeCompare(a.at))
    .slice(0, 25)
    .map((vote) => ({ stance: vote.stance, at: vote.at.slice(0, 4), text: words(vote).slice(0, 500) }));
}

/** The page of a business: its best known place with a menu, else its delivery branch, else its place. */
function page(places: readonly CatalogPlace[], branches: readonly CatalogBranch[]): string | null {
  const place = places.find((item) => !item.closed && (item.vendorIds.length > 0 || item.menuItems > 0)) ?? (branches.length ? undefined : places[0]);
  return place ? placePath(place) : branches.length ? `/local/${branches[0].id}` : null;
}

/** The foods of --foods, or null for all of them. An unknown one stops the run: it would drop nothing and say nothing. */
function foodsAsked(argv: readonly string[]): string[] | null {
  const at = argv.indexOf('--foods');
  if (at < 0) return null;
  const foods = (argv[at + 1] ?? '').split(',').filter(Boolean);
  const known = [...FOOD_SEARCHES, ...MENU_FOODS].map(({ slug }) => slug);
  const unknown = foods.filter((food) => !known.includes(food));
  if (foods.length === 0 || unknown.length > 0) throw new Error(`--foods: ${unknown.join(', ') || 'none given'}. Use ${known.join(', ')}`);
  return foods;
}

async function main() {
  const names = { ...json<Record<string, ResolvedName>>(join(TOPS_CACHE, 'names.json')), ...OVERRIDES };
  const catalog = json<CatalogPlaces>(join(TOPS_CACHE, 'places.json'));
  const places = new Map(catalog.places.map((place) => [place.id, place]));
  const branches = new Map(catalog.vendors.map((branch) => [branch.id, branch]));
  const threads = allVotes();

  const everyone = new Map<string, Set<string>>();
  for (const { votes } of threads) {
    for (const vote of votes) {
      const key = nameId(vote);
      everyone.set(key, (everyone.get(key) ?? new Set()).add(vote.author));
    }
  }
  const business = entities(names, (key) => everyone.get(key)?.size ?? 0);
  const votes: Vote[] = threads.flatMap((thread) =>
    thread.votes.flatMap((vote) => {
      const entity = business.get(nameId(vote));
      return entity ? [{ ...vote, product: names[nameId(vote)]?.line ?? vote.product, thread, entity }] : [];
    }),
  );
  console.log(`${threads.length} threads and articles, ${votes.length} opinions about ${new Set(business.values()).size} businesses`);

  // A place to eat is ranked while people can go: listed by Google Maps or the delivery app, and open.
  const state = (entity: Entity): 'open' | 'closed' | 'unknown' => {
    if (entity.kind === 'marca' || entity.vendorIds.some((id) => branches.has(id))) return 'open';
    const known = entity.placeIds.flatMap((id) => places.get(id) ?? []);
    if (known.length === 0) return 'unknown';
    return known.every((place) => place.closed === 'permanent') ? 'closed' : 'open';
  };

  /** Its places in the catalog, the best known first and the closed ones last. */
  const listedOf = (entity: Entity): CatalogPlace[] =>
    withoutNamesakes(entity.placeIds.flatMap((id) => places.get(id) ?? [])).sort((a, b) => Number(!!a.closed) - Number(!!b.closed) || (b.ratingCount ?? 0) - (a.ratingCount ?? 0));

  /** What Claude sums up, by food and business: a place in both rankings is asked once. */
  const wanted = new Map<string, Described>();

  /** One place of a ranking, with the opinions of that food about it (`own`, none for a place nobody named). */
  const toEntry = (
    food: string,
    entity: Entity,
    own: readonly Vote[],
    row: Pick<TopEntry, 'tier' | 'index'> & { reviews?: TopEntry['reviews'] | null; menu?: TopEntry['menu'] | null } & { tally: Tally | null },
    lines: readonly MenuLine[] = [],
  ): TopEntry => {
    const listed = listedOf(entity);
    const onApp = entity.vendorIds.flatMap((id) => branches.get(id) ?? []).sort((a, b) => (b.ratingCount ?? 0) - (a.ratingCount ?? 0));
    const best = listed.find((place) => !place.closed);
    const sold = whereSold(listed, onApp, lines);
    const isBrand = entity.kind === 'marca';
    const { people, inFavour, against, favourite } = row.tally ?? { people: 0, inFavour: 0, against: 0, favourite: 0 };
    const entry: TopEntry = {
      slug: slugify(entity.name),
      name: entity.name,
      kind: entity.kind,
      tier: row.tier,
      index: row.index,
      people,
      inFavour,
      against,
      favourite,
      sources: Object.fromEntries(countBy(onePerPerson(own.map(opinion)), (item) => item.source)) as Partial<Record<TopSource, number>>,
      products: products(praised(own), food),
      why: null,
      links: links(own, LINKS.entry),
      href: isBrand ? null : page(sold.places, sold.branches),
      placeIds: isBrand ? [] : sold.places.map((place) => place.id),
      vendorIds: isBrand ? [] : sold.branches.map((branch) => branch.id),
      points: isBrand ? [] : points(sold.places, sold.branches),
      cities: byCount(
        countBy(
          sold.places.flatMap((place) => place.city ?? []),
          (city) => city,
        ),
      )
        .map(([city]) => city)
        .slice(0, 4),
      logo: isBrand ? null : (listed.find((place) => place.logo)?.logo ?? onApp.find((branch) => branch.logo)?.logo ?? null),
      google: !isBrand && best?.rating && best.ratingCount ? { rating: best.rating, count: best.ratingCount } : null,
      ...(row.reviews ? { reviews: row.reviews } : {}),
      ...(row.menu ? { menu: row.menu } : {}),
    };
    const key = `${food}:${entity.id}`;
    const described = wanted.get(key);
    if (described) described.entries.push(entry);
    else wanted.set(key, { food, entries: [entry], quotes: quotes(own) });
    return entry;
  };

  const open = [...new Set(business.values())].filter((entity) => entity.kind === 'local' && state(entity) === 'open');
  const unnamed = unnamedSpecialists(catalog, open);
  /** Every source: the places people name for this food, and the ones that are about it although nobody does. */
  const broadList = (food: string, about: readonly Vote[], byEntity: ReadonlyMap<string, Vote[]>): BroadList | null => {
    if (PACKAGED.has(food)) return null;
    const all = new Map([...open, ...unnamed(food)].filter(({ name }) => !NOT_RANKED[food]?.[name]).map((entity) => [entity.id, entity]));
    const candidates = [...all.values()].flatMap((entity): Candidate[] => {
      const listed = listedOf(entity).filter((place) => !place.closed);
      const specialist = listed.some((place) => isSpecialist(food, place));
      return specialist || byEntity.has(entity.id) ? [{ entity: entity.id, reviews: pooled(listed), specialist }] : [];
    });
    const ranked = rankBroad(candidates, about.map(opinion), today);
    if (ranked.length < MIN_ENTRIES) return null;
    const entries = ranked.slice(0, MAX_ENTRIES).map((row) => toEntry(food, all.get(row.entity)!, byEntity.get(row.entity) ?? [], row));
    return { reviews: ranked.reduce((sum, { reviews }) => sum + reviews.count, 0), places: ranked.length, entries: uniqueSlugs(entries) };
  };

  /** From the menus: who sells it, with the opinions that name it or answer a thread about it. */
  const menuList = ({ slug: food, title, product, readAs }: MenuFood, lines: readonly MenuLine[]): TopList => {
    const about = votes.filter(
      ({ entity, food: read, product: named, thread }) =>
        entity.kind === 'local' && state(entity) === 'open' && readAs.has(read) && (named ? product.test(named) : title.test(thread.title)),
    );
    const byEntity = Map.groupBy(about, (vote) => vote.entity.id);
    // A namesake of another town (withoutNamesakes) is another business: its menu says nothing of this one.
    const ofBusiness = ({ entity, lines: own }: Seller): Seller => {
      const listed = new Set(listedOf(entity).map(({ id }) => id));
      return { entity, lines: own.filter(({ placeId }) => !placeId || listed.has(placeId)) };
    };
    const all = new Map(
      sellers(catalog, open, lines)
        .map(ofBusiness)
        .filter((seller) => seller.lines.length > 0)
        .map((seller) => [seller.entity.id, seller]),
    );
    // Who recommends its roll says it sells it, whatever its menu lists today.
    for (const [id, [{ entity }]] of byEntity) if (!all.has(id)) all.set(id, { entity, lines: [] });
    const candidates = [...all.values()].map(({ entity, lines: own }) => {
      const reviews = pooled(listedOf(entity));
      return { entity: entity.id, reviews: reviews && reviews.count >= MIN_REVIEWS ? reviews : null, menu: own.length > 0 ? onMenu(own) : null };
    });
    const ranked = rankCarta(candidates, about.map(opinion), today).slice(0, MAX_FROM_MENUS);
    const opinions = onePerPerson(about.map(opinion));
    const dates = opinions.map((item) => item.at).sort();
    return {
      food,
      people: new Set(opinions.map((item) => `${item.source}:${item.person}`)).size,
      opinions: opinions.length,
      threads: new Set(about.map((vote) => vote.thread.id)).size,
      from: dates[0] ?? today,
      to: dates[dates.length - 1] ?? today,
      entries: uniqueSlugs(ranked.map((row) => toEntry(food, all.get(row.entity)!.entity, byEntity.get(row.entity) ?? [], row, all.get(row.entity)!.lines))),
      links: links(about, LINKS.list),
      broad: null,
      carta: { places: candidates.length, reviews: candidates.reduce((sum, { reviews }) => sum + (reviews?.count ?? 0), 0) },
    };
  };

  const onlyMenus = process.argv.includes('--only-menus');
  const onlyFoods = foodsAsked(process.argv);
  const partial = onlyMenus || onlyFoods !== null;
  const before = partial ? json<TopsData>(OUT) : null;
  const lists: TopList[] = (before?.lists ?? []).filter(({ food, carta }) => (onlyFoods ? !onlyFoods.includes(food) : !carta));
  const left = new Map<string, { name: string; why: 'closed' | 'unknown'; people: number; foods: string[] }>();
  for (const { slug: food } of onlyMenus ? [] : FOOD_SEARCHES.filter(({ slug }) => onlyFoods?.includes(slug) ?? true)) {
    const named = votes.filter((vote) => vote.food === food && (vote.entity.kind === 'local' || BRAND_FOODS.has(food)) && !NOT_RANKED[food]?.[vote.entity.name]);
    const about = named.filter((vote) => state(vote.entity) === 'open');
    for (const { entity: id, people } of rank(tally(named.filter((vote) => state(vote.entity) !== 'open').map(opinion), today))) {
      const { entity } = named.find((vote) => vote.entity.id === id)!;
      const known = left.get(id) ?? { name: entity.name, why: state(entity) as 'closed' | 'unknown', people: 0, foods: [] };
      left.set(id, { ...known, people: known.people + people, foods: [...known.foods, food] });
    }
    const opinions = onePerPerson(about.map(opinion));
    const byEntity = Map.groupBy(about, (vote) => vote.entity.id);
    const ranked = rank(tally(opinions, today)).slice(0, MAX_ENTRIES);
    if (ranked.length < MIN_ENTRIES || opinions.length < MIN_OPINIONS) {
      console.log(`${food}: ${opinions.length} opinions, ${ranked.length} places with enough people, left out`);
      continue;
    }
    const entries = uniqueSlugs(ranked.map((row) => toEntry(food, byEntity.get(row.entity)![0].entity, byEntity.get(row.entity)!, { ...row, tally: row })));
    const broad = broadList(food, about, byEntity);
    const dates = opinions.map((item) => item.at).sort();
    lists.push({
      food,
      people: new Set(opinions.map((item) => `${item.source}:${item.person}`)).size,
      opinions: opinions.length,
      threads: new Set(about.map((vote) => vote.thread.id)).size,
      from: dates[0],
      to: dates[dates.length - 1],
      entries,
      links: links(about, LINKS.list),
      broad,
    });
    console.log(`\n${food} (${opinions.length} opinions)\n  ${tiersText(entries)}`);
    if (broad) console.log(`${food}, every source (${broad.places} places, ${broad.reviews} reviews)\n  ${tiersText(broad.entries)}`);
  }

  const fromMenus = MENU_FOODS.filter(({ slug }) => onlyFoods?.includes(slug) ?? true);
  const menuLines = fromMenus.length === 0 ? {} : json<Record<string, MenuLine[]>>(join(TOPS_CACHE, 'menu-lines.json'));
  for (const food of fromMenus) {
    const list = menuList(food, menuLines[food.slug] ?? []);
    if (list.entries.length < MIN_ENTRIES) {
      console.log(`${food.slug}: ${list.entries.length} places sell it, left out`);
      continue;
    }
    lists.push(list);
    console.log(`\n${food.slug}, from the menus (${list.carta!.places} businesses, ${list.opinions} opinions)\n  ${tiersText(list.entries)}`);
  }

  if (!process.argv.includes('--no-why')) await describe([...wanted.values()]);
  const data: TopsData = { updated: before?.updated ?? today, lists: lists.sort((a, b) => b.opinions - a.opinions) };
  mkdirSync(join(ROOT, 'data', 'tops'), { recursive: true });
  writeFileSync(OUT, `${JSON.stringify(data, null, 1)}\n`);
  console.log(`\n${lists.length} lists, ${lists.reduce((sum, { entries, broad }) => sum + entries.length + (broad?.entries.length ?? 0), 0)} entries`);
  if (partial) return;
  // For `places find` of the catalog: the unknown ones may exist and be missing there.
  const out = [...left.values()].sort((a, b) => b.people - a.people);
  writeFileSync(join(TOPS_CACHE, 'left-out.json'), JSON.stringify(out, null, 1));
  for (const why of ['closed', 'unknown'] as const)
    console.log(`left out, ${why}: ${out.flatMap((item) => (item.why === why ? `${item.name} (${item.people})` : [])).join(', ') || 'none'}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
