#!/usr/bin/env python3
"""Antojo: food prices, menus and places to eat in Uruguay, from the command line.

Reads the public Uruguay food catalog API behind https://antojate.uy
(menus that restaurants publish on PedidosYa, refreshed about weekly, plus every
place to eat Google Maps lists). Standard library only (Python 3.8+).

No key needed: 30 requests per minute per IP address. A key in the
ANTOJO_API_KEY environment variable raises the limit to 120 per minute.
Output is JSON on stdout. Exit codes: 0 ok, 1 usage or network error,
2 the API answered with an error (bad query, unknown id, rate limit...).
"""
import argparse
import http.client
import json
import os
import socket
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

VERSION = "1.0.0"
API_URL = os.environ.get("ANTOJO_API_URL", "https://menuapi.digitalshopuy.com").rstrip("/")
USER_AGENT = "antojo-skill/" + VERSION
KEY_ENV = "ANTOJO_API_KEY"
DEVELOPERS = "https://antojate.uy/desarrolladores"


class ApiError(Exception):
    def __init__(self, message, status=None):
        super().__init__(message)
        self.status = status


def request(path, query=None, timeout=60, _retried=False):
    url = API_URL + path
    clean = {}
    for k, v in (query or {}).items():
        if v is None or v == "" or v is False:
            continue
        clean[k] = "true" if v is True else v
    if clean:
        url += "?" + urllib.parse.urlencode(clean)
    headers = {"Accept": "application/json", "User-Agent": USER_AGENT}
    key = (os.environ.get(KEY_ENV) or "").strip()
    if key:
        headers["X-API-Key"] = key
    req = urllib.request.Request(url, headers=headers, method="GET")
    retry_after = None
    try:
        with urllib.request.urlopen(req, timeout=timeout) as res:
            raw = res.read().decode("utf-8", "replace")
            status = res.status
    except urllib.error.HTTPError as e:
        raw = e.read().decode("utf-8", "replace")
        status = e.code
        retry_after = e.headers.get("Retry-After")
    except urllib.error.URLError as e:
        raise ApiError(
            "Could not reach %s (%s). In a sandbox, allow outbound HTTPS to that host."
            % (urllib.parse.urlsplit(url).netloc, e.reason)
        )
    except socket.timeout:
        raise ApiError("No answer from %s within %ds." % (url, timeout))
    except (http.client.HTTPException, ValueError, OSError) as e:
        raise ApiError("Request to %s failed: %s" % (url, e))
    # Rate limited: wait once when the server says how long (up to 30 s), then retry.
    if status == 429 and not _retried:
        try:
            wait = int(retry_after or "0")
        except ValueError:
            wait = 0
        if 0 < wait <= 30:
            time.sleep(wait)
            return request(path, query, timeout, _retried=True)
    try:
        payload = json.loads(raw) if raw.strip() else {}
    except ValueError:
        if status >= 400:
            raise ApiError("HTTP %d: %s" % (status, raw[:300]), status)
        raise ApiError("The API answered something that is not JSON: %s" % raw[:200], status)
    if status >= 400:
        err = payload.get("error") if isinstance(payload, dict) else None
        msg = "%s: %s" % (err.get("code"), err.get("message")) if isinstance(err, dict) else "HTTP %d" % status
        if status == 401:
            msg += " (unset %s to use the keyless tier, or check the key)" % KEY_ENV
        elif status == 429:
            msg += " (rate limited: wait %s s, or get a key at %s)" % (retry_after or "a minute", DEVELOPERS)
        if isinstance(err, dict) and err.get("candidates"):
            msg += " candidates: " + json.dumps(err["candidates"], ensure_ascii=False)
        raise ApiError(msg, status)
    return payload


def truncate_lists(node, max_rows, path, notes):
    if isinstance(node, list):
        if max_rows and len(node) > max_rows:
            notes[path or "$"] = "showing %d of %d" % (max_rows, len(node))
            node = node[:max_rows]
        return [truncate_lists(x, max_rows, path + "[]", notes) for x in node]
    if isinstance(node, dict):
        return {k: truncate_lists(v, max_rows, (path + "." if path else "") + str(k), notes) for k, v in node.items()}
    return node


def numeric_id(value, what):
    value = str(value).strip()
    if not value.isdigit():
        raise ApiError("%s must be a numeric id, got %r" % (what, value))
    return value


def where(a):
    return {"city": a.city, "zone": a.zone, "lat": a.lat, "lng": a.lng, "radius_km": a.radius_km}


def paging(a):
    return {"page": a.page, "limit": a.limit}


# ---------------------------------------------------------------- commands

def cmd_search(a):
    q = dict(where(a), q=a.query, match=a.match, exclude=a.exclude, min_price=a.min_price, max_price=a.max_price,
             on_sale=a.on_sale, with_image=a.with_image, per_vendor=a.per_vendor, sort=a.sort, **paging(a))
    return request("/v1/products", q)


def cmd_stats(a):
    q = dict(where(a), q=a.query, match=a.match, exclude=a.exclude, min_price=a.min_price, max_price=a.max_price,
             group_by=a.group_by)
    return request("/v1/products/stats", q)


