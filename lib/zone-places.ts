import 'server-only';
import { searchPlaces, type Page, type Place, type PlaceKind, type Zone } from './catalog';
import { attempt, type Result } from './data';
import { kindInfo, type KindInfo } from './places';

/** Kinds people search by barrio (DataForSEO, 2026-12-22: "bares pocitos" 590 a month, "cafeterias pocitos" 480, "parrilladas pocitos" 480). */
const ZONE_KINDS: PlaceKind[] = ['parrilla', 'bar', 'cafe', 'pizzeria'];
/** Around the barrio's center: one kilometer stays inside it; an outlying one with few places looks further. */
const NEAR_KM = 1;
const FAR_KM = 2;
const FEW = 8;
const BEST = 12;
const PER_KIND = 4;

export interface ZonePlaces {
  radiusKm: number;
  best: Result<Page<Place>>;
  /** Kinds with at least two places there. */
  kinds: { kind: KindInfo; total: number; items: Place[] }[];
}

/** The places to eat around a barrio: the best rated, and the best of each kind people look for there. */
export async function zonePlaces(zone: Pick<Zone, 'id'>): Promise<ZonePlaces> {
  const read = async (radiusKm: number): Promise<ZonePlaces> => {
    const around = { zone: zone.id, radiusKm, sort: 'score' } as const;
    const [best, ...byKind] = await Promise.all([
      attempt(() => searchPlaces({ ...around, limit: BEST })),
      ...ZONE_KINDS.map((kind) => attempt(() => searchPlaces({ ...around, kinds: [kind], limit: PER_KIND }))),
    ]);
    const kinds = byKind.flatMap((found, index) =>
      found.ok && found.value.total >= 2 ? [{ kind: kindInfo(ZONE_KINDS[index]), total: found.value.total, items: found.value.items }] : [],
    );
    return { radiusKm, best, kinds };
  };
  const near = await read(NEAR_KM);
  return near.best.ok && near.best.value.total < FEW ? read(FAR_KM) : near;
}
