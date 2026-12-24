/**
 * A second look, by Claude Sonnet, at what would do harm if it were read
 * wrong: every bad opinion and every video said to be paid. Automatic captions
 * hear "no, no, es muy rica" as "no es muy rica". What it does not confirm is
 * not shown (publish.ts). Kept in .cache/creators/checks.json; what is there is
 * not asked again.
 *
 *   npx tsx scripts/creators/check.ts
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import { z } from 'zod';
import { mapLimit } from '../taxonomy/claude';
import { IN_FLIGHT, ask } from '../tops/ask';
import { CREATORS_CACHE, allVideos, asText } from './common';
import { allLinks, linkKey } from './link';
import { needsCheck } from './publish';
import { allRead } from './read';

const FILE = join(CREATORS_CACHE, 'checks.json');

const Answer = z.object({
  why: z.string(),
  verdict: z.enum(['mejor', 'bueno', 'regular', 'malo', 'muestra']),
  said: z.string(),
  paid: z.boolean(),
});

export type Check = z.infer<typeof Answer>;

export const allChecks = (): Record<string, Check> => (existsSync(FILE) ? JSON.parse(readFileSync(FILE, 'utf8')) : {});

const SYSTEM = `Revisás lo que otra persona anotó de un video de alguien que sale a comer en Uruguay, antes de publicarlo en la página del local con el nombre del creador. Una crítica o un aviso inventados dañan al local y al creador. Te damos el texto del video, su transcripción automática (oye mal, sobre todo las negaciones y los nombres, y no trae puntuación) y lo anotado sobre UN local. Juzgá solo ese local.

- why: en una oración, las palabras del video que lo sostienen.
- verdict: qué piensa el creador de ese local, mirando el video entero: "mejor" (su favorito o el mejor), "bueno" (le gusta, lo recomienda, aunque le ponga algún pero menor), "regular" (peros importantes o nota media), "malo" (no le gusta), "muestra" (no opina, o no queda claro). Lo que opina al final pesa más que un comentario suelto. Si una crítica no pega con el resto (aparece en una lista de sus preferidos, sale de "no no es muy rica"), es un error de oído: ese verdict no es negativo.
- said: qué opina, en una sola oración de 6 a 22 palabras, con tus palabras, en tercera persona y en presente, que empiece por el verbo o por lo concreto. Nada de limpieza, higiene, salud ni personal. Sin el nombre del local ni del creador, sin comillas, sin exclamaciones, sin punto final, sin precios y sin mencionar el video ni un ranking.
- paid: true solo si el video declara que ESE local le pagó, lo invitó, le dio la comida o hizo con él un sorteo o un descuento para sus seguidores. No alcanza un descuento de un banco o una app, una promoción abierta a todos, agradecer a alguien, un producto hecho entre dos locales, un aviso de otra marca ni un correo de contacto para publicidad.`;

async function main() {
  const videos = new Map(allVideos().map((video) => [`${video.platform}-${video.id}`, video]));
  const links = allLinks();
  const checks = allChecks();
  const todo = allRead().flatMap((read) => {
    const video = videos.get(`${read.platform}-${read.id}`);
    if (!video) return [];
    return read.opinions.flatMap((opinion) => {
      const key = linkKey(read, opinion);
      const linked = (links[key]?.placeIds.length ?? 0) + (links[key]?.vendorIds.length ?? 0) > 0;
      return linked && !checks[key] && needsCheck(video, opinion) ? [{ key, video, opinion }] : [];
    });
  });
  console.log(`${todo.length} opinions to look at again`);

  let failed = 0;
  await mapLimit(todo, IN_FLIGHT, async ({ key, video, opinion: { name, where, product, verdict, said, ad } }) => {
    const noted = [`local: ${name}`, where && `dónde: ${where}`, product && `comió: ${product}`, `verdict: ${verdict}`, `opina: ${said}`, ad && `aviso: "${ad}"`].filter(Boolean);
    try {
      const { answer } = await ask(
        {
          max_tokens: 6000,
          system: SYSTEM,
          output_config: { effort: 'medium', format: zodOutputFormat(Answer) },
          messages: [{ role: 'user', content: `${asText(video)}\n\nLo anotado:\n${noted.join('\n')}`.toWellFormed() }],
        },
        'sonnet',
      );
      if (!answer) throw new Error('no answer');
      checks[key] = answer;
      writeFileSync(FILE, JSON.stringify(checks, null, 1));
    } catch (error) {
      failed++;
      console.warn(`${key}: ${(error as Error).message.slice(0, 160)}`);
    }
  });
  console.log(`${todo.length - failed} looked at, ${failed} failed (run again to retry them)`);
}

if (process.argv[1]?.replaceAll('\\', '/').endsWith('creators/check.ts')) {
  main().catch((error) => {
    console.error(error);
    process.exit(1);
  });
}
