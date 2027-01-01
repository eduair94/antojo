import { NextResponse, type NextRequest } from 'next/server';
import { rareDishes } from '@/lib/dish';
import { isRecentSeed, parseRareQuery, rareBatch } from '@/lib/rare-rail';
import { clientIp, createRateLimiter } from '@/lib/rate-limit';

/** More rare dishes for the home's row: GET /api/exoticos?semilla=…&desde=8 (lib/rare-rail.ts). The dishes come from the index, so it asks the catalog nothing. */
export const dynamic = 'force-dynamic';

/** Nobody moves the row through 480 dishes in a minute. */
const limiter = createRateLimiter({ limit: 60, windowMs: 60_000 });

export function GET(request: NextRequest) {
  if (!limiter.take(clientIp(request.headers))) return NextResponse.json({ error: 'Demasiadas consultas seguidas.' }, { status: 429, headers: { 'Retry-After': '60' } });
  const query = parseRareQuery(request.nextUrl.searchParams);
  if (!query || !isRecentSeed(query.seed, Date.now())) return NextResponse.json({ error: 'Consulta inválida' }, { status: 400 });
  // Every visitor of the same half hour asks for the same batches.
  return NextResponse.json(rareBatch(rareDishes(), query.seed, query.from), { headers: { 'cache-control': 'public, max-age=1800' } });
}
