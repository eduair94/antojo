/**
 * Step 5: which family each dish belongs to and which variant of it it is
 * ("Empanada de jamón y queso" → Empanada, "Jamón y queso"), by Claude, asked
 * through the owner's subscription only (never the paid credits).
 *
 * Answers go to data/taxonomy/families.json, by dish slug; build-index.ts
 * turns them into the tree of the site. Only dishes without an answer are
 * sent. The most sold dishes of each category go first, and the families they
 * give are shown to the requests that follow, so that all of them write a
 * family the same way. Sonnet, not Haiku: over 300 dishes Haiku made
 * "Chivito al pan" a family of its own (2026-12-26).
 *
 *   npx tsx scripts/taxonomy/families.ts [--category empanadas,postres] [--tier sonnet] [--redo] [--limit 500] [--out file]
 */
import { writeFile } from 'node:fs/promises';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import { z } from 'zod';
import { CATEGORIES, type CategorySlug, type DishEntry } from '../../lib/taxonomy/schema';
import { normalize } from '../../lib/text';
import { askClaude, mapLimit } from './claude';
import { DISHES_FILE, FAMILIES_FILE, readJson, stableJson } from './common';
import type { Families } from './family-tree';
import { FAMILY_GUIDE, GLOSSARY } from './guide';
import type { ClaudeTier } from './claudeModels';

const BATCH = 120;
/** One subscription, shared with other projects. */
const IN_FLIGHT = 6;
/** Families shown to a request as already in use. */
const KNOWN_SHOWN = 80;

const Answer = z.object({ items: z.array(z.object({ i: z.number().int(), family: z.string(), variant: z.string().nullable() })) });

const SYSTEM = `Ordenás el índice de platos de un directorio de comida de Uruguay en familias y variantes: dentro de "Empanada" van las de carne, pollo, jamón y queso; dentro de "Torta", la de chocolate y la de ricota.

Te paso platos numerados de una misma categoría. Para cada uno devolvés:
${FAMILY_GUIDE}

${GLOSSARY}

Si te paso familias en uso, usá esos nombres tal cual cuando el plato sea de una de ellas; si no es de ninguna, poné la suya. Respondé un item por plato, con su mismo número i.`;

function flag(name: string): string | undefined {
  const at = process.argv.indexOf(name);
  return at > 0 ? process.argv[at + 1] : undefined;
}

/** The families in use, the ones with most dishes first. */
function familiesInUse(dishes: readonly DishEntry[], families: Families): string[] {
  const uses = new Map<string, number>();
  for (const { slug } of dishes) {
    const family = families[slug]?.family;
    if (family) uses.set(family, (uses.get(family) ?? 0) + 1);
  }
  return [...uses].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([family]) => family);
}

async function askFamilies(category: CategorySlug, batch: DishEntry[], known: string[], tier: ClaudeTier): Promise<Families> {
  const response = await askClaude(
    {
      max_tokens: 16000,
      system: SYSTEM,
      output_config: { effort: 'low', format: zodOutputFormat(Answer) },
      messages: [
        {
          role: 'user',
          content: `Categoría: ${CATEGORIES[category]}\n${known.length ? `Familias en uso: ${known.join(', ')}\n` : ''}Platos:\n${batch.map((dish, i) => `${i}. ${dish.name}`).join('\n')}`,
        },
      ],
    },
    tier,
    'subscription',
  );
  const labels: Families = {};
  for (const { i, family, variant } of response.answer?.items ?? []) {
    if (batch[i] && family.trim()) labels[batch[i].slug] = { family: family.trim(), variant: variant?.trim() || null };
  }
  return labels;
}

async function main() {
  const out = flag('--out') ?? FAMILIES_FILE;
  const tier = (flag('--tier') ?? 'sonnet') as ClaudeTier;
  const only = flag('--category')?.split(',');
  const limit = Number(flag('--limit') ?? Infinity);
  const dishes = readJson<DishEntry[]>(DISHES_FILE, []).filter((dish) => !dish.drinkType);
  const families = readJson<Families>(out, {});
  const pending = dishes.filter((dish) => (process.argv.includes('--redo') || !families[dish.slug]) && (!only || only.includes(dish.category))).slice(0, limit);

  const byCategory = new Map<CategorySlug, DishEntry[]>();
  for (const dish of pending) byCategory.set(dish.category, [...(byCategory.get(dish.category) ?? []), dish]);
  console.log(`${dishes.length} dishes, ${pending.length} without a family, in ${byCategory.size} categories`);

  let missing = 0;
  const run = async (category: CategorySlug, batch: DishEntry[], known: string[]) => {
    try {
      const labels = await askFamilies(category, batch, known, tier);
      Object.assign(families, labels);
      missing += batch.filter((dish) => !labels[dish.slug]).length;
    } catch (error) {
      missing += batch.length;
      console.warn(`[families] request failed: ${(error as Error).message.slice(0, 160)}`);
    }
  };
  const known = (category: CategorySlug) =>
    familiesInUse(
      dishes.filter((dish) => dish.category === category),
      families,
    ).slice(0, KNOWN_SHOWN);

  const first = [...byCategory].map(([category, list]) => ({ category, batch: list.slice(0, BATCH) }));
  await mapLimit(first, IN_FLIGHT, ({ category, batch }) => run(category, batch, known(category)));
  const rest = [...byCategory].flatMap(([category, list]) => {
    const names = known(category);
    // Alphabetical: the ways of one dish are judged side by side.
    const sorted = list.slice(BATCH).sort((a, b) => normalize(a.name).localeCompare(normalize(b.name)));
    return Array.from({ length: Math.ceil(sorted.length / BATCH) }, (_, page) => ({ category, names, batch: sorted.slice(page * BATCH, (page + 1) * BATCH) }));
  });
  let done = 0;
  await mapLimit(rest, IN_FLIGHT, async ({ category, names, batch }) => {
    await run(category, batch, names);
    if (++done % 10 === 0) console.log(`${done}/${rest.length}`);
  });
  // Once, at the end: every answer is already on disk (askClaude), so a run cut short costs nothing.
  await writeFile(out, stableJson(families));
  console.log(`${Object.keys(families).length} dishes with a family, ${missing} left for the next run`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
