import type { CuisineSlug, DietSlug } from './taxonomy/schema';
import { normalize } from './text';

/**
 * Searches that name a cuisine or a diet instead of a dish ("comida china",
 * "cocina italiana", "platos veganos"). No menu writes that in a product's
 * name, so read as words they found nothing, or worse: "china" found the
 * "milanesa cochina". They are the cuisine and diet filters of /buscar.
 * Pure: only the words, no catalog.
 */

/** How people write each cuisine, accent-free. */
const CUISINE_WORDS: Record<CuisineSlug, RegExp> = {
  uruguaya: /^(uruguay[ao]s?|criollas?)$/,
  italiana: /^italian[ao]s?$/,
  japonesa: /^(japones(as?|es)?|nikkei)$/,
  china: /^chin[ao]s?$/,
  coreana: /^corean[ao]s?$/,
  tailandesa: /^(tailandes(as?|es)?|thai)$/,
  vietnamita: /^vietnamitas?$/,
  india: /^(indi[ao]s?|hindu)$/,
  'arabe-y-medio-oriente': /^(arabes?|libanes(as?|es)?|(de )?medio oriente)$/,
  armenia: /^armeni[ao]s?$/,
  griega: /^grieg[ao]s?$/,
  turca: /^turc[ao]s?$/,
  peruana: /^peruan[ao]s?$/,
  mexicana: /^(mexican[ao]s?|tex ?mex)$/,
  venezolana: /^venezolan[ao]s?$/,
  colombiana: /^colombian[ao]s?$/,
  brasilera: /^(brasiler[ao]s?|brasilen[ao]s?)$/,
  argentina: /^argentin[ao]s?$/,
  espanola: /^espanol(as?|es)?$/,
  francesa: /^frances(as?|es)?$/,
  alemana: /^aleman(as?|es)?$/,
  estadounidense: /^(estadounidenses?|(norte)?american[ao]s?)$/,
  hawaiana: /^hawaian[ao]s?$/,
  fusion: /^fusion$/,
  internacional: /^internacional(es)?$/,
};

/**
 * Cuisines read from their name alone. The rest also name a dish or a way of
 * making it (pizza hawaiana, tortilla española, ensalada griega, papas a la
 * francesa), so they need "comida" or "cocina" before them.
 */
const ALONE: ReadonlySet<CuisineSlug> = new Set([
  'italiana',
  'japonesa',
  'china',
  'coreana',
  'tailandesa',
  'vietnamita',
  'india',
  'arabe-y-medio-oriente',
  'armenia',
  'peruana',
  'mexicana',
  'venezolana',
  'colombiana',
  'brasilera',
]);

const DIET_WORDS: Record<DietSlug, RegExp> = {
  vegano: /^vegan[ao]s?$/,
  vegetariano: /^vegetarian[ao]s?$/,
  'sin-tacc': /^((sin|libres? de) (gluten|tacc)|(para )?celiac[ao]s?)$/,
};

const KIND_OF_FOOD = /^(comidas?|cocina|platos?|gastronomia)( tipic[ao]s?)? /;

function match<T extends string>(words: string, table: Record<T, RegExp>): T | undefined {
  return (Object.keys(table) as T[]).find((slug) => table[slug].test(words));
}

/** The cuisine or diet the whole search names, or null when it names anything else ("pizza italiana", "comida casera"). */
export function searchMeaning(q: string): { cocina: CuisineSlug } | { dieta: DietSlug } | null {
  const words = normalize(q);
  const rest = words.replace(KIND_OF_FOOD, '');
  const said = rest !== words;
  const cocina = match(rest, CUISINE_WORDS);
  if (cocina && (said || ALONE.has(cocina))) return { cocina };
  // Alone, "vegano" or "sin gluten" is found in the names and descriptions of the menus themselves.
  const dieta = said ? match(rest, DIET_WORDS) : undefined;
  return dieta ? { dieta } : null;
}
