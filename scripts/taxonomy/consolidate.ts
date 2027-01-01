/**
 * Step 3: merge dish names that are the same dish written differently
 * ("Milanesa en pan" / "Milanesa al pan", "Empanada de queso y cebolla" /
 * "Empanada de cebolla y queso", "Lahmacun" / "Lahmajun"). The classifier
 * names dishes one batch at a time, so the same dish ends up under several
 * names and its places and prices split across pages.
 *
 * Claude Haiku judges three kinds of candidates: names with the same words
 * (any order, plural, connectors), names that are the same variant of one
 * family ("Cheeseburger" and "Hamburguesa con queso") and, per category, the alphabetical list of
 * names (spelling variants and transliterations sit next to each other). The
 * merges go to data/taxonomy/aliases.json; the most sold name survives (a
 * curated dish's name first), so established URLs stay and the merged ones
 * redirect (build-index.ts writes redirects.json).
 *
 *   npx tsx scripts/taxonomy/consolidate.ts
 */
import { writeFile } from 'node:fs/promises';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import { z } from 'zod';
import { CURATED } from '../../lib/dishes';
import { CATEGORIES, UNINDEXED_CATEGORIES, isDrinkCategory, type CategorySlug, type Classification } from '../../lib/taxonomy/schema';
import { normalize, slugify } from '../../lib/text';
import { mapLimit, askClaude } from './claude';
import { ALIASES_FILE, FAMILIES_FILE, NAMES_FILE, PRODUCTS_FILE, REVIEWS_FILE, labelOf, readJson, readLines, stableJson, type DumpedProduct } from './common';
import { sameVariants, type Families } from './family-tree';
import { GLOSSARY } from './guide';
import { aliasesFromGroups, emptyReviews, mergeComponents, refineLines, refineNames, signatureGroups, type Aliases, type Reviews } from './refine';

/** Names per alphabetical chunk of a category. */
const CHUNK = 150;
/** Same-words groups per request. */
const GROUPS_PER_CALL = 40;
const CONCURRENCY = 12;

const Answer = z.object({ groups: z.array(z.object({ g: z.number().int(), same: z.array(z.array(z.number().int())) })) });
const Verdict = z.object({ groups: z.array(z.object({ g: z.number().int(), parts: z.array(z.object({ names: z.array(z.number().int()), best: z.number().int() })) })) });

/** What makes two dish names one dish; shared by the search and the verification prompts. */
const MERGE_RULES = `- otro orden de palabras ("Empanada de queso y cebolla" = "Empanada de cebolla y queso");
- singular o plural, "de", "con", "a la", "al", "en" de más o de menos ("Pizza muzzarella" = "Pizza de muzzarella"; "Milanesa al pan" = "Milanesa en pan");
- abreviaturas, errores de ortografía o transliteraciones del mismo nombre extranjero ("Lahmacun" = "Lahmajun" = "Lehmeyun"; "Ñoquis" = "Gnocchi").

No juntes platos distintos aunque se parezcan, porque los precios dejarían de ser comparables:
- otro ingrediente, sabor o agregado ("Pizza de jamón" ≠ "Pizza de jamón y morrón"; "Pancho" ≠ "Pancho con panceta"; "Milanesa napolitana" ≠ "Milanesa napolitana con papas fritas");
- otro tamaño, porción o cantidad ("para 2", "familiar", "XL", "mini", "doble", "3 quesos" ≠ "con queso");
- otra preparación o forma de servirlo ("al plato" ≠ "al pan", "Milanesa napolitana con papas fritas" ≠ "Napolitana en pan con fritas", "frita" ≠ "al horno", "Milanesa napolitana" ≠ "Milanesa");
- un plato y una versión con marca o nombre propio del local.
Si dudás, no juntes.

Para bebidas (marcas incluidas):
- son la misma la misma marca y variedad escrita distinto ("Coca cola" = "Coca-Cola" = "Gaseosa Coca-Cola"; "Cappuccino" = "Capuccino" = "Capuchino"; "Espresso" = "Café expreso" = "Café espresso"), y las versiones sin azúcar de una marca entre sí ("Coca-Cola zero" = "Coca-Cola sin azúcar");
- no son la misma: otra marca ("Coca-Cola" ≠ "Pepsi"), una marca y el genérico ("Coca-Cola" ≠ "Refresco de cola"; "Paso de los Toros" ≠ "Refresco de pomelo"), la común y la sin azúcar, light o sin alcohol ("Pepsi" ≠ "Pepsi black"; "Cerveza" ≠ "Cerveza sin alcohol"), otro sabor o cepa ("Vino tannat" ≠ "Vino merlot"), otro tamaño ("Coca-Cola 600 ml" ≠ "Coca-Cola 1,5 L"), frío y caliente ("Latte" ≠ "Latte helado").`;

