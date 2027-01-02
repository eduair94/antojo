import { describe, expect, it } from 'vitest';
import { isBreadOrDough, lineMatchesRule, type DishRule } from '@/lib/dish-rule';
import { CURATED } from '@/lib/dishes';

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

describe('lineMatchesRule (asado)', () => {
  const asado = CURATED.find((dish) => dish.slug === 'asado')!.only!;

  // Names the catalog returned for "asado" on 2027-01-01.
  it.each([
    'Asado',
    'Medio asado',
    '1/2 porción de asado de tira',
    '½ porción de asado',
    '250g asado de tira',
    'Tira de asado (+ guarnición)',
    'Promo 4 - Asado con guarnición',
    'Asado Banderita',
    'PORC. ASADO+CHORIZO+FRITAS',
    '2 tiras de asado con papas',
    'Tablón de asado',
    'Asado con boniatos asados',
    'Parrilla asado',
    'Plato de asado',
  ])('%s is asado', (name) => expect(lineMatchesRule(asado, { name })).toBe(true));

  it.each([
    'Salsa de morrón asado',
    '34 - vegetales asados',
    'Boniato asado',
    'Pollo asado con guarni',
    'Arepa de asado negro y queso',
    'Plato de asado negro venezolano',
    'Asado negro',
    'Focaccia chorizo asado',
    'Empanadas de asado vacio cortada al cuchillo',
    'Asado de tira vegano para navidad',
    'Asado de cordero',
    'Asado de cerdo',
    '1 k lechón asado',
    'Maní Tipo Japonés Asado',
  ])('%s is not', (name) => expect(lineMatchesRule(asado, { name })).toBe(false));

  it('reads the name only: a menu section called "Asado" proves nothing', () => {
    expect(lineMatchesRule(asado, { name: 'Morrón', section: 'Asado', description: 'Asado de tira' })).toBe(false);
  });

  it('answers a long name at once', () => {
    const started = performance.now();
    lineMatchesRule(asado, { name: `${'1 porcion de 250 g '.repeat(400)}pollo` });
    expect(performance.now() - started).toBeLessThan(200);
  });
});

describe('the bread or dough of a dish, sold alone', () => {
  it.each([
    'Pan casero para hamburguesa',
    'Tortuga Para Hamburguesa',
    'Tortugas de hamburguesa (4 unidades)',
    '4 TORTUGAS para hamburguesas',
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
    'Hamburguesa en pan tortuga',
    'Tortuga de papa con hamburguesa y queso',
    'Tortuga de pan con chivito',
    'Panchos con papas',
    'Pancho al pan',
    'Milanesa al pan',
    'Tortugón de milanesa',
    'Panqueques',
    'Pizza a la masa madre',
  ])('%s is', (name) => expect(isBreadOrDough(name)).toBe(false));
});
