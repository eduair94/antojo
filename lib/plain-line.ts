import { lineKey } from './own-price';

/** Words that say what comes with a dish or how big it is, not that it is another one. */
const WITH_IT = new Set(lineKey('guarnición papas fritas plato al plato casera grande chica individual porción').split(' '));

/**
 * The line is the dish and nothing else, so the dish's painted picture can
 * stand for it: "Milanesa napolitana con fritas" is, "Milanesas de zapallito a
 * la napolitana" is not (the picture shows meat).
 */
export function isPlainLine(product: string, dish: string): boolean {
  const own = new Set(lineKey(dish).split(' '));
  const words = new Set(lineKey(product).split(' '));
  return [...own].every((word) => words.has(word)) && [...words].every((word) => own.has(word) || WITH_IT.has(word));
}
