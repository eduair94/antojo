# Antojo

**Dónde comer cada plato en Uruguay, y a qué precio.**

Antojo is a dish-first food directory for Uruguay. You search for a dish (a milanesa, a chivito, a ramen, a basterma) and get the places that sell it, ranked by price, near a barrio, a city or your own location. Every dish has a page with real photos from the menus, its market price per city and barrio, and similar dishes. Every place has its menu with photos, prices and price changes. A low-cost AI pass labels every product of every menu, which powers the detailed search (type of food, cuisine, rarity, diet, pieces per line) and the list of exotic and uncommon dishes.

Live site: https://antojate.uy (the old `antojo.cambio-uruguay.com` and `antojo.digitalshopuy.com` redirect there).

## Data

Prices come from the public online menus of restaurants in Uruguay, read periodically and served by a separate catalog API ([OpenAPI docs](https://menuapi.digitalshopuy.com/docs)). Antojo has no affiliation with any delivery app or restaurant. Prices can be out of date: every row shows when it was seen.

Favorites (`/favoritos`, the heart on places, dishes and menu lines) are kept the same way as the addresses: in the browser, and in the account when signed in. Each one has its buttons to order in one tap: call, WhatsApp, the place's website or PedidosYa.

Delivery addresses stay in the visitor's browser, and in their account when they sign in with Google (Firebase Auth and Firestore, rules in `firestore.rules`). Street search uses the address service of [IDE Uruguay](https://direcciones.ide.uy), which knows door numbers, and [OpenStreetMap](https://www.openstreetmap.org/copyright) through Nominatim, via the site's own cached route `/api/direcciones`. With an address, a dish page opens with the places near it (`/api/cerca`), and every place says whether it is near before the call. A delivery search shows places within 3 km of the address: the catalog has no delivery zones, so the restaurant confirms delivery when ordering.

The map (`/mapa`) answers "who sells milanesas near me": type a dish (or open it from a dish page), use your location or a saved address, and every place within the radius appears with its cheapest price on the pin; filter by open now, price ceiling, delivery or pickup, direct orders and discounts. OpenStreetMap tiles from OpenFreeMap, no key.

The restaurant directory (`/restaurantes`) lists every place to eat in Uruguay that Google Maps shows (restaurants, parrillas, pizzerías, cafés, bars, bakeries, ice-cream shops), including the ones that are not on any delivery app, with phone, hours, address and Google rating. The catalog API harvests them (`/v1/places`) and links each one to its delivery-app branch when the name matches and they are close on the map; those link to their menu with prices. Contacts on a branch page fall back to Google Maps when OpenStreetMap has no phone.

Every branch and place page has a "Cómo pedir" card: whether it is open right now (from the delivery app's hours, else Google Maps'), delivery and pickup, every way to order (delivery app, phone, WhatsApp, website, Instagram) and whether it reaches the visitor's saved address, on a map ([MapLibre](https://maplibre.org/) with [OpenFreeMap](https://openfreemap.org/) tiles, © OpenMapTiles, data © OpenStreetMap). No source publishes delivery areas, so the area is an estimate of 3 km and the page says so.

Restaurant phone numbers, WhatsApp, websites and Instagram come from [OpenStreetMap](https://www.openstreetmap.org/copyright) (ODbL), matched to a branch by name and a distance under 150 m, so a visitor can order directly. Brands that take delivery orders only through apps are listed by hand in `data/app-only.json`. Wrong contacts are fixed on OpenStreetMap; the page links there.

The data page (`/analiticas`) aggregates all of this for restaurants and diners: the price spread of six everyday dishes, a price index per Montevideo barrio, how many places sell each dish per barrio, the typical price per kind of dish, cuisine and drink (from the taxonomy index), how much menus rose since the previous reading, and places to eat by kind and city (Google Maps). Every chart prints its sample size and caveats; sections that need the catalog show a notice when it cannot be read.

Curated dish pictures are AI-generated reference illustrations and are labelled as such. Photos inside listings and galleries belong to each restaurant. Dish descriptions written by the classifier say so on the page.

## Stack

- [Next.js](https://nextjs.org) 16 (App Router, server components, ISR every 30 min), TypeScript, React 19.
- [Tailwind CSS](https://tailwindcss.com) v4 and [shadcn/ui](https://ui.shadcn.com) (Radix) components in `components/ui`. Theme tokens (oklch) in `app/globals.css`.
- [Motion](https://motion.dev) for animations (lazy `domAnimation` bundle, reduced motion respected).
- Gallery: shadcn Carousel (Embla) inside a Dialog; search suggestions: cmdk.
- [Firebase](https://firebase.google.com) Auth (Google sign-in) and Firestore lite, imported only when a visitor signs in.
- Analytics and monitoring: on the production deployment, Google Analytics 4, Microsoft Clarity (product events mirrored as Clarity custom events) and Sentry (ids in `lib/site.ts` `TRACKING`). A delivery address's coordinates never leave the browser: reported URLs drop `lat`/`lng`, Clarity stops while they are in the URL, Sentry scrubs them (`lib/tracking-url.ts`, `lib/sentry-scrub.ts`).
- Dish taxonomy: Claude Haiku 5.5 with structured outputs (`scripts/taxonomy`), output committed as JSON in `data/taxonomy`.
- Tests: Vitest (`tests/`), unit tests for the pure modules.

## Running it

```bash
cp .env.example .env.local   # set CATALOG_API_KEY
npm ci
npm run dev
```

| Variable             | Purpose                                                                                                                      |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `CATALOG_API_URL`    | Base URL of the catalog API.                                                                                                 |
| `CATALOG_API_KEY`    | API key, sent as `X-API-Key`. Server-side only: it never reaches the browser.                                                |
| `SITE_URL`           | Public URL, used for canonicals, the sitemap and Open Graph.                                                                 |
| `CATALOG_STORE_DIR`  | Optional folder for the last good answer to each catalog request, shown when the catalog does not answer.                    |
| `CLAUDE_CREDIT_KEYS` | Only for the taxonomy scripts: `label=key,label=key` (or `ANTHROPIC_API_KEY`). Put it in `.env.taxonomy`, which git ignores. |

`CLAUDE_CLI_API_KEY` is optional in the same scripts and file: after the credit keys, it uses the owner's Claude subscription through the project's api-only gateway key.

Without a catalog key the site still builds: pages render a "no pudimos leer los precios" notice and revalidate later.

| Script                                          | What it does                                                                                                                                                                                                                                                                                                               |
| ----------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run typecheck`                             | Route types + `tsc --noEmit`.                                                                                                                                                                                                                                                                                              |
| `npm test`                                      | Vitest unit tests.                                                                                                                                                                                                                                                                                                         |
| `npm run format` / `format:check`               | Prettier.                                                                                                                                                                                                                                                                                                                  |
| `npm run taxonomy`                              | Full taxonomy refresh: dump the catalog and the restaurants' own menus, classify new product names, merge dish names that are the same dish, review each dish (labels, rarity, misfiled names), rebuild the index, describe new dishes. Only new names and unreviewed dishes cost money (Claude Haiku 5.5: cents per run). |
| `npm run taxonomy:review -- --redo`             | Review every dish again (after a change to the review prompt).                                                                                                                                                                                                                                                             |
| `npm run taxonomy:review -- --only-drinks`      | Review only the drinks (same flag on `taxonomy:consolidate`); dishes keep their verdicts and merges.                                                                                                                                                                                                                       |
| `npm run taxonomy:review -- --recheck-rare`     | Judge again only the dishes rated rare or exotic (after a change to the rarity rules).                                                                                                                                                                                                                                     |
| `npm run taxonomy:classify -- --redo "<regex>"` | Re-label known names after a prompt fix.                                                                                                                                                                                                                                                                                   |
| `npm run tops`                                  | Refresh the rankings of `/tops`: read new Reddit threads, extract opinions, match names with the catalog, count. Needs `.env.tops` and `.env.taxonomy`; only new comments and names are asked, through the owner's Claude subscription (`CLAUDE_CLI_API_KEY`), never paid credits.                                         |
| `npm run creators`                              | Refresh the videos of food creators shown on each place's page: read new TikTok, Instagram and YouTube videos, extract opinions, match them with the catalog. Needs `yt-dlp`, `.env.tops` (`IGAPI_URL`, `IGAPI_ANTOJO_KEY`), `.env.taxonomy` and a recent `npm run tops:catalog`; same Claude subscription.                |
| `npm run contacts`                              | Rebuild `data/contacts.json` from OpenStreetMap (one Overpass query, cached a day in `.cache/contacts`). Commit the result.                                                                                                                                                                                                |
| `npm run indexnow`                              | Tell Bing and the other IndexNow engines about every URL of the live sitemap (key in `lib/indexnow.ts`, served from `public/<key>.txt`). `-- --dry-run` only counts. Run it after a deploy that adds pages.                                                                                                                |

## Layout

```
app/                 routes: /, /buscar, /platos, /tops, /tops/[comida] (and its /todas-las-fuentes), /videos, /exoticos, /bebidas, /categoria/[slug], /cocina/[slug],
                     /plato/[slug], /plato/[slug]/[zona], /bebida/[slug], /local/[id], /barrios, /barrio/[slug],
                     /ciudad/[slug], /restaurantes, /restaurantes/[ciudad], /restaurantes/[ciudad]/[tipo],
                     /restaurante/[slug], /cadenas, /cadena/[slug], /mapa, /subas, /analiticas, /negocios, /desarrolladores, /llms.txt, /llms-full.txt, /sugerencias.json, /api/direcciones, /api/cerca,
                     /api/feedback, /og/<page path>.jpg (the share card of each page), /manifest.webmanifest
components/ui        shadcn primitives (generated; edit only to change the design system)
components/layout    header, nav (desktop, mobile sheet, bottom tab bar), the phone chrome that leaves on scroll, footer,
                     breadcrumbs, page headers, chip lists, JSON-LD
components/motion    motion provider and reveal-on-scroll helpers
components/address   delivery addresses: browser store, address dialog, header button, delivery pill
components/auth      Google sign-in (Firebase, loaded on demand) and the account copy of the addresses
components/favorites The heart, the saved list and its account copy
components/order     Buttons to order in one tap
components/feedback  "¿Algo para mejorar?": the footer and menu entries, the page's one dialog (lazy chunk), deep links
components/dish      dish cards, dish explorer (in-page filters), offer list, dish and zone views, photo strip, price changes
components/gallery   photo lightbox (one photo at a time, swipe/arrows/keys)
components/search    search box with suggestions, filters form (basic + advanced), quick filter pills, filter sheet, locate button
components/tops      the rankings of /tops: tier board, cards, sources, and the links to them from dishes and places
components/creators  videos of food creators on a place's page: cards and the platform's player
components/vendor    menu browser (sections, filter, photos), direct-order contacts
components/place     places to eat from Google Maps: list rows and the directory's filter form
components/analytics analytics loader, page views, tracked links
components/developers copyable snippets of /desarrolladores
components/insights  charts of /analiticas (bar lists, ranges, diverging bars, heat tables; server-rendered HTML, no chart library) and its sections
lib/                 catalog client (server-only), dish model, search URL model, dish list filters, addresses, geocoding,
                     data helpers, taxonomy reader, formatting, locations, analytics events, page metadata (seo.ts)
lib/og               share cards: what each page's card says (cards.ts) and how it is painted (draw.tsx)
assets/og            backdrop and fonts of the share cards
scripts/taxonomy     catalog dump → classify → consolidate → review → index → describe
scripts/tops         people's opinions → rankings: reddit → extract → catalog → resolve → build; `carta.ts` ranks the foods nobody talks about from the menus
data/tops            tops.json: two rankings per food, by what people say and by every source (counts and links to the sources, never who said what), plus the rankings that come from the menus
scripts/creators     food creators' videos → opinions per place: tiktok, instagram, youtube → read → link → build
data/creators        videos.json: which videos talk about each place and what they say, in our words
data/taxonomy        names.json (refined label per product name), dishes.json (index of dishes and drinks), summaries.json,
                     aliases.json (merged dish names), reviews.json (Haiku review), redirects.json
                     (merged dish slugs, 301), overrides.json (hand fixes, win over everything)
tests/               Vitest unit tests
plugins/antojo       Claude Code plugin: the Agent Skill (skills/antojo: SKILL.md, a stdlib Python CLI, references) + the remote MCP server
.claude-plugin       Claude Code marketplace (one plugin: plugins/antojo)
```

See `AGENTS.md` for the conventions to follow when editing.

## For developers and AI agents

The catalog behind the site is open to other programs, described on `/desarrolladores` (content in `lib/developers.ts`) and in `/llms.txt` + `/llms-full.txt` (Spanish, [llmstxt.org](https://llmstxt.org); text in `lib/llms-text.ts`, counts from `lib/llms.ts`, regenerated at most every 30 min):

- **REST API**: `https://menuapi.digitalshopuy.com` ([docs](https://menuapi.digitalshopuy.com/docs)). No key needed for 30 requests per minute per IP; a key in `X-API-Key` raises it to 120.
- **Remote MCP server**: `https://menuapi.digitalshopuy.com/mcp` (Streamable HTTP, no key, 11 read-only tools). Lives in the catalog API's repository, not here.
- **Agent Skill** (`plugins/antojo/skills/antojo`): install with `npx skills add eduair94/antojo`, or in Claude Code `/plugin marketplace add eduair94/antojo` then `/plugin install antojo@antojo` (skill + MCP server), or upload [antojo-skill.zip](https://github.com/eduair94/antojo/releases/download/skill/antojo-skill.zip) in Claude. The workflow `.github/workflows/skill.yml` tests the script against the live API on Python 3.10 and 3.13 and republishes the zip on the fixed `skill` release on every change under `plugins/`.

## Deploy

Pushes to `main` run CI (format check, typecheck, tests, build) on GitHub Actions; when it passes, the `deploy` job builds the commit on box13 (a Contabo VPS of the owner) and switches the site to it, behind a Cloudflare Tunnel. How it works, the one-time setup and how to roll back: [deploy/box13/README.md](deploy/box13/README.md).

## License

[MIT](LICENSE). The fonts are under the SIL Open Font License.
