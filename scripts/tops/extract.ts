/**
 * Reads every thread, video and comment with Claude Haiku and writes down who
 * recommends (or not) which place for which food: .cache/tops/votes/<id>.json.
 * A thread already read is sent again only when it has new comments.
 *
 *   npx tsx scripts/tops/extract.ts [--limit 20] [--only <regex on the title>]
 *
 * Then a second look at the answers that only name a place and got no opinion
 * (unread.ts), on their own: among forty comments they are easy to skip.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import { z } from 'zod';
import { mapLimit } from '../taxonomy/claude';
import { IN_FLIGHT, ask } from './ask';
import { TOPS_CACHE, type RawVote, type ResolvedName, type Thread, type ThreadComment, type ThreadVotes } from './common';
import { FOOD_SEARCHES } from './foods';
import { nameSet, unread } from './unread';

const OUT = join(TOPS_CACHE, 'votes');
/** Comments in one request: more, and Haiku starts to mix them up. */
const CHUNK = 40;
const MAX_COMMENT = 900;
const MAX_POST = 6000;
/** An hour of talk: the verdict comes at the end. */
const MAX_VIDEO = 60_000;
/** In the second look the post only says what was asked. */
const MAX_QUESTION = 800;

const FOOD_SLUGS: [string, ...string[]] = ['otra', ...FOOD_SEARCHES.map((food) => food.slug)];
const STANCES = ['mejor', 'bueno', 'regular', 'malo'] as const;

const Answer = z.object({
  opinions: z.array(
    z.object({
      n: z.number().int(),
      food: z.enum(FOOD_SLUGS),
      name: z.string(),
      kind: z.enum(['local', 'marca']),
      product: z.string().nullable(),
      stance: z.enum(STANCES),
      where: z.string().nullable(),
    }),
  ),
});

const SYSTEM = `Leés conversaciones de Internet sobre comida en Uruguay y anotás qué local o marca recomienda (o no) cada persona, para armar un ranking por comida.

Los mensajes vienen numerados: "[n]" y, si responde a otro, "[n → m]". El [0] es la publicación o el video. Devolvé una opinión por cada (mensaje, comida, local) en que quien escribe opina sobre lo rico o malo que es comer ahí.

- n: el número del mensaje de quien opina.
- food: la comida de la que habla. Si no la nombra, la del título. "parrilla" es asado y carne a la parrilla en un restaurante; "bizcochos" también medialunas y croissants; "cafe" es café y meriendas; "torta" es tortas y postres; "ramen" es toda la comida asiática que no es sushi; "arepas" es toda la latinoamericana (venezolana, peruana, colombiana); "fugazzeta" es fainá y figazza; "vegano" y "sin-gluten" solo cuando se pide eso. Cualquier otra comida, o un restaurante en general sin una comida clara: "otra".
- name: el nombre del local o la marca como lo escribe, corrigiendo solo mayúsculas ("hdp" → "HDP", "lo de rudy" → "Rudy"). Nunca una zona, una calle sin nombre de local, "el carrito de la esquina", "la de mi casa" ni un nombre que no aparece en la conversación.
- kind: "local" (se va a comer o a comprar ahí) o "marca" (producto envasado de supermercado o kiosco: alfajores, helados de súper, panchos, café en grano).
- product: el producto puntual que nombra de ese local ("la morci", "mantecosa", "de rúcula y parmesano"), o null.
- stance: "mejor" (la mejor, su favorita, primera de su lista, sin competencia), "bueno" (la recomienda, le gusta, está en su lista), "regular" (sobrevalorada, bajó la calidad, zafa, cara para lo que es), "malo" (no le gustó, no la recomienda).
- where: el barrio o la ciudad de Uruguay que dice para ese local, o null.

Reglas:
- Una lista ordenada ("1. X 2. Y 3. Z"): el primero es "mejor", los demás "bueno".
- Una tier list: S o "Dios" = "mejor"; A y B = "bueno"; C = "regular"; D, E, F = "malo".
- Una respuesta que apoya sin repetir el nombre ("+1", "esta", "totalmente", "la mejor lejos") opina del local del mensaje al que responde. Si lo contradice, igual, con la postura contraria.
- Si la publicación pide recomendaciones o pregunta cuál es el mejor, contestar con un nombre o una lista de nombres ya es recomendarlos, aunque el mensaje no diga nada más: una opinión por cada nombre, "mejor" si preguntan por el mejor y contesta uno solo, "bueno" si son varios. No los saltees por ser cortos.
- En cualquier otro caso, preguntar por un local, contar que existe o nombrarlo sin opinar no cuenta. Tampoco los que dice que todavía no probó. Quien pregunta "¿cuál es mejor, X o Y?" no opina.
- Dudá de la ironía: si es un chiste, no lo anotes.
- Críticas a la atención, la higiene, el precio de envío o los dueños no son sobre la comida: no las anotes, salvo que diga que la comida es mala.
- "Trabajo ahí", "es mi local", "seguinos": no lo anotes.
- Lugares fuera de Uruguay no cuentan.
- Si nadie opina, devolvé la lista vacía.`;

function chunks(comments: ThreadComment[]): ThreadComment[][] {
  const result: ThreadComment[][] = [];
  for (let start = 0; start < comments.length; start += CHUNK) result.push(comments.slice(start, start + CHUNK));
  return result.length ? result : [[]];
}

