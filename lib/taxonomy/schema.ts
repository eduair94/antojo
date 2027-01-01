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

/** Diets are read from the menu text (lib/taxonomy/diets.ts); a guess is another thing, always shown with "Preguntar" (lib/taxonomy/diet-asks.ts). */
export const DIETS = {
  vegano: 'Vegano',
  vegetariano: 'Vegetariano',
  'sin-tacc': 'Sin gluten',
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
/** The one of some diets that fewest menu lines and places state. */
export const rarestDiet = (diets: readonly DietSlug[]): DietSlug | undefined => (['sin-tacc', 'vegano', 'vegetariano'] as const).find((diet) => diets.includes(diet));

/** Categories that are not dishes: kept in the data, left out of dish pages. */
export const NON_DISH_CATEGORIES: ReadonlySet<CategorySlug> = new Set(['bebidas', 'bebidas-alcoholicas', 'almacen', 'combos', 'salsas-y-extras', 'no-comida']);

/** Drinks are not dishes, but they get their own pages (/bebida/[slug]) and list (/bebidas). */
export const DRINK_CATEGORIES: ReadonlySet<CategorySlug> = new Set(['bebidas', 'bebidas-alcoholicas']);

/** Categories that never become an index entry: neither a dish nor a drink. */
export const UNINDEXED_CATEGORIES: ReadonlySet<CategorySlug> = new Set([...NON_DISH_CATEGORIES].filter((slug) => !DRINK_CATEGORIES.has(slug)));

export function isDrinkCategory(category: CategorySlug): boolean {
  return DRINK_CATEGORIES.has(category);
}

/**
 * Kinds of drink, read from the drink's name by lib/taxonomy/drinks.ts (no
 * model call). The first eight have no alcohol. Changing a slug renames a
 * public filter value: add, do not rename.
 */
export const DRINK_TYPES = {
  gaseosas: 'Gaseosas y refrescos',
  aguas: 'Aguas',
  jugos: 'Jugos y limonadas',
  licuados: 'Licuados, smoothies y batidos',
  cafe: 'Café',
  te: 'Té, mate e infusiones',
  chocolate: 'Chocolate y leche',
  energizantes: 'Energizantes e isotónicas',
  cervezas: 'Cervezas',
  vinos: 'Vinos, espumantes y sidras',
  tragos: 'Tragos y cócteles',
  destilados: 'Whisky, gin y destilados',
  otras: 'Otras bebidas',
} as const;

export type DrinkTypeSlug = keyof typeof DRINK_TYPES;
export const DRINK_TYPE_SLUGS = Object.keys(DRINK_TYPES) as DrinkTypeSlug[];
export const ALCOHOLIC_DRINK_TYPES: ReadonlySet<DrinkTypeSlug> = new Set(['cervezas', 'vinos', 'tragos', 'destilados']);

/** What the classifier says about one product name. */
export interface Classification {
  /** Canonical dish, generic ("Pad thai", "Milanesa napolitana"); null when it is not a dish. */
  dish: string | null;
  category: CategorySlug;
  cuisine: CuisineSlug;
  rarity: Rarity;
  /** The model that said so when it was not Claude (scripts/taxonomy/gemini.ts). */
  by?: string;
}

/** One canonical dish of the index built from the classified catalog. */
export interface DishEntry {
  slug: string;
  name: string;
  category: CategorySlug;
  cuisine: CuisineSlug;
  rarity: Rarity;
  diets: DietSlug[];
  /** Diets most of its lines may be of without saying so (lib/taxonomy/diet-asks.ts): shown with "Preguntar". */
  ask?: DietSlug[];
  /** Name search sent to the catalog; results are then kept only when they classify as this dish. */
  query: string;
  /** One factual sentence: what the dish is. Empty until described. */
  summary: string;
  /** Places that sell it, on the app or on their own menu. */
  vendors: number;
  /** Places that name it and price it nowhere, on top of `vendors`: they earn a dish its page and enter no other number. */
  unpriced?: number;
  /** How many of `vendors` sell it on PedidosYa; the rest only list it on their own menu. */
  appVendors: number;
  /** Somebody delivers it; false: every place is pickup only; null: no source says (own menus). */
  delivers: boolean | null;
  products: number;
  cities: string[];
  min: number | null;
  median: number | null;
  /** Up to 6 product photos published by the places that sell it. */
  photos: string[];
  /** Normalized product names that classify as this dish (for matching live results). */
  names: string[];
  /** Names that are this dish only under some menu sections (lib/taxonomy/line-labels.ts): enough to search for its lines, no proof by themselves. Absent when there are none. */
  alsoNamed?: string[];
  /** Kind of drink; only on entries of a drink category (see DRINK_CATEGORIES). */
  drinkType?: DrinkTypeSlug;
  /** Slug of the base dish this one is a variant of ("Empanada de carne" → "empanadas"). */
  family?: string;
  /** What it is within its family ("Carne", "Jamón y queso"); only together with `family`. */
  variant?: string;
  /** On a base dish: its numbers with every variant counted. The fields above are the base dish's alone. */
  whole?: FamilyNumbers;
}

/** The numbers of a dish and all its variants together. */
export type FamilyNumbers = Pick<DishEntry, 'vendors' | 'unpriced' | 'appVendors' | 'delivers' | 'min' | 'median'>;

/** How many places sell a dish, any variant of it for a base dish. */
export function placesOf(entry: { vendors: number; whole?: { vendors: number } }): number {
  return entry.whole?.vendors ?? entry.vendors;
}

type Makers = Pick<DishEntry, 'vendors' | 'unpriced'>;

/** How many places are known to make it, with a price or without one. */
export function makersOf(entry: Makers & { whole?: Makers }): number {
  const { vendors, unpriced = 0 } = entry.whole ?? entry;
  return vendors + unpriced;
}

/** A dish gets its own page when two places make it (any variant of it, for a base dish), or one makes it and it is rare. */
export function hasPage(entry: Makers & { rarity: number; whole?: Makers }): boolean {
  const makers = makersOf(entry);
  return makers >= 2 || (entry.rarity >= 2 && makers >= 1);
}

/**
 * Where an old dish URL goes (data/taxonomy/redirects.json): to the dish that
 * took its place, or to its category when it was folded into nothing (a
 * combo, a misfiled name) or no longer earns a page.
 */
export type DishRedirects = { dishes: Record<string, string>; categories: Record<string, string> };
