/**
 * IndexNow (https://www.indexnow.org): tells Bing, Yandex, Seznam and Naver
 * which pages exist or changed, instead of waiting for their crawlers. Bing's
 * index also feeds ChatGPT search and Copilot. The key is public by design:
 * the engines check that `public/<key>.txt` on this host holds it.
 */
export const INDEXNOW_KEY = '739a842d5846b2c43379368e990905b0';

export const INDEXNOW_ENDPOINT = 'https://api.indexnow.org/indexnow';

/** The protocol accepts at most 10,000 URLs per request. */
export const INDEXNOW_BATCH = 10_000;

/** Every `<loc>` of a sitemap that belongs to `host`, without duplicates, in order. */
export function sitemapUrls(xml: string, host: string): string[] {
  const urls = new Set<string>();
  for (const match of xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)) {
    const url = match[1].replace(/&amp;/g, '&');
    try {
      if (new URL(url).host === host) urls.add(url);
    } catch {
      // Not a URL: skip it.
    }
  }
  return [...urls];
}

/** The request bodies that submit `urls` for `origin` (e.g. https://antojo.cambio-uruguay.com). */
export function indexNowBodies(origin: string, urls: string[], key = INDEXNOW_KEY, size = INDEXNOW_BATCH) {
  const { host } = new URL(origin);
  const bodies = [];
  for (let start = 0; start < urls.length; start += size) {
    bodies.push({ host, key, keyLocation: `${origin}/${key}.txt`, urlList: urls.slice(start, start + size) });
  }
  return bodies;
}
