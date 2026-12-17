/**
 * Step 4: one factual sentence per dish that has a page worth reading
 * (sold in 2+ places, or rare), written by Claude Haiku. Only dishes without a
 * summary are sent. Rebuilds the index afterwards.
 *
 *   npx tsx scripts/taxonomy/describe.ts
 */
import { writeFile } from 'node:fs/promises';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import { z } from 'zod';
import { CUISINES, type DishEntry } from '../../lib/taxonomy/schema';
import { writeIndex } from './build-index';
import { MODEL, mapLimit, withClaude } from './claude';
import { DISHES_FILE, SUMMARIES_FILE, readJson, stableJson } from './common';

const BATCH = 40;
const CONCURRENCY = 4;

const Answer = z.object({ items: z.array(z.object({ i: z.number().int(), summary: z.string() })) });

const SYSTEM = `Escribís, para un directorio de comida de Uruguay, una sola oración en español rioplatense que diga qué es cada plato o bebida: ingredientes principales (para una bebida de marca, qué tipo de bebida es) y, si es de otra cocina, de dónde viene. Máximo 25 palabras. Sin opiniones ("delicioso"), sin hablar de precios, locales ni de Uruguay, sin inventar: si el nombre es ambiguo, describí la versión más común. Respondé un item por plato con el mismo número i.`;

export function needsSummary(dish: DishEntry): boolean {
  return dish.vendors >= 2 || dish.rarity >= 2;
}

async function main() {
  const dishes = readJson<DishEntry[]>(DISHES_FILE, []);
  const summaries = readJson<Record<string, string>>(SUMMARIES_FILE, {});
  const todo = dishes.filter((dish) => needsSummary(dish) && !summaries[dish.slug]);
  console.log(`${todo.length} dishes and drinks to describe`);

  const batches: DishEntry[][] = [];
  for (let start = 0; start < todo.length; start += BATCH) batches.push(todo.slice(start, start + BATCH));

  await mapLimit(batches, CONCURRENCY, async (batch) => {
    const lines = batch.map((dish, index) => `${index}. ${dish.name} (cocina ${CUISINES[dish.cuisine]}; así aparece en cartas: ${dish.names.slice(0, 3).join(' / ')})`).join('\n');
    try {
      const response = await withClaude((client) =>
        client.messages.parse({
          model: MODEL,
          max_tokens: 8000,
          system: SYSTEM,
          output_config: { effort: 'low', format: zodOutputFormat(Answer) },
          messages: [{ role: 'user', content: `Platos:\n${lines}` }],
        }),
      );
      for (const item of response.parsed_output?.items ?? []) {
        const dish = batch[item.i];
        if (dish && item.summary.trim()) summaries[dish.slug] = item.summary.trim();
      }
    } catch (error) {
      console.warn(`[describe] batch failed: ${(error as Error).message.slice(0, 160)}`);
    }
  });
  await writeFile(SUMMARIES_FILE, stableJson(summaries));
  const rebuilt = await writeIndex();
  console.log(`${Object.keys(summaries).length} summaries; index rebuilt with ${rebuilt.length} dishes`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
