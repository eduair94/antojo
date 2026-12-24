/** What a share card shows. lib/og/cards.ts fills one for each page; lib/og/draw.tsx paints it. */

export interface BoardRow {
  label: string;
  /** Price or count at the end of the line. */
  value?: string;
  /** Tier letter of a ranking. */
  mark?: string;
}

export type Visual =
  /** A painted cutout: an image of /public. */
  | { type: 'cutout'; image: string }
  /** A real photo on a plate; the painted `fallback` takes its place when it cannot be read. */
  | { type: 'photo'; url: string; logo?: string | null; fallback: string }
  /** An enamel board of lines, with a painted cutout leaning on its corner. */
  | { type: 'board'; heading: string; rows: BoardRow[]; image: string };

export interface Card {
  /** What the page answers, above the title: "Dónde comer". */
  lead?: string;
  title: string;
  /** Where, or what else is there, under the title. */
  detail?: string;
  /** The one number of the page, on a price tag. */
  figure?: { value: string; label: string };
  /** Google Maps' score. */
  rating?: string;
  visual: Visual;
}
