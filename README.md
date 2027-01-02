<p align="center">
  <a href="https://antojate.uy"><img src="public/og.jpg" alt="Antojo: dónde comer cada plato en Uruguay, y a qué precio" width="720"></a>
</p>

<p align="center">
  <a href="https://antojate.uy"><b>antojate.uy</b></a> ·
  <a href="https://antojate.uy/mapa">Map</a> ·
  <a href="https://antojate.uy/desarrolladores">API and MCP</a> ·
  <a href="https://github.com/eduair94/antojo/issues">Issues</a>
</p>

<p align="center">
  <a href="https://github.com/eduair94/antojo/actions/workflows/ci.yml"><img src="https://github.com/eduair94/antojo/actions/workflows/ci.yml/badge.svg?branch=main" alt="CI status"></a>
  <a href="LICENSE"><img src="https://img.shields.io/github/license/eduair94/antojo" alt="MIT license"></a>
  <a href="https://github.com/eduair94/antojo"><img src="https://img.shields.io/github/stars/eduair94/antojo?style=flat" alt="GitHub stars"></a>
</p>

# Antojo

**Search for a dish, not a restaurant.** Antojo is a free food directory for Uruguay: type _milanesa_, _chivito_ or _ramen_ and see who sells it near you, at what price, and how to order it.

