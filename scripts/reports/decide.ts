import { CURATED } from '../../lib/dishes';
import { photoId, type PhotoInsight } from '../../lib/photo-insight';
import type { ReportOutcome, ReportRecord } from '../../lib/reports';
import { contextKey, labelOfLine, sameDish, sellerKey, type Lines } from '../../lib/taxonomy/line-labels';
import type { CategorySlug, Classification, DishEntry } from '../../lib/taxonomy/schema';
import { normalize, productKey, slugify } from '../../lib/text';
import { refOf, type DumpedProduct } from '../taxonomy/common';
import { REPORTED } from '../taxonomy/line-contexts';
import { dishSignature } from '../taxonomy/refine';

/**
 * What a report may change, and what has to prove it. Pure, tested in
 * tests/report-review.test.ts.
 *
 * Anybody can send a report, so its text proves nothing: it only says where to
 * look. Claude proposes (review.ts) and this file decides, against the menu:
 * - a line goes to another dish only with words of that line, or of the lines
 *   beside it, and only to a dish the index already has;
 * - a price is never written. One that cannot be right is held: the line
 *   stays out of comparisons until the menu says another (lines.json `held`);
 * - what a report corrected once is not turned round by another: a person looks.
 */

/** Lines of a dish read for a report on its page. */
export const LINES_PER_DISH = 20;
const NEIGHBOURS = 5;
/** A price this many times above or below the typical one of its dish is a mistake, not an offer. */
const ODD_PRICE = 4;
/** Places a dish needs for its typical price to say that. */
const PLACES_TO_COMPARE = 8;
const PROOF_MIN = 4;

export interface EvidenceLine {
  product: DumpedProduct;
  /** What the site says it is today. */
  label: Classification | undefined;
  /** Other lines of the same section of the same menu. */
  neighbours: string[];
  photo: PhotoInsight | undefined;
}

export interface Evidence {
  report: ReportRecord;
  lines: EvidenceLine[];
  /** The dish whose page it came from, or the one its line is under. */
  dish: DishEntry | undefined;
}

export interface Catalog {
  products: readonly DumpedProduct[];
  names: Record<string, Classification>;
  lines: Lines;
  photos: Record<string, PhotoInsight>;
  dishes: ReadonlyMap<string, DishEntry>;
}

/** What the site says a line is, with the corrections made so far. */
export const labelFor = ({ names, lines }: Catalog, product: DumpedProduct) => labelOfLine(lines, refOf(product)) ?? names[productKey(product.name)];

/** The lines a report is about, as the menus say them today. A dish's page: one for each way it is named, with its section. */
export function gather(report: ReportRecord, catalog: Catalog): Evidence {
  const { line } = report;
  let found: DumpedProduct[];
  if (line) {
    const key = productKey(line.name);
    const ofPlace = catalog.products.filter((product) => product.id === line.id || product.vendorId === line.seller);
    const exact = ofPlace.filter((product) => product.id === line.id && (product.vendorId === line.seller || product.ownMenu));
    // The catalog may give a line another id when it reads the menu again.
    found = (exact.length > 0 ? exact : ofPlace.filter((product) => product.vendorId === line.seller && productKey(product.name) === key)).slice(0, 1);
  } else {
    const contexts = new Map<string, DumpedProduct>();
    for (const product of catalog.products) {
      const dish = labelFor(catalog, product)?.dish;
      if (!dish) continue;
      const slug = slugify(dish);
      if (slug !== report.dish && catalog.dishes.get(slug)?.family !== report.dish) continue;
      const context = `${productKey(product.name)}|${normalize(product.section ?? '')}`;
      if (!contexts.has(context)) contexts.set(context, product);
    }
    found = [...contexts.values()].slice(0, LINES_PER_DISH);
  }
  const lines = found.map((product): EvidenceLine => {
    const id = product.image ? photoId(product.image) : null;
    return {
      product,
      label: labelFor(catalog, product),
      neighbours: product.section
        ? catalog.products
            .filter((other) => other.vendorId === product.vendorId && other.section === product.section && other.name !== product.name)
            .slice(0, NEIGHBOURS)
            .map(({ name }) => name)
        : [],
      photo: id ? catalog.photos[id] : undefined,
    };
  });
  const slug = report.dish ?? (lines[0]?.label?.dish ? slugify(lines[0].label.dish) : undefined);
  return { report, lines, dish: slug ? catalog.dishes.get(slug) : undefined };
}

/** What Claude proposes for one report. */
export interface Proposal {
  /** Lines that are another dish: their number, the dish, and the words of the menu that say so. */
  lineas: { n: number; plato: string; prueba: string }[];
  /** The category of the whole dish, when it is wrong. */
  categoria: CategorySlug | null;
  /** The description says something the lines deny. */
  descripcion: boolean;
  motivo: string;
}

export type Change =
  | { kind: 'label'; key: string; label: Classification }
  | { kind: 'hold'; key: string; price: number }
  | { kind: 'category'; slug: string; category: CategorySlug }
  | { kind: 'summary'; slug: string }
  | { kind: 'photo'; id: string };

export interface Decision {
  outcome: ReportOutcome;
  note: string;
  changes: Change[];
}

const CURATED_SLUGS = new Set(CURATED.map(({ slug }) => slug));

/** The dish of the index a name means, however it is written. */
function dishNamed(name: string, dishes: ReadonlyMap<string, DishEntry>): DishEntry | undefined {
  const exact = dishes.get(slugify(name));
  if (exact) return exact;
  const signature = dishSignature(name);
  return [...dishes.values()].find((dish) => dishSignature(dish.name) === signature);
}

