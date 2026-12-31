import { normalize } from './text';

/**
 * What a business is called, apart from what it is ("Fábrica de pastas") and
 * from the branch its name adds ("Makai Helados - Gorlero"). Pure, tested in
 * tests/tops-names.test.ts and tests/tops-specialists.test.ts.
 */

/** Words that say what a place is, not which one: they never decide a match alone. */
const GENERIC = new Set(
  `the el la los las lo le de del da di y e en al a con
  burger burgers burguer burguers hamburguesa hamburguesas hamburgueseria pizza pizzas pizzeria chivito chivitos chiviteria milanesa milanesas empanada empanadas
  sushi helado helados heladeria parrilla parrillada parrilladas asador pasta pastas fabrica panaderia confiteria bizcochos rotiseria cafe cafeteria coffee bakery
  bar restaurante restaurant resto restobar pub grill comidas comida food carrito carro foodtruck delivery casa rincon sucursal local montevideo uruguay uy alfajor alfajores`
    .split(/\s+/)
    .filter(Boolean),
);

export const nameWords = (name: string) =>
  normalize(name)
    .split(/[^a-z0-9ñ&]+/)
    .filter(Boolean);

/** Says what it is and nothing else: "Fábrica de pastas". Two places called so are not the same business. */
export const isGenericName = (name: string): boolean => nameWords(name).every((word) => GENERIC.has(word));

/** The words that tell a place from the others; all of them when every word is generic ("La Parrilla"). */
export function ownWords(name: string): string[] {
  const all = nameWords(name);
  const own = all.filter((word) => !GENERIC.has(word));
  return own.length ? own : all;
}

const capital = (word: string) => word.charAt(0).toLocaleUpperCase('es') + word.slice(1).toLocaleLowerCase('es');

/** The name alone: without what comes after it ("Lu-Café | Pocitos"), decorative letters or shouting ("JOFI CAFÉ"). */
export function shortName(name: string): string {
  const plain = name.normalize('NFKC').trim();
  const short = plain.split(/\s+[-–|·•]\s+|\s*[|,(]/)[0].trim() || plain;
  const isShouted = short.length > 5 && /\s/.test(short) && short === short.toLocaleUpperCase('es');
  return isShouted ? short.split(' ').map(capital).join(' ') : short;
}

/** The app writes some branches without the first space: "Donut City- Las Piedras". */
export const businessName = (name: string) => shortName(name.replace(/(\S)- /g, '$1 - '));
