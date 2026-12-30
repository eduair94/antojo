import { createHash } from 'node:crypto';
import { deniedDiets, dietsOf, plain, type MenuWords, type PicturedLine } from './diets';
import { DIET_SLUGS, type DietSlug } from './schema';

/**
 * Diets a line may be of although its menu does not say so ("Ensalada caprese"
 * is probably vegetarian and gluten free). Claude reads the name, the section
 * and the description of every line, with what its photo shows when it has one
 * (scripts/taxonomy/diet-asks.ts), and its answers are data/taxonomy/diet-asks.json. They are guesses: the site shows
 * them after what menus state, always with "Preguntar", and never mixes them
 * with `diets`. Whatever Claude said, a line whose own words rule a diet out
 * is not offered. Pure, tested in tests/diet-asks.test.ts. Server and scripts
 * only (node:crypto).
 */

/** One letter per diet in the file: most lines carry none or two. */
const LETTERS: Record<DietSlug, string> = { vegano: 'a', vegetariano: 'v', 'sin-tacc': 'g' };

/** Line key → letters of the diets it may be of; '' when Claude read it and it is of none. */
export type DietAsks = Record<string, string>;

export const askLetters = (diets: readonly DietSlug[]): string =>
  DIET_SLUGS.filter((diet) => diets.includes(diet))
    .map((diet) => LETTERS[diet])
    .join('');

/** What a line says, whatever its spelling: a changed description is another line, to be read again, and so is one whose photo has been looked at since. */
export function askKey(line: PicturedLine): string {
  const words = [line.name, line.section, line.description, ...(line.photo ? [line.photo] : [])].map((text) => plain(text ?? '')).join('|');
  return createHash('sha1').update(words).digest('base64url').slice(0, 11);
}

/** The words that follow and turn an animal product into another thing: "leche de coco", "queso vegano". */
const PLANT = String.raw`(?!\s+(?:vegan|vegetal|veggie|plant|de\s+(?:coco|mani|almendras?|cacao|soja|avena|arroz|castanas?|caju|lentejas?|garbanzos?|girasol|semillas)))`;
const GLUTEN_FREE_FLOUR = String.raw`(?!\s+(?:sarraceno|sin\s+(?:gluten|tacc)|de\s+(?:maiz|arroz|papa|almendras?|mandioca)))`;
const NOT_WITHOUT = String.raw`(?<!\bsin )(?<!\bsin\s\w{1,12}\s(?:ni|y|e)\s)\b`;

/** Words that settle it: what they name is wheat, meat or an animal product in any kitchen. Only sure ones; the rest is Claude's to judge. */
const RULES_OUT: Record<DietSlug, RegExp> = {
  'sin-tacc': new RegExp(
    `${NOT_WITHOUT}(?:milanesas?|milangas?|rebozad[oa]s?|empanizad[oa]s?|apanad[oa]s?|panko|pan\\s+rallado|trigo|seitan|cous\\s?cous|cuscus|s[ae]ndwich\\w*|sanguch\\w*|refuerzos?|hojaldre|masa\\s+madre|medialunas?|croissants?|brioche|focaccias?|ciabattas?|baguettes?|cro?u?tones|galletitas?|bizcoch\\w*|vainillas\\s|oreos?|kanikama|cangrejo|salsas?\\s+(?:de\\s+)?(?:soja|soya)|incluyen?\\s+soja|teriyaki)\\b${GLUTEN_FREE_FLOUR}`,
  ),
  vegetariano: new RegExp(
    `${NOT_WITHOUT}(?:carnes?|pollos?|pollito|jamon|panceta|bacon|tocino|cerdo|lomo|lomito|bondiola|chorizos?|salame|salami|pepperoni|longanizas?|morcillas?|mortadela|salchichas?|panchos?|frankfurters?|ternera|cordero|churrasco|entrecot|entrana|asado\\s+de\\s+tira|matambre|pavo|pavita|pato|atun|salmon|camaron(?:es)?|langostinos?|pulpo|calamar(?:es)?|rabas|merluza|corvina|pescados?|mariscos|mejillones|anchoas?|kanikama|cangrejo)\\b${PLANT}`,
  ),
  vegano: new RegExp(
    `${NOT_WITHOUT}(?:quesos?|muzz?arell?a|mozz?arell?a|muzza|parmesano|cheddar|roquefort|provolone|philadelphia|ricotta|ricota|burrata|huevos?|omelettes?|leche|dulce\\s+de\\s+leche|manteca|yogurt?|miel|crema\\s+(?:doble|de\\s+leche|chantilly)|chantilly|merengues?|mayonesa|alioli)\\b${PLANT}`,
  ),
};

