# Antojo

**Dónde comer cada plato en Uruguay, y a qué precio.**

Antojo is a dish-first food directory for Uruguay. You search for a dish (a milanesa, a chivito, a pizza) and get the places that sell it, ranked by price, near a barrio, a city or your own location. Every dish also has a market price per city and barrio, and every place has its menu with prices and price changes.

Live site: https://antojo.digitalshopuy.com

## Data

Prices come from the public online menus of restaurants in Uruguay, read periodically and served by a separate catalog API ([OpenAPI docs](https://menuapi.digitalshopuy.com/docs)). Antojo has no affiliation with any delivery app or restaurant. Prices can be out of date: every row shows when it was seen.

Dish pictures are AI-generated reference illustrations and are labelled as such. Photos inside listings belong to each restaurant.

## Stack

- [Next.js](https://nextjs.org) 16 (App Router, server components, ISR every 30 min), TypeScript, React 19.
- Styles: a small SCSS system written for this site (`styles/`), no UI framework. Tokens in `styles/_tokens.scss`.
- Motion: [Motion](https://motion.dev) for the price ladder; it respects `prefers-reduced-motion`.
- Fonts: Berkshire Swash, Alegreya and Alegreya Sans via `next/font`.
- SEO: per-page metadata and canonicals, JSON-LD (`WebSite`, `ItemList`, `Restaurant`, `BreadcrumbList`), `sitemap.xml`, `robots.txt`.

## Running it

```bash
cp .env.example .env.local   # set CATALOG_API_KEY
npm ci
npm run dev
```

| Variable | Purpose |
| --- | --- |
| `CATALOG_API_URL` | Base URL of the catalog API. |
| `CATALOG_API_KEY` | API key, sent as `X-API-Key`. Server-side only: it never reaches the browser. |
| `SITE_URL` | Public URL, used for canonicals, the sitemap and Open Graph. |

Without a key the site still builds: pages render a "no pudimos leer los precios" notice and revalidate later.

## Layout

```
app/          routes: /, /buscar, /platos, /plato/[slug], /plato/[slug]/[zona],
              /local/[id], /barrios, /barrio/[slug], /ciudad/[slug], /subas, /negocios
components/   board, ladder, search form, header and footer
lib/          catalog client (server-only), dish list, formatting, locations
styles/       SCSS tokens and partials
assets/       image prompts (sidecar .json) and fonts used to build the Open Graph image
.impeccable/  design brief, region map and plate prompts the visual world was built from
```

## Deploy

Pushes to `main` run CI (typecheck + build) on GitHub Actions and deploy to Vercel through its Git integration.

## License

[MIT](LICENSE). The fonts are under the SIL Open Font License.
