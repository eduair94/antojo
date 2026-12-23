/**
 * Reads the reels of the creators in accounts.ts through the owner's Instagram
 * API (IGAPI_URL and IGAPI_ANTOJO_KEY in .env.tops): caption and date; what is
 * said is not available. Its accounts are few and shared: one read at a time,
 * far apart, and it stops when the API fails twice in a row.
 *
 *   npx tsx scripts/creators/instagram.ts [--only <handle>] [--pages 3]
 */
import { env } from '../taxonomy/common';
import '../tops/common'; // Loads .env.tops.
import { INSTAGRAM } from './accounts';
import { day, flag, hasVideo, oldest, saveVideo } from './common';

const PACE = 25_000;

interface Reels {
  items: { code: string; caption: string | null; takenAt: number }[];
  nextMaxId?: string | null;
}

async function reels(username: string, maxId?: string): Promise<Reels> {
  const response = await fetch(`${env('IGAPI_URL').replace(/\/+$/, '')}/api/user/reels?${new URLSearchParams({ username, ...(maxId ? { maxId } : {}) })}`, {
    headers: { authorization: `Bearer ${env('IGAPI_ANTOJO_KEY')}` },
    signal: AbortSignal.timeout(90_000),
  });
  const body = (await response.json().catch(() => null)) as { data?: Reels } | null;
  if (!response.ok || !body?.data?.items) throw new Error(`Instagram API ${response.status}`);
  return body.data;
}

async function main() {
  const pages = Number(flag('--pages') ?? 3);
  let saved = 0;
  let failures = 0;
  for (const handle of INSTAGRAM.filter((name) => !flag('--only') || name === flag('--only'))) {
    let cursor: string | undefined;
    let fresh = 0;
    for (let page = 0; page < pages; page++) {
      try {
        const { items, nextMaxId } = await reels(handle, cursor);
        failures = 0;
        const unread = items.filter(({ code, caption, takenAt }) => caption?.trim() && day(takenAt) >= oldest() && !hasVideo('instagram', code));
        for (const { code, caption, takenAt } of unread)
          saveVideo({ id: code, platform: 'instagram', creator: `@${handle}`, at: day(takenAt), caption: caption!.trim(), spoken: '' });
        fresh += unread.length;
        cursor = nextMaxId ?? undefined;
        // Nothing new on this page: the older ones were read before.
        if (!cursor || unread.length === 0) break;
      } catch (error) {
        console.warn(`@${handle}: ${(error as Error).message}`);
        if (++failures >= 2) {
          console.warn('The Instagram API does not answer: the rest waits for the next run');
          console.log(`${saved + fresh} reels read now`);
          return;
        }
        break;
      } finally {
        await new Promise((resolve) => setTimeout(resolve, PACE));
      }
    }
    saved += fresh;
    console.log(`@${handle}: ${fresh} new reels`);
  }
  console.log(`${saved} reels read now`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
