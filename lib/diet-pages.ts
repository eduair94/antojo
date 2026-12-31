import { count } from './format';
import { DIET_SLUGS, DIETS, rarestDiet, type DietSlug } from './taxonomy/schema';

/** The pages of places by diet: their address and how a sentence names each diet. Pure. */

export interface DietPageInfo {
  path: '/sin-gluten' | '/vegetariano' | '/vegano';
  /** "Dónde comer sin gluten". */
  title: string;
  /** "Restaurantes sin gluten en Salto": the words people search with. */
  places: string;
  /** "Lugares con opciones sin gluten". */
  options: string;
  /** "3 opciones sin gluten", "1 opción vegetariana". */
  word: string;
  one: string;
  /** "Platos sin gluten". */
  dishes: string;
  /** Its chip among the kinds of place. */
  filter: string;
  /** What a place about that food is called. */
  dedicated: string;
}

export const DIET_PAGES: Record<DietSlug, DietPageInfo> = {
  'sin-tacc': {
    path: '/sin-gluten',
    title: 'Dónde comer sin gluten',
    places: 'Restaurantes sin gluten',
    options: 'opciones sin gluten',
    word: 'sin gluten',
    one: 'sin gluten',
    dishes: 'sin gluten',
    filter: 'Sin gluten',
    dedicated: 'Especializado en sin gluten',
  },
  vegetariano: {
    path: '/vegetariano',
    title: 'Dónde comer vegetariano',
    places: 'Restaurantes vegetarianos',
    options: 'opciones vegetarianas',
    word: 'vegetarianas',
    one: 'vegetariana',
    dishes: 'vegetarianos',
    filter: 'Vegetarianos',
    dedicated: 'Especializado en comida vegetariana',
  },
  vegano: {
    path: '/vegano',
    title: 'Dónde comer vegano',
    places: 'Restaurantes veganos',
    options: 'opciones veganas',
    word: 'veganas',
    one: 'vegana',
    dishes: 'veganos',
    filter: 'Veganos',
    dedicated: 'Especializado en comida vegana',
  },
};

export const DIET_PAGE_SLUGS = DIET_SLUGS;

/**
 * The diets to choose from, the most useful next: the ones chosen, then "Sin gluten", which goes with either of the
 * others. Vegan food is vegetarian, so those two together say nothing new.
 */
export const dietChoices = (chosen: readonly DietSlug[]): DietSlug[] => {
  const rank = (diet: DietSlug) => (chosen.includes(diet) ? 0 : diet === 'sin-tacc' ? 1 : 2);
  return [...DIET_SLUGS].sort((a, b) => rank(a) - rank(b));
};

/** The other diet a dish can be of at the same time ("Vegetarianos y sin gluten"), for the links from one diet's page. */
export const dietPairs = (diet: DietSlug): DietSlug[][] =>
  diet === 'sin-tacc'
    ? [
        ['vegetariano', 'sin-tacc'],
        ['vegano', 'sin-tacc'],
      ]
    : [[diet, 'sin-tacc']];

/** The choice inside "Sin gluten" for people with coeliac disease (isApto in lib/diet-fit.ts). */
export const APTO_LABEL = 'Apto celíacos';

/** What a gluten-free list holds, said beside it: with traces and their warning, or only what is fit for people with coeliac disease. */
export const coeliacRule = (apto: boolean): string =>
  apto
    ? 'Solo lo que la carta llama apto para celíacos, sin los lugares cuya carta avisa de trazas.'
    : `También figuran platos que pueden tener trazas, con su aviso. Si tenés celiaquía, elegí «${APTO_LABEL}».`;

/** `?dieta=vegetariano,sin-tacc`, as every list with this filter reads it; nothing without a diet. */
export const dietParam = (diets: readonly DietSlug[] | undefined): string => (diets?.length ? `?dieta=${diets.join(',')}` : '');

const LIST = new Intl.ListFormat('es', { type: 'conjunction' });

/** A city with fewer places than this has its page, but search engines are not sent to it. */
export const MIN_DIET_PLACES = 5;

/** /sin-gluten, or /sin-gluten/salto for one city. */
export const dietPath = (diet: DietSlug, city?: string): string => `${DIET_PAGES[diet].path}${city ? `/${city}` : ''}`;

/** Some diets without the one another implies: a vegan menu is vegetarian. */
const said = (diets: readonly DietSlug[]): DietSlug[] => diets.filter((diet) => diet !== 'vegetariano' || !diets.includes('vegano'));

/** "veganas y sin gluten"; "veganas y aptas para celíacos". */
export const dietWords = (diets: readonly DietSlug[], apto = false): string =>
  LIST.format(diets.map((diet) => (apto && diet === 'sin-tacc' ? 'aptas para celíacos' : DIET_PAGES[diet].word)));

/** "opciones veganas y sin gluten", of a place's menu. */
export const dietOptions = (diets: readonly DietSlug[], apto = false): string => `opciones ${dietWords(said(diets), apto)}`;

/**
 * The page of the places whose menus state every one of some diets
 * ("/sin-gluten?tambien=vegetariano"), the nearest first when there is an
 * address. The parameters are those of `parseDietFilters` (lib/diet-places.ts).
 */
export function dietPlacesHref(diets: readonly DietSlug[], { near = false, apto = false } = {}): string | null {
  const lead = rarestDiet(diets);
  if (!lead) return null;
  const others = said(diets).filter((diet) => diet !== lead);
  const query = [others.length > 0 && `tambien=${others.join(',')}`, apto && lead === 'sin-tacc' && 'apto=1', near && 'orden=cerca'].filter(Boolean).join('&');
  return `${dietPath(lead)}${query && `?${query}`}`;
}

/** "vegetariano y sin gluten", after "Preguntar": a vegan dish is vegetarian already. */
export const askWords = (diets: readonly DietSlug[]): string => LIST.format(said(diets).map((diet) => DIETS[diet].toLowerCase()));

/** "vegetarianos y sin gluten", of dishes. */
export const dishDietWords = (diets: readonly DietSlug[]): string => LIST.format(diets.map((diet) => DIET_PAGES[diet].dishes));

/** How many lines of a menu are of a diet, never one figure for what it states and what is only worth asking. */
export const optionsCount = (stated: number, ask: number): string => [stated > 0 ? count(stated) : '', ask > 0 ? `${count(ask)} para preguntar` : ''].filter(Boolean).join(' + ');
