import type { DietSlug } from '../../lib/taxonomy/schema';

/**
 * The foods with a ranking ("/tops/hamburguesa"): how people name them when
 * they ask "¿dónde está la mejor…?" and what the site shows for each.
 * `slug` is the URL and never changes.
 */
export interface FoodSearch {
  slug: string;
  /** What Reddit and YouTube are searched for, one search per entry. */
  queries: string[];
  /** A thread is about this food when its title matches. */
  title: RegExp;
}

export const FOOD_SEARCHES: FoodSearch[] = [
  {
    slug: 'hamburguesa',
    queries: ['mejor hamburguesa', 'hamburguesas montevideo', 'hamburgueserías', 'burger montevideo', 'tier list hamburguesas', 'ranking burgers', 'smash burger'],
    title: /hambur?gu?es|burger|\bburga/i,
  },
  {
    slug: 'pizza',
    queries: ['mejor pizza', 'pizzería montevideo', 'pizza recomienden', 'muzzarella mejor', 'pizza napolitana', 'pizza por metro', 'tier list pizza'],
    title: /pizz|muzza|muzarela/i,
  },
  { slug: 'chivito', queries: ['mejor chivito', 'chivito montevideo', 'chivitería', 'chivito recomiendan', 'tier list chivitos'], title: /chivit/i },
  { slug: 'milanesa', queries: ['mejor milanesa', 'milanesas montevideo', 'milanesa al pan', 'milanesa recomienden'], title: /milanes|\bmilas?\b/i },
  { slug: 'empanadas', queries: ['mejores empanadas', 'empanadas montevideo', 'empanadas recomiendan', 'tier list empanadas'], title: /empanad/i },
  { slug: 'sushi', queries: ['mejor sushi', 'sushi montevideo', 'sushi recomienden', 'sushi libre', 'tier list sushi'], title: /sushi/i },
  { slug: 'helado', queries: ['mejor helado', 'mejor heladería', 'heladerías montevideo', 'helado artesanal', 'dulce de leche helado'], title: /helad/i },
  {
    slug: 'parrilla',
    queries: ['mejor parrilla', 'parrillada montevideo', 'mejor asado restaurante', 'donde comer carne montevideo', 'asado restaurante recomienden'],
    title: /parrill|asado|\bcarne\b|steak/i,
  },
  {
    slug: 'pasta',
    queries: ['mejores pastas', 'pastas montevideo', 'ravioles donde comer', 'ñoquis mejores', 'fábrica de pastas', 'capeletis caruso'],
    title: /\bpastas?\b|raviol|ñoqui|noqui|sorrentin|capelet|tallarin/i,
  },
  { slug: 'pancho', queries: ['mejor pancho', 'panchos montevideo', 'húngara mejor', 'frankfurter mejor'], title: /panch|h[uú]ngara|frankf/i },
  { slug: 'choripan', queries: ['mejor choripán', 'choripan montevideo', 'mejor chorizo', 'chorizos marca'], title: /chori[pz]/i },
  {
    slug: 'bizcochos',
    queries: ['mejores bizcochos', 'panadería mejores bizcochos', 'medialunas mejores', 'mejor panadería montevideo', 'croissant montevideo'],
    title: /bizcoch|panader|medialun|croiss?ant|facturas/i,
  },
  {
    slug: 'alfajor',
    queries: ['mejor alfajor', 'tier list alfajores', 'alfajores uruguayos', 'ranking alfajores', 'alfajor artesanal', 'alfajores de maicena'],
    title: /alfajor/i,
  },
  {
    slug: 'cafe',
    queries: ['mejor café montevideo', 'cafetería montevideo', 'café de especialidad', 'cafeterías recomienden', 'donde merendar'],
    title: /\bcaf[eé]|cafeter|merend|merienda|brunch|desayun/i,
  },
  {
    slug: 'torta',
    queries: ['mejor torta', 'mejores postres', 'cheesecake montevideo', 'tortas cumpleaños montevideo', 'chajá postre', 'rogel', 'tiramisú'],
    title: /\btortas?\b|postre|cheesecake|chaj[aá]|rogel|tiramis|lemon pie/i,
  },
  { slug: 'papas-fritas', queries: ['mejores papas fritas', 'papas fritas montevideo', 'papas con cheddar'], title: /papas/i },
  { slug: 'pollo-frito', queries: ['mejor pollo frito', 'pollo frito montevideo', 'alitas de pollo', 'mejor pollo al spiedo'], title: /pollo|alitas|wings/i },
  {
    slug: 'shawarma',
    queries: ['mejor shawarma', 'shawarma montevideo', 'kebab', 'comida árabe montevideo', 'falafel', 'lehmeyun'],
    title: /shawar|kebab|[aá]rabe|falafel|lehmey|armeni/i,
  },
  { slug: 'tacos', queries: ['mejores tacos', 'comida mexicana montevideo', 'burritos montevideo', 'tacos recomienden'], title: /taco|mexican|burrito|nacho/i },
  {
    slug: 'ramen',
    queries: ['mejor ramen', 'ramen montevideo', 'comida coreana', 'comida china montevideo', 'comida asiática', 'comida japonesa'],
    title: /ramen|corean|\bchin[ao]\b|asi[aá]tic|japon[eé]s|tailand|\bthai|\bwok/i,
  },
  {
    slug: 'arepas',
    queries: ['mejores arepas', 'comida venezolana montevideo', 'tequeños', 'ceviche montevideo', 'comida peruana', 'comida colombiana'],
    title: /arepa|venezolan|teque[nñ]|ceviche|peruan|colombian/i,
  },
  { slug: 'tortas-fritas', queries: ['mejores tortas fritas', 'torta frita', 'churros montevideo'], title: /tortas? frit|churro/i },
  {
    slug: 'pescado',
    queries: ['mejor pescado', 'mariscos montevideo', 'paella montevideo', 'rabas', 'miniaturas pescado', 'chipirones'],
    title: /pescad|marisc|paella|\brabas\b|miniatura|chipir/i,
  },
  { slug: 'fugazzeta', queries: ['mejor fainá', 'faina montevideo', 'figazza', 'fugazzeta'], title: /fain[aá]|figazz|fugazz/i },
  { slug: 'vegano', queries: ['comida vegana montevideo', 'restaurante vegetariano', 'hamburguesa vegana'], title: /vegan|vegetarian/i },
  { slug: 'sin-gluten', queries: ['sin gluten montevideo', 'celíacos restaurantes'], title: /gluten|cel[ií]ac/i },
];

