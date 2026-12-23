/** Suspicions about health, the law or where the food comes from: one reader's guess is not ours to repeat. */
const UNFAIR = /procedencia|dudos|intoxic|higien|suci|cucarach|\brata|estafa|robo|ilegal|denunci|vencid|podrid|enferm|descompost|empleados|dueñ/i;

/** The sentence as printed: without the part that casts a suspicion, or none when that is all it says. Pure, tested. */
export function printable(sentence: string | null): string | null {
  const text = sentence?.trim().replace(/\.$/, '') || null;
  if (!text || !UNFAIR.test(text)) return text;
  const [praise] = text.split(/, (?:aunque|pero|si bien)\b|;/);
  return praise !== text && !UNFAIR.test(praise) ? praise : null;
}