const SYSTEM = `Unificás el índice de platos y bebidas de un directorio de comida de Uruguay, armado por una clasificación automática que a veces le puso nombres distintos al mismo plato o bebida.

Te paso grupos numerados de nombres de platos, cada uno con cuántos productos de las cartas lo usan. En cada grupo, encontrá los conjuntos de nombres que son exactamente el mismo plato escrito distinto:
${MERGE_RULES}

${GLOSSARY}

Para cada grupo devolvé su número g y en same los conjuntos (cada uno con 2 o más índices de ese grupo) de nombres que son el mismo plato. Un grupo sin nombres iguales va con same vacío.`;

interface Candidate {
  names: string[];
}

async function judge(batch: Candidate[], usage: ReadonlyMap<string, number>): Promise<string[][]> {
  const text = batch.map((group, g) => `Grupo ${g}:\n${group.names.map((name, index) => `  ${index}. ${name} (${usage.get(name) ?? 0})`).join('\n')}`).join('\n\n');
  const response = await askClaude({
    max_tokens: 16000,
    system: SYSTEM,
    output_config: { effort: 'medium', format: zodOutputFormat(Answer) },
    messages: [{ role: 'user', content: text }],
  });
  const sets: string[][] = [];
  for (const group of response.answer?.groups ?? []) {
    const candidate = batch[group.g];
    if (!candidate) continue;
    for (const indexes of group.same) {
      const names = [...new Set(indexes)].map((index) => candidate.names[index]).filter((name): name is string => name !== undefined);
      if (names.length > 1) sets.push(names);
    }
  }
  return sets;
}

const VERIFY_SYSTEM = `Revisás fusiones propuestas para el índice de platos y bebidas de un directorio de comida de Uruguay. Cada grupo numerado trae nombres de platos que una primera pasada juntó como si fueran el mismo plato, con cuántos productos usan cada nombre. Puede haberse equivocado.

Partí cada grupo en partes: cada parte, los nombres que de verdad son el mismo plato. Las reglas:
${MERGE_RULES}

Para cada parte con 2 o más nombres devolvé sus índices en names y en best el índice del nombre mejor escrito para mostrar (ortografía correcta, español rioplatense, sin abreviaturas ni mayúsculas de más; si dos están bien, el más usado). Los nombres que quedan solos no van.

${GLOSSARY}`;

/** Second look at each merged group: splits wrong merges and picks the name to show. */
async function verify(batch: string[][], usage: ReadonlyMap<string, number>): Promise<{ groups: string[][]; best: string[] }> {
  const text = batch.map((group, g) => `Grupo ${g}:\n${group.map((name, index) => `  ${index}. ${name} (${usage.get(name) ?? 0})`).join('\n')}`).join('\n\n');
  const response = await askClaude({
    max_tokens: 16000,
    system: VERIFY_SYSTEM,
    output_config: { effort: 'medium', format: zodOutputFormat(Verdict) },
    messages: [{ role: 'user', content: text }],
  });
  if (!response.answer) throw new Error('no parsed answer');
  const groups: string[][] = [];
  const best: string[] = [];
  for (const answer of response.answer.groups) {
    const group = batch[answer.g];
    if (!group) continue;
    const used = new Set<number>();
    for (const part of answer.parts) {
      // A name goes to one part only; indexes outside the group are dropped.
      const indexes = [...new Set(part.names)].filter((index) => group[index] !== undefined && !used.has(index));
      if (indexes.length < 2) continue;
      indexes.forEach((index) => used.add(index));
      groups.push(indexes.map((index) => group[index]));
      if (indexes.includes(part.best)) best.push(group[part.best]);
    }
  }
  return { groups, best };
}

function mode<T>(values: T[]): T {
  const counts = new Map<T, number>();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1])[0][0];
}

