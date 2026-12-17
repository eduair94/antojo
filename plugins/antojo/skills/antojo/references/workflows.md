# Recipes

## Cheapest places for a dish in a city

```bash
python3 scripts/antojo.py search "milanesa napolitana" --match name --city montevideo --sort price_asc --per-vendor 1 --limit 10
```

Check the names in the rows: drop any that is a different dish (a "milanesa de
berenjena" when the user wants meat) and say so, or rerun with `--exclude berenjena`.

## Is this price fair? (for a restaurant owner)

```bash
python3 scripts/antojo.py stats "chivito al pan" --match name --zone cordon --radius-km 2
python3 scripts/antojo.py stats "chivito al pan" --match name --city montevideo
```

Compare the user's price with the median of the area and of the city. Report the
middle and the range, and how many places the numbers come from.

## What rose this month

```bash
python3 scripts/antojo.py changes --city montevideo --kind price --sort increase --since 2026-12-01 --limit 20
```

Keep only rows whose `previousObservedAt` is recent if the user asks about recent
changes; older ones compare with old menus.

## A restaurant's menu and history

```bash
python3 scripts/antojo.py vendors "la pasiva" --city montevideo --limit 5
python3 scripts/antojo.py menu <id> --sort price_asc --limit 50
python3 scripts/antojo.py call /v1/vendors/<id>/price-changes   # Git Bash: MSYS_NO_PATHCONV=1
```

## Places that take orders by phone (not on delivery apps)

```bash
python3 scripts/antojo.py places pizzeria --city maldonado --on-pedidosya no --has-phone --sort rating
```

Give name, address, phone and hours; link `https://www.google.com/maps?cid=<id>`.
