import { NextResponse, type NextRequest } from 'next/server';
import { rareDishes } from '@/lib/dish';
import { parseRareQuery, rareBatch } from '@/lib/rare-rail';

/** More rare dishes for the home's row: GET /api/exoticos?semilla=…&desde=8 (lib/rare-rail.ts). The dishes come from the index, so it asks the catalog nothing. */
export const dynamic = 'force-dynamic';

export function GET(request: NextRequest) {
  const query = parseRareQuery(request.nextUrl.searchParams);
  if (!query) return NextResponse.json({ error: 'Consulta inválida' }, { status: 400 });
  // Every visitor of the same half hour asks for the same batches.
  return NextResponse.json(rareBatch(rareDishes(), query.seed, query.from), { headers: { 'cache-control': 'public, max-age=1800' } });
}
