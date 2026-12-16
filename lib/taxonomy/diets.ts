import type { DietSlug } from './schema';

const SIGNALS: [DietSlug, RegExp][] = [
  ['vegano', /\bvegan[oa]s?\b|\bvegan\b|plant[\s-]?based|100\s*%\s*vegetal/],
  ['vegetariano', /\bvegetarian[oa]s?\b|\bveggie\b|\bvegan[oa]s?\b|\bvegan\b/],
  ['sin-tacc', /sin\s*t\.?a\.?c\.?c|sin\s*gluten|gluten[\s-]?free|cel[ií]ac[oa]s?|apto\s*cel/],
];

/** Diets a menu item states in its own words (name, section or description). Never inferred. */
export function statedDiets(text: string): DietSlug[] {
  const lower = text.toLowerCase();
  return SIGNALS.filter(([, pattern]) => pattern.test(lower)).map(([diet]) => diet);
}
