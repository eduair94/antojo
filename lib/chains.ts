import type { Product, Vendor } from './catalog';
import type { MenuLine } from './menu';
import { lineKey } from './own-price';
import type { CategorySlug } from './taxonomy/schema';
import { normalize, slugify } from './text';

/**
 * Chains with a page of their own (/cadena/grido): what their menu costs, how
 * much that changes from one branch to another, and where the branches are.
 * People look chains up by name ("grido precios", 720 searches a month in
 * Uruguay; "kfc uruguay", 2,900) and each branch page only answers for itself.
 *
 * The list is kept by hand: two places called "La Esquina" are not a chain.
 * Pure, tested in tests/chains.test.ts; lib/chain-reads.ts asks the catalog.
 */
export interface Chain {
  slug: string;
  name: string;
  /** Its name is food too ("papas con mostaza"): beside a dish, it does not mean the chain. */
  alsoFood?: boolean;
  /** What it sells, after its name: "Grido, heladería". */
  sells: string;
  /** The food it is best known for: its picture, and the way to the same food elsewhere. */
  category: CategorySlug;
  /** How its branches start on the delivery app and on Google Maps, spelled any way they spell them. */
  prefix: RegExp;
  /** Words the catalog finds its branches by. */
  query: string;
  /** What people ask its price of, best known first, named as its menu names it: shown before the whole menu. */
  classics?: readonly string[];
}

const APOSTROPHE = "['´`’]?";

