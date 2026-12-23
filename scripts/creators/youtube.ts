/**
 * Takes the YouTube videos the rankings read (.cache/tops/youtube) and asks for
 * their captions again, this time with the second of each phrase. A video
 * without them is kept with its plain transcript, and each run asks again for a
 * few until YouTube refuses.
 *
 *   npx tsx scripts/creators/youtube.ts [--ask 40]
 */
import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { TOPS_CACHE, type Thread } from '../tops/common';
import { ownTrack } from '../tops/video';
import { json3Cues, timedText } from './captions';
import { CREATORS_CACHE, flag, isTimed, oldest, readVideo, saveVideo } from './common';

const run = promisify(execFile);
const READ = join(TOPS_CACHE, 'youtube');
const RAW = join(CREATORS_CACHE, 'youtube-raw');
const SPOKEN = 'Lo que dice (subtítulos automáticos: los nombres pueden estar mal oídos): ';

async function timed(id: string): Promise<string> {
  await run(
    'yt-dlp',
    [
      ...[
        '--skip-download',
        '--ignore-no-formats-error',
        '--write-subs',
        '--write-auto-subs',
        '--sub-langs',
        '.*-orig,es,es-419',
        '--sub-format',
        'json3',
        '--sleep-subtitles',
        '1',
      ],
      ...['-o', join(RAW, '%(id)s.%(ext)s'), `https://www.youtube.com/watch?v=${id}`],
    ],
    { maxBuffer: 16 * 1024 * 1024, timeout: 3 * 60_000, windowsHide: true },
  );
  const tracks = readdirSync(RAW).flatMap((file) => (file.startsWith(`${id}.`) && file.endsWith('.json3') ? [file.slice(id.length + 1, -'.json3'.length)] : []));
  const track = ownTrack(
    tracks,
    tracks.find((name) => name.endsWith('-orig')),
  );
  return track ? timedText(json3Cues(JSON.parse(readFileSync(join(RAW, `${id}.${track}.json3`), 'utf8')))) : '';
}

async function main() {
  const threads = existsSync(READ) ? readdirSync(READ).map((file) => JSON.parse(readFileSync(join(READ, file), 'utf8')) as Thread) : [];
  const wanted = threads
    .map((thread) => ({ thread, id: thread.id.slice('youtube:'.length) }))
    .filter(({ thread, id }) => {
      const known = readVideo('youtube', id);
      return thread.at >= oldest() && (!known || (known.spoken !== '' && !isTimed(known)));
    });
  let left = Number(flag('--ask') ?? 40);
  mkdirSync(RAW, { recursive: true });
  let refused = false;
  let withTimes = 0;
  for (const { thread, id } of wanted) {
    const [description, plain = ''] = thread.text.split(SPOKEN);
    let spoken = '';
    if (plain && !refused && left-- > 0) {
      spoken = await timed(id).catch((error) => {
        const reason = String((error as { stderr?: string }).stderr || (error as Error).message);
        // YouTube asks this address to prove it is a person: never insist.
        refused = /not a bot|429/i.test(reason);
        if (refused) console.warn('YouTube refuses more reads for now: the rest goes without times');
        return '';
      });
    }
    if (spoken) withTimes++;
    saveVideo({ id, platform: 'youtube', creator: thread.channel, at: thread.at, caption: `${thread.title}\n${description.trim()}`, spoken: spoken || plain });
  }
  rmSync(RAW, { recursive: true, force: true });
  console.log(`${wanted.length} YouTube videos taken, ${withTimes} with times`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
