import 'server-only';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ImageResponse } from 'next/og';
import sharp, { type OverlayOptions } from 'sharp';
import { thumbnail } from '../format';
import { SITE_HOST } from '../site';
import type { Card, Visual } from './card';
import { CARD_HEIGHT, CARD_WIDTH } from './path';
import { TITLE_LINE_HEIGHT, clip, drawable, textHeight, titleSize } from './text';

/**
 * Paints a share card (lib/og/card.ts) as a JPEG. sharp puts the pictures
 * together (the market hall, the painted dish or the photo on its plate) and
 * the words go on top as one transparent layer from next/og: photos never pass
 * through the text renderer, which reads no WebP, and a JPEG stays under the
 * 300 KB WhatsApp asks for, where a PNG of the same card is over a megabyte.
 */

/** The theme of app/globals.css, in the hex this renderer reads. */
const COLOR = { cream: '#fbf6ec', ink: '#33231a', gilt: '#efc463', ember: '#97281a', emberDeep: '#7c2114', line: '#e3d5bd', green: '#22382c', soft: '#e9e1d0' };

const MARGIN = 60;
/** The words' column. */
const COLUMN = 560;
const TOP = 52;
const BOTTOM = 48;
const LEAD = { size: 38, lineHeight: 1.1, gap: 10 };
const DETAIL = { size: 34, lineHeight: 1.15, gap: 18 };
/** What the rows of fixed height take, with their margins. */
const RATING_HEIGHT = 56;
const FIGURE_HEIGHT = 118;
const ADDRESS_HEIGHT = 48;
/** Air between the words above and what stands at the bottom. */
const AIR = 16;
/** The plate a photo is served on. */
const PLATE = { size: 540, rim: 18, x: 632, y: 45 };
const LOGO = 132;
const BOARD = { x: 660, y: 56, width: 484 };
/** Letters of a row's label that fit beside its value on one line: "desde $1.645" leaves less than "$980". */
const labelRoom = (value: string | undefined): number => (value ? Math.min(23, 29 - value.length) : 26);

const root = process.cwd();
const asset = (name: string) => readFile(join(root, 'assets', 'og', name));

let kit: Promise<{ hall: Buffer; fonts: { name: string; data: Buffer; weight: 400 | 500 | 700 | 800; style: 'normal' }[] }> | null = null;

/** The backdrop and the fonts, read once per process. */
function loadKit() {
  kit ??= (async () => {
    const [hall, swash, medium, bold, extra] = await Promise.all(
      ['hall.jpg', 'BerkshireSwash-Regular.ttf', 'AlegreyaSans-Medium.ttf', 'AlegreyaSans-Bold.ttf', 'AlegreyaSans-ExtraBold.ttf'].map(asset),
    );
    return {
      hall,
      fonts: [
        { name: 'Swash', data: swash, weight: 400 as const, style: 'normal' as const },
        { name: 'Sans', data: medium, weight: 500 as const, style: 'normal' as const },
        { name: 'Sans', data: bold, weight: 700 as const, style: 'normal' as const },
        { name: 'Sans', data: extra, weight: 800 as const, style: 'normal' as const },
      ],
    };
  })().catch((error) => {
    kit = null;
    throw error;
  });
  return kit;
}

/* ---------- Pictures ---------- */

const PHOTO_TIMEOUT_MS = 4000;
const PHOTO_MAX_BYTES = 6_000_000;

/** A photo of a menu or a logo, at the size it is drawn; null when it cannot be read in time. */
async function fetchPicture(url: string, pixels: number): Promise<Buffer | null> {
  if (!url.startsWith('https://')) return null;
  try {
    const response = await fetch(thumbnail(url, Math.ceil(pixels / 2)), { signal: AbortSignal.timeout(PHOTO_TIMEOUT_MS), cache: 'no-store' });
    if (!response.ok || Number(response.headers.get('content-length') ?? 0) > PHOTO_MAX_BYTES) return null;
    const body = Buffer.from(await response.arrayBuffer());
    return body.length > 0 && body.length <= PHOTO_MAX_BYTES ? body : null;
  } catch {
    return null;
  }
}

/** A picture cut to a circle. Null when the bytes are not an image. */
async function disc(picture: Buffer, size: number, background: string): Promise<Buffer | null> {
  const mask = Buffer.from(`<svg width="${size}" height="${size}"><circle cx="${size / 2}" cy="${size / 2}" r="${size / 2}"/></svg>`);
  try {
    // Two passes: sharp would otherwise flatten after cutting the circle out.
    const square = await sharp(picture).rotate().resize(size, size, { fit: 'cover' }).flatten({ background }).toBuffer();
    return await sharp(square)
      .ensureAlpha()
      .composite([{ input: mask, blend: 'dest-in' }])
      .png()
      .toBuffer();
  } catch {
    return null;
  }
}

