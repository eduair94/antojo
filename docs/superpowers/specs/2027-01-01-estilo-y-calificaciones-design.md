# Livelier look, a changing row of rare dishes, and ratings in one tap

Asked by the owner on 2027-01-01. Approved the same day in chat; nothing is published before they see the screenshots.

## Why

The owner finds the site too minimalist. The home opens with a flat green board, half of it empty on a desktop. The row of
rare dishes shows the same 8 every time, out of 1,211 with a photo and a price. Visitors can save a dish and report an error,
but cannot say whether what a place cooks is good.

## What the owner decided

| Question            | Decision                                                                                                 |
| ------------------- | -------------------------------------------------------------------------------------------------------- |
| Look                | The painted pictures we have, and OpenAI for the missing ones, plus one short looping video (Higgsfield) |
| What is rated       | The dish of each place ("la napolitana de Bar X"), not the dish in general                               |
| Who rates, who sees | No account, public. Shown from 5 votes. One vote per device, a limit per connection, no IP stored        |
| Publishing          | Screenshots first; it ships when the owner says so                                                       |

## Approaches

1. Painted pictures only: lightest. 2. The same plus one video: **chosen**; the video loads after the picture. 3. A new visual
   identity: dropped, it loses the green, cream and red the social accounts use too.

## Design

**Look (home and dish cards).**

- The board at the top holds a real scene: a still first (the page's largest paint), then a silent loop of about 5 s over it.
  The loop is asked for only after the page has loaded, never with "reduce motion" or data saving on, and stops out of view.
- Types of food and cuisines go from text pills to tiles with their painted picture (`CATEGORY_IMAGES`, `CUISINE_IMAGES`).
  The most common ones are tiles; the rest stay as pills, so no link is lost.
- "Más formas de buscar" cards get their painted pictures. A place without a photo in the home ranking shows the dish's
  painted picture, labelled "Imagen ilustrativa", instead of a grey box.
- Motion is short, on transform and opacity, and off for who asks for less.

**Rare dishes.** A pool of dishes with rarity 2 or 3, a price and a real, appetising photo (`appeal` 4 or 5). The server
orders it with a seed that changes each half hour; the row asks for more as it is moved and puts first what this browser has
not seen. On desktop it becomes a row with arrows instead of a fixed grid.

**Ratings.** Three faces: "No me gustó", "Bien", "Riquísimo". One tap saves, another face changes it, the same one takes it
back. They sit in the quick view of a dish's list and on each line of a place's menu, with the heart beside them. Rating marks
the dish as "Lo probé". From 5 votes everybody reads "Le gustó a 11 de 12" (Bien plus Riquísimo).

- One SQLite file on box13 (`RATINGS_DIR`), as "Seguir" does: both releases of a deploy can use it at once.
- The browser makes a random number for itself; the server keeps only its hash. From one connection, at most 3 new votes a day
  on one line and 100 in all, counted in memory.
- No scheduled task: votes add up by themselves. Ratings are never marked up as `aggregateRating`.

**Hearts.** Dish cards get the heart they lacked, also in the row of rare dishes.

## Not in this change

Written reviews, ratings of a place as a whole, sorting by rating (no votes yet), ratings kept in the account.
