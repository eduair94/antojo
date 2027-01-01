# Antojo on box13

Production for `antojate.uy` (`antojo.cambio-uruguay.com` until 2026-12-24). On box13 since 2026-12-18; the Vercel project it came from is no longer used.

## How a change reaches the site

1. A push to `main` runs `.github/workflows/ci.yml`: format check, typecheck, tests, build.
2. When that passes, the `deploy` job joins the tailnet (ephemeral `tag:ci` node), and with the
   deploy key runs `deploy <sha>` on box13 (100.84.47.65). The repository secrets `CATALOG_API_KEY`
   and `FEEDBACK_MAIL_TO` go on stdin.
3. On box13 that key can only run `/usr/local/sbin/antojo-deploy-gate` (this folder). It checks the
   commit is on `main` and not behind the live one, builds it into `/opt/antojo/releases/<sha>`
   (`git archive`, `npm ci`, `next build` with `output: 'standalone'`, as user `antojo`, `nice`),
   and puts it in front of the visitors without a cut (next section). A release that does not come
   up never gets one: the live one goes on and the job fails. The last 3 releases stay.
4. The job then checks `/api/health` through Cloudflare: the address visitors use.

A deploy takes ~5 min. `taxonomy.yml` starts CI itself after its weekly commit (a push made with
`GITHUB_TOKEN` starts no workflow).

## No downtime

