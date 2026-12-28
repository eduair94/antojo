import { normalize } from '@/lib/text';

/** Dish and drink names for the search boxes (/sugerencias.json). The last field is 1 for a drink; older cached lists lack it (dishes only). */
export type Suggestion = readonly [slug: string, name: string, places: number, rarity: number, drink?: 0 | 1];

export const suggestionPath = ([slug, , , , drink]: Suggestion) => (drink ? `/bebida/${slug}` : `/plato/${slug}`);

let suggestionsPromise: Promise<Suggestion[]> | null = null;
/** Fetched once per page load, when a box first needs them. */
export function loadSuggestions(): Promise<Suggestion[]> {
  suggestionsPromise ??= fetch('/sugerencias.json')
    .then((response) => (response.ok ? (response.json() as Promise<Suggestion[]>) : []))
    .catch(() => []);
  return suggestionsPromise;
}

/** The names that start with what was typed, then the ones that hold it. */
export function matchSuggestions(typed: string, suggestions: readonly Suggestion[], max: number): Suggestion[] {
  const needle = normalize(typed);
  if (needle.length < 2) return [];
  const starts: Suggestion[] = [];
  const contains: Suggestion[] = [];
  for (const row of suggestions) {
    const name = normalize(row[1]);
    if (name.startsWith(needle)) starts.push(row);
    else if (name.includes(needle)) contains.push(row);
    if (starts.length >= max) break;
  }
  return [...starts, ...contains].slice(0, max);
}