/** The white enamel plate, with its shadow; the photo goes in the middle. */
function plateSvg(size: number, rim: number): Buffer {
  const box = size + 60;
  const center = box / 2;
  return Buffer.from(`<svg width="${box}" height="${box}" xmlns="http://www.w3.org/2000/svg">
    <defs><filter id="s" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="9"/></filter></defs>
    <circle cx="${center + 6}" cy="${center + 12}" r="${size / 2}" fill="#000" opacity="0.55" filter="url(#s)"/>
    <circle cx="${center}" cy="${center}" r="${size / 2}" fill="${COLOR.soft}"/>
    <circle cx="${center}" cy="${center}" r="${size / 2 - 4}" fill="${COLOR.cream}"/>
    <circle cx="${center}" cy="${center}" r="${size / 2 - rim + 3}" fill="${COLOR.gilt}"/>
  </svg>`);
}

async function plated(picture: Buffer, size: number, rim: number, x: number, y: number, background: string): Promise<OverlayOptions[] | null> {
  const inside = await disc(picture, size - rim * 2, background);
  return (
    inside && [
      { input: plateSvg(size, rim), left: x - 30, top: y - 30 },
      { input: inside, left: x + rim, top: y + rim },
    ]
  );
}

/** A painted cutout of /public, without its empty margins, inside a box and centered in it. */
async function cutout(image: string, box: { x: number; y: number; width: number; height: number }): Promise<OverlayOptions> {
  const { data, info } = await sharp(join(root, 'public', image))
    .trim()
    .resize(box.width, box.height, { fit: 'inside' })
    .png()
    .toBuffer({ resolveWithObject: true });
  return { input: data, left: Math.round(box.x + (box.width - info.width) / 2), top: Math.round(box.y + (box.height - info.height) / 2) };
}

const WHOLE = { x: 612, y: 40, width: 570, height: 550 };

/** What goes under the words, and what goes over them (a dish leaning on the board). */
async function pictures(visual: Visual): Promise<{ under: OverlayOptions[]; over: OverlayOptions[] }> {
  if (visual.type === 'cutout') return { under: [await cutout(visual.image, WHOLE)], over: [] };
  if (visual.type === 'board') return { under: [], over: [await cutout(visual.image, { x: 800, y: 398, width: 370, height: 218 })] };
  const [photo, logo] = await Promise.all([fetchPicture(visual.url, PLATE.size), visual.logo ? fetchPicture(visual.logo, LOGO) : null]);
  const plate = photo && (await plated(photo, PLATE.size, PLATE.rim, PLATE.x, PLATE.y, COLOR.cream));
  if (!plate) return { under: [await cutout(visual.fallback, WHOLE)], over: [] };
  const badge = logo && (await plated(logo, LOGO, 6, PLATE.x + PLATE.size - LOGO - 8, PLATE.y + PLATE.size - LOGO + 6, '#ffffff'));
  return { under: [...plate, ...(badge ?? [])], over: [] };
}

/* ---------- Words ---------- */

function Star() {
  return (
    <svg width="34" height="34" viewBox="0 0 24 24">
      <path fill={COLOR.gilt} d="M12 1.8l3.1 6.4 7 1-5.1 4.9 1.2 7L12 17.8 5.8 21.1l1.2-7L1.9 9.2l7-1z" />
    </svg>
  );
}

const MARKS: Record<string, string> = { S: COLOR.ember, A: '#b5651d', B: COLOR.green, C: '#6b5a4a' };

function Board({ visual }: { visual: Extract<Visual, { type: 'board' }> }) {
  return (
    <div
      style={{
        position: 'absolute',
        left: BOARD.x,
        top: BOARD.y,
        width: BOARD.width,
        display: 'flex',
        flexDirection: 'column',
        padding: '18px 28px 22px',
        background: COLOR.cream,
        border: `5px solid ${COLOR.gilt}`,
        borderRadius: 18,
        boxShadow: '6px 12px 28px rgba(0,0,0,0.55)',
      }}
    >
      <div style={{ display: 'flex', fontFamily: 'Swash', fontSize: 38, color: COLOR.green, marginBottom: 6 }}>{visual.heading}</div>
      {visual.rows.map((row, index) => (
        <div key={index} style={{ display: 'flex', alignItems: 'center', height: 62, borderTop: `2px solid ${COLOR.line}`, color: COLOR.ink, fontSize: 31, fontWeight: 700 }}>
          {row.mark ? (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                width: 42,
                height: 42,
                marginRight: 16,
                borderRadius: 8,
                background: MARKS[row.mark] ?? COLOR.green,
                color: COLOR.cream,
                fontWeight: 800,
              }}
            >
              {row.mark}
            </div>
          ) : null}
          <div style={{ display: 'flex', flexGrow: 1 }}>{clip(drawable(row.label), labelRoom(row.value))}</div>
          {row.value ? <div style={{ display: 'flex', flexShrink: 0, whiteSpace: 'nowrap', fontWeight: 800, color: COLOR.ember }}>{row.value}</div> : null}
        </div>
      ))}
    </div>
  );
}

