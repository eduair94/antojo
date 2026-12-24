import type { CreatorOpinion, CreatorsData, CreatorVideo } from './schema';

export interface PlaceVideo extends CreatorVideo, Pick<CreatorOpinion, 'verdict' | 'ad' | 'product' | 'said' | 'second' | 'chain'> {}

/**
 * The opinions of one place, from the most useful: about this very branch
 * before the chain, unpaid before paid, then the newest. Pure, tested.
 */
export function videosOf({ videos, opinions }: CreatorsData, { placeId, vendorIds = [] }: { placeId?: string; vendorIds?: readonly string[] }): PlaceVideo[] {
  return opinions
    .filter((opinion) => (placeId !== undefined && opinion.placeIds.includes(placeId)) || vendorIds.some((id) => opinion.vendorIds.includes(id)))
    .map(({ video, verdict, ad, product, said, second, chain }) => ({ ...videos[video], verdict, ad, product, said, second, chain }))
    .sort((a, b) => Number(a.chain) - Number(b.chain) || Number(a.ad) - Number(b.ad) || b.at.localeCompare(a.at));
}
