import 'server-only';
import type { VerifyToken } from '../follow/id-token';
import { clientIp, clientNetwork } from '../rate-limit';
import type { RateWindow } from '../rate-window';
import { isAdmin } from './access';
import type { AdminReport } from './report';

/** GET /api/admin/progreso: the panel's numbers, only for the accounts of `admins`. */
export interface AdminApi {
  verify: VerifyToken;
  admins: ReadonlySet<string>;
  limit: RateWindow;
  read: () => Promise<AdminReport>;
  now?: () => number;
}

const answer = (body: object, status = 200) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex', 'Referrer-Policy': 'no-referrer' } });

export async function handleAdminReport(request: Request, { verify, admins, limit, read, now = Date.now }: AdminApi): Promise<Response> {
  if (!limit.take(clientNetwork(clientIp(request.headers)), now())) return answer({ error: 'Muchos pedidos seguidos. Probá de nuevo en un minuto.' }, 429);
  const token = /^Bearer (\S+)$/.exec(request.headers.get('authorization') ?? '')?.[1];
  let caller;
  try {
    caller = token ? await verify(token) : null;
  } catch (error) {
    console.error('[admin] could not check a session:', error instanceof Error ? error.message : error);
    return answer({ error: 'No pudimos confirmar tu cuenta. Probá de nuevo en un rato.' }, 503);
  }
  if (!caller) return answer({ error: 'Ingresá de nuevo a tu cuenta.' }, 401);
  if (!isAdmin(caller.email, admins)) return answer({ error: 'Esta cuenta no tiene acceso al panel.' }, 403);
  try {
    return answer(await read());
  } catch (error) {
    console.error('[admin] the report could not be read:', error instanceof Error ? error.message : error);
    return answer({ error: 'El catálogo no contesta: el servidor de casa puede estar apagado o sin internet.' }, 502);
  }
}
