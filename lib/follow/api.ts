import 'server-only';
import { clientIp, clientNetwork } from '../rate-limit';
import { RateWindow } from '../rate-window';
import type { Caller } from './id-token';
import { parseDevice } from './push';
import type { FollowService } from './server';
import { newsText, uyDay } from './news';
import { MAX_FOLLOWS, parseSubject } from './subject';
import { readUnsubscribe, UNSUBSCRIBE_PARAM, unsubscribePage } from './unsubscribe';
import type { FollowBookView } from './view';

/**
 * /api/seguir: what an account follows and how it is told. Every request
 * carries the visitor's Firebase token in `Authorization`, so no other site can
 * send one with their session, and everything about the person comes from that
 * token: notices only ever go to the address Google or the email link proved.
 * Names and links are looked up here, never taken from the request, so nobody
 * can put words of theirs in an email.
 */
export interface FollowApi {
  service: FollowService | null;
  limits: FollowLimits;
  /** Runs work after the answer is sent (next/server `after` in the route). */
  defer: (task: () => Promise<void>) => void;
  now?: () => number;
}

export interface FollowLimits {
  perIp: RateWindow;
  perPerson: RateWindow;
  /** New follows: each one may cost a reading of the catalog. */
  newADay: RateWindow;
  /** The same for one address, whatever accounts it makes. */
  newADayPerIp: RateWindow;
}

export const newFollowLimits = (): FollowLimits => ({
  perIp: new RateWindow(120, 60_000),
  perPerson: new RateWindow(60, 60_000),
  newADay: new RateWindow(100, 86_400_000),
  newADayPerIp: new RateWindow(500, 86_400_000),
});

/** The counters of this process: every route takes from the same ones. */
export const followLimits = newFollowLimits();

