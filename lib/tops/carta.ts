/**
 * Foods ranked from the menus: a specific thing (a cinnamon roll, a ginger
 * lemonade) that many places sell and hardly anybody discusses on the
 * Internet. Which menu lines are that food. Pure, tested in tests/tops-carta.test.ts;
 * the ranking is scripts/tops/carta.ts.
 */
import { coeliacNote, dietsOf } from '../taxonomy/diets';
import type { DietSlug } from '../taxonomy/schema';
import { normalize } from '../text';

export interface MenuText {
  name: string;
  section?: string | null;
  description?: string | null;
}

/** A coffee with something, a pack for two: the food is there, and the price is not the food's. */
const COMBO = /\+|\bpromos?\b|\bcombos?\b|\bcapp?uc?ch?ino|\bcapu\b|\bcafes?\b|\bcortado|\bsubmarino|\bamericanos?\b|\blatte\b|\bmerienda\b|\bbox para\b|\bbebida\b|\bmas bebida\b/;
/** Something else with its taste. */
const FLAVOURED =
  /\bcookies?\b|\bcokies?\b|\bcoockies?\b|\bgalleta|\bgalletones?\b|\bgalleton\b|\balfa(jor(es)?)?\b|\balfacarrot\b|\btrufas?\b|\bbrownies?\b|\biced\b|\bhelado|\bpaleta/;

const ROLL = /\b(rol|rols|roll|rolls|roles|rollo|rollos|rollitos?)\b[^+]*\bcanela\b|\bcinn?amon rolls?\b|\b(cinnabon|cinnapack|pecanbon|minibon)\b/;
const ROLL_SECTION = /\b(rolls?|roles|rollos?) (de canela|irresistibles)\b/;

const COVERED = /\bfrostin/;
const GLAZED = /\bglas(e|ead[oa]s?)\b/;
const BAKED = /\b(rol|rolls?|roles|rollos?|brioche|don(a|ut)s?|rosquillas?|budin(es)?|tortas?|cakes?|cup ?cakes?|muffins?|croissants?)\b/;
/** Cakes that come with it, whether or not the menu says so. */
const BY_NATURE = /\bcarrot (mini )?cake\b|\btortas? (de )?zanahorias?\b|\bred velvet\b|\bcup ?cakes?\b/;
const DONUT = /\bdon(a|ut)s?\b|\bchocodonuts?\b/;
const DONUT_SECTION = /\bdon(a|ut)s?\b(?! salad)/;
const COATED = /\b(cubiert[ao]s?|cobertura|glasead[ao]s?|banad[ao]s?|topping)\b/;
const NOT_SWEET = /\bburgers?\b|\bhamburguesa|\bbacon\b|\bsalad[ao]s?\b|\bternera\b|\bpanchos?\b|\bboniato|\bextra\b/;

interface Line {
  name: string;
  section: string;
  description: string;
}

/** "Limonada", with the ginger in its description, is one too. Tea, kombucha and what comes in a bottle are not. */
const isGingerLemonade = ({ name, description }: Line) =>
  !/\+ (?!almibar)|\bte\b|\bkombucha|\bkefir|\borganica las brisas\b/.test(name) &&
  !FLAVOURED.test(name) &&
  (/\blimonada\b|\blemonade\b/.test(name)
    ? /\b(jengibre|gengibre|ginger)\b/.test(`${name} ${description}`)
    : /\blimon\b.*\b(jengibre|gengibre)\b/.test(name) && !/\bnaranja\b/.test(name));
const MINT = /\b(menta|mint|hierbabuena|yerbabuena)\b/;
/** "Con menta o jengibre", "menta / hibisco / jengibre": one of them, unless it also offers the two together. */
const ONE_OF_THEM = /\bmenta o\b.*\b[jg]engibre\b|\b[jg]engibre o\b.*\bmenta\b/;
const BOTH = /\bmenta y [jg]engibre\b|\b[jg]engibre y menta\b/;

const RULES: Record<string, (line: Line) => boolean> = {
  'rolls-de-canela': ({ name, section }) => !COMBO.test(name) && !/\bpain au\b/.test(name) && (ROLL_SECTION.test(section) || (ROLL.test(name) && !FLAVOURED.test(name))),
  'limonada-con-jengibre': isGingerLemonade,
  'limonada-con-menta-y-jengibre': (line) => {
    const text = `${line.name} ${line.description}`;
    return isGingerLemonade(line) && MINT.test(text) && (BOTH.test(text) || !ONE_OF_THEM.test(text));
  },
  frosting: ({ name, section, description }) => {
    if (COMBO.test(name) || NOT_SWEET.test(name) || /\bsin frostin/.test(name) || /\b(alfa|alfajor(es)?|iced|helado|paleta)\b/.test(name)) return false;
    const text = `${name} ${description}`;
    if (COVERED.test(text) || (GLAZED.test(text) && BAKED.test(name))) return true;
    if (BY_NATURE.test(name)) return !FLAVOURED.test(name) && !/\bbudin/.test(name);
    return (DONUT.test(name) || DONUT_SECTION.test(section)) && !/\b(packs?|combos|burger)\b/.test(section) && COATED.test(text);
  },
};

/** Rankings by diet, of places and of dishes: their lines are the ones whose menu states it, never the ones worth asking about. */
const DIET_FOODS: Record<string, DietSlug> = {
  'sin-gluten': 'sin-tacc',
  vegetariano: 'vegetariano',
  vegano: 'vegano',
  'platos-sin-gluten': 'sin-tacc',
  'platos-vegetarianos': 'vegetariano',
  'platos-veganos': 'vegano',
};

export const dietOfFood = (food: string): DietSlug | undefined => DIET_FOODS[food];

/** A gluten-free line that warns people with coeliac disease ("puede contener trazas") recommends no place. */
function isOfDiet(diet: DietSlug, line: MenuText): boolean {
  if (!dietsOf(line).includes(diet)) return false;
  const note = diet === 'sin-tacc' ? coeliacNote(line) : null;
  return note === null || note === 'apto';
}

/** Whether a menu line is the food of a ranking made from menus. */
export function isLineOf(food: string, { name, section, description }: MenuText): boolean {
  const diet = dietOfFood(food);
  if (diet) return isOfDiet(diet, { name, section, description });
  // "Pizzeta Doña Yuli": without its tilde she would be a doughnut.
  return (
    RULES[food]?.({ name: normalize(name.replace(/doña/gi, ' ')), section: normalize(section ?? ''), description: normalize((description ?? '').replace(/ \/ /g, ' o ')) }) ?? false
  );
}
