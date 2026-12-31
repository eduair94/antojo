import { DIET_SLUGS, rarestDiet, type DietSlug } from './schema';

/**
 * Diets a menu states in its own words (name, section or description), never
 * inferred from the ingredients. Pure, tested in tests/diets.test.ts.
 *
 * People with coeliac disease read these answers, so in doubt a line states
 * nothing. The word being there is not enough: it must be said of the whole
 * dish. "Harina de trigo, integral o sin TACC" and "si querés pan sin gluten,
 * pedilo" offer a choice, a box with one gluten-free alfajor is not gluten
 * free, and "no apto para veganos ni celíacos" says the opposite. A "sin
 * gluten" line that adds "no apto celíacos" (a kitchen with flour) keeps the
 * diet and carries the warning (`coeliacNote`).
 */

const COELIAC = String.raw`celiac[oa]s?|celiaquia|celiaquic[oa]s?`;
const GLUTEN_FREE = String.raw`sin\s*t\.?\s?a\.?\s?c\.?\s?c\b|sin\s+gluten|libres?\s+de\s+gluten|gluten[\s-]?free`;
const VEGAN = String.raw`vegan[oa]?s?\b|plant[\s-]?based|100\s*%\s*vegetal`;
const VEGETARIAN = String.raw`vegetarian[oa]?s?\b|veggies?\b`;
/** For whom it is: a bare "celíacos" in a description may be any sentence about them. */
const FOR_COELIACS = String.raw`(?:\bapt[oa]s?|\bpara|\bideal(?:es)?)\s+(?:(?:para|p/|a|100\s*%|personas|diabetic[oa]s?|vegan[oa]s?|vegetarian[oa]s?|e|y)\s*)*(?:${COELIAC})`;

/** How a title (a name, a section) writes each diet, and how a description does. */
const IN_TITLE: Record<DietSlug, string> = {
  'sin-tacc': `(?:${GLUTEN_FREE}|\\b(?:${COELIAC})\\b)`,
  vegetariano: `(?:\\b(?:${VEGETARIAN}|${VEGAN}))`,
  vegano: `(?:\\b(?:${VEGAN}))`,
};
const IN_TEXT: Record<DietSlug, string> = { ...IN_TITLE, 'sin-tacc': `(?:${GLUTEN_FREE}|${FOR_COELIACS})` };

/** "No apto para alérgicos, celíacos" goes past the comma, up to the next "apto". */
const DENIAL = String.raw`(?:\b(?:no|ni|tampoco|nunca|prohibid[oa]s?)\b[^.,;()]*?|\bno,?\s+(?:\w+\s+){0,2}?apt[oa]s?\b(?:(?!\bapt)[^.;()])*?|\bno,\s+(?:apt[oa]s?\s+(?:para\s+)?)?)`;
/** "Celíacos: no apto", "celíacos abstenerse". */
const DENIED_AFTER = String.raw`(?:${COELIAC})\s*[:,-]?\s*(?:no\s+(?:es\s+|son\s+)?(?:apt|recomend)|abstener)\w*`;
/** Says neither that it is for them nor that it is not. */
const UNCERTIFIED = String.raw`\bsin\s+certifica\w*[^.,;()]*?`;
/** Words that make a diet a choice, before it... */
const OFFERED = String.raw`\b(?:o|u|opcion(?:es|al)?|extras?(?!\s+virgen)|agreg(?!ad)\w*|cambi\w*|reempla\w*|sustitu\w*|sum[ae]\w*|version(?:es)?|alternativas?|variedad(?:es)?\s+con|con\s+y|consult\w*|ped[ií]\w*|solicit\w*|pregunt\w*|el[ei][gj]\w*|si\s+(?:lo\s+|la\s+)?(?:dese|quer|quier|prefer|prefier)\w*|pod[eé]s|puede[ns]?\s+(?:ser|pedir\w*|solicitar\w*)|disponibles?|tambien|contamos|tenemos|hay)\b`;
/** ...and after it. */
const ON_REQUEST = String.raw`\s*(?:[(,:-]\s*)?(?:(?:(?:por|a)\s+)?\+?\s*\$\s*\d|\+\s*\d|\d+\s*pesos\b|sum[ae]\w*\b|(?:o|u|extras?|disponibles?|a\s+pedido|opcional(?:es)?|consult\w*|(?:con|tiene|tienen)\s+(?:costo|recargo)|adicional|(?:debe[ns]?\s+|se\s+)?ped[ií]\w*)\b)`;

