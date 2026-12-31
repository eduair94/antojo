import { describe, expect, it } from 'vitest';
import { isBreadOrDough, lineMatchesRule, type DishRule } from '@/lib/dish-rule';
import { CURATED, curatedDish } from '@/lib/dishes';

const rolls = CURATED.find((dish) => dish.slug === 'rolls-de-sushi')!.only!;

// Rows the catalog returned for "roll" on 2026-12-20, most of them in Palermo, Montevideo (name, section, place, description).
const notSushi: [string, string, string, string][] = [
  ['Roll de queso', 'Acompañamientos', 'Bliss - Café, Pizzas Y Cervezas', 'Roll con queso'],
  ['Roll parmesano', 'Laminados/ hojaldres', 'Obrador', 'Roll de masa de croissant relleno de queso parmesano gratinado.'],
  ['Golfi rolls', 'Postres', 'Vainillamix', 'Fusión de 2 tradiciones, un esponjoso roll de canela reinventado'],
  ['Roll', 'Antojos dulces', 'Rivero Almacen', 'Roll de canela/coco glaseado.'],
  ['Roll de pistachos', 'Bollería y más', 'Basilico Pane', 'Roll de hojaldre relleno de crema de pistachos'],
  ['Rolls moka', 'Cafetería', 'El Emporio De Los Sandwiches - Jackson', 'Rolls relleno de mousse de moka'],
  ['Roll de kathi vegetal', 'Entradas', 'Indian Food Point & Bar 776', 'Roll de vegetales de estación con topping de salsa.'],
  ['Roll grillado espinaca y queso', 'Rolls grillados', 'Porto Vanila - La Española', 'Roll grillado'],
  ['Roll+cortado', 'Promociones', '4 A La Mesa - Cafe', 'Roll de canela + cortado'],
  // The classifier filed this one under sushi ("Roll tres quesos"); its text says pastry.
  ['Roll 3 Quesos Y Orégano', 'Rolls', 'Telizzia', 'Roll con queso crema, muzzarella, parmesano y orégano.'],
  ['Roll De Coco', 'Bollería francesa', 'Brava Pan - Punta Carretas', 'Roll de coco con crema pastelera. Unidad.'],
];

const sushi: [string, string, string, string][] = [
  ['Roll menkanto', 'Rolls veggies', 'Pez Globo Costa Y Countries', 'Phila, palta, polvo de castañas y rúcula.'],
  ['Veggan Roll', 'Seccion Veggie', 'Ikigai Nikkei', 'Palta, rúcula y cebolla caramelizada'],
  ['Uruguay Roll', 'Classic rolls', 'Sushiven', 'salmon fresco, cibulete y queso.'],
  ['Roll vegetarian', 'Rolls (8 piezas)', 'Misushi Punta Del Este', 'Rúcula, morrón amarillo, zanahoria y ciboulette.'],
  ['Hot roll no fish', 'Rolls veggies', 'Pez Globo Costa Y Countries', 'Hot roll envuelto en panko y frito'],
  // Filed under sandwiches by the classifier.
  ['Zucchini roll furai (8 piezas)', 'HOT ROLLS', 'Sushi Wok Perú', 'Relleno de zucchini frito, zanahoria y queso.'],
  // "sushi" glued to the place's name.
  ['Dragon Roll', 'Black Rolls', 'Sushiapp', 'Camarón rolls, realzado con mayo spicy y boniato frito'],
];

const line = ([name, section, place, description]: [string, string, string, string]) => ({ name, section, place, description });

describe('lineMatchesRule (rolls de sushi)', () => {
  it.each(notSushi)('drops %s: nothing in its text says sushi', (...row) => {
    expect(lineMatchesRule(rolls, line(row))).toBe(false);
  });

  it.each(sushi)('keeps %s: its name, section, description or place says sushi', (...row) => {
    expect(lineMatchesRule(rolls, line(row))).toBe(true);
  });
});

describe('lineMatchesRule', () => {
  const rule: DishRule = { words: ['hot roll', 'piezas', 'sushi*'] };

  it('matches whole words only', () => {
    expect(lineMatchesRule(rule, { name: 'Roll', description: 'despiezas' })).toBe(false);
    expect(lineMatchesRule(rule, { name: 'Roll (10 piezas)' })).toBe(true);
  });

  it('matches a word marked with * as the start of a longer word, never inside one', () => {
    expect(lineMatchesRule(rule, { name: 'Roll', place: 'Sushiapp' })).toBe(true);
    expect(lineMatchesRule(rule, { name: 'Roll', place: 'Nosushi' })).toBe(false);
  });

  it('matches phrases across accents, case and spacing', () => {
    expect(lineMatchesRule(rule, { name: 'Combo', section: 'HOT  ROLL' })).toBe(true);
  });
});

describe('the bread or dough of a dish, sold alone', () => {
  it('also excludes the bun from the catalog statistics that set the starting price of a burger', () => {
    // The catalog treats the singular and plural as one token.
    expect(curatedDish('hamburguesa')?.exclude).toContain('tortuga');
  });

  it.each([
    'Pan casero para hamburguesa',
    'Tortuga Para Hamburguesa',
    'Tortugas de hamburguesa (4 unidades)',
    'Pan de papa hamburguesa',
    'Pan para panchos x 6',
    'Pan pancho',
    'Tapas de empanada hojaldradas',
    'Masa para pizza',
    'Masa brisa para tartas y quiches',
    'Tortugón redondo para chivito',
  ])('%s is not the dish', (name) => expect(isBreadOrDough(name)).toBe(true));

  it.each([
    'Hamburguesa con pan de papa',
    'Hamburguesa con Queso',
    'Panchos con papas',
    'Pancho al pan',
    'Milanesa al pan',
    'Tortugón de milanesa',
    'Panqueques',
    'Pizza a la masa madre',
  ])('%s is', (name) => expect(isBreadOrDough(name)).toBe(false));
});
