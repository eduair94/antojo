import { NextResponse, type NextRequest } from 'next/server';
import { searchPlaces } from '@/lib/catalog';
import { cityName } from '@/lib/format';
import { toPick, type TopPick } from '@/lib/own-tops';
import { placePath } from '@/lib/places';
import { clientIp, createRateLimiter } from '@/lib/rate-limit';
import { searchWords } from '@/lib/text';

/** One request each time somebody stops typing. */
const limiter = createRateLimiter({ limit: 40, windowMs: 60_000 });
const SHOWN = 8;

/** GET /api/lugares?q=bar tito → { items } places by name, as entries of a visitor's own top (components/my-tops/pick-search.tsx). */
export async function GET(request: NextRequest) {
  if (!limiter.take(clientIp(request.headers))) {
    return NextResponse.json({ error: 'Demasiadas búsquedas seguidas. Esperá un minuto y probá de nuevo.' }, { status: 429, headers: { 'Retry-After': '60' } });
  }
  const typed = request.nextUrl.searchParams.get('q')?.trim().replace(/\s+/g, ' ') ?? '';
  const q = typed.length <= 80 ? searchWords(typed) : undefined;
  if (!q || q.length < 3) return NextResponse.json({ error: 'Escribí el nombre del local.' }, { status: 400 });
  try {
    const { items } = await searchPlaces({ q, limit: SHOWN });
    const picks = items.flatMap((place): TopPick[] => {
      const pick = toPick({
        name: place.name,
        // A place on the delivery app has its page there, as everywhere on the site.
        href: place.vendorIds?.[0] ? `/local/${place.vendorIds[0]}` : placePath(place),
        detail: [place.street, place.cityName ?? cityName(place.city)].filter(Boolean).join(', '),
        image: place.logo,
      });
      return pick ? [pick] : [];
    });
    return NextResponse.json({ items: picks }, { headers: { 'Cache-Control': 'public, s-maxage=86400, stale-while-revalidate=86400' } });
  } catch {
    return NextResponse.json({ error: 'No pudimos buscar lugares ahora. Probá de nuevo en un momento.' }, { status: 502 });
  }
}