/** The diets the line's own words leave out: what it contains, or what it says it is not. Not what its section names: the chips of "Pollos y guarniciones" have no chicken. */
export function ruledOut(line: MenuWords): DietSlug[] {
  const said = plain([line.name, line.description].filter(Boolean).join('. '));
  const denied = deniedDiets(line);
  const out = new Set(DIET_SLUGS.filter((diet) => denied.includes(diet) || RULES_OUT[diet].test(said)));
  if (out.has('vegetariano')) out.add('vegano');
  return DIET_SLUGS.filter((diet) => out.has(diet));
}

/** Dishes made of wheat unless a line names another flour, by how their name starts: "Matambre a la pizza" is meat, "Pan de queso" is cassava. */
const WHEAT_DISH =
  /^(?:empanad\w*|pizz\w*|prepizzas?|alfajor\w*|tartas?|tartaletas?|tortas?|budin(?:es)?|brownies?|muffins?|cookies?|cheesecakes?|waffles?|panqueques?|crepes?|lasanas?|raviol\w*|sorrentinos?|noquis?|gnocchis?|fideos|pastas?|hamburguesas?|pan|panes|pancitos?)\b(?!\s+de\s+queso)/;
const OTHER_FLOUR =
  /\b(?:sin\s+(?:harinas?|trigo|gluten|tacc)|(?:harinas?|masa|fideos|tapas?)\s+de\s+(?:maiz|arroz|almendras?|mandioca|coco|garbanzos?)|de\s+maiz|quinoa|sarraceno|keto|venezolan[oa]s?|chipa|mandioca)\b/;

/**
 * The diets left out by the dish a line is filed under. A bare name hides what
 * it is ("Dulce de leche con nuez", with no section, is an empanada), and the
 * taxonomy knows.
 */
export function ruledOutByDish(line: MenuWords, dish: string): DietSlug[] {
  const out = ruledOut({ name: dish });
  const said = plain([dish, line.name, line.section, line.description].filter(Boolean).join('. '));
  const wheat = WHEAT_DISH.test(plain(dish)) && !OTHER_FLOUR.test(said);
  return DIET_SLUGS.filter((diet) => out.includes(diet) || (wheat && diet === 'sin-tacc'));
}

/** The diets worth asking Claude about: neither stated nor ruled out, by the words or by what the photo shows. None for most lines with meat and bread. */
export function openDiets(line: PicturedLine): DietSlug[] {
  const settled = [...dietsOf(line), ...ruledOut(line), ...(line.photo ? ruledOut({ name: line.photo }) : [])];
  return DIET_SLUGS.filter((diet) => !settled.includes(diet));
}

/** The diets a line may be of without stating them, by Claude's answers; none for a line it has not read. Until it reads a line with its photo, its answer to the words alone counts. `dish` is the one the line is filed under, when it is known. */
export function asksOf(line: PicturedLine, asks: DietAsks, dish?: string | null): DietSlug[] {
  const letters = asks[askKey(line)] ?? (line.photo ? asks[askKey({ ...line, photo: null })] : undefined);
  if (!letters) return [];
  const out = dish ? ruledOutByDish(line, dish) : [];
  return openDiets(line).filter((diet) => letters.includes(LETTERS[diet]) && !out.includes(diet));
}
