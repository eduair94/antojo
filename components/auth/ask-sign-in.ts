import { mayOffer, type SignInReason } from '@/lib/sign-in';
import { whenAuthKnown } from './auth-store';

/**
 * The one sign-in prompt of the site (SignInPromptHost, root layout), callable
 * from anywhere:
 *
 * - `askSignIn({ reason, onDone })`: the visitor tapped something that needs an
 *   account ("Seguir", "Compartir"). It always asks; `onDone` runs once they are
 *   in, or at once when they already are.
 * - `offerSignIn(reason)`: the tap already worked without an account (a heart, a
 *   mark) and one would keep it. It stays quiet for OFFER_REST_DAYS after a "no".
 *
 * `onDone` also runs when the link of the email is opened in another tab of this
 * browser, as long as the page that asked is still open. When it is not, the link
 * brings the visitor back to that page and they tap again.
 */
export interface SignInRequest {
  reason: SignInReason;
  onDone?: () => void;
}

const LAST_NO_KEY = 'antojo:ingreso-despues';
let open: ((request: SignInRequest) => void) | null = null;

/** The host of the page says how to open. */
export function onSignInRequest(handler: (request: SignInRequest) => void): () => void {
  open = handler;
  return () => {
    if (open === handler) open = null;
  };
}

export async function askSignIn(request: SignInRequest): Promise<void> {
  const auth = await whenAuthKnown();
  if (auth.status === 'signed-in') request.onDone?.();
  else open?.(request);
}

export async function offerSignIn(reason: SignInReason): Promise<void> {
  let lastNo: number | null = null;
  try {
    const stored = localStorage.getItem(LAST_NO_KEY);
    lastNo = stored == null ? null : Number(stored);
  } catch {
    // No storage means no memory of a "no": never come up by itself, or it would on every tap.
    return;
  }
  if (!mayOffer(lastNo, Date.now())) return;
  if ((await whenAuthKnown()).status === 'signed-out') open?.({ reason });
}

/** The visitor closed the prompt without signing in. */
export function rememberNo(): void {
  try {
    localStorage.setItem(LAST_NO_KEY, String(Date.now()));
  } catch {
    // See offerSignIn.
  }
}
