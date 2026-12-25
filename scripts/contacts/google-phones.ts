/**
 * The phone of every catalog branch as Google Maps lists it, and a record of
 * the branches we searched without finding one. Writes
 * data/google-phones.json, which the site reads (lib/contacts.ts).
 *
 *   npx tsx scripts/contacts/google-phones.ts [--refresh-days 30] [--limit N]
 *       [--proxies-file f] [--concurrency 4] [--delay-ms 1500]
 *
 * Two sources, in this order:
 *  1. The catalog's own Google Maps places (`/v1/places?on_pedidosya=true`):
 *     branches it already matched to a place. Phone, website and Instagram,
 *     copied on every run, no search (`--limit 0` does only this).
 *  2. Every other branch is searched on Google Maps by its name around its
 *     point (lib/google-maps-search.ts). A branch searched in the last
 *     `--refresh-days` days is skipped, so a weekly run only searches the
 *     branches that are new: the first run is the long one. New branches go
 *     first, then the oldest searches, so `--limit` spreads a refresh over
 *     several runs without holding a new branch back.
 *
 * A search that fails (block page, network) records nothing: "searched, no
 * phone" is only written for an answer Google Maps actually gave. The run
 * stops after MAX_FAILURES_IN_A_ROW and keeps what it has; run it again later.
 *
 * Without `--proxies-file` the searches leave from this machine, one every
 * `--delay-ms`: fine for a weekly run of a few dozen new branches. For the
 * first run or a full refresh pass a file with one `http://user:pass@host:port`
 * per line (the datacenter pool the catalog's own harvest uses) and a
 * `--concurrency`. Name, phone and link only, credited to Google Maps on the
 * site; never review texts or photos.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { ProxyAgent, fetch as proxyFetch } from 'undici';
import { distanceMeters, namesMatch } from '../../lib/contact-match';
import { MapsSearchError, mapsPlaceUrl, mapsSearchUrl, parseMapsSearch, pickPlace, searchQueries, type MapsPlace } from '../../lib/google-maps-search';
import type { PhoneSearchEntry, PhoneSearchFile } from '../../lib/phone-search';
import { ROOT, readJson } from '../taxonomy/common';
import { branches, catalogPages, type Branch } from './branches';

const OUTPUT = join(ROOT, 'data', 'google-phones.json');
/** Every match of the run, and for a branch without one the nearest listing of the same name, for a look before committing (git-ignored). */
const REPORT = join(ROOT, '.cache', 'contacts', 'google-phones-report.tsv');
const ATTEMPTS = 3;
const REQUEST_MS = 20_000;
const MAX_FAILURES_IN_A_ROW = 15;
const SAVE_EVERY = 100;
const HEADERS = {
  'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  'accept-language': 'es-UY,es;q=0.9',
};

function arg(name: string): string | undefined {
  const index = process.argv.indexOf(`--${name}`);
  return index > 0 ? process.argv[index + 1] : undefined;
}

const numberArg = (name: string, fallback: number) => {
  const value = Number(arg(name));
  return Number.isFinite(value) && value >= 0 ? value : fallback;
};

/** Today in Uruguay, YYYY-MM-DD. */
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Montevideo' }).format(new Date());

/** Days since noon (Uruguay) of a day; 0 for today, so `--refresh-days 0` searches everything again. */
const daysSince = (day: string) => Math.max(0, (Date.now() - new Date(`${day}T15:00:00Z`).getTime()) / 86_400_000);

/**
 * Rejects when `work` has not settled in time. The request's own abort timer
 * does not keep Node alive, and a proxy that stops answering mid-request left
 * the run with nothing pending: it ended at once, with no error and exit 0.
 * This timer does keep it alive, and frees the worker.
 */
function deadline<T>(work: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new MapsSearchError(`no answer in ${ms} ms`)), ms);
    work.then(resolve, reject).finally(() => clearTimeout(timer));
  });
}

interface CatalogPlace {
  name: string;
  phone: string | null;
  website: string | null;
  instagram: string | null;
  vendorIds: string[];
}

/** Branch id → the place the catalog matched it to; with several, one with a phone. */
async function catalogMatches(): Promise<Map<string, CatalogPlace>> {
  const places = await catalogPages<CatalogPlace>('/v1/places', { on_pedidosya: 'true', sort: 'name' });
  const matches = new Map<string, CatalogPlace>();
  for (const place of places) {
    for (const id of place.vendorIds) {
      if (!matches.get(id)?.phone) matches.set(id, place);
    }
  }
  return matches;
}

