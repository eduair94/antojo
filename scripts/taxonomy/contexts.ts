/**
 * Step 2c: one name, several dishes. The classifier labels each product name
 * once, by one line that has it, but "New York" is a sushi roll in most
 * places, a pizza in others and a breakfast in one. Here Claude sees, for each
 * name found under more than one menu section, its sections with what the
 * menus say there, and names the ones that are something else.
 *
 * What a section is goes to data/taxonomy/lines.json (read by the site,
 * lib/taxonomy/line-labels.ts); a name whose label was not what most places
 * sell under it gets the right one in names.json. Judged contexts are kept in
 * lines-checked.json, so weekly runs only ask about new ones. Through the
 * owner's subscription only (never the paid credits).
 *
 *   npx tsx scripts/taxonomy/contexts.ts [--only "new york,napolitana"] [--limit 500] [--dry]
 *
 * --dry prints what would change and writes nothing.
 */
import { writeFile } from 'node:fs/promises';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import { z } from 'zod';
import { CATEGORY_SLUGS, CUISINE_SLUGS, type Classification } from '../../lib/taxonomy/schema';
import { productKey } from '../../lib/text';
import { askClaude, mapLimit } from './claude';
import {
  ALIASES_FILE,
  CHECKED_LINES_FILE,
  FAMILIES_FILE,
  LINES_FILE,
  NAMES_FILE,
  PRODUCTS_FILE,
  REPEATED_FILE,
  REVIEWS_FILE,
  linesJson,
  readJson,
  readLines,
  stableJson,
  type DumpedProduct,
} from './common';
import type { Families } from './family-tree';
import { CATEGORY_GUIDE, CUISINE_GUIDE, GLOSSARY, RARITY_GUIDE } from './guide';
import { ambiguousNames, pendingContexts, settle, type Checked, type Context, type NameContexts } from './line-contexts';
import { emptyReviews, refineNames, type Aliases, type Reviews } from './refine';

const CONTEXTS_PER_CALL = 70;
const SAMPLES = 2;
const DESCRIPTION = 110;
/** The same as classify.ts: under the gateway's 60 requests a minute. */
const IN_FLIGHT = 12;

const Answer = z.object({
  /** How many lines it went through: an answer that stopped early says nothing of the rest. */
  leidas: z.number().int(),
  distintos: z.array(
    z.object({
      i: z.number().int(),
      dish: z.string().nullable(),
      category: z.enum(CATEGORY_SLUGS as [string, ...string[]]),
      cuisine: z.enum(CUISINE_SLUGS as [string, ...string[]]),
      rarity: z.number().int(),
    }),
  ),
});

const SYSTEM = `Revisás el índice de platos de un directorio de comida de Uruguay. Un mismo nombre de producto puede ser platos distintos según la carta: "New York" es un roll en la sección "Rolls", una pizza en "Pizzas" y un desayuno en "Brunch"; "Napolitana" es una milanesa en "Milanesas" y una empanada en "Empanadas".

Te paso nombres de productos. De cada uno, el plato que el índice le da hoy y, numeradas, las secciones de carta donde aparece, con ejemplos de su descripción.

En leidas poné cuántas líneas numeradas leíste (todas). En distintos devolvé sólo las líneas que NO son el plato que el índice da hoy, con su número i y:
- dish: el nombre genérico del plato en español rioplatense, al nivel en que alguien lo buscaría: qué es y cuál ("Pizza napolitana", "Milanesa napolitana", "Roll Nueva York", "Hamburguesa clásica", "Empanada caprese", "Helado de vainilla"). Sin marca, tamaño, cantidad, "promo" ni nombre del local. Primera letra en mayúscula, el resto en minúscula salvo nombres propios. El mismo nombre para el mismo plato. null si no es algo de comer o tomar, o si es un agregado de otro plato.
${CATEGORY_GUIDE}
${CUISINE_GUIDE}
${RARITY_GUIDE}

Reglas:
- Mandan la sección y la descripción, no el plato que el índice da hoy: puede estar mal para todas sus líneas.
- No devuelvas una línea si su sección y su descripción no dicen qué es, o si dudás.
- No devuelvas una línea que es el mismo plato con otra palabra, otro tamaño u otra guarnición.
- Un nombre de fantasía en una sección clara es el plato de esa sección: "La Bestia" en "Hamburguesas" es "Hamburguesa".

${GLOSSARY}`;

interface Question extends Context {
  name: string;
  label: Classification;
}

function written({ products }: Context): string {
  const section = products[0].section?.trim();
  const samples = [...new Set(products.map(({ description }) => description?.replace(/\s+/g, ' ').trim().slice(0, DESCRIPTION)).filter((text): text is string => Boolean(text)))];
  return [section ? `sección "${section}"` : 'sin sección', ...samples.slice(0, SAMPLES).map((text) => `desc: ${text}`)].join(' · ');
}

