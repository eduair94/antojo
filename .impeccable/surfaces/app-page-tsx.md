---
version: 1
slug: "app-page-tsx"
primary_target: "app/page.tsx"
related_targets: []
---

# Surface: home / dish search (`app/page.tsx`)

Mode: Persuade. Audience: diners in Uruguay (mostly phone, from search) looking for one dish; businesses secondary (entry "Para negocios"). Job: type a dish, see who sells it near you, price and distance; browse other dishes. Proof: real API numbers (places count, from-price, median, seen date), never invented. Constraints: Spanish rioplatense; AI dish images labelled "imagen ilustrativa"; restaurant photos only as the real photo inside a listing; no delivery-app branding.

## Direction contract

THESIS: Every dish is a stall in Montevideo's Mercado del Puerto: one hand-painted signboard per plate, the best nearby price painted biggest, the places hung beneath. Refuses the delivery-app grid of identical photo cards.

OWN-WORLD: Deep iron-green painted wood and black cast-iron arches as ground; enamel-cream signboards with sign-painter lettering (shaded, gilt-outlined) for dish names; ember red reserved for the single best price per view; gilt for ornament rules; warm grill glow lights only the active board, the rest of the hall rests in shade. Each board carries a fixed data band: places, from, median, seen.

STORY: The visitor sees the question, types a dish, reads at once where it is sold nearby and for how much, believes the numbers because each shows when it was seen, and either opens a place or walks the hall to another dish.

FIRST VIEWPORT: Top bar (wordmark, Platos, Barrios, Subas de precio, Para negocios, city). A wide painted board spanning the upper third holds "¿Qué tenés ganas de comer?" with the working search (dish field, location chip, Buscar). Below it the lead dish board at ~60% width: dish illustration left, name in sign lettering, data band, three nearest places with distance and price. Under the counter, the next three dish boards start.

FORM: Mercado del Puerto stall signage, candidate 6 of 7 on my ordered list; seed:927009efb085c64f. Raises: size is billing (bollywood); one ember spot per view (raygun); fixed data band (pickling); only the active board lit (plankton).

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance

## Approved comp

`.impeccable/mocks/comp-2.png` (price-ladder board), approved 2026-12-15. Carry forward: one giant stall board owns the first viewport; search lettered in its header; answer as a ladder of places ranked by price, cheapest rung lit in ember with the price painted largest; painted dish at the board left; strip of smaller dish boards below. Do not literalize: the invented filler places/prices (La Pasiva, Bar Tinkal, El Fogón), the photographic market background beyond the framing columns.

## Plan and asset review

Owner approved everything in chat on 2026-12-15: "Todo aprobado según tus recomendaciones." and "No detenerse hasta terminar y darme link". Review page session 9eb91cab… timed out unanswered; approval recorded from the chat.
