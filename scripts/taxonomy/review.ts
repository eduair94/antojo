/**
 * Step 4: a second look, by Claude Haiku, at every dish of the index. The
 * classifier labelled each product name alone; here the model sees the whole
 * dish at once (its label, how many places in Uruguay sell it, real menu
 * lines) and returns:
 * - the dish's category, cuisine and rarity, judged with the number of places
 *   as evidence (this is what finds the exotic dishes the per-name labels
 *   called common);
 * - the menu lines filed under the wrong dish ("Roll de canela" under sushi
 *   rolls, a combo under its main dish), each with its right label.
 *
 * Results go to data/taxonomy/reviews.json; build-index.ts applies them below
 * the hand fixes of overrides.json. Only dishes without a verdict and names
 * not yet reviewed are sent, so weekly runs only look at what is new.
 *
 *   npx tsx scripts/taxonomy/review.ts [--redo | --recheck-rare] [--limit 500]
 *
 * --recheck-rare judges again only the dishes the last review called rare or
 * exotic (after a change to the rarity rules).
 */
import { writeFile } from 'node:fs/promises';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import { z } from 'zod';
import { CATEGORY_SLUGS, CUISINE_SLUGS, DRINK_TYPE_SLUGS, isDrinkCategory, type Classification, type DishEntry, type DrinkTypeSlug } from '../../lib/taxonomy/schema';
import { productKey } from '../../lib/text';
import { buildIndex } from './build-index';
import { mapLimit, askClaude } from './claude';
import { ALIASES_FILE, NAMES_FILE, OVERRIDES_FILE, PRODUCTS_FILE, REVIEWS_FILE, SUMMARIES_FILE, readJson, readLines, type DumpedProduct } from './common';
import { CATEGORY_GUIDE, CUISINE_GUIDE, DRINK_RARITY_GUIDE, DRINK_TYPE_GUIDE, GLOSSARY, RARITY_GUIDE } from './guide';
import { emptyReviews, refineLines, refineNames, type Aliases, type Reviews } from './refine';

/** Menu lines shown per item; a dish with more names is sent in several items. */
const LINES = 12;
const ITEMS_PER_CALL = 30;
const CONCURRENCY = 12;

const category = z.enum(CATEGORY_SLUGS as [string, ...string[]]);
const cuisine = z.enum(CUISINE_SLUGS as [string, ...string[]]);
const Answer = z.object({
  items: z.array(
    z.object({
      i: z.number().int(),
      category,
      cuisine,
      rarity: z.number().int(),
      /** Only for drinks; null for dishes. */
      drinkType: z.enum(DRINK_TYPE_SLUGS as [string, ...string[]]).nullable(),
      outliers: z.array(z.object({ m: z.number().int(), dish: z.string().nullable(), category, cuisine, rarity: z.number().int() })),
    }),
  ),
});

/** `sellers`: how many places the dump holds, what "3 places sell it" is measured against. */
const dishSystem = (
  sellers: number,
) => `Revisás el índice de platos de un directorio de comida de Uruguay, armado por una clasificación automática de los productos de las cartas de restaurantes (las de delivery y las propias de cada local).

Para cada plato te paso: su nombre, la etiqueta actual (categoría, cocina, rareza), cuántos locales de Uruguay lo venden (de ${sellers} del catálogo) y líneas reales de las cartas agrupadas bajo ese plato, numeradas (nombre [sección]).

Devolvé la etiqueta correcta del plato:
${CATEGORY_GUIDE}
${CUISINE_GUIDE}
${RARITY_GUIDE}
  La rareza es la del plato base, no la de la variante: "Brownie de limón" es un brownie (0), "Lehmeyún bacon" es un lehmeyún (1), "Bretzel de queso" es un bretzel (1), "Pizzeta armenia" es una pizzeta. Un relleno, una salsa o un nombre de fantasía no vuelven raro un plato común.
  Usá la cantidad de locales como evidencia sobre el plato base: si el plato base es de una cocina con poca presencia acá y lo venden 1 o 2 locales en todo el país, es 3 aunque en su país sea común (pho, laksa, injera, mole, pupusas, banh mi, khachapuri, pierogi, goulash); uno que venden 30 o más no pasa de 1. Un plato uruguayo o de todos los días sigue siendo 0 o 1 aunque esta variante la venda un solo local. Carnes o pescados poco usuales acá (conejo, pato, ciervo, jabalí, pulpo como plato principal) cuentan para 2 o 3.
${GLOSSARY}

Y en outliers, las líneas (por su número m) que no son ese plato: pertenecen a otro plato ("Roll de canela" no es un roll de sushi; "Masa para empanadas" no es una empanada; "Combo hamburguesa + papas + refresco" no es "Hamburguesa"; "Salsa de la casa" no es el plato al que acompaña) o no son un plato. Para cada una dá su plato correcto (dish con las mismas reglas: nombre genérico, sin marca, tamaño ni cantidad; null si no es un plato), category, cuisine y rarity. Las líneas que sí son ese plato no van, aunque tengan otro tamaño, otro relleno menor o un nombre de fantasía del local. Lista vacía si todas están bien.

En drinkType devolvé null. Respondé un item por plato, con el mismo número i.`;

