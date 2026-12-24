import 'server-only';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { CreatorsData } from './schema';
import { videosOf, type PlaceVideo } from './select';

let cache: CreatorsData | null = null;

/** Everything the build wrote (next.config.ts ships the file with every route). */
export function creatorsData(): CreatorsData {
  cache ??= JSON.parse(readFileSync(join(process.cwd(), 'data', 'creators', 'videos.json'), 'utf8')) as CreatorsData;
  return cache;
}

/** Videos in which a creator gives an opinion of a place or a branch. */
export function creatorVideos(place: { placeId?: string; vendorIds?: readonly string[] }): PlaceVideo[] {
  return videosOf(creatorsData(), place);
}
