/** The page of what somebody follows. Here, and not in digest.ts, so a button does not carry the emails to the browser. */
export const FOLLOWS_PATH = '/avisos';

/** The id of a dish or drink to follow: `path` is its page, `zona` a city or barrio (none = the whole country). */
export const dishSubject = (path: string, zona?: string) => `plato:${path}${zona ? `@${zona}` : ''}`;
