import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Platform } from '../../lib/creators/schema';
import { ROOT } from '../taxonomy/common';
import { MARK_SECONDS } from './captions';

/** What was read and what Claude answered: git-ignored. */
export const CREATORS_CACHE = join(ROOT, '.cache', 'creators');

/** A video as its platform gives it. */
export interface SourceVideo {
  id: string;
  platform: Platform;
  /** "@handle", or the channel's name on YouTube. */
  creator: string;
  /** YYYY-MM-DD. */
  at: string;
  /** Title and description, or the caption. */
  caption: string;
  /** What is said, with "[second]" marks; empty when the platform has no transcript. */
  spoken: string;
}

/** Food changes: an opinion older than this says little about the place today. */
const MAX_AGE_YEARS = 4;
export const oldest = (now = new Date()): string => `${now.getFullYear() - MAX_AGE_YEARS}${now.toISOString().slice(4, 10)}`;

const VIDEOS = join(CREATORS_CACHE, 'videos');
const fileOf = (platform: Platform, id: string) => join(VIDEOS, `${platform}-${id}.json`);

export const hasVideo = (platform: Platform, id: string): boolean => existsSync(fileOf(platform, id));

/** Whether its transcript has the "[second]" marks. */
export const isTimed = ({ spoken }: Pick<SourceVideo, 'spoken'>): boolean => /^\[\d+\]/.test(spoken);

/** Second of the video they talk at, by its marks: 0 when it has none, since Claude then makes one up. */
export function heardAt(video: Pick<SourceVideo, 'spoken'>, second: number): number {
  if (!isTimed(video)) return 0;
  const last = Number([...video.spoken.matchAll(/\[(\d+)\]/g)].at(-1)?.[1] ?? 0);
  return second > 0 && second <= last + MARK_SECONDS ? second : 0;
}

export const readVideo = (platform: Platform, id: string): SourceVideo | null =>
  hasVideo(platform, id) ? (JSON.parse(readFileSync(fileOf(platform, id), 'utf8')) as SourceVideo) : null;

export function saveVideo(video: SourceVideo): void {
  mkdirSync(VIDEOS, { recursive: true });
  writeFileSync(fileOf(video.platform, video.id), JSON.stringify(video));
}

export function allVideos(): SourceVideo[] {
  if (!existsSync(VIDEOS)) return [];
  return readdirSync(VIDEOS)
    .filter((file) => file.endsWith('.json'))
    .map((file) => JSON.parse(readFileSync(join(VIDEOS, file), 'utf8')) as SourceVideo);
}

/** An hour of talk. */
const MAX_SPOKEN = 60_000;
const MAX_CAPTION = 2500;

/** The video as Claude reads it. */
export const asText = ({ creator, platform, at, caption, spoken }: SourceVideo): string =>
  `Video de ${creator} (${platform}, ${at})\n\nTexto: ${caption.slice(0, MAX_CAPTION) || '(sin texto)'}\n\nLo que dice: ${spoken.slice(0, MAX_SPOKEN) || '(sin transcripción)'}`;

export const day = (seconds: number): string => new Date(seconds * 1000).toISOString().slice(0, 10);

/** The value of `--name value` in the command line. */
export const flag = (name: string): string | undefined => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : undefined);
