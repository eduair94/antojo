/**
 * The week's note of /novedades: data/weekly/<date>.json. Rules choose the
 * facts (lib/weekly/pick.ts), Claude writes the words through the owner's
 * subscription, lib/weekly/check.ts stops a figure the facts do not hold and a
 * second reading stops a claim they do not hold. Nobody reads it before it is
 * published (owner, 2027-01-01), so in doubt there is no note this week.
 *
 *   npx tsx scripts/weekly/build.ts [--facts]     --facts: print the facts and stop, without Claude
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import { z } from 'zod';
import { discountFinder, discountsUrl, readDiscounts, todayInUruguay, type DiscountsAnswer } from '../../lib/card-discounts';
import type { Page, PriceChange, Product, Vendor, VendorDetail } from '../../lib/catalog';
import type { CreatorsData } from '../../lib/creators/schema';
import { cityName } from '../../lib/format';
import { placePath } from '../../lib/places';
import { TOP_FOODS } from '../../lib/tops/foods';
import type { TopsData } from '../../lib/tops/schema';
import { problems } from '../../lib/weekly/check';
import { cardPicks, isBundle, joined, joinedSince, priceMoves, shownBranches, tidy, topPicks, videoPicks, weekNumber } from '../../lib/weekly/pick';
import { VIDEO_DAYS, partsOf, type NewBranch, type SeenBranches, type WeeklyFacts, type WeeklyNote, type WeeklyWords } from '../../lib/weekly/schema';
import { mapLimit } from '../taxonomy/claude';
import { ROOT, env, readJson } from '../taxonomy/common';
import { ask } from '../tops/ask';

const FOLDER = join(ROOT, 'data', 'weekly');
const SEEN = join(FOLDER, 'seen.json');
const DAY_MS = 86_400_000;
const PARALLEL = 4;
const MAX_CHANGE_PAGES = 60;
/** A place a note named may come back after this many notes. */
const REMEMBERED_NOTES = 12;

const daysBefore = (date: string, days: number) => new Date(Date.parse(date) - days * DAY_MS).toISOString().slice(0, 10);

async function read<T>(path: string): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    const response = await fetch(`${env('CATALOG_API_URL', 'https://menuapi.digitalshopuy.com').replace(/\/+$/, '')}${path}`, {
      headers: { 'X-API-Key': env('CATALOG_API_KEY') },
      signal: AbortSignal.timeout(60_000),
    }).catch(() => null);
    if (response?.ok) return (await response.json()) as T;
    if (attempt === 5) throw new Error(`catalog ${response?.status ?? 'without answer'} on ${path}`);
    await new Promise((resolve) => setTimeout(resolve, 1000 * 2 ** attempt));
  }
}

async function everyPage<T>(path: string, maxPages = 200): Promise<T[]> {
  const first = await read<Page<T>>(`${path}&limit=100&page=1`);
  const pages = Math.min(Math.ceil(first.total / 100), maxPages);
  const rest = Array.from({ length: Math.max(0, pages - 1) }, (_, index) => index + 2);
  return [first, ...(await mapLimit(rest, PARALLEL, (page) => read<Page<T>>(`${path}&limit=100&page=${page}`)))].flatMap((page) => page.items);
}

/** What a menu sells, in three lines: its most ordered, then the first ones, never an extra of a few pesos. */
/** A branch as the note shows it, or null when its menu was already there before `from`. */
async function branchOf(vendor: Vendor, from: string): Promise<NewBranch | null> {
  const { items } = await read<{ items: Product[] }>(`/v1/vendors/${vendor.id}/menu?limit=100`);
  if (!joinedSince(items, from)) return null;
  const priced = items.filter((item) => (item.price ?? 0) >= 120 && !isBundle(item.name));
  const rank = (item: Product) => 2 * Number(item.mostOrdered === true) + Number(Boolean(item.image));
  const sells = [...priced].sort((a, b) => rank(b) - rank(a)).slice(0, 3);
  const pictured = sells.find((item) => item.image);
  return {
    href: `/local/${vendor.id}`,
    name: vendor.name!,
    city: vendor.city,
    // "y Los Romances" is the corner of a street the app does not name.
    street: vendor.address?.street?.replace(/^y\s.*/i, '') || null,
    lines: vendor.menuProducts,
    sells: sells.map(({ name, price }) => ({ name: tidy(name), price: price! })),
    photo: pictured ? { url: pictured.image!, name: tidy(pictured.name) } : null,
  };
}

