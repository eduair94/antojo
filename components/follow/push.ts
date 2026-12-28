'use client';

import { addBrowser, removeBrowser, type Answer } from './follow-store';

/**
 * Push notices in this browser: the permission, the service worker (public/sw.js,
 * registered only here, when somebody turns them on) and the subscription that
 * goes to our server.
 */

/** `home-screen`: an iPhone gives them only to a site opened from the home screen. `blocked`: the visitor said no before. */
export type PushSupport = 'yes' | 'home-screen' | 'blocked' | 'no';

export function pushSupport(): PushSupport {
  const supported = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  if (!supported) {
    // An iPad says it is a Mac, but no Mac has a touch screen.
    const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    return apple && !window.matchMedia('(display-mode: standalone)').matches ? 'home-screen' : 'no';
  }
  return Notification.permission === 'denied' ? 'blocked' : 'yes';
}

const subscription = async (): Promise<PushSubscription | null> => {
  if (!('serviceWorker' in navigator)) return null;
  return (await (await navigator.serviceWorker.getRegistration('/'))?.pushManager?.getSubscription()) ?? null;
};

export const pushIsOn = async (): Promise<boolean> => Boolean(await subscription().catch(() => null));

/** The key as bytes: not every browser takes it as text. */
function keyBytes(key: string): Uint8Array<ArrayBuffer> {
  const text = atob(key.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(text, (char) => char.charCodeAt(0));
}

/** Asks the browser for permission, so call it from the tap that chose it. */
export async function turnOnPush(serverKey: string): Promise<Answer> {
  try {
    if ((await Notification.requestPermission()) !== 'granted') return { ok: false, error: 'El navegador no dio permiso. Podés darlo desde el candado, al lado de la dirección.' };
    await navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' });
    const { pushManager } = await navigator.serviceWorker.ready;
    const options = { userVisibleOnly: true, applicationServerKey: keyBytes(serverKey) };
    const made = await pushManager.subscribe(options).catch(async () => {
      // Subscribed with an older key of ours: that one goes first.
      await (await pushManager.getSubscription())?.unsubscribe();
      return pushManager.subscribe(options);
    });
    const answer = await addBrowser(made.toJSON());
    if (!answer.ok) await made.unsubscribe();
    return answer;
  } catch {
    return { ok: false, error: 'Este navegador no pudo activar las notificaciones.' };
  }
}

export async function turnOffPush(): Promise<Answer | null> {
  const known = await subscription().catch(() => null);
  if (!known) return null;
  // The browser first, without waiting for our server: it may not hear, and then the push service tells it that this one is gone.
  const [answer] = await Promise.all([removeBrowser(known.endpoint), known.unsubscribe().catch(() => false)]);
  return answer;
}

/** Signing out: the notices of this account stop on what may be a shared computer. */
export async function leavePush(): Promise<void> {
  await turnOffPush().catch(() => null);
}
