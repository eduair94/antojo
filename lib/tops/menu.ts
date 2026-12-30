/** Which lines of a place's menu to show in a ranking. Pure, tested in tests/tops-menu.test.ts. */
import { productKey } from '../text';

export interface TopLine {
  name: string;
  price: number;
  image: string | null;
  /** In a ranking of dishes: who sells it. */
  place?: { name: string; href: string };
}

interface Line extends TopLine {
  popular?: boolean;
}

/** Words that name the food, not one product of the menu. */
const PLAIN = new Set([
  'con',
  'sin',
  'del',
  'las',
  'los',
  'una',
  'the',
  'and',
  'hamburguesa',
  'burger',
  'pizza',
  'chivito',
  'milanesa',
  'empanada',
  'sushi',
  'helado',
  'roll',
  'doble',
  'simple',
  'queso',
  'carne',
  'pan',
  'al',
  'pastel',
]);

const words = (name: string) =>
  productKey(name)
    .split(' ')
    .map((word) => word.replace(/s$/, ''))
    .filter((word) => word.length > 2 && !PLAIN.has(word));

/** True when a menu line is a product people named: every word of its own that they said is in the line. */
export function isNamed(line: string, product: string): boolean {
  const said = words(product);
  const has = new Set(words(line));
  return said.length > 0 && said.every((word) => has.has(word));
}

/** True when a product carries the brand's name: a search also brings its namesakes. */
export function isOfBrand(line: string, brand: string): boolean {
  const has = new Set(productKey(line).split(' '));
  return productKey(brand)
    .split(' ')
    .every((word) => has.has(word));
}

/**
 * The lines to show, at most `limit`: what people named there first, then what
 * the place marks as its most ordered, then lines with a photo, then the ones
 * nearest its usual price (not the side dish nor the family size).
 */
export function pickLines(lines: readonly Line[], products: readonly string[], limit: number): TopLine[] {
  const prices = lines.map((line) => line.price).sort((a, b) => a - b);
  const usual = prices[Math.floor(prices.length / 2)] ?? 0;
  const named = (line: Line) => {
    const index = products.findIndex((product) => isNamed(line.name, product));
    return index < 0 ? products.length : index;
  };
  const seen = new Set<string>();
  return lines
    .map((line) => ({ line, named: named(line), far: Math.abs(Math.log(line.price / usual)) }))
    .sort((a, b) => a.named - b.named || Number(!!b.line.popular) - Number(!!a.line.popular) || Number(!!b.line.image) - Number(!!a.line.image) || a.far - b.far)
    .filter(({ line }) => {
      const key = productKey(line.name);
      return !seen.has(key) && seen.add(key);
    })
    .slice(0, limit)
    .map(({ line: { name, price, image } }) => ({ name, price, image }));
}
