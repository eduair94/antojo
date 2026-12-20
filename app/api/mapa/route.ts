import { NextResponse, type NextRequest } from 'next/server';
import { parseMapState } from '@/lib/map';
import { mapPins } from '@/lib/map-data';
import { clientIp, createRateLimiter } from '@/lib/rate-limit';

/** Each search is up to five catalog reads; a person moving the map searches a few times a minute. */
const limiter = createRateLimiter({ limit: 30, windowMs: 60_000 });

/**
 * GET /api/mapa?q=milanesa&lat=-34.9&lng=-56.16&radio=3 → the map's pins for
 * that dish and circle (same parameters as the /mapa page). The map calls it
 * when the visitor searches again without leaving the page.
 */
export async function GET(request: NextRequest) {
  if (!limiter.take(clientIp(request.headers))) {
    return NextResponse.json({ error: 'Demasiadas búsquedas seguidas. Esperá un minuto y probá de nuevo.' }, { status: 429, headers: { 'Retry-After': '60' } });
  }
  const state = parseMapState(Object.fromEntries(request.nextUrl.searchParams));
  const result = await mapPins(state);
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: 502 });
  return NextResponse.json(result.value, { headers: { 'Cache-Control': 'public, s-maxage=600, stale-while-revalidate=1200' } });
}
