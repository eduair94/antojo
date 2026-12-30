import { DIET_SLUGS, type DietSlug } from './taxonomy/schema';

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

/** A city with fewer places than this has its page, but search engines are not sent to it. */
export const MIN_DIET_PLACES = 5;

/** /sin-gluten, or /sin-gluten/salto for one city. */
export const dietPath = (diet: DietSlug, city?: string): string => `${DIET_PAGES[diet].path}${city ? `/${city}` : ''}`;

/** "veganas y sin gluten". */
export const dietWords = (diets: readonly DietSlug[]): string => new Intl.ListFormat('es', { type: 'conjunction' }).format(diets.map((diet) => DIET_PAGES[diet].word));