async function collect(date: string, from: string, earlier: readonly WeeklyNote[]): Promise<{ facts: WeeklyFacts; ids: string[] }> {
  const [vendors, changes, answer] = await Promise.all([
    everyPage<Vendor & Partial<Pick<VendorDetail, 'cuisines'>>>('/v1/vendors?has_menu=true&sort=name'),
    everyPage<PriceChange>(`/v1/price-changes?kind=price&sort=newest&since=${from}`, MAX_CHANGE_PAGES),
    fetch(discountsUrl(env('CARD_DISCOUNTS_URL', 'https://cambio-uruguay.com/api/bankos/discounts')), { signal: AbortSignal.timeout(60_000) }).then(
      (response) => response.json() as Promise<DiscountsAnswer>,
    ),
  ]);
  const seen = readJson<SeenBranches>(SEEN, { date: from, ids: [] });
  if (vendors.length < seen.ids.length * 0.8) throw new Error(`only ${vendors.length} branches (before ${seen.ids.length})`);

  const candidates = joined(vendors, seen.ids).filter((vendor) => vendor.name && vendor.menuProducts >= 8);
  const shown = new Map((await mapLimit(candidates, PARALLEL, async (vendor) => [vendor.id, await branchOf(vendor, from)] as const)).filter(([, branch]) => branch !== null));
  const fresh = candidates.filter(({ id }) => shown.has(id));

  const discounts = discountFinder(readDiscounts(answer), () => date);
  const shownCards = new Set(earlier.slice(0, 4).flatMap((note) => note.facts.cards.map(({ href }) => href)));
  const discounted = vendors.flatMap((vendor) => {
    const discount = vendor.name && !shownCards.has(`/local/${vendor.id}`) ? discounts.at(vendor) : null;
    return discount ? [{ href: `/local/${vendor.id}`, name: vendor.name!, city: vendor.city, known: vendor.ratingCount ?? 0, kinds: vendor.cuisines ?? [], discount }] : [];
  });

  const creators = readJson<CreatorsData | null>(join(ROOT, 'data', 'creators', 'videos.json'), null)!;
  const tops = readJson<TopsData | null>(join(ROOT, 'data', 'tops', 'tops.json'), null)!;
  const rankings = TOP_FOODS.flatMap((top) => {
    const list = tops.lists.find(({ food }) => food === top.food);
    // A ranking from the menus is nobody's recommendation.
    return list && !top.carta ? [{ food: top.name, href: `/tops/${top.slug}`, entries: list.entries }] : [];
  });
  const named = new Set(earlier.slice(0, REMEMBERED_NOTES).flatMap((note) => note.facts.picks.map(({ href }) => href)));
  const shownVideos = new Set(earlier.slice(0, 3).flatMap((note) => note.facts.videos.map(({ url }) => url)));

  return {
    ids: [...new Set([...seen.ids, ...vendors.map(({ id }) => id)])].sort((a, b) => Number(a) - Number(b)),
    facts: {
      branches: shownBranches(fresh).map(({ id }) => shown.get(id)!),
      branchesTotal: fresh.length,
      ...priceMoves(changes),
      cards: cardPicks(discounted, date),
      videos: videoPicks(creators, ({ id, branch, name }) => (branch ? `/local/${id}` : placePath({ id, name })), daysBefore(date, VIDEO_DAYS), 20)
        .filter(({ url }) => !shownVideos.has(url))
        .slice(0, 6),
      picks: topPicks(rankings, named, weekNumber(date)),
    },
  };
}

const Words = z.object({
  title: z.string(),
  intro: z.string(),
  words: z.object({ branches: z.string(), prices: z.string(), cards: z.string(), videos: z.string(), picks: z.string() }),
});
const Review = z.object({ why: z.string(), unsupported: z.array(z.string()) });

const WRITER = `Escribís la nota semanal de Antojo, un sitio que junta cartas y precios de restaurantes de Uruguay. La lee gente que decide dónde comer. Te damos los hechos de la semana en JSON. La página ya muestra cada hecho en una lista debajo de tu texto: no la repitas entera, decí qué vale la pena mirar y por qué.

Devolvé:
- title: de 30 a 50 caracteres, concreto, con uno o dos hechos de la semana y al menos una cifra. Así: «Chivito a $350 y 18 locales más en PedidosYa». Sin fecha.
- intro: dos a cuatro oraciones con lo más útil de la semana.
- words: una o dos oraciones por parte: branches (locales que se sumaron a PedidosYa), prices (precios), cards (descuentos con tarjeta), videos (videos de influencers), picks (tres lugares que la gente recomienda). Una parte sin hechos lleva "".

Reglas:
- Español rioplatense simple, con voseo. Una idea por oración, 25 palabras como máximo. Sin exclamaciones, sin signos de pregunta, sin adjetivos de publicidad.
- Sólo lo que dicen los hechos. Ninguna cifra que no esté ahí, tampoco una suma o un promedio tuyo.
- Cada precio o porcentaje va en la misma oración que el nombre de su local o de su banco, y después de ese nombre. En el título alcanza con el producto.
- Precios con "$" y punto de miles: $1.290. Porcentajes con espacio: 25 %.
- branches: se sumaron a PedidosYa. No digas que abren, que abrieron, que son nuevos ni "locales nuevos": no lo sabemos.
- prices: "ups" y "downs" son precios de lista. "offers" son descuentos de la app, que pueden terminar en cualquier momento. No los mezcles ni digas que una oferta es una baja de precio.
- cards: los descuentos suelen valer al pagar en el local. No prometas que valen para pedir por la app.
- videos: la opinión es del creador, no de Antojo. Si "ad" es true, decí que es publicidad.
- picks: los recomienda gente en Internet. Antojo no fue a comer. No escribas "probamos" ni "fuimos".
- Nada de limpieza, higiene, salud ni personal.`;

