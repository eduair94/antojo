/**
 * Writes data/creators/videos.json, what the site shows, from the answers in
 * .cache/creators.
 *
 *   npx tsx scripts/creators/build.ts
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { CreatorsData } from '../../lib/creators/schema';
import { ROOT } from '../taxonomy/common';
import { TOPS_CACHE, type CatalogPlaces } from '../tops/common';
import { allChecks } from './check';
import { allVideos, oldest } from './common';
import { allLinks, linkKey } from './link';
import { placesOf, publish, type Found } from './publish';
import { allRead } from './read';

const DIR = join(ROOT, 'data', 'creators');

const catalog = JSON.parse(readFileSync(join(TOPS_CACHE, 'places.json'), 'utf8')) as CatalogPlaces;
const videos = new Map(allVideos().map((video) => [`${video.platform}-${video.id}`, video]));
const links = allLinks();
const checks = allChecks();
const found = allRead().flatMap((read) => {
  const video = videos.get(`${read.platform}-${read.id}`);
  if (!video || video.at < oldest()) return [];
  return read.opinions.flatMap((opinion): Found[] => {
    const key = linkKey(read, opinion);
    return links[key] ? [{ video, opinion, link: links[key], check: checks[key] }] : [];
  });
});
const published = publish(found, new Set(catalog.places.flatMap(({ id, closed }) => (closed === 'permanent' ? [id] : []))), new Date().toISOString().slice(0, 10));
const data: CreatorsData = { ...published, places: placesOf(published.opinions, catalog) };
mkdirSync(DIR, { recursive: true });
writeFileSync(join(DIR, 'videos.json'), `${JSON.stringify(data)}\n`);

const count = (values: string[]) => Object.entries(Object.groupBy(values, (value) => value)).map(([value, all]) => `${value} ${all!.length}`);
console.log(`${data.videos.length} videos (${count(data.videos.map(({ platform }) => platform)).join(', ')})`);
console.log(
  `${data.opinions.length} opinions (${count(data.opinions.map(({ verdict }) => verdict)).join(', ')}) of ${new Set(data.opinions.flatMap(({ placeIds }) => placeIds)).size} places, ${data.opinions.filter(({ ad }) => ad).length} paid`,
);