/** Threads about eating out in general: every food in them counts. */
export const GENERAL_SEARCH: FoodSearch = {
  slug: 'general',
  queries: [
    'mejores restaurantes montevideo',
    'donde comer montevideo',
    'recomienden restaurante',
    'lugares para comer',
    'joyitas gastronómicas',
    'restaurantes sobrevalorados',
    'comida delivery recomienden',
    'mejor comida pedidosya',
    'bodegón montevideo',
    'mejor carrito',
    'donde comer punta del este',
    'donde comer canelones',
    'donde comer ciudad de la costa',
    'donde comer salto',
    'donde comer paysandú',
    'donde comer colonia',
    'donde comer maldonado',
    'donde comer rivera',
    'donde comer piriápolis',
    'comer rico y barato montevideo',
    'mejor comida rápida uruguay',
    'restaurant recommendations',
    'where to eat',
    'best food',
  ],
  title: /restaur|\bcomer\b|comida|gastron|bodeg[oó]n|carrit|delivery|pedidos ?ya|\bpya\b|\bpeya\b|\beat\b|\bfood\b|cenar|cena\b|almorzar|sobrevalorad/i,
};

/**
 * Foods ranked from the menus (carta.ts): too few people discuss them for a
 * ranking of opinions. What is said counts too: the opinions whose product
 * matches, and the ones of a thread about it (`title`).
 */
