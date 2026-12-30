import { normalize } from './text';

/**
 * What Claude Haiku saw in each product photo (scripts/taxonomy/photos.ts,
 * stored in data/taxonomy/photos.json by photo id). Pure rules, shared by the
 * server (which lines belong to a dish) and the browser (filters and orders).
 */

export const PHOTO_KINDS = ['foto', 'generica', 'ilustracion', 'logo', 'sin_comida'] as const;
export const PHOTO_SERVINGS = ['plato', 'envase', 'mano', 'otro'] as const;
export const PHOTO_PORTIONS = ['individual', 'para_compartir', 'no_se_ve'] as const;

export interface PhotoInsight {
  /** A photo of the prepared product, a brand's or image bank's picture, a drawing, a logo, or no food at all. */
  kind: (typeof PHOTO_KINDS)[number];
  /** The picture shows the kind of dish the line was filed under. */
  matches: boolean;
  /** What the picture shows, in a few words ("alfajor de chocolate"). */
  seen: string;
  /** 1 (dark, blurry, unappetising) to 5 (sharp, well lit, makes you want it). The photo, not the food. */
  appeal: number;
  serving: (typeof PHOTO_SERVINGS)[number];
  portion: (typeof PHOTO_PORTIONS)[number];
  /** Units that can be counted in the picture, when it makes sense. */
  pieces: number | null;
  /** Up to six ingredients in clear sight, lower case and singular. */
  ingredients: string[];
  /** The model that looked when it was not Claude (scripts/taxonomy/gemini.ts). */
  by?: string;
}

/** What a list row carries to the browser about its photo. */
export interface OfferLook {
  /** Only the kinds a row keeps a photo for: a logo or a picture without food is no photo of the dish. */
  kind: 'foto' | 'generica' | 'ilustracion';
  appeal: number;
  shared: boolean;
  ingredients: string[];
}

/** The photo's stable id: the file name in the CDN path, without extension or query ("c9d20d5c-…"). */
export function photoId(url: string): string | null {
  try {
    const name = new URL(url).pathname.split('/').pop() ?? '';
    return name.replace(/\.[a-z0-9]+$/i, '') || null;
  } catch {
    return null;
  }
}

/** A photo worth showing as the dish: not a logo, not a picture without food. */
export function showsFood(insight: PhotoInsight | undefined): boolean {
  return !insight || (insight.kind !== 'logo' && insight.kind !== 'sin_comida');
}

/** The row's share of the insight, or null when the photo was not looked at or shows no food. */
export function offerLook(insight: PhotoInsight | undefined): OfferLook | null {
  if (!insight || !showsFood(insight)) return null;
  return { kind: insight.kind as OfferLook['kind'], appeal: insight.appeal, shared: insight.portion === 'para_compartir', ingredients: insight.ingredients };
}

/** What the line's own photo shows, for the diets it may be of; null when it is not a real photo of the line. */
export function photoWords(insight: PhotoInsight | undefined): string | null {
  if (!insight || insight.kind !== 'foto' || !insight.matches) return null;
  return [insight.seen, ...insight.ingredients].join(', ');
}

/** Words that say how a dish is served or shot, not what it is. */
const SETTING_WORDS = new Set(
  'porcion porciones plato platos caja cajas bandeja envase vaso vasos unidad unidades pieza piezas sobre mesa tabla madera fondo blanco blanca casera casero para rellena relleno rellenas rellenos grande grandes chica chico con sin del los las una uno dos tres por mas'.split(
    ' ',
  ),
);

/** The word stems that say what something is: words of three letters or more ("pan"), cut to five, setting words aside. */
function stems(text: string): Set<string> {
  return new Set(
    normalize(text)
      .split(/[^a-z0-9ñ]+/)
      .filter((word) => word.length >= 3 && !SETTING_WORDS.has(word))
      .map((word) => word.slice(0, 5)),
  );
}

/**
 * True when the line's own photo clearly shows another dish than `dishName`:
 * the model said it does not match, and what it saw shares no word with the
 * dish ("Tiramisú" against "pizza de cheddar con panceta"). Every condition
 * earns its place, measured on the 12-17 catalog:
 * - the model alone calls a pastafrola photo a mismatch while describing
 *   "porción de pastafrola con dulce";
 * - only real photos count: a brand's package ("fideos secos al huevo" for
 *   "Nido 500 g") shows what is sold, under the brand's words;
 * - three-letter words count ("pan" in "Pancho al pan");
 * - five letters keep "rollo dulce de canela" apart from "Rolls de sushi".
 * The line's own name is no rescue: combos name every item ("Pizzeta
 * cheddar+faina+tiramisu" under Tiramisú, its photo the pizza).
 */
export function photoContradicts(insight: PhotoInsight | undefined, dishName: string): boolean {
  if (!insight || insight.matches || insight.kind !== 'foto') return false;
  const dish = stems(dishName);
  if (dish.size === 0) return false;
  for (const stem of stems(insight.seen)) if (dish.has(stem)) return false;
  return true;
}

/** What to say over a photo that is not of the place's own dish, so nobody takes a brand's picture for what arrives. */
export function photoNote(look: Pick<OfferLook, 'kind'> | null): string | null {
  if (look?.kind === 'generica') return 'Imagen de marca';
  if (look?.kind === 'ilustracion') return 'Imagen ilustrativa';
  return null;
}
