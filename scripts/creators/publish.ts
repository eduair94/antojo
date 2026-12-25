/** From what was read and linked to what the site shows. Pure, tested in tests/creators-publish.test.ts. */
import type { CreatorOpinion, CreatorPlace, CreatorsData, CreatorVideo } from '../../lib/creators/schema';
import { person } from '../../lib/creators/businesses';
import { normalize } from '../../lib/text';
import { cityName } from '../../lib/format';
import type { CatalogPlaces } from '../tops/common';
import { printable } from '../tops/sentence';
import type { Check } from './check';
import { heardAt, type SourceVideo } from './common';
import type { Link } from './link';
import type { ReadOpinion } from './read';

export interface Found {
  video: SourceVideo;
  opinion: ReadOpinion;
  link: Link;
  /** The second look, for what needs one. */
  check?: Check;
}

/** More places than this is a chain everybody knows: the video says nothing of any of them. */
const MAX_PLACES = 12;
/** Videos taken out by request or because they were read wrong: "platform-id", with the reason. */
const HIDDEN: Record<string, string> = {};
/** The same visit posted on two platforms. */
const SAME_VISIT_DAYS = 30;

/** The caption's own label. */
const LABEL = /#(ad|publi|publicidad|canje|colaboraci[oó]n|sponsored)\b/i;
/** Words of a caption that may say so, or not: "publicidad: hola@..." is where to write to. */
const MAY_BE_PAID = /\b(publi|publicidad|canje|colaboraci[oó]n (paga|comercial)|en colaboraci[oó]n con|invitad[oa]s? por)\b/i;

const plain = (text: string) =>
  normalize(text)
    .replace(/\[\d+\]/g, ' ')
    .replace(/[^a-z0-9ñ#]+/g, ' ')
    .trim();

/** Whether the video may declare it is paid: by the caption, or by the words Claude quotes when they are really in it. */
export function mayBePaid({ caption, spoken }: Pick<SourceVideo, 'caption' | 'spoken'>, quote: string | null): boolean {
  if (MAY_BE_PAID.test(caption)) return true;
  const words = plain(quote ?? '');
  return words.length >= 3 && ` ${plain(`${caption} ${spoken}`)} `.includes(` ${words} `);
}

const isBad = ({ verdict }: Pick<ReadOpinion, 'verdict'>) => verdict === 'regular' || verdict === 'malo';

/** What is only shown after the second look of check.ts: it is said of a business and of a person by name. */
export const needsCheck = (video: Pick<SourceVideo, 'caption' | 'spoken'>, opinion: Pick<ReadOpinion, 'verdict' | 'ad'>): boolean =>
  opinion.verdict !== 'muestra' && (isBad(opinion) || mayBePaid(video, opinion.ad));

const days = (a: string, b: string) => Math.abs(Date.parse(a) - Date.parse(b)) / 86_400_000;

/** `closed`: ids of the places closed for good, which nobody can visit. */
export function publish(found: readonly Found[], closed: ReadonlySet<string>, updated: string): Omit<CreatorsData, 'places'> {
  const videos: CreatorVideo[] = [];
  const opinions: CreatorOpinion[] = [];
  const indexOf = new Map<string, number>();
  const visits = new Map<string, string[]>();
  // The newest first and, of one visit, the one with what they say.
  const ordered = [...found].sort(
    (a, b) => b.video.at.localeCompare(a.video.at) || Number(Boolean(b.video.spoken)) - Number(Boolean(a.video.spoken)) || a.video.id.localeCompare(b.video.id),
  );
  for (const { video, opinion, link, check } of ordered) {
    const key = `${video.platform}-${video.id}`;
    if (opinion.own || HIDDEN[key] || (isBad(opinion) && !check)) continue;
    const { verdict, said: opinionSaid } = check ?? opinion;
    if (verdict === 'muestra') continue;
    const said = printable(opinionSaid);
    const placeIds = link.placeIds.filter((id) => !closed.has(id));
    // Branches of a place closed for good go with it.
    const vendorIds = link.placeIds.length > 0 && placeIds.length === 0 ? [] : link.vendorIds;
    const size = Math.max(placeIds.length, vendorIds.length);
    if (!said || size === 0 || size > MAX_PLACES) continue;
    const visit = `${person(video.creator)}|${[...placeIds, ...vendorIds].sort()[0]}`;
    if (visits.get(visit)?.some((at) => days(at, video.at) <= SAME_VISIT_DAYS)) continue;
    visits.set(visit, [...(visits.get(visit) ?? []), video.at]);
    if (!indexOf.has(key)) {
      indexOf.set(key, videos.length);
      videos.push({ id: video.id, platform: video.platform, creator: video.creator, at: video.at });
    }
    opinions.push({
      video: indexOf.get(key)!,
      verdict,
      ad: LABEL.test(video.caption) || (check?.paid ?? false),
      product: opinion.product?.trim() || null,
      said: said.charAt(0).toUpperCase() + said.slice(1),
      second: heardAt(video, opinion.second),
      chain: placeIds.length > 1 || (placeIds.length === 0 && vendorIds.length > 1),
      placeIds,
      vendorIds,
    });
  }
  return { updated, videos, opinions };
}

/** What the catalog says of every place the opinions are about; branches only when no place is linked to them. */
export function placesOf(opinions: readonly CreatorOpinion[], { places, vendors }: CatalogPlaces): CreatorPlace[] {
  const placeIds = new Set(opinions.flatMap((opinion) => opinion.placeIds));
  const branchIds = new Set(opinions.flatMap((opinion) => (opinion.placeIds.length === 0 ? opinion.vendorIds : [])));
  return [
    ...places
      .filter(({ id }) => placeIds.has(id))
      .map(({ id, name, kind, street, city, lat, lng, rating, ratingCount }) => ({ id, branch: false, name, kind, street, city, lat, lng, rating, ratingCount })),
    ...vendors
      .filter(({ id }) => branchIds.has(id))
      .map(({ id, name, city, lat, lng, rating, ratingCount }) => ({
        id,
        branch: true,
        name,
        kind: null,
        street: null,
        city: cityName(city) || null,
        lat,
        lng,
        rating,
        ratingCount,
      })),
  ].sort((a, b) => a.id.localeCompare(b.id));
}