/** What the other words leave to the title: a long address or a rating makes it smaller, never the bottom row lower. */
function roomForTitle(card: Card, detail: string): number {
  return (
    CARD_HEIGHT -
    TOP -
    BOTTOM -
    AIR -
    ADDRESS_HEIGHT -
    (card.lead ? LEAD.size * LEAD.lineHeight + LEAD.gap : 0) -
    (detail ? textHeight(detail, DETAIL.size, COLUMN, DETAIL.lineHeight) + DETAIL.gap : 0) -
    (card.rating ? RATING_HEIGHT : 0) -
    (card.figure ? FIGURE_HEIGHT : 0)
  );
}

function Words({ card }: { card: Card }) {
  const title = clip(drawable(card.title), 62) || 'Antojo';
  const detail = clip(drawable(card.detail ?? ''), 72);
  const size = titleSize(title, COLUMN, roomForTitle(card, detail));
  const isHome = title === 'Antojo';
  return (
    <div style={{ width: '100%', height: '100%', display: 'flex', position: 'relative', fontFamily: 'Sans', fontWeight: 500, color: COLOR.cream }}>
      {card.visual.type === 'board' ? <Board visual={card.visual} /> : null}
      <div style={{ position: 'absolute', left: MARGIN, top: TOP, bottom: BOTTOM, width: COLUMN, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          {card.lead ? <div style={{ display: 'flex', fontSize: LEAD.size, lineHeight: LEAD.lineHeight, marginBottom: LEAD.gap }}>{clip(drawable(card.lead), 36)}</div> : null}
          <div
            style={{
              display: 'flex',
              fontFamily: 'Swash',
              fontWeight: 400,
              fontSize: size,
              lineHeight: TITLE_LINE_HEIGHT,
              color: COLOR.gilt,
              textShadow: `${Math.ceil(size / 26)}px ${Math.ceil(size / 26)}px 0 ${COLOR.emberDeep}`,
            }}
          >
            {title}
          </div>
          {detail ? <div style={{ display: 'flex', fontSize: DETAIL.size, lineHeight: DETAIL.lineHeight, marginTop: DETAIL.gap }}>{detail}</div> : null}
          {card.rating ? (
            <div style={{ display: 'flex', alignItems: 'center', fontSize: 34, fontWeight: 700, marginTop: 14 }}>
              <Star />
              <div style={{ display: 'flex', marginLeft: 10 }}>{`${card.rating} en Google Maps`}</div>
            </div>
          ) : null}
        </div>
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          {card.figure ? (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                alignSelf: 'flex-start',
                padding: '4px 24px 6px',
                marginBottom: 26,
                background: COLOR.cream,
                border: `4px solid ${COLOR.gilt}`,
                borderRadius: 14,
                color: COLOR.ink,
              }}
            >
              <div style={{ display: 'flex', fontSize: 62, fontWeight: 800, lineHeight: 1.1, color: COLOR.ember }}>{card.figure.value}</div>
              <div style={{ display: 'flex', fontSize: 32, fontWeight: 700, marginLeft: 16 }}>{card.figure.label}</div>
            </div>
          ) : null}
          <div style={{ display: 'flex', alignItems: 'baseline' }}>
            {isHome ? null : <div style={{ display: 'flex', fontFamily: 'Swash', fontWeight: 400, fontSize: 40, color: COLOR.gilt, marginRight: 18 }}>Antojo</div>}
            <div style={{ display: 'flex', fontSize: 27, color: COLOR.soft }}>{SITE_HOST}</div>
          </div>
        </div>
      </div>
    </div>
  );
}

export async function drawCard(card: Card): Promise<Buffer> {
  const { hall, fonts } = await loadKit();
  const [{ under, over }, words] = await Promise.all([
    pictures(card.visual),
    new ImageResponse(<Words card={card} />, { width: CARD_WIDTH, height: CARD_HEIGHT, fonts }).arrayBuffer(),
  ]);
  return sharp(hall)
    .composite([...under, { input: Buffer.from(words), left: 0, top: 0 }, ...over])
    .jpeg({ quality: 82, mozjpeg: true })
    .toBuffer();
}
