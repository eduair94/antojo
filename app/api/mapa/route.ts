import { NextResponse, type NextRequest } from 'next/server';
import { parseMapState } from '@/lib/map';
import { mapPins } from '@/lib/map-data';

/**
 * GET /api/mapa?q=milanesa&lat=-34.9&lng=-56.16&radio=3 → the map's pins for
 * that dish and circle (same parameters as the /mapa page). The map calls it
 * when the visitor searches again without leaving the page.
 */
export async function GET(request: NextRequest) {
  const state = parseMapState(Object.fromEntries(request.nextUrl.searchParams));
  const result = await mapPins(state);
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: 502 });
  return NextResponse.json(result.value, { headers: { 'Cache-Control': 'public, s-maxage=600, stale-while-revalidate=1200' } });
}
