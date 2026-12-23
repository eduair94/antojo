/**
 * Which place of the catalog each written name is: names.ts proposes, Claude
 * decides, .cache/tops/names.json keeps it. A name already decided is not
 * asked again. build.ts lists the ranked ones with no place here (left-out.json).
 *
 *   npx tsx scripts/tops/resolve.ts [--redo <regex>] [--missing]
 *
 * --missing asks again for the ones build.ts left out with no place here
 * (left-out.json), after new places entered the catalog.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import { z } from 'zod';
import { askClaude, mapLimit } from '../taxonomy/claude';
import { TOPS_CACHE, allVotes, nameId, type CatalogPlaces, type ResolvedName } from './common';
import { NameIndex, nameGroups, nameKey, type NameGroup } from './names';

const FILE = join(TOPS_CACHE, 'names.json');
const BATCH = 12;
const CONCURRENCY = 16;

const Answer = z.object({
  names: z.array(z.object({ i: z.number().int(), options: z.array(z.number().int()), name: z.string(), status: z.enum(['local', 'marca', 'ninguno']) })),
});

const SYSTEM = `En conversaciones de Internet la gente nombra locales de comida y marcas de Uruguay. Para cada nombre decidís a cuál de los locales del directorio se refiere.

De cada nombre te damos: cómo lo escriben, de qué comidas hablan, dónde dicen que queda, cuánta gente lo nombra y con qué otros nombres aparece en la misma charla; y las opciones numeradas del directorio (nombre, tipo, ciudades, opiniones en Google).

- options: los números de TODAS las opciones que son ese mismo negocio (una cadena puede estar en varias, una por sucursal o por cómo se escribió). Lista vacía si ninguna lo es.
- Elegí con cuidado: el mismo nombre en otro rubro no sirve (de una hamburguesería no elijas una panadería), y si dicen una ciudad tiene que coincidir. Entre tocayos, salvo que digan otra cosa, hablan del más conocido de Montevideo. Una palabra parecida no alcanza: "Marcos" chivitería no es "San Marcos" panadería. Una opción que dice "cerrado" vale igual si es ese negocio: la gente habla también de los que ya cerraron. Ante la duda, vacío.
- name: el nombre bien escrito del negocio o la marca, sin sucursal ni ciudad ("HDP Smash Burger", "Rudy Burgers", "Alfajores Portezuelo" → "Portezuelo"). Si son siglas y sabés por las opciones qué son, el nombre completo.
- status: "marca" si es un producto envasado de supermercado o kiosco (o una marca de alfajores); "local" si es un lugar; "ninguno" si no es un local ni una marca de Uruguay (una zona, un plato, una persona, un país, un chiste).`;

interface Written {
  key: string;
  name: string;
  people: Set<string>;
  foods: Map<string, number>;
  where: Map<string, number>;
  brand: number;
}

const top = (counts: Map<string, number>, limit: number) =>
  [...counts]
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([value]) => value);

const add = (counts: Map<string, number>, value: string) => counts.set(value, (counts.get(value) ?? 0) + 1);

function option(group: NameGroup, index: number): string {
  const facts = [group.kinds.join('/') || 'solo en PedidosYa', group.cities.slice(0, 4).join(', '), `${group.reviews} opiniones`, group.closed ? 'cerrado' : ''].filter(Boolean);
  return `   ${index + 1}. ${group.name} (${facts.join(' · ')})`;
}

async function main() {
  const flag = process.argv.indexOf('--redo');
  const redo = flag > 0 ? new RegExp(process.argv[flag + 1], 'i') : null;
  const known: Record<string, ResolvedName> = existsSync(FILE) ? JSON.parse(readFileSync(FILE, 'utf8')) : {};
  const missing = process.argv.includes('--missing');
  const leftOut = missing ? (JSON.parse(readFileSync(join(TOPS_CACHE, 'left-out.json'), 'utf8')) as { name: string; why: string }[]) : [];
  const unknown = new Set(leftOut.flatMap(({ name, why }) => (why === 'unknown' ? nameKey(name) : [])));
  const lost = ({ key }: Written) => known[key].status === 'local' && known[key].placeIds.length + known[key].vendorIds.length === 0 && unknown.has(nameKey(known[key].name));
  const written = new Map<string, Written>();
  for (const { votes } of allVotes()) {
    for (const vote of votes) {
      const key = nameId(vote);
      const entry = written.get(key) ?? { key, name: vote.name, people: new Set(), foods: new Map(), where: new Map(), brand: 0 };
      entry.people.add(vote.author);
      add(entry.foods, vote.food);
      if (vote.where) add(entry.where, vote.where);
      if (vote.kind === 'marca') entry.brand++;
      written.set(key, entry);
    }
  }
  const index = new NameIndex(nameGroups(JSON.parse(readFileSync(join(TOPS_CACHE, 'places.json'), 'utf8')) as CatalogPlaces));
  const todo = [...written.values()].filter((entry) => entry.key && (!known[entry.key] || redo?.test(entry.key) || lost(entry)));
  console.log(`${written.size} names, ${todo.length} to decide`);

  const batches = Array.from({ length: Math.ceil(todo.length / BATCH) }, (_, batch) => todo.slice(batch * BATCH, (batch + 1) * BATCH));
  let failed = 0;
  await mapLimit(batches, CONCURRENCY, async (batch) => {
    const options = batch.map((entry) => index.candidates(entry.name, 14));
    const text = batch
      .map((entry, i) => {
        const where = top(entry.where, 3).join(', ');
        const about = [`comidas: ${top(entry.foods, 4).join(', ')}`, where && `dónde: ${where}`, `lo nombran ${entry.people.size}`, entry.brand > 0 && 'quizás una marca']
          .filter(Boolean)
          .join(' · ');
        return `[${i}] "${entry.name}" (${about})\n${options[i].map(option).join('\n') || '   (sin opciones)'}`;
      })
      .join('\n\n');
    try {
      const { answer } = await askClaude(
        { max_tokens: 8000, system: SYSTEM, output_config: { effort: 'low', format: zodOutputFormat(Answer) }, messages: [{ role: 'user', content: text }] },
        'sonnet',
      );
      for (const item of answer?.names ?? []) {
        const entry = batch[item.i];
        if (!entry) continue;
        const chosen = item.options.flatMap((number) => options[item.i][number - 1] ?? []);
        known[entry.key] = {
          name: item.name.trim() || entry.name,
          status: item.status,
          placeIds: chosen.flatMap((group) => group.placeIds),
          vendorIds: chosen.flatMap((group) => group.vendorIds),
        };
      }
      writeFileSync(FILE, JSON.stringify(known, null, 1));
    } catch (error) {
      failed++;
      console.warn((error as Error).message.slice(0, 160));
    }
  });
  console.log(`${Object.keys(known).length} names decided, ${failed} batches failed (run again to retry them)`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
