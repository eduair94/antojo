import { NextResponse, type NextRequest } from 'next/server';
import { dishesNamed, dishesOf, SearchesBusy } from '@/lib/card-dishes-data';
import { DISHES_BATCH } from '@/lib/card-places';
import { clientIp, clientNetwork, createRateLimiter } from '@/lib/rate-limit';
import { searchWords } from '@/lib/text';

/** Scrolling through every place of the country is 61 batches; a search not asked lately is 34 catalog requests (lib/card-dishes-data.ts runs few at once). */
const scrolls = createRateLimiter({ limit: 90, windowMs: 60_000 });
const searches = createRateLimiter({ limit: 12, windowMs: 60_000 });

const visitor = (request: NextRequest) => clientNetwork(clientIp(request.headers));
const tooMany = () => NextResponse.json({ error: 'Demasiados pedidos seguidos.' }, { status: 429, headers: { 'Retry-After': '60' } });
const failed = (error: unknown) => {
  if (error instanceof SearchesBusy)
    return NextResponse.json({ error: 'Hay muchas búsquedas a la vez.' }, { status: 503, headers: { 'Cache-Control': 'no-store', 'Retry-After': '10' } });
  console.error('[card-dishes]', error instanceof Error ? error.message : error);
  return NextResponse.json({ error: 'No pudimos leer los platos.' }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
};

/**
 * POST { ids } → the dishes of at most DISHES_BATCH places (`PackedRows`). In
 * the body, not in the URL: a list of places tells which cards somebody has,
 * and URLs end up in logs.
 */
export async function POST(request: NextRequest) {
  if (!scrolls.take(visitor(request))) return tooMany();
  const body = (await request.json().catch(() => null)) as { ids?: unknown } | null;
  const ids = body?.ids;
  if (!Array.isArray(ids) || ids.length === 0 || ids.length > DISHES_BATCH || !ids.every((id) => typeof id === 'string' && id.length <= 40)) {
    return NextResponse.json({ error: `Mandá entre 1 y ${DISHES_BATCH} lugares.` }, { status: 400 });
  }
  try {
    return NextResponse.json(await dishesOf(ids), { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return failed(error);
  }
}

/** GET ?q= → the dishes with those words at every place with a discount (`PackedRows`), the same for everybody. */
export async function GET(request: NextRequest) {
  const q = searchWords(request.nextUrl.searchParams.get('q') ?? undefined);
  if (!q) return NextResponse.json({ error: 'Escribí un plato.' }, { status: 400 });
  if (!searches.take(visitor(request))) return tooMany();
  try {
    return NextResponse.json(await dishesNamed(q), { headers: { 'Cache-Control': 'public, max-age=300, s-maxage=1800' } });
  } catch (error) {
    return failed(error);
  }
}
