import { NextResponse, type NextRequest } from 'next/server';
import { inUruguay } from '@/lib/addresses';
import { nearRows } from '@/lib/data';
import { getDish, getDrink } from '@/lib/dish';
import { clientIp, createRateLimiter } from '@/lib/rate-limit';

/** One request per dish page opened with an address; each is a few catalog reads. */
const limiter = createRateLimiter({ limit: 30, windowMs: 60_000 });

/**
 * GET /api/cerca?plato=milanesa&lat=-34.913&lng=-56.150 → { rows } of the
 * dish or drink around that point (lib/data.ts `nearRows`), for the list of a
 * dish page. The browser rounds the point to about 100 m and measures the
 * distances itself.
 */
export async function GET(request: NextRequest) {
  if (!limiter.take(clientIp(request.headers))) {
    return NextResponse.json({ error: 'Demasiadas búsquedas seguidas. Esperá un minuto y probá de nuevo.' }, { status: 429, headers: { 'Retry-After': '60' } });
  }
  const params = request.nextUrl.searchParams;
  const slug = params.get('plato') ?? '';
  const dish = getDish(slug) ?? getDrink(slug);
  const lat = Number(params.get('lat') || NaN);
  const lng = Number(params.get('lng') || NaN);
  if (!dish) return NextResponse.json({ error: 'No conocemos ese plato.' }, { status: 404 });
  if (!inUruguay(lat, lng)) return NextResponse.json({ error: 'Ese punto no está en Uruguay.' }, { status: 400 });
  const rows = await nearRows(dish, { lat, lng });
  if (!rows.ok) return NextResponse.json({ error: rows.error }, { status: 502 });
  return NextResponse.json({ rows: rows.value }, { headers: { 'Cache-Control': 'public, s-maxage=600, stale-while-revalidate=1200' } });
}
