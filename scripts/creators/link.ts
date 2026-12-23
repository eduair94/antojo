/**
 * Which place of the catalog each opinion is about: the one whose Instagram
 * the video names, or the one Claude Sonnet picks among those with a similar
 * name. Kept in .cache/creators/links.json; what is decided is not asked
 * again. In doubt, none.
 *
 *   npx tsx scripts/creators/link.ts [--missing]   --missing asks again for the ones with no place
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import { z } from 'zod';
import { mapLimit } from '../taxonomy/claude';
import { IN_FLIGHT, ask } from '../tops/ask';
import { TOPS_CACHE, type CatalogPlaces } from '../tops/common';
import { CREATORS_CACHE, allVideos } from './common';
import { Matcher, atPlace, type Option } from './match';
import { allRead, type ReadOpinion, type ReadVideo } from './read';

const FILE = join(CREATORS_CACHE, 'links.json');
const BATCH = 8;

export interface Link {
  placeIds: string[];
  vendorIds: string[];
}

export const linkKey = ({ platform, id }: Pick<ReadVideo, 'platform' | 'id'>, { name }: Pick<ReadOpinion, 'name'>) => `${platform}-${id}|${name}`;

export const allLinks = (): Record<string, Link> => (existsSync(FILE) ? JSON.parse(readFileSync(FILE, 'utf8')) : {});

const Answer = z.object({ places: z.array(z.object({ i: z.number().int(), options: z.array(z.number().int()) })) });

const SYSTEM = `Un creador de contenido filma un local de comida de Uruguay. Decidís a cuál de los locales del directorio se refiere, para mostrar el video en su página.

De cada caso te damos: el nombre como lo entendió quien leyó el video (puede estar mal oído), la cuenta de Instagram, dónde dice que queda, qué comió y el texto del video; y las opciones numeradas (nombre, tipo, calle, ciudad, opiniones en Google).

- options: los números de las opciones que son ese negocio. Si se sabe la sucursal (por la calle, el barrio o la ciudad), solo esa. Si es una cadena y no dice cuál visitó, todas las suyas.
- El rubro y la ciudad tienen que coincidir con lo que comió y con lo que dice. Una palabra en común no alcanza, y tampoco un nombre común ("La Esquina") sin otro dato que lo confirme.
- Un error de oído se acepta solo si el resto coincide ("Burger Vilas" es "The Burger Vilas").
- Mostrar el video en el local equivocado es peor que no mostrarlo: ante la duda, lista vacía.`;

const toLink = (options: readonly Option[]): Link => ({
  placeIds: options.flatMap(({ placeId }) => placeId ?? []),
  vendorIds: [...new Set(options.flatMap(({ vendorIds }) => vendorIds))],
});

async function main() {
  const matcher = new Matcher(JSON.parse(readFileSync(join(TOPS_CACHE, 'places.json'), 'utf8')) as CatalogPlaces);
  const captions = new Map(allVideos().map((video) => [`${video.platform}-${video.id}`, video.caption]));
  const links = allLinks();
  const again = process.argv.includes('--missing');
  const undecided = (key: string) => !links[key] || (again && links[key].placeIds.length + links[key].vendorIds.length === 0);
  const todo = allRead().flatMap((video) =>
    video.opinions.filter((opinion) => undecided(linkKey(video, opinion))).map((opinion) => ({ video, opinion, key: linkKey(video, opinion) })),
  );

  const toAsk: ((typeof todo)[number] & { options: Option[] })[] = [];
  let byAccount = 0;
  for (const item of todo) {
    const own = matcher.account(item.opinion.account);
    const options = own.length > 0 ? own : matcher.options(item.opinion.name);
    if (own.length > 0) {
      links[item.key] = toLink(atPlace(own, item.opinion.where));
      byAccount++;
    } else if (options.length === 0) links[item.key] = { placeIds: [], vendorIds: [] };
    else toAsk.push({ ...item, options });
  }
  writeFileSync(FILE, JSON.stringify(links, null, 1));
  console.log(`${todo.length} opinions to link: ${byAccount} by their account, ${toAsk.length} to ask`);

  let failed = 0;
  const batches = Array.from({ length: Math.ceil(toAsk.length / BATCH) }, (_, batch) => toAsk.slice(batch * BATCH, (batch + 1) * BATCH));
  await mapLimit(batches, IN_FLIGHT, async (batch) => {
    const content = batch
      .map(({ video, opinion: { name, account, where, product }, options }, i) => {
        const facts = [account && `cuenta: @${account}`, `dónde: ${where ?? 'no dice'}`, product && `comió: ${product}`].filter(Boolean).join(' · ');
        const caption = (captions.get(`${video.platform}-${video.id}`) ?? '').replace(/\s+/g, ' ').slice(0, 280);
        return `[${i}] "${name}" (${facts})\n   Texto: ${caption}\n${options.map((option, index) => `   ${index + 1}. ${option.name} (${option.about})`).join('\n')}`;
      })
      .join('\n\n')
      .toWellFormed();
    try {
      const { answer } = await ask(
        { max_tokens: 6000, system: SYSTEM, output_config: { effort: 'low', format: zodOutputFormat(Answer) }, messages: [{ role: 'user', content }] },
        'sonnet',
      );
      for (const { i, options } of answer?.places ?? []) {
        if (batch[i]) links[batch[i].key] = toLink(options.flatMap((number) => batch[i].options[number - 1] ?? []));
      }
      writeFileSync(FILE, JSON.stringify(links, null, 1));
    } catch (error) {
      failed++;
      console.warn((error as Error).message.slice(0, 160));
    }
  });
  const found = Object.values(links).filter(({ placeIds, vendorIds }) => placeIds.length + vendorIds.length > 0).length;
  console.log(`${found} of ${Object.keys(links).length} opinions have a place, ${failed} batches failed (run again to retry them)`);
}

if (process.argv[1]?.replaceAll('\\', '/').endsWith('creators/link.ts')) {
  main().catch((error) => {
    console.error(error);
    process.exit(1);
  });
}