const MAX_BODY = 4_096;
const HEADERS = { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex', 'Referrer-Policy': 'no-referrer' };

const json = (body: object, status = 200, extra: Record<string, string> = {}) => Response.json(body, { status, headers: { ...HEADERS, ...extra } });
const problem = (error: string, status: number, extra?: Record<string, string>) => json({ error }, status, extra);

/** Who the limits per address count: a whole IPv6 network is one. */
const addressOf = (request: Request) => clientNetwork(clientIp(request.headers));

type Body = Record<string, unknown>;

/** Who asks and what, or the answer that refuses them. */
async function admit(request: Request, { service, limits, now = Date.now }: FollowApi): Promise<Response | { service: FollowService; caller: Caller; body: Body }> {
  if (!service) return problem('Los avisos no están disponibles en este momento.', 503);
  const busy = problem('Muchos pedidos seguidos. Probá de nuevo en un minuto.', 429, { 'Retry-After': '60' });
  if (!limits.perIp.take(addressOf(request), now())) return busy;
  const token = /^Bearer (\S+)$/.exec(request.headers.get('authorization') ?? '')?.[1];
  let caller: Caller | null;
  try {
    caller = token ? await service.verify(token) : null;
  } catch (error) {
    console.error('[avisos] could not check a session:', error instanceof Error ? error.message : error);
    return problem('No pudimos confirmar tu cuenta. Probá de nuevo en un rato.', 503);
  }
  if (!caller) return problem('Ingresá de nuevo a tu cuenta.', 401);
  if (!limits.perPerson.take(caller.uid, now())) return busy;
  if (request.method === 'GET') return { service, caller, body: {} };
  const raw = await request.text().catch(() => '');
  if (raw.length > MAX_BODY) return problem('Ese pedido es demasiado largo.', 413);
  try {
    const body: unknown = JSON.parse(raw);
    if (body && typeof body === 'object' && !Array.isArray(body)) return { service, caller, body: body as Body };
  } catch {
    // Said below.
  }
  return problem('No entendimos el pedido.', 400);
}

function view({ store, pushKey }: FollowService, { uid, email }: Caller): FollowBookView {
  const book = store.book(uid, email);
  return {
    email,
    mail: book.mail,
    paused: book.paused,
    devices: book.devices,
    pushKey,
    follows: book.follows.map(({ news, ...follow }) => ({ ...follow, news: news.map((entry) => ({ at: entry.at, text: newsText(entry.news, follow.kind) })) })),
  };
}

export async function handleFollows(request: Request, api: FollowApi): Promise<Response> {
  const admitted = await admit(request, api);
  if (admitted instanceof Response) return admitted;
  const { service, caller, body } = admitted;
  const now = api.now ?? Date.now;
  switch (request.method) {
    case 'GET':
      break;
    case 'POST': {
      const refused = await follow(service, caller, body, api, now(), addressOf(request));
      if (refused) return refused;
      break;
    }
    case 'PATCH': {
      const { mail, paused } = body;
      service.store.prefer(caller.uid, { ...(typeof mail === 'boolean' ? { mail } : {}), ...(typeof paused === 'boolean' ? { paused } : {}) });
      break;
    }
    case 'DELETE': {
      if (body.all === true) service.store.forget(caller.uid);
      else if (typeof body.id === 'string') service.store.unfollow(caller.uid, body.id);
      else return problem('Falta qué dejar de seguir.', 400);
      break;
    }
    default:
      return problem('No entendimos el pedido.', 405);
  }
  return json(view(service, caller));
}

async function follow({ store, reader }: FollowService, caller: Caller, body: Body, { limits, defer }: FollowApi, at: number, ip: string): Promise<Response | null> {
  const subject = parseSubject(body.id);
  if (!subject) return problem('Eso no se puede seguir.', 400);
  // An account without a proved mailbox costs nothing to make, and the things followed by everybody together have a limit.
  if (!caller.email) return problem('Para seguir algo, ingresá con Google o con el enlace que te mandamos por correo.', 403);
  if (!limits.newADay.take(caller.uid, at) || !limits.newADayPerIp.take(ip, at)) return problem('Hoy ya sumaste muchas cosas. Seguí mañana.', 429, { 'Retry-After': '3600' });
  let named;
  try {
    named = await reader.resolve(subject.id);
  } catch (error) {
    console.error('[avisos] could not look up what to follow:', error instanceof Error ? error.message : error);
    return problem('No pudimos guardarlo en este momento. Probá de nuevo en un rato.', 503);
  }
  if (!named) return problem('No encontramos eso en Antojo.', 404);
  const outcome = store.follow(caller.uid, caller.email, named, at, typeof body.instead === 'string' ? body.instead : undefined);
  if (outcome === 'full') return problem(`Podés seguir hasta ${MAX_FOLLOWS} cosas. Dejá alguna para sumar esta.`, 409);
  if (outcome === 'busy') {
    console.error('[avisos] the site follows as many things as the daily reading takes (MAX_SUBJECTS)');
    return problem('No podemos sumar más cosas por ahora. Ya nos enteramos.', 503);
  }
  // The starting point of the first follower is what the page says now, not what it will say tomorrow.
  if (store.memory(named.id) === null) {
    defer(async () => {
      try {
        if (!(await reader.ready())) return;
        const reading = await reader.read(named.id, null, uyDay(at));
        if (reading && store.memory(named.id) === null) store.saveReading(named.id, reading, uyDay(at), at);
      } catch {
        // The daily job makes it.
      }
    });
  }
  return null;
}

/** /api/seguir/push: the browser that gets the push notices. */
export async function handlePush(request: Request, api: FollowApi): Promise<Response> {
  const admitted = await admit(request, api);
  if (admitted instanceof Response) return admitted;
  const { service, caller, body } = admitted;
  if (request.method === 'DELETE') {
    if (typeof body.endpoint !== 'string') return problem('Falta el navegador.', 400);
    service.store.removeDevice(body.endpoint, caller.uid);
  } else {
    const device = parseDevice(body);
    if (!device) return problem('Este navegador no se puede avisar así. Dejá los correos prendidos.', 400);
    if (!service.store.addDevice(caller.uid, device, (api.now ?? Date.now)())) return problem('Primero seguí algo.', 409);
  }
  return json(view(service, caller));
}

/** /api/seguir/baja: the unsubscribe link of an email. GET only asks; POST does it. */
export function handleUnsubscribe(request: Request, { service, limits, now = Date.now }: Omit<FollowApi, 'defer'>): Response {
  const page = (state: Parameters<typeof unsubscribePage>[0], status = 200) =>
    new Response(unsubscribePage(state), {
      status,
      headers: {
        ...HEADERS,
        'Content-Type': 'text/html; charset=utf-8',
        'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
      },
    });
  if (!service) return problem('Los avisos no están disponibles en este momento.', 503);
  // Mail programs post from their own servers, many people behind one address: a wrong signature is what is counted.
  const ref = readUnsubscribe(new URL(request.url).searchParams.get(UNSUBSCRIBE_PARAM), service.signingKey);
  if (!ref) return limits.perIp.take(addressOf(request), now()) ? page('bad', 400) : problem('Muchos pedidos seguidos.', 429, { 'Retry-After': '60' });
  if (request.method !== 'POST') return page('ask');
  service.store.stopMail(ref);
  return page('done');
}
