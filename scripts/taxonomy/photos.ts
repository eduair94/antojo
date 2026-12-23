/**
 * Looks at every product photo of the catalog once with Claude Haiku and
 * records what can be told from the picture: whether it is a real photo of
 * the dish or a stock image, logo or placeholder, whether it shows what the
 * product's name says, how appetising it is, how it is served, the portion
 * and the ingredients in sight. Keyed by photo, so a photo shared by many
 * products (chains) is looked at once; only photos missing from
 * data/taxonomy/photos.json are sent.
 *
 *   npx tsx scripts/taxonomy/photos.ts [--limit 100] [--sample] [--match <regex>] [--redo <ids file>]
 *
 * --sample takes the photos in a fixed shuffled order (a pilot that is not
 * all from the first places of the dump); --match only photos whose product
 * names match the regex; --redo looks again at the photos listed (one id per
 * line), after a prompt change.
 */
import { readFileSync } from 'node:fs';
import { mkdir, rename, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import { z } from 'zod';
import { thumbnail } from '../../lib/format';
import { PHOTO_KINDS, PHOTO_PORTIONS, PHOTO_SERVINGS, photoId, type PhotoInsight } from '../../lib/photo-insight';
import { productKey } from '../../lib/text';
import type { Classification } from '../../lib/taxonomy/schema';
import { mapLimit, withClaude } from './claude';
import { NAMES_FILE, PRODUCTS_FILE, ROOT, readJson, stableJson, type DumpedProduct } from './common';

export const PHOTOS_FILE = join(ROOT, 'data', 'taxonomy', 'photos.json');

/** Photos per request: one system prompt shared by several pictures. */
const BATCH = 6;
const CONCURRENCY = 6;
/** Width asked of the menus' CDN: enough to judge a dish, ~200 image tokens. */
const WIDTH = 384;

const Item = z.object({
  i: z.number().int(),
  kind: z.enum(PHOTO_KINDS),
  matches: z.boolean(),
  seen: z.string(),
  appeal: z.number().int(),
  serving: z.enum(PHOTO_SERVINGS),
  portion: z.enum(PHOTO_PORTIONS),
  pieces: z.number().int().nullable(),
  ingredients: z.array(z.string()),
});
const Answer = z.object({ items: z.array(Item) });

const SYSTEM = `Mirás fotos de productos de cartas de delivery de Uruguay. Cada foto viene con el número i, el nombre del producto en la carta y el plato al que lo asignamos. Para cada foto devolvés:

- kind: "foto" si es una foto del producto preparado, aunque esté sacada sobre fondo blanco; "generica" si es la foto oficial de un producto de marca envasado (lata, botella, paquete de golosina o de supermercado) o una imagen de banco de imágenes que claramente no es de este local; "ilustracion" si es un dibujo o render; "logo" si es el logo o un cartel con texto; "sin_comida" si no muestra comida ni bebida.
- matches: true si lo que se ve es del mismo tipo que el "plato asignado": se ignoran la marca, el tamaño, la cantidad, la variante y los ingredientes secundarios (un "Roll de sushi" asignado y se ven piezas de sushi: true; una "Lasaña" asignada con espinaca de más: true; "Gaseosa" asignada y se ve una lata de gaseosa: true). false solo si se ve otro tipo de plato (asignado "Tiramisú" y se ve una pizza, una milanesa o una galletita; asignado "Roll de sushi" y se ve un rollo dulce de canela o un wrap). Si no hay plato asignado, true cuando se ve lo que dice el nombre. Si es logo o no se ve comida, false.
- seen: qué se ve, en 2 a 6 palabras en español rioplatense ("alfajor de chocolate", "8 piezas de sushi", "milanesa con papas fritas").
- appeal: de 1 a 5, qué tan apetitosa y bien sacada está la foto: 1 oscura, borrosa o poco apetitosa; 3 correcta; 5 nítida, bien iluminada, dan ganas de pedirla. Juzgás la foto, no el plato.
- serving: "plato" si está servido en plato o tabla; "envase" si está en caja, bandeja descartable o envoltorio; "mano" si alguien lo sostiene; "otro".
- portion: "individual", "para_compartir" (bandeja grande, varias porciones, pizza entera para varios) o "no_se_ve".
- pieces: cuántas unidades se pueden contar (piezas de sushi, empanadas, porciones), o null si no aplica o no se puede contar.
- ingredients: hasta 6 ingredientes que se ven claramente, en minúscula y singular ("palta", "salmón", "queso", "huevo frito", "papas fritas"). Lista vacía si no se distinguen.

No inventes lo que no se ve. Respondé un item por foto, con el mismo número i.`;

interface Usage {
  input: number;
  output: number;
  requests: number;
}

interface PhotoTask {
  id: string;
  url: string;
  names: string[];
  dish: string | null;
}

async function lookBatch(batch: PhotoTask[], usage: Usage): Promise<Map<string, PhotoInsight>> {
  const content: Array<{ type: 'text'; text: string } | { type: 'image'; source: { type: 'url'; url: string } }> = [];
  batch.forEach((task, index) => {
    const names = task.names.slice(0, 3).join(' | ');
    content.push({ type: 'text', text: `Foto ${index}. Producto: ${names}. Plato asignado: ${task.dish ?? 'sin plato'}.` });
    content.push({ type: 'image', source: { type: 'url', url: thumbnail(task.url, WIDTH / 2) } });
  });
  const response = await withClaude((client, model) =>
    client.messages.parse({
      model,
      max_tokens: 4000,
      system: SYSTEM,
      thinking: { type: 'disabled' },
      output_config: { effort: 'low', format: zodOutputFormat(Answer) },
      messages: [{ role: 'user', content }],
    }),
  );
  usage.input += response.usage.input_tokens + (response.usage.cache_read_input_tokens ?? 0) + (response.usage.cache_creation_input_tokens ?? 0);
  usage.output += response.usage.output_tokens;
  usage.requests++;
  const result = new Map<string, PhotoInsight>();
  for (const item of response.parsed_output?.items ?? []) {
    const task = batch[item.i];
    if (!task) continue;
    result.set(task.id, {
      kind: item.kind,
      matches: item.matches,
      seen: item.seen.trim().slice(0, 60),
      appeal: Math.max(1, Math.min(5, item.appeal)),
      serving: item.serving,
      portion: item.portion,
      pieces: item.pieces !== null && item.pieces > 0 && item.pieces < 200 ? item.pieces : null,
      ingredients: [...new Set(item.ingredients.map((name) => name.trim().toLowerCase()).filter(Boolean))].slice(0, 6),
    });
  }
  return result;
}

/** A fixed shuffle (mulberry32), so two pilots look at the same photos. */
function shuffled<T>(items: T[], seed = 20261221): T[] {
  const copy = [...items];
  let state = seed;
  const random = () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  for (let index = copy.length - 1; index > 0; index--) {
    const other = Math.floor(random() * (index + 1));
    [copy[index], copy[other]] = [copy[other], copy[index]];
  }
  return copy;
}

async function main() {
  const flag = (name: string) => {
    const at = process.argv.indexOf(name);
    return at > 0 ? process.argv[at + 1] : undefined;
  };
  const limit = Number(flag('--limit') ?? Infinity);
  const match = flag('--match') ? new RegExp(flag('--match')!, 'i') : null;
  const sample = process.argv.includes('--sample');

  const products = readJson<DumpedProduct[]>(PRODUCTS_FILE, []);
  if (products.length === 0) throw new Error(`No products in ${PRODUCTS_FILE}: run catalog-dump first`);
  const names = readJson<Record<string, Classification>>(NAMES_FILE, {});
  const photos = readJson<Record<string, PhotoInsight>>(PHOTOS_FILE, {});
  const redoFile = flag('--redo');
  if (redoFile) {
    const again = readFileSync(redoFile, 'utf8').split(/\r?\n/).filter(Boolean);
    for (const id of again) delete photos[id];
    console.log(`--redo: ${again.length} photos looked at again`);
  }
  const only = redoFile ? new Set(readFileSync(redoFile, 'utf8').split(/\r?\n/).filter(Boolean)) : null;

  const byPhoto = new Map<string, PhotoTask>();
  for (const product of products) {
    // Photos of restaurants' own sites have no stable id: two sites can both have a "muzza.jpg".
    if (!product.image || product.ownMenu) continue;
    const id = photoId(product.image);
    if (!id || photos[id] || (only && !only.has(id))) continue;
    const task = byPhoto.get(id) ?? { id, url: product.image, names: [], dish: names[productKey(product.name)]?.dish ?? null };
    if (!task.names.includes(product.name)) task.names.push(product.name);
    byPhoto.set(id, task);
  }
  let pending = [...byPhoto.values()];
  if (match) pending = pending.filter((task) => task.names.some((name) => match.test(name)));
  if (sample) pending = shuffled(pending);
  const todo = pending.slice(0, limit);
  console.log(`${Object.keys(photos).length} photos known, ${byPhoto.size} new, looking at ${todo.length}`);

  const batches: PhotoTask[][] = [];
  for (let start = 0; start < todo.length; start += BATCH) batches.push(todo.slice(start, start + BATCH));

  const usage: Usage = { input: 0, output: 0, requests: 0 };
  const started = Date.now();
  let done = 0;
  let missing = 0;
  const look = async (batch: PhotoTask[]): Promise<void> => {
    try {
      const seen = await lookBatch(batch, usage);
      for (const task of batch) {
        const insight = seen.get(task.id);
        if (insight) photos[task.id] = insight;
        else missing++;
      }
    } catch (error) {
      const message = (error as Error).message;
      // One photo the API cannot download fails its whole batch: look at the others one by one.
      if (batch.length > 1 && (message.includes('media_download_failed') || message.includes('Unable to download'))) {
        for (const task of batch) await look([task]);
        return;
      }
      missing += batch.length;
      console.warn(`[photos] ${batch.length === 1 ? `photo ${batch[0].id}` : 'batch'} failed: ${message.slice(0, 200)}`);
    }
  };
  await mapLimit(batches, CONCURRENCY, async (batch) => {
    await look(batch);
    done += batch.length;
    if (done % (BATCH * 20) === 0 || done === todo.length) {
      console.log(`${done}/${todo.length}`);
      await save(photos);
    }
  });
  await save(photos);
  const seconds = (Date.now() - started) / 1000;
  // Haiku 5.5 list prices: USD 0.10 per million input tokens, 0.50 per million output tokens.
  const cost = (usage.input * 0.1 + usage.output * 0.5) / 1e6;
  console.log(
    `done in ${seconds.toFixed(0)} s: ${todo.length - missing} photos, ${missing} left; ${usage.requests} requests, ` +
      `${usage.input} input + ${usage.output} output tokens = USD ${cost.toFixed(4)} (${((cost / Math.max(1, todo.length - missing)) * 1000).toFixed(3)} per 1000 photos)`,
  );
}

/** Writes one at a time: workers reach a checkpoint concurrently. */
let saving: Promise<void> = Promise.resolve();
function save(photos: Record<string, PhotoInsight>): Promise<void> {
  saving = saving.then(async () => {
    await mkdir(dirname(PHOTOS_FILE), { recursive: true });
    // Swapped in whole: a run stopped halfway leaves the last complete file, which is still worth keeping.
    await writeFile(`${PHOTOS_FILE}.part`, stableJson(photos as unknown as Record<string, unknown>));
    await rename(`${PHOTOS_FILE}.part`, PHOTOS_FILE);
  });
  return saving;
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