async function ask(batch: Question[]): Promise<Map<string, Classification>> {
  const blocks: string[] = [];
  let current = '';
  batch.forEach((question, i) => {
    if (question.name !== current) blocks.push(`\nNombre: ${question.products[0].name}\nHoy: ${question.label.dish} (${question.label.category})`);
    current = question.name;
    blocks.push(`${i}. ${written(question)}`);
  });
  const { answer, fallback } = await askClaude(
    { max_tokens: 16000, system: SYSTEM, output_config: { effort: 'low', format: zodOutputFormat(Answer) }, messages: [{ role: 'user', content: blocks.join('\n').trim() }] },
    'sonnet',
    'subscription',
  );
  if (!answer) throw new Error('no answer');
  // The answer is on disk by now, so the same question would get it again: asked in halves.
  if (answer.leidas !== batch.length) {
    if (batch.length === 1) throw new Error('the line was not read');
    const middle = Math.ceil(batch.length / 2);
    return new Map([...(await ask(batch.slice(0, middle))), ...(await ask(batch.slice(middle)))]);
  }
  const found = new Map<string, Classification>();
  for (const item of answer.distintos) {
    const question = batch[item.i];
    if (!question) continue;
    found.set(question.key, {
      dish: item.dish?.trim() || null,
      category: item.category as Classification['category'],
      cuisine: item.cuisine as Classification['cuisine'],
      rarity: Math.max(0, Math.min(3, item.rarity)) as Classification['rarity'],
      ...(fallback ? { by: fallback } : {}),
    });
  }
  return found;
}

async function main() {
  const flag = (name: string) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : undefined);
  const dry = process.argv.includes('--dry');
  const only = flag('--only')?.split(',').map(productKey);
  const dumped = readJson<DumpedProduct[]>(PRODUCTS_FILE, []);
  if (dumped.length === 0) throw new Error(`No products in ${PRODUCTS_FILE}: run catalog-dump first`);
  const products = dumped.concat(readJson<DumpedProduct[]>(REPEATED_FILE, []));
  const stored = readJson<Record<string, Classification>>(NAMES_FILE, {});
  const reviews = readJson<Reviews>(REVIEWS_FILE, emptyReviews());
  const names = refineNames(stored, readJson<Aliases>(ALIASES_FILE, {}), reviews);
  const lines = readLines();
  const checked = readJson<Checked>(CHECKED_LINES_FILE, {});

  const entries: NameContexts[] = ambiguousNames(products, names, readJson<Families>(FAMILIES_FILE, {})).filter(({ name }) => !only || only.includes(name));
  const questions: Question[] = entries
    .flatMap((entry) => pendingContexts(entry, lines, checked).map((context) => ({ ...context, name: entry.name, label: entry.label })))
    .slice(0, Number(flag('--limit') ?? Infinity));
  const batches = Array.from({ length: Math.ceil(questions.length / CONTEXTS_PER_CALL) }, (_, page) => questions.slice(page * CONTEXTS_PER_CALL, (page + 1) * CONTEXTS_PER_CALL));
  console.log(`${entries.length} names in more than one context, ${questions.length} contexts to judge, ${batches.length} requests`);
  if (process.argv.includes('--count')) return;

  const answers = new Map<string, Classification>();
  const judged = new Set<string>();
  let failed = 0;
  let done = 0;
  await mapLimit(batches, IN_FLIGHT, async (batch) => {
    try {
      const found = await ask(batch);
      for (const { key } of batch) judged.add(key);
      for (const [key, label] of found) answers.set(key, label);
    } catch (error) {
      failed += batch.length;
      console.warn(`[contexts] request failed: ${(error as Error).message.slice(0, 160)}`);
    }
    if (++done % 10 === 0) console.log(`${done}/${batches.length}`);
  });

  let renamed = 0;
  let labelled = 0;
  const settled = new Set(reviews.checked);
  for (const entry of entries) {
    // A name with questions left unanswered waits: its most sold dish is not known yet.
    if (!entry.contexts.some(({ key }) => judged.has(key)) || pendingContexts(entry, lines, checked).some(({ key }) => !judged.has(key))) continue;
    const { label, labels } = settle(entry, answers, lines);
    if (label !== entry.label) {
      renamed++;
      if (dry) console.log(`${entry.name}: ${entry.label.dish} → ${label.dish}`);
      stored[entry.name] = label;
      if (reviews.names[entry.name]) reviews.names[entry.name] = label;
      settled.add(entry.name);
    }
    for (const [key, own] of Object.entries(labels)) {
      if (own) {
        labelled++;
        lines.labels[key] = own;
        if (dry) console.log(`  ${key} → ${own.dish} (${own.category})`);
      } else {
        delete lines.labels[key];
        checked[key] = productKey(label.dish ?? '');
      }
    }
  }
  // Once, at the end: every answer is already on disk (askClaude), so a run cut short costs nothing.
  if (!dry) {
    await writeFile(NAMES_FILE, stableJson(stored));
    await writeFile(LINES_FILE, linesJson(lines));
    await writeFile(CHECKED_LINES_FILE, stableJson(checked));
    await writeFile(REVIEWS_FILE, JSON.stringify({ ...reviews, checked: [...settled].sort((a, b) => (a < b ? -1 : Number(a > b))) }, null, 1) + '\n');
  }
  console.log(`${renamed} names with another dish, ${labelled} contexts with a label of their own, ${failed} left for the next run`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
