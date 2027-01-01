/**
 * Step 1 of the taxonomy: read every current product of the catalog API, and
 * every item of restaurants' own menus and every dish known without a price, into .cache/taxonomy/products.json
 * (git-ignored). Prices stay out of git.
 *
 *   npx tsx scripts/taxonomy/catalog-dump.ts
 *
 * Reads /v1/products/export and /v1/place-products/export page by page with
 * their cursor: each page continues where the last one ended. Paging /v1/products with page=N made the catalog
 * sort everything again for each page; a full dump that way took the API down
 * on 2026-12-21, and it stops at page 1000 anyway (143k products then).
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { appHandover } from '../../lib/delivery';
import { CACHE_DIR, PRODUCTS_FILE, REPEATED_FILE, env, type DumpedProduct } from './common';
import { ownMenuProducts, repeatedProducts, unpricedProducts, type OwnMenuItem, type UnpricedItem } from './own-menus';

const PAGE_SIZE = 1000;
const RETRIES = 5;

interface Hit {
  product: { id: string; name: string; description: string | null; section: string | null; price: number | null; image: string | null; observedAt: string };
  vendor: { id: string; city: string | null; deliveryMethods: string[] };
}

interface ExportPage<T> {
  items: T[];
  next: string | null;
}

async function exportPage<T>(url: string, key: string): Promise<ExportPage<T>> {
  for (let attempt = 0; ; attempt++) {
    let response: Response;
    try {
      response = await fetch(url, { headers: { 'X-API-Key': key, Accept: 'application/json' } });
      if (response.ok) return (await response.json()) as ExportPage<T>;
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
    throw new Error(`catalog ${response.status} at ${url}`);
  }
}

/** Every item of an export, page after page. */
async function* readExport<T>(endpoint: string, key: string): AsyncGenerator<T> {
  let after: string | null = null;
  let count = 0;
  for (let pages = 1; ; pages++) {
    const page: ExportPage<T> = await exportPage(`${endpoint}?limit=${PAGE_SIZE}${after ? `&after=${encodeURIComponent(after)}` : ''}`, key);
    yield* page.items;
    count += page.items.length;
    if (pages % 20 === 0) console.log(`${count} items after ${pages} pages`);
    if (!page.next) return;
    after = page.next;
  }
}

async function main() {
  const base = env('CATALOG_API_URL', 'https://menuapi.digitalshopuy.com').replace(/\/+$/, '');
  const key = env('CATALOG_API_KEY');

  const app: DumpedProduct[] = [];
  for await (const { product, vendor } of readExport<Hit>(`${base}/v1/products/export`, key)) {
    app.push({
      id: product.id,
      vendorId: vendor.id,
      city: vendor.city,
      name: product.name,
      description: product.description,
      section: product.section,
      price: product.price,
      image: product.image,
      delivers: appHandover(vendor.deliveryMethods)?.delivery ?? null,
    });
  }
  const items: OwnMenuItem[] = [];
  for await (const item of readExport<OwnMenuItem>(`${base}/v1/place-products/export`, key)) items.push(item);
  const own = ownMenuProducts(items, app);
  // After the app's: a dish shows the app's photos first, which the photo model has looked at.
  const priced = [...app, ...own];
  const named: UnpricedItem[] = [];
  for await (const item of readExport<UnpricedItem>(`${base}/v1/place-dishes/export`, key)) named.push(item);
  const unpriced = unpricedProducts(named, priced);
  const products = [...priced, ...unpriced];
  console.log(`${app.length} products on the app, ${own.length} more on own menus (${items.length} items read), ${unpriced.length} without a price (${named.length} read)`);

  await mkdir(CACHE_DIR, { recursive: true });
  await writeFile(PRODUCTS_FILE, JSON.stringify(products));
  const repeated = repeatedProducts(items, app);
  await writeFile(REPEATED_FILE, JSON.stringify(repeated));
  console.log(`wrote ${products.length} products to ${PRODUCTS_FILE}, and apart ${repeated.length} of own menus that the app lists too`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
