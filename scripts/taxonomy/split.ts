/**
 * Step 2b: the classifier labels names one batch at a time and sometimes keeps
 * only the base dish: "tacos de cerdo x3" under "Tacos", "fritas con cheddar"
 * under "Papas fritas". Here Claude sees, for each base dish that has variants
 * (families.json), the names filed under it that say more than its name and
 * the variants the index already has, and says which variant each one is.
 *
 * Only the name counts, never the description, and nothing else of the label
 * changes. The answers go into names.json; the names that say no variant are
 * remembered in plain.json, so weekly runs only ask about new ones. Through
 * the owner's subscription only (never the paid credits).
 *
 *   npx tsx scripts/taxonomy/split.ts [--only "Tacos,Alfajor"] [--limit 500] [--dry]
 *
 * --dry prints what would change and writes nothing.
 */
import { writeFile } from 'node:fs/promises';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import { z } from 'zod';
import type { Classification } from '../../lib/taxonomy/schema';
import { productKey } from '../../lib/text';
import { askClaude, mapLimit } from './claude';
import { FAMILIES_FILE, NAMES_FILE, PLAIN_FILE, PRODUCTS_FILE, REVIEWS_FILE, readJson, stableJson, type DumpedProduct } from './common';
import { lostVariants, type BaseDish, type Families } from './family-tree';
import { GLOSSARY } from './guide';
import { emptyReviews, type Reviews } from './refine';

const NAMES_PER_CALL = 100;
const VARIANTS_SHOWN = 60;
/** One subscription, shared with other projects. */
const IN_FLIGHT = 6;

const Answer = z.object({ items: z.array(z.object({ i: z.number().int(), dish: z.string() })) });

const SYSTEM = `Revisás el índice de platos de un directorio de comida de Uruguay. Te paso platos base ("Tacos", "Papas fritas"), las variantes que el índice ya tiene de cada uno, y nombres de productos de cartas que quedaron en el plato base, numerados.

Devolvé sólo los productos cuyo nombre dice claramente qué variante es (relleno, gusto, ingrediente o agregado principal, preparación), con su número i y en dish el nombre de la variante:
- si es una de las variantes que ya existen, ese nombre tal cual;
- si no, uno nuevo con la misma forma, que empiece con el plato base: "Tacos de cerdo", "Ravioles de verdura", "Papas fritas con cheddar y panceta", "Alfajor de nieve".

No devuelvas los que tienen que quedar en el plato base:
- nombres de fantasía, de marca o del local ("Pizzeta Praga", "Hamburguesa La Bestia", "Tacos locos"), aunque sepas qué suelen llevar;
- los que sólo agregan tamaño, porción, cantidad, "casero", "artesanal", "clásico", "especial", "de la casa", "promo" o "a elección", o una cantidad de gustos sin decir cuáles;
- los que no se entienden o en los que dudás.
Una salsa a elección o una bebida que viene en la promo no es una variante. No inventes nada que el nombre no diga.

${GLOSSARY}`;

type Question = Omit<BaseDish, 'keys'> & { key: string };

async function ask(batch: Question[]): Promise<Map<string, string>> {
  const blocks: string[] = [];
  let current = '';
  batch.forEach(({ dish, variants, key }, i) => {
    if (dish !== current) blocks.push(`\nPlato base: ${dish}\nVariantes que ya existen: ${variants.slice(0, VARIANTS_SHOWN).join('; ')}\nProductos:`);
    current = dish;
    blocks.push(`${i}. ${key}`);
  });
  const response = await askClaude(
    { max_tokens: 16000, system: SYSTEM, output_config: { effort: 'low', format: zodOutputFormat(Answer) }, messages: [{ role: 'user', content: blocks.join('\n').trim() }] },
    'sonnet',
    'subscription',
  );
  if (!response.answer) throw new Error('no answer');
  const found = new Map<string, string>();
  for (const { i, dish } of response.answer.items) if (batch[i] && dish.trim() && dish.trim() !== batch[i].dish) found.set(batch[i].key, dish.trim());
  return found;
}

async function main() {
  const flag = (name: string) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : undefined);
  const dry = process.argv.includes('--dry');
  const only = flag('--only')?.split(',');
  const products = readJson<DumpedProduct[]>(PRODUCTS_FILE, []);
  if (products.length === 0) throw new Error(`No products in ${PRODUCTS_FILE}: run catalog-dump first`);
  const onMenus = new Set(products.map((product) => productKey(product.name)));
  // A name the review relabelled keeps that label (refineNames): asking about it would change nothing.
  const reviewed = readJson<Reviews>(REVIEWS_FILE, emptyReviews()).names;
  const names = readJson<Record<string, Classification>>(NAMES_FILE, {});
  const plain = readJson<Record<string, string>>(PLAIN_FILE, {});

  const questions = lostVariants(names, readJson<Families>(FAMILIES_FILE, {}), plain)
    .filter(({ dish }) => !only || only.includes(dish))
    .flatMap(({ dish, variants, keys }) => keys.filter((key) => onMenus.has(key) && !reviewed[key]).map((key) => ({ dish, variants, key })))
    .slice(0, Number(flag('--limit') ?? Infinity));
  const batches = Array.from({ length: Math.ceil(questions.length / NAMES_PER_CALL) }, (_, page) => questions.slice(page * NAMES_PER_CALL, (page + 1) * NAMES_PER_CALL));
  console.log(`${questions.length} names under a base dish to judge, ${batches.length} requests`);

  let moved = 0;
  let failed = 0;
  let done = 0;
  await mapLimit(batches, IN_FLIGHT, async (batch) => {
    try {
      const variants = await ask(batch);
      moved += variants.size;
      for (const { key, dish } of batch) {
        const variant = variants.get(key);
        if (variant) names[key] = { ...names[key], dish: variant };
        else plain[key] = dish;
        if (dry) console.log(`${dish} | ${key} → ${variant ?? '='}`);
      }
    } catch (error) {
      failed += batch.length;
      console.warn(`[split] request failed: ${(error as Error).message.slice(0, 160)}`);
    }
    if (++done % 10 === 0) console.log(`${done}/${batches.length}`);
  });
  // Once, at the end: every answer is already on disk (askClaude), so a run cut short costs nothing.
  if (!dry) {
    await writeFile(NAMES_FILE, stableJson(names));
    await writeFile(PLAIN_FILE, stableJson(plain));
  }
  console.log(`${moved} names moved to their variant, ${questions.length - moved - failed} stay in the base dish, ${failed} left for the next run`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
