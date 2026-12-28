import 'server-only';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { SITE, absolute } from '../site';
import { MAIL_COLORS } from './digest';
import { FOLLOWS_PATH } from './ids';

/**
 * The unsubscribe link of every email: a reference of the person that is always
 * the same and only we can make (lib/follow/store.ts), signed, so it works without signing in and nobody can make one for somebody
 * else. It says nothing about who it is, and it does not expire: an old email
 * must still be able to stop them. Mail programs POST to it (RFC 8058); opened
 * in a browser it shows a button, because scanners open every link of an email.
 */
export const UNSUBSCRIBE_PATH = '/api/seguir/baja';
/** Kept out of the error reports by this name (instrumentation.ts), which hides every parameter that contains it. */
export const UNSUBSCRIBE_PARAM = 'firma';

const sign = (ref: string, key: string) => createHmac('sha256', key).update(`baja:${ref}`).digest();

export const unsubscribeUrl = (ref: string, key: string) => absolute(`${UNSUBSCRIBE_PATH}?${UNSUBSCRIBE_PARAM}=${ref}.${sign(ref, key).toString('base64url')}`);

/** The person a link names, or null when we did not sign it. */
export function readUnsubscribe(token: string | null, key: string): string | null {
  const match = /^([\w-]{22})\.([\w-]{43})$/.exec(token ?? '');
  if (!match) return null;
  return timingSafeEqual(Buffer.from(match[2], 'base64url'), sign(match[1], key)) ? match[1] : null;
}

/** RFC 8058: with both, mail programs show their own "Unsubscribe" and do it in one step. */
export const unsubscribeHeaders = (url: string) => ({ 'List-Unsubscribe': `<${url}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' });

/** The page behind the link, on its own: no analytics, no ads and no script see the address. */
export function unsubscribePage(state: 'ask' | 'done' | 'bad'): string {
  const { ground, ink, soft, green } = MAIL_COLORS;
  const button = `display:inline-block;background:${green};color:${ground};padding:14px 20px;border:0;border-radius:10px;font:inherit;text-decoration:none;cursor:pointer`;
  const link = `<a href="${absolute(FOLLOWS_PATH)}" style="color:${green}">Ver lo que seguís</a>`;
  const body = {
    ask: `<h1>¿Dejar de recibir los correos?</h1><p>No te escribimos más. Lo que seguís queda guardado, y las novedades las ves en la página.</p><form method="post"><button style="${button}">Dejar de recibirlos</button></form><p>${link}</p>`,
    done: `<h1>Listo, no te escribimos más</h1><p>Si algún día los querés de vuelta, prendelos en la página de lo que seguís.</p><p>${link}</p>`,
    bad: `<h1>El enlace está incompleto</h1><p>Abrilo desde el último correo que te mandamos, o apagá los correos desde la página.</p><p>${link}</p>`,
  }[state];
  return (
    `<!doctype html><html lang="es-UY"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Correos de ${SITE.name}</title>` +
    `<style>body{margin:0;background:${ground};color:${ink};font:18px/1.5 Georgia,serif}main{max-width:32rem;margin:0 auto;padding:48px 20px}h1{font-size:28px;line-height:1.2;color:${green}}p{color:${soft}}a{display:inline-block;padding:8px 0}</style></head>` +
    `<body><main>${body}</main></body></html>`
  );
}
