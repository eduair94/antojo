/**
 * Direct-order contacts: matches every catalog branch to a food place on
 * OpenStreetMap (same name, at most MAX_METERS away) and keeps the phone,
 * WhatsApp, website and Instagram mapped there. Writes data/contacts.json,
 * which the site reads at build and request time.
 *
 *   npx tsx scripts/contacts/osm-contacts.ts
 *
 * OpenStreetMap data is © OpenStreetMap contributors, ODbL; the site credits it
 * wherever a contact is shown. One Overpass query per run: keep runs occasional
 * (weekly is plenty), as the public Overpass servers ask.
 */
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { cleanWebsite, distanceMeters, fixMojibake, instagramHandle, namesMatch, normalizePhone } from '../../lib/contact-match';
import type { ContactsFile, VendorContact } from '../../lib/contacts';
import { ROOT, env } from '../taxonomy/common';

/** Main server first, then a mirror; both are public and ask for occasional use. */
const OVERPASS = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter'];
/** The raw answer is cached for a day (git-ignored), so reruns while tuning the matcher do not query again. */
const CACHE = join(ROOT, '.cache', 'contacts', 'osm.json');
const CACHE_MS = 86_400_000;
const OUTPUT = join(ROOT, 'data', 'contacts.json');
/** Branch coordinates are the delivery app's; OSM nodes sit on the building. 150 m covers both on one block. */
const MAX_METERS = 150;
const PAGE_SIZE = 100;

interface Branch {
  id: string;
  name: string;
  lat: number;
  lng: number;
}

interface OsmPlace {
  id: string;
  name: string;
  lat: number;
  lng: number;
  tags: Record<string, string>;
}

async function branches(): Promise<Branch[]> {
  const base = env('CATALOG_API_URL', 'https://menuapi.digitalshopuy.com').replace(/\/+$/, '');
  const key = env('CATALOG_API_KEY');
  const result: Branch[] = [];
  for (let page = 1; ; page++) {
    const response = await fetch(`${base}/v1/vendors?limit=${PAGE_SIZE}&page=${page}&sort=name`, { headers: { 'X-API-Key': key, Accept: 'application/json' } });
    if (!response.ok) throw new Error(`catalog ${response.status} on vendors page ${page}`);
    const body = (await response.json()) as { items: Array<{ id: string; name: string | null; lat: number | null; lng: number | null }>; total: number };
    for (const item of body.items) {
      if (item.name && item.lat !== null && item.lng !== null) result.push({ id: item.id, name: fixMojibake(item.name), lat: item.lat, lng: item.lng });
    }
    if (page * PAGE_SIZE >= body.total || !body.items.length) break;
  }
  return result;
}

interface OverpassAnswer {
  elements: Array<{ type: string; id: number; lat?: number; lon?: number; center?: { lat: number; lon: number }; tags?: Record<string, string> }>;
}

async function cachedOverpass(query: string): Promise<OverpassAnswer> {
  try {
    if (Date.now() - (await stat(CACHE)).mtimeMs < CACHE_MS) return JSON.parse(await readFile(CACHE, 'utf8')) as OverpassAnswer;
  } catch {
    // No cache yet.
  }
  let lastError: unknown;
  for (const [index, server] of [...OVERPASS, ...OVERPASS].entries()) {
    if (index) await new Promise((resolve) => setTimeout(resolve, 15_000));
    try {
      const response = await fetch(server, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'Antojo/1.0 (+https://antojo.cambio-uruguay.com)' },
        body: new URLSearchParams({ data: query }),
      });
      if (!response.ok) throw new Error(`Overpass ${response.status} at ${server}`);
      const answer = (await response.json()) as OverpassAnswer;
      await mkdir(dirname(CACHE), { recursive: true });
      await writeFile(CACHE, JSON.stringify(answer));
      return answer;
    } catch (error) {
      lastError = error;
      console.warn(String(error));
    }
  }
  throw lastError;
}

async function osmPlaces(): Promise<OsmPlace[]> {
  const query = `
    [out:json][timeout:180];
    area["ISO3166-1"="UY"][admin_level=2]->.uy;
    (
      nwr(area.uy)["amenity"~"^(restaurant|fast_food|cafe|bar|pub|ice_cream|food_court)$"]["name"];
      nwr(area.uy)["shop"~"^(bakery|pastry|confectionery|deli)$"]["name"];
    );
    out center tags;`;
  const body = await cachedOverpass(query);
  return body.elements.flatMap((element) => {
    const lat = element.lat ?? element.center?.lat;
    const lng = element.lon ?? element.center?.lon;
    const tags = element.tags ?? {};
    return lat === undefined || lng === undefined || !tags.name ? [] : [{ id: `${element.type}/${element.id}`, name: tags.name, lat, lng, tags }];
  });
}

function contactOf(place: OsmPlace): Omit<VendorContact, 'branch' | 'osm' | 'osmName'> | null {
  const tags = place.tags;
  const phone = normalizePhone(tags['contact:phone'] ?? tags.phone);
  const mobile = normalizePhone(tags['contact:mobile'] ?? tags.mobile);
  // WhatsApp only when the map says so: a mobile number is not proof the place answers there.
  const whatsapp = normalizePhone(tags['contact:whatsapp'] ?? tags.whatsapp);
  const website = cleanWebsite(tags['contact:website'] ?? tags.website);
  const instagram = instagramHandle(tags['contact:instagram'] ?? tags.instagram);
  const contact = {
    ...((phone ?? mobile) ? { phone: (phone ?? mobile)! } : {}),
    ...(whatsapp ? { whatsapp } : {}),
    ...(website ? { website } : {}),
    ...(instagram ? { instagram } : {}),
  };
  return Object.keys(contact).length ? contact : null;
}

async function main() {
  const [catalog, places] = await Promise.all([branches(), osmPlaces()]);
  console.log(`${catalog.length} branches, ${places.length} OSM food places`);

  const vendors: ContactsFile['vendors'] = {};
  let named = 0;
  for (const branch of catalog) {
    const candidates = places
      .map((place) => ({ place, meters: distanceMeters(branch, place) }))
      .filter(({ place, meters }) => meters <= MAX_METERS && namesMatch(branch.name, place.name))
      .sort((a, b) => a.meters - b.meters);
    if (!candidates.length) continue;
    named++;
    const best = candidates.find(({ place }) => contactOf(place));
    if (!best) continue;
    vendors[branch.id] = { branch: branch.name, osm: best.place.id, osmName: best.place.name, ...contactOf(best.place)! };
  }

  const file: ContactsFile = { generatedAt: new Date().toISOString(), source: 'OpenStreetMap', maxMeters: MAX_METERS, vendors };
  await writeFile(OUTPUT, `${JSON.stringify(file, null, 2)}\n`);
  console.log(`${named} branches found on OpenStreetMap, ${Object.keys(vendors).length} with a contact → ${OUTPUT}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
