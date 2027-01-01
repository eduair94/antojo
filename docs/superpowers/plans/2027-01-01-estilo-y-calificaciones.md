# Livelier look, rare dishes that change and ratings: plan

**Goal:** the home looks alive, the rare dishes change, and a visitor rates what a place cooks in one tap.

**Spec:** `docs/superpowers/specs/2027-01-01-estilo-y-calificaciones-design.md`

**Execution:** in one session, one branch (`estilo-calificar`), one commit per task, an independent review at the end.

## Global constraints

- AGENTS.md binds: theme tokens only, 40 px targets, pure rules in `lib/` with tests, no sideways scroll except the home rows.
- Site text in Spanish (voseo), ASD-STE100. Results show from **5** votes. Limits: **3** per line and day, **100** per day, per connection.
- No production change outside CI, and no push to `main` before the owner sees the screenshots.

## Review focus

1. The visitor taps two faces fast: the last one wins, here and on the server.
2. The server does not answer: the face goes back and the page says so.
3. localStorage is closed (private mode): the faces still work for that page.
4. The pool is exhausted or the API fails: the row stays as it is, with no endless requests.
5. Somebody opens the site during a deploy: two processes write to the same file.

## Tasks

- [ ] **1. Rating rules.** `lib/ratings.ts`, `tests/ratings.test.ts`. `RATINGS` (1 mal, 2 bien, 3 rico), `isRatedLine(id)`,
      `validateVote(body)`, `validateAsk(body)` (at most 100 ids), `summary({bad, good, great})` (null under 5), `parseOwnRatings`,
      `setOwnRating`.
- [ ] **2. Rating store and API.** `lib/ratings-server.ts` (`RatingStore.open(dir)`, `vote`, `results`, `handleVote`, `handleAsk`),
      `app/api/calificaciones/route.ts` (PUT votes, POST asks), `RATINGS_DIR` in `deploy/box13/production.env`,
      `tests/ratings-server.test.ts` with two stores on one file.
- [ ] **3. Rating in the page.** `components/ratings/rating-store.ts` (own votes, results asked in batches), `rate-line.tsx` (three
      faces), `rating-result.tsx`; used in `offer-quick-view.tsx`, `offer-card.tsx` and `menu-browser.tsx`; event `rating`; privacy page.
- [ ] **4. Rare dishes.** `lib/rare-rail.ts` (pure: `shuffled(items, seed)`, `unseenFirst`, `seedAt`), `rareDishes()` in `lib/dish.ts`,
      `app/api/exoticos/route.ts`, `components/dish/rare-rail.tsx`; heart on `DishCard`; event `rare_more`.
- [ ] **5. Look.** `components/home/hero-scene.tsx`, `components/layout/picture-tiles.tsx`, home sections, files in `public/portada`.
- [ ] **6. Ship-ready.** AGENTS.md and README, format, types, tests, build, `impeccable` detect/audit/polish at 360, 740 and 1280 px,
      `change-reviewer`, screenshots to the owner.
