/**
 * Vocabulary of the dish taxonomy. Shared by the classifier (scripts/taxonomy)
 * and the site. Changing a slug renames a public URL: add, do not rename.
 */

export const CATEGORIES = {
  milanesas: 'Milanesas',
  minutas: 'Minutas',
  chivitos: 'Chivitos',
  hamburguesas: 'Hamburguesas',
  sandwiches: 'Sándwiches y wraps',
  pizzas: 'Pizzas y fainá',
  empanadas: 'Empanadas',
  pastas: 'Pastas',
  'carnes-y-parrilla': 'Carnes y parrilla',
  pollo: 'Pollo',
  'pescados-y-mariscos': 'Pescados y mariscos',
  sushi: 'Sushi',
  'wok-y-salteados': 'Wok y salteados',
  'ramen-y-sopas': 'Ramen, sopas y caldos',
  'tacos-y-mexicana': 'Tacos y mexicana',
  'arepas-y-latinas': 'Arepas y cocina latina',
  'kebab-y-arabe': 'Kebab, shawarma y árabe',
  'curry-e-india': 'Curry e India',
  'ensaladas-y-bowls': 'Ensaladas y bowls',
  'tartas-y-tortillas': 'Tartas y tortillas',
  guarniciones: 'Guarniciones',
  'desayunos-y-meriendas': 'Desayunos y meriendas',
  panaderia: 'Panadería y confitería',
  postres: 'Postres',
  helados: 'Helados',
  bebidas: 'Bebidas',
  'bebidas-alcoholicas': 'Bebidas con alcohol',
  combos: 'Combos y promos',
  'salsas-y-extras': 'Salsas y agregados',
  almacen: 'Almacén',
  'no-comida': 'No es comida',
} as const;

export const CUISINES = {
  uruguaya: 'Uruguaya',
  italiana: 'Italiana',
  japonesa: 'Japonesa',
  china: 'China',
  coreana: 'Coreana',
  tailandesa: 'Tailandesa',
  vietnamita: 'Vietnamita',
  india: 'India',
  'arabe-y-medio-oriente': 'Árabe y Medio Oriente',
  armenia: 'Armenia',
  griega: 'Griega',
  turca: 'Turca',
  peruana: 'Peruana',
  mexicana: 'Mexicana',
  venezolana: 'Venezolana',
  colombiana: 'Colombiana',
  brasilera: 'Brasilera',
  argentina: 'Argentina',
  espanola: 'Española',
  francesa: 'Francesa',
  alemana: 'Alemana',
  estadounidense: 'Estadounidense',
  hawaiana: 'Hawaiana',
  fusion: 'Fusión',
  internacional: 'Internacional',
} as const;

/** Diets are read from the menu text (see lib/taxonomy/diets.ts), never guessed. */
export const DIETS = {
  vegano: 'Vegano',
  vegetariano: 'Vegetariano',
  'sin-tacc': 'Sin TACC',
} as const;

/**
 * How unusual a dish is in Uruguay, judged by how many places sell it here,
 * not by how exotic it is in its home country.
 */
export const RARITY = {
  0: 'Clásico',
  1: 'Habitual',
  2: 'Poco común',
  3: 'Exótico',
} as const;

export type CategorySlug = keyof typeof CATEGORIES;
export type CuisineSlug = keyof typeof CUISINES;
export type DietSlug = keyof typeof DIETS;
export type Rarity = keyof typeof RARITY;

export const CATEGORY_SLUGS = Object.keys(CATEGORIES) as CategorySlug[];
export const CUISINE_SLUGS = Object.keys(CUISINES) as CuisineSlug[];
export const DIET_SLUGS = Object.keys(DIETS) as DietSlug[];

/** Categories that are not dishes: kept in the data, left out of dish pages. */
export const NON_DISH_CATEGORIES: ReadonlySet<CategorySlug> = new Set(['bebidas', 'bebidas-alcoholicas', 'almacen', 'combos', 'salsas-y-extras', 'no-comida']);

/** What the classifier says about one product name. */
export interface Classification {
  /** Canonical dish, generic ("Pad thai", "Milanesa napolitana"); null when it is not a dish. */
  dish: string | null;
  category: CategorySlug;
  cuisine: CuisineSlug;
  rarity: Rarity;
}

/** One canonical dish of the index built from the classified catalog. */
export interface DishEntry {
  slug: string;
  name: string;
  category: CategorySlug;
  cuisine: CuisineSlug;
  rarity: Rarity;
  diets: DietSlug[];
  /** Name search sent to the catalog; results are then kept only when they classify as this dish. */
  query: string;
  /** One factual sentence: what the dish is. Empty until described. */
  summary: string;
  vendors: number;
  products: number;
  cities: string[];
  min: number | null;
  median: number | null;
  /** Up to 6 product photos published by the places that sell it. */
  photos: string[];
  /** Normalized product names that classify as this dish (for matching live results). */
  names: string[];
}

/** A dish gets its own page when two places sell it, or one sells it and it is rare. */
export function hasPage(entry: { vendors: number; rarity: number }): boolean {
  return entry.vendors >= 2 || (entry.rarity >= 2 && entry.vendors >= 1);
}

/**
 * Where an old dish URL goes (data/taxonomy/redirects.json): to the dish that
 * took its place, or to its category when it was folded into nothing (a
 * combo, a misfiled name) or no longer earns a page.
 */
export type DishRedirects = { dishes: Record<string, string>; categories: Record<string, string> };