/** The same review for drinks: their own rarity scale and their kind of drink. */
const drinkSystem = (
  sellers: number,
) => `Revisás las bebidas del índice de un directorio de comida de Uruguay, armado por una clasificación automática de los productos de las cartas de restaurantes (las de delivery y las propias de cada local).

Para cada bebida te paso: su nombre, la etiqueta actual (categoría, cocina, rareza), cuántos locales de Uruguay la venden (de ${sellers} del catálogo) y líneas reales de las cartas agrupadas bajo ella, numeradas (nombre [sección]).

Devolvé la etiqueta correcta de la bebida:
- category: "bebidas" si no tiene alcohol (también la cerveza sin alcohol), "bebidas-alcoholicas" si tiene. Si en realidad no es una bebida (un postre, un helado, un combo), su categoría de comida: ${CATEGORY_GUIDE.slice(2)}
${CUISINE_GUIDE} Para bebidas de todos lados (gaseosas, café, cerveza, vino) usá "internacional"; una bebida típica de un país, su cocina (agua de jamaica = mexicana, açaí = brasilera, sake = japonesa).
${DRINK_RARITY_GUIDE}
  Usá la cantidad de locales como evidencia: la que venden 30 o más locales no pasa de 1.
${DRINK_TYPE_GUIDE}

Y en outliers, las líneas (por su número m) que no son esa bebida: otra bebida (otra marca, otra variedad: "Pepsi" bajo "Coca-Cola", "Coca-Cola zero" bajo "Coca-Cola"), un combo ("Hamburguesa + Coca-Cola" no es "Coca-Cola") o algo que no es una bebida. Para cada una dá su nombre correcto (dish: genérico o marca y variedad, sin tamaño ni cantidad; null si no es un plato ni una bebida), category, cuisine y rarity. Las líneas que sí son esa bebida en otro tamaño o envase no van. Lista vacía si todas están bien.

Respondé un item por bebida, con el mismo número i.`;

interface Line {
  key: string;
  product: DumpedProduct;
}

interface Item {
  dish: DishEntry;
  lines: Line[];
  /** True when the dish's own label is being reviewed (its first item without a verdict). */
  judgeLabel: boolean;
}

function describe(item: Item, index: number): string {
  const { dish } = item;
  const lines = item.lines.map((line, m) => `   ${m}) ${line.product.name}${line.product.section ? ` [${line.product.section}]` : ''}`).join('\n');
  const kind = dish.drinkType ? ` · tipo ${dish.drinkType}` : '';
  return `${index}. ${dish.name} · categoría ${dish.category}${kind} · cocina ${dish.cuisine} · rareza ${dish.rarity} · ${dish.vendors} ${dish.vendors === 1 ? 'local' : 'locales'}\n${lines}`;
}

/** Drinks and dishes go in separate requests: each has its own prompt. */
const isDrinkItem = (item: Item) => isDrinkCategory(item.dish.category);

async function reviewBatch(batch: Item[], reviews: Reviews, sellers: number): Promise<void> {
  const drinks = isDrinkItem(batch[0]);
  const response = await askClaude({
    max_tokens: 16000,
    system: drinks ? drinkSystem(sellers) : dishSystem(sellers),
    output_config: { effort: 'medium', format: zodOutputFormat(Answer) },
    messages: [{ role: 'user', content: `${drinks ? 'Bebidas' : 'Platos'}:\n${batch.map(describe).join('\n')}` }],
  });
  const clamp = (rarity: number) => Math.max(0, Math.min(3, rarity)) as Classification['rarity'];
  for (const answer of response.answer?.items ?? []) {
    const item = batch[answer.i];
    if (!item) continue;
    if (item.judgeLabel) {
      reviews.dishes[item.dish.slug] = {
        category: answer.category as Classification['category'],
        cuisine: answer.cuisine as Classification['cuisine'],
        rarity: clamp(answer.rarity),
        ...(drinks && answer.drinkType ? { drinkType: answer.drinkType as DrinkTypeSlug } : {}),
        ...(response.fallback ? { by: response.fallback } : {}),
      };
    }
    for (const outlier of answer.outliers) {
      const line = item.lines[outlier.m];
      if (!line) continue;
      reviews.names[line.key] = {
        dish: outlier.dish?.trim() || null,
        category: outlier.category as Classification['category'],
        cuisine: outlier.cuisine as Classification['cuisine'],
        rarity: clamp(outlier.rarity),
        ...(response.fallback ? { by: response.fallback } : {}),
      };
    }
    for (const line of item.lines) reviews.checked.push(line.key);
  }
}