class Searcher {
  requests = 0;
  failures = 0;
  private agents = new Map<string, ProxyAgent>();

  constructor(private readonly proxies: string[]) {}

  private agent(): ProxyAgent | undefined {
    if (!this.proxies.length) return undefined;
    const proxy = this.proxies[Math.floor(Math.random() * this.proxies.length)];
    let agent = this.agents.get(proxy);
    if (!agent) this.agents.set(proxy, (agent = new ProxyAgent({ uri: proxy, connect: { timeout: 10_000 } })));
    return agent;
  }

  /** The places Google Maps answers for one query; throws when it gave no answer after every attempt. */
  async places(query: string, point: { lat: number; lng: number }): Promise<MapsPlace[]> {
    let lastError: unknown;
    for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
      this.requests++;
      try {
        return await deadline(this.read(query, point), REQUEST_MS + 5_000);
      } catch (error) {
        lastError = error;
        this.failures++;
      }
    }
    throw lastError;
  }

  private async read(query: string, point: { lat: number; lng: number }): Promise<MapsPlace[]> {
    const response = await proxyFetch(mapsSearchUrl(query, point), { headers: HEADERS, dispatcher: this.agent(), signal: AbortSignal.timeout(REQUEST_MS) });
    if (!response.ok) throw new MapsSearchError(`HTTP ${response.status}`);
    return parseMapsSearch(await response.text());
  }

  async close() {
    await Promise.all([...this.agents.values()].map((agent) => agent.close().catch(() => undefined)));
  }
}

function entryOf(branch: Branch, match: ReturnType<typeof pickPlace>, at: string): PhoneSearchEntry {
  if (!match) return { via: 'search', at, branch: branch.name };
  const { place, meters, by } = match;
  const maps = mapsPlaceUrl(place);
  return {
    via: 'search',
    at,
    branch: branch.name,
    name: place.name,
    ...(by === 'address' ? { host: true as const } : {}),
    meters,
    ...(place.phone ? { phone: place.phone } : {}),
    ...(place.website ? { website: place.website } : {}),
    ...(place.instagram ? { instagram: place.instagram } : {}),
    ...(maps ? { maps } : {}),
  };
}

/** A match (by `name`, or the place at its `address`), or for a miss the nearest listing with the branch's name: mostly the brand's other address. */
function reportLine(branch: Branch, match: ReturnType<typeof pickPlace>, seen: MapsPlace[]): string {
  if (match) return `${match.by}\t${match.meters}\t${branch.name}\t${match.place.name}\t${match.place.phone ?? ''}`;
  const elsewhere = seen
    .filter((place) => namesMatch(branch.name, place.name))
    .map((place) => ({ place, meters: Math.round(distanceMeters(branch, place)) }))
    .sort((a, b) => a.meters - b.meters)[0];
  return elsewhere ? `elsewhere\t${elsewhere.meters}\t${branch.name}\t${elsewhere.place.name}\t${elsewhere.place.phone ?? ''}` : `nothing\t\t${branch.name}\t\t`;
}

/** One branch per line, ids in order: a weekly run shows as the lines that changed. */
function serialize(file: PhoneSearchFile): string {
  const ids = Object.keys(file.vendors).sort((a, b) => Number(a) - Number(b) || a.localeCompare(b));
  const lines = ids.map((id) => `    ${JSON.stringify(id)}: ${JSON.stringify(file.vendors[id])}`);
  return `{\n  "generatedAt": ${JSON.stringify(file.generatedAt)},\n  "source": "Google Maps",\n  "vendors": {\n${lines.join(',\n')}\n  }\n}\n`;
}

