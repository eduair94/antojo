import { normalize, searchWords } from './text';

/**
 * Searches written the way people ask ("cuánto sale un chivito", "precio de
 * 100 sándwiches surtidos", "pizza cerca de mí"). The catalog looks for every
 * word in a product's name, so the question itself found nothing (2026-12-30:
 * 11 of 13 searches of this kind; one visitor sent hers twice and left).
 * Pure: only the words. A dish that is called like that keeps its name
 * (tests/search-phrase.test.ts goes through the whole index).
 */

/** What goes before the food. Each may be followed by more of them ("dónde venden delivery de sushi"). */
const BEFORE = new RegExp(
  `^(?:${[
    '(?:lista de |cual es el )?precios?(?: del?)?(?: (?:una?|un[ao]s))?',
    '(?:a )?cuanto (?:sale|cuesta|vale|esta)n?(?: (?:una?|un[ao]s|el|las?|los))?',
    '(?:a )?(?:donde|en que lugar) (?:puedo |se puede )?(?:comer|comprar|pedir|encontrar|conseguir|venden|hacen|hay)(?: (?:una?|un[ao]s))?',
    '(?:quiero|quisiera|busco|tengo ganas de|ganas de)(?: (?:comer|comprar|pedir))?(?: (?:una?|un[ao]s))?',
    '(?:delivery|envios?) de',
    '(?:restaurantes?|lugares|locales) (?:de|con|para comer|que (?:venden?|hacen|tienen))',
  ].join('|')}) `,
);

/** What goes after it. */
const AFTER = new RegExp(
  ` (?:${[
    '(?:(?:con|y) )?(?:lista de )?precios?(?: (?:en )?uruguay)?',
    'cerca(?: (?:de (?:mi|aca|aqui|casa|mi casa|mi ubicacion)|mio))?',
    'cercan[ao]s?',
    'barat[ao]s?',
    'economic[ao]s?',
    '(?:(?:con|por) )?delivery',
    '(?:(?:con|por) )?envio(?: a domicilio)?',
    'a domicilio',
  ].join('|')})$`,
);

/** "En pocitos", once the question before it is gone. */
const IN = /^en (?:el |la )?/;

/** The food (or the place) a question asks about, as it was typed; null when the search is no question, or says nothing else. */
export function askedFood(q: string): string | null {
  const typed = q.trim().split(/\s+/);
  // Word by word the same as `typed`, so what is left can be told in the visitor's own spelling.
  const plain = typed.map((word) => normalize(word).replace(/^[¿¡"«]+|[?!"».,]+$/g, ''));
  let [from, to] = [0, plain.length];
  const words = () => plain.slice(from, to).join(' ');
  const count = (text: string) => text.trim().split(' ').length;
  for (let cut = true; cut;) {
    const [before, after] = [words().match(BEFORE), words().match(AFTER)];
    if (before) from += count(before[0]);
    else if (after) to -= count(after[0]);
    cut = Boolean(before || after);
  }
  if (from === 0 && to === plain.length) return null;
  const place = from > 0 && words().match(IN);
  if (place) from += count(place[0]);
  return (
    searchWords(
      typed
        .slice(from, to)
        .join(' ')
        .replace(/[?!¿¡]+/g, ''),
    ) ?? null
  );
}