/** The opinions of a thread, or of some of its comments (`only`), without the post's own. */
async function readThread(thread: Thread, only?: ReadonlySet<string>): Promise<RawVote[]> {
  const byId = new Map(thread.comments.map((comment) => [comment.id, comment]));
  const votes: RawVote[] = [];
  const maxPost = only ? MAX_QUESTION : thread.source === 'youtube' ? MAX_VIDEO : MAX_POST;
  for (const [part, group] of chunks(only ? thread.comments.filter(({ id }) => only.has(id)) : thread.comments).entries()) {
    const number = new Map<string, number>();
    const listed: ThreadComment[] = [];
    const list = (comment: ThreadComment) => {
      if (number.has(comment.id)) return;
      listed.push(comment);
      number.set(comment.id, listed.length);
    };
    const own = new Set(group.map((comment) => comment.id));
    // A reply whose parent went in the part before is unreadable without it.
    for (const comment of group) {
      const parent = comment.parent ? byId.get(comment.parent) : undefined;
      if (parent) list(parent);
      list(comment);
    }
    const lines = listed.map((comment) => {
      const parent = comment.parent ? number.get(comment.parent) : undefined;
      return `[${number.get(comment.id)}${parent ? ` → ${parent}` : ''}] ${comment.text.slice(0, MAX_COMMENT).replace(/\s*\n+\s*/g, ' / ')}`;
    });
    const { answer } = await ask({
      max_tokens: 16000,
      system: SYSTEM,
      output_config: { effort: 'low', format: zodOutputFormat(Answer) },
      messages: [
        {
          role: 'user',
          content:
            `${thread.channel} · ${thread.at.slice(0, 4)}\nTítulo: ${thread.title}\n\n[0] ${thread.text.slice(0, maxPost).trim() || '(sin texto)'}\n\n${lines.join('\n')}`.toWellFormed(), // A cut may leave half an emoji, which the API refuses.
        },
      ],
    });
    for (const { n, name, ...rest } of answer?.opinions ?? []) {
      const comment = n === 0 ? null : listed[n - 1];
      // The post is read with every part and a parent with two: each counts once.
      if (comment === undefined || !name.trim() || (n === 0 ? part > 0 || only : !own.has(comment!.id))) continue;
      votes.push({
        ...rest,
        name: name.trim(),
        comment: comment?.id ?? null,
        author: comment?.author ?? thread.author,
        score: comment?.score ?? (thread.source === 'reddit' ? thread.score : 0),
        at: comment?.at || thread.at,
      });
    }
  }
  return votes;
}

function threads(): Thread[] {
  return ['reddit', 'youtube'].flatMap((source) => {
    const dir = join(TOPS_CACHE, source);
    return existsSync(dir)
      ? readdirSync(dir)
          .filter((file) => file.endsWith('.json'))
          .map((file) => JSON.parse(readFileSync(join(dir, file), 'utf8')) as Thread)
      : [];
  });
}

/** Every written name resolve.ts knows to be a place or a brand. */
function knownNames(): Set<string> {
  const decided = join(TOPS_CACHE, 'names.json');
  const names = existsSync(decided) ? (JSON.parse(readFileSync(decided, 'utf8')) as Record<string, ResolvedName>) : {};
  return nameSet(Object.entries(names).flatMap(([key, { status }]) => (status === 'ninguno' ? [] : key.split('|')[0])));
}

async function main() {
  const flag = (name: string) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : undefined);
  const only = flag('--only') ? new RegExp(flag('--only')!, 'i') : null;
  mkdirSync(OUT, { recursive: true });
  const file = (thread: Thread) => join(OUT, `${thread.id.replace(':', '-')}.json`);
  const known = (thread: Thread) => JSON.parse(readFileSync(file(thread), 'utf8')) as ThreadVotes;
  const wanted = threads().filter((thread) => !only || only.test(thread.title));
  const todo = wanted.filter((thread) => !existsSync(file(thread)) || known(thread).comments < thread.comments.length).slice(0, Number(flag('--limit') ?? Infinity));
  console.log(`${todo.length} threads to read, ${todo.reduce((sum, thread) => sum + thread.comments.length, 0)} comments`);
  let done = 0;
  let failed = 0;
  await mapLimit(todo, IN_FLIGHT, async (thread) => {
    try {
      const votes = await readThread(thread);
      const { id, source, channel, url, title, at } = thread;
      const result: ThreadVotes = { id, source, channel, url, title, at, comments: thread.comments.length, votes };
      writeFileSync(file(thread), JSON.stringify(result));
    } catch (error) {
      failed++;
      console.warn(`${thread.id}: ${(error as Error).message.slice(0, 120)}`);
    }
    if (++done % 50 === 0) console.log(`${done}/${todo.length}`);
  });
  console.log(`${done - failed} threads read, ${failed} failed (run again to retry them)`);

  const names = knownNames();
  const again = wanted.flatMap((thread) => {
    if (!existsSync(file(thread))) return [];
    const skipped = unread(thread, known(thread), names);
    return skipped.length > 0 ? [{ thread, skipped: new Set(skipped) }] : [];
  });
  let found = 0;
  let lost = 0;
  await mapLimit(again, IN_FLIGHT, async ({ thread, skipped }) => {
    try {
      const votes = await readThread(thread, skipped);
      if (votes.length === 0) return;
      const read = known(thread);
      writeFileSync(file(thread), JSON.stringify({ ...read, votes: [...read.votes, ...votes] } satisfies ThreadVotes));
      found += votes.length;
    } catch (error) {
      lost++;
      console.warn(`${thread.id}: ${(error as Error).message.slice(0, 120)}`);
    }
  });
  console.log(
    `second look: ${again.reduce((sum, { skipped }) => sum + skipped.size, 0)} answers that only name a place in ${again.length} threads, ${found} opinions found, ${lost} failed`,
  );
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
