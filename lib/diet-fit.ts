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

/** Those of the diets wanted that nobody states: what to ask the place. */
export const toAsk = ({ diets, ask }: DietFit, wanted: readonly DietSlug[]): DietSlug[] => wanted.filter((diet) => !diets?.includes(diet) && ask?.includes(diet));

/** The same line with only the doubts about the diets wanted: without a diet filter nobody reads "Preguntar" under every pizza. */
export function withDoubts<T extends { diets?: DietSlug[]; ask?: DietSlug[] }>(line: T, wanted: readonly DietSlug[]): T {
  if (!line.ask) return line;
  const { ask: _ask, ...stated } = line;
  const ask = toAsk(line, wanted);
  return (ask.length > 0 ? { ...stated, ask } : stated) as T;
}
