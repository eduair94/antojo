/** From what was read and linked to what the site shows. Pure, tested in tests/creators-publish.test.ts. */
import type { CreatorOpinion, CreatorsData, CreatorVideo } from '../../lib/creators/schema';
import { normalize } from '../../lib/text';
import { printable } from '../tops/sentence';
import { heardAt, type SourceVideo } from './common';
import type { Link } from './link';
import type { ReadOpinion } from './read';

export interface Found {
  video: SourceVideo;
  opinion: ReadOpinion;
  link: Link;
}

/** More places than this is a chain everybody knows: the video says nothing of any of them. */
const MAX_PLACES = 12;
/** Videos taken out by request or because they were read wrong: "platform-id", with the reason. */
const HIDDEN: Record<string, string> = {};
/** The same visit posted on two platforms. */
const SAME_VISIT_DAYS = 30;

/** Paid or invited, as the caption itself declares it. */
const PAID = /#(ad|publi|publicidad|canje|colaboraci[oó]n|sponsored)\b|\b(publi|publicidad|canje|colaboraci[oó]n (paga|comercial)|en colaboraci[oó]n con|invitad[oa]s? por)\b/i;

const plain = (text: string) =>
  normalize(text)
    .replace(/\[\d+\]/g, ' ')
    .replace(/[^a-z0-9ñ#]+/g, ' ')
    .trim();

/**
 * Whether the video declares it is paid: the caption says so, or the words
 * Claude quotes are really in it. Never a guess: it is said of a person by name.
 */
export function isPaid({ caption, spoken }: Pick<SourceVideo, 'caption' | 'spoken'>, quote: string | null = null): boolean {
  if (PAID.test(caption)) return true;
  const words = plain(quote ?? '');
  return words.length >= 3 && ` ${plain(`${caption} ${spoken}`)} `.includes(` ${words} `);
}

/** "@re_comiendo_" on TikTok and "@re_comiendo___" on Instagram are one person. */
const person = (creator: string) => creator.toLowerCase().replace(/[^a-z0-9]/g, '');

const days = (a: string, b: string) => Math.abs(Date.parse(a) - Date.parse(b)) / 86_400_000;

/** `closed`: ids of the places closed for good, which nobody can visit. */
export function publish(found: readonly Found[], closed: ReadonlySet<string>, updated: string): CreatorsData {
  const videos: CreatorVideo[] = [];
  const opinions: CreatorOpinion[] = [];
  const indexOf = new Map<string, number>();
  const visits = new Map<string, string[]>();
  // The newest first and, of one visit, the one with what they say.
  const ordered = [...found].sort(
    (a, b) => b.video.at.localeCompare(a.video.at) || Number(Boolean(b.video.spoken)) - Number(Boolean(a.video.spoken)) || a.video.id.localeCompare(b.video.id),
  );
  for (const { video, opinion, link } of ordered) {
    const key = `${video.platform}-${video.id}`;
    if (opinion.verdict === 'muestra' || opinion.own || HIDDEN[key]) continue;
    const said = printable(opinion.said);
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
      videos.push({ id: video.id, platform: video.platform, creator: video.creator, at: video.at, ad: false });
    }
    const index = indexOf.get(key)!;
    if (isPaid(video, opinion.ad)) videos[index].ad = true;
    opinions.push({
      video: index,
      verdict: opinion.verdict,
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
