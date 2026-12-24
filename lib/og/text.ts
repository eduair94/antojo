/** Words on a share card: what the fonts can draw, and how big they fit. Pure, tested in tests/og.test.ts. */

/**
 * Only the letters the card's fonts hold (Latin). The renderer would go to the
 * network for the font of anything else, such as the emoji of a place's name.
 */
export function drawable(value: string): string {
  return value
    .normalize('NFC')
    .replace(/[‘’´`]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, '-')
    .replace(/[^\u0020-\u007e\u00a1-\u00ff\u0100-\u017f·]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Cut at a word, with an ellipsis. */
export function clip(value: string, max: number): string {
  if (value.length <= max) return value;
  const cut = value.slice(0, max - 1);
  const space = cut.lastIndexOf(' ');
  return `${(space > max * 0.6 ? cut.slice(0, space) : cut).replace(/[\s,.;:·-]+$/, '')}…`;
}

/** Width of a letter against its size, measured on Berkshire Swash (titles) and Alegreya Sans (the rest). */
const TITLE_LETTER = 0.53;
const TEXT_LETTER = 0.46;
/** A capital against a small letter. */
const CAPITAL = 1.35;
const SIZES = [120, 108, 96, 86, 76, 68, 60, 54, 48] as const;
export const TITLE_LINE_HEIGHT = 1.04;

const letters = (word: string) => [...word].reduce((sum, letter) => sum + (/\p{Lu}/u.test(letter) ? CAPITAL : 1), 0);

/** Lines a text takes at a size, breaking only between words. */
export function linesAt(text: string, size: number, width: number, letter = TITLE_LETTER): number {
  const fits = width / (size * letter);
  let lines = 1;
  let used = 0;
  for (const word of text.split(' ')) {
    const length = letters(word);
    // A word wider than the column cannot be placed at this size.
    if (length > fits) return Infinity;
    if (used && used + 1 + length > fits) {
      lines++;
      used = length;
    } else used += (used ? 1 : 0) + length;
  }
  return lines;
}

/** Height of a paragraph of the text font. */
export function textHeight(text: string, size: number, width: number, lineHeight: number): number {
  const lines = linesAt(text, size, width, TEXT_LETTER);
  return (Number.isFinite(lines) ? lines : 2) * size * lineHeight;
}

/** The biggest size at which a title fits its box: two lines, or up to four small ones for a long name. */
export function titleSize(title: string, width: number, height: number): number {
  const fits = (size: number) => {
    const lines = linesAt(title, size, width);
    return lines <= (size > 76 ? 2 : size > 60 ? 3 : 4) && lines * size * TITLE_LINE_HEIGHT <= height;
  };
  return SIZES.find(fits) ?? SIZES[SIZES.length - 1];
}
