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
  words: readonly string[];
}

const patterns = new WeakMap<DishRule, RegExp>();

function pattern(rule: DishRule): RegExp {
  let compiled = patterns.get(rule);
  if (!compiled) {
    const words = rule.words.map((word) => {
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
  if (rule.words.length === 0) return false;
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
