# Working on Antojo

Read `README.md` for what the site is and how it runs. This file is the short list of rules for editing it, written for coding agents and people alike.

## Where things go

- **Pages** (`app/**/page.tsx`) only load data and compose components. No styling systems, no data shaping beyond a few lines. Every page exports `revalidate = 1800` unless it is per-request (`/buscar`).
- **Data access** lives in `lib/`. `lib/catalog.ts` is the only module that calls the catalog API (server-only). `lib/data.ts` turns catalog answers into what pages show (`dishOffers`, `dishByCity`, `comparableChanges`), always through `attempt()` so a catalog outage renders a notice instead of an error page.
- **The dish model** is `lib/dish.ts`: `getDish(slug)` merges a curated dish (`lib/dishes.ts`, hand-written query and illustration) with the AI taxonomy (`lib/taxonomy`). Use `Dish` everywhere; never read `data/taxonomy/*.json` from a component.
- **Drinks** share the `Dish` shape and are told apart by `drinkType` (kind of drink, `DRINK_TYPES` in `lib/taxonomy/schema.ts`, read from the name by the pure rules of `lib/taxonomy/drinks.ts`, tested). They have their own pages (`getDrink`, `/bebida/[slug]`) and list (`allDrinkPages`, `/bebidas`); `allDishPages`, `getDish`, categories and cuisines stay dishes only. `/exoticos` lists both (`dishesWhere(test, 'todo')`). Build links with `dishPath()` (`lib/dish-path.ts`), never by hand. Filters: `que` (platos/bebidas) and `bebida` (kind) in `DishExplorer`, `bebida` on `/buscar`. A drink in the wrong kind: `overrides.json` `drinkType`, or fix the word lists in `drinks.ts` with a test.
- **Search URLs** are modelled in `lib/search.ts` (pure, tested). Add a filter there first (parse, href, active chip), then to `components/search/search-filters.tsx` (its groups put the dish first: "Qué plato", price, place, order, options; or the folded "Más filtros" group when it is listed in `ADVANCED_FILTERS`; use `ChoicePills`/`ChoiceList`/`Toggle` from `form-fields.tsx`), then to the query in `app/buscar/page.tsx`. The sidebar form applies each pill, switch or select at once (`autoApply`); the phone sheet waits for "Ver resultados". Frequent one-tap filters are pills in `components/search/quick-filters.tsx`. A search with no words is valid: `/buscar` then shows dishes to discover and every menu line, newest first (`effectiveSort`).
- **Dish lists with filters** (exotic dishes, a category, a cuisine) use `DishExplorer`: it filters the dishes the page already loaded in the browser, with the pure rules in `lib/dish-filter.ts` (tested), and keeps the URL in step with `history.replaceState`. Pass `dishes.map(toExplorer)` so only what a card shows reaches the client.
- **Components**: `components/ui` holds shadcn primitives. Add new ones with `npx shadcn@latest add <name>` and fix the generated import to `@/lib/utils` if needed. Product components go in the folder of their domain (`dish`, `search`, `vendor`, `layout`, `gallery`, `analytics`). Reuse before writing: `PageHeader`, `SectionHeading`, `Notice`, `Stat`, `ChipList`, `DishGrid` (`layout="rail"` for one sideways row on phones), `DishCollection`, `DishExplorer`, `OfferList`, `PhotoStrip`. Long card lists grow as the visitor scrolls with `useProgressiveList` (`lib/use-progressive-list.ts`) + `LoadMore`; never fall back to a cloud of name chips. Sticky bars under the header use `--header-h` (`app/globals.css`).
- **Delivery addresses** live in the browser: `lib/addresses.ts` (pure, tested) models the book and what an address adds to a search (`lat`, `lng`, `envio=1`); `components/address/address-store.ts` persists it in localStorage behind `useAddressBook()`; `AddressProvider` (root layout) owns the one address dialog, opened with `useAddressUi().openAddresses()`. Street search goes through `app/api/direcciones` → `lib/geocode.ts` (OpenStreetMap Nominatim, cached a week, identified User-Agent, no search while typing). The catalog has no per-address delivery zones, so a delivery search is a circle of `DELIVERY_RADIUS_KM` around the address, and the page says the place confirms delivery when ordering. Analytics only ever get the kind of address (Casa, Trabajo, Otra), never its name or point.
- **Accounts**: Google sign-in through Firebase Auth in the project shared with Cambio Uruguay (`cambiouruguay-d69e9`, web app "Antojo", public config in `lib/firebase-config.ts`). `components/auth/firebase.ts` imports Firebase only on demand (the "Ingresar" tap, or a later visit of a signed-in browser), so pages that never sign in do not download it; Firestore is the lite build. Signed in, the address book is mirrored at `antojo_users/{uid}` (`lib/addresses.ts` `resolveSync`: merge on a device's first sync, the account wins after) and signing out clears the device copy. `firestore.rules` is the project's whole ruleset (Cambio Uruguay does not use Firestore); publish it with `bash scripts/deploy-firestore-rules.sh` and merge first if that changes.
- **Direct orders**: `npm run contacts` (`scripts/contacts/osm-contacts.ts`) matches catalog branches to OpenStreetMap places (`lib/contact-match.ts`, pure and tested: same words or a name prefix, under 150 m) and writes `data/contacts.json`. `lib/contacts.ts` (server-only) reads it with the hand-kept `data/app-only.json` (brands that deliver only through apps; that list wins over any contact). Use `directOrder(vendor)` for a local page (`components/vendor/direct-order.tsx`) and `acceptsDirectOrders(vendor)` for a badge or the `directo` search filter. Only a phone or WhatsApp counts as a way to order; a website or Instagram alone is shown as contact. WhatsApp only from an explicit OSM tag, never guessed from a mobile number. Keep the OSM credit next to the contacts.
- **Restaurants (places to eat)**: every place Google Maps lists, with or without a catalog branch, comes from the catalog's `/v1/places` (`searchPlaces`, `place`, `placeFacets` in `lib/catalog.ts`). `lib/places.ts` (pure, tested) holds the kinds and their Spanish labels and URL words, the place URL (`placePath`: readable name then the Google id; the page 301s to the current name), the opening-hours rows and the `/restaurantes` search parameters (`ciudad`, `tipo`, `fuera=1`, `orden`, `pagina`). Lists use `PlaceList`. A place with `vendorIds` links to `/local/[id]`; a branch page shows its `googlePlace` rating and, when the app publishes none, its hours. `directOrder` takes OpenStreetMap first when it has a phone, then Google Maps; `placeDirectOrder` is the same for a place without a branch. Never copy Google review texts or photos: name, category, address, phone, hours, rating and links only, credited to Google Maps.
- **Navigation**: the links live once in `components/layout/nav.ts` and feed the desktop nav, the mobile sheet (closes on every navigation) and the bottom tab bar on phones.
- **Client components** only when the browser is needed (gallery, search box, filters sheet, menu filter, dish explorer, navigation state, analytics). Keep them small and pass serializable props; never pass functions from server components.

## Styling

- Tailwind utilities with the theme tokens in `app/globals.css` (`bg-primary`, `text-muted-foreground`, `text-ember`, `bg-gilt`, `font-display`, `font-heading`). No hex colors in components, no new CSS files.
- Touch targets at least 40 px (`h-10`) for anything tappable. Text never below 12 px.
- Contrast: body text uses `text-foreground` or `text-muted-foreground` at full opacity. Links inside text are underlined.
- Use `cn()` from `@/lib/utils` to merge classes.
- Rows of pills that scroll sideways on phones use the `pill-row` utility (`globals.css`), which keeps the first pill on the page margin.

## Accessibility and UX

- One `h1` per page; headings do not skip levels (`DishGrid`/`DishCollection` take `headingLevel`).
- Forms are plain GET forms that work without JavaScript; filters are URL parameters.
- Every image has an `alt` (empty when decorative and the text says the same). Restaurant photos load with `loading="lazy"` through `thumbnail()`.
- Animations use [Motion](https://motion.dev) through `components/motion`: `MotionProvider` (in the root layout) loads the `domAnimation` features lazily and sets `reducedMotion="user"`, so import `m` from `motion/react-m`, never `motion`. `RevealItem` fades list items in as they scroll into view; pass `still` for items above the fold. Keep motion short (≤ 0.3 s) and only on transform and opacity. CSS transitions also respect `prefers-reduced-motion` (global rule in `globals.css`).

## Analytics

- Events are typed in `lib/analytics.ts`; add a new one there before using it. Never send coordinates, free text other than the search term, or personal data.

## Taxonomy

- `npm run taxonomy` refreshes everything; only new product names are sent to Claude Haiku. Keys and credits: `.env.taxonomy` (git-ignored).
- Steps: dump → classify (one label per product name) → consolidate (Haiku merges dish names that are the same dish written differently, then verifies each merge: `aliases.json`) → review (Haiku looks at each whole dish: category, cuisine, rarity judged with how many places sell it, and menu lines filed under the wrong dish: `reviews.json`) → index → describe.
- Precedence: classifier label < review < merges (aliases) for names; for a dish, per-name labels < review verdict < `overrides.json`. Drinks (`bebidas`, `bebidas-alcoholicas`) are indexed with a `drinkType` but skip consolidate and review (they are not dishes), so the classifier's names and rarity stand. `build-index` writes the refined labels back to `names.json` (what the site reads) and `redirects.json` (`dishes`: an old page → the dish page that took its place, a merge or a dish holding more than half of its names; `categories`: an old page with no honest substitute → its category page; kept across runs; the dish pages answer 301). `hasPage` lives in `lib/taxonomy/schema.ts` so the build and the site agree on what is a page. Never hand-edit `aliases.json`, `reviews.json` or `redirects.json`; fix with `overrides.json` or the prompts.
- Rarity is the base dish's, not the variant's ("Brownie de limón" is a brownie). After a change to the rarity rules, `npm run taxonomy:review -- --recheck-rare` judges only the dishes rated 2 or 3 again.
- A merge keeps a curated dish's name, else the best spelled name, so URLs can move: the redirect covers them.
- Wrong label for one dish: add it to `data/taxonomy/overrides.json` and run `npm run taxonomy:index`.
- Wrong labels for a family of names (a regional word the model misreads): fix the glossary in `scripts/taxonomy/guide.ts` (shared by every prompt), then `npm run taxonomy:classify -- --redo "<regex>"` and `npm run taxonomy:index`.
- `.cache/` (the raw catalog dump) never goes into git.

## Before shipping

```bash
npm run format:check && npm run typecheck && npm test && npm run build
```

The build must pass without `CATALOG_API_KEY` (CI has none). Update `README.md` and this file when you add a route, a folder or a convention.
