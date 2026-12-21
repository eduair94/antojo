/**
 * Step 1 of the taxonomy: read every current product of the catalog API into
 * .cache/taxonomy/products.json (git-ignored). Prices stay out of git.
 *
 *   npx tsx scripts/taxonomy/catalog-dump.ts
 *
 * Reads /v1/products/export page by page with its cursor: each page continues
 * where the last one ended. Paging /v1/products with page=N made the catalog
 * sort everything again for each page; a full dump that way took the API down
 * on 2026-12-21, and it stops at page 1000 anyway (143k products then).
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { CACHE_DIR, PRODUCTS_FILE, env, type DumpedProduct } from './common';

const PAGE_SIZE = 1000;
const RETRIES = 5;

interface Hit {
  product: { id: string; name: string; description: string | null; section: string | null; price: number | null; image: string | null; observedAt: string };
  vendor: { id: string; city: string | null };
}

interface ExportPage {
  items: Hit[];
  next: string | null;
}

async function exportPage(base: string, key: string, after: string | null): Promise<ExportPage> {
  const url = `${base}/v1/products/export?limit=${PAGE_SIZE}${after ? `&after=${encodeURIComponent(after)}` : ''}`;
  for (let attempt = 0; ; attempt++) {
    let response: Response;
    try {
      response = await fetch(url, { headers: { 'X-API-Key': key, Accept: 'application/json' } });
      if (response.ok) return (await response.json()) as ExportPage;
    } catch (error) {
      // Dropped connections happen on long runs: retry like a 5xx.
      if (attempt >= RETRIES) throw error;
      await new Promise((resolve) => setTimeout(resolve, 1000 * 2 ** attempt));
      continue;
    }
    if ((response.status === 429 || response.status >= 500) && attempt < RETRIES) {
      await new Promise((resolve) => setTimeout(resolve, 1000 * 2 ** attempt));
      continue;
    }
    throw new Error(`catalog ${response.status} after ${after ?? 'the start'}`);
  }
}

async function main() {
  const base = env('CATALOG_API_URL', 'https://menuapi.digitalshopuy.com').replace(/\/+$/, '');
  const key = env('CATALOG_API_KEY');

  const products: DumpedProduct[] = [];
  let after: string | null = null;
  let pages = 0;
  do {
    const page = await exportPage(base, key, after);
    for (const { product, vendor } of page.items) {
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
    after = page.next;
    if (++pages % 20 === 0) console.log(`${products.length} products after ${pages} pages`);
  } while (after);

  await mkdir(CACHE_DIR, { recursive: true });
  await writeFile(PRODUCTS_FILE, JSON.stringify(products));
  console.log(`wrote ${products.length} products to ${PRODUCTS_FILE}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
