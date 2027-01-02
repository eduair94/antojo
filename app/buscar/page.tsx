import { MapPinned } from 'lucide-react';
import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import Link from 'next/link';
import { WithCards } from '@/components/cards/cards-store';
import { MyCardsLine } from '@/components/cards/my-cards-line';
import { TrackView } from '@/components/analytics/track-view';
import { DishCollection } from '@/components/dish/dish-collection';
import { DishGrid } from '@/components/dish/dish-card';
import { listRows, OfferList, type OwnPriceByRow } from '@/components/dish/offer-list';
import { PlaceProductList } from '@/components/place/place-product-list';
import { PlaceList } from '@/components/place/place-list';
import { UnpricedPlaces } from '@/components/place/unpriced-list';
import { FollowRow } from '@/components/follow/follow-row';
import { ChipList } from '@/components/layout/chip-list';
import { Notice, SectionHeading } from '@/components/layout/page-header';
import { Pager } from '@/components/layout/pager';
import { ViewToggle } from '@/components/layout/view-toggle';
import { AppliedFilters } from '@/components/search/applied-filters';
import { FilterSheet } from '@/components/search/filter-sheet';
import { QuickFilters } from '@/components/search/quick-filters';
import { SearchNear } from '@/components/search/search-near';
import { SearchBox } from '@/components/search/search-box';
import { SearchMap, SearchViewToggle } from '@/components/search/search-map';
import { SearchFilters } from '@/components/search/search-filters';
import { SearchSort } from '@/components/search/search-sort';
import type { Spot } from '@/lib/card-discounts';
import { cardDiscounts } from '@/lib/card-discounts-data';
import { CARDS_COOKIE, cardsCookie, readCardsCookie } from '@/lib/my-cards';
import { cartaRows, coversApp, KIND_POOL, kindLines, onlyPriced, searchOwnMenus, searchPlaceNames, searchSpellings, searchUnpriced } from '@/lib/data';
import { hasPage, rareDishes, toDishes, toExplorer } from '@/lib/dish';
import { appBranches } from '@/lib/app-branches';
import { branchesIn, idBatches, searchesThatFit } from '@/lib/branch-search';
import { rareBatch, seedAt } from '@/lib/rare-rail';
import { ownMenus } from '@/lib/own-menus';
import { NEAR_POINT } from '@/lib/addresses';
import { searchPrices } from '@/lib/search-prices';
import { count, price } from '@/lib/format';
import { searchSubject } from '@/lib/follow/subject';
import { nearestZone } from '@/lib/insights';
import { allZones, DEFAULT_ZONE, placeFromParams, zoneLabel, zoneOptions, zoneSlug } from '@/lib/location';
import { searchMapHref } from '@/lib/map';
import {
  activeFilters,
  effectiveSort,
  hasDishFilters,
  hasPostFilters,
  inTypedZone,
  parseSearch,
  QUICK_MAX_PRICES,
  searchesByKind,
  searchBoxFields,
  searchHref,
  typedName,
  UNITS,
  type Params,
} from '@/lib/search';
import { kindSample } from '@/lib/line-order';
import { lineSearches, linesReadPerPlace, matchesDeliveryFilters, matchesDishFilters, matchesLineFilters, matchesPostFilters } from '@/lib/search-lines';
import { directoryHref } from '@/lib/places';
import { mayNamePlace, dishOfChain, namedLinks, nothingFound, openAsked, openNowLinks, placesNamed, searchCity, typedZone } from '@/lib/search-named';
import { dishPath } from '@/lib/dish-path';
import { commonDishNames, dietsOfLine, findDishes, menuSpellings, nearDishes, spellingSuggestion } from '@/lib/taxonomy';
import { statesDiets } from '@/lib/taxonomy/diets';
import { CATEGORIES, CATEGORY_SLUGS, CUISINES, NON_DISH_CATEGORIES, type Rarity } from '@/lib/taxonomy/schema';
import { unpricedRows } from '@/lib/unpriced';
import { AdSlot } from '@/components/ads/ad-slot';
import { AskAddress } from '@/components/address/ask-address';
import { DeckButton } from '@/components/preview/deck-button';
import { looksLikeAddress } from '@/lib/typed-address';
import { firstByDiet, fitsDiets, toAsk } from '@/lib/diet-fit';
import { menusFor } from '@/lib/diet-lines';
import { placeRef } from '@/lib/taxonomy/line-labels';
import { coeliacRule, dietOptions, dietParam, dietPlacesHref, dietWords } from '@/lib/diet-pages';
import { pageMetadata } from '@/lib/seo';
import { MIN_DECK } from '@/lib/preview';

