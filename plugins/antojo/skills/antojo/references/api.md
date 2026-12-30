# Antojo catalog API reference

Base URL: `https://menuapi.digitalshopuy.com` (override with `ANTOJO_API_URL`).
OpenAPI 3.1: `/openapi.json`. Interactive docs: `/docs`. All routes are `GET`
and answer JSON.

## Access and limits

| Caller | Limit                                                                | How                                                 |
| ------ | -------------------------------------------------------------------- | --------------------------------------------------- |
| No key | 30 requests/minute per IP, plus a shared cap for all keyless callers | send nothing                                        |
| Key    | 120 requests/minute per key                                          | `X-API-Key: <key>` or `Authorization: Bearer <key>` |

Every `/v1` answer carries `RateLimit-Limit`, `RateLimit-Remaining` and
`RateLimit-Reset` (seconds). A 429 carries `Retry-After`. A key that is sent but
wrong is refused with 401; it never falls back to the keyless tier.

## Errors

Real HTTP status codes, body `{"error": {"code": "...", "message": "..."}}`:

| Status | Code                          | Meaning                                                         |
| ------ | ----------------------------- | --------------------------------------------------------------- |
| 400    | `BAD_QUERY`                   | unknown parameter, bad value, `q` shorter than 2 characters     |
| 400    | `AMBIGUOUS_ZONE`              | the zone name exists in several cities; `candidates` lists them |
| 401    | `UNAUTHORIZED`                | wrong key                                                       |
| 404    | `NOT_FOUND`, `ZONE_NOT_FOUND` | unknown id or zone                                              |
| 429    | `RATE_LIMITED`                | wait `Retry-After` seconds                                      |
| 503    | `STORE_UNAVAILABLE`           | database not reachable yet; retry later                         |

Unknown query parameters are errors, not ignored.

## Location parameters (most search routes)

- `city`: city slug (`/v1/cities`), e.g. `montevideo`, `salto`, `maldonado`.
- `zone`: neighbourhood or town name or id (`/v1/zones`), e.g. `pocitos`,
  `montevideo/centro`. Searches around its centre, default radius 2 km.
- `lat` + `lng`: a point in Uruguay, default radius 3 km.
- `radius_km`: 0.1 to 50, only with `zone` or `lat`/`lng`.

With a location the default sort is `distance`.

## Routes

| Route                                                 | What                                                                   | Main parameters                                                                                                                                                                                                                                                                                                                                                |
| ----------------------------------------------------- | ---------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/v1/products`                                        | menu items with price and place                                        | `q`, `match` (name/menu/full), location, `exclude`, `min_price`, `max_price`, `min_units`, `max_units`, `on_sale`, `most_ordered`, `with_image`, `include_unavailable`, `section`, `vendor_id`, `max_age_days` (default 30), `per_vendor`, `sort` (price_asc, price_desc, unit_price_asc, unit_price_desc, distance, discount, newest), `page`, `limit` (≤100) |
| `/v1/products/stats`                                  | min, max, average and median price                                     | same filters, `group_by` (none, city, vendor)                                                                                                                                                                                                                                                                                                                  |
| `/v1/vendors`                                         | PedidosYa branches                                                     | `q`, location, `delivery_method` (own_fleet, pickup), `min_rating`, `has_menu` (default true), `sort` (distance, name, rating, products, newest)                                                                                                                                                                                                               |
| `/v1/vendors/{id}`                                    | one branch: address, hours, rating, menu summary, matched Google place |                                                                                                                                                                                                                                                                                                                                                                |
| `/v1/vendors/{id}/menu`                               | the branch's menu                                                      | `q`, `section`, `include_unavailable`, `sort` (menu, price_asc, price_desc), `limit` (≤200)                                                                                                                                                                                                                                                                    |
| `/v1/price-changes`                                   | price rises, drops, added and removed items                            | `city`, `vendor_id`, `kind` (comma list: price, added, removed), `since` (default 30 days ago, and no earlier without a key), `until`, `min_change_pct`, `sort` (newest, increase, decrease)                                                                                                                                                                   |
| `/v1/vendors/{id}/price-changes`                      | the same for one branch                                                |                                                                                                                                                                                                                                                                                                                                                                |
| `/v1/vendors/{id}/products/{productId}/price-changes` | price history of one item                                              |                                                                                                                                                                                                                                                                                                                                                                |
| `/v1/places`                                          | places to eat from Google Maps                                         | `q`, location, `department`, `kind`, `category`, `on_pedidosya`, `has_phone`, `has_menu`, `min_rating`, `include_closed`, `sort` (score, rating, reviews, name, distance)                                                                                                                                                                                      |
| `/v1/places/facets`                                   | counts by kind and city                                                | `city`, `department`, `on_pedidosya`                                                                                                                                                                                                                                                                                                                           |
| `/v1/places/{id}`                                     | one place (Google cid) with hours, phone and its own-site menu         |                                                                                                                                                                                                                                                                                                                                                                |
| `/v1/place-products`                                  | dishes from restaurants' own websites                                  | `q`, `match`, location, `place_id`, `exclude`, `min_price`, `max_price`, `sort`                                                                                                                                                                                                                                                                                |
| `/v1/place-dishes`                                    | dishes a place names without a price (website, Instagram)              | `q` or `place_id` (one is required), `match` (name, menu), location, `exclude`                                                                                                                                                                                                                                                                                 |
| `/v1/cities`                                          | cities with places and products                                        |                                                                                                                                                                                                                                                                                                                                                                |
| `/v1/zones`                                           | neighbourhoods and towns                                               | `city`                                                                                                                                                                                                                                                                                                                                                         |
| `/v1/stats`                                           | dataset size and last menu read                                        |                                                                                                                                                                                                                                                                                                                                                                |
| `/status.json`                                        | harvest coverage per city (no limit)                                   |                                                                                                                                                                                                                                                                                                                                                                |

## Fields worth knowing

- `product.price`: base price in UYU; `originalPrice` and `discountPct` when on sale;
  `units` and `unitPrice` for packs ("x6", "docena"); `observedAt` = when the menu was read.
- `vendor.distanceMeters`: straight line from the location you sent.
- `deliveryMethods`: schema.org modes on the branch page (`DeliveryModeOwnFleet`,
  `DeliveryModePickUp`).
- Price changes: `previousPrice`, `previousObservedAt`, `changePct`. Without a key, a
  previous price read more than 30 days ago is null.

## curl

```bash
curl "https://menuapi.digitalshopuy.com/v1/products/stats?q=chivito%20al%20pan&match=name&group_by=city"
curl -H "X-API-Key: $ANTOJO_API_KEY" "https://menuapi.digitalshopuy.com/v1/products?q=ramen&zone=pocitos"
```

## MCP

Remote MCP server (Streamable HTTP, stateless): `https://menuapi.digitalshopuy.com/mcp`.
Tools: `search_products`, `price_stats`, `search_vendors`, `get_vendor`,
`get_vendor_menu`, `price_changes`, `search_places`, `search_place_products`,
`search_place_dishes`, `list_cities`, `list_zones`, `dataset_stats`. Same limits; the client's
`X-API-Key` header is passed through.
