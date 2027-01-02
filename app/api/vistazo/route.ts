import { NextResponse, type NextRequest } from 'next/server';
import { getDish, getDrink } from '@/lib/dish';
import { dishPeek, dishPrices, placePeek, type PreviewAnswer } from '@/lib/preview-data';
import { clientIp, createRateLimiter } from '@/lib/rate-limit';

/** The deck asks for the card on top and the next ones: somebody quick goes through one a second. */
const limiter = createRateLimiter({ limit: 120, windowMs: 60_000 });
const HALF_HOUR = { 'Cache-Control': 'public, max-age=300, s-maxage=1800, stale-while-revalidate=3600' };

/** What a read failed for is shown and not kept: the next visitor asks again. */
const answer = ({ data, whole }: PreviewAnswer<unknown>) => NextResponse.json(data, { headers: whole ? HALF_HOUR : { 'Cache-Control': 'no-store' } });
const failed = (error: string, status: number, headers?: HeadersInit) => NextResponse.json({ error }, { status, headers });

/**
 * What the quick view adds to what the list already knows (lib/preview-data.ts):
 *
 * - `?plato=ramen`: its description and photos, from the index alone.
 * - `?plato=ramen&precios=1` (`&zona=pocitos`): its cheapest places, as its page reads them.
 * - `?lugar=<Google id>`: photos, some dishes and how to order.
 */
export async function GET(request: NextRequest) {
  if (!limiter.take(clientIp(request.headers))) return failed('Demasiadas consultas seguidas.', 429, { 'Retry-After': '60' });
  const params = request.nextUrl.searchParams;
  const slug = params.get('plato');
  const placeId = params.get('lugar');
  try {
    if (slug) {
      const dish = getDish(slug) ?? getDrink(slug);
      if (!dish) return failed('No conocemos ese plato.', 404);
      if (params.get('precios') !== '1') return NextResponse.json(dishPeek(dish), { headers: HALF_HOUR });
      const prices = await dishPrices(dish, params.get('zona') ?? undefined);
      return prices ? answer(prices) : failed('No conocemos ese lugar.', 404);
    }
    if (placeId && /^\d{1,20}$/.test(placeId)) {
      const peek = await placePeek(placeId);
      return peek ? answer(peek) : failed('No conocemos ese lugar.', 404);
    }
    return failed('Consulta inválida.', 400);
  } catch (error) {
    console.error('[vistazo]', slug ?? placeId, error instanceof Error ? error.message : error);
    return failed('No pudimos leer el catálogo en este momento.', 502);
  }
}
