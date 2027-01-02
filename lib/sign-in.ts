import { withoutCoordinates } from './tracking-url';

/**
 * Signing in: what the prompt says for each reason, when it may show up by
 * itself, and the pieces of the email link. Pure, tested in
 * tests/sign-in.test.ts; components/auth holds the rest.
 */

/** What the visitor was doing when an account became useful. */
export type SignInReason = 'favorite' | 'follow' | 'tried' | 'share' | 'cards';

/** Each reason says what the account gives for THAT action, nothing else. */
export const SIGN_IN_COPY: Record<SignInReason, { title: string; text: string }> = {
  favorite: {
    title: 'Guardado en este dispositivo',
    text: 'Con una cuenta tus favoritos te siguen al celular y a la compu, y no los perdés si borrás los datos del navegador.',
  },
  follow: {
    title: 'Ingresá para seguirlo',
    text: 'Para avisarte cuando algo cambie necesitamos saber a quién. Con tu cuenta elegís qué seguir y lo dejás cuando quieras.',
  },
  tried: {
    title: 'No pierdas la cuenta de lo que probaste',
    text: 'Lo que marcaste está sólo en este dispositivo. Con una cuenta lo seguís desde cualquier otro, y tus tops también.',
  },
  share: {
    title: 'Ingresá para compartir tu top',
    text: 'Con tu cuenta sólo vos podés cambiarlo o dejar de compartirlo. Tu correo no se muestra nunca.',
  },
  cards: {
    title: 'Tus tarjetas en todos tus dispositivos',
    text: 'Las que marcaste quedan en tu cuenta y ves los precios con descuento también en el celular o en la compu. Nunca guardamos números.',
  },
};

/** After a "no", the prompt does not come up by itself for this long, whatever the reason. */
export const OFFER_REST_DAYS = 14;

/** Whether the prompt may come up without being asked for. `lastNo`: when it was last turned down here (ms), null if never. */
export function mayOffer(lastNo: number | null, now: number): boolean {
  if (lastNo == null || !Number.isFinite(lastNo)) return true;
  // A clock moved back must not silence it for years.
  return lastNo > now || now - lastNo >= OFFER_REST_DAYS * 86_400_000;
}

/** Marks on the checklist that make an account worth offering: one or two are a try-out. */
export const TRIED_BEFORE_OFFER = 3;

/* ---------- The link in the email ---------- */

export const SIGN_IN_PATH = '/ingresar';
/** Where the link waits, out of the address bar, until it is used (sessionStorage). */
export const LINK_KEY = 'antojo:enlace';

/** A page of this site to go back to; the home for anything else. Never another host, never the sign-in page again. */
export function safeReturn(value: string | null | undefined): string {
  if (!value || value.length > 500 || !value.startsWith('/') || /[\u0000-\u001f\\]/.test(value)) return '/';
  try {
    // Read as the browser will: "/.//evil.com" becomes the path "//evil.com", which is another host.
    const { origin, pathname, search, hash } = new URL(value, 'https://x.invalid');
    if (origin !== 'https://x.invalid' || pathname.startsWith('//') || pathname === SIGN_IN_PATH) return '/';
    return pathname + search + hash;
  } catch {
    return '/';
  }
}

/** Where the email's link lands. The page to go back to travels in it, so without the visitor's address point. */
export function signInUrl(origin: string, returnTo: string): string {
  const back = safeReturn(withoutCoordinates(returnTo));
  return `${origin}${SIGN_IN_PATH}${back === '/' ? '' : `?volver=${encodeURIComponent(back)}`}`;
}

/**
 * Inline script (ES5) of /ingresar: the code in the link signs in whoever holds
 * it with the email, so it leaves the address bar before analytics, ads or the
 * browser's history read it. It runs while the page is parsed, before React.
 */
export function hideLinkScript(): string {
  return (
    `(function(){try{var u=new URL(location.href);if(!u.searchParams.get('oobCode'))return;sessionStorage.setItem('${LINK_KEY}',u.href);` +
    `var v=u.searchParams.get('volver');history.replaceState(null,'','${SIGN_IN_PATH}'+(v?'?volver='+encodeURIComponent(v):''))}catch(e){}})()`
  );
}

/** Firebase's error codes in words. `link`: what to do is ask for another one. */
const PROBLEMS: Record<string, { text: string; link?: true }> = {
  'auth/popup-blocked': { text: 'El navegador bloqueó la ventana de Google. Permití las ventanas emergentes para este sitio y probá de nuevo.' },
  'auth/network-request-failed': { text: 'No hay conexión. Probá de nuevo en un rato.' },
  'auth/unauthorized-domain': { text: 'Este sitio todavía no puede iniciar sesión.' },
  'auth/unauthorized-continue-uri': { text: 'Este sitio todavía no puede mandar el enlace. Ingresá con Google.' },
  'auth/operation-not-allowed': { text: 'El ingreso por correo todavía no está disponible. Ingresá con Google.' },
  'auth/quota-exceeded': { text: 'Hoy ya mandamos todos los correos que podíamos. Ingresá con Google, o probá mañana.' },
  'auth/too-many-requests': { text: 'Hubo demasiados intentos seguidos. Esperá unos minutos o ingresá con Google.' },
  'auth/invalid-email': { text: 'Ese no es el correo al que mandamos el enlace. Revisalo y probá de nuevo.' },
  'auth/user-disabled': { text: 'Esta cuenta está suspendida. Si creés que es un error, escribinos.' },
  'auth/expired-action-code': { text: 'El enlace venció.', link: true },
  'auth/invalid-action-code': { text: 'Este enlace ya se usó o está incompleto.', link: true },
  'auth/account-exists-with-different-credential': { text: 'Ese correo ya tiene una cuenta con Google: usá «Ingresar con Google».' },
  'auth/email-already-in-use': { text: 'Ese correo ya tiene una cuenta con Google: usá «Ingresar con Google».' },
};

/** Closing Google's window is not an error. */
const QUIET = new Set(['auth/popup-closed-by-user', 'auth/cancelled-popup-request']);

/** What went wrong, for the visitor; null when there is nothing to say. */
export function signInProblem(error: unknown): { text: string; needsNewLink: boolean } | null {
  const code = (error as { code?: unknown } | null)?.code;
  if (typeof code === 'string' && QUIET.has(code)) return null;
  const known = typeof code === 'string' && Object.hasOwn(PROBLEMS, code) ? PROBLEMS[code] : undefined;
  return { text: known?.text ?? 'No pudimos iniciar sesión. Probá de nuevo.', needsNewLink: known?.link ?? false };
}

/** How an account gets in, from Firebase's provider ids: one account may have both ways. */
export function waysIn(providers: readonly string[]): string | null {
  const google = providers.includes('google.com');
  // Firebase files the email link under "password".
  const email = providers.includes('password');
  if (google && email) return 'Entrás con Google o con un enlace a tu correo: es la misma cuenta.';
  if (email) return 'Entrás con un enlace a tu correo.';
  return google ? 'Entrás con Google.' : null;
}
