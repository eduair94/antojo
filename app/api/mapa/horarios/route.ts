import { NextResponse, type NextRequest } from 'next/server';
import { HOURS_BATCH, mapHours } from '@/lib/map-data';

const ID = /^(app|carta):\d{1,20}$/;

/**
 * GET /api/mapa/horarios?ids=app:641694,carta:123 → { hours: { id: week spans | null } }
 * for at most HOURS_BATCH pins. The map asks only while "Abierto ahora" is on
 * and works out open or closed in the browser, on Uruguay's clock.
 */
export async function GET(request: NextRequest) {
  const ids = [...new Set((request.nextUrl.searchParams.get('ids') ?? '').split(','))].filter((id) => ID.test(id));
  if (ids.length === 0 || ids.length > HOURS_BATCH) return NextResponse.json({ error: `Pedí entre 1 y ${HOURS_BATCH} lugares.` }, { status: 400 });
  return NextResponse.json({ hours: await mapHours(ids) }, { headers: { 'Cache-Control': 'public, s-maxage=1800, stale-while-revalidate=3600' } });
}