const REVIEWER = `Controlás una nota sobre restaurantes de Uruguay antes de publicarla. Nadie más la lee antes que el público. Te damos los hechos y el texto. En "unsupported" copiá cada afirmación del texto que los hechos no sostienen: un local, plato, precio, banco, día o ciudad cambiado, una causa o una tendencia inventada, una oferta contada como baja de precio, un local que se sumó a PedidosYa contado como recién abierto, una opinión ajena contada como de Antojo, un descuento de tarjeta prometido para pedidos por la app. No marques gustos de estilo. Si todo se sostiene, la lista va vacía. En "why", una oración.`;

async function write(facts: WeeklyFacts): Promise<WeeklyWords> {
  const named = <T extends { city?: string | null }>(items: readonly T[]) =>
    items.map((item) => ({ ...item, city: item.city ? cityName(item.city) : undefined, href: undefined, url: undefined }));
  const told = {
    ...facts,
    branches: named(facts.branches.map((branch) => ({ ...branch, photo: undefined }))),
    ups: named(facts.ups),
    downs: named(facts.downs),
    offers: named(facts.offers),
    cards: named(facts.cards),
    videos: named(facts.videos),
    picks: facts.picks.map(({ place, food, position, people, inFavour, why }) => ({ place, food, position, people, inFavour, why })),
  };
  const content = `Hechos:\n${JSON.stringify(told, null, 1)}`.toWellFormed();
  let wrong: string[] = [];
  for (let attempt = 1; attempt <= 4; attempt++) {
    const again = wrong.length > 0 ? `\n\nTu versión anterior no pasó el control:\n- ${wrong.join('\n- ')}\nEscribila de nuevo sin esos problemas.` : '';
    const { answer } = await ask(
      { max_tokens: 6000, system: WRITER, output_config: { effort: 'medium', format: zodOutputFormat(Words) }, messages: [{ role: 'user', content: content + again }] },
      'sonnet',
    );
    if (!answer) throw new Error('Claude gave no note');
    wrong = problems(answer, facts);
    if (wrong.length === 0) {
      const { answer: review } = await ask(
        {
          max_tokens: 6000,
          system: REVIEWER,
          output_config: { effort: 'medium', format: zodOutputFormat(Review) },
          messages: [{ role: 'user', content: `${content}\n\nTexto:\n${JSON.stringify(answer, null, 1)}`.toWellFormed() }],
        },
        'sonnet',
      );
      if (!review) throw new Error('Claude did not review the note');
      wrong = review.unsupported;
      if (wrong.length === 0) return answer;
    }
    console.log(`attempt ${attempt} stopped:\n- ${wrong.join('\n- ')}`);
  }
  throw new Error('no version of the note passed the checks');
}

async function main() {
  mkdirSync(FOLDER, { recursive: true });
  const date = todayInUruguay();
  // seen.json already holds today's branches: written again, the note would have none. To redo it, restore both files.
  if (existsSync(join(FOLDER, `${date}.json`))) return console.log(`the note of ${date} is already written`);
  const earlier = readdirSync(FOLDER)
    .filter((file) => /^\d{4}-\d{2}-\d{2}\.json$/.test(file) && file < `${date}.json`)
    .sort()
    .reverse()
    .map((file) => JSON.parse(readFileSync(join(FOLDER, file), 'utf8')) as WeeklyNote);
  if (!existsSync(SEEN)) throw new Error('data/weekly/seen.json is missing: without it every branch is new');
  const from = earlier[0]?.date ?? daysBefore(date, 7);
  const { facts, ids } = await collect(date, from, earlier);
  console.log(
    `${facts.branchesTotal} branches joined, ${facts.ups.length} up, ${facts.downs.length} down, ${facts.offers.length} offers, ${facts.cards.length} cards, ${facts.videos.length} videos, ${facts.picks.length} picks`,
  );
  if (process.argv.includes('--facts')) return console.log(JSON.stringify(facts, null, 1));
  if (partsOf(facts).length < 3) throw new Error('too little news for a note');
  // "58 %" never breaks in two lines.
  const { title, intro, words } = JSON.parse(JSON.stringify(await write(facts)).replace(/(\d) %/g, '$1\u00a0%')) as WeeklyWords;
  const note: WeeklyNote = { date, from, title, intro, words, facts };
  // Both aside first, then the known branches before the note: cut between the two, next week's note must not repeat them.
  const file = join(FOLDER, `${date}.json`);
  writeFileSync(`${file}.tmp`, `${JSON.stringify(note, null, 1)}\n`);
  writeFileSync(`${SEEN}.tmp`, `${JSON.stringify({ date, ids } satisfies SeenBranches)}\n`);
  renameSync(`${SEEN}.tmp`, SEEN);
  renameSync(`${file}.tmp`, file);
  console.log(`note of ${date}: ${title}`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
