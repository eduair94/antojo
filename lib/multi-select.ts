import { normalize } from './text';

/**
 * Pure rules of the several-choices filter (`components/search/multi-select.tsx`):
 * what the closed control says and which options a typed word leaves.
 */

export interface MultiOption {
  value: string;
  label: string;
  /** How many items of the list have it, shown beside the label. */
  count?: number;
}

/** "Todas", "Cervezas", "Cervezas y 2 más": labels hold commas themselves ("Licuados, smoothies y batidos"), so they are never joined. */
export function multiSummary(selected: readonly string[], options: readonly MultiOption[], allLabel: string): string {
  const known = options.filter((option) => selected.includes(option.value));
  if (known.length === 0) return allLabel;
  return known.length > 1 ? `${known[0].label} y ${known.length - 1} más` : known[0].label;
}

/** Options whose label holds the typed words, accents and case aside ("cafe" finds "Café"). */
export function matchingOptions<T extends MultiOption>(options: readonly T[], query: string): readonly T[] {
  const needle = normalize(query);
  return needle ? options.filter((option) => normalize(option.label).includes(needle)) : options;
}

/**
 * Whether a pointer event is a press that closes an open list: a mouse button
 * going down, or a finger or pen lifted. A finger going down may be the start
 * of a scroll, and a scroll ends in `pointercancel`, never in `pointerup`.
 */
export function isOutsidePress(event: { type: string; pointerType: string }): boolean {
  return event.type === (event.pointerType === 'mouse' ? 'pointerdown' : 'pointerup');
}
