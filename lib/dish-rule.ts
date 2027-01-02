import { normalize } from './text';

/** What a menu line says about itself: enough to tell a sushi roll from a cheese roll. */
export interface MenuLine {
  name: string;
  /** The menu's own section ("Hot rolls", "Bollería"). */
  section?: string | null;
  description?: string | null;
  /** Name of the place that sells it ("Sushi Go", "Ikigai Nikkei"). */
  place?: string | null;
  /** The line's photo, checked against what the photo model saw in it (lib/photo-insight.ts). */
  image?: string | null;
  /** Who sells it (LineRef in lib/taxonomy/line-labels.ts). */
  sellers?: readonly string[];
}

/**
 * Which lines of a broad name search really are a curated dish, for a dish
 * whose query word other food shares ("roll": sushi, but also cheese, moka,
 * cinnamon and kathi rolls). A list of words to drop never ends; this says
 * what the dish is instead: a line counts when its name, menu section,
 * description or place name holds one of `words`. It reads the line's own
 * text, not the taxonomy, because the classifier has not seen names added
 * since its last run and misfiles some both ways ("Zucchini roll furai
 * (8 piezas)" under sandwiches, a cheese pastry roll under sushi).
 */
export interface DishRule {
  /** Lower-case, accent-free words or phrases, matched as whole words; a trailing * also matches longer words ("sushi*": "Sushiapp"). */
  words?: readonly string[];
  /**
   * For a word that is also an adjective or a filling ("asado": the cut, but
   * also "boniato asado", "vegetales asados"): what the line's own name must
   * look like, read lower-case and without accents. See `leadsName`.
   */
  name?: RegExp;
}

/** Words a menu writes before the dish: sizes, portions, offers. */
const BEFORE_DISH = [
  'x|de|a|al|la|el|los|un|una|con|y|o|p',
  'medi[oa]|mitad|porcion(?:es)?|porc|platos?|tablas?|tablon|parrilla|combos?|promo(?:cion)?|menu|super|gran|mini|petit|especial|clasico|tradicional|criollo|premium',
  'tiras?|costillas?|cortes?|piezas?|trozos?|kilos?|kgs?|grs?|g|gramos|para|dos|personas?',
].join('|');

/** A name whose first food is `dish`: "1/2 porción de asado", "250g asado de tira", never "pollo asado". `but`: what may not follow. */
export const leadsName = (dish: string, but?: string): RegExp => new RegExp(`^(?:[^a-z]|(?:${BEFORE_DISH})\\b)*${dish}\\b${but ? `(?! (?:${but})\\b)` : ''}`);

const patterns = new WeakMap<DishRule, RegExp>();

function pattern(rule: DishRule): RegExp {
  let compiled = patterns.get(rule);
  if (!compiled) {
    const words = (rule.words ?? []).map((word) => {
      const prefix = word.endsWith('*');
      const literal = (prefix ? word.slice(0, -1) : word).replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '\\s+');
      return prefix ? `${literal}[a-z0-9ñ]*` : literal;
    });
    compiled = new RegExp(`(?:^|[^a-z0-9ñ])(?:${words.join('|')})(?![a-z0-9ñ])`);
    patterns.set(rule, compiled);
  }
  return compiled;
}

/** True when the line's text says it is the dish. */
export function lineMatchesRule(rule: DishRule, line: MenuLine): boolean {
  if (rule.name && !rule.name.test(normalize(line.name))) return false;
  if (!rule.words?.length) return Boolean(rule.name);
  const text = normalize([line.name, line.section, line.description, line.place].filter(Boolean).join(' \n '));
  return pattern(rule).test(text);
}

const BREAD_OR_DOUGH = /^(?:\d+ )?(?:pan|panes|masas?|tapas?|tortugon redondo) (?:.* )?(?:hamburguesas?|panchos?|chivitos?|empanadas?|tartas?|pizzas?)\b/;
const BURGER_BUN = /^(?:\d+ )?tortugas? (?:de|para) hamburguesas?\b/;

/** The bread or the dough of a dish, sold alone: "Pan para panchos x 6", "Tapas de empanada". Not the dish. */
export function isBreadOrDough(name: string): boolean {
  const text = normalize(name);
  return BREAD_OR_DOUGH.test(text) || BURGER_BUN.test(text);
}