def cmd_vendors(a):
    q = dict(where(a), q=a.query, min_rating=a.min_rating, delivery_method=a.delivery_method, sort=a.sort, **paging(a))
    return request("/v1/vendors", q)


def cmd_vendor(a):
    return request("/v1/vendors/" + numeric_id(a.id, "vendor id"))


def cmd_menu(a):
    q = dict(q=a.query, section=a.section, sort=a.sort, **paging(a))
    return request("/v1/vendors/%s/menu" % numeric_id(a.id, "vendor id"), q)


def cmd_changes(a):
    q = dict(city=a.city, vendor_id=a.vendor_id, kind=a.kind, since=a.since, until=a.until,
             min_change_pct=a.min_change_pct, sort=a.sort, **paging(a))
    return request("/v1/price-changes", q)


def cmd_places(a):
    on = {"yes": "true", "no": "false"}.get(a.on_pedidosya)
    q = dict(where(a), q=a.query, department=a.department, on_pedidosya=on, has_phone=a.has_phone,
             min_rating=a.min_rating, sort=a.sort, **paging(a))
    return request("/v1/places", q)


def cmd_place(a):
    return request("/v1/places/" + numeric_id(a.id, "place id"))


def cmd_place_products(a):
    q = dict(where(a), q=a.query, match=a.match, exclude=a.exclude, min_price=a.min_price, max_price=a.max_price,
             sort=a.sort, **paging(a))
    return request("/v1/place-products", q)


def cmd_place_dishes(a):
    return request("/v1/place-dishes", dict(where(a), q=a.query, match=a.match, exclude=a.exclude, **paging(a)))


def cmd_cities(a):
    return request("/v1/cities")


def cmd_zones(a):
    return request("/v1/zones", {"city": a.city})


def cmd_overview(a):
    return request("/v1/stats")


def cmd_status(a):
    return request("/status.json")


def cmd_call(a):
    path = a.path if a.path.startswith("/") else "/" + a.path
    query = dict(urllib.parse.parse_qsl(a.query)) if a.query else None
    return request(path, query)


# ---------------------------------------------------------------- parser