const PAGE_SIZE = 20;
/** Rows read when the dish filters run after the search (they cannot be paged by the catalog). */
const FILTER_POOL = 100;
/** Lines read for the map, two requests of a hundred, and the own menus shown on it. At most two lines per place, so they hold a hundred places or more. */
const MAP_PAGES = 2;
const MAP_LINES = 100 * MAP_PAGES;
const MAP_PLACE_PRODUCTS = 50;
/** Rows read when the visitor's cards filter or order them: the cheapest 300, or the first 300 of the order asked. */
const CARD_PAGES = 3;
/** Lines read of each place with a discount, to show two: the first ones may be drinks or extras, which are left out. */
const DISCOUNT_LINES = 3;
/** Dishes read for a search by type with no words: one catalog search each. */
const KIND_DISHES = 8;
/** Lines listed for a search by type: twelve rows of cards on a wide screen. */
const KIND_LINES = 48;
/** Dishes listed for a search with no words, and for one by diet: those that state it, then those worth asking. */
const DISHES = 96;
const DIET_DISHES = 240;
/** Lines worth asking about, under the ones that state the diet. */
const ASK_LINES = 24;
/** Dishes from restaurants' own menus shown under the delivery results. */
const PLACE_PRODUCTS = 8;
/** The barrio or city that stands for the visitor's point is this close, or none does. */
const NEAR_ZONE_KM = 6;
/** Places that make it and do not publish the price. */
const UNPRICED_PLACES = 8;
/** Restaurants of the name typed, before the link to all of them. */
const NAMED_PLACES = 4;

export async function generateMetadata({ searchParams }: { searchParams: Promise<Params> }): Promise<Metadata> {
  const { q, said } = parseSearch(await searchParams);
  const typed = said ?? q;
  // A shared search about a dish shows that dish.
  const [dish] = q ? findDishes({ q }, 1) : [];
  return pageMetadata({
    // Analytics read the title: a home address typed as a dish stays out of it.
    title: typed && !looksLikeAddress(typed) ? `Dónde comer ${typed}` : 'Explorar platos y cartas',
    description: 'Buscá un plato o una bebida y mirá qué lugares lo venden, a qué precio y a qué distancia, con filtros por precio, puntaje y delivery.',
    path: '/buscar',
    cardOf: dish && hasPage(dish) ? dishPath(dish) : undefined,
    // Result pages are endless combinations; the dish pages are the indexable version.
    index: false,
  });
}

