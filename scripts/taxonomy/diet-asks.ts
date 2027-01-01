/**
 * Which menu lines may be vegetarian, vegan or gluten free although their menu
 * does not say so, by Claude, asked through the owner's subscription only
 * (never the paid credits). The site lists them with "Preguntar", after the
 * lines that state it (lib/taxonomy/diet-asks.ts).
 *
 * Answers go to data/taxonomy/diet-asks.json, by the line's own words, so only
 * new or changed lines are sent. A line whose photo has been looked at
 * (photos.ts) goes with what the photo shows, as words: the picture itself
 * would cost ten times the requests. Lines whose words settle it (a breaded
 * steak) are not sent, nor drinks: water would lead every list. Sonnet, not
 * Haiku: over 300 lines Haiku missed a fifth of the gluten-free ones and
 * called a pizza ("Solo salsa") gluten free (2026-12-30).
 *
 *   npx tsx scripts/taxonomy/diet-asks.ts [--count] [--limit 500] [--sample] [--tier sonnet] [--redo <regex>] [--out file]
 */
import { writeFile } from 'node:fs/promises';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import { z } from 'zod';
import { askKey, askLetters, openDiets, type DietAsks } from '../../lib/taxonomy/diet-asks';
import { DIET_SLUGS, DRINK_CATEGORIES, UNINDEXED_CATEGORIES, type CategorySlug, type Classification } from '../../lib/taxonomy/schema';
import type { PhotoInsight } from '../../lib/photo-insight';
import type { Lines } from '../../lib/taxonomy/line-labels';
import { productKey } from '../../lib/text';
import { askClaude, mapLimit } from './claude';
import type { ClaudeTier } from './claudeModels';
import { DIET_ASKS_FILE, NAMES_FILE, PHOTOS_FILE, PRODUCTS_FILE, labelOf, pictured, readJson, readLines, stableJson, type DumpedProduct } from './common';
import { GLOSSARY } from './guide';

const BATCH = 60;
/** One subscription, shared with other projects. */
const IN_FLIGHT = 12;
/** Longer descriptions repeat the place's terms. */
const DESCRIPTION = 260;

const Answer = z.object({ lineas: z.number().int(), vegetariano: z.array(z.number().int()), vegano: z.array(z.number().int()), singluten: z.array(z.number().int()) });

const SYSTEM = `Leés líneas de cartas de restaurantes de Uruguay. Ninguna aclara si sirve para una dieta. Decidís cuáles vale la pena que una persona vegetariana, vegana o celíaca le pregunte al local, porque la receta habitual del plato no lleva nada que esa dieta prohíba. El sitio las muestra con la etiqueta "Preguntar".

Devolvés tres listas con los números de las líneas que sirven, leyendo el nombre, la sección y la descripción juntos. Recorré todas las líneas una por una; una línea puede estar en más de una lista o en ninguna:

- vegetariano: la receta habitual no lleva carne, pollo, pescado, mariscos, fiambres ni embutidos. Huevos, lácteos y miel sí van, así que también entran panes, facturas, tortas, budines, galletas, alfajores, postres, helados, pizzas de queso y pastas sin carne. La duda por el caldo, la grasa o el cuajo del queso no lo descarta.
- vegano: la receta habitual tampoco lleva huevos, lácteos, manteca, mayonesa, crema ni miel. Una pasta, un pan dulce, una torta o un postre comunes los llevan: no entran. Un pan común de harina, agua y levadura sí entra.
- singluten: la receta habitual se hace sin trigo, avena, cebada ni centeno. La duda por la contaminación en la cocina o por la freidora no lo descarta.
  Entran, si nada de la línea lo contradice: carnes, pollo y pescado a la plancha, a la parrilla o al horno; papas fritas, puré, papas al horno; ensaladas sin crutones; arroces y risottos; tortilla de papas, omelettes y revueltos; verduras asadas o en conserva; arepas; revuelto gramajo; rolls y nigiris de sushi sin kanikama, tempura ni panko; ceviche; hummus; provoleta; frutas; mousse, flan, arroz con leche, helados de crema o de agua sin galleta; dulces de coco o de dátil.
  No entran: pan, pizza, fainá con harina de trigo, tartas, empanadas, pastas, ñoquis, milanesas, rebozados, croquetas, albóndigas, hamburguesas y sándwiches (llevan pan), chivitos al pan, tortas, budines, alfajores, galletas, wraps, tortillas de trigo, tempura, salsa blanca, salsa de soja en la receta, teriyaki, wok con salsa oriental, kanikama o palitos de cangrejo, cuadrados y tortas con base, bombones con cereal o galleta, cerveza, malta. Una sola cosa con gluten en el plato alcanza para dejarlo afuera.

Reglas:
- La sección dice qué es la línea: "Muzzarella" en "Pizzas" es una pizza, "Capresse" en "Sándwiches" lleva pan, "Vegetariana" en "Tartas" lleva masa.
- Si para servir hubiera que sacar o cambiar un ingrediente, no entra. Si la línea da a elegir entre variantes y alguna no sirve, no entra.
- Un combo, una picada o una bandeja sirve solo si sirven todas sus partes.
- Si el nombre no dice qué lleva ("Promo 3", "Especial de la casa", "Menú del día") y la descripción tampoco, no va en ninguna lista.
- Una línea vegana va también en la lista vegetariana.
- Algunas líneas traen «foto:», lo que se ve en la foto del producto. Agrega lo que el texto calla: si se ve algo que la dieta prohíbe (panceta, pollo, queso, huevo, pan, masa, rebozado, galleta), la línea no entra, aunque sea la guarnición. También dice qué es un plato que el nombre no explica ("Especial de la casa", foto: papas fritas, cheddar). No prueba lo que no se ve: un relleno, una salsa, lo que va a elección.

${GLOSSARY}

En lineas poné cuántas líneas leíste.`;

