/**
 * Counts every opinion and writes data/tops/tops.json: one ranked list per
 * food. Run after extract.ts and resolve.ts; it only pays Claude for the
 * sentence about each place, and only when its opinions changed.
 *
 *   npx tsx scripts/tops/build.ts [--no-why]
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { placePath } from '../../lib/places';
import { TOP_TIER_ORDER, type TopEntry, type TopLink, type TopList, type TopSource, type TopsData } from '../../lib/tops/schema';
import { productKey, slugify } from '../../lib/text';
import { ROOT } from '../taxonomy/common';
import { TOPS_CACHE, allVotes, nameId, type CatalogBranch, type CatalogPlace, type CatalogPlaces, type RawVote, type ResolvedName, type Thread, type ThreadVotes } from './common';
import { entities, withoutNamesakes, type Entity } from './entities';
import { FOOD_SEARCHES } from './foods';
import { onePerPerson, rank, tally, type Opinion } from './rank';
import { NOT_RANKED, OVERRIDES } from './overrides';
import { describe, type Quote } from './why';

const OUT = join(ROOT, 'data', 'tops', 'tops.json');
/** A shorter list, or one out of fewer opinions, says nothing: the food has no page. */
const MIN_ENTRIES = 5;
const MIN_OPINIONS = 75;
const MAX_ENTRIES = 30;
const LINKS = { entry: 4, list: 12 };
const PRODUCTS = 3;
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

/** What at least two people order there. "Hamburguesa" at a hamburger place says nothing. */
function products(votes: readonly Vote[], food: string): TopEntry['products'] {
  const plain = new Set([
    food,
    ...food.split('-'),
    `${food}s`,
    'hamburguesas',
    'pizza',
    'muzzarella',
    'burger',
    'smash',
    'asado',
    'carne',
    'pastas',
    'cafe',
    'helados',
    'postres',
    'torta',
  ]);
  const seen = new Map<string, { names: string[]; people: Set<string> }>();
  for (const vote of votes) {
    if (!vote.product || vote.stance === 'malo' || vote.stance === 'regular') continue;
    const key = productKey(vote.product)
      .replace(/^(la|el|los|las|una?|de) /, '')
      .replace(/s$/, '');
    if (key.length < 3 || plain.has(key) || plain.has(`${key}s`) || key.split(' ').length > 6) continue;
    const entry = seen.get(key) ?? { names: [], people: new Set() };
    entry.names.push(vote.product);
    entry.people.add(person(vote));
    seen.set(key, entry);
  }
  return [...seen.values()]
    .filter(({ people }) => people.size > 1)
    .sort((a, b) => b.people.size - a.people.size)
    .slice(0, PRODUCTS)
    .map(({ names, people }) => {
      const name = byCount(countBy(names, (value) => value))[0][0]
        .replace(/^(la|el|los|las|una?) /i, '')
        .trim();
      return { name: name[0].toUpperCase() + name.slice(1), people: people.size };
    });
}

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
      return entity ? [{ ...vote, thread, entity }] : [];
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

  const lists: TopList[] = [];
  const wanted: { entry: TopEntry; food: string; quotes: Quote[] }[] = [];
  const left = new Map<string, { name: string; why: 'closed' | 'unknown'; people: number; foods: string[] }>();
  for (const { slug: food } of FOOD_SEARCHES) {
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
    const used = new Set<string>();
    const entries = ranked.map((row): TopEntry => {
      const own = byEntity.get(row.entity)!;
      const { entity } = own[0];
      const listed = withoutNamesakes(entity.placeIds.flatMap((id) => places.get(id) ?? [])).sort(
        (a, b) => Number(!!a.closed) - Number(!!b.closed) || (b.ratingCount ?? 0) - (a.ratingCount ?? 0),
      );
      const onApp = entity.vendorIds.flatMap((id) => branches.get(id) ?? []).sort((a, b) => (b.ratingCount ?? 0) - (a.ratingCount ?? 0));
      const best = listed.find((place) => !place.closed);
      let slug = slugify(entity.name);
      while (used.has(slug)) slug += '-2';
      used.add(slug);
      const sources = countBy(
        opinions.filter((item) => item.entity === row.entity),
        (item) => item.source,
      );
      const entry: TopEntry = {
        slug,
        name: entity.name,
        kind: entity.kind,
        tier: row.tier,
        index: row.index,
        people: row.people,
        inFavour: row.inFavour,
        against: row.against,
        favourite: row.favourite,
        sources: Object.fromEntries(sources) as Partial<Record<TopSource, number>>,
        products: products(own, food),
        why: null,
        links: links(own, LINKS.entry),
        href: entity.kind === 'marca' ? null : page(listed, onApp),
        placeIds: entity.kind === 'marca' ? [] : listed.map((place) => place.id),
        vendorIds: entity.kind === 'marca' ? [] : onApp.map((branch) => branch.id),
        cities: byCount(
          countBy(
            listed.flatMap((place) => place.city ?? []),
            (city) => city,
          ),
        )
          .map(([city]) => city)
          .slice(0, 4),
        logo: entity.kind === 'marca' ? null : (listed.find((place) => place.logo)?.logo ?? onApp.find((branch) => branch.logo)?.logo ?? null),
        google: entity.kind === 'local' && best?.rating && best.ratingCount ? { rating: best.rating, count: best.ratingCount } : null,
      };
      wanted.push({ entry, food, quotes: quotes(own) });
      return entry;
    });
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
    });
    const tiers = TOP_TIER_ORDER.map(
      (tier) =>
        `${tier}: ${entries
          .filter((entry) => entry.tier === tier)
          .map((entry) => `${entry.name} ${entry.index}/${entry.people}-${entry.against}`)
          .join(', ')}`,
    );
    console.log(`\n${food} (${opinions.length} opinions)\n  ${tiers.join('\n  ')}`);
  }

  if (!process.argv.includes('--no-why')) await describe(wanted);
  const data: TopsData = { updated: today, lists: lists.sort((a, b) => b.opinions - a.opinions) };
  mkdirSync(join(ROOT, 'data', 'tops'), { recursive: true });
  writeFileSync(OUT, `${JSON.stringify(data, null, 1)}\n`);
  // For `places find` of the catalog: the unknown ones may exist and be missing there.
  const out = [...left.values()].sort((a, b) => b.people - a.people);
  writeFileSync(join(TOPS_CACHE, 'left-out.json'), JSON.stringify(out, null, 1));
  console.log(`\n${lists.length} lists, ${wanted.length} entries`);
  for (const why of ['closed', 'unknown'] as const)
    console.log(`left out, ${why}: ${out.flatMap((item) => (item.why === why ? `${item.name} (${item.people})` : [])).join(', ') || 'none'}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