export const CHAINS: readonly Chain[] = [
  {
    slug: 'grido',
    name: 'Grido',
    sells: 'heladería',
    category: 'helados',
    prefix: /^grido\b( helados?\b)?/i,
    query: 'grido',
    classics: [
      'Helado 1 kg',
      'Helado 1/2 kg',
      'Helado 1/4 Kg',
      'Grido Familiar Pote 3L N°1',
      'Almendrado (unidad)',
      'Bombón escocés (unidad)',
      'Alfajor helado Cookies and Cream',
      'Torta Grido rellena (12 porciones)',
    ],
  },
  {
    slug: 'mcdonalds',
    name: "McDonald's",
    sells: 'hamburguesas',
    category: 'hamburguesas',
    prefix: new RegExp(`^mc ?donald${APOSTROPHE}s\\b`, 'i'),
    query: "mcdonald's",
    classics: [
      'Big Mac',
      'McCombo Grande Big Mac',
      'Cuarto de Libra con Queso',
      'McCombo Grande Cuarto de Libra con Queso',
      'Chicken McNuggets 10 unidades',
      'Cajita Feliz Hamburguesa',
      'McFlurry Oreo',
      'Triple Hamburguesa con queso',
    ],
  },
  { slug: 'subway', name: 'Subway', sells: 'sándwiches', category: 'sandwiches', prefix: /^subway\b/i, query: 'subway' },
  { slug: 'bocatti', name: 'Bocatti', sells: 'empanadas', category: 'empanadas', prefix: /^bocatti\b( empanadas\b)?/i, query: 'bocatti' },
  {
    slug: 'burger-king',
    name: 'Burger King',
    sells: 'hamburguesas',
    category: 'hamburguesas',
    prefix: /^burger king\b/i,
    query: 'burger king',
    classics: ['Whopper', 'Combo Whopper', 'Doble Whopper', 'Mega Stacker 2.0', 'Combo Mega Stacker 2.0', 'Big King', 'Nuggets X10', 'King Jr Hamburguesa'],
  },
  { slug: 'pagnifique', name: 'Pagnifique', sells: 'panadería', category: 'panaderia', prefix: /^pagnifique\b(?!.*\bresto\b)/i, query: 'pagnifique' },
  {
    slug: 'freddo',
    name: 'Freddo',
    alsoFood: true,
    sells: 'heladería',
    category: 'helados',
    prefix: /^freddo\b/i,
    query: 'freddo',
    classics: ['Helado 1 kg', 'Helado 1/2 Kg', 'Helado 1/4 Kg', 'Cucurucho'],
  },
  {
    slug: 'la-pasiva',
    name: 'La Pasiva',
    sells: 'panchos, pizza y chivitos',
    category: 'chivitos',
    prefix: /^la pasiva\b/i,
    query: 'la pasiva',
    classics: [
      'Pancho',
      'Pancho con muzzarella',
      'Chivito canadiense al plato',
      'Chivito al pan con fritas',
      'Pizza muzzarella',
      'Fainá',
      'Húngara con muzzarella',
      'Milanesa napolitana',
    ],
  },
  { slug: 'starbucks', name: 'Starbucks', sells: 'cafetería', category: 'desayunos-y-meriendas', prefix: /^starbucks\b/i, query: 'starbucks' },
  { slug: 'milanga-mia', name: 'Milanga Mía', sells: 'milanesas', category: 'milanesas', prefix: /^milanga m[ií]a(?!\p{L})/iu, query: 'milanga mia' },
  { slug: 'sbarro', name: 'Sbarro', sells: 'pizza', category: 'pizzas', prefix: /^sbarro\b/i, query: 'sbarro' },
  // "Mostaza Café & Postres" and "Mostaza Liviano" are other menus of the same doors.
  {
    slug: 'mostaza',
    name: 'Mostaza',
    alsoFood: true,
    sells: 'hamburguesas',
    category: 'hamburguesas',
    prefix: /^mostaza\b(?![\s-]*(?:liviano|caf[eé]))/i,
    query: 'mostaza',
    classics: ['Mega Cuarto', 'Combo Mega Cuarto', 'Mega Taste', 'Combo Mega Taste', 'Combo Mega Cheese Bacon', 'Nuggets x10', 'Cajita Mostaza Nuggets', 'Sundae a elección'],
  },
  { slug: 'la-cigale', name: 'La Cigale', sells: 'heladería', category: 'helados', prefix: /^(?:helader[ií]a )?la cigale\b/i, query: 'la cigale' },
  { slug: 'rodelu', name: 'Rodelú', sells: 'pizzería', category: 'pizzas', prefix: /^(?:pizzer[ií]a )?rodel[uú](?!\p{L})/iu, query: 'rodelu' },
  {
    slug: 'noahs',
    name: "Noah's",
    sells: 'ensaladas y wraps',
    category: 'ensaladas-y-bowls',
    prefix: new RegExp(`^noah${APOSTROPHE}s\\b( green kitchen\\b)?`, 'i'),
    query: "noah's",
  },
  { slug: 'donut-city', name: 'Donut City', sells: 'donas', category: 'desayunos-y-meriendas', prefix: /^donut city\b/i, query: 'donut city' },
  {
    slug: 'mafalda-empanadas',
    name: 'Mafalda Empanadas',
    sells: 'empanadas',
    category: 'empanadas',
    prefix: /^(?:mafalda empanadas|empanadas mafalda)\b/i,
    query: 'mafalda empanadas',
  },
  {
    slug: 'medialunas-calentitas',
    name: 'Medialunas Calentitas',
    sells: 'medialunas',
    category: 'desayunos-y-meriendas',
    prefix: /^medialunas calentitas\b/i,
    query: 'medialunas calentitas',
  },
  // "Lo de Pepe Ramos Generales", in Carmelo, is another place.
  {
    slug: 'lo-de-pepe',
    name: 'Lo de Pepe',
    sells: 'chivitos',
    category: 'chivitos',
    prefix: /^(?:(?:chivitos|restaurante) )?lo de pepe\b(?! ramos generales)/i,
    query: 'lo de pepe',
  },
  {
    slug: 'kfc',
    name: 'KFC',
    sells: 'pollo frito',
    category: 'pollo',
    prefix: /^kfc\b/i,
    query: 'kfc',
    classics: [
      'Bucket Mixto',
      'Trio Bucket',
      'Bucket Sanders',
      'Kentucky Chicken Sandwich',
      'Combo Kentucky Chicken Sandwich',
      'Nuggets x 10',
      'Pop Mediano',
      'Combo Twister Deluxe',
    ],
  },
  { slug: 'luccianos', name: "Lucciano's", sells: 'heladería', category: 'helados', prefix: new RegExp(`^lucciano${APOSTROPHE}s\\b`, 'i'), query: "lucciano's" },
  { slug: 'dominos', name: "Domino's", sells: 'pizza', category: 'pizzas', prefix: new RegExp(`^domino${APOSTROPHE}s\\b( pizza\\b)?`, 'i'), query: "domino's" },
];