interface Patterns {
  denied: RegExp;
  offered: RegExp;
  says: RegExp;
}
/** "Pollo, vegetariano, carne": the fillings to choose from. */
const MEAT = String.raw`(?<!\bsin )\b(?:pollo|chicken|chiken|carne|cerdo|jamon|fiambre|atun|salmon|camaron(?:es)?|langostinos?|panceta|bacon|bondiola|lomo)`;
/** "Blanco / integral / sin gluten": the breads to choose from. */
const BREAD = String.raw`\b(?:comun(?:es)?|blanc[oa]s?|integral(?:es)?|salvado|centeno|brioche|multicereal|tradicional(?:es)?|clasic[oa]s?)`;
const NEXT = String.raw`\s*(?:[,/]|\s[-–—]\s|\by\b)\s*`;
/** What stands beside a diet in a list of things to choose from. */
const choice = (diet: DietSlug) => (diet === 'sin-tacc' ? BREAD : MEAT);
const patterns = (written: string, diet: DietSlug): Patterns => ({
  denied: new RegExp(`(?:${DENIAL}|${UNCERTIFIED})${written}${diet === 'sin-tacc' ? `|${DENIED_AFTER}` : ''}`, 'g'),
  offered: new RegExp(`${OFFERED}[^.;()+]{0,45}?${written}|${written}${ON_REQUEST}|${choice(diet)}(?:\\s+y\\s+\\w+)?${NEXT}${written}|${written}${NEXT}${choice(diet)}\\b`),
  says: new RegExp(written),
});
const byDiet = <T>(make: (diet: DietSlug) => T) => Object.fromEntries(DIET_SLUGS.map((diet) => [diet, make(diet)])) as Record<DietSlug, T>;
const TITLE = byDiet((diet) => patterns(IN_TITLE[diet], diet));
const TEXT = byDiet((diet) => patterns(IN_TEXT[diet], diet));

/** Text as every rule of the diets reads it. */
export const plain = (text: string): string =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    // The one "o" of a brand that offers no choice.
    .replace(/bon o bon/g, 'bonobon')
    .replace(/\bopc\b\.?/g, 'opcion')
    // "Tacos vegetarianos (y opción vegana)": vegetarian for sure.
    .replace(/\b(vegetarian[oa]s?\b.*?)\bopcion(?:es)? vegan[oa]?s?\b/g, '$1')
    // One or the other: what is sure is the wider one.
    .replace(/\bvegan[oa]?s? (?:o|u) (vegetarian[oa]s?|veggies?)\b|\b(vegetarian[oa]s?|veggies?) (?:o|u) vegan[oa]?s?\b/g, '$1$2')
    .trim();

export interface MenuWords {
  name: string;
  section?: string | null;
  description?: string | null;
}

/** A menu line with what its own photo shows (photoWords in lib/photo-insight.ts). A photo never states a diet: only the doubts read it (diet-asks.ts). */
export interface PicturedLine extends MenuWords {
  photo?: string | null;
}

/** Nearly no line has any of this: the rest is not worth reading. */
const HINT = /gl[uú]t|t\W{0,2}a\W{0,2}c\W{0,2}c|cel[ií]a|veg|plant/i;

/** Several things sold as one: what is said of one of them is not said of all. */
const SET = /\+|\b(?:box|combos?|promos?|bandejas?|tablas?|picadas?|desayunos?|meriendas?|para (?:dos|2|3|4))\b/;

/** What may come before a diet in a clause that is about the whole dish: "vegana y sin gluten", "todo libre de gluten". */
const WHOLE = String.raw`(?:(?:y|e|es|son|plato|ideal(?:es)?|especial(?:es)?|todo|totalmente|completamente|100\s*%|ingredientes|productos?|elaborad[oa]s?|frit[oa]s?|apt[oa]s?|para|keto|friendly|saludable|${GLUTEN_FREE}|sin\s+(?!gluten\b|t\.?\s?a\.?\s?c)[a-z]+|con\s+lacteos|${VEGAN}|${VEGETARIAN})\s+)*`;
const ONLY = byDiet((diet) => new RegExp(`^\\s*${WHOLE}${IN_TITLE[diet]}[\\s)]*$`));

