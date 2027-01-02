import { NextResponse } from 'next/server';
import { packBoard } from '@/lib/card-places';
import { cardPlaces } from '@/lib/card-places-data';

export const dynamic = 'force-dynamic';

/**
 * GET → every place to eat with a card discount (`CardBoard`), the same for
 * everybody: /descuentos-con-tarjeta picks the visitor's in their browser, so
 * nobody is told which cards they have. Served from memory.
 */
export async function GET() {
  const places = await cardPlaces();
  if (!places) return NextResponse.json({ error: 'No pudimos leer los descuentos.' }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  return NextResponse.json(packBoard(places), { headers: { 'Cache-Control': 'public, max-age=600, s-maxage=1800, stale-while-revalidate=3600' } });
}
