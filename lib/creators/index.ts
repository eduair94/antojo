import 'server-only';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { CreatorsData } from './schema';
import { videosOf, type PlaceVideo } from './select';

let cache: CreatorsData | null = null;

/** Videos in which a creator gives an opinion of a place or a branch (next.config.ts ships the file with every route). */
export function creatorVideos(place: { placeId?: string; vendorIds?: readonly string[] }): PlaceVideo[] {
  cache ??= JSON.parse(readFileSync(join(process.cwd(), 'data', 'creators', 'videos.json'), 'utf8')) as CreatorsData;
  return videosOf(cache, place);
}
