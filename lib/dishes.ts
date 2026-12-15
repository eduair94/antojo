/**
 * Canonical dishes the directory is organised by. Each one maps to a
 * name search in the catalog (`match=name`, so a "Huevo frito" listed in a
 * "Chivitos" section is not counted as a chivito).
 *
 * Coverage measured on 2026-12-15: every dish here has at least 9 places
 * selling it nationwide. Dishes below that were left out.
 */

export type CategorySlug = 'minutas' | 'chivitos' | 'pizzeria' | 'pastas' | 'parrilla' | 'sandwiches' | 'sushi-y-bowls' | 'mexicana' | 'postres' | 'panaderia';

export interface Category {
  slug: CategorySlug;
  name: string;
}

export interface Dish {
  slug: string;
  name: string;
  /** Name search sent to the catalog. */
  query: string;
  category: CategorySlug;
  /** One factual sentence: what the dish is. No claims about places or prices. */
  summary: string;
}

export const CATEGORIES: Category[] = [
  { slug: 'minutas', name: 'Minutas' },
  { slug: 'chivitos', name: 'Chivitos' },
  { slug: 'pizzeria', name: 'Pizzería' },
  { slug: 'pastas', name: 'Pastas' },
  { slug: 'parrilla', name: 'Parrilla' },
  { slug: 'sandwiches', name: 'Hamburguesas y sándwiches' },
  { slug: 'sushi-y-bowls', name: 'Sushi y bowls' },
  { slug: 'mexicana', name: 'Mexicana' },
  { slug: 'postres', name: 'Postres' },
  { slug: 'panaderia', name: 'Panadería' },
];