`cloudflared` → `antojo-front` (an nginx of Antojo's own, 127.0.0.1:3424) → the live one of two slots,
`antojo@3422` or `antojo@3423`. A deploy:

1. starts the new release in the slot that is not live, and waits until `/api/health` answers with the
   commit and the home page answers 200; then opens a few pages so that no visitor waits for a cold start;
2. points `/etc/antojo/upstream.conf` at it and reloads the entrance: new requests go to the new release,
   those under way finish on the old one (60 s at most). An entrance that does not switch goes back to the old slot;
3. stops the old slot and leaves only the live one enabled for a restart of the box.

Scripts and styles of every release stay available for 30 days (`/opt/antojo/static`), for pages opened, or
kept by Cloudflare, before a deploy. For about a minute two copies run (up to 3 GB each).

`deploy/box13/test/run.sh` proves it on a disposable machine (`.github/workflows/deploy-test.yml`, on every
change to this folder): visitors ask without a pause through good, broken and unbuildable releases and a
change of a secret, and none may see an error. What still cuts the site for a moment: a crash of the live
slot, a restart of the box, of `antojo-front` or of `cloudflared-antojo`.

## On the box (read-only for people; changes only through CI)

| What            | Where                                                                                                                                                                                           |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Site            | `antojo@3422` or `antojo@3423` (Node 26, `server.js`, 127.0.0.1, user `antojo`, MemoryMax 3G)                                                                                                   |
| Entrance        | `antojo-front.service` (nginx, 127.0.0.1:3424, `/etc/antojo/nginx.conf`); `/etc/antojo/upstream.conf` says which slot is live                                                                   |
| Live release    | `/opt/antojo/current` → `/opt/antojo/releases/<sha>/.next/standalone`                                                                                                                           |
| Build log       | `/opt/antojo/releases/<sha>.build.log`                                                                                                                                                          |
| Deploy log      | `/var/log/antojo-deploy.log`                                                                                                                                                                    |
| Settings        | `/etc/antojo/production-<slot>.env` (copy of `deploy/box13/production.env`), `/etc/antojo/secrets.env` (from the repository secrets) and the copy each slot started with, `secrets-<slot>.env`  |
| Public entrance | tunnel `antojo-box13` (remotely managed: routes in Cloudflare), connector `cloudflared-antojo.service`, token in `/etc/cloudflared/antojo-tunnel.env`                                           |
| Feedback        | `/opt/antojo/feedback/feedback.jsonl` (one JSON line per "¿Algo para mejorar?" message; outside the releases, kept across deploys)                                                              |
| Last answers    | `/opt/antojo/catalog-answers` (`lib/answer-store.ts`: shown when the catalog does not answer; at most 400 MB, 7 days old; safe to delete)                                                       |
| Notices         | `/opt/antojo/follows/follows.db` (SQLite, `lib/follow/store.ts`: what each account follows, its email, its browsers and the keys that sign), copies of the last 7 days in `backups/`            |
| Ratings         | `/opt/antojo/ratings/ratings.db` (SQLite, `lib/ratings-server.ts`: the faces given to lines of menus, by the hash of a random number); the first release with `RATINGS_DIR` makes it; no copies |
| Mail relay      | `127.0.0.1:2525` = `shop-smtp-tunnel.service` (shop-search-engine's autossh to Postfix on 104), used without login for the feedback notices and the emails of "Seguir"                          |

```bash
ssh box13 'systemctl status "antojo@*" antojo-front cloudflared-antojo; tail -n 20 /var/log/antojo-deploy.log'
curl -s https://antojate.uy/api/health
```

ISR pages regenerate inside the live release; a deploy starts from the build's pages again.

## The owner's panel and its watchdog

`/admin` (`lib/admin`) needs nothing on the server: `ADMIN_EMAIL_SHA256` in `production.env` says who may open
it (`printf '%s' address-in-lower-case | sha256sum`) and the first release with `ADMIN_DIR` makes the folder.

- Every 15 minutes the live release asks the catalog when the sources were last looked at. With nothing fresh for
  two hours it sends an email to `FEEDBACK_MAIL_TO`, once a day while it lasts, and one more when it is back.
- **Look at it**: `journalctl -u 'antojo@*' | grep '\[admin\]'`; what was told is in `/opt/antojo/admin/watchdog.json`.
- **Stop it**: take `ADMIN_DIR` out of `production.env` and push.

## Notices ("Seguir")

The site itself reads once a day what people follow and tells them what changed (`lib/follow`). There is
nothing to install and no secret to add: the first release with `FOLLOWS_DIR` makes the folder, the file and
the two keys that sign (push notices and unsubscribe links).

- **When**: every 5 minutes the live release looks if there is work (`lib/follow/clock.ts`): reading from 7:00,
  notices from 11:00 to 21:00, Uruguay's time, one per person, channel and day. While two releases run only one
  works (a lease in the file), and a release that stops halfway repeats nothing.
- **Look at it**: `journalctl -u 'antojo@*' | grep '\[avisos\]'` (counts only, never who or what).
- **Stop it**: `FOLLOWS_JOB=off` in `production.env` and push: no readings and no notices, the page goes on (and who
  left is still forgotten).
  Without `FOLLOWS_MAIL_FROM` only the emails stop.
- **If the disk is lost**, the follows are lost with it: the copies are on the same disk (they save from a
  mistake, not from losing the box). People follow again; favorites and addresses are not here.
- **A person asks to be erased**: "Dejar de seguir todo" on `/avisos` does it at once (somebody who took out the
  last thing by hand goes the next morning), and the copies forget them in 7 days.
- **Sender**: 104 lets out only the domains it routes, so the emails leave from `admin@checkleaked.cc` under the
  name Antojo. To send from `avisos@antojate.uy`: a line for the domain in `/etc/postfix/sender_transport` on 104,
  its DKIM key, an SPF record that names the server that sends (today `-all`) and DMARC aligned with it (today
  `reject`). Only then change `FOLLOWS_MAIL_FROM`; before, every email would be refused.

### What the job costs

Each followed thing is read once a day, however many people follow it. Measured on the live catalog on
2026-12-28 (reads of 104 real things, from outside the box):

| Followed                       | Requests (mean, most) | Time (mean, most) |
| ------------------------------ | --------------------- | ----------------- |
| A place                        | 1.1, 2                | 0.08 s, 0.18 s    |
| An everyday dish in Montevideo | 9.5, 13               | 1.8 s, 3.6 s      |
| The same in a barrio           | 7.3, 11               | 1.0 s, 1.8 s      |
| Any other dish, whole country  | 5.2, 10               | 0.5 s, 1.4 s      |
| A drink, whole country         | 4.6, 10               | 0.3 s, 0.8 s      |
| A search                       | 3.1, 5                | 0.5 s, 1.2 s      |

Three are read at a time, with at most 6 of the 16 requests the site has under way at once, and the work with the file is small (10,000 people with 60,000 follows of 9,830
different things: 47 MB, 35 s of a day's reading). With 6 follows each and about 4 requests per thing:

| People | Different things | Requests a day | Reading, all of it |
| ------ | ---------------- | -------------- | ------------------ |
| 10     | about 30         | 120            | under 1 min        |
| 1,000  | about 3,100      | 12,000         | about 12 min       |
| 10,000 | about 10,000     | 40,000         | about 40 min       |

Limits: 50 follows per account, 100 new ones a day per account and 500 per address, 20,000 different things in all, 3,000 emails a day (`MAX_MAILS_A_DAY`: with
10,000 people a day of many changes would pass it, and the rest is told the next day).

## One-time setup (done 2026-12-18)

- `bash deploy/box13/bootstrap.sh '<public key>'` as root from a checkout (user, folders, gate,
  units, the key's `restrict,command=` line). Run it again after changing the gate or the units:
  the copy that runs is the installed one. It cuts nothing.
- Tunnel: `cf tunnels create --name antojo-box13 --config-src cloudflare`, routes for
  `antojate.uy`, `www.antojate.uy`, `antojo.cambio-uruguay.com` and `antojo.digitalshopuy.com` (all but the first redirected by `next.config.ts`, rules in `lib/site-address.ts`) to
  `http://127.0.0.1:3424`, token piped into the bootstrap with `--tunnel-token-stdin`. DNS: proxied
  CNAMEs to `<tunnel id>.cfargotunnel.com`.
- Repository secrets: `DEPLOY_SSH_KEY` (private half of the deploy key), `DEPLOY_KNOWN_HOSTS`
  (box13's ed25519 host key, `100.84.47.65 ssh-ed25519 ...`, copied from the box itself),
  `TS_OAUTH_CLIENT_ID` / `TS_OAUTH_SECRET` (tailnet CI client), `CATALOG_API_KEY`, and
  `FEEDBACK_MAIL_TO` (where the feedback notices go; an address kept out of this public repository).
- A new value of a secret reaches the site by re-running the `deploy` job of the live commit: the
  gate rewrites `secrets.env` and, when it changed, starts the same release in the other slot. If it does not come up, the live one goes on with the old value and
  the next deploy tries again.
- Optional repository variable `ANTOJO_HEALTH_URL`: where the job checks the live commit (used
  before the DNS cutover).

## Change of address

`lib/site-address.ts` lists every host of the site and `SITE_URL` says which one is canonical: every
other host redirects there, path and parameters included. `/api` and `/.well-known` answer on every
host. A host older than the canonical one redirects for good (308), a newer one for now (307), so a
domain can be connected before it takes over. Moving is one commit: `SITE_ADDRESS` in that file and the
files listed in `tests/site-address.test.ts` (the test fails until all agree). Once it is live, purge
Cloudflare's cache of the old and the new host: pages it kept still name the old address. Going back is not a plain
revert, because browsers keep the 308.

The move to `antojate.uy` (2026-12-24):

- **Cloudflare zone `antojate.uy`**: proxied CNAMEs of the apex and `www` to the tunnel; the settings of
  cambio-uruguay.com (strict TLS, always HTTPS, TLS 1.2, browser cache as the origin says); a cache rule
  for HTML that sends `s-maxage`; one firewall rule against browser farms that never touches verified
  bots. The domain sends no mail: SPF `-all` and DMARC `reject`.
- **The routes of the two old hosts stay for good**: links, search engines and the MCP Registry's proof
  of `com.cambio-uruguay.antojo` (`/.well-known/mcp-registry-auth`) depend on them.
- **Firebase Auth** (`cambiouruguay-d69e9`): `antojate.uy` has to be an authorized domain, or "Ingresar" fails.
- **AdSense**: `antojate.uy` is a site of its own and waits for its own approval; until then its units stay
  empty. `public/ads.txt` proves it.
- **Search Console**: a property for the new domain with its sitemap, and "Change of address" from the
  property of the old host. Bing and the rest: `npm run indexnow`.
- What a browser stored under the old host (addresses and the cards or list choice of a visitor without an
  account, a signed-in session) did not follow; an account's addresses come back on signing in.

## Roll back

`git revert <sha>` and push: CI deploys the revert. The gate refuses to move backwards to an old
commit on purpose.
