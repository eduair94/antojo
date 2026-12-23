# Videos of food creators on each place's page

Approved by the owner on 2026-12-23.

**Why.** People decide where to eat from short videos. Antojo already reads 247 YouTube videos for `/tops`, but a place's page does not show who tried it.

**Goal.** On `/restaurante/...` and `/local/...`: a section with the videos in which a creator gives an opinion of that place, what they say in one sentence of ours, and the platform's own player.

**Not goals.** Copying videos, covers or quotes; changing the `/tops` ranking; reading comments; searching the 15,000 places one by one.

## Approaches

1. **A checked list of creators, plus the YouTube videos already read (chosen).** Few reads, known people, each account looked at by hand.
2. A search per place. 15,000 searches, and TikTok does not search without an account.
3. Hashtags. Instagram serves one page of each, mostly posts of the places themselves.

## How it works

`npm run creators` = tiktok, instagram, youtube → read → link → build. Each step keeps its answers in `.cache/creators` and only sends what is new.

- **tiktok**: `yt-dlp` lists an account and reads caption and transcript. **instagram**: reels and captions through the owner's Instagram API, slowly. **youtube**: the videos in `.cache/tops/youtube`, with the time of each phrase.
- **read** (Haiku, one video per request): which places they give an opinion of, how, which dish, the second, whether it is paid.
- **link**: by the Instagram account the video names; otherwise Sonnet picks among the catalog's places. In doubt, none.
- **build**: `data/creators/videos.json`, public.
- Claude only through the owner's subscription (`scripts/tops/ask.ts`).

## Rules

- Good and bad opinions are both shown. Paid or invited ones say "Publicidad".
- The creator is named: they published it under that name, and the card links to it. This is the exception to "never who said what"; commenters stay anonymous.
- Nothing on hygiene, health, the law or staff (`printable`).
- Videos older than four years are left out, and so are places closed for good.
- The player loads on a tap: until then nothing is requested from TikTok, YouTube or Instagram.
