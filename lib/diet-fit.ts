import type { LineDiets } from './taxonomy/diets';
import type { DietSlug } from './taxonomy/schema';

/**
 * What may be of a diet: what its menu states (`diets`) and what it does not
 * say but its usual recipe suggests (`ask`, lib/taxonomy/diet-asks.ts). Lists
 * filtered by diet show both, the second with "Preguntar". Pure, for the
 * server and the browser.
 */
export interface DietFit {
  diets?: readonly DietSlug[];
  ask?: readonly DietSlug[];
}

/** It is, or may be, of every one of some diets. */
export const fitsDiets = ({ diets, ask }: DietFit, wanted: readonly DietSlug[]): boolean => wanted.every((diet) => diets?.includes(diet) || ask?.includes(diet));

/** What "Apto celíacos" lists: the menu itself calls the line fit for them and no menu of the business warns them of anything. A kitchen nobody checked, or could check, is not one. */
export const isApto = ({ coeliac, kitchen }: Pick<LineDiets, 'coeliac' | 'kitchen'>): boolean => coeliac === 'apto' && kitchen === 'clean';

/** Those of the diets wanted that nobody states: what to ask the place. */
export const toAsk = ({ diets, ask }: DietFit, wanted: readonly DietSlug[]): DietSlug[] => wanted.filter((diet) => !diets?.includes(diet) && ask?.includes(diet));

/** The first ones of a list by diet: what is stated leads and leaves up to half of the room to what is worth asking. */
export function firstByDiet<T extends DietFit>(list: readonly T[], wanted: readonly DietSlug[], limit: number): T[] {
  const doubts = list.filter((row) => toAsk(row, wanted).length > 0);
  const stated = list.filter((row) => toAsk(row, wanted).length === 0);
  const room = Math.max(limit - doubts.length, Math.ceil(limit / 2));
  return [...stated.slice(0, room), ...doubts].slice(0, limit);
}

/** The same line with only the doubts about the diets wanted: without a diet filter nobody reads "Preguntar" under every pizza. */
export function withDoubts<T extends { diets?: DietSlug[]; ask?: DietSlug[]; menuDiets?: DietSlug[] }>(line: T, wanted: readonly DietSlug[]): T {
  if (!line.ask) return line;
  const { ask: _ask, menuDiets, ...stated } = line;
  const ask = toAsk(line, wanted);
  if (ask.length === 0) return stated as T;
  const known = menuDiets?.filter((diet) => ask.includes(diet)) ?? [];
  return { ...stated, ask, ...(known.length > 0 ? { menuDiets: known } : {}) } as T;
}
