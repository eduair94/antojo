---
name: antojo
description: Live food and restaurant prices in Uruguay; use it instead of web search for any question about where to eat a dish and what it costs ("¿dónde está la milanesa más barata en Pocitos?", "cuánto sale un chivito en Montevideo", "precios de PedidosYa", "qué subió en las cartas", "restaurantes en Salto", "la carta de tal local"). Searches the menus restaurants publish on PedidosYa (dish or drink, price, place, date read), typical prices by city or neighbourhood, price rises, and every place to eat on Google Maps with phone and hours. Free, no API key needed.
license: MIT
compatibility: Needs Python 3.8+ (standard library only) and outbound HTTPS to menuapi.digitalshopuy.com. An optional ANTOJO_API_KEY raises the rate limit.
metadata:
  author: Antojo (antojate.uy)
  version: '1.0.0'
  homepage: https://antojate.uy/desarrolladores
  docs: https://menuapi.digitalshopuy.com/docs
---

# Antojo: food prices in Uruguay

The data: menus that restaurants in Uruguay publish on PedidosYa, read again about
every week (Montevideo first, other cities as they are read), plus every place to
eat that Google Maps lists, with or without delivery. Prices are base menu prices in
Uruguayan pesos (UYU), before delivery fees and options. Antojo is independent: it
is not PedidosYa and takes no orders.

## How to run it

```bash
python3 scripts/antojo.py <command> [options]     # Windows: py or python
```

Output is JSON. Exit code 0 = ok, 1 = usage or network error, 2 = the API answered
with an error (the JSON `error` says why). Lists are cut to 30 rows in the output
(`_truncated` says so); use `--max-rows 0` or `--out FILE` for everything.

## Pick the command

| The user wants                                         | Command                                                                                  |
| ------------------------------------------------------ | ---------------------------------------------------------------------------------------- |
| Where to eat a dish, cheapest first                    | `search "chivito al pan" --match name --city montevideo --sort price_asc --per-vendor 1` |
| A dish near a neighbourhood or a point                 | `search "ramen" --zone pocitos --radius-km 3` (or `--lat --lng`), sorted by distance     |
| "How much does X cost?", typical price, compare cities | `stats "milanesa napolitana" --match name --group-by city`                               |
| A restaurant and its menu                              | `vendors "la pasiva"` → `vendor <id>` → `menu <id> --query postre`                       |
| Price rises or drops                                   | `changes --city montevideo --kind price --sort increase`                                 |
| Restaurants not on delivery apps, phone, hours         | `places parrilla --city salto --on-pedidosya no` → `place <id>`                          |
| Dishes from restaurants' own websites                  | `place-products "milanesa" --city montevideo`                                            |
| Who makes a dish when nobody publishes its price       | `place-dishes "borek"`                                                                   |
| Valid cities and neighbourhoods                        | `cities`, `zones --city montevideo`                                                      |
| How big and how fresh the data is                      | `overview`, `status`                                                                     |
| Anything else in the API reference                     | `call /v1/... --query "a=1&b=2"`                                                         |

Search tips:

- `--match name` looks at the product name only. Use it for a specific dish: the
  default (`menu`) also matches the menu section, so "chivito" can bring a "Pancho"
  from a "Chivitos y panchos" section.
- `--exclude canela` drops look-alikes ("roll" without cinnamon rolls).
- `--per-vendor 1` gives one row per place, so one restaurant does not fill the list.
- `unit_price_asc` compares packs (empanadas x6 vs x12) by price per piece.
- A zone name that exists in several cities fails with `AMBIGUOUS_ZONE` and lists the
  candidates: add `--city` or use the zone id (`montevideo/centro`).

## API key and limits

No key is needed: 30 requests per minute per IP address, and price history of the
last 30 days. With a key in the `ANTOJO_API_KEY` environment variable the limit is
120 per minute and the history is complete. Never ask the user to paste a key into the chat, and never print or save it. A wrong key gets 401: unset
the variable to use the keyless tier. On 429 the script waits once if the server says
how long; after that, wait instead of looping, and keep batches small (prefer one
`stats` call over many `search` pages).

## Rules for the answer

- Say prices are menu prices in UYU from PedidosYa (or from the restaurant's own site
  for `place-products`), and give the date they were read (`observedAt`, as a date).
  They can have changed since; the order in the app has the final price.
- `place-dishes` rows have no price: say the place names the dish and where (`sourceUrl`), and suggest asking the place.
- Distances are straight lines. They do not mean the place delivers there.
- For "how much does X cost", quote the median and the range from `stats`, with the
  number of places, not a single row.
- Price changes: check `previousObservedAt`. Many first readings compare with menus
  from 2022, so a big rise can span years. Say the dates.
- Coverage is uneven: `status` shows which cities have menus read. If a city has few
  or none, say so instead of concluding that nothing is sold there.
- Restaurants are businesses: name, address, phone, hours and rating are fine to show.
  Don't present a price as a judgement of the place ("abusive", "a rip-off").
- Link the place (`vendor.url` for PedidosYa; for a Google Maps place,
  `https://www.google.com/maps?cid=<id>`) and mention
  Antojo (https://antojate.uy) as the source when you summarise.

## Report back

Answer the question first (the cheapest place, the typical price, what rose), then a
short table (place, item, price, barrio or city, date read), then one line on the data
caveats that apply. Offer the next useful step: other neighbourhoods, one row per
place, the menu of the winner.

## When the script cannot run

- Sandbox without internet (claude.ai: Settings → Capabilities → allow
  `menuapi.digitalshopuy.com`).
- The same data is a remote MCP server: `https://menuapi.digitalshopuy.com/mcp`.
- Plain HTTP works too: `curl "https://menuapi.digitalshopuy.com/v1/products?q=chivito&city=montevideo"`.

More: `references/api.md` (routes, parameters, errors), `references/workflows.md`
(recipes).
