/**
 * Reads what people say on Reddit: searches the Uruguayan communities for
 * each food (foods.ts) and saves every matching thread with all its comments
 * in .cache/tops/reddit/<id>.json. A thread already there is read again only
 * when it has new comments, so a run cut halfway goes on where it stopped.
 *
 *   npx tsx scripts/tops/reddit.ts [--food rolls-de-canela]
 *
 * Needs REDDIT_CLIENT_ID and REDDIT_CLIENT_SECRET (app-only, read-only).
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { env } from '../taxonomy/common';
import { TOPS_CACHE, type Thread, type ThreadComment } from './common';
import { FOOD_SEARCHES, GENERAL_SEARCH, MENU_FOODS } from './foods';

const DIR = join(TOPS_CACHE, 'reddit');
const SUBREDDITS = ['uruguay', 'Montevideo', 'burises', 'ROU'];
const AGENT = 'nodejs:antojo-tops:v1.0 (read-only food opinions)';
/** Reddit allows 100 requests a minute. */
const GAP_MS = 700;
const MIN_COMMENTS = 3;

interface Post {
  id: string;
  title: string;
  selftext: string;
  subreddit: string;
  permalink: string;
  author: string;
  score: number;
  num_comments: number;
  created_utc: number;
}

interface Listing {
  data?: { children?: { kind: string; data: Record<string, unknown> }[]; after?: string | null };
}

let token = '';
let last = 0;

async function signIn(): Promise<void> {
  const response = await fetch('https://www.reddit.com/api/v1/access_token', {
    method: 'POST',
    headers: {
      Authorization: `Basic ${Buffer.from(`${env('REDDIT_CLIENT_ID')}:${env('REDDIT_CLIENT_SECRET')}`).toString('base64')}`,
      'Content-Type': 'application/x-www-form-urlencoded',
      'User-Agent': AGENT,
    },
    body: new URLSearchParams({ grant_type: 'https://oauth.reddit.com/grants/installed_client', device_id: 'DO_NOT_TRACK_THIS_DEVICE' }),
  });
  if (!response.ok) throw new Error(`Reddit sign-in ${response.status}`);
  token = ((await response.json()) as { access_token: string }).access_token;
}

async function read<T>(path: string, params: Record<string, string>): Promise<T | null> {
  for (let attempt = 0; attempt < 5; attempt++) {
    if (!token) await signIn();
    const wait = last + GAP_MS - Date.now();
    last = Math.max(Date.now(), last + GAP_MS);
    if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
    const response = await fetch(`https://oauth.reddit.com${path}?${new URLSearchParams({ ...params, raw_json: '1' })}`, {
      headers: { Authorization: `Bearer ${token}`, 'User-Agent': AGENT },
      signal: AbortSignal.timeout(30_000),
    }).catch(() => null);
    if (response?.ok) return (await response.json()) as T;
    if (response?.status === 401) token = '';
    else if (response && response.status !== 429 && response.status < 500) return null;
    await new Promise((resolve) => setTimeout(resolve, Math.min(Number(response?.headers.get('retry-after')) || 2 ** attempt, 60) * 1000));
  }
  return null;
}

async function search(subreddit: string, query: string, sort: string): Promise<Post[]> {
  const listing = await read<Listing>(`/r/${subreddit}/search`, { q: query, sort, t: 'all', limit: '100', restrict_sr: '1' });
  return (listing?.data?.children ?? []).filter((child) => child.kind === 't3').map((child) => child.data as unknown as Post);
}

function flatten(listing: Listing | '' | undefined, parent: string | null, into: ThreadComment[]): void {
  if (!listing) return;
  for (const { kind, data } of listing.data?.children ?? []) {
    if (kind !== 't1') continue;
    const body = String(data.body ?? '').trim();
    const id = String(data.id);
    if (body && body !== '[deleted]' && body !== '[removed]') {
      into.push({ id, parent, author: String(data.author), score: Number(data.score ?? 0), at: new Date(Number(data.created_utc) * 1000).toISOString().slice(0, 10), text: body });
    }
    flatten(data.replies as Listing | '', id, into);
  }
}

async function main() {
  const only = process.argv.includes('--food') ? process.argv[process.argv.indexOf('--food') + 1] : null;
  mkdirSync(DIR, { recursive: true });
  const found = new Map<string, Post>();
  for (const subreddit of SUBREDDITS) {
    if (!(await read(`/r/${subreddit}/about`, {}))) {
      console.log(`r/${subreddit}: not there, skipped`);
      continue;
    }
    for (const food of [...FOOD_SEARCHES, ...MENU_FOODS, GENERAL_SEARCH].filter(({ slug }) => !only || slug === only)) {
      for (const query of food.queries) {
        // The small communities have few threads: one search finds them.
        for (const sort of subreddit === 'uruguay' ? ['relevance', 'new'] : ['relevance']) {
          for (const post of await search(subreddit, query, sort)) if (food.title.test(post.title) && post.num_comments >= MIN_COMMENTS) found.set(post.id, post);
        }
      }
    }
    console.log(`r/${subreddit}: ${found.size} threads so far`);
  }

  let saved = 0;
  for (const post of found.values()) {
    const file = join(DIR, `${post.id}.json`);
    if (existsSync(file) && (JSON.parse(readFileSync(file, 'utf8')) as Thread).total >= post.num_comments) continue;
    const answer = await read<[Listing, Listing]>(`/comments/${post.id}`, { limit: '500', depth: '10', sort: 'top' });
    if (!answer) continue;
    const comments: ThreadComment[] = [];
    flatten(answer[1], null, comments);
    const thread: Thread = {
      id: `reddit:${post.id}`,
      source: 'reddit',
      channel: `r/${post.subreddit}`,
      url: `https://www.reddit.com${post.permalink}`,
      title: post.title,
      text: post.selftext,
      author: post.author,
      score: post.score,
      at: new Date(post.created_utc * 1000).toISOString().slice(0, 10),
      total: post.num_comments,
      comments,
    };
    writeFileSync(file, JSON.stringify(thread));
    if (++saved % 50 === 0) console.log(`${saved} threads saved`);
  }
  console.log(`${found.size} threads, ${saved} read now`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