/** The diets the title of a line, a section or a place states. */
export function statedDiets(text: string): DietSlug[] {
  if (!HINT.test(text)) return [];
  // "Opciones sin gluten" names what is under it; "Pizzas (opción sin gluten)" offers it.
  const title = plain(text).replace(/^opci?o+n(?:es)?\s+/, '');
  return DIET_SLUGS.filter((diet) => {
    const { denied, offered, says } = TITLE[diet];
    const said = title.replace(denied, ' ');
    if (!says.test(said) || offered.test(said)) return false;
    // "Café + alfajor sin gluten" and "Atún, veggie y jamón" say it of one of the things in them; "Ojo de bife, gluten free" and "Papas + dip (sin gluten)", of all.
    const items = said.split(/[+,&]/);
    const last = said.split(/[,&(]|\s[-–—]\s/).at(-1)!;
    return items.length === 1 || says.test(items[0]) || ONLY[diet].test(last) || items.every((item) => says.test(item));
  });
}

/** What a dish is made on: "pan sin gluten, carne, cheddar". */
const BASE = /^(?:en |con |de )?(?:\w+ ){0,3}?(?:pan|masas?|base|harinas?|premezcla|tapas|pasta|mix)\b/;
/** The bread or dough of the dish, said before: a gluten-free one after it is another one. */
const OTHER_BASE = /\b(?:pan(?:es)?|masas?|harinas?)\b/;
/** Nearly always made with breadcrumbs: beside a gluten-free bread, what is said of the bread is not said of it. */
const BREADED = /\b(?:croquetas?|milanesas?|nuggets?|rebozad[oa]s?|apanad[oa]s?|empanizad[oa]s?|crispy|aros de cebolla)\b/;
/** An ingredient that says nothing of the rest. */
const INGREDIENT = String.raw`\b(?:avena|granola|cereal(?:es)?|salsa|cervezas?)\s+(?:\w+\s+)?`;

/** The clauses of a description that say a diet of the whole dish. */
function clausesOf(diet: DietSlug, description: string, name: string): string[] {
  if (!HINT.test(description)) return [];
  const { denied, offered, says } = TEXT[diet];
  const title = plain(name);
  const said = plain(description).replace(denied, ' ');
  if (!says.test(said) || offered.test(said) || (diet === 'sin-tacc' && HAS_GLUTEN.test(said))) return [];
  const words = title.split(/[^a-z0-9]+/).filter((word) => word.length > 3);
  const whole = new RegExp(`^${WHOLE}${IN_TEXT[diet]}`);
  const ofIngredient = new RegExp(`${INGREDIENT}${IN_TEXT[diet]}`);
  // Of a set, only a sentence of its own speaks for all: "Milanesas, papas y dips. Sin gluten".
  if (SET.test(title))
    return said.split(/[.!¡]/).filter((sentence) => whole.test(sentence.trim()) || /\btod[oa]s?\b[^,]*$/.test(sentence.slice(0, Math.max(0, sentence.search(says)))));
  return said
    .split(/[.,;:()+!¡*|/]|\s[-–—]\s/)
    .map((clause) => clause.trim())
    .filter((clause, index, clauses) => {
      if (!says.test(clause)) return false;
      if (whole.test(clause)) return true;
      const before = clause.slice(0, clause.search(says));
      if (diet === 'sin-tacc' && BASE.test(before) && BREADED.test(`${title}. ${said}`)) return false;
      if (words.some((word) => before.includes(word.replace(/(?:es|s)$/, '')))) return true;
      if (ofIngredient.test(clause)) return false;
      return (index === 0 && !/^con\b/.test(clause)) || (BASE.test(before) && !clauses.slice(0, index).some((earlier) => OTHER_BASE.test(earlier)));
    });
}

const HAS_GLUTEN = /(?<!\bno )\bcontiene[n]? (?:gluten|trigo|harina de trigo)\b(?! sarraceno)/;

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

/** What a line says of a diet: the texts that state it, none when it does not. */
function saying(line: MenuWords, diet: DietSlug): string[] {
  const titles = [line.name, ...(line.section ? [sectionWords(line.section)] : [])].filter((title) => statedDiets(title).includes(diet));
  return [...titles.map(plain), ...(line.description ? clausesOf(diet, line.description, line.name) : [])];
}

/** The diets a menu line states. */
export const dietsOf = (line: MenuWords): DietSlug[] => DIET_SLUGS.filter((diet) => saying(line, diet).length > 0);

/** 'trazas': the line warns of cross contamination without saying whom it is for. */
export type CoeliacNote = 'apto' | 'no-apto' | 'trazas';

const NOT_FOR_COELIACS = new RegExp(`${DENIAL}(?:${COELIAC})|${DENIED_AFTER}`);
const IS_FOR_COELIACS = new RegExp(FOR_COELIACS);
/** The kitchen's own warnings. Traces of nuts are another matter. */
const TRACES = [
  /\bcontaminacion\b/g,
  /\btrazas?\b(?!\s+de\s+(?![^.]*(?:gluten|trigo|harina|tacc|alergeno)))/g,
  /\bpuede[n]?\s+(?:contener|tener)\s+(?:alg\w+\s+)?(?:\w*gramos?\s+de\s+)?(?:gluten|trigo|harina|tacc)/g,
  /\bmanipula\w*\s+(?:\w+\s+)?tacc\b(?<!sin\s+tacc)/g,
  /\b(?:manipula\w*|comparti\w*|donde\s+(?:tambien\s+)?se)\b[^.]*?(?<!sin )(?<!libre de )(?<!libres de )\b(?:gluten(?![\s-]?free)|trigo(?! sarraceno)|harinas?)\b/g,
  /\b(?:cocina|local|planta|espacio|lugar|ambiente|contacto)\b[^.]*?(?<!sin )(?<!libre de )(?<!libres de )\b(?:gluten(?![\s-]?free)|trigo(?! sarraceno)|harinas? de trigo)\b/g,
];
/** "Sin gluten" ends a claim, not a denial of what comes next. "Sin gluten ni trazas" denies both. */
const INGREDIENT_CLAIM = new RegExp(
  `\\b(?:${GLUTEN_FREE}|sin\\s+(?:harinas?|lactosa|lacteos|azucar))\\b(?!\\s+ni\\s+(?:(?:lactosa|lacteos|azucar)\\s+ni\\s+)?(?:riesgo\\s+de\\s+)?$)`,
  'g',
);
/** "Sin contaminación cruzada", "para evitar trazas": the opposite of a warning. */
const PREVENTED = /\b(?:sin|no|evita\w*|libres?\s+de|cero|nul[oa]|previ\w*)\b[^.,;()]*$/;
/** "No podemos evitar", "no garantizamos la ausencia de": a warning after all. */
const NOT_PREVENTED = /\bno\s+(?:\w+\s+){0,3}?(?:evit\w*|garantiz\w*|asegur\w*|descart\w*|libres?)\b[^.;()]*$/;
const warnsOfTraces = (said: string): boolean =>
  TRACES.some((warning) =>
    [...said.matchAll(warning)].some(({ index }) => {
      const before = said.slice(0, index).replace(INGREDIENT_CLAIM, '.');
      return !PREVENTED.test(before) || NOT_PREVENTED.test(before);
    }),
  );

/** What a line says to people with coeliac disease, apart from "sin gluten": that it is for them, that it is not (or may have traces), or nothing (null). A warning anywhere in it counts, also in the title of a mixed section. */
export function coeliacNote(line: MenuWords): CoeliacNote | null {
  const said = plain([line.name, line.section, line.description].filter(Boolean).join('. '));
  if (NOT_FOR_COELIACS.test(said) || HAS_GLUTEN.test(said)) return 'no-apto';
  if (warnsOfTraces(said)) return 'trazas';
  return saying(line, 'sin-tacc').some((text) => IS_FOR_COELIACS.test(text.replace(TEXT['sin-tacc'].denied, ' '))) ? 'apto' : null;
}

/** A line made without flour, whether or not it goes as far as "sin gluten". */
const WITHOUT_FLOUR = /\bsin\s+(?:gluten|tacc|harinas?)\b/;

/**
 * Whether a line warns people with coeliac disease about the kitchen, and so
 * about the rest of its menu: traces in any dish, or one without gluten that is
 * "no apto celíacos". An ice cream with cookies that is not for them says
 * nothing of the others.
 */
export function warnsCoeliacs(line: MenuWords): boolean {
  const note = coeliacNote(line);
  if (note !== 'no-apto') return note === 'trazas';
  return dietsOf(line).includes('sin-tacc') || WITHOUT_FLOUR.test(plain([line.name, line.section, line.description].filter(Boolean).join('. ')));
}

/** The catalog searches that find those lines: it reads a word in singular and plural, not in other forms. */
export const COELIAC_WARNINGS: readonly string[] = ['celiaco', 'celiaca', 'contaminacion', 'trazas', 'manipula', 'manipulan', 'manipulamos', 'gluten', 'tacc', 'trigo'];

export interface LineDiets {
  /** Diets the line states; absent when it states none. */
  diets?: DietSlug[];
  /** Diets it may be of and does not state: always shown with "Preguntar" (lib/taxonomy/diet-asks.ts). */
  ask?: DietSlug[];
  /** Only beside "sin gluten": what the same line tells people with coeliac disease. */
  coeliac?: CoeliacNote;
  /**
   * Only where a list worked it out (lib/diet-lines.ts), for a line that is, or may be, gluten free. 'warns': some menu of its business
   * warns people with coeliac disease, on this line or any other (lib/coeliac-menus.ts). 'clean': none does. 'unread': the catalog did not
   * say who warns. Absent: nobody asked, so it is never taken for 'clean'.
   */
  kitchen?: 'warns' | 'clean' | 'unread';
}

/** Diets the line says it is not of ("no apto para veganos"). */
export function deniedDiets(line: MenuWords): DietSlug[] {
  const said = plain([line.name, line.section, line.description].filter(Boolean).join('. '));
  const forCoeliacs = coeliacNote(line);
  return DIET_SLUGS.filter((diet) => said.search(TEXT[diet].denied) >= 0 || (diet === 'sin-tacc' && (forCoeliacs === 'no-apto' || forCoeliacs === 'trazas')));
}

/** What a card says of a line's diets. Fields are left out when there is nothing to say: most lines state none and all of them travel to the browser. */
export function lineDiets(line: MenuWords): LineDiets {
  const diets = dietsOf(line);
  if (diets.length === 0) return {};
  const coeliac = diets.includes('sin-tacc') ? coeliacNote(line) : null;
  return { diets, ...(coeliac ? { coeliac } : {}) };
}

/** Whether a line states every one of some diets. */
export const statesDiets = (line: MenuWords, diets: readonly DietSlug[]): boolean => diets.every((diet) => saying(line, diet).length > 0);

/** How menus write each diet: what the catalog is asked for. It reads a word in singular and plural, not in both genders. */
const WRITTEN: Record<DietSlug, readonly string[]> = {
  'sin-tacc': ['sin gluten', 'sin tacc', 'celiaco', 'gluten free'],
  vegano: ['vegano', 'vegana', 'vegan'],
  vegetariano: ['vegetariano', 'vegetariana', 'veggie', 'vegano', 'vegana'],
};

/** No line is fit for people with coeliac disease without naming them. */
const WRITTEN_APTO: readonly string[] = ['celiaco', 'celiaca'];

/** The catalog searches that find the lines of some diets ("pizza sin gluten", "pizza sin tacc"), for its `full` match: many menus say the diet only in the description. `apto`: only those that may say they are fit for people with coeliac disease. */
export function dietSearches(diets: readonly DietSlug[], words?: string, apto = false): string[] {
  // The fewest lines: with several diets the rarest is searched and the others are read on its lines.
  const rarest = rarestDiet(diets);
  return rarest ? (apto ? WRITTEN_APTO : WRITTEN[rarest]).map((written) => (words ? `${words} ${written}` : written)) : [];
}
