# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Pinned by the owner (2026-12-16): Next.js (SSR/ISR, SEO first) with Tailwind CSS v4 and shadcn/ui (Radix) themed with the Antojo palette, chosen so the code stays scalable and easy for AI agents to edit. Mobile responsive. Data comes server-side from the catalog API (`https://menuapi.digitalshopuy.com`, never exposed to the browser). A low-cost AI pass (Claude Haiku) labels every menu product with dish, type, cuisine and rarity. Hosting: box13 (the owner's VPS) behind a Cloudflare Tunnel at `antojate.uy`, deployed by GitHub Actions on every push to main (`deploy/box13/README.md`; Vercel until 2026-12-18).

## Users

1. **Diners in Uruguay (primary).** Someone who wants a specific dish ("milanesa napolitana", "chivito", "sushi", "pizza muzzarella") and needs to know who sells it near them (city / barrio / point), at what price, and how it compares. Arrives mostly from search engines on a phone.
2. **Businesses (secondary).** Restaurant owners, food brands and analysts who want market prices for a dish, competitors around them, and recent price increases. A lead source for the owner's data products.

## Product Purpose

A directory of the dishes and products restaurants in Uruguay actually sell: search a dish, see where it is sold, at what price, how far, and how that price sits against the market. Success = a diner finds a place for the dish they want in seconds; a business sees its market and asks for more data.

## Positioning

Organised by dish, not by restaurant: every dish has its own page with every place that sells it, real menu prices, median and range per barrio, and price changes over time, gathered from published menus across 33 cities. Delivery apps sort by restaurant and promotion; this sorts by the plate.

## Operating Context

- Data: ~1,700 vendors, ~25k current products (growing to the whole country, ~5,800 branches, refreshed weekly), prices in UYU, geolocated vendors, opening hours, ratings, delivery methods, price history.
- Diners on phones, often deciding lunch/dinner now; businesses on desktop.
- Search by text, filter by city/barrio/radius, price range, pieces per line, discount, photo, type of food, cuisine, rarity and stated diet; sort by price, price per unit, distance, discount.
- Exotic and uncommon dishes (rarity 2-3) are the most interesting content: they get their own page even when one place sells them.

## Capabilities and Constraints

- Source of data is restaurants' published delivery menus (collected from PedidosYa pages). The site is independent: no PedidosYa name, logo or look as its own brand; outbound links to the restaurant's page are fine.
- Images: one AI-generated reference image per dish type (OpenAI image generation), labelled illustrative; inside a listing, the restaurant's own published product photo may appear as the real photo.
- Prices change; every price shows when it was seen. Never claim delivery to an address or availability the data does not show.
- Product name: Antojo. Domain `antojate.uy` (since 2026-12-24); the old `antojo.cambio-uruguay.com` and `antojo.digitalshopuy.com` redirect for good.

## Brand Commitments

None yet (greenfield). Spanish (Uruguay, rioplatense voseo) is the site language.

## Evidence on Hand

Real catalog data through the API (vendors, products, prices, price changes, cities, zones, stats). No testimonials, users, press or partnerships exist: never invent them.

## Product Principles

1. The dish is the unit: every screen answers "where can I get this, for how much".
2. Show the real number and when it was seen; never round truth into marketing.
3. Fast on a phone over mobile data; the first useful result above the fold.
4. Pages indexable and useful on their own (dish × place pages), never thin.
5. Businesses get the same truth, aggregated; the upsell is depth, not a different story.

## Accessibility & Inclusion

WCAG 2.2 AA. Prices and distances readable at a glance; motion respects reduced-motion.