async function main() {
  const refreshDays = numberArg('refresh-days', 30);
  const limit = numberArg('limit', Infinity);
  const delayMs = numberArg('delay-ms', 1500);
  const proxiesFile = arg('proxies-file');
  const proxies = proxiesFile
    ? (await readFile(proxiesFile, 'utf8'))
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean)
    : [];
  const concurrency = proxies.length ? Math.max(1, numberArg('concurrency', 4)) : 1;

  const started = Date.now();
  const [catalog, matched] = await Promise.all([branches(), catalogMatches()]);
  const previous = readJson<PhoneSearchFile>(OUTPUT, { generatedAt: '', source: 'Google Maps', vendors: {} });
  console.log(
    `${catalog.length} branches; the catalog matched ${catalog.filter((branch) => matched.has(branch.id)).length} to a Google Maps place (read in ${Date.now() - started} ms)`,
  );

  const vendors: PhoneSearchFile['vendors'] = {};
  const queue: Branch[] = [];
  for (const branch of catalog) {
    const place = matched.get(branch.id);
    const known = previous.vendors[branch.id];
    if (place) {
      vendors[branch.id] = {
        via: 'catalog',
        name: place.name,
        ...(place.phone ? { phone: place.phone } : {}),
        ...(place.website ? { website: place.website } : {}),
        ...(place.instagram ? { instagram: place.instagram } : {}),
      };
    } else if (known?.via === 'search' && known.at && daysSince(known.at) < refreshDays) vendors[branch.id] = known;
    else {
      // Kept until its new search answers, so a failed search never erases what an older one found.
      if (known?.via === 'search') vendors[branch.id] = known;
      queue.push(branch);
    }
  }
  // Branches never searched first, then the oldest searches: with --limit, a new branch never waits behind a refresh.
  const searchedAt = (branch: Branch) => (previous.vendors[branch.id]?.via === 'search' ? (previous.vendors[branch.id].at ?? '') : '');
  queue.sort((a, b) => searchedAt(a).localeCompare(searchedAt(b)));
  const batch = queue.slice(0, limit);
  console.log(
    `${queue.length} branches to search on Google Maps${batch.length < queue.length ? `, ${batch.length} in this run` : ''}${proxies.length ? `, ${proxies.length} proxies, ${concurrency} at a time` : `, one every ${delayMs} ms`}`,
  );

  const searcher = new Searcher(proxies);
  const at = today();
  const report: string[] = ['result\tmeters\tbranch\tplace\tphone'];
  // The date only moves when a line did: a run that found nothing new leaves no diff to commit.
  const before = serialize(previous);
  const save = async () => {
    if (serialize({ ...previous, vendors }) !== before) await writeFile(OUTPUT, serialize({ generatedAt: new Date().toISOString(), source: 'Google Maps', vendors }));
  };
  let done = 0;
  let unanswered = 0;
  let failuresInARow = 0;
  let next = 0;
  const searchStarted = Date.now();

  async function worker() {
    while (next < batch.length && failuresInARow < MAX_FAILURES_IN_A_ROW) {
      const branch = batch[next++];
      try {
        const seen: MapsPlace[] = [];
        for (const query of searchQueries(branch.name)) {
          seen.push(...(await searcher.places(query, branch)));
          // A listing with the branch's name ends the search; the place at its address waits for the brand's own query.
          if (pickPlace(branch, seen)?.by === 'name') break;
        }
        const match = pickPlace(branch, seen);
        vendors[branch.id] = entryOf(branch, match, at);
        report.push(reportLine(branch, match, seen));
        failuresInARow = 0;
      } catch (error) {
        unanswered++;
        failuresInARow++;
        if (unanswered <= 5) console.warn(`no answer for "${branch.name}": ${(error as Error).message}`);
      }
      if (++done % SAVE_EVERY === 0) {
        await save();
        console.log(`  ${done}/${batch.length} searched, ${searcher.requests} requests, ${Math.round((Date.now() - searchStarted) / 1000)} s`);
      }
      if (!proxies.length) await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
  await Promise.all(Array.from({ length: concurrency }, worker));
  await searcher.close();
  await save();
  await mkdir(dirname(REPORT), { recursive: true });
  await writeFile(REPORT, `${report.join('\n')}\n`);

  const entries = Object.values(vendors);
  const searched = entries.filter((entry) => entry.via === 'search');
  const count = (rows: PhoneSearchEntry[], test: (entry: PhoneSearchEntry) => boolean) => rows.filter(test).length;
  console.log(
    [
      `searched ${done} branches in ${Math.round((Date.now() - searchStarted) / 1000)} s: ${searcher.requests} requests, ${searcher.failures} failed attempts, ${unanswered} branches without an answer`,
      `catalog matches: ${entries.length - searched.length} (${count(entries, (entry) => entry.via === 'catalog' && Boolean(entry.phone))} with a phone)`,
      `searches on file: ${searched.length} (${count(searched, (entry) => Boolean(entry.phone))} with a phone, ${count(searched, (entry) => Boolean(entry.name) && !entry.phone)} listed without one, ${count(searched, (entry) => !entry.name)} not on Google Maps; ${count(searched, (entry) => Boolean(entry.host))} are the place at the branch's address under another name)`,
      `→ ${OUTPUT}; matches of this run → ${REPORT}`,
    ].join('\n'),
  );
  if (failuresInARow >= MAX_FAILURES_IN_A_ROW) {
    console.error(`Stopped: ${MAX_FAILURES_IN_A_ROW} searches in a row got no answer. Run again later; what was read is saved.`);
    process.exit(2);
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