export default async function SearchPage({ searchParams }: { searchParams: Promise<Params> }) {
  const params = await searchParams;
  const asked = parseSearch(params);
  // A diet can consume every word. Following it near a point still needs the barrio.
  const zones = asked.q || (asked.dieta.length && asked.lat && asked.lng) ? await allZones() : [];
  // "Sushi pocitos" is sushi, in Pocitos.
  const inZone = asked.q ? typedZone(asked.q, zones, (words) => findDishes({ q: words }, 400).length) : null;
  const nearPoint = Boolean(asked.lat && asked.lng) && params[NEAR_POINT] === '1';
  const state = inZone ? inTypedZone(asked, inZone, nearPoint) : asked;
  const [place, zoneGroups, rule, discounts, branches] = await Promise.all([
    placeFromParams(inZone && !nearPoint ? { zona: inZone.zona } : params),
    zoneOptions(),
    menusFor(state),
    cardDiscounts(),
    state.tarjeta ? appBranches() : null,
  ]);
  // "Apto celíacos" when nobody knows which menus warn: none at all.
  const { isShown, kitchenOf } = rule.ok ? rule.value : { isShown: () => false, kitchenOf: undefined };
  const sort = effectiveSort(state, place.hasPoint);
  // The visitor's cards ("Mis tarjetas") come in a cookie only this page gets: the orders and the highest price count them.
  const cards = readCardsCookie((await cookies()).get(CARDS_COOKIE)?.value);
  const hasCards = cards.size > 0;
  const menus = ownMenus();
  // With cards the lines are checked as they are read, so the own menus have to be here first; they are kept in memory.
  const asRead = searchPrices({ own: hasCards ? await menus : new Map(), discounts, cards });
  const fitsCards = (at: Spot | null) => !state.tarjeta || (at != null && asRead.hasDiscount(at));
  const band = asRead.band(state.max);
  const spellings = state.q ? menuSpellings(state.q) : [];
  const { searches, match, isAbout } = lineSearches(state, spellings);
  const [firstSearch, ...otherSearches] = searches;
  // A diet is looked for in the menus' own words and every filter is checked before the lines are paged.
  const byDiet = state.dieta.length > 0;
  const byKind = searchesByKind(state);
  // So is a discount of a card. Few places may have one, so the catalog is asked for their lines alone when they fit in a few requests.
  const checksAll = byDiet || state.tarjeta;
  const inPlace = branches && discounts.size > 0 ? branchesIn(branches, place.location, await allZones()) : null;
  const discounted = inPlace && idBatches(inPlace.filter(asRead.hasDiscount).map(({ id }) => id));
  const room = discounted ? Math.floor(searchesThatFit(discounted) / (band ? 2 : 1)) : 0;
  const postFilter = (byKind || !checksAll) && hasPostFilters(state);
  // The map shows at once what the list has in several pages.
  const onMap = state.vista === 'mapa';
  const page = postFilter || onMap ? 1 : state.pagina;
  const units = state.unidades ? UNITS[state.unidades] : undefined;

  const dishRoom = state.q ? 8 : byDiet ? DIET_DISHES : DISHES;
  // Whether a dish has a line fit for people with coeliac disease is not in the index: only the lines answer.
  const listed = state.apto
    ? []
    : firstByDiet(
        findDishes(
          {
            q: state.q,
            // Only kinds of drink ask for drinks, only types of food for dishes; both or neither, either.
            kind: state.bebida.length && !state.cat.length ? 'bebidas' : state.cat.length && !state.bebida.length ? 'platos' : undefined,
            drinkTypes: state.bebida,
            categories: state.cat,
            cuisines: state.cocina,
            minRarity: state.rareza ? (Number(state.rareza) as Rarity) : undefined,
            diets: state.dieta,
            minVendors: 1,
          },
          // By diet, the ones of a single place come first and have no page: a cut here left fewer to show.
          byDiet ? Infinity : 400,
        ).filter(hasPage),
        state.dieta,
        dishRoom,
      );
  const dishes = toDishes(listed);

  // Dine-in menus read from the places' own sites. The price range and what the
  // dish is (type, cuisine, rarity, diet) apply; the other filters describe
  // delivery rows (offers, photos, units, contacts). No source says these
  // places deliver, so "Con delivery" leaves them out.
  const placeSearch =
    firstSearch && !state.entrega
      ? searchOwnMenus(
          {
            q: firstSearch,
            match,
            ...place.location,
            minPrice: state.min,
            maxPrice: state.max,
            sort: place.hasPoint ? 'distance' : 'price_asc',
            limit: onMap ? MAP_PLACE_PRODUCTS : PLACE_PRODUCTS,
          },
          otherSearches,
          hasDishFilters(state) || state.tarjeta
            ? (hit) =>
                fitsCards(hit.place) && statesDiets(hit.product, state.dieta) && isAbout(hit.product) && isShown(hit) && matchesDishFilters(placeRef(hit.product, hit.place), state)
            : undefined,
          hasCards && !place.hasPoint ? asRead.placeOrder : undefined,
          band,
        )
      : null;
  // Who makes it without saying what it costs: only when no filter asks for something nobody knows of them.
  const asksMore = Boolean(state.min || state.max || state.unidades || state.oferta || state.foto || state.entrega || state.tarjeta || byDiet || postFilter);
  const unpricedSearch = state.q && page === 1 && !asksMore ? searchUnpriced([state.q, ...spellings], place.location) : null;
  // "Sui Yuan" is no product of any menu: a restaurant is found by its own name.
  // Every dish of those words counts, also the ones a filter leaves out: "pizza" with "Exóticos" on names no restaurant.
  const dishNames = state.q ? commonDishNames(state.q) : [];
  const nameSearch = state.q && page === 1 && mayNamePlace(state.q, dishNames) ? searchPlaceNames(state.q) : null;
  // "La Pasiva Pocitos" is read as La Pasiva in Pocitos, and it is also a restaurant: its whole name is looked for beside it.
  const wholeName = page === 1 ? typedName(state) : undefined;
  const wholeNameDishes = wholeName ? commonDishNames(wholeName) : [];
  const wholeNameSearch = wholeName && mayNamePlace(wholeName, wholeNameDishes) ? searchPlaceNames(wholeName) : null;
  const lineFilters = {
    ...place.location,
    minPrice: state.min,
    maxPrice: state.max,
    minUnits: units?.min,
    maxUnits: units?.max,
    onSale: state.oferta || undefined,
    withImage: state.foto || undefined,
    sort,
  };
  // Drink rows only when the visitor asks for something (words or a kind of drink): the newest-lines feed stays food.
  const drinks = Boolean(state.q || state.bebida.length);
  const narrowed = Boolean(state.cat.length || state.bebida.length || state.cocina.length || state.rareza);
  // Lines whose menu does not say it and whose recipe suggests it, of the dishes above: after the ones that state it, on the first page. Read beside them.
  const doubtful = byDiet && page === 1 ? dishes.filter((dish) => toAsk(dish, state.dieta).length > 0) : [];
  const doubtsRead = doubtful.length > 0 ? kindLines(kindSample(doubtful, [...state.cat, ...state.bebida], KIND_DISHES), lineFilters, 2, band) : null;
  // With a discount asked for, fewer dishes at every place that has one find more than all of them in the first lines.
  const kinds = byKind ? kindSample(dishes, [...state.cat, ...state.bebida], room > 0 ? Math.min(KIND_DISHES, room) : KIND_DISHES) : [];
  const onlyAt = discounted && room >= (byKind ? 1 : Math.max(1, searches.length)) ? discounted : undefined;
  // A type of food or drink with no words: the lines of its most sold dishes (from each chosen type).
  // Otherwise the same search with or without words; without, it lists every menu line, newest first by default.
  const result = !rule.ok
    ? rule
    : state.tarjeta && discounts.size === 0
      ? { ok: false as const, error: 'No pudimos leer los descuentos con tarjeta en este momento. Probá de nuevo en un rato.' }
      : byKind
        ? await kindLines(kinds, lineFilters, 2, band, onlyAt)
        : await searchSpellings({ ...lineFilters, q: firstSearch, match, perVendor: 2, page, limit: onMap ? MAP_LINES : postFilter ? FILTER_POOL : PAGE_SIZE }, otherSearches, {
            keep: checksAll
              ? (hit) => matchesPostFilters(hit, state) && fitsCards(hit.vendor) && isAbout(hit.product) && isShown(hit) && onlyPriced([hit], { drinks }).length > 0
              : undefined,
            cards: hasCards ? { rank: (lines) => asRead.rank(lines, sort), pay: asRead.pay, band } : undefined,
            branches: onlyAt,
            ...(byDiet
              ? { readPerVendor: linesReadPerPlace(state), pages: state.q || narrowed || state.apto ? undefined : 1 }
              : { pages: onMap && !hasCards ? MAP_PAGES : CARD_PAGES, readPerVendor: onlyAt ? DISCOUNT_LINES : undefined }),
          });
  const doubts = await doubtsRead;
  const askHits = doubts?.ok
    ? doubts.value.items
        .filter(
          (hit) =>
            matchesDeliveryFilters(hit, state) &&
            fitsCards(hit.vendor) &&
            !statesDiets(hit.product, state.dieta) &&
            fitsDiets(dietsOfLine(hit.product), state.dieta) &&
            isShown(hit),
        )
        .slice(0, ASK_LINES)
    : [];
  const { items: placeHits, complete: ownMenusComplete } = (await placeSearch) ?? { items: [], complete: false };
  const prices = hasCards ? asRead : searchPrices({ own: await menus, discounts, cards });
  const kept = !result.ok
    ? []
    : byKind
      ? prices
          .rank(result.value.items, sort)
          .filter((hit) => matchesLineFilters(hit, state) && fitsCards(hit.vendor))
          .slice(0, onMap ? MAP_LINES : KIND_LINES)
      : onlyPriced(result.value.items, { drinks }).filter((hit) => matchesPostFilters(hit, state) && fitsCards(hit.vendor));
  // Both prices of a row whose place also publishes its own menu (lib/own-price.ts), by row key.
  const ownPrices: OwnPriceByRow = {};
  for (const hit of kept) {
    const price = prices.ownPrice(hit);
    if (price) ownPrices[`${hit.vendor.id}-${hit.product.id}`] = price;
  }
  // A price order ranks by the least the visitor can pay for each row: within the page the catalog returned or, with cards, within the lines read.
  const hits = prices.rank(kept, sort);
  const total = result.ok ? result.value.total : 0;
  const stats = result.ok ? result.value.stats : undefined;
  // The cheapest line may be so because of the visitor's card, which the catalog knows nothing of.
  const from = Math.min(stats?.min ?? Infinity, (result.ok ? result.value.least : undefined) ?? Infinity);
  const pages = postFilter ? 1 : Math.min(50, Math.ceil(total / PAGE_SIZE));
  // A search in several spellings has statistics only when each one was read whole.
  const appComplete = result.ok && total <= PAGE_SIZE && (spellings.length === 0 || stats !== undefined) && coversApp(place.location);
  const priced = [...(result.ok ? result.value.items.map(({ vendor }) => vendor.id) : []), ...placeHits.flatMap((hit) => (hit.place ? [`carta:${hit.place.id}`] : []))];
  const unpriced = unpricedRows((await unpricedSearch) ?? [], { ids: new Set(priced), appComplete, ownMenusComplete }).slice(0, UNPRICED_PLACES);
  // Words that name a barrio, a city, a kind of place or a chain have a page of their own.
  const city = searchCity(place, zones);
  const named = state.q ? namedLinks(state.q, zones, city) : [];
  // The chain of "chivito la pasiva" is offered beside the dish, not in its place.
  const ofChain = state.q && named.length === 0 ? dishOfChain(state.q, (words) => findDishes({ q: words }, 1).length) : null;
  const placeLinks = ofChain ? [ofChain] : named;
  // A barrio or a chain has a page of its own, which already lists the places named after it.
  const byWholeName = wholeName ? placesNamed(wholeName, (await wholeNameSearch) ?? [], wholeNameDishes, city) : [];
  const placeName = byWholeName.length > 0 ? wholeName : state.q;
  const restaurants = byWholeName.length > 0 ? byWholeName : state.q && named.length === 0 ? placesNamed(state.q, (await nameSearch) ?? [], dishNames, city) : [];
  // Words that found nothing at all (no dish, no menu line): offer the closest dish words ("chivto" → "chivito"), else the closest dishes.
  const found = dishes.length + hits.length + askHits.length + placeHits.length + unpriced.length;
  // "Pizza abierta ahora": the hours answer it, not the menus. With no food in it ("abierto ahora en Pocitos"), only the hours do.
  const open = openAsked(state.said ?? state.q, state.q, zones);
  const onlyOpen = Boolean(open && (!open.q || open.zone));
  const missing = state.q && result.ok && found === 0 && named.length === 0 && restaurants.length === 0 && !onlyOpen ? state.q : null;
  // The strict diet filter disables dish suggestions, not the address dialog.
  const address = missing && looksLikeAddress(missing) ? missing : null;
  const lost = state.apto ? null : missing;
  const suggestion = lost && !address ? spellingSuggestion(lost) : null;
  const near = lost && !suggestion && !address ? toDishes(nearDishes(lost)) : [];
  // Montevideo has a list of its own; elsewhere, the map around that place.
  const at = open?.zone ?? zones.find(({ id }) => id === place.zoneId);
  const centre = !open?.zone && place.location.lat != null ? place.location : at?.id !== DEFAULT_ZONE ? at : undefined;
  const openNow = open ? openNowLinks({ q: open.q, isFood: found > 0, point: centre?.lat != null && centre.lng != null ? { lat: centre.lat, lng: centre.lng } : null }) : [];
  const suggestedDishes = suggestion ? toDishes(findDishes({ q: suggestion, minVendors: 1 }, 40).filter(hasPage).slice(0, 4)) : [];
  const suggestionHref = suggestion ? searchHref(state, { q: suggestion }) : '';
  // The default zone is no filter: removing its chip would change nothing.
  const filters = activeFilters(state, place.zoneId && place.zoneId !== DEFAULT_ZONE ? place.label : undefined);
  // The quick pills already show (and toggle) these; the chips list the rest.
  const chips = filters.filter(
    (filter) =>
      !['oferta', 'foto', 'directo', 'tarjeta', 'entrega', 'rareza', 'dieta', 'apto'].includes(filter.key) &&
      !(filter.key === 'lat' && state.envio) &&
      !(filter.key === 'max' && (QUICK_MAX_PRICES as readonly number[]).includes(state.max ?? -1)),
  );
  // What the page offers instead of a dead end, for the search_results event.
  const offered = found > 0 ? '' : address ? '(dirección)' : (suggestion ?? named[0]?.label ?? openNow[0]?.label ?? restaurants[0]?.name ?? near[0]?.name ?? '');
  // "Seguir" this search. A point is somebody's address: the barrio or city around it stands for it, and without one near there is nothing to store.
  const around = (state.q || byDiet) && state.lat && state.lng ? nearestZone({ lat: Number(state.lat), lng: Number(state.lng) }, zones, NEAR_ZONE_KM) : undefined;
  const followId = state.lat && !around ? null : searchSubject(state, around && zoneSlug(around));
  const followPlace = around ? `en ${zoneLabel(around)}` : `en ${place.label}`;
  // Why there is nothing: the words are nowhere here, or the filters left them out.
  // The place is named in the sentence itself, so it is not one of "those filters".
  const filtered = filters.some(({ key }) => !['zona', 'lat', 'radio'].includes(key));
  // Filters checked on part of the lines (a type of food reads its most sold dishes only): the page says so, also beside what it found.
  const partial = result.ok && (byKind ? state.tarjeta : checksAll && !stats);
  const nothing = nothingFound({ q: state.q, place, filtered, listed: total > 0, partial });
  const formProps = { state, hasPoint: place.hasPoint, zoneGroups };
  // An order the visitor chose, or a discount, is about these lines: they come right under the controls, so the change is in view.
  const byDiscount = state.oferta || state.tarjeta;
  const noDiscounts = discounted?.length === 0;
  const linesFirst = Boolean(state.orden) || byDiscount || onMap;
  const ofCards = hasCards ? 'Con descuento de tus tarjetas' : 'Con descuento de tarjeta';
  const lede = byDiet
    ? `Hasta dos por local en ${place.label}, de las cartas que lo dicen. No lo deducimos de los ingredientes: ${state.dieta.includes('sin-tacc') ? `si tenés celiaquía, confirmá con el local cómo lo preparan. ${coeliacRule(state.apto)}` : 'ante la duda, preguntá al pedir.'}`
    : byKind
      ? `Hasta dos por local en ${place.label}, de los platos que más locales venden entre los que cumplen estos filtros.`
      : postFilter
        ? `De los primeros ${onMap ? MAP_LINES : FILTER_POOL} resultados, los que cumplen estos filtros.`
        : state.q
          ? undefined
          : sort === 'newest'
            ? `Hasta dos por local en ${place.label}, de las cartas que leímos más recientemente.`
            : `Hasta dos por local en ${place.label}.`;
  const empty = (
    <>
      {noDiscounts ? `Ningún local para delivery ${place.zoneId ? `de ${place.label}` : 'de esa zona'} tiene descuento con ${hasCards ? 'tus tarjetas' : 'tarjeta'}.` : nothing}{' '}
      {suggestion ? (
        <>
          Probá con{' '}
          <Link href={suggestionHref} className="font-medium text-foreground underline underline-offset-4">
            «{suggestion}»
          </Link>
          , otro barrio o quitando filtros.
        </>
      ) : restaurants.length > 0 && !filtered && !onMap ? (
        'Arriba están los lugares con ese nombre.'
      ) : onlyOpen && !onMap ? (
        'Arriba está lo que abre ahora.'
      ) : state.q && filters.length > 0 ? (
        <>
          Probá{' '}
          <Link href={searchHref(parseSearch({ q: state.q, vista: state.vista }))} className="font-medium text-foreground underline underline-offset-4">
            buscarlo sin filtros
          </Link>
          , con otro nombre u otro barrio.
        </>
      ) : (
        `Probá con otro nombre, otro barrio${filters.length > 0 ? ' o quitando filtros' : ' u otra ciudad'}.`
      )}
    </>
  );
  // On the map, the places off the app that sell it too: in pesos, as the price tags are, and only when no filter asks for what their menus cannot answer.
  const ownPins =
    onMap && !state.oferta && !state.unidades
      ? cartaRows(
          placeHits.filter(({ product, place: at }) => product.currency !== 'USD' && (!state.foto || product.image) && (!state.directo || at?.phone)),
          kitchenOf,
          discounts,
        )
      : [];
  const notOnMap = onMap && result.ok && !byKind && total > MAP_LINES;
  const cartas = (
    <section aria-labelledby="resultados" className="mb-10 last:mb-0">
      <SectionHeading
        id="resultados"
        title={state.tarjeta ? ofCards : state.q ? 'En las cartas' : sort === 'newest' ? 'Lo último en las cartas' : 'En las cartas'}
        lede={
          [lede, partial && state.tarjeta && hits.length > 0 ? 'Puede haber más lugares con descuento: no leímos todas las cartas.' : null].filter(Boolean).join(' ') || undefined
        }
        action={
          hits.length > 0 || onMap ? (
            <div className="flex flex-wrap items-center gap-2">
              {hits.length >= MIN_DECK && !onMap ? <DeckButton list="resultados" /> : null}
              <SearchViewToggle state={state} />
            </div>
          ) : undefined
        }
      />
      {hasCards || state.tarjeta || hits.some((hit) => discounts.summary(hit.vendor)) ? <MyCardsLine source="search" className="mb-4" /> : null}
      {/* The map stays with nothing to show, and with a search that failed: another zone or one filter less is a tap away on it. */}
      {onMap ? (
        <SearchMap
          state={state}
          rows={[...listRows(hits, { kitchenOf, discounts, own: ownPrices }), ...ownPins]}
          label={state.q ? `Mapa de ${state.q} en ${place.label}` : `Mapa de las cartas en ${place.label}`}
          note={notOnMap ? 'Hay más lugares: acercate a una zona y tocá «Buscar en esta zona».' : undefined}
          empty={result.ok ? empty : result.error}
          filters={
            <FilterSheet active={filters.length} side="right">
              <SearchFilters {...formProps} idPrefix="v-" />
            </FilterSheet>
          }
          order={<SearchSort id="mapa-orden" state={state} hasPoint={place.hasPoint} />}
          chips={filters.map(({ key, label, removeHref }) => ({ key: `${key}-${label}`, label, href: removeHref }))}
        />
      ) : !result.ok ? (
        <Notice report>{result.error}</Notice>
      ) : hits.length === 0 ? (
        <Notice>{empty}</Notice>
      ) : (
        <OfferList
          hits={hits}
          startRank={(page - 1) * PAGE_SIZE + 1}
          highlightFirst={Boolean(state.q) && sort === 'price_asc' && !state.max && !state.min}
          caption={state.q ? `Resultados para ${state.q} en ${place.label}` : `Productos de las cartas en ${place.label}`}
          own={ownPrices}
          kitchenOf={kitchenOf}
          discounts={discounts}
          withCards
          context="search"
          ranked={sort !== 'newest'}
          name="resultados"
        />
      )}
      {hits.length > 0 && !onMap ? (
        <Pager page={page} pages={pages} prevHref={searchHref(state, { pagina: page - 1 })} nextHref={searchHref(state, { pagina: page + 1 })} anchor="resultados" />
      ) : null}
    </section>
  );
  const preguntar =
    askHits.length > 0 ? (
      <section aria-labelledby="preguntar" className="mb-10 last:mb-0">
        <SectionHeading
          id="preguntar"
          title="Para preguntar"
          lede={`Su carta no dice si son ${dietWords(state.dieta)}; por la receta podrían serlo. ${state.dieta.includes('sin-tacc') ? 'Si tenés celiaquía, preguntá por los ingredientes y por la cocina antes de pedir.' : 'Preguntá al local antes de pedir.'}`}
          action={<ViewToggle context="search" />}
        />
        <OfferList
          hits={askHits}
          asked={state.dieta}
          kitchenOf={kitchenOf}
          discounts={discounts}
          withCards
          caption={`Platos para preguntar en ${place.label}`}
          highlightFirst={false}
          context="search"
          ranked={false}
        />
      </section>
    ) : null;
  // What the visitor typed, also when it was read as a filter; a cuisine chosen in the filters names the page too.
  const typed = state.said ?? state.q;
  const heading =
    typed ??
    (state.cocina.length === 1
      ? `Cocina ${CUISINES[state.cocina[0]].toLowerCase()}`
      : state.dieta.length > 0
        ? `Opciones ${dietWords(state.dieta, state.apto)}`
        : 'Explorar platos');
  const title = `${heading[0].toUpperCase()}${heading.slice(1)}`;

  return (
    <WithCards cards={cardsCookie(cards)}>
      <div className="lg:grid lg:grid-cols-[17rem_1fr] lg:gap-10">
        <aside className="hidden lg:block" aria-label="Filtros">
          <div className="sticky top-[calc(var(--header-h)+1.5rem)] max-h-[calc(100dvh-var(--header-h)-3rem)] overflow-y-auto pr-1 pb-6">
            <SearchFilters {...formProps} idPrefix="f-" autoApply />
          </div>
        </aside>

        <div className="min-w-0">
          {typed && result.ok ? <TrackView event={{ name: 'search_results', params: { search_term: typed.slice(0, 80), results: found, suggestion: offered } }} /> : null}
          <header className="mb-6 space-y-4">
            <h1 className="text-3xl leading-tight font-extrabold tracking-tight sm:text-4xl">{title}</h1>
            <SearchBox size="lg" defaultValue={typed} autoFocus={!typed} deliverToAddress={false} hidden={searchBoxFields(state)} />
            {state.q || byDiet ? (
              <p>
                <Link href={searchMapHref(state, place)} className="inline-flex h-10 items-center gap-1.5 text-sm font-medium underline underline-offset-2">
                  <MapPinned className="size-4" aria-hidden="true" />
                  Ver {state.q ?? 'los lugares'} en el mapa
                </Link>
              </p>
            ) : null}
            {/* Phones: filters and order share a line and the quick filters get the next one whole; from lg (filters in the sidebar) all on one. */}
            <div className="flex flex-wrap items-start gap-2">
              <FilterSheet active={filters.length}>
                <SearchFilters {...formProps} idPrefix="m-" />
              </FilterSheet>
              <SearchSort state={state} hasPoint={place.hasPoint} className="min-w-0 flex-1 sm:flex-none lg:order-last" />
              <div className="w-full min-w-0 lg:w-auto lg:flex-1">
                <QuickFilters state={state} />
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {place.delivery ? (
                <p className="text-sm text-muted-foreground">
                  A menos de <strong className="text-foreground">{place.location.radiusKm} km de tu dirección</strong>, la distancia a la que suelen enviar. Cada local confirma el
                  envío al pedir.
                </p>
              ) : (
                <p className="text-sm text-muted-foreground">
                  En <strong className="text-foreground">{place.label}</strong>
                </p>
              )}
              <AppliedFilters filters={chips} />
            </div>
            {byDiet && (!state.q || state.apto) ? (
              <ChipList
                label="Lugares por dieta"
                items={state.dieta.map((diet) => ({ href: dietPlacesHref([diet], { apto: state.apto })!, label: `Lugares con ${dietOptions([diet], state.apto)}` }))}
              />
            ) : null}
            {state.q && stats && stats.products > 0 && !postFilter ? (
              <p className="tabular text-muted-foreground" role="status">
                {count(stats.vendors)} {stats.vendors === 1 ? 'lugar' : 'lugares'} · desde {price(from)} · mediana {price(stats.median)}
              </p>
            ) : null}
          </header>

          {/* Every block below keeps its distance with a margin under it, never over it: the order changes, and two rules left some touching. */}
          {/* A misspelled word or a restaurant is not a dish to wait for: the page offers the right one. */}
          {followId && result.ok && page === 1 && !suggestion && !address && !onlyOpen && (found > 0 || restaurants.length === 0) ? (
            <FollowRow
              id={followId}
              source={found > 0 ? 'page' : 'empty'}
              {...(found > 0
                ? { gives: `Te avisamos si aparece otro lugar o baja el precio ${followPlace}.` }
                : { label: 'Avisame cuando aparezca', gives: `Buscamos todos los días ${followPlace} y te escribimos si alguien lo suma.`, strong: true })}
              className="mb-6"
            />
          ) : null}

          {address ? (
            <AskAddress title="¿Es tu dirección?" line={address} className="mb-8">
              Acá se buscan platos y locales. Guardala como dirección y te mostramos los lugares que te quedan cerca.
            </AskAddress>
          ) : null}

          {openNow.length > 0 ? (
            <section aria-labelledby="abierto" className="mb-8">
              <SectionHeading
                id="abierto"
                title="Abierto ahora"
                lede="Las cartas de abajo no miran el horario. Acá, solo lo que está abierto, según el horario que publica cada lugar."
              />
              <ChipList items={openNow} />
            </section>
          ) : null}

          {placeLinks.length + restaurants.length > 0 ? (
            <section aria-labelledby="lugares" className="mb-8">
              <SectionHeading id="lugares" title="¿Buscabas un lugar?" />
              {placeLinks.length > 0 ? <ChipList items={placeLinks} /> : null}
              {restaurants.length > 0 ? (
                <div className={placeLinks.length > 0 ? 'mt-4' : undefined}>
                  <PlaceList places={restaurants.slice(0, NAMED_PLACES)} caption={`Lugares llamados ${placeName}`} />
                </div>
              ) : null}
              {restaurants.length > NAMED_PLACES ? (
                <p className="mt-2">
                  <Link href={directoryHref({ q: placeName })} className="inline-flex h-10 items-center text-sm font-medium underline underline-offset-2">
                    Ver todos los lugares con ese nombre
                  </Link>
                </p>
              ) : null}
            </section>
          ) : null}

          {typed && found > 0 && !state.lat && !state.zona ? <SearchNear state={state} /> : null}

          {linesFirst ? cartas : null}
          {linesFirst ? preguntar : null}

          {state.q && dishes.length > 0 ? (
            <section aria-labelledby="platos" className="mb-10">
              <SectionHeading
                id="platos"
                title={dishes.every((dish) => dish.drinkType) ? 'Bebidas' : dishes.some((dish) => dish.drinkType) ? 'Platos y bebidas' : 'Platos'}
                lede="Cada uno con todos los lugares que lo venden, sus fotos y precios."
              />
              <DishGrid dishes={dishes.slice(0, 4)} diets={state.dieta} />
              {dishes.length > 4 ? (
                <ChipList
                  className="mt-3"
                  label="Más platos de esta búsqueda"
                  items={dishes.slice(4).map((dish) => ({ href: `${dishPath(dish)}${dietParam(state.dieta)}`, label: dish.name }))}
                />
              ) : null}
            </section>
          ) : null}

          {suggestion ? (
            <section aria-labelledby="sugerencia" className="mb-10">
              <SectionHeading
                id="sugerencia"
                title={
                  <>
                    ¿Quisiste decir{' '}
                    <Link href={suggestionHref} className="text-primary underline underline-offset-4">
                      {suggestion}
                    </Link>
                    ?
                  </>
                }
                lede={`No encontramos «${state.q}», pero sí estos platos.`}
              />
              {suggestedDishes.length > 0 ? <DishGrid dishes={suggestedDishes} /> : null}
            </section>
          ) : null}

          {lost && !suggestion ? (
            <section aria-labelledby="parecidos" className="mb-10">
              {near.length > 0 ? (
                <>
                  <SectionHeading id="parecidos" title="Lo más parecido" lede={`${nothing} Estos platos se le parecen.`} />
                  <DishGrid dishes={near} />
                </>
              ) : (
                <>
                  <SectionHeading id="parecidos" title="Mirá por tipo de comida" lede={nothing} />
                  <ChipList items={CATEGORY_SLUGS.filter((slug) => !NON_DISH_CATEGORIES.has(slug)).map((slug) => ({ href: `/categoria/${slug}`, label: CATEGORIES[slug] }))} />
                </>
              )}
            </section>
          ) : null}

          <AdSlot kind="display" className="mt-0 mb-6 sm:mb-10" />

          {state.q && !linesFirst ? cartas : null}
          {state.q && !linesFirst ? preguntar : null}

          {(state.q || byDiet) && page === 1 && placeHits.length > 0 ? (
            <section aria-labelledby="locales" className="mb-10 last:mb-0">
              <SectionHeading
                id="locales"
                title="En la carta de otros locales"
                lede="Restaurantes que no están en PedidosYa, con la carta de su propio sitio. Son precios para comer ahí; no sabemos si hacen envíos."
              />
              <PlaceProductList hits={placeHits.slice(0, PLACE_PRODUCTS)} kitchenOf={kitchenOf} discounts={discounts} caption={`${heading} en cartas de restaurantes`} />
            </section>
          ) : null}

          {unpriced.length > 0 ? (
            <div className="mb-10 last:mb-0">
              <UnpricedPlaces
                rows={unpriced}
                title="Lo hacen, sin precio publicado"
                lede="Locales que lo nombran en su web o su Instagram y no dicen cuánto cuesta. Preguntales antes de ir."
              />
            </div>
          ) : null}

          {state.q || state.apto ? null : hasDishFilters(state) ? (
            <section aria-labelledby="platos" className="mb-10">
              <SectionHeading
                id="platos"
                title={`${count(dishes.length)}${dishes.length >= (byDiet ? DIET_DISHES : DISHES) ? '+' : ''} ${dishes.every((dish) => dish.drinkType) ? 'bebidas' : dishes.some((dish) => dish.drinkType) ? 'platos y bebidas' : 'platos'}`}
                lede={
                  doubtful.length > 0
                    ? 'Primero los que las cartas confirman. «Preguntar»: la carta no lo aclara, pero por la receta podría servir.'
                    : 'Cada uno con todos los lugares que lo venden. Abajo, las cartas que los tienen.'
                }
              />
              {dishes.length > 0 ? <DishCollection dishes={dishes.map(toExplorer)} diets={state.dieta} /> : <Notice>Nada con esos filtros todavía.</Notice>}
            </section>
          ) : page === 1 && !byDiscount ? (
            <section aria-labelledby="ideas" className="mb-10">
              <SectionHeading id="ideas" title="Para descubrir" lede="Platos que casi nadie vende en Uruguay, con dónde los encontrás." />
              <DishGrid dishes={rareBatch(rareDishes(), seedAt(Date.now())).dishes} />
            </section>
          ) : null}

          {state.q || linesFirst ? null : cartas}
          {state.q || linesFirst ? null : preguntar}
        </div>
      </div>
    </WithCards>
  );
}
