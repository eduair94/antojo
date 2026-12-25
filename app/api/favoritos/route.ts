import { NextResponse, type NextRequest } from 'next/server';
import { REFRESH_BATCH } from '@/lib/favorites';
import { favoriteUpdates } from '@/lib/favorites-data';
import { clientIp, createRateLimiter } from '@/lib/rate-limit';

/** A full list is five batches, and the page asks once: past this it shows what was saved. */
const limiter = createRateLimiter({ limit: 10, windowMs: 60_000 });

/**
 * POST { items: [{ id, name }] } → { updates: { id: { price?, seenAt?, order } } }
 * for at most REFRESH_BATCH favorites. Who asks is not known nor kept.
 */
export async function POST(request: NextRequest) {
  if (!limiter.take(clientIp(request.headers))) return NextResponse.json({ error: 'Demasiados pedidos seguidos.' }, { status: 429, headers: { 'Retry-After': '60' } });
  const body = (await request.json().catch(() => null)) as { items?: unknown } | null;
  const items = body?.items;
  if (!Array.isArray(items) || items.length === 0 || items.length > REFRESH_BATCH) {
    return NextResponse.json({ error: `Mandá entre 1 y ${REFRESH_BATCH} favoritos.` }, { status: 400 });
  }
  return NextResponse.json({ updates: await favoriteUpdates(items.map((item) => ({ id: item?.id, name: item?.name }))) }, { headers: { 'Cache-Control': 'no-store' } });
}
