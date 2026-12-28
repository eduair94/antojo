import { NO_VISITS, notNow, parseVisits, type Visits } from '@/lib/follow/visits';

/** The pages with "Seguir" seen in this browser (lib/follow/visits.ts): they leave with the account. */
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

export const forgetVisits = (): void => writeVisits(NO_VISITS);
