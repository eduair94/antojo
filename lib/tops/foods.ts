import type { CategorySlug } from '../taxonomy/schema';

export interface TopFood {
  /** Key in data/tops/tops.json (scripts/tops/foods.ts). */
  food: string;
  /** /tops/<slug>. Public: add, do not rename. */
  slug: string;
  name: string;
  /** "Las mejores hamburguesas". */
  title: string;
  /** The curated dish it is about: its picture and its page of prices. */
  dish?: string;
  /** What to look for on the menu of each place. */
  categories: readonly CategorySlug[];
  /** Ranked from the menus (lib/tops/carta.ts): hardly anybody discusses it on the Internet. */
  carta?: {
    /** "un roll de canela": what the places compared sell. */
    one: string;
    /** Pages of dishes and drinks about it. */
    dishes: readonly string[];
  };
  /** It closes with Eduardo's dedication (components/tops/dedication.tsx): the one the rankings share, or to whom, in his words. */
  dedicated?: true | string;
}

export const TOP_FOODS: readonly TopFood[] = [
  { food: 'hamburguesa', slug: 'hamburguesas', name: 'Hamburguesas', title: 'Las mejores hamburguesas', dish: 'hamburguesa', categories: ['hamburguesas'] },
  { food: 'pizza', slug: 'pizzas', name: 'Pizzas', title: 'Las mejores pizzas', dish: 'pizza-muzzarella', categories: ['pizzas'] },
  { food: 'chivito', slug: 'chivitos', name: 'Chivitos', title: 'Los mejores chivitos', dish: 'chivito-al-pan', categories: ['chivitos'] },
  { food: 'milanesa', slug: 'milanesas', name: 'Milanesas', title: 'Las mejores milanesas', dish: 'milanesa-napolitana', categories: ['milanesas'] },
  { food: 'empanadas', slug: 'empanadas', name: 'Empanadas', title: 'Las mejores empanadas', dish: 'empanadas', categories: ['empanadas'] },
  { food: 'sushi', slug: 'sushi', name: 'Sushi', title: 'El mejor sushi', dish: 'rolls-de-sushi', categories: ['sushi'] },
  { food: 'helado', slug: 'helados', name: 'Helados', title: 'Los mejores helados', dish: 'helado', categories: ['helados'] },
  { food: 'parrilla', slug: 'parrillas', name: 'Parrillas', title: 'Las mejores parrillas', dish: 'asado', categories: ['carnes-y-parrilla'] },
  { food: 'pasta', slug: 'pastas', name: 'Pastas', title: 'Las mejores pastas', dish: 'ravioles', categories: ['pastas'] },
  { food: 'pancho', slug: 'panchos', name: 'Panchos', title: 'Los mejores panchos', dish: 'pancho', categories: ['sandwiches'] },
  { food: 'choripan', slug: 'chorizos', name: 'Chorizos y choripanes', title: 'Los mejores chorizos y choripanes', categories: ['carnes-y-parrilla', 'sandwiches'] },
  { food: 'bizcochos', slug: 'bizcochos', name: 'Bizcochos', title: 'Los mejores bizcochos', dish: 'medialunas', categories: ['panaderia'] },
  { food: 'alfajor', slug: 'alfajores', name: 'Alfajores', title: 'Los mejores alfajores', dish: 'alfajor', categories: ['postres', 'panaderia', 'almacen'] },
  { food: 'cafe', slug: 'cafeterias', name: 'Cafeterías', title: 'Las mejores cafeterías', categories: ['desayunos-y-meriendas', 'panaderia'] },
  { food: 'torta', slug: 'tortas-y-postres', name: 'Tortas y postres', title: 'Las mejores tortas y postres', dish: 'chaja', categories: ['postres', 'panaderia'] },
  { food: 'papas-fritas', slug: 'papas-fritas', name: 'Papas fritas', title: 'Las mejores papas fritas', dish: 'papas-fritas', categories: ['guarniciones'] },
  { food: 'pollo-frito', slug: 'pollo-frito', name: 'Pollo frito', title: 'El mejor pollo frito', dish: 'nuggets', categories: ['pollo'] },
  { food: 'shawarma', slug: 'shawarmas', name: 'Shawarma y comida árabe', title: 'Los mejores shawarmas y comida árabe', categories: ['kebab-y-arabe'] },
  { food: 'tacos', slug: 'tacos', name: 'Tacos y comida mexicana', title: 'Los mejores tacos y comida mexicana', dish: 'tacos', categories: ['tacos-y-mexicana'] },
  { food: 'ramen', slug: 'comida-asiatica', name: 'Ramen y comida asiática', title: 'El mejor ramen y comida asiática', categories: ['ramen-y-sopas', 'wok-y-salteados'] },
  { food: 'arepas', slug: 'comida-latina', name: 'Arepas y comida latina', title: 'Las mejores arepas y comida latina', categories: ['arepas-y-latinas'] },
  { food: 'tortas-fritas', slug: 'tortas-fritas', name: 'Tortas fritas', title: 'Las mejores tortas fritas', categories: ['panaderia'] },
  { food: 'pescado', slug: 'pescados-y-mariscos', name: 'Pescados y mariscos', title: 'Los mejores pescados y mariscos', categories: ['pescados-y-mariscos'] },
  { food: 'fugazzeta', slug: 'faina', name: 'Fainá y figazza', title: 'La mejor fainá y figazza', dish: 'faina', categories: ['pizzas'] },
  { food: 'vegano', slug: 'comida-vegana', name: 'Comida vegana', title: 'La mejor comida vegana y vegetariana', categories: ['ensaladas-y-bowls', 'hamburguesas', 'milanesas'] },
  { food: 'sin-gluten', slug: 'sin-gluten', name: 'Sin gluten', title: 'Los mejores lugares para comer sin gluten', categories: ['pizzas', 'hamburguesas', 'panaderia'] },
  {
    food: 'rolls-de-canela',
    slug: 'rolls-de-canela',
    name: 'Rolls de canela',
    title: 'Los mejores rolls de canela',
    categories: ['postres', 'panaderia'],
    carta: { one: 'rolls de canela', dishes: ['roll-de-canela'] },
    dedicated: true,
  },
  {
    food: 'limonada-con-jengibre',
    slug: 'limonada-con-jengibre',
    name: 'Limonada con jengibre',
    title: 'Las mejores limonadas con jengibre',
    categories: ['bebidas'],
    carta: { one: 'limonada con jengibre', dishes: ['limonada-con-jengibre'] },
    dedicated: true,
  },
  {
    food: 'limonada-con-menta-y-jengibre',
    slug: 'limonada-con-menta-y-jengibre',
    name: 'Limonada con menta y jengibre',
    title: 'Las mejores limonadas con menta y jengibre',
    categories: ['bebidas'],
    carta: { one: 'limonada con menta y jengibre', dishes: ['limonada-con-menta-y-jengibre'] },
    dedicated: 'T, el amor de mi vida',
  },
  {
    food: 'frosting',
    slug: 'cosas-con-frosting',
    name: 'Cosas con frosting',
    title: 'Las mejores cosas con frosting',
    categories: ['postres', 'panaderia'],
    carta: { one: 'carrot cake, donas glaseadas, red velvet u otra cosa con frosting', dishes: ['torta-de-zanahoria', 'red-velvet', 'donuts', 'cupcakes'] },
    dedicated: true,
  },
];