def build_parser():
    p = argparse.ArgumentParser(
        prog="antojo.py",
        description="Food prices, menus and places to eat in Uruguay (Antojo catalog API). "
                    "No key needed; %s raises the rate limit. See %s" % (KEY_ENV, DEVELOPERS),
    )
    p.add_argument("--version", action="version", version="%(prog)s " + VERSION)
    p.add_argument("--compact", action="store_true", help="print JSON on one line")
    p.add_argument("--max-rows", type=int, default=30, help="cut every printed list to N items (default 30, 0 = all)")
    p.add_argument("--out", metavar="FILE", help="also write the full JSON result to FILE")
    common = argparse.ArgumentParser(add_help=False)
    common.add_argument("--compact", action="store_true", default=argparse.SUPPRESS, help=argparse.SUPPRESS)
    common.add_argument("--max-rows", type=int, default=argparse.SUPPRESS, help=argparse.SUPPRESS)
    common.add_argument("--out", default=argparse.SUPPRESS, help=argparse.SUPPRESS)
    sub = p.add_subparsers(dest="command", metavar="<command>")
    sub.required = True

    def add(name, fn, text):
        sp = sub.add_parser(name, help=text, description=text, parents=[common])
        sp.set_defaults(fn=fn)
        return sp

    def loc(sp):
        sp.add_argument("--city", help="city slug, e.g. montevideo, salto, maldonado (see: cities)")
        sp.add_argument("--zone", help="neighbourhood or town, e.g. pocitos or montevideo/pocitos (see: zones)")
        sp.add_argument("--lat", type=float, help="latitude of a point (with --lng)")
        sp.add_argument("--lng", type=float, help="longitude of a point (with --lat)")
        sp.add_argument("--radius-km", type=float, help="radius around --zone or the point (0.1-50)")

    def pages(sp, limit=20):
        sp.add_argument("--page", type=int, default=1)
        sp.add_argument("--limit", type=int, default=limit, help="rows per page, 1-100 (default %d)" % limit)

    def text_filters(sp):
        sp.add_argument("--match", choices=["name", "menu", "full"], help="name = product name only (precise); menu = name or section (default); full = also description")
        sp.add_argument("--exclude", help="comma-separated words that drop look-alikes, e.g. canela")
        sp.add_argument("--min-price", type=float, help="UYU")
        sp.add_argument("--max-price", type=float, help="UYU")

    sp = add("search", cmd_search, "Find a dish or drink across places, with price and place")
    sp.add_argument("query", help="what to look for, e.g. 'milanesa napolitana', 'ramen', 'cerveza ipa'")
    loc(sp)
    text_filters(sp)
    sp.add_argument("--on-sale", action="store_true", help="only discounted items")
    sp.add_argument("--with-image", action="store_true", help="only items with a photo")
    sp.add_argument("--per-vendor", type=int, help="at most N rows per place (1 = one per place)")
    sp.add_argument("--sort", choices=["price_asc", "price_desc", "unit_price_asc", "unit_price_desc", "distance", "discount", "newest"])
    pages(sp)

    sp = add("stats", cmd_stats, "Min, median and max price of a dish, overall or by city or place")
    sp.add_argument("query")
    loc(sp)
    text_filters(sp)
    sp.add_argument("--group-by", choices=["none", "city", "vendor"])

    sp = add("vendors", cmd_vendors, "Find PedidosYa places (branches) by name or location")
    sp.add_argument("query", nargs="?", help="place name")
    loc(sp)
    sp.add_argument("--min-rating", type=float)
    sp.add_argument("--delivery-method", choices=["own_fleet", "pickup"])
    sp.add_argument("--sort", choices=["distance", "name", "rating", "products", "newest"])
    pages(sp)

    sp = add("vendor", cmd_vendor, "Details of one place: address, hours, rating, menu summary")
    sp.add_argument("id", help="numeric branch id (vendor.id in search results)")

    sp = add("menu", cmd_menu, "Menu of one place with prices")
    sp.add_argument("id", help="numeric branch id")
    sp.add_argument("--query", help="words to filter the menu")
    sp.add_argument("--section", help="menu section name")
    sp.add_argument("--sort", choices=["menu", "price_asc", "price_desc"])
    pages(sp, 50)

    sp = add("changes", cmd_changes, "Feed of menu price changes (rises, drops, new and removed items)")
    sp.add_argument("--city")
    sp.add_argument("--vendor-id", help="numeric branch id, or a comma list")
    sp.add_argument("--kind", help="comma list of price, added, removed")
    sp.add_argument("--since", help="ISO date, default 30 days ago")
    sp.add_argument("--until", help="ISO date")
    sp.add_argument("--min-change-pct", type=float)
    sp.add_argument("--sort", choices=["newest", "increase", "decrease"])
    pages(sp)

    sp = add("places", cmd_places, "Every place to eat on Google Maps in Uruguay, on PedidosYa or not")
    sp.add_argument("query", nargs="?", help="name or kind of place")
    loc(sp)
    sp.add_argument("--department", help="department name, e.g. Canelones")
    sp.add_argument("--on-pedidosya", choices=["yes", "no"])
    sp.add_argument("--has-phone", action="store_true")
    sp.add_argument("--min-rating", type=float)
    sp.add_argument("--sort", choices=["score", "rating", "reviews", "name", "distance"])
    pages(sp)

    sp = add("place", cmd_place, "One Google Maps place with hours, phone and its own-site menu")
    sp.add_argument("id", help="numeric Google cid (id in places results)")

    sp = add("place-products", cmd_place_products, "Dishes from menus restaurants publish on their own websites")
    sp.add_argument("query")
    loc(sp)
    text_filters(sp)
    sp.add_argument("--sort", choices=["price_asc", "price_desc", "unit_price_asc", "unit_price_desc", "distance"])
    pages(sp)

    sp = add("place-dishes", cmd_place_dishes, "Places that name a dish without publishing its price")
    sp.add_argument("query")
    loc(sp)
    sp.add_argument("--match", choices=["name", "menu"])
    sp.add_argument("--exclude", help="comma list of words to drop")
    pages(sp)

    add("cities", cmd_cities, "Cities with their number of places and products")
    sp = add("zones", cmd_zones, "Neighbourhoods and towns usable as --zone")
    sp.add_argument("--city")
    add("overview", cmd_overview, "Size and freshness of the dataset")
    add("status", cmd_status, "Harvest coverage per city (public status report)")

    sp = add("call", cmd_call, "GET any documented route, e.g. /v1/vendors/123/price-changes")
    sp.add_argument("path")
    sp.add_argument("--query", help="query string, e.g. 'q=pizza&city=salto'")
    return p


def main(argv=None):
    for stream in (sys.stdout, sys.stderr):  # Windows consoles default to cp1252
        try:
            stream.reconfigure(encoding="utf-8", errors="replace")
        except (AttributeError, ValueError):
            pass
    args = build_parser().parse_args(argv)
    indent = None if args.compact else 2
    try:
        result = args.fn(args)
    except ApiError as e:
        out = {"error": str(e)}
        if e.status:
            out["status"] = e.status
        print(json.dumps(out, indent=indent, ensure_ascii=False))
        return 2 if e.status else 1
    except KeyboardInterrupt:
        return 130
    if args.out:
        with open(args.out, "w", encoding="utf-8") as fh:
            json.dump(result, fh, indent=2, ensure_ascii=False)
    notes = {}
    shown = truncate_lists(result, args.max_rows, "", notes)
    if notes:
        hint = ("full result written to %s" % args.out) if args.out else "rerun with --max-rows 0, or --out FILE"
        shown = dict(shown, _truncated=dict(notes, hint=hint)) if isinstance(shown, dict) else {"items": shown, "_truncated": dict(notes, hint=hint)}
    print(json.dumps(shown, indent=indent, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main())
