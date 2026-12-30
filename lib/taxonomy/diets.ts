import { DIET_SLUGS, type DietSlug } from './schema';

/**
 * Diets a menu states in its own words (name, section or description), never
 * inferred from the ingredients. Pure, tested in tests/diets.test.ts.
 *
 * People with coeliac disease read these answers: a line that says "no apto
 * celíacos" must never count as gluten free because the word is in it, and a
 * "sin gluten" line that adds "no apto celíacos" (a kitchen with flour) keeps
 * the diet and carries the warning (`coeliacNote`).
 */

const COELIAC = String.raw`celiac[oa]s?|celiaquia|celiaquic[oa]s?`;
const GLUTEN_FREE = String.raw`sin\s*t\.?\s?a\.?\s?c\.?\s?c\b|sin\s+gluten|libres?\s+de\s+gluten|gluten[\s-]?free`;
const VEGAN = String.raw`vegan[oa]?s?|plant[\s-]?based|100\s*%\s*vegetal`;
const VEGETARIAN = String.raw`vegetarian[oa]?s?|veggies?`;

/** What may stand between "no" and the word it denies: "no es 100% apto para personas celíacas". */
const BETWEEN = String.raw`(?:(?:es|son|apt[oa]s?|recomendad[oa]s?|recomendables?|recomendamos|adecuad[oa]s?|indicad[oa]s?|para|a|en|personas?|pacientes?|gente|con|del\s+todo|totalmente|estrictamente|100\s*%)\s+)*`;
const DENIED = new RegExp(String.raw`\bno\s+${BETWEEN}(?:${COELIAC}|${GLUTEN_FREE}|${VEGAN}|${VEGETARIAN})`, 'g');
const NOT_FOR_COELIACS = new RegExp(String.raw`\bno\s+${BETWEEN}(?:${COELIAC})`);
/** The kitchen's own warning. "Sin contaminación cruzada" says the opposite, and traces of nuts are another matter. */
const TRACES =
  /\b(?:puede[n]?\s+(?:contener|tener|haber)|posibles?|contiene[n]?)\s+(?:\w+\s+){0,2}(?:trazas|contaminacion)(?!\s+de\s+(?![^.]*(?:gluten|trigo|harina|tacc|alergeno)))|(?<!sin\s)(?<!evitar\s)(?<!evitamos\s)\btrazas\s+de\s+(?:gluten|trigo|harina)/;
const FOR_COELIACS = new RegExp(String.raw`\bapt[oa]s?\s+(?:(?:para|a|100\s*%)\s+)*(?:personas\s+)?(?:${COELIAC})`);

const SIGNALS: Record<DietSlug, RegExp> = {
  'sin-tacc': new RegExp(String.raw`${GLUTEN_FREE}|\b(?:${COELIAC})\b`),
  vegetariano: new RegExp(String.raw`\b(?:${VEGETARIAN}|${VEGAN})\b|100\s*%\s*vegetal`),
  vegano: new RegExp(String.raw`\b(?:${VEGAN})\b|100\s*%\s*vegetal`),
};

const plain = (text: string): string =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

export interface MenuWords {
  name: string;
  section?: string | null;
  description?: string | null;
}

export function statedDiets(text: string): DietSlug[] {
  const said = plain(text).replace(DENIED, ' ');
  return DIET_SLUGS.filter((diet) => SIGNALS[diet].test(said));
}

/** What separates the notes of a section's title: "Pizzas 24 cm - sin tacc", "Entradas (sin gluten)". */
const NOTES = /[():.]|\s[-–—]\s/;
/** What joins the kinds a section mixes: "Dulces & sin gluten", "carne, pollo o vegetariano". Not the hyphen of "gluten-free". */
const KINDS = /[&+/,]|\s(?:y|e|o|u)\s|(?<!gluten|plant)-/i;

/**
 * The words of a section's title that hold for every line under it. A section
 * that mixes ("Espacio dulce & sin gluten" also lists plain croissants) says
 * nothing of any single line, and "veganas y vegetarianas" promises only that
 * they are vegetarian.
 */
function sectionWords(section: string): string {
  return section
    .split(NOTES)
    .flatMap((note) => {
      const kinds = note.split(KINDS).map((words) => ({ words, diets: statedDiets(words) }));
      if (kinds.length === 1 || kinds.every(({ diets }) => diets.length === 0)) return [note];
      const shared = DIET_SLUGS.filter((diet) => kinds.every(({ diets }) => diets.includes(diet)));
      const says = shared.length > 0 ? kinds.find(({ diets }) => diets.length === shared.length) : undefined;
      return says ? [says.words] : [];
    })
    .join('. ');
}

/** The words of a menu line that may state a diet: its own, and those of its section that hold for all of it. */
export function menuWords(line: MenuWords): string {
  return [line.name, line.section && sectionWords(line.section), line.description].filter(Boolean).join('. ');
}

/** 'trazas': the line warns of cross contamination without saying whom it is for. */
export type CoeliacNote = 'apto' | 'no-apto' | 'trazas';

/** What a line says to people with coeliac disease, apart from "sin gluten": that it is for them, that it is not (or may have traces), or nothing (null). */
export function coeliacNote(text: string): CoeliacNote | null {
  const said = plain(text);
  if (NOT_FOR_COELIACS.test(said)) return 'no-apto';
  if (TRACES.test(said)) return 'trazas';
  return FOR_COELIACS.test(said) ? 'apto' : null;
}

export interface LineDiets {
  /** Diets the line states; absent when it states none. */
  diets?: DietSlug[];
  /** Only beside "sin gluten": what the same line tells people with coeliac disease. */
  coeliac?: CoeliacNote;
}

/** What a card says of a line's diets. Fields are left out when there is nothing to say: most lines state none and all of them travel to the browser. */
export function lineDiets(line: MenuWords): LineDiets {
  const words = menuWords(line);
  const diets = statedDiets(words);
  if (diets.length === 0) return {};
  const coeliac = diets.includes('sin-tacc') ? coeliacNote(words) : null;
  return { diets, ...(coeliac ? { coeliac } : {}) };
}

/** Whether a line states every one of some diets. */
export function statesDiets(line: MenuWords, diets: readonly DietSlug[]): boolean {
  if (diets.length === 0) return true;
  const stated = statedDiets(menuWords(line));
  return diets.every((diet) => stated.includes(diet));
}

/** How menus write each diet: what the catalog is asked for. It reads a word in singular and plural, not in both genders. */
const WRITTEN: Record<DietSlug, readonly string[]> = {
  'sin-tacc': ['sin gluten', 'sin tacc', 'celiaco', 'gluten free'],
  vegano: ['vegano', 'vegana', 'vegan'],
  vegetariano: ['vegetariano', 'vegetariana', 'veggie', 'vegano', 'vegana'],
};
/** The fewest lines first: with several diets the rarest is searched and the others are read on its lines. */
const RAREST: readonly DietSlug[] = ['sin-tacc', 'vegano', 'vegetariano'];

/** The catalog searches that find the lines of some diets ("pizza sin gluten", "pizza sin tacc"), for its `menu` match. */
export function dietSearches(diets: readonly DietSlug[], words?: string): string[] {
  const rarest = RAREST.find((diet) => diets.includes(diet));
  return rarest ? WRITTEN[rarest].map((written) => (words ? `${words} ${written}` : written)) : [];
}
