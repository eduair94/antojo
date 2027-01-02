import { glutenNote } from './preview';
import { lineDiets, warnsCoeliacs, type LineDiets, type MenuWords } from './taxonomy/diets';

/**
 * glutenNote by the names of a menu, for the server: the rules that read a
 * diet are too heavy for the browser. A name gets one only when every line
 * called so states gluten free: "Muzzarella" may be under "Pizzas" and under
 * "Pizzas sin gluten", and nobody knows which one is shown. Of several, the
 * one that warns speaks for all.
 */
export function menuGluten(lines: readonly MenuWords[]): (name: string) => LineDiets {
  const kitchen = lines.some(warnsCoeliacs) ? 'warns' : 'unread';
  const notes = new Map<string, LineDiets>();
  for (const line of lines) {
    const note = glutenNote({ ...lineDiets(line), kitchen });
    const known = notes.get(line.name);
    if (!known || !note.diets || (known.diets && warnsCoeliacs(line))) notes.set(line.name, note);
  }
  return (name) => notes.get(name) ?? {};
}