> **En español:** Antojo te dice dónde comer cada plato en Uruguay y a qué precio. Es gratis, independiente y de código abierto. Entrá a [antojate.uy](https://antojate.uy); si encontrás un error o tenés una idea, [contanos en un issue](https://github.com/eduair94/antojo/issues), en español tranquilamente.

If you find it useful, **[leave a star ⭐](https://github.com/eduair94/antojo)**: it helps other people find it.

![Map of Montevideo with the places that sell milanesa napolitana within 3 km, and the price at each one](docs/readme/mapa.webp)

|                   Rankings from people's opinions                   |                    Food prices, with the sample size                     |
| :-----------------------------------------------------------------: | :----------------------------------------------------------------------: |
| ![Tier list of the best chivitos in Uruguay](docs/readme/tops.webp) | ![Price range of six everyday dishes in Uruguay](docs/readme/datos.webp) |

**Contents:** [What it does](#what-it-does) · [Use the data](#use-the-data) · [Run it locally](#run-it-locally) · [How it works](#how-it-works) · [Project layout](#project-layout) · [Contributing](#contributing) · [Data sources and privacy](#data-sources-and-privacy) · [License](#license)

## What it does

Delivery apps are organised by restaurant and promotion. Antojo is organised by dish, and covers about 149,000 menu products from 3,350 delivery menus, plus 15,000 places to eat, on or off the apps (December 2026; [live figures](https://menuapi.digitalshopuy.com/estado/)).

- **A page per dish and drink**: every place that sells it, its typical price per city and barrio, and photos from the menus. See [chivito al pan](https://antojate.uy/plato/chivito-al-pan).
- **Two prices when there are two**: the delivery app's and the one on the restaurant's own menu, with what you save by ordering direct.
- **Ordering in a tap or two**: call, WhatsApp, the place's website or the delivery app. With your address set, it says whether the place is near before you call.
- **Card discounts**: which bank takes something off at each place, with which cards, on which days and up to how much. They come from [Cambio Uruguay](https://cambio-uruguay.com/descuentos-con-tarjeta-uruguay), and the search and the dish pages can list only the places that have one. Choose your cards once to see what you pay with them; the lists by price count it.
- **[Places with a card discount](https://antojate.uy/descuentos-con-tarjeta)**: choose your bank and the day, and see what each dish costs with your card, as a list or on a map (about 1,450 places, January 2027).
- **Ratings in one tap**: three faces on each dish of a menu, without an account. A result shows from five ratings on.
- **[Map](https://antojate.uy/mapa)** shows the lowest matching price at each place. Open it from a search or dish to keep the chosen area and shared filters. You can also filter by opening hours, delivery or pickup.
- **[Restaurants](https://antojate.uy/restaurantes)**: places on Google Maps by city, kind and cuisine ([Chinese food in Montevideo](https://antojate.uy/cocina/china/montevideo)), including the ones on no delivery app.
- **[Open now](https://antojate.uy/abierto-ahora)**: the best rated restaurants, pizzerias, bakeries and bars of Montevideo that are open this minute, by the hours they publish.
- **[Alerts](https://antojate.uy/avisos)**: follow a place, a dish or a search and get one email or push notice a day, at most, when a price changes, a menu gains dishes or another place sells it. Needs a free account.
- **[Tops](https://antojate.uy/tops)**: tier lists built by counting public opinions, with links to the conversations, and the best [gluten-free](https://antojate.uy/tops/sin-gluten), vegetarian and vegan places and dishes by what menus state. Mark the places you tried, make [your own top](https://antojate.uy/mis-tops) and share it with a link.
- **[Creator videos](https://antojate.uy/videos)**: what food creators said about each place.
- **[News](https://antojate.uy/novedades)**: what menus added, prices that moved and recent videos, every day, and a note once a week with new places, card discounts and three recommendations.
- **Diets**: where to eat [gluten free](https://antojate.uy/sin-gluten), [vegetarian](https://antojate.uy/vegetariano) or [vegan](https://antojate.uy/vegano), by city and barrio, from what each menu states; the same filter works on dishes, the search and the map. Lists by diet also take dishes whose menu does not say it but whose recipe suggests it, always marked "Preguntar" (ask the place).
- **[Exotic dishes](https://antojate.uy/exoticos)**: food that almost nobody else in the country sells.
- **[Price changes](https://antojate.uy/subas)** and **[market data](https://antojate.uy/analiticas)**: what went up, and what each barrio charges.

Antojo sells no food and takes no orders, and it is not affiliated with any delivery app or restaurant.

## Use the data

The catalog behind the site is open to other programs. No key is needed up to 30 requests per minute per IP; with a key, sent as `X-API-Key`, the limit is 120. To get one, [open an issue](https://github.com/eduair94/antojo/issues/new?title=Clave%20para%20la%20API%20de%20Antojo).

**REST API** ([docs](https://menuapi.digitalshopuy.com/docs), [OpenAPI](https://menuapi.digitalshopuy.com/openapi.json)):

```bash
curl "https://menuapi.digitalshopuy.com/v1/products?q=milanesa%20napolitana&match=name&zone=pocitos&sort=price_asc&per_vendor=1"
```

**MCP server** for AI assistants (Streamable HTTP, 11 read-only tools): `https://menuapi.digitalshopuy.com/mcp`

**Agent Skill**, so an assistant knows how to use the data:

| Assistant                               | Install                                                                                                                                      |
| --------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| Claude Code (skill and MCP server)      | `/plugin marketplace add eduair94/antojo`, then `/plugin install antojo@antojo`                                                              |
| Codex, Cursor, Gemini CLI, Copilot, ... | `npx skills add eduair94/antojo`                                                                                                             |
| Claude on web and desktop               | Upload [antojo-skill.zip](https://github.com/eduair94/antojo/releases/download/skill/antojo-skill.zip) and allow `menuapi.digitalshopuy.com` |

Client-by-client setup is on [antojate.uy/desarrolladores](https://antojate.uy/desarrolladores). For language models, the site describes itself in [`/llms.txt`](https://antojate.uy/llms.txt) and [`/llms-full.txt`](https://antojate.uy/llms-full.txt).

## Run it locally

You need Node.js 22 or newer.

```bash
git clone --depth 1 https://github.com/eduair94/antojo.git
cd antojo
npm ci
cp .env.example .env.local   # then set CATALOG_API_KEY
npm run dev                  # http://localhost:3000
```

**The site itself needs a catalog key**, even though the public API does not. [Ask for one in an issue](https://github.com/eduair94/antojo/issues/new?title=Clave%20para%20la%20API%20de%20Antojo). Without it the site still builds and starts, and the tests pass, but pages show a notice where the prices would be. That is enough for work on text, styles or the pure modules in `lib/`.

| Variable                         | Purpose                                                                                                   |
| -------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `CATALOG_API_KEY`                | Catalog API key. Server-side only: it never reaches the browser.                                          |
| `CATALOG_API_URL`                | Base URL of the catalog API.                                                                              |
| `CARD_DISCOUNTS_URL`             | Optional address of Cambio Uruguay's card discounts. Without it no place shows any.                       |
| `SITE_URL`                       | Public URL, used for canonicals, the sitemap and Open Graph.                                              |
| `CATALOG_STORE_DIR`              | Optional folder for the last good answer to each catalog request, shown when the catalog does not answer. |
| `NEXT_PUBLIC_FIREBASE_EMULATORS` | Optional host of the Firebase emulators (`localhost`), so that nothing touches the real accounts.         |
| `FOLLOWS_DIR`                    | Optional folder for what accounts follow. Without it "Seguir" answers that it is not available.           |
| `RATINGS_DIR`                    | Optional folder for the ratings of dishes. Without it, rating answers that it is not available.           |
| `ADMIN_EMAIL_SHA256`             | Optional SHA-256 of the addresses that may open `/admin`, comma-separated. Without it nobody can.         |
| `ADMIN_DIR`                      | Optional folder of the watchdog of the data sources. Without it no email is sent about them.              |

| Command                                       | What it does                                             |
| --------------------------------------------- | -------------------------------------------------------- |
| `npm run dev` / `npm run build` / `npm start` | Development server, production build, production server. |
| `npm test`                                    | Unit tests (Vitest).                                     |
| `npm run typecheck`                           | Route types and `tsc --noEmit`.                          |
| `npm run format` / `npm run format:check`     | Prettier.                                                |
| `npm run emulators`                           | Firebase emulators, to try accounts (Java 21 or newer).  |
| `npm run test:rules`                          | The Firestore rules against the emulator.                |

<details>
<summary><b>Data scripts</b> (maintainers: they need private keys, and some cost money)</summary>

<br>

Their results are committed under `data/`, so nobody needs to run them to work on the site.

| Script                                          | What it does                                                                                                                                                                                                                                                             |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `npm run taxonomy`                              | Full taxonomy refresh: dump the menus, label new product names, find the variants, merge names of the same dish, review each dish, rebuild the index, group variants under their base dish, describe new dishes, look at new photos. Only what is new is sent to Claude. |
| `npm run taxonomy:review -- --redo`             | Review every dish again, after a change to the review prompt.                                                                                                                                                                                                            |
| `npm run taxonomy:review -- --only-drinks`      | Review only the drinks (same flag on `taxonomy:consolidate`).                                                                                                                                                                                                            |
| `npm run taxonomy:review -- --recheck-rare`     | Judge again only the dishes rated rare or exotic.                                                                                                                                                                                                                        |
| `npm run taxonomy:classify -- --redo "<regex>"` | Label known names again, after a prompt fix.                                                                                                                                                                                                                             |
| `npm run tops`                                  | Refresh the rankings of `/tops`. Needs `.env.tops` and `.env.taxonomy`.                                                                                                                                                                                                  |
| `npm run weekly`                                | Write the week's note of `/novedades`. Needs `.env.local` and `.env.taxonomy`.                                                                                                                                                                                           |
| `npm run creators`                              | Refresh the creators' videos. Needs `yt-dlp`, `.env.tops`, `.env.taxonomy` and a recent `npm run tops:catalog`.                                                                                                                                                          |
| `npm run contacts`                              | Rebuild `data/contacts.json` from OpenStreetMap.                                                                                                                                                                                                                         |
| `npm run contacts:google`                       | Update `data/google-phones.json` with the phones on Google Maps.                                                                                                                                                                                                         |
| `npm run indexnow`                              | Tell Bing and the other IndexNow engines about every URL of the live sitemap. `-- --dry-run` only counts.                                                                                                                                                                |

The scripts that use Claude read `.env.taxonomy`, which git ignores: `CLAUDE_CLI_API_KEY` (a gateway to the maintainer's subscription, tried first), then `CLAUDE_CREDIT_KEYS` (`label=key,label=key`) or `ANTHROPIC_API_KEY`, and then the optional `GEMINI_API_KEY`, up to `GEMINI_MONTHLY_CAP_USD` (10) and `GEMINI_RUN_CAP_USD` (2.5). The rankings and the videos use only the first.

</details>

## How it works

```mermaid
flowchart LR
  menus["Delivery menus, restaurants' own menus, Google Maps"] --> api["Catalog API<br>(separate repository)"]
  api --> site["Antojo<br>Next.js on the server"]
  api --> agents["Your program or AI assistant<br>(REST, MCP)"]
  scripts["scripts/<br>AI labels, rankings, contacts"] --> data["data/*.json<br>committed here"]
  api --> scripts
  data --> site
  site --> visitor["Visitor's browser"]
```

- **The catalog API** collects menus and places and keeps their price history. Its code is not in this repository.
- **The site** (this repository) reads it from the server only and regenerates its pages about every 30 minutes. When the catalog does not answer, visitors get the last good answer.
- **The taxonomy** is what makes searching by dish possible: Claude labels each product name with its dish, type, cuisine, diet and rarity, and groups the variants of a dish under it (empanadas: beef, chicken, ham and cheese…). The labels are committed in `data/taxonomy`; hand fixes live in `overrides.json` and win over the model. A name that is several dishes ("New York": a roll, a cookie, a breakfast) is told apart by its menu section, in `lines.json`.
- **Product reports**: anybody can report a wrong price, dish, category, photo or description from the page. Several times a day Claude compares the open reports with the menus, and only what the menu proves is corrected (`scripts/reports`). The rest goes to the maintainer.
- **Deploys**: a push to `main` that passes CI is built and switched on without downtime, and only CI touches production. See [deploy/box13/README.md](deploy/box13/README.md).

Built with [Next.js](https://nextjs.org) 16 (App Router), React 19, TypeScript, [Tailwind CSS](https://tailwindcss.com) v4, [shadcn/ui](https://ui.shadcn.com), [MapLibre](https://maplibre.org), [Motion](https://motion.dev), [Firebase](https://firebase.google.com) (optional sign-in and saved lists) and [Vitest](https://vitest.dev).

## Project layout

| Folder            | What is in it                                                                                                                        |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `app/`            | Routes. Pages load data and compose components, nothing else.                                                                        |
| `components/`     | UI by domain (`dish`, `search`, `vendor`, `place`, `order`, `address`, `tops`, ...). `components/ui` holds the shadcn/ui primitives. |
| `lib/`            | Catalog client, dish model and the pure, tested rules: search URLs, filters, prices, opening hours, delivery.                        |
| `data/`           | Generated and hand-kept JSON: taxonomy, rankings, creator videos, contacts.                                                          |
| `scripts/`        | What writes `data/`: `taxonomy`, `reports`, `tops`, `creators`, `contacts`.                                                          |
| `tests/`          | Unit tests.                                                                                                                          |
| `plugins/antojo/` | The Agent Skill and Claude Code plugin; `.claude-plugin/` is its marketplace.                                                        |
| `deploy/box13/`   | Production setup, deploy gate and rollback.                                                                                          |
| `AGENTS.md`       | The conventions in detail, for people and coding agents.                                                                             |

## Contributing

Issues and pull requests are welcome, in Spanish or English.

- **A dish is filed wrong, or a price looks odd?** [Open an issue](https://github.com/eduair94/antojo/issues/new) with the page's address, or use "Reportar un error" at the bottom of any page.
- **A wrong phone, website or Instagram?** If the page credits OpenStreetMap, fix it there and it reaches Antojo with the next refresh. Otherwise, report it.
- **Code?** Read [AGENTS.md](AGENTS.md) first: it says where each thing goes. For something large, open an issue before you start. Then run what CI runs:

```bash
npm run format:check && npm run typecheck && npm test && npm run build
```

The build has to pass without `CATALOG_API_KEY`; CI has none. Never put a key in an issue, a commit or a screenshot.

## Data sources and privacy

- **Prices** come from menus that restaurants publish online. They can be out of date, so each one shows when it was seen.
- **Places, ratings and hours** come from Google Maps. **Phones, WhatsApp and websites** come from [OpenStreetMap](https://www.openstreetmap.org/copyright) (ODbL) first, then Google Maps.
- **Card discounts** come from [Cambio Uruguay](https://cambio-uruguay.com/descuentos-con-tarjeta-uruguay), matched to each place by name and distance. They usually hold when paying at the place. Only people who choose their cards see prices with them, and each one says so.
- **Street search** uses [IDE Uruguay](https://direcciones.ide.uy) and OpenStreetMap's Nominatim. **Map tiles** are from [OpenFreeMap](https://openfreemap.org), © OpenMapTiles, data © OpenStreetMap contributors.
- **Delivery areas are estimates**: hardly any place publishes one, so Antojo draws 3 km around the address and says so. The restaurant confirms.
- **Rankings** publish counts, a sentence in our words and links to the sources, never who said what.
- **AI** wrote the dish labels and descriptions and painted the reference pictures; the site says so where they appear.
- **What you follow** is kept on our server with your email, only to tell you what changed; it is deleted when you stop following.
- **Addresses, favorites, the dishes and places someone tried and their own tops** stay in the visitor's browser, and in their account only if they sign in. A top is public only when its author publishes it, under the name they choose. A search for places nearby sends the point to the server, without the street or who is asking. Coordinates are removed from what goes to analytics. The full policy is on [antojate.uy/privacidad](https://antojate.uy/privacidad).

## License

The code is [MIT](LICENSE). That does not cover other people's work: photos and logos shown in listings, and in the screenshots above, belong to each restaurant; OpenStreetMap data is under the ODbL; the fonts in `assets/og` are under the SIL Open Font License.
