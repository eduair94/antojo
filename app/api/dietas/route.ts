import { NextResponse, type NextRequest } from 'next/server';
import { inUruguay } from '@/lib/addresses';
import { dietMenus, dietShortlist } from '@/lib/diet-places';
import { dietPlaceLists } from '@/lib/diet-reads';
import { clientIp, createRateLimiter } from '@/lib/rate-limit';
import { aptoOf, manyOf } from '@/lib/search';
import { DIETS } from '@/lib/taxonomy/schema';
import type { DietPlacesAnswer } from '@/lib/use-diet-places';

/** One request each time a visitor changes the diets of a dish's list. */
const limiter = createRateLimiter({ limit: 40, windowMs: 60_000 });
/** Two rows of three cards. */
const SHOWN = 6;
/** About 1 km: enough to say which places are nearest. */
const rounded = (value: string | null) => Number(Number(value || NaN).toFixed(2));

/**
 * GET /api/dietas?dieta=vegetariano,sin-tacc&lat=-34.91&lng=-56.15 → where a
 * menu states each diet (the ids of its places) and the nearest
 * places that have them all (without a point, those with most to choose from;
 * with `apto=1`, only those fit for people with coeliac disease).
 * A dish's list by diet uses it, since most of its lines only say "Preguntar".
 * One read for everybody, kept half an hour (lib/diet-reads.ts).
 */
export async function GET(request: NextRequest) {
  if (!limiter.take(clientIp(request.headers))) {
    return NextResponse.json({ error: 'Demasiadas búsquedas seguidas. Esperá un minuto y probá de nuevo.' }, { status: 429, headers: { 'Retry-After': '60' } });
  }
  const params = request.nextUrl.searchParams;
  const diets = manyOf(params.getAll('dieta'), DIETS);
  if (diets.length === 0) return NextResponse.json({ error: 'No conocemos esa dieta.' }, { status: 400 });
  const apto = aptoOf(diets, params.get('apto'));
  const point = { lat: rounded(params.get('lat')), lng: rounded(params.get('lng')) };
  const lists = await dietPlaceLists();
  if (!lists.ok) return NextResponse.json({ error: lists.error }, { status: 502 });
  const answer: DietPlacesAnswer = {
    diets,
    apto,
    menus: dietMenus(lists.value),
    places: dietShortlist(lists.value, { dieta: diets, apto }, inUruguay(point.lat, point.lng) ? point : null, SHOWN),
  };
  return NextResponse.json(answer, { headers: { 'Cache-Control': 'public, s-maxage=1800, stale-while-revalidate=3600' } });
}
