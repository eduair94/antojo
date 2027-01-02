import { leadsName, type DishRule } from './dish-rule';
import type { CategorySlug, CuisineSlug } from './taxonomy/schema';

/**
 * Dishes with a hand-written query and summary and an AI-painted reference
 * image (public/platos/<slug>.webp). They lead the home page and keep their
 * URLs from the first version of the site. Every other dish page comes from
 * the taxonomy (lib/taxonomy).
 *
 * Coverage measured on 2026-12-15: every dish here has at least 9 places
 * selling it nationwide.
 */

export interface CuratedDish {
  slug: string;
  name: string;
  /** Name search sent to the catalog (`match=name`). */
  query: string;
  category: CategorySlug;
  cuisine: CuisineSlug;
  /** One factual sentence: what the dish is. No claims about places or prices. */
  summary: string;
  /** Words that drop look-alikes the name search returns (cinnamon rolls under "roll"). */
  exclude?: string[];
  /**
   * What a line must be to count, when the query word is shared by other food
   * (see DishRule). Its numbers then come from the matching lines, not from the
   * catalog's statistics over the whole search.
   */
  only?: DishRule;
  /** Sold by the piece: rank by price per piece (a line that does not say counts as 1). */
  byUnit?: boolean;
}

export const CURATED: CuratedDish[] = [
  {
    slug: 'milanesa-napolitana',
    name: 'Milanesa napolitana',
    query: 'milanesa napolitana',
    category: 'milanesas',
    cuisine: 'uruguaya',
    summary: 'Milanesa cubierta con salsa de tomate, jamón y muzzarella gratinada.',
  },
  {
    slug: 'milanesa-al-pan',
    name: 'Milanesa al pan',
    query: 'milanesa al pan',
    category: 'milanesas',
    cuisine: 'uruguaya',
    summary: 'Milanesa en pan, por lo general con lechuga, tomate y mayonesa.',
  },
  {
    slug: 'milanesa-de-pollo',
    name: 'Milanesa de pollo',
    query: 'milanesa de pollo',
    category: 'milanesas',
    cuisine: 'uruguaya',
    summary: 'Pechuga de pollo empanada y frita u horneada.',
  },
  {
    slug: 'revuelto-gramajo',
    name: 'Revuelto Gramajo',
    query: 'revuelto gramajo',
    category: 'minutas',
    cuisine: 'uruguaya',
    summary: 'Papas pay salteadas con huevo, jamón y cebolla.',
  },
  {
    slug: 'tortilla-de-papas',
    name: 'Tortilla de papas',
    query: 'tortilla',
    category: 'tartas-y-tortillas',
    cuisine: 'espanola',
    summary: 'Tortilla de huevo y papa, a veces con cebolla.',
    exclude: ['mexicana', 'harina', 'wrap', 'maiz'],
  },
  {
    slug: 'croquetas',
    name: 'Croquetas',
    query: 'croquetas',
    category: 'minutas',
    cuisine: 'internacional',
    summary: 'Croquetas empanadas y fritas, de carne, pollo, arroz o verdura.',
  },
  { slug: 'nuggets', name: 'Nuggets', query: 'nuggets', category: 'pollo', cuisine: 'estadounidense', summary: 'Bocados de pollo empanados.' },
  { slug: 'papas-fritas', name: 'Papas fritas', query: 'papas fritas', category: 'guarniciones', cuisine: 'internacional', summary: 'Papas fritas como plato o para compartir.' },
  {
    slug: 'ensalada-cesar',
    name: 'Ensalada César',
    query: 'ensalada cesar',
    category: 'ensaladas-y-bowls',
    cuisine: 'internacional',
    summary: 'Lechuga, croutons, parmesano y aderezo César, a menudo con pollo.',
  },
  {
    slug: 'chivito-al-plato',
    name: 'Chivito al plato',
    query: 'chivito al plato',
    category: 'chivitos',
    cuisine: 'uruguaya',
    summary: 'Lomo con jamón, muzzarella, huevo y panceta, servido al plato con guarnición.',
  },
  {
    slug: 'chivito-canadiense',
    name: 'Chivito canadiense',
    query: 'chivito canadiense',
    category: 'chivitos',
    cuisine: 'uruguaya',
    summary: 'Chivito en pan con panceta (bacon canadiense), jamón, queso y huevo.',
  },
  {
    slug: 'chivito-al-pan',
    name: 'Chivito al pan',
    query: 'chivito al pan',
    category: 'chivitos',
    cuisine: 'uruguaya',
    summary: 'Lomo en pan con jamón, muzzarella, lechuga, tomate y huevo.',
  },
  { slug: 'pizza-muzzarella', name: 'Pizza muzzarella', query: 'pizza muzzarella', category: 'pizzas', cuisine: 'uruguaya', summary: 'Pizza con salsa de tomate y muzzarella.' },
  { slug: 'pizzeta', name: 'Pizzeta', query: 'pizzeta', category: 'pizzas', cuisine: 'uruguaya', summary: 'Pizza individual de masa fina.' },
  { slug: 'faina', name: 'Fainá', query: 'faina', category: 'pizzas', cuisine: 'uruguaya', summary: 'Masa horneada de harina de garbanzo, sola o sobre la pizza.' },
  { slug: 'muzzarella', name: 'Muzzarella', query: 'muzzarella', category: 'pizzas', cuisine: 'uruguaya', summary: 'Pizza o porción de muzzarella, el clásico de pizzería.' },
  { slug: 'ravioles', name: 'Ravioles', query: 'ravioles', category: 'pastas', cuisine: 'italiana', summary: 'Pasta rellena, con salsa a elección.' },
  { slug: 'sorrentinos', name: 'Sorrentinos', query: 'sorrentinos', category: 'pastas', cuisine: 'italiana', summary: 'Pasta rellena redonda y grande, típica de jamón y queso.' },
  { slug: 'noquis', name: 'Ñoquis', query: 'ñoquis', category: 'pastas', cuisine: 'italiana', summary: 'Ñoquis de papa con salsa a elección.' },
  { slug: 'tallarines', name: 'Tallarines', query: 'tallarines', category: 'pastas', cuisine: 'italiana', summary: 'Pasta larga con salsa a elección.' },
  { slug: 'canelones', name: 'Canelones', query: 'canelones', category: 'pastas', cuisine: 'italiana', summary: 'Pasta enrollada rellena y gratinada con salsa.' },
  { slug: 'lasana', name: 'Lasaña', query: 'lasaña', category: 'pastas', cuisine: 'italiana', summary: 'Capas de pasta, relleno y salsa, gratinadas.' },
  {
    slug: 'asado',
    name: 'Asado',
    query: 'asado',
    category: 'carnes-y-parrilla',
    cuisine: 'uruguaya',
    summary: 'Tira de asado a la parrilla.',
    // "asado" is also how things are cooked. Measured 2027-01-01 over its 339 lines: 134 are something else ("Salsa de
    // morrón asado", $75, was the "Desde" of the page). "Asado negro" is a Venezuelan stew with its own page.
    only: { name: leadsName('asado', 'negro|(?:de tira )?vegano|de (?:cordero|cerdo|pollo|verduras?|vegetales)') },
  },
  { slug: 'entrecot', name: 'Entrecot', query: 'entrecot', category: 'carnes-y-parrilla', cuisine: 'uruguaya', summary: 'Corte de vaca a la parrilla o a la plancha.' },
  {
    slug: 'bondiola',
    name: 'Bondiola',
    query: 'bondiola',
    category: 'carnes-y-parrilla',
    cuisine: 'uruguaya',
    summary: 'Bondiola de cerdo, al plato o en pan.',
    // Food filled with it. A raviolón at $29 was the "Desde" of the page (2027-01-01).
    exclude: [
      'sorrentino',
      'sorrentinos',
      'raviol',
      'ravioles',
      'raviolon',
      'raviolones',
      'empanada',
      'empanadas',
      'croqueta',
      'croquetas',
      'scon',
      'scones',
      'tarta',
      'chipa',
      'croissant',
      'medialuna',
      'medialunas',
      'pizzeta',
      'tortilla',
    ],
  },
  { slug: 'hamburguesa', name: 'Hamburguesa', query: 'hamburguesa', category: 'hamburguesas', cuisine: 'estadounidense', summary: 'Hamburguesa en pan con sus agregados.' },
  { slug: 'lomito', name: 'Lomito', query: 'lomito', category: 'sandwiches', cuisine: 'uruguaya', summary: 'Sándwich de lomo con agregados.' },
  { slug: 'pancho', name: 'Pancho', query: 'pancho', category: 'sandwiches', cuisine: 'uruguaya', summary: 'Salchicha en pan con aderezos.' },
  {
    slug: 'olimpico',
    name: 'Olímpico',
    query: 'olimpico',
    category: 'sandwiches',
    cuisine: 'uruguaya',
    summary: 'Sándwich de miga en capas con jamón, queso, huevo, lechuga y tomate.',
  },
  {
    slug: 'sandwich-caliente',
    name: 'Sándwich caliente',
    query: 'caliente',
    category: 'sandwiches',
    cuisine: 'uruguaya',
    summary: 'Sándwich tostado de jamón y queso.',
    exclude: ['chocolate', 'cafe', 'te', 'leche', 'bebida'],
  },
  { slug: 'wrap', name: 'Wrap', query: 'wrap', category: 'sandwiches', cuisine: 'internacional', summary: 'Tortilla de harina enrollada con relleno.' },
  {
    slug: 'empanadas',
    name: 'Empanadas',
    query: 'empanada',
    category: 'empanadas',
    cuisine: 'uruguaya',
    summary: 'Empanadas de carne, jamón y queso, pollo, verdura y más.',
    exclude: ['masa', 'tapas'],
    byUnit: true,
  },
  {
    slug: 'rolls-de-sushi',
    name: 'Rolls de sushi',
    query: 'roll',
    category: 'sushi',
    cuisine: 'japonesa',
    summary: 'Rolls de sushi por unidad o por combinado.',
    exclude: [
      'canela',
      'cinnamon',
      'manzana',
      'chocolate',
      'tiramisu',
      'avellana',
      'pastelera',
      'capuccino',
      'cappuccino',
      'capucchino',
      'caramel',
      'salado',
      'primavera',
      'spring',
      'chivito',
      'burrito',
      'pasas',
    ],
    // "roll" also finds cheese, moka, pistachio, kathi, grilled and pastry rolls. Measured 2026-12-20 over
    // the 1,450 lines of "roll" (after exclude): these words keep 1,381, all sushi, and drop 69, none sushi.
    only: {
      words: [
        'sushi*',
        'maki',
        'makis',
        'uramaki',
        'uramakis',
        'futomaki',
        'hosomaki',
        'nigiri',
        'nigiris',
        'niguiri',
        'sashimi',
        'nikkei',
        'nori',
        'tempura',
        'tempurizado',
        'tempurizados',
        'tempurizada',
        'panko',
        'teriyaki',
        'wasabi',
        'kani',
        'kanikama',
        'surimi',
        'philadelphia',
        'phila',
        'california',
        'salmon',
        'langostino',
        'langostinos',
        'hot roll',
        'hot rolls',
        'pieza',
        'piezas',
        'pzas',
        'arroz',
        'sesamo',
      ],
    },
  },
  { slug: 'poke', name: 'Poke', query: 'poke', category: 'ensaladas-y-bowls', cuisine: 'hawaiana', summary: 'Bowl de arroz con pescado o proteína, verduras y salsas.' },
  { slug: 'tacos', name: 'Tacos', query: 'tacos', category: 'tacos-y-mexicana', cuisine: 'mexicana', summary: 'Tortillas de maíz o harina con relleno.' },
  { slug: 'burrito', name: 'Burrito', query: 'burrito', category: 'tacos-y-mexicana', cuisine: 'mexicana', summary: 'Tortilla de harina grande rellena y enrollada.' },
  { slug: 'flan', name: 'Flan', query: 'flan', category: 'postres', cuisine: 'uruguaya', summary: 'Flan casero, con dulce de leche o crema.' },
  { slug: 'helado', name: 'Helado', query: 'helado', category: 'helados', cuisine: 'internacional', summary: 'Helado por kilo, pote o cucurucho.', exclude: ['cafe'] },
  { slug: 'chaja', name: 'Chajá', query: 'chaja', category: 'postres', cuisine: 'uruguaya', summary: 'Postre uruguayo de bizcochuelo, merengue, crema y durazno.' },
  { slug: 'tiramisu', name: 'Tiramisú', query: 'tiramisu', category: 'postres', cuisine: 'italiana', summary: 'Postre de café, bizcochos y crema de mascarpone.' },
  {
    slug: 'alfajor',
    name: 'Alfajor',
    query: 'alfajor',
    category: 'panaderia',
    cuisine: 'uruguaya',
    summary: 'Alfajor de dulce de leche, de maicena o bañado.',
    byUnit: true,
    exclude: ['porc', 'porcion', 'torta'],
  },
  {
    slug: 'medialunas',
    name: 'Medialunas',
    query: 'medialuna',
    category: 'panaderia',
    cuisine: 'uruguaya',
    summary: 'Medialunas de manteca o de grasa.',
    byUnit: true,
    exclude: ['cafe', 'capuccino', 'cappuccino', 'expresso', 'cortado', 'desayuno', 'merienda', 'jugo'],
  },
];

const bySlug = new Map(CURATED.map((dish) => [dish.slug, dish]));

export function curatedDish(slug: string): CuratedDish | undefined {
  return bySlug.get(slug);
}

/** Path of the AI-generated reference image for a curated dish. */
export function dishImage(slug: string): string {
  return `/platos/${slug}.webp`;
}