const squeeze = (text: string) =>
  normalize(text)
    .replace(/[^a-z0-9ñ]+/g, ' ')
    .trim();

function isIn(proof: string, texts: readonly (string | null | undefined)[]): boolean {
  const words = squeeze(proof);
  return words.length >= PROOF_MIN && texts.some((text) => ` ${squeeze(text ?? '')} `.includes(` ${words} `));
}

/** True when the words are in the menu: the line itself, its photo or the lines beside it. */
const isInMenu = (proof: string, { product, neighbours, photo }: EvidenceLine) => isIn(proof, [product.name, product.section, product.description, photo?.seen, ...neighbours]);

/**
 * Which lines a correction reaches. One reported on a dish's page, proved by
 * the section, is true of every menu that files that name under that section;
 * any other is true of the line it was read on.
 */
const reachOf = (report: ReportRecord, { product }: EvidenceLine, proof: string) =>
  !report.line && product.section && isIn(proof, [product.section]) ? contextKey(refOf(product)) : sellerKey(refOf(product), product.vendorId);

/** A price that cannot be right, next to what the dish costs everywhere else. */
export function isOddPrice(price: number | null, dish: DishEntry | undefined): boolean {
  const numbers = dish?.whole ?? dish;
  if (price === null || !numbers?.median || numbers.vendors < PLACES_TO_COMPARE) return false;
  return price * ODD_PRICE < numbers.median || price > numbers.median * ODD_PRICE;
}

const keep = (outcome: ReportOutcome, note: string): Decision => ({ outcome, note, changes: [] });

/** `agreed`: a second look, which does not know of the report, gives the dish the proposed category (review.ts). `repeated`: another open report says the same of the same line. */
export function decide({ report, lines, dish }: Evidence, proposal: Proposal, catalog: Catalog, { agreed, repeated }: { agreed: boolean; repeated: boolean }): Decision {
  if (report.line && lines.length === 0) return keep('ya-no-esta', 'La carta ya no tiene ese producto.');
  const first = lines[0];
  const insist = (note: string): Decision => keep(repeated ? 'persona' : 'sin-cambios', repeated ? `${note} Hay más de un reporte igual.` : note);

  if (report.problem === 'precio' && first) {
    const { price } = first.product;
    if (price !== null && isOddPrice(price, dish)) {
      return {
        outcome: 'corregido',
        note: `La carta dice $ ${price}, fuera de lo que cuesta el plato. Se oculta hasta que cambie.`,
        changes: [{ kind: 'hold', key: sellerKey(refOf(first.product), first.product.vendorId), price }],
      };
    }
    return insist(`La carta publicada dice ${price === null ? 'que no tiene precio' : `$ ${price}`}.`);
  }
  if (report.problem === 'no-esta') return insist('La carta publicada todavía lo tiene.');
  if (report.problem === 'foto' && first) {
    const id = first.product.image ? photoId(first.product.image) : null;
    if (!id) return keep('sin-cambios', 'El producto no tiene foto.');
    if (first.photo && !first.photo.matches) return { outcome: 'corregido', note: `La foto muestra ${first.photo.seen}.`, changes: [{ kind: 'photo', id }] };
    return keep('persona', 'La revisión de fotos la dio por buena.');
  }

  let done = false;
  const changes: Change[] = [];
  const doubts: string[] = [];
  for (const { n, plato, prueba } of proposal.lineas) {
    const line = lines[n];
    if (!line) continue;
    const target = dishNamed(plato, catalog.dishes);
    if (!target) doubts.push(`«${plato}» no está en el índice.`);
    // Already so: an earlier run corrected it and stopped before it closed the report, or another report of this run asked the same.
    else if (sameDish(line.label?.dish ?? null, target.name)) done ||= line.label?.by === REPORTED;
    else if (line.label?.by === REPORTED) doubts.push(`Otro reporte ya cambió ${line.product.name}.`);
    else if (!isInMenu(prueba, line)) doubts.push(`La carta no dice «${prueba}».`);
    else {
      const { name, category, cuisine, rarity } = target;
      changes.push({ kind: 'label', key: reachOf(report, line, prueba), label: { dish: name, category, cuisine, rarity, by: REPORTED } });
    }
  }
  if (proposal.categoria && dish && proposal.categoria !== dish.category && changes.length === 0) {
    if (CURATED_SLUGS.has(dish.slug)) doubts.push('La categoría de este plato está escrita a mano.');
    else if (!agreed) doubts.push(`Una segunda lectura no confirma la categoría ${proposal.categoria}.`);
    else changes.push({ kind: 'category', slug: dish.slug, category: proposal.categoria });
  }
  // A dish that was in the wrong category was described as something else too.
  if (proposal.descripcion && dish?.summary && (report.problem === 'descripcion' || changes.some(({ kind }) => kind === 'category'))) {
    if (CURATED_SLUGS.has(dish.slug)) doubts.push('La descripción de este plato está escrita a mano.');
    else changes.push({ kind: 'summary', slug: dish.slug });
  }
  if (changes.length > 0) return { outcome: 'corregido', note: proposal.motivo, changes };
  if (done) return keep('corregido', 'Ya lo corrigió otro reporte.');
  if (doubts.length > 0) return keep('persona', doubts.join(' '));
  return report.problem === 'otro'
    ? keep('persona', proposal.motivo || 'El reporte no es sobre la clasificación.')
    : insist(proposal.motivo || 'La carta confirma lo que dice el sitio.');
}
