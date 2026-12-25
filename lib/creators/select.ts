import type { CreatorOpinion, CreatorsData, CreatorVideo } from './schema';

export interface PlaceVideo extends CreatorVideo, Pick<CreatorOpinion, 'verdict' | 'ad' | 'product' | 'said' | 'second' | 'chain'> {}

/** The most useful first: about this very branch before the chain, unpaid before paid, then the newest. */
export const byUse = (a: PlaceVideo, b: PlaceVideo): number => Number(a.chain) - Number(b.chain) || Number(a.ad) - Number(b.ad) || b.at.localeCompare(a.at);

/** An opinion with its video. */
export const withVideo = (videos: readonly CreatorVideo[], { video, verdict, ad, product, said, second, chain }: CreatorOpinion): PlaceVideo => ({
  ...videos[video],
  verdict,
  ad,
  product,
  said,
  second,
  chain,
});

/** The opinions of one place, from the most useful. Pure, tested. */
export function videosOf(
  { videos, opinions }: Pick<CreatorsData, 'videos' | 'opinions'>,
  { placeId, vendorIds = [] }: { placeId?: string; vendorIds?: readonly string[] },
): PlaceVideo[] {
  return opinions
    .filter((opinion) => (placeId !== undefined && opinion.placeIds.includes(placeId)) || vendorIds.some((id) => opinion.vendorIds.includes(id)))
    .map((opinion) => withVideo(videos, opinion))
    .sort(byUse);
}