function flag(name: string): string | undefined {
  const at = process.argv.indexOf(name);
  return at > 0 ? process.argv[at + 1] : undefined;
}

/** A product with the words of its photo. */
type Line = ReturnType<typeof pictured>;

const written = ({ name, section, description, photo }: Line): string =>
  [name, section ? `sección: ${section}` : '', description ? `desc: ${description.replace(/\s+/g, ' ').slice(0, DESCRIPTION)}` : '', photo ? `foto: ${photo}` : '']
    .filter(Boolean)
    .join(' · ');

/** Lines of dishes: not drinks, nor extras, groceries, sets of several things and what is not food. A name nobody has classified yet waits. */
function isDish(product: DumpedProduct, names: Record<string, Classification>, lines: Lines): boolean {
  const label = labelOf(names, lines, product);
  return label !== undefined && label.dish !== null && !UNINDEXED_CATEGORIES.has(label.category as CategorySlug) && !DRINK_CATEGORIES.has(label.category as CategorySlug);
}

async function read(batch: { key: string; product: Line }[], tier: ClaudeTier): Promise<DietAsks> {
  const { answer } = await askClaude(
    {
      max_tokens: 16000,
      system: SYSTEM,
      output_config: { effort: 'low', format: zodOutputFormat(Answer) },
      messages: [{ role: 'user', content: `Líneas:\n${batch.map(({ product }, i) => `${i}. ${written(product)}`).join('\n')}` }],
    },
    tier,
    'subscription',
  );
  if (!answer) return {};
  // An answer that did not go through every line says nothing of the ones it left out. It is on disk by now, so the same question would get it again: asked in halves.
  if (answer.lineas !== batch.length) {
    if (batch.length === 1) return {};
    const middle = Math.ceil(batch.length / 2);
    return { ...(await read(batch.slice(0, middle), tier)), ...(await read(batch.slice(middle), tier)) };
  }
  const vegan = new Set(answer.vegano);
  const vegetarian = new Set([...answer.vegetariano, ...vegan]);
  const glutenFree = new Set(answer.singluten);
  const found: DietAsks = Object.fromEntries(
    batch.map(({ key }, i) => [key, askLetters(DIET_SLUGS.filter((diet) => ({ vegano: vegan, vegetariano: vegetarian, 'sin-tacc': glutenFree })[diet].has(i)))]),
  );
  return found;
}

async function main() {
  const out = flag('--out') ?? DIET_ASKS_FILE;
  const tier = (flag('--tier') ?? 'sonnet') as ClaudeTier;
  const limit = Number(flag('--limit') ?? Infinity);
  const redo = flag('--redo') ? new RegExp(flag('--redo')!) : null;
  const products = readJson<DumpedProduct[]>(PRODUCTS_FILE, []);
  if (products.length === 0) throw new Error(`No products in ${PRODUCTS_FILE}: run catalog-dump first`);
  const names = readJson<Record<string, Classification>>(NAMES_FILE, {});
  const labels = readLines();
  const photos = readJson<Record<string, PhotoInsight>>(PHOTOS_FILE, {});
  const before = readJson<DietAsks>(out, {});

  const lines = new Map<string, Line>();
  /** Line with its photo → the same line by its words alone. */
  const wordsAlone = new Map<string, string>();
  for (const product of products) {
    const line = pictured(product, photos);
    if (!isDish(product, names, labels) || openDiets(line).length === 0) continue;
    lines.set(askKey(line), line);
    if (line.photo) wordsAlone.set(askKey(line), askKey(product));
  }
  // Only the lines still on some menu are kept: descriptions change every week and the site loads the whole file.
  const asks: DietAsks = Object.fromEntries(Object.entries(before).filter(([key]) => lines.has(key)));
  let pending = [...lines].filter(([key, product]) => asks[key] === undefined || redo?.test(productKey(product.name))).map(([key, product]) => ({ key, product }));
  // A stable shuffle by the key itself: a sample of the whole catalog, the same one on every run.
  if (process.argv.includes('--sample')) pending.sort((a, b) => (a.key < b.key ? -1 : 1));
  const total = pending.length;
  pending = pending.slice(0, limit);
  console.log(`${products.length} products, ${lines.size} lines with an open diet, ${total} not read yet, ${pending.length} now with ${tier}`);
  if (process.argv.includes('--count')) return;

  const batches = Array.from({ length: Math.ceil(pending.length / BATCH) }, (_, page) => pending.slice(page * BATCH, (page + 1) * BATCH));
  let missing = 0;
  let done = 0;
  await mapLimit(batches, IN_FLIGHT, async (batch) => {
    try {
      const found = await read(batch, tier);
      Object.assign(asks, found);
      missing += batch.filter(({ key }) => found[key] === undefined).length;
    } catch (error) {
      missing += batch.length;
      console.warn(`[diet-asks] request failed: ${(error as Error).message.slice(0, 160)}`);
    }
    if (++done % 20 === 0) console.log(`${done}/${batches.length}`);
  });
  // What was answered to the words of a line before its photo was looked at counts until it is read with the photo.
  for (const [key, words] of wordsAlone) if (asks[key] === undefined && before[words] !== undefined) asks[words] = before[words];
  // Once, at the end: every answer is already on disk (askClaude), so a run cut short costs nothing.
  await writeFile(out, stableJson(asks));
  const count = (letter: string) => Object.values(asks).filter((letters) => letters.includes(letter)).length;
  console.log(`${Object.keys(asks).length} lines read: ${count('v')} may be vegetarian, ${count('a')} vegan, ${count('g')} gluten free; ${missing} left for the next run`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
