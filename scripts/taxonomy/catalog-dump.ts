/**
 * Step 1 of the taxonomy: read every current product of the catalog API into
 * .cache/taxonomy/products.json (git-ignored). Prices stay out of git.
 *
 *   npx tsx scripts/taxonomy/catalog-dump.ts
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { CACHE_DIR, PRODUCTS_FILE, env, type DumpedProduct } from './common';

const PAGE_SIZE = 100;
const CONCURRENCY = 4;

interface Hit {
  product: { id: string; name: string; description: string | null; section: string | null; price: number | null; image: string | null; observedAt: string };
  vendor: { id: string; city: string | null };
}

async function page(base: string, key: string, number: number): Promise<{ items: Hit[]; total: number }> {
  for (let attempt = 0; ; attempt++) {
    let response: Response;
    try {
      response = await fetch(`${base}/v1/products?limit=${PAGE_SIZE}&page=${number}`, { headers: { 'X-API-Key': key, Accept: 'application/json' } });
      if (response.ok) return (await response.json()) as { items: Hit[]; total: number };
    } catch (error) {
      // Dropped connections happen on long runs: retry like a 5xx.
      if (attempt >= 5) throw error;
      await new Promise((resolve) => setTimeout(resolve, 1000 * 2 ** attempt));
      continue;
    }
    if ((response.status === 429 || response.status >= 500) && attempt < 5) {
      await new Promise((resolve) => setTimeout(resolve, 1000 * 2 ** attempt));
      continue;
    }
    throw new Error(`catalog ${response.status} on page ${number}`);
  }
}

async function main() {
  const base = env('CATALOG_API_URL', 'https://menuapi.digitalshopuy.com').replace(/\/+$/, '');
  const key = env('CATALOG_API_KEY');
  const first = await page(base, key, 1);
  const pages = Math.ceil(first.total / PAGE_SIZE);
  console.log(`${first.total} products, ${pages} pages`);

  const hits: Hit[] = [...first.items];
  let next = 2;
  await Promise.all(
    Array.from({ length: CONCURRENCY }, async () => {
      while (next <= pages) {
        const number = next++;
        hits.push(...(await page(base, key, number)).items);
        if (number % 50 === 0) console.log(`page ${number}/${pages}`);
      }
    }),
  );

  const seen = new Set<string>();
  const products: DumpedProduct[] = [];
  for (const { product, vendor } of hits) {
    const id = `${vendor.id}:${product.id}`;
    if (seen.has(id)) continue;
    seen.add(id);
    products.push({
      id: product.id,
      vendorId: vendor.id,
      city: vendor.city,
      name: product.name,
      description: product.description,
      section: product.section,
      price: product.price,
      image: product.image,
    });
  }
  await mkdir(CACHE_DIR, { recursive: true });
  await writeFile(PRODUCTS_FILE, JSON.stringify(products));
  console.log(`wrote ${products.length} products to ${PRODUCTS_FILE}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
