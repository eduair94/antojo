import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { indexNowBodies, INDEXNOW_KEY, sitemapUrls } from '@/lib/indexnow';

describe('IndexNow key', () => {
  it('is served from public/<key>.txt with nothing else in it', () => {
    expect(INDEXNOW_KEY).toMatch(/^[a-zA-Z0-9-]{8,128}$/);
    expect(readFileSync(join(process.cwd(), 'public', `${INDEXNOW_KEY}.txt`), 'utf8').trim()).toBe(INDEXNOW_KEY);
  });
});

describe('sitemapUrls', () => {
  it('reads every location of this host once, decoding entities', () => {
    const xml = `<?xml version="1.0"?><urlset>
      <url><loc>https://antojo.example/</loc></url>
      <url><loc> https://antojo.example/plato/chivito </loc></url>
      <url><loc>https://antojo.example/plato/chivito</loc></url>
      <url><loc>https://antojo.example/buscar?q=a&amp;zona=b</loc></url>
      <url><loc>https://otro.example/plato/x</loc></url>
      <url><loc>no es una url</loc></url>
    </urlset>`;
    expect(sitemapUrls(xml, 'antojo.example')).toEqual(['https://antojo.example/', 'https://antojo.example/plato/chivito', 'https://antojo.example/buscar?q=a&zona=b']);
  });
});

describe('indexNowBodies', () => {
  it('splits the URLs into requests the protocol accepts, each naming the key file', () => {
    const urls = Array.from({ length: 5 }, (_, index) => `https://antojo.example/plato/${index}`);
    const bodies = indexNowBodies('https://antojo.example', urls, 'clave123', 2);
    expect(bodies.map((body) => body.urlList.length)).toEqual([2, 2, 1]);
    expect(bodies[0]).toMatchObject({ host: 'antojo.example', key: 'clave123', keyLocation: 'https://antojo.example/clave123.txt' });
    expect(bodies.flatMap((body) => body.urlList)).toEqual(urls);
  });

  it('sends nothing for an empty sitemap', () => {
    expect(indexNowBodies('https://antojo.example', [])).toEqual([]);
  });
});
