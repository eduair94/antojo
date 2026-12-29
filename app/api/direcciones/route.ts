import { NextResponse, type NextRequest } from 'next/server';
import { inUruguay } from '@/lib/addresses';
import { placeAt, searchPlaces } from '@/lib/geocode';
import { allZones, zoneLabel } from '@/lib/location';
import { areaNamed } from '@/lib/street-search';

const SLOW = 'El buscador de calles está tardando.';

/**
 * GET /api/direcciones?direccion=bulevar artigas 1454  → places that match, in Uruguay
 *   (none found: `near`, the barrio or city the line names, to mark the address on a map there; the
 *   services did not answer: `error` too, with a 200, because Cloudflare puts its own page in place of a 502)
 *   `direccion` and not `q`: lib/tracking-url.ts drops it from what error reports keep, as it does with the point
 * GET /api/direcciones?lat=-34.9&lng=-56.16    → the street at that point
 * Answers are cached (here and at the CDN) so repeated queries do not reach the address services.
 */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const headers = { 'Cache-Control': 'public, s-maxage=604800, stale-while-revalidate=86400' };
  try {
    // `q` is what a tab opened before 2026-12-29 still sends.
    const q = (params.get('direccion') ?? params.get('q'))?.trim().replace(/\s+/g, ' ');
    if (q !== undefined) {
      if (q.length < 3 || q.length > 120) return NextResponse.json({ error: 'Escribí calle y número.' }, { status: 400 });
      const zones = await allZones();
      const area = areaNamed(q, zones);
      const near = area ? { name: zoneLabel(area), lat: area.lat, lng: area.lng } : undefined;
      try {
        const { places, complete } = await searchPlaces(
          q,
          zones.filter((zone) => zone.kind === 'city').map((zone) => zone.name),
        );
        // One service was down: these places are good, but the next visitor may get a better answer.
        return NextResponse.json(places.length > 0 ? { items: places } : { items: places, near }, { headers: complete ? headers : { 'Cache-Control': 'no-store' } });
      } catch {
        return NextResponse.json({ items: [], error: SLOW, near }, { headers: { 'Cache-Control': 'no-store' } });
      }
    }
    const lat = Number(params.get('lat'));
    const lng = Number(params.get('lng'));
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || !inUruguay(lat, lng)) return NextResponse.json({ error: 'Ese punto no está en Uruguay.' }, { status: 400 });
    const place = await placeAt(lat, lng);
    return NextResponse.json({ items: place ? [place] : [] }, { headers });
  } catch {
    return NextResponse.json({ error: SLOW }, { status: 502 });
  }
}
