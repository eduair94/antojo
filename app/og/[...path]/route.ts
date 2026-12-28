import { cardFor, homeCard, isSharedTop } from '@/lib/og/cards';
import { drawCard } from '@/lib/og/draw';
import { cardSegments } from '@/lib/og/path';
import { limitConcurrency } from '@/lib/limit';
import { clientIp } from '@/lib/rate-limit';

/**
 * Share cards: /og/<path of the page>.jpg (lib/og/path.ts). Drawn on request
 * and kept by Cloudflare for a day (it caches .jpg by its headers), so the
 * thousands of pages need no files. The numbers on a card are as old as that.
 */

const DAY = 86_400;
/** A top a visitor shared can be taken back: with the five minutes its text may last (lib/shared-tops.ts), its picture is gone in ten at worst. */
const SHARED_TOP = 300;
/** A card takes about a quarter of a second of processor: crawlers wait their turn, pages do not. */
const inTurn = limitConcurrency(2);
/** The last cards drawn, for the several networks that ask for the same one and for addresses with odd parameters. */
const drawn = new Map<string, { at: number; image: Buffer }>();
const KEPT = 150;

/** `again`: how long a cache may still show it while it asks for a new one. */
function jpeg(image: Buffer, seconds: number, again = seconds): Response {
  return new Response(new Uint8Array(image), {
    headers: {
      'content-type': 'image/jpeg',
      'content-length': String(image.length),
      'cache-control': `public, max-age=${seconds}, s-maxage=${seconds}, stale-while-revalidate=${again}`,
    },
  });
}

export async function GET(request: Request, { params }: { params: Promise<{ path: string[] }> }): Promise<Response> {
  const segments = cardSegments((await params).path);
  if (!segments) return new Response('Not found', { status: 404 });
  const key = segments.join('/');
  const known = drawn.get(key);
  const shared = isSharedTop(segments);
  const keep = shared ? SHARED_TOP : DAY;
  const age = known ? Math.floor((Date.now() - known.at) / 1000) : Infinity;
  // What is left, not another five minutes: once taken back, the caches must not add up.
  if (known && age < keep) return shared ? jpeg(known.image, keep - age, 0) : jpeg(known.image, keep);

  try {
    const card = await cardFor(segments, clientIp(request.headers));
    if (!card) return new Response('Not found', { status: 404 });
    const image = await inTurn(() => drawCard(card));
    drawn.delete(key);
    drawn.set(key, { at: Date.now(), image });
    if (drawn.size > KEPT) drawn.delete(drawn.keys().next().value!);
    return jpeg(image, keep, shared ? 0 : keep);
  } catch (error) {
    // The catalog did not answer: the site's own card, for a minute, beats a link without a picture.
    console.error(`[og] ${key}:`, error instanceof Error ? error.message : error);
    return jpeg(await inTurn(async () => drawCard(await homeCard())), 60);
  }
}
