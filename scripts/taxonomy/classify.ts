/**
 * Step 2: label every product name the catalog sells with Claude Haiku
 * (canonical dish, category, cuisine, how rare it is in Uruguay, diets).
 * Only names missing from data/taxonomy/names.json are sent, so weekly runs
 * cost cents.
 *
 *   npx tsx scripts/taxonomy/classify.ts [--limit 500] [--redo <regex>]
 *
 * --redo sends again every known name matching the regex, after a prompt fix
 * ("pulp" re-labels pulpón, a beef cut once taken for octopus).
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import { z } from 'zod';
import { CATEGORY_SLUGS, CUISINE_SLUGS, type Classification } from '../../lib/taxonomy/schema';
import { productKey } from '../../lib/text';
import { MODEL, mapLimit, withClaude } from './claude';
import { NAMES_FILE, PRODUCTS_FILE, readJson, stableJson, type DumpedProduct } from './common';

const BATCH = 60;
const CONCURRENCY = 6;

const Item = z.object({
  i: z.number().int(),
  dish: z.string().nullable(),
  category: z.enum(CATEGORY_SLUGS as [string, ...string[]]),
  cuisine: z.enum(CUISINE_SLUGS as [string, ...string[]]),
  rarity: z.number().int(),
});
const Answer = z.object({ items: z.array(Item) });

const SYSTEM = `Clasificás productos de cartas de restaurantes de Uruguay (delivery). Para cada producto devolvés:

- dish: el nombre genérico del plato en español rioplatense, al nivel en que alguien lo buscaría para comer: sin marca, sin tamaño, sin cantidad, sin "promo", sin nombre del local. Ejemplos: "Milanesa napolitana", "Chivito al pan", "Pizza muzzarella", "Empanada de carne", "Ramen", "Pad thai", "Roll Philadelphia", "Ceviche", "Shawarma de pollo", "Arepa reina pepiada", "Chajá", "Bao de cerdo". Primera letra en mayúscula, el resto en minúscula salvo nombres propios. Usá el mismo nombre para el mismo plato aunque esté escrito distinto. null si no es un plato ni algo de comer o tomar (bolsa, envío, cubiertos, propina, cupón, aderezo suelto sin plato también puede ir con su nombre: "Salsa de ajo").
- category: el tipo de plato. Un agregado o extra de otro plato ("agregá huevo frito", "extra queso") = "salsas-y-extras" con dish null (lista cerrada). Bebidas sin alcohol = "bebidas"; cervezas, vinos y tragos = "bebidas-alcoholicas"; productos envasados o de góndola = "almacen"; combos de varios platos distintos = "combos"; lo que no es comida = "no-comida".
- cuisine: la cocina de origen del plato. Platos de bodegón y minutas rioplatenses = "uruguaya" (milanesa, chivito, pizza de pizzería uruguaya, fainá, torta frita, chajá). Hamburguesas = "estadounidense". Si es genérico y no tiene origen claro, "internacional".
- rarity: qué tan difícil es encontrarlo en Uruguay (no qué tan exótico es en su país):
  0 = clásico que hay en cualquier rotisería, pizzería, parrilla o bar (milanesa, chivito, pizza, empanadas, hamburguesa, papas fritas, refrescos, helado, alfajor).
  1 = habitual pero de nicho: lo venden muchos lugares de un tipo (rolls de sushi clásicos, tacos, burritos, wok, poke, wraps, ensaladas gourmet, pastas rellenas, sorrentinos).
  2 = poco común en Uruguay: cocinas con poca presencia o platos de autor (ramen, bao, gyozas, shawarma, falafel, arepas, ceviche, curry, pad thai, kebab, tequeños, bibimbap, chipá, coxinha, pastel de nata).
  3 = exótico o rarísimo en Uruguay: casi nadie lo vende (pho, laksa, okonomiyaki, takoyaki, mole poblano, injera, pupusas, cocina de Etiopía o Filipinas, carnes poco usuales como ciervo, jabalí, yacaré, conejo, pulpo como plato principal, insectos).
Glosario uruguayo (no lo confundas):
- "pulpón", "pulpa", "pulpa de vacío" son cortes de carne vacuna, no pulpo; "pulpa de bondiola" es cerdo. "Pulpo" es el molusco.
- "chivito" = sándwich o plato de lomo; "pancho" = hot dog; "milanga" = milanesa; "muzza" = pizza muzzarella; "torta frita" = masa frita; "chajá" y "Martín Fierro" = postres; "pascualina" = tarta de acelga; "olímpico" y "sándwich caliente" = sándwiches; "capeletis", "sorrentinos" = pastas rellenas.
Respondé un item por producto, con el mismo número i que trae.`;

function describe(product: DumpedProduct): string {
  const extra = [product.section ? `sección: ${product.section}` : null, product.description ? `desc: ${product.description.slice(0, 120)}` : null].filter(Boolean).join(' · ');
  return `${product.name}${extra ? ` (${extra})` : ''}`;
}

async function classifyBatch(batch: { key: string; product: DumpedProduct }[]): Promise<Map<string, Classification>> {
  const lines = batch.map((entry, index) => `${index}. ${describe(entry.product)}`).join('\n');
  const response = await withClaude((client) =>
    client.messages.parse({
      model: MODEL,
      max_tokens: 16000,
      system: SYSTEM,
      output_config: { effort: 'low', format: zodOutputFormat(Answer) },
      messages: [{ role: 'user', content: `Productos:\n${lines}` }],
    }),
  );
  const answer = response.parsed_output;
  const result = new Map<string, Classification>();
  if (!answer) return result;
  for (const item of answer.items) {
    const entry = batch[item.i];
    if (!entry) continue;
    result.set(entry.key, {
      dish: item.dish?.trim() || null,
      category: item.category as Classification['category'],
      cuisine: item.cuisine as Classification['cuisine'],
      rarity: Math.max(0, Math.min(3, item.rarity)) as Classification['rarity'],
    });
  }
  return result;
}

async function main() {
  const limitFlag = process.argv.indexOf('--limit');
  const limit = limitFlag > 0 ? Number(process.argv[limitFlag + 1]) : Infinity;
  const redoFlag = process.argv.indexOf('--redo');
  const redo = redoFlag > 0 ? new RegExp(process.argv[redoFlag + 1]) : null;

  const products = readJson<DumpedProduct[]>(PRODUCTS_FILE, []);
  if (products.length === 0) throw new Error(`No products in ${PRODUCTS_FILE}: run catalog-dump first`);
  const names = readJson<Record<string, Classification>>(NAMES_FILE, {});
  if (redo) {
    const again = Object.keys(names).filter((key) => redo.test(key));
    for (const key of again) delete names[key];
    console.log(`--redo ${redo}: ${again.length} names sent again`);
  }

  // One representative product per key: the one with most context.
  const pending = new Map<string, DumpedProduct>();
  for (const product of products) {
    const key = productKey(product.name);
    if (!key || names[key]) continue;
    const known = pending.get(key);
    if (!known || (!known.section && product.section) || (!known.description && product.description)) pending.set(key, product);
  }
  const todo = [...pending.entries()].slice(0, limit).map(([key, product]) => ({ key, product }));
  console.log(`${Object.keys(names).length} names known, ${pending.size} new, classifying ${todo.length}`);

  const batches: (typeof todo)[] = [];
  for (let start = 0; start < todo.length; start += BATCH) batches.push(todo.slice(start, start + BATCH));

  let done = 0;
  let missing = 0;
  await mapLimit(batches, CONCURRENCY, async (batch) => {
    try {
      const labels = await classifyBatch(batch);
      for (const { key } of batch) {
        const label = labels.get(key);
        if (label) names[key] = label;
        else missing++;
      }
    } catch (error) {
      missing += batch.length;
      console.warn(`[classify] batch failed: ${(error as Error).message.slice(0, 160)}`);
    }
    done += batch.length;
    if (done % (BATCH * 10) === 0 || done === todo.length) {
      console.log(`${done}/${todo.length}`);
      await save(names);
    }
  });
  await save(names);
  console.log(`done: ${Object.keys(names).length} names classified, ${missing} left for the next run`);
}

/** Writes one at a time: workers reach a checkpoint concurrently. */
let saving: Promise<void> = Promise.resolve();
function save(names: Record<string, Classification>): Promise<void> {
  saving = saving.then(async () => {
    await mkdir(dirname(NAMES_FILE), { recursive: true });
    await writeFile(NAMES_FILE, stableJson(names));
  });
  return saving;
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