/** With fewer branches there is nothing to compare: the page stays out of the index and of the lists. */
export const MIN_BRANCHES = 3;

export const chainPath = (chain: Pick<Chain, 'slug'>): string => `/cadena/${chain.slug}`;

export function chainBySlug(slug: string): Chain | undefined {
  return CHAINS.find((chain) => chain.slug === slug);
}

/** The chain a branch belongs to, by its name on the delivery app or on Google Maps. */
export function chainOf(name: string | null | undefined): Chain | undefined {
  return name ? CHAINS.find((chain) => chain.prefix.test(name)) : undefined;
}

/** What tells a branch from its sisters: "Grido - Pocitos - 5274" → "Pocitos". Null when its name says nothing else. */
export function branchLabel(chain: Chain, name: string): string | null {
  // From the first letter or number to the last one; then without the chain's own number for the branch.
  const between = (text: string) => /[\p{L}\p{N}](?:.*[\p{L}\p{N})])?/u.exec(text)?.[0] ?? '';
  const rest = between(between(name.replace(chain.prefix, '')).replace(/\b\d{4}$/, ''));
  // "Pagnifique 304" says nothing to a visitor either.
  return /\p{L}/u.test(rest) ? rest : null;
}

/** The menus a page compares: one branch per city first (prices move with the city), then more, the latest read first. */
export function menusToCompare<T extends Pick<Vendor, 'city' | 'menuObservedAt' | 'menuProducts'>>(branches: readonly T[], most: number): T[] {
  const latest = branches.filter((branch) => branch.menuProducts > 0).sort((a, b) => (b.menuObservedAt ?? '').localeCompare(a.menuObservedAt ?? ''));
  const firstOfCity = latest.filter((branch, index) => latest.findIndex((other) => other.city === branch.city) === index);
  return [...firstOfCity, ...latest.filter((branch) => !firstOfCity.includes(branch))].slice(0, most);
}

type ChainProduct = Pick<Product, 'id' | 'name' | 'description' | 'section' | 'price' | 'originalPrice' | 'image' | 'units' | 'unitPrice'>;

/** A line of a chain's menu. `differs`: some of the branches compared ask more for it than others. */
export type ChainLine = MenuLine & { differs: boolean };

/**
 * The chain's menu out of the menus of some branches: each product once, with
 * its price, or the lowest and the highest among those branches. Never one
 * figure for all of them when they differ: at La Pasiva almost every branch
 * sets its own. List prices (before a promotion): promotions change by the day
 * and by the branch. A product only one of several branches sells is left out.
 */
