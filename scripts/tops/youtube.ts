/**
 * Reads YouTube videos about where to eat in Uruguay: what is said in them
 * (captions) and their comments, in .cache/tops/youtube/<id>.json. Uses
 * yt-dlp, not the API: its daily quota belongs to other jobs. A video is read
 * once; a run reads a few new ones, one at a time.
 *
 *   npx tsx scripts/tops/youtube.ts [--limit 40]
 *   npx tsx scripts/tops/youtube.ts --from <folder>   videos already saved by yt-dlp
 *
 * Without yt-dlp in the PATH it says so and leaves what was there.
 */
import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { TOPS_CACHE } from './common';
import { FOOD_SEARCHES, GENERAL_SEARCH, MENU_FOODS } from './foods';
import { captionText, ownTrack, videoThread, type Captions, type VideoInfo } from './video';

const DIR = join(TOPS_CACHE, 'youtube');
const RAW = join(TOPS_CACHE, 'youtube-raw');
const RESULTS = 15;
const run = promisify(execFile);
const ytDlp = (args: string[]) => run('yt-dlp', args, { maxBuffer: 64 * 1024 * 1024, timeout: 5 * 60_000, windowsHide: true });

/** Only from here: "la mejor hamburguesa" alone brings videos from every country. */
const HERE = /urugua|montevid|punta del este|maldonado|canelones|colonia|piri[aá]polis|la paloma|salto|paysand[uú]|rivera/i;

const read = <T>(file: string) => JSON.parse(readFileSync(file, 'utf8')) as T;

/** Saves the conversation of a video yt-dlp left in a folder; false when nothing in it can be read. */
function save(folder: string, id: string): boolean {
  const info = read<VideoInfo>(join(folder, `${id}.info.json`));
  const tracks = readdirSync(folder).flatMap((file) => (file.startsWith(`${id}.`) && file.endsWith('.json3') ? [file.slice(id.length + 1, -'.json3'.length)] : []));
  const track = ownTrack(tracks, info.language);
  const thread = videoThread(info, track ? captionText(read<Captions>(join(folder, `${id}.${track}.json3`))) : '');
  if (!thread.text && thread.comments.length === 0) return false;
  writeFileSync(join(DIR, `${id}.json`), JSON.stringify(thread));
  return true;
}

async function search(): Promise<string[]> {
  const found = new Set<string>();
  for (const food of [...FOOD_SEARCHES, ...MENU_FOODS, GENERAL_SEARCH]) {
    for (const query of food.queries.slice(0, 2)) {
      const about = HERE.test(query) ? query : `${query} uruguay`;
      const { stdout } = await ytDlp(['--flat-playlist', '--print', '%(id)s\t%(title)s', `ytsearch${RESULTS}:${about}`]).catch(() => ({ stdout: '' }));
      for (const line of stdout.split(/\r?\n/)) {
        const [id, title = ''] = line.split('\t');
        if (id && food.title.test(title) && HERE.test(title)) found.add(id);
      }
    }
  }
  return [...found];
}

async function main() {
  const flag = (name: string) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : undefined);
  mkdirSync(DIR, { recursive: true });
  const from = flag('--from');
  if (from) {
    const ids = readdirSync(from).flatMap((file) => (file.endsWith('.info.json') ? [file.slice(0, -'.info.json'.length)] : []));
    console.log(`${ids.filter((id) => save(from, id)).length} of ${ids.length} videos saved`);
    return;
  }
  if (!(await ytDlp(['--version']).catch(() => null))) {
    console.log('yt-dlp is not installed: no new videos');
    return;
  }
  const found = await search();
  const fresh = found.filter((id) => !existsSync(join(DIR, `${id}.json`))).slice(0, Number(flag('--limit') ?? 40));
  mkdirSync(RAW, { recursive: true });
  let saved = 0;
  for (const id of fresh) {
    try {
      await ytDlp([
        ...[
          '--skip-download',
          '--ignore-no-formats-error',
          '--write-info-json',
          '--write-comments',
          '--write-subs',
          '--write-auto-subs',
          '--sub-langs',
          '.*-orig,es,es-419',
          '--sub-format',
          'json3',
        ],
        ...['--extractor-args', 'youtube:comment_sort=top;max_comments=200,all,60,10', '--sleep-requests', '0.5', '--sleep-subtitles', '1'],
        ...['-o', join(RAW, '%(id)s.%(ext)s'), `https://www.youtube.com/watch?v=${id}`],
      ]);
      if (save(RAW, id)) saved++;
    } catch (error) {
      const reason = String((error as { stderr?: string }).stderr || (error as Error).message);
      // YouTube asks this address to prove it is a person: stop, never insist.
      if (/not a bot|429/i.test(reason)) {
        console.warn('YouTube refuses more reads for now: the rest waits for the next run');
        break;
      }
      console.warn(`${id}: ${reason.replace(/\s+/g, ' ').slice(-160)}`);
    }
  }
  rmSync(RAW, { recursive: true, force: true });
  console.log(`${found.length} videos, ${saved} read now`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
