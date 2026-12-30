import type { PlaceKind } from '../catalog';
import { dietOfFood } from '../tops/carta';
import type { CategorySlug, CuisineSlug, DietSlug, DrinkTypeSlug } from '../taxonomy/schema';

/**
 * The painted picture that stands for each kind of food, cuisine, drink and
 * place on a share card, when there is no photo or no dish of its own. A type
 * without a picture does not compile; tests/og.test.ts checks the files exist.
 */

const dish = (slug: string) => `/platos/${slug}.webp`;
/** Painted for the cards; prompts in assets/ilustraciones/*.png.json. */
export const illustration = (name: string) => `/ilustraciones/${name}.webp`;

/** Dishes that are what they stand for: no meat in the painted tortilla or fainá, no flour in the asado (many fainás carry some wheat). */
export const DIET_IMAGES: Record<DietSlug, string> = { 'sin-tacc': dish('asado'), vegetariano: dish('tortilla-de-papas'), vegano: dish('faina') };

export const CATEGORY_IMAGES: Record<CategorySlug, string> = {
  milanesas: dish('milanesa-napolitana'),
  minutas: dish('revuelto-gramajo'),
  chivitos: dish('chivito-al-pan'),
  hamburguesas: dish('hamburguesa'),
  sandwiches: dish('sandwich-caliente'),
  pizzas: dish('pizza-muzzarella'),
  empanadas: dish('empanadas'),
  pastas: dish('ravioles'),
  'carnes-y-parrilla': dish('asado'),
  pollo: illustration('pollo'),
  'pescados-y-mariscos': illustration('pescados'),
  sushi: dish('rolls-de-sushi'),
  'wok-y-salteados': illustration('wok'),
  'ramen-y-sopas': illustration('ramen'),
  'tacos-y-mexicana': dish('tacos'),
  'arepas-y-latinas': illustration('arepas'),
  'kebab-y-arabe': illustration('kebab'),
  'curry-e-india': illustration('curry'),
  'ensaladas-y-bowls': dish('ensalada-cesar'),
  'tartas-y-tortillas': dish('tortilla-de-papas'),
  guarniciones: dish('papas-fritas'),
  'desayunos-y-meriendas': dish('medialunas'),
  panaderia: illustration('panaderia'),
  postres: dish('chaja'),
  helados: dish('helado'),
  bebidas: illustration('bebidas'),
  'bebidas-alcoholicas': illustration('tragos'),
  combos: dish('hamburguesa'),
  'salsas-y-extras': dish('papas-fritas'),
  almacen: illustration('panaderia'),
  'no-comida': illustration('restaurantes'),
};

export const CUISINE_IMAGES: Record<CuisineSlug, string> = {
  uruguaya: dish('chivito-al-plato'),
  italiana: dish('lasana'),
  japonesa: dish('rolls-de-sushi'),
  china: illustration('china'),
  coreana: illustration('coreana'),
  tailandesa: illustration('tailandesa'),
  vietnamita: illustration('vietnamita'),
  india: illustration('curry'),
  'arabe-y-medio-oriente': illustration('kebab'),
  armenia: illustration('armenia'),
  griega: illustration('griega'),
  turca: illustration('turca'),
  peruana: illustration('peruana'),
  mexicana: dish('tacos'),
  venezolana: illustration('arepas'),
  colombiana: illustration('colombiana'),
  brasilera: illustration('brasilera'),
  argentina: dish('empanadas'),
  espanola: illustration('espanola'),
  francesa: illustration('francesa'),
  alemana: illustration('alemana'),
  estadounidense: dish('hamburguesa'),
  hawaiana: dish('poke'),
  fusion: illustration('wok'),
  internacional: dish('entrecot'),
};

export const DRINK_IMAGES: Record<DrinkTypeSlug, string> = {
  gaseosas: illustration('gaseosas'),
  aguas: illustration('aguas'),
  jugos: illustration('jugos'),
  licuados: illustration('licuados'),
  cafe: illustration('cafe'),
  te: illustration('te'),
  chocolate: illustration('chocolate'),
  energizantes: illustration('energizantes'),
  cervezas: illustration('cervezas'),
  vinos: illustration('vinos'),
  tragos: illustration('tragos'),
  destilados: illustration('destilados'),
  otras: illustration('bebidas'),
};

export const KIND_IMAGES: Record<PlaceKind, string> = {
  restaurant: illustration('restaurantes'),
  parrilla: illustration('parrilla'),
  pizzeria: dish('pizza-muzzarella'),
  burger: dish('hamburguesa'),
  sushi: dish('rolls-de-sushi'),
  rotiseria: illustration('rotiseria'),
  takeaway: dish('empanadas'),
  fast_food: dish('pancho'),
  cafe: illustration('cafe'),
  bar: illustration('cervezas'),
  bakery: illustration('panaderia'),
  ice_cream: dish('helado'),
  liquor_store: illustration('vinos'),
};

/** Rankings about something no curated dish pictures (lib/tops/foods.ts, by slug). */
const TOP_IMAGES: Record<string, string> = {
  chorizos: illustration('parrilla'),
  cafeterias: illustration('cafe'),
  bizcochos: illustration('panaderia'),
  'pollo-frito': dish('nuggets'),
  'rolls-de-canela': illustration('panaderia'),
  'limonada-con-jengibre': illustration('jugos'),
  'limonada-con-menta-y-jengibre': illustration('jugos'),
  'cosas-con-frosting': illustration('cafe'),
};

export function topImage(top: { food: string; slug: string; dish?: string; categories: readonly CategorySlug[] }): string {
  // A basket of bread would be the wrong picture for what has no gluten.
  const diet = dietOfFood(top.food);
  if (diet) return DIET_IMAGES[diet];
  return TOP_IMAGES[top.slug] ?? (top.dish ? dish(top.dish) : CATEGORY_IMAGES[top.categories[0]]);
}
