# The owner's panel: design

Approved by the owner on 2026-12-28.

**Why.** The goal is the largest guide of places to eat and drink in Uruguay. The owner needs to see how far it
has come and to know at once when a source of data stops.

**Goals.** One page, `/admin`, only for the owner's account: coverage (places, menus, prices, by department and
kind), what is left and at what pace, and the state of each source. A message when something breaks, also when
the thing that breaks is the one that sends the messages.

**Not now.** Visits and searches without results inside the panel: they need a Google credential on box13. The
page links to Analytics, Clarity and Search Console meanwhile. No buttons that start or stop anything.

**Constraints.** The repository is public (no address in it). Production changes only through CI. The catalog
runs at the owner's home and may be off.

## Approaches

1. **A page of the site that reads a private report of the catalog's API** (chosen): the account system, the
   charts and the deploy exist, and the numbers live where that API runs.
2. A page served by the catalog at home: no change in the site, but another sign-in, and it goes down with the
   thing it watches.
3. A Grafana or similar: many charts for free, another service to install, secure and keep.

## Parts

- **Catalog** (repo trustpilot): `GET /v1/admin/progress`, 404 to any key but the site's and the owner's; one row
  of totals kept a day.
- **Watcher** (task `Antojo-Fuentes`, already sends the WhatsApp messages): leaves what it saw where the API reads it.
- **Site**: `/admin`, `/api/admin/progreso` (session checked with Google's keys, address compared by hash) and a
  watchdog that sends an email when the watcher has been silent for two hours.
