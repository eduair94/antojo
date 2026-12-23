import { count } from '../format';
import type { TopEntry, TopList } from './schema';

/** What the counts of a ranking say, in words. Pure, tested in tests/tops-menu.test.ts. */

const plural = (value: number, one: string, many: string) => `${count(value)} ${value === 1 ? one : many}`;

/** "110 opiniones, 91 % a favor. 34 la eligen como la mejor." */
export function opinionsText(entry: Pick<TopEntry, 'people' | 'inFavour' | 'favourite'>): string {
  const share = Math.round((100 * entry.inFavour) / entry.people);
  const best = entry.favourite > 0 ? ` ${plural(entry.favourite, 'lo pone primero', 'lo ponen primero')}.` : '';
  return `${plural(entry.people, 'opinión', 'opiniones')}, ${share} % a favor.${best}`;
}

/** "938 opiniones de 612 personas en 140 conversaciones y notas". */
export const listText = (list: Pick<TopList, 'opinions' | 'people' | 'threads'>): string =>
  `${plural(list.opinions, 'opinión', 'opiniones')} de ${plural(list.people, 'persona', 'personas')} en ${plural(list.threads, 'conversación o nota', 'conversaciones y notas')}`;