export interface MenuFood extends FoodSearch {
  /** What the menus are searched for. lib/tops/carta.ts says which lines found are the food. */
  menus: string[];
  /** The products people name that are this food, and the foods they were read as (extract.ts): a burger with doughnuts for bread is not a dessert. */
  product: RegExp;
  readAs: ReadonlySet<string>;
}

const SWEETS = new Set(['otra', 'torta', 'bizcochos', 'cafe', 'helado']);
const DRINKS = new Set(['otra', 'cafe', 'vegano']);
const ROLL = /\brol(l|lo|lito|e)?s? de (manzana y )?canela|cinn?amon ?rolls?|cinnabon/i;

export const MENU_FOODS: MenuFood[] = [
  {
    slug: 'rolls-de-canela',
    queries: ['roll de canela', 'rolls de canela', 'rollos de canela', 'cinnamon roll'],
    title: ROLL,
    menus: ['roll de canela', 'rol de canela', 'rollo de canela', 'cinnamon roll', 'cinnabon', 'cinnapack', 'pecanbon'],
    product: ROLL,
    readAs: SWEETS,
  },
  {
    slug: 'limonada-con-jengibre',
    queries: ['limonada con jengibre', 'mejor limonada'],
    title: /mejor(es)? limonadas?|limonada (con|de) (menta y )?jengibre/i,
    menus: ['limonada jengibre', 'limonada menta jengibre', 'limonada', 'jugo limon jengibre', 'ginger lemonade'],
    product: /limonada.*jengibre|jengibre.*lim[oó]n|ginger lemonade/i,
    readAs: DRINKS,
  },
  {
    slug: 'limonada-con-menta-y-jengibre',
    queries: ['limonada con menta y jengibre'],
    title: /limonada (con|de) (menta y jengibre|jengibre y menta)/i,
    menus: ['limonada menta jengibre', 'limonada jengibre', 'limonada menta', 'limonada', 'limon menta jengibre', 'mint lemonade'],
    product: /limonada.*(menta.*jengibre|jengibre.*menta)/i,
    readAs: DRINKS,
  },
  {
    slug: 'frosting',
    queries: ['carrot cake', 'mejor dona', 'donuts', 'red velvet', 'cupcakes'],
    // "Alguien me dona una PC" is not about doughnuts.
    title: /carrot cake|red velvet|cup ?cakes?|\bdonuts?\b|(mejor(es)?|ricas) donas?\b/i,
    menus: ['frosting', 'carrot cake', 'torta de zanahoria', 'red velvet', 'cupcake', 'donut', 'dona', 'glaseado'],
    product: /frosting|carrot|zanahoria|red velvet|cup ?cake|\bdon(a|ut)s?\b/i,
    readAs: SWEETS,
  },
];

/**
 * Diets, ranked from what the menus state: the places (`slug`) and the dishes
 * (`dishes`). People do discuss them, but too few for a ranking of opinions
 * (2026-12-23: 22 opinions of vegan food, 16 of gluten free); theirs count
 * too, read under `readAs` in FOOD_SEARCHES.
 */
export interface DietPlacesFood {
  slug: string;
  dishes: string;
  diet: DietSlug;
  /** What Google calls the places about it. Vegan food is vegetarian too. */
  googleCategories: string[];
  readAs: string;
}

export const DIET_PLACES: DietPlacesFood[] = [
  { slug: 'sin-gluten', dishes: 'platos-sin-gluten', diet: 'sin-tacc', googleCategories: ['gluten'], readAs: 'sin-gluten' },
  { slug: 'vegetariano', dishes: 'platos-vegetarianos', diet: 'vegetariano', googleCategories: ['vegetarian', 'vegan'], readAs: 'vegano' },
  { slug: 'vegano', dishes: 'platos-veganos', diet: 'vegano', googleCategories: ['vegan'], readAs: 'vegano' },
];
