/**
 * Reads the TikTok videos of the creators in accounts.ts: caption, date and
 * TikTok's own transcript, with yt-dlp. No account, no video downloaded. A
 * video is read once.
 *
 *   npx tsx scripts/creators/tiktok.ts [--only <handle>] [--limit 120]
 */
import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { mapLimit } from '../taxonomy/claude';
import { TIKTOK } from './accounts';
import { timedText, vttCues } from './captions';
import { CREATORS_CACHE, day, flag, hasVideo, oldest, saveVideo } from './common';

const run = promisify(execFile);
const RAW = join(CREATORS_CACHE, 'tiktok-raw');
/** Videos in one yt-dlp process: what a cut run loses. */
const BATCH = 15;
const ACCOUNTS_AT_ONCE = 3;

/** yt-dlp exits with an error when one video of many fails: what it did print still counts. */
async function ytDlp(args: string[]): Promise<string> {
  try {
    return (await run('yt-dlp', ['--no-warnings', '--ignore-errors', ...args], { maxBuffer: 64 * 1024 * 1024, timeout: 8 * 60_000, windowsHide: true })).stdout;
  } catch (error) {
    const { code, stdout } = error as { code?: string | number; stdout?: string };
    if (code === 'ENOENT') throw new Error('yt-dlp is not installed');
    return stdout ?? '';
  }
}

/** Newest first. TikTok answers with an empty list now and then: asked again. */
async function list(handle: string, limit: number): Promise<string[]> {
  for (let attempt = 0; attempt < 3; attempt++) {
    const lines = (await ytDlp(['--flat-playlist', '--playlist-end', String(limit), '--print', '%(id)s\t%(timestamp)s', `https://www.tiktok.com/@${handle}`]))
      .split(/\r?\n/)
      .filter(Boolean);
    if (lines.length > 0) {
      return lines.flatMap((line) => {
        const [id, timestamp] = line.split('\t');
        return /^\d+$/.test(id) && !(Number(timestamp) && day(Number(timestamp)) < oldest()) ? [id] : [];
      });
    }
  }
  return [];
}

function save(folder: string, handle: string, id: string): boolean {
  const file = join(folder, `${id}.info.json`);
  if (!existsSync(file)) return false;
  const info = JSON.parse(readFileSync(file, 'utf8')) as { description?: string; title?: string; timestamp?: number };
  if (!info.timestamp) return false;
  const track = readdirSync(folder).find((name) => name.startsWith(`${id}.`) && name.endsWith('.vtt'));
  const spoken = track ? timedText(vttCues(readFileSync(join(folder, track), 'utf8'))) : '';
  saveVideo({ id, platform: 'tiktok', creator: `@${handle}`, at: day(info.timestamp), caption: (info.description || info.title || '').trim(), spoken });
  return true;
}

async function main() {
  const limit = Number(flag('--limit') ?? 120);
  const handles = TIKTOK.filter((handle) => !flag('--only') || handle === flag('--only'));
  const silent: string[] = [];
  let read = 0;
  await mapLimit(handles, ACCOUNTS_AT_ONCE, async (handle) => {
    const listed = await list(handle, limit);
    if (listed.length === 0) silent.push(handle);
    const fresh = listed.filter((id) => !hasVideo('tiktok', id));
    const folder = join(RAW, handle);
    let saved = 0;
    for (let start = 0; start < fresh.length; start += BATCH) {
      const batch = fresh.slice(start, start + BATCH);
      mkdirSync(folder, { recursive: true });
      await ytDlp([
        ...['--skip-download', '--write-info-json', '--write-subs', '--sub-langs', 'spa.*', '-o', join(folder, '%(id)s.%(ext)s')],
        ...batch.map((id) => `https://www.tiktok.com/@${handle}/video/${id}`),
      ]);
      saved += batch.filter((id) => save(folder, handle, id)).length;
      rmSync(folder, { recursive: true, force: true });
    }
    read += saved;
    console.log(`@${handle}: ${listed.length} videos, ${saved} of ${fresh.length} new ones read`);
  });
  console.log(`${read} TikTok videos read now${silent.length ? `; no videos listed for ${silent.join(', ')}` : ''}`);
  // One account may be empty; every one of them means yt-dlp cannot read TikTok here (it needs curl_cffi to pass for a browser).
  if (silent.length === handles.length) throw new Error('TikTok listed no videos for any account');
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