async function main() {
  // --only-drinks: judge only drink names (the dish names were consolidated before; their aliases stay).
  const onlyDrinks = process.argv.includes('--only-drinks');
  const products = readJson<DumpedProduct[]>(PRODUCTS_FILE, []);
  if (products.length === 0) throw new Error(`No products in ${PRODUCTS_FILE}: run catalog-dump first`);
  const previous = readJson<Aliases>(ALIASES_FILE, {});
  const names = refineNames(readJson<Record<string, Classification>>(NAMES_FILE, {}), previous, readJson<Reviews>(REVIEWS_FILE, emptyReviews()));
  const lines = refineLines(readLines(), previous);

  // Products per dish name and the dish's usual category, from the labels as they stand.
  const usage = new Map<string, number>();
  const categories = new Map<string, CategorySlug[]>();
  for (const product of products) {
    const label = labelOf(names, lines, product);
    if (!label?.dish || UNINDEXED_CATEGORIES.has(label.category)) continue;
    if (onlyDrinks && !isDrinkCategory(label.category)) continue;
    usage.set(label.dish, (usage.get(label.dish) ?? 0) + 1);
    categories.set(label.dish, [...(categories.get(label.dish) ?? []), label.category]);
  }
  const dishes = [...usage.keys()];

  const alike = [...signatureGroups(dishes), ...sameVariants(dishes, readJson<Families>(FAMILIES_FILE, {}))];
  const candidates: Candidate[] = alike.map((group) => ({ names: group }));
  const byCategory = new Map<CategorySlug, string[]>();
  for (const dish of dishes) {
    const category = mode(categories.get(dish)!);
    byCategory.set(category, [...(byCategory.get(category) ?? []), dish]);
  }
  for (const [category, list] of byCategory) {
    const sorted = list.sort((a, b) => normalize(a).localeCompare(normalize(b)));
    // Chunks overlap by 10 names so neighbours at a boundary are still compared.
    for (let start = 0; start < sorted.length; start += CHUNK - 10) {
      const names = sorted.slice(start, start + CHUNK);
      if (names.length > 1) candidates.push({ names });
      if (start + CHUNK >= sorted.length) break;
    }
    console.log(`${CATEGORIES[category]}: ${sorted.length} names`);
  }

  // Same-words groups are small: many per request. Category chunks go one per request.
  const batches: Candidate[][] = [];
  const small = candidates.filter((candidate) => candidate.names.length <= 20);
  for (let start = 0; start < small.length; start += GROUPS_PER_CALL) batches.push(small.slice(start, start + GROUPS_PER_CALL));
  for (const candidate of candidates) if (candidate.names.length > 20) batches.push([candidate]);
  console.log(`${dishes.length} dish names, ${candidates.length} candidate groups, ${batches.length} requests`);

  // With --only-drinks the earlier merges of dish names are kept as they are, not judged again.
  const judged = (from: string, to: string) => !onlyDrinks || usage.has(from) || usage.has(to);
  const kept = Object.fromEntries(Object.entries(previous).filter(([from, to]) => !judged(from, to)));
  const sets: string[][] = Object.entries(previous)
    .filter(([from, to]) => judged(from, to))
    .map(([from, to]) => [to, from]);
  let failed = 0;
  let done = 0;
  // Joined in the order asked, not answered: the second pass then sends the same requests when a run is repeated.
  const found = await mapLimit(batches, CONCURRENCY, async (batch) => {
    try {
      return await judge(batch, usage);
    } catch (error) {
      failed++;
      console.warn(`[consolidate] request failed: ${(error as Error).message.slice(0, 160)}`);
      return [];
    } finally {
      if (++done % 10 === 0) console.log(`${done}/${batches.length}`);
    }
  });
  sets.push(...found.flat());

  // Second pass over each merged group: sets that share a name were joined, which can chain two different dishes.
  const components = mergeComponents(sets);
  const verifyBatches: string[][][] = [];
  let current: string[][] = [];
  let size = 0;
  for (const component of components) {
    if (size + component.length > 250 && current.length) {
      verifyBatches.push(current);
      current = [];
      size = 0;
    }
    current.push(component);
    size += component.length;
  }
  if (current.length) verifyBatches.push(current);
  console.log(`verifying ${components.length} merged groups in ${verifyBatches.length} requests`);
  const groups: string[][] = [];
  const best = new Set<string>();
  await mapLimit(verifyBatches, CONCURRENCY, async (batch) => {
    try {
      const verdict = await verify(batch, usage);
      groups.push(...verdict.groups);
      verdict.best.forEach((name) => best.add(name));
    } catch (error) {
      failed++;
      // Nobody looked at these names: they stay as published. No other group has any of them, so this makes no chains with the merges accepted now.
      for (const name of batch.flat()) if (previous[name] !== undefined) kept[name] = previous[name];
      console.warn(`[consolidate] verification failed, its names keep the merges they had: ${(error as Error).message.slice(0, 160)}`);
    }
  });

  const curated = new Set(dishes.filter((dish) => CURATED.some((entry) => entry.slug === slugify(dish))));
  const aliases = { ...kept, ...aliasesFromGroups(groups, usage, curated, best) };
  await writeFile(ALIASES_FILE, stableJson(aliases));
  const merged = Object.keys(aliases).length - Object.keys(previous).length;
  console.log(`${Object.keys(aliases).length} aliases (${merged >= 0 ? '+' : ''}${merged}); ${failed} requests failed (run again to retry them)`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
