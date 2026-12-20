# /mapa: dishes on a map, near you

Approved by the owner 2026-12-20 ("Sí" to the short design in chat).

## Intent

Owner: "un mapa sumamente intuitivo, mobile first pero bien hecho también para desktop, sumamente fácil de usar, con OpenStreetMap y recursos gratuitos, para buscar comidas según los filtros de mayor valor para el usuario; por ejemplo ver un mapa con los lugares que venden milanesas cerca de mi ubicación".

The dish stays the unit (PRODUCT.md): the visitor names a dish and sees, on a map, every place around a point that sells it, with its cheapest price on the pin.

## Goals

- `/mapa` page, linked from the main nav, the phone tab bar, every dish/drink page ("Ver en el mapa") and `/buscar`.
- Phone: full-height map between header and tab bar; dish search on top; one row of filter pills (wrap/fold, never sideways scroll); a bottom sheet with three heights (peek: count; half; full list), dragged by its handle or tapped.
- Desktop (lg+): list on the left (≈380 px), map on the right; hovering a row highlights its pin, clicking a pin scrolls to and highlights its row.
- Pins show the cheapest price of the dish at that place; nearby pins cluster with a count; tapping a cluster zooms in.
- Location: "Usar mi ubicación" (browser geolocation), else the selected delivery address (address book), else Montevideo center. A circle shows the search radius.
- After the visitor moves the map: a "Buscar en esta zona" button (no automatic reload).
- Filters: Abierto ahora, precio máximo (300/500/800), radio (1/2/3/5/10 km, default 3), Delivery / Retiro, Pedido directo, Con descuento. Order: Más cerca / Más barato.
- State in the URL (`q`/`plato`, `lat`, `lng`, `radio`, `orden`, `max`, `modo`, `oferta`, `directo`, `abierto`) so a link can be shared.

## Non-goals / anti-goals

- No paid map, tile or geocoding service; no API key. Tiles: OpenFreeMap (already used by `DeliveryMap`). No new npm dependency.
- No backend (trustpilot repo) change.
- Never send coordinates to GA4/Clarity/Sentry (existing `withoutCoordinates`, `ClarityRecorder`).
- No horizontal scroll strips. Never claim delivery: "Delivery" only means the app lists a delivery mode.
- No automatic reload while panning (expensive and jumpy).

## Constraints (measured 2026-12-20 against the live catalog)

- "milanesa" within 3 km of Montevideo centre: 340 places (`per_vendor=1`); within 10 km: 623. One page of 100 = 0.4-0.7 s. Pins: read up to 4 pages in parallel (first page, then the rest): ≤ 400 places, ~0.7 s.
- Product search hits carry no opening hours; a branch detail call is ~0.56 s. "Abierto ahora" fetches hours only when switched on, for at most the 150 nearest pins, in batches of 30 (`/api/mapa/horarios`), cached by the catalog client (30 min). Pins without published hours are hidden while the filter is on, and the sheet says how many.
- Own-site menus (`/v1/place-products`, dine-in, 69 milanesa lines in 3 km) add pins marked "carta del local".

## Approaches considered

1. **Page + JSON route, client map (chosen).** `/mapa` renders the first result set on the server (fast first view, works as a link) and the client re-searches through `/api/mapa` without a page reload, keeping the map mounted. Filters other than dish/point/radius/order apply in the browser on the loaded pins (instant).
2. Server page only, every change a navigation: simpler, but the map re-mounts or flashes on every search and each pill tap costs a round trip.
3. Embed a map view inside `/buscar`: `/buscar` is a list of menu lines per query page (24 rows); a map needs every place in an area, different paging and a different layout. Kept as a link instead.

## Design

- `lib/map.ts` (pure, tested): URL model (`parseMapState`, `mapHref`), pins from catalog hits (`pinsFromHits`), browser filters (`filterPins`, `sortPins`), radius for a viewport (`radiusForView`).
- `lib/map-data.ts` (server-only): dish resolution (`plato` slug, or `q` that names a dish, else free text), catalog reads, `mapPins(state)` through `attempt()`; `mapHours(ids)`.
- `app/api/mapa/route.ts`, `app/api/mapa/horarios/route.ts`.
- `components/map/*`: `FoodMap` (state + layout), `MapCanvas` (MapLibre, GeoJSON clustered source, SDF price-tag symbols), `MapSheet` (phone sheet), `MapFilters`, `PinCard`.
- Rendering: one GeoJSON source with `cluster: true`; clusters = circle + count; single pins = symbol layer with a stretchable SDF rounded-rect icon and the price as text (OpenFreeMap glyphs, Noto Sans). Hover/selection via feature-state.
- Analytics: `map_search` (search_term, results, radius), `map_filter` (filters), `map_select` (source). No coordinates.
- SEO: `/mapa` indexable and in the sitemap; with parameters `noindex` and canonical `/mapa`.
- Nav: "Mapa" added to `NAV`; on the phone tab bar "Mapa" replaces "Exóticos" (Exóticos stays in the menu sheet and desktop nav). Builder's call, reported to the owner.

## Left to the builder

Exact pixel sizes of the sheet heights, pin colors from theme tokens, copy of empty states, suggestion chips (curated dishes) for an empty search.
