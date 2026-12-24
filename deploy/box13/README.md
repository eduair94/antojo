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
   points `/opt/antojo/current` at the release's `.next/standalone`, restarts `antojo.service` and
   waits for `/api/health` to answer with the commit. A release that does not come up is rolled
   back to the previous one and the job fails. The last 3 releases stay.
4. The job then checks `/api/health` through Cloudflare: the address visitors use.

A deploy takes ~5 min. `taxonomy.yml` starts CI itself after its weekly commit (a push made with
`GITHUB_TOKEN` starts no workflow).

## On the box (read-only for people; changes only through CI)

| What            | Where                                                                                                                                                 |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| Service         | `antojo.service` (Node 26, `server.js`, 127.0.0.1:3420, user `antojo`, MemoryMax 3G)                                                                  |
| Live release    | `/opt/antojo/current` → `/opt/antojo/releases/<sha>/.next/standalone`                                                                                 |
| Build log       | `/opt/antojo/releases/<sha>.build.log`                                                                                                                |
| Deploy log      | `/var/log/antojo-deploy.log`                                                                                                                          |
| Settings        | `/etc/antojo/production.env` (copy of `deploy/box13/production.env`), `/etc/antojo/secrets.env` (from the repository secret)                          |
| Public entrance | tunnel `antojo-box13` (remotely managed: routes in Cloudflare), connector `cloudflared-antojo.service`, token in `/etc/cloudflared/antojo-tunnel.env` |
| Feedback        | `/opt/antojo/feedback/feedback.jsonl` (one JSON line per "¿Algo para mejorar?" message; outside the releases, kept across deploys)                    |
| Last answers    | `/opt/antojo/catalog-answers` (`lib/answer-store.ts`: shown when the catalog does not answer; at most 400 MB, 7 days old; safe to delete)             |
| Mail relay      | `127.0.0.1:2525` = `shop-smtp-tunnel.service` (shop-search-engine's autossh to Postfix on 104), used without login for the feedback notices           |

```bash
ssh box13 'systemctl status antojo cloudflared-antojo; tail -n 20 /var/log/antojo-deploy.log'
curl -s https://antojate.uy/api/health
```

ISR pages regenerate inside the live release; a deploy starts from the build's pages again.

## One-time setup (done 2026-12-18)

- `bash deploy/box13/bootstrap.sh '<public key>'` as root from a checkout (user, folders, gate,
  units, the key's `restrict,command=` line). Run it again after changing the gate or the units:
  the copy that runs is the installed one.
- Tunnel: `cf tunnels create --name antojo-box13 --config-src cloudflare`, routes for
  `antojate.uy`, `www.antojate.uy`, `antojo.cambio-uruguay.com` and `antojo.digitalshopuy.com` (all but the first redirected by `next.config.ts`, rules in `lib/site-address.ts`) to
  `http://127.0.0.1:3420`, token piped into the bootstrap with `--tunnel-token-stdin`. DNS: proxied
  CNAMEs to `<tunnel id>.cfargotunnel.com`.
- Repository secrets: `DEPLOY_SSH_KEY` (private half of the deploy key), `DEPLOY_KNOWN_HOSTS`
  (box13's ed25519 host key, `100.84.47.65 ssh-ed25519 ...`, copied from the box itself),
  `TS_OAUTH_CLIENT_ID` / `TS_OAUTH_SECRET` (tailnet CI client), `CATALOG_API_KEY`, and
  `FEEDBACK_MAIL_TO` (where the feedback notices go; an address kept out of this public repository).
- A new value of a secret reaches the site by re-running the `deploy` job of the live commit: the
  gate rewrites `secrets.env` and, when it changed, restarts the unit.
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
