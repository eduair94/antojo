import { NextResponse, type NextRequest } from 'next/server';
import { DELIVERY_RADIUS_KM, WIDE_RADIUS_KM, inUruguay } from '@/lib/addresses';
import { nearRows } from '@/lib/data';
import { getDish, getDrink } from '@/lib/dish';
import { clientIp, createRateLimiter } from '@/lib/rate-limit';

/** One request per dish page opened with an address; each is a few catalog reads. */
const limiter = createRateLimiter({ limit: 30, windowMs: 60_000 });
/** Searches answered at once across all visitors, so pages never queue behind them (each may ask the catalog for ten pages at once). */
const MAX_RUNNING = 3;
let running = 0;
/** About 100 m: enough for a 3 km circle, and neighbours share the cached answer. */
const rounded = (value: string | null) => Number(Number(value || NaN).toFixed(3));

/**
 * GET /api/cerca?plato=milanesa&lat=-34.913&lng=-56.150 → { rows, complete } of the
 * dish or drink around that point (lib/data.ts `nearRows`), for the list of a
 * dish page. The point is rounded to about 100 m in the browser and here; the browser
 * measures the distances itself. `radio=20` (WIDE_RADIUS_KM, the only other choice) looks further than places deliver.
 */
export async function GET(request: NextRequest) {
  if (!limiter.take(clientIp(request.headers))) {
    return NextResponse.json({ error: 'Demasiadas búsquedas seguidas. Esperá un minuto y probá de nuevo.' }, { status: 429, headers: { 'Retry-After': '60' } });
  }
  const params = request.nextUrl.searchParams;
  const slug = params.get('plato') ?? '';
  const dish = getDish(slug) ?? getDrink(slug);
  const lat = rounded(params.get('lat'));
  const lng = rounded(params.get('lng'));
  const radiusKm = params.get('radio') === String(WIDE_RADIUS_KM) ? WIDE_RADIUS_KM : DELIVERY_RADIUS_KM;
  if (!dish) return NextResponse.json({ error: 'No conocemos ese plato.' }, { status: 404 });
  if (!inUruguay(lat, lng)) return NextResponse.json({ error: 'Ese punto no está en Uruguay.' }, { status: 400 });
  if (running >= MAX_RUNNING) return NextResponse.json({ error: 'Muchas búsquedas a la vez; probá en un momento.' }, { status: 503, headers: { 'Retry-After': '5' } });
  running++;
  try {
    const near = await nearRows(dish, { lat, lng }, radiusKm);
    if (!near.ok) return NextResponse.json({ error: near.error }, { status: 502 });
    // Kitchens nobody could check stay out of "Apto celíacos": asked again in a minute.
    const unread = near.value.rows.some(({ kitchen }) => kitchen === 'unread');
    return NextResponse.json(near.value, { headers: { 'Cache-Control': unread ? 'public, s-maxage=60' : 'public, s-maxage=600, stale-while-revalidate=1200' } });
  } finally {
    running--;
  }
}