export const DISHES: Dish[] = [
  {
    slug: 'milanesa-napolitana',
    name: 'Milanesa napolitana',
    query: 'milanesa napolitana',
    category: 'minutas',
    summary: 'Milanesa cubierta con salsa de tomate, jamón y muzzarella gratinada.',
  },
  { slug: 'milanesa-al-pan', name: 'Milanesa al pan', query: 'milanesa al pan', category: 'minutas', summary: 'Milanesa en pan, por lo general con lechuga, tomate y mayonesa.' },
  { slug: 'milanesa-de-pollo', name: 'Milanesa de pollo', query: 'milanesa de pollo', category: 'minutas', summary: 'Pechuga de pollo empanada y frita u horneada.' },
  { slug: 'revuelto-gramajo', name: 'Revuelto Gramajo', query: 'revuelto gramajo', category: 'minutas', summary: 'Papas pay salteadas con huevo, jamón y cebolla.' },
  { slug: 'tortilla-de-papas', name: 'Tortilla de papas', query: 'tortilla', category: 'minutas', summary: 'Tortilla de huevo y papa, a veces con cebolla.' },
  { slug: 'croquetas', name: 'Croquetas', query: 'croquetas', category: 'minutas', summary: 'Croquetas empanadas y fritas, de carne, pollo, arroz o verdura.' },
  { slug: 'nuggets', name: 'Nuggets', query: 'nuggets', category: 'minutas', summary: 'Bocados de pollo empanados.' },
  { slug: 'papas-fritas', name: 'Papas fritas', query: 'papas fritas', category: 'minutas', summary: 'Papas fritas como plato o para compartir.' },
  { slug: 'ensalada-cesar', name: 'Ensalada César', query: 'ensalada cesar', category: 'minutas', summary: 'Lechuga, croutons, parmesano y aderezo César, a menudo con pollo.' },

  {
    slug: 'chivito-al-plato',
    name: 'Chivito al plato',
    query: 'chivito al plato',
    category: 'chivitos',
    summary: 'Lomo con jamón, muzzarella, huevo y panceta, servido al plato con guarnición.',
  },
  {
    slug: 'chivito-canadiense',
    name: 'Chivito canadiense',
    query: 'chivito canadiense',
    category: 'chivitos',
    summary: 'Chivito en pan con panceta (bacon canadiense), jamón, queso y huevo.',
  },
  { slug: 'chivito-al-pan', name: 'Chivito al pan', query: 'chivito al pan', category: 'chivitos', summary: 'Lomo en pan con jamón, muzzarella, lechuga, tomate y huevo.' },

  { slug: 'pizza-muzzarella', name: 'Pizza muzzarella', query: 'pizza muzzarella', category: 'pizzeria', summary: 'Pizza con salsa de tomate y muzzarella.' },
  { slug: 'pizzeta', name: 'Pizzeta', query: 'pizzeta', category: 'pizzeria', summary: 'Pizza individual de masa fina.' },
  { slug: 'faina', name: 'Fainá', query: 'faina', category: 'pizzeria', summary: 'Masa horneada de harina de garbanzo, sola o sobre la pizza.' },
  { slug: 'muzzarella', name: 'Muzzarella', query: 'muzzarella', category: 'pizzeria', summary: 'Pizza o porción de muzzarella, el clásico de pizzería.' },

  { slug: 'ravioles', name: 'Ravioles', query: 'ravioles', category: 'pastas', summary: 'Pasta rellena, con salsa a elección.' },
  { slug: 'sorrentinos', name: 'Sorrentinos', query: 'sorrentinos', category: 'pastas', summary: 'Pasta rellena redonda y grande, típica de jamón y queso.' },
  { slug: 'noquis', name: 'Ñoquis', query: 'ñoquis', category: 'pastas', summary: 'Ñoquis de papa con salsa a elección.' },
  { slug: 'tallarines', name: 'Tallarines', query: 'tallarines', category: 'pastas', summary: 'Pasta larga con salsa a elección.' },
  { slug: 'canelones', name: 'Canelones', query: 'canelones', category: 'pastas', summary: 'Pasta enrollada rellena y gratinada con salsa.' },
  { slug: 'lasana', name: 'Lasaña', query: 'lasaña', category: 'pastas', summary: 'Capas de pasta, relleno y salsa, gratinadas.' },

  { slug: 'asado', name: 'Asado', query: 'asado', category: 'parrilla', summary: 'Tira de asado a la parrilla.' },
  { slug: 'entrecot', name: 'Entrecot', query: 'entrecot', category: 'parrilla', summary: 'Corte de vaca a la parrilla o a la plancha.' },
  { slug: 'bondiola', name: 'Bondiola', query: 'bondiola', category: 'parrilla', summary: 'Bondiola de cerdo, al plato o en pan.' },

  { slug: 'hamburguesa', name: 'Hamburguesa', query: 'hamburguesa', category: 'sandwiches', summary: 'Hamburguesa en pan con sus agregados.' },
  { slug: 'lomito', name: 'Lomito', query: 'lomito', category: 'sandwiches', summary: 'Sándwich de lomo con agregados.' },
  { slug: 'pancho', name: 'Pancho', query: 'pancho', category: 'sandwiches', summary: 'Salchicha en pan con aderezos.' },
  { slug: 'olimpico', name: 'Olímpico', query: 'olimpico', category: 'sandwiches', summary: 'Sándwich de miga en capas con jamón, queso, huevo, lechuga y tomate.' },
  { slug: 'sandwich-caliente', name: 'Sándwich caliente', query: 'caliente', category: 'sandwiches', summary: 'Sándwich tostado de jamón y queso.' },
  { slug: 'wrap', name: 'Wrap', query: 'wrap', category: 'sandwiches', summary: 'Tortilla de harina enrollada con relleno.' },
  { slug: 'empanadas', name: 'Empanadas', query: 'empanada', category: 'sandwiches', summary: 'Empanadas de carne, jamón y queso, pollo, verdura y más.' },

  { slug: 'rolls-de-sushi', name: 'Rolls de sushi', query: 'roll', category: 'sushi-y-bowls', summary: 'Rolls de sushi por unidad o por combinado.' },
  { slug: 'poke', name: 'Poke', query: 'poke', category: 'sushi-y-bowls', summary: 'Bowl de arroz con pescado o proteína, verduras y salsas.' },

  { slug: 'tacos', name: 'Tacos', query: 'tacos', category: 'mexicana', summary: 'Tortillas de maíz o harina con relleno.' },
  { slug: 'burrito', name: 'Burrito', query: 'burrito', category: 'mexicana', summary: 'Tortilla de harina grande rellena y enrollada.' },

  { slug: 'flan', name: 'Flan', query: 'flan', category: 'postres', summary: 'Flan casero, con dulce de leche o crema.' },
  { slug: 'helado', name: 'Helado', query: 'helado', category: 'postres', summary: 'Helado por kilo, pote o cucurucho.' },
  { slug: 'chaja', name: 'Chajá', query: 'chaja', category: 'postres', summary: 'Postre uruguayo de bizcochuelo, merengue, crema y durazno.' },
  { slug: 'tiramisu', name: 'Tiramisú', query: 'tiramisu', category: 'postres', summary: 'Postre de café, bizcochos y crema de mascarpone.' },

  { slug: 'alfajor', name: 'Alfajor', query: 'alfajor', category: 'panaderia', summary: 'Alfajor de dulce de leche, de maicena o bañado.' },
  { slug: 'medialunas', name: 'Medialunas', query: 'medialuna', category: 'panaderia', summary: 'Medialunas de manteca o de grasa.' },
];

const bySlug = new Map(DISHES.map((dish) => [dish.slug, dish]));

export function dishBySlug(slug: string): Dish | undefined {
  return bySlug.get(slug);
}

export function categoryName(slug: CategorySlug): string {
  return CATEGORIES.find((category) => category.slug === slug)?.name ?? slug;
}

/** Path of the AI-generated reference image for a dish. */
export function dishImage(slug: string): string {
  return `/platos/${slug}.webp`;
}