export function chainMenu(menus: readonly (readonly ChainProduct[])[]): ChainLine[] {
  // The longest menu sets the order; what it lacks goes after, in its own section.
  const byLength = [...menus].sort((a, b) => b.length - a.length);
  const products = new Map<string, { line: ChainProduct; perBranch: Map<number, Set<number>> }>();
  byLength.forEach((menu, branch) => {
    for (const line of menu) {
      const key = lineKey(line.name);
      const listed = Math.max(line.originalPrice ?? 0, line.price ?? 0);
      if (!key || !(listed > 0)) continue;
      const product = products.get(key) ?? { line, perBranch: new Map() };
      // The photo of any branch does.
      if (!product.line.image && line.image) product.line = { ...product.line, image: line.image };
      product.perBranch.set(branch, (product.perBranch.get(branch) ?? new Set()).add(listed));
      products.set(key, product);
    }
  });

  const selling = menus.filter((menu) => menu.length > 0).length;
  // Branches write one section several ways ("Sándwiches", "SANDWICHES"): the first one names it.
  const sections = new Map<string, string>();
  const sectionOf = (section: string | null) => {
    const name = sectionName(section?.trim() || 'Otros');
    const key = slugify(name);
    if (!sections.has(key)) sections.set(key, name);
    return sections.get(key)!;
  };
  return [...products.values()]
    .filter(({ perBranch }) => perBranch.size >= Math.min(2, selling))
    .map(({ line, perBranch }): ChainLine => {
      const branches = [...perBranch.values()];
      const prices = branches.flatMap((asked) => [...asked]);
      const [lowest, highest] = [Math.min(...prices), Math.max(...prices)];
      const varies = highest > lowest;
      return {
        id: line.id,
        name: line.name,
        description: line.description,
        section: sectionOf(line.section),
        price: lowest,
        image: line.image,
        units: varies ? null : line.units,
        unitPrice: !varies && line.units && line.units > 1 ? lowest / line.units : null,
        range: varies ? { lowest, highest } : null,
        // One branch listing the name at two prices sells two sizes: that is no difference between branches.
        differs: varies && branches.every((asked) => asked.size === 1),
      };
    });
}

/** A section's name as the rest of the site writes it: not in capitals ("COMBOS MOSTAZA"), and without a discount these list prices do not have ("Prefiero compartir desde 20% off"). */
export function sectionName(section: string): string {
  const name = section.replace(/(?: desde)? \d{1,2} ?% ?off\b/i, '');
  return name === name.toUpperCase() && /\p{L}{4}/u.test(name) ? name.charAt(0) + name.slice(1).toLowerCase() : name;
}

/** Fewer classics found than this, and the block says too little to stand above the menu. */
const MIN_CLASSICS = 3;

/** The menu's lines for a chain's `classics`, in that order; none when the menu has too few of them (a product renamed is left out, never guessed). */
export function classicLines<T extends { name: string }>(chain: Pick<Chain, 'classics'>, menu: readonly T[]): T[] {
  const byName = new Map(menu.map((line) => [lineKey(line.name), line]));
  const found = (chain.classics ?? []).flatMap((name) => byName.get(lineKey(name)) ?? []);
  return found.length >= MIN_CLASSICS ? found : [];
}

/** Further apart than this, two lines of one name may be two sizes: no example of a price that changes by branch. */
const EXAMPLE_RATIO = 1.6;

/** How many of the menu's lines cost more in one branch than in another, and a telling example: the widest gap in pesos. */
export function priceGaps(menu: readonly Pick<ChainLine, 'range' | 'name' | 'differs'>[]): { differ: number; example: { name: string; lowest: number; highest: number } | null } {
  const gaps = menu.flatMap(({ name, range, differs }) => (range && differs ? [{ name, ...range }] : []));
  const example = gaps
    .filter(({ lowest, highest }) => highest <= lowest * EXAMPLE_RATIO)
    .reduce<(typeof gaps)[number] | null>((most, gap) => (!most || gap.highest - gap.lowest > most.highest - most.lowest ? gap : most), null);
  return { differ: gaps.length, example };
}

/** Branches in the order they are listed: the city with more of them first, then by name. */
export function branchesByCity<T extends Pick<Vendor, 'city' | 'name'>>(branches: readonly T[]): T[] {
  const perCity = Map.groupBy(branches, (branch) => branch.city ?? '');
  const size = (branch: T) => perCity.get(branch.city ?? '')!.length;
  return [...branches].sort((a, b) => size(b) - size(a) || (a.city ?? '').localeCompare(b.city ?? '') || normalize(a.name ?? '').localeCompare(normalize(b.name ?? '')));
}
