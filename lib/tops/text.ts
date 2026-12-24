import { count } from '../format';
import type { BroadList, TopEntry, TopList, TopSource } from './schema';

/** What the counts of a ranking say, in words. Pure, tested in tests/tops-menu.test.ts. */

const plural = (value: number, one: string, many: string) => `${count(value)} ${value === 1 ? one : many}`;

/** "110 opiniones, 91 % a favor. 34 la eligen como la mejor." */
export function opinionsText(entry: Pick<TopEntry, 'people' | 'inFavour' | 'favourite'>): string {
  const share = Math.round((100 * entry.inFavour) / entry.people);
  const best = entry.favourite > 0 ? ` ${plural(entry.favourite, 'lo pone primero', 'lo ponen primero')}.` : '';
  return `${plural(entry.people, 'opinión', 'opiniones')}, ${share} % a favor.${best}`;
}

/** "938 opiniones de 612 personas en 140 fuentes". */
export const listText = (list: Pick<TopList, 'opinions' | 'people' | 'threads'>): string =>
  `${plural(list.opinions, 'opinión', 'opiniones')} de ${plural(list.people, 'persona', 'personas')} en ${plural(list.threads, 'fuente', 'fuentes')}`;

/** "429.796 reseñas de Google Maps y 822 opiniones de Reddit, YouTube y la prensa, sobre 306 lugares". */
export const broadText = (broad: Pick<BroadList, 'reviews' | 'places'>, opinions: number): string =>
  `${count(broad.reviews)} reseñas de Google Maps y ${plural(opinions, 'opinión', 'opiniones')} de Reddit, YouTube y la prensa, sobre ${count(broad.places)} lugares`;

/** "186 lugares que venden rolls de canela, con sus 214.000 reseñas de Google Maps y 25 opiniones de Internet". */
export const cartaText = ({ places, reviews }: NonNullable<TopList['carta']>, one: string, opinions: number): string =>
  `${plural(places, 'lugar que vende', 'lugares que venden')} ${one}, con ${count(reviews)} reseñas de Google Maps${opinions > 0 ? ` y ${plural(opinions, 'opinión', 'opiniones')} de Internet` : ''}`;

/** "3 versiones, entre lo más pedido". */
export const onMenuText = ({ versions, popular }: NonNullable<TopEntry['menu']>): string =>
  `${plural(versions, 'versión', 'versiones')}${popular ? ', entre lo más pedido del local' : ''}`;

const SOURCE_NAMES: Record<TopSource, string> = { reddit: 'Reddit', youtube: 'YouTube', press: 'prensa' };

/** "Reddit 14, prensa 3": who gave the opinions of a place, the most first. */
export const sourcesText = (sources: TopEntry['sources']): string =>
  (Object.entries(sources) as [TopSource, number][])
    .sort((a, b) => b[1] - a[1])
    .map(([source, people]) => `${SOURCE_NAMES[source]} ${count(people)}`)
    .join(', ');