async function main() {
  const redo = process.argv.includes('--redo');
  const limitFlag = process.argv.indexOf('--limit');
  const limit = limitFlag > 0 ? Number(process.argv[limitFlag + 1]) : Infinity;

  const products = readJson<DumpedProduct[]>(PRODUCTS_FILE, []);
  if (products.length === 0) throw new Error(`No products in ${PRODUCTS_FILE}: run catalog-dump first`);
  const reviews = redo ? emptyReviews() : readJson<Reviews>(REVIEWS_FILE, emptyReviews());
  if (process.argv.includes('--recheck-rare')) {
    const rare = Object.keys(reviews.dishes).filter((slug) => reviews.dishes[slug].rarity >= 2);
    for (const slug of rare) delete reviews.dishes[slug];
    console.log(`--recheck-rare: ${rare.length} dishes judged again`);
  }
  const aliases = readJson<Aliases>(ALIASES_FILE, {});
  const names = refineNames(readJson(NAMES_FILE, {}), aliases, reviews);
  // The model judges the index as the site would show it, overrides included.
  const index = buildIndex(products, names, readJson(SUMMARIES_FILE, {}), readJson(OVERRIDES_FILE, {}), reviews.dishes, {}, [], {}, {}, refineLines(readLines(), aliases));
  // --only-drinks: review only the drinks (the dishes keep their verdicts).
  const dishes = process.argv.includes('--only-drinks') ? index.filter((dish) => isDrinkCategory(dish.category)) : index;

  // One example product per name: the one with most context.
  const example = new Map<string, DumpedProduct>();
  for (const product of products) {
    const key = productKey(product.name);
    const known = example.get(key);
    if (!known || (!known.section && product.section)) example.set(key, product);
  }

  const sellers = new Set(products.map((product) => product.vendorId)).size;
  const checked = new Set(reviews.checked);
  const items: Item[] = [];
  for (const dish of dishes) {
    const needsLabel = !reviews.dishes[dish.slug];
    const keys = needsLabel ? dish.names : dish.names.filter((key) => !checked.has(key));
    const lines = keys.flatMap((key) => (example.has(key) ? [{ key, product: example.get(key)! }] : []));
    for (let start = 0; start < lines.length; start += LINES) items.push({ dish, lines: lines.slice(start, start + LINES), judgeLabel: needsLabel && start === 0 });
  }
  const pending = items.slice(0, limit);
  console.log(`${dishes.length} dishes, ${Object.keys(reviews.dishes).length} already reviewed; ${items.length} items to send, sending ${pending.length}`);

  const batches: Item[][] = [];
  for (const group of [pending.filter((item) => !isDrinkItem(item)), pending.filter(isDrinkItem)]) {
    for (let start = 0; start < group.length; start += ITEMS_PER_CALL) batches.push(group.slice(start, start + ITEMS_PER_CALL));
  }
  let done = 0;
  let failed = 0;
  await mapLimit(batches, CONCURRENCY, async (batch) => {
    try {
      await reviewBatch(batch, reviews, sellers);
    } catch (error) {
      failed++;
      console.warn(`[review] request failed: ${(error as Error).message.slice(0, 160)}`);
    }
    if (++done % 10 === 0 || done === batches.length) {
      console.log(`${done}/${batches.length}`);
      await save(reviews);
    }
  });
  await save(reviews);
  console.log(`${Object.keys(reviews.dishes).length} dishes reviewed, ${Object.keys(reviews.names).length} names relabelled; ${failed} requests failed (run again to retry them)`);
}

/** Writes one at a time: workers reach a checkpoint concurrently. */
let saving: Promise<void> = Promise.resolve();
function save(reviews: Reviews): Promise<void> {
  saving = saving.then(() =>
    writeFile(REVIEWS_FILE, JSON.stringify({ dishes: sortKeys(reviews.dishes), names: sortKeys(reviews.names), checked: [...new Set(reviews.checked)].sort() }, null, 1) + '\n'),
  );
  return saving;
}

function sortKeys<T>(record: Record<string, T>): Record<string, T> {
  return Object.fromEntries(
    Object.keys(record)
      .sort()
      .map((key) => [key, record[key]]),
  );
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
