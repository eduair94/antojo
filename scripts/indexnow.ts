/**
 * Submits every URL of the live sitemap to IndexNow (Bing, Yandex, Seznam, Naver).
 *
 *   npm run indexnow                 # the production site
 *   npm run indexnow -- --dry-run    # count the URLs, send nothing
 *
 * Run it after a deploy that adds pages (new dishes, places). Engines ignore
 * repeats of unchanged URLs, but keep it to about once a day.
 */
import { INDEXNOW_ENDPOINT, indexNowBodies, INDEXNOW_KEY, sitemapUrls } from '../lib/indexnow';
import { SITE } from '../lib/site';

async function main() {
  const dryRun = process.argv.includes('--dry-run');
  const origin = SITE.url;
  const { host } = new URL(origin);

  const keyFile = await fetch(`${origin}/${INDEXNOW_KEY}.txt`);
  if (!keyFile.ok || (await keyFile.text()).trim() !== INDEXNOW_KEY) {
    throw new Error(`${origin}/${INDEXNOW_KEY}.txt does not serve the key yet: deploy public/${INDEXNOW_KEY}.txt first.`);
  }

  const sitemap = await fetch(`${origin}/sitemap.xml`);
  if (!sitemap.ok) throw new Error(`sitemap.xml answered ${sitemap.status}`);
  const urls = sitemapUrls(await sitemap.text(), host);
  const bodies = indexNowBodies(origin, urls);
  console.log(`${urls.length} URLs of ${host} in ${bodies.length} request(s)${dryRun ? ' (dry run, nothing sent)' : ''}`);
  if (dryRun) return;

  for (const [index, body] of bodies.entries()) {
    const response = await fetch(INDEXNOW_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify(body),
    });
    // 200 = accepted, 202 = accepted while the engine validates the key.
    console.log(`request ${index + 1}/${bodies.length}: ${body.urlList.length} URLs → ${response.status} ${response.statusText}`);
    if (response.status !== 200 && response.status !== 202) {
      throw new Error(`IndexNow refused the batch: ${response.status} ${(await response.text()).slice(0, 200)}`);
    }
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
