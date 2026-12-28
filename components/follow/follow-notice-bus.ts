import { whenAuthKnown } from '@/components/auth/auth-store';
import type { NewFavorite } from '@/lib/favorites';
import { NO_VISITS, notNow, parseVisits, type Visits } from '@/lib/follow/visits';

/** What the notice at the bottom of the page says (follow-notice.tsx), from any button. */
export type FollowNews =
  | { type: 'followed'; id: string }
  | { type: 'left'; id: string }
  /** Something was just saved with a heart: following it is one tap away. `name`: the dish or the place. */
  | { type: 'offer'; id: string; name: string }
  | { type: 'error'; text: string };

let show: ((news: FollowNews) => void) | null = null;

export function onFollowNews(handler: (news: FollowNews) => void): () => void {
  show = handler;
  return () => {
    if (show === handler) show = null;
  };
}

export const tellFollow = (news: FollowNews): void => show?.(news);

/* ---------- When to offer it ---------- */

const KEY = 'antojo:visto';

export function readVisits(): Visits {
  try {
    return parseVisits(JSON.parse(localStorage.getItem(KEY) ?? 'null'));
  } catch {
    // Without memory there is no "again", and no "no" to respect.
    return NO_VISITS;
  }
}

export function writeVisits(visits: Visits): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(visits));
  } catch {
    // See readVisits.
  }
}

/** "No, gracias" to an offer: none comes up by itself for a month. */
export const restOffers = (): void => writeVisits(notNow(readVisits(), Date.now()));

/**
 * After a heart, offers to be told when it changes. Only to somebody signed in:
 * without an account the heart already asks for one (offerSignIn), and two
 * questions for one tap are one too many. A line of a menu offers its place.
 */
export async function offerFollow({ id, kind, name, detail }: NewFavorite): Promise<void> {
  if (Date.now() < readVisits().quietUntil) return;
  if ((await whenAuthKnown()).status !== 'signed-in') return;
  if (kind === 'linea') tellFollow({ type: 'offer', id: `lugar:${id.split(':').slice(1, 3).join(':')}`, name: detail ?? 'este local' });
  else tellFollow({ type: 'offer', id, name });
}
