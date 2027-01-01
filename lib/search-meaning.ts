import type { CuisineSlug, DietSlug } from './taxonomy/schema';
import { normalize } from './text';

/**
 * Searches that ask for the food of a cuisine or a diet ("comida china",
 * "cocina italiana", "platos veganos"). No menu writes that in a product's
 * name, so read as words they found nothing, or worse: "china" found the
 * "milanesa cochina". They are the cuisine and diet filters of /buscar.
 * The word alone stays a word: "italiana" is also a pizza and a sandwich, and
 * dish pages link to /buscar with it (`dishSearchHref`). A diet alone
 * ("vegano") names no dish, so it is the filter; "sin gluten" is it after a
 * dish too ("pizza sin gluten"): menus write it in the section or the
 * description as often as in the name.
 * Pure: only the words, no catalog.
 */

/** How people write each cuisine, accent-free. */
const CUISINE_WORDS: Record<CuisineSlug, RegExp> = {
  uruguaya: /^(uruguay[ao]s?|criollas?)$/,
  italiana: /^italian[ao]s?$/,
  japonesa: /^japones(as?|es)?$/,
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

const DIET_WORDS: Record<DietSlug, RegExp> = {
  vegano: /^vegan[ao]s?$/,
  vegetariano: /^vegetarian[ao]s?$/,
  'sin-tacc': /^gluten free$/,
};

/** "sin gluten" at the end of a search, or all of it. */
const GLUTEN_FREE = /(?:^|,? )(?:y )?(?:(?:sin|libres? de) (?:gluten|tacc)|gluten free)$/;
/** "apto celíacos", "para celíacos": whoever names them asks for what is fit for them, not for anything without gluten. */
const FOR_COELIACS = /(?:^|,? )(?:y )?(?:apt[ao]s? )?(?:para )?celiac[ao]s?$/;

/** What a search for a diet may say before it: "restaurantes vegetarianos", "opciones sin gluten". */
const SOMEWHERE_TO_EAT =
  /^(comidas?|cocina|platos?|gastronomia|opcion(es)?|menus?|cartas?|lugares|locales|restaurantes?|donde comer)( tipic[ao]s?| de comida| con opciones)?(?: |$)/;

const KIND_OF_FOOD = /^(comidas?|cocina|platos?|gastronomia)( tipic[ao]s?)? /;

function match<T extends string>(words: string, table: Record<T, RegExp>): T | undefined {
  return (Object.keys(table) as T[]).find((slug) => table[slug].test(words));
}

type DietMeaning = { dieta: DietSlug; otraDieta?: DietSlug; apto?: true };

/** Read a pair in either order, including "sin gluten y veganas, aptas para celíacos".
 * If a dish remains, leave the whole phrase to the usual dish search ("pizza vegana sin gluten"). */
function dietPair(words: string): DietMeaning | null {
  let rest = words.replace(SOMEWHERE_TO_EAT, '');
  let glutenFree = false;
  let apto = false;
  let other: DietSlug | undefined;
  while (rest) {
    const strict = FOR_COELIACS.exec(rest);
    const gluten = strict ?? GLUTEN_FREE.exec(rest);
    if (gluten) {
      glutenFree = true;
      apto ||= Boolean(strict);
      rest = rest.slice(0, gluten.index);
      continue;
    }
    const last = /(?:^|,? )(?:y )?(\S+)$/.exec(rest);
    if (!last) return null;
    const diet = match(last[1], DIET_WORDS);
    if (!diet || (other && diet !== other)) return null;
    other = diet;
    rest = rest.slice(0, last.index);
  }
  return glutenFree && other ? { dieta: 'sin-tacc', otraDieta: other, ...(apto ? { apto } : {}) } : null;
}

/** The cuisine or diet a search names (`apto`: fit for people with coeliac disease), with the words left to look for in `q`; null when it names anything else ("pizza italiana", "comida casera"). */
export function searchMeaning(q: string): (({ cocina: CuisineSlug } | DietMeaning) & { q?: string }) | null {
  const words = normalize(q);
  const pair = dietPair(words);
  if (pair) return pair;
  // "torta sin gluten para celíacos" and "torta para celíacos sin gluten" ask for the same.
  const apto = FOR_COELIACS.test(words) || FOR_COELIACS.test(words.replace(GLUTEN_FREE, ''));
  if (apto || GLUTEN_FREE.test(words)) {
    const dish = words.replace(GLUTEN_FREE, '').replace(FOR_COELIACS, '').replace(GLUTEN_FREE, '').replace(SOMEWHERE_TO_EAT, '').trim();
    return { dieta: 'sin-tacc', ...(apto ? { apto } : {}), ...(dish ? { q: dish } : {}) };
  }
  const dieta = match(words.replace(SOMEWHERE_TO_EAT, ''), DIET_WORDS);
  if (dieta) return { dieta };
  const rest = words.replace(KIND_OF_FOOD, '');
  if (rest === words) return null;
  const cocina = match(rest, CUISINE_WORDS);
  return cocina ? { cocina } : null;
}
