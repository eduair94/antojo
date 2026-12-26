import { NextResponse, type NextRequest } from 'next/server';
import { inUruguay } from '@/lib/addresses';
import { placeAt, searchPlaces } from '@/lib/geocode';
import { allZones } from '@/lib/location';

/**
 * GET /api/direcciones?q=bulevar artigas 1454  → places that match, in Uruguay
 * GET /api/direcciones?lat=-34.9&lng=-56.16    → the street at that point
 * Answers are cached (here and at the CDN) so repeated queries do not reach the address services.
 */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const headers = { 'Cache-Control': 'public, s-maxage=604800, stale-while-revalidate=86400' };
  try {
    const q = params.get('q')?.trim().replace(/\s+/g, ' ');
    if (q !== undefined) {
      if (q.length < 3 || q.length > 120) return NextResponse.json({ error: 'Escribí calle y número.' }, { status: 400 });
      const cities = (await allZones()).filter((zone) => zone.kind === 'city').map((zone) => zone.name);
      const { places, complete } = await searchPlaces(q, cities);
      // One service was down: these places are good, but the next visitor may get a better answer.
      return NextResponse.json({ items: places }, { headers: complete ? headers : { 'Cache-Control': 'no-store' } });
    }
    const lat = Number(params.get('lat'));
    const lng = Number(params.get('lng'));
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || !inUruguay(lat, lng)) return NextResponse.json({ error: 'Ese punto no está en Uruguay.' }, { status: 400 });
    const place = await placeAt(lat, lng);
    return NextResponse.json({ items: place ? [place] : [] }, { headers });
  } catch {
    return NextResponse.json({ error: 'El buscador de calles está tardando. Probá de nuevo o escribí calle y número.' }, { status: 502 });
  }
}
