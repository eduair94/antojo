import { DEFAULT_ZONE, parseSearch, readableQuery, searchFields, type SearchState } from '../search';

/**
 * What a visitor can follow: a place, a dish or drink (anywhere, or in one
 * city or barrio) and a search with its filters. Each has one id that says it
 * whole, so everybody following the same thing shares one read a day. Pure,
 * tested in tests/follow-subject.test.ts.
 *
 * `lugar:app:12`, `lugar:carta:<Google id>` (the ids of lib/favorites.ts),
 * `plato:/plato/ramen`, `plato:/bebida/kombucha@pocitos`,
 * `busqueda:q=sushi&zona=pocitos&max=500`.
 */

export type FollowKind = 'lugar' | 'plato' | 'busqueda';

export type Subject =
  | { kind: 'lugar'; id: string; source: 'app' | 'carta'; place: string }
  /** `path`: the dish's page; `zona`: a city or barrio slug, absent for the whole country. */
  | { kind: 'plato'; id: string; path: string; slug: string; drink: boolean; zona?: string }
  /** `query`: the search as /buscar reads it. */
  | { kind: 'busqueda'; id: string; query: string; state: SearchState };

/** Things one account can follow: far more than anybody reads news about, and a bound on what one can make the daily job read. */
export const MAX_FOLLOWS = 50;
/** Browsers of one account that get push notices. */
export const MAX_DEVICES = 5;
/** Longest id accepted: a search of 100 characters with every filter chosen fits. */
const MAX_ID = 400;

const PLACE = /^lugar:(app|carta):([\w-]{1,40})$/;
const DISH = /^plato:(\/(plato|bebida)\/([a-z0-9-]{1,100}))(?:@([a-z0-9-]{1,80}))?$/;

/**
 * A search as something to follow, or null when it has neither words nor a
 * diet (which the menus write in words): without them the list is a sample of
 * the newest lines, so "a new result" would mean nothing. The order, the page and the visitor's point are left out: a point
 * is somebody's address, and it never gets stored. `near` is the barrio or
 * city that stands for it. Nor is a search by card discount: banks change
 * them, so a place that comes or goes is not news of the dish.
 */
export function searchSubject(state: SearchState, near?: string): string | null {
  if (state.tarjeta || (!state.q && state.dieta.length === 0)) return null;
  const point = Boolean(state.lat && state.lng);
  const zona = point ? near : state.zona;
  const radio = point ? undefined : state.radio;
  const fields = searchFields(state, {
    lat: undefined,
    lng: undefined,
    envio: undefined,
    orden: undefined,
    vista: undefined,
    pagina: undefined,
    // No place and Montevideo are one search, so they are one thing to follow.
    zona: zona === DEFAULT_ZONE && !radio ? undefined : zona,
    // The radius of a point was measured from it.
    radio,
  });
  const id = `busqueda:${readableQuery(new URLSearchParams(fields))}`;
  return id.length <= MAX_ID ? id : null;
}

/** The subject an id names, written the one way it is stored; null for anything else. */
export function parseSubject(id: unknown): Subject | null {
  if (typeof id !== 'string' || id.length > MAX_ID) return null;
  const place = PLACE.exec(id);
  if (place) return { kind: 'lugar', id, source: place[1] as 'app' | 'carta', place: place[2] };
  const dish = DISH.exec(id);
  if (dish) return { kind: 'plato', id, path: dish[1], drink: dish[2] === 'bebida', slug: dish[3], ...(dish[4] ? { zona: dish[4] } : {}) };
  if (!id.startsWith('busqueda:')) return null;
  const state = parseSearch(Object.fromEntries(new URLSearchParams(id.slice('busqueda:'.length))));
  const canonical = searchSubject({ ...state, lat: undefined, lng: undefined, envio: false });
  return canonical ? { kind: 'busqueda', id: canonical, query: canonical.slice('busqueda:'.length), state } : null;
}

/** Older searches kept diet words in q. Keep their original id for the history and the unfollow button. */
export function followedId(ids: readonly string[], id: string): string | undefined {
  if (ids.includes(id)) return id;
  if (!id.startsWith('busqueda:')) return undefined;
  return ids.find((saved) => typeof saved === 'string' && saved.startsWith('busqueda:q=') && parseSubject(saved)?.id === id);
}
