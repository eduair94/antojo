import { NextResponse, type NextRequest } from 'next/server';
import { HOURS_BATCH } from '@/lib/map';
import { mapHours } from '@/lib/map-data';
import { clientIp, createRateLimiter } from '@/lib/rate-limit';

const ID = /^(app|carta):\d{1,20}$/;
/** "Abierto ahora" sends five batches for a full map; a few maps a minute is plenty. */
const limiter = createRateLimiter({ limit: 30, windowMs: 60_000 });
/** Hours requests answered at once across all visitors (each is up to 30 catalog reads), so pages never queue behind them. */
const MAX_RUNNING = 4;
let running = 0;

/**
 * GET /api/mapa/horarios?ids=app:641694,carta:123 → { hours: { id: week spans | null } }
 * for at most HOURS_BATCH pins. The map asks only while "Abierto ahora" is on
 * (or for the one place chosen) and works out open or closed in the browser, on Uruguay's clock.
 */
export async function GET(request: NextRequest) {
  const ids = [...new Set((request.nextUrl.searchParams.get('ids') ?? '').split(','))].filter((id) => ID.test(id));
  if (ids.length === 0 || ids.length > HOURS_BATCH) return NextResponse.json({ error: `Pedí entre 1 y ${HOURS_BATCH} lugares.` }, { status: 400 });
  if (!limiter.take(clientIp(request.headers))) return NextResponse.json({ error: 'Demasiados pedidos seguidos.' }, { status: 429, headers: { 'Retry-After': '60' } });
  if (running >= MAX_RUNNING) return NextResponse.json({ error: 'Muchos pedidos a la vez; probá en un momento.' }, { status: 503, headers: { 'Retry-After': '5' } });
  running++;
  try {
    return NextResponse.json({ hours: await mapHours(ids) }, { headers: { 'Cache-Control': 'public, s-maxage=1800, stale-while-revalidate=3600' } });
  } finally {
    running--;
  }
}
