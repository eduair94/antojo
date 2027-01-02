import type { DishCardData } from '@/components/dish/dish-card';
import type { Place } from './catalog';
import { toAsk } from './diet-fit';
import { dishPath } from './dish-path';
import { dishId, placeId, rowFavorite, type NewFavorite } from './favorites';
import { cityName, count, distance, price } from './format';
import { cardPriceSource } from './card-price';
import { rowPrice, type OfferRow } from './offer-table';
import type { OrderChannels } from './order-channels';
import { lowestPrice } from './own-price';
import { placeCategory, placePath, ratingText } from './places';
import type { LineDiets } from './taxonomy/diets';
import { CUISINES, DRINK_TYPES, type DietSlug } from './taxonomy/schema';

/**
 * What the quick view and the card deck show of anything a list can hold: a
 * dish, a place or a line of a place's menu. Pure, tested in
 * tests/preview.test.ts; the components are in components/preview.
 */

/** What a list is of, as analytics and the words of the view tell it. */
export type PreviewKind = 'plato' | 'lugar' | 'linea';

/** One card of the deck, and what the list remembers of it. */
export interface PreviewCard {
  /** The favorite's id: saving the card is saving this. */
  id: string;
  favorite: NewFavorite;
  title: string;
  subtitle: string | null;
  price: string | null;
  /** What the price is of ("precio mediano", "con Itaú · 25 %"). */
  priceNote: string | null;
  /** The note names a card of the visitor: recordings never hold it. */
  ofMyCard?: true;
  /** At most three short facts, in one line. */
  facts: string[];
  /** Diets, doubts and what the menu warns people with coeliac disease: as on the card of the list, never left out. */
  diets: LineDiets;
  /** Best first; the sides of the card go through them. */
  photos: string[];
  /** The page it leads to. */
  href: string;
  /** Where the rest of it is read from (`/api/vistazo`); null when the list already holds it all. */
  peek: string | null;
}

/** A dish as the lists of cards hold it; `href` and `zone` when its card leads to the prices of one place. */
export interface PreviewDish extends DishCardData {
  href?: string;
}

/** Only what a preview shows: pages hold whole dishes, with every name they go by. */
export function toPreviewDish(dish: DishCardData, href?: string): PreviewDish {
  const { slug, name, cuisine, rarity, vendors, unpriced, appVendors, delivers, median, illustration, drinkType, variants, diets, ask } = dish;
  return {
    slug,
    name,
    cuisine,
    rarity,
    vendors,
    unpriced,
    appVendors,
    delivers,
    median,
    illustration,
    drinkType,
    variants,
    diets,
    ask,
    photos: dish.photos.slice(0, 1),
    ...(href ? { href } : {}),
  };
}

/** "Cocina japonesa" or the kind of drink; null for food from here, which needs no introduction. */
export function dishOrigin(dish: Pick<DishCardData, 'cuisine' | 'drinkType'>): string | null {
  if (dish.drinkType) return DRINK_TYPES[dish.drinkType];
  return dish.cuisine === 'internacional' || dish.cuisine === 'uruguaya' ? null : `Cocina ${CUISINES[dish.cuisine].toLowerCase()}`;
}

/** The painted picture first, as on the card tapped, then the real photos, each once. */
export function dishPhotos(dish: Pick<DishCardData, 'illustration' | 'photos'>, more: readonly string[] = []): string[] {
  return [...new Set([...(dish.illustration ? [dish.illustration] : []), ...dish.photos, ...more])];
}

/** `wanted`: the diets the list was asked for, whose doubts the card tells. */
export function dishCard(dish: PreviewDish, wanted: readonly DietSlug[] = []): PreviewCard {
  const path = dishPath(dish);
  const photos = dishPhotos(dish);
  const id = dishId(path);
  const doubts = toAsk(dish, wanted);
  return {
    id,
    favorite: { id, kind: 'plato', name: dish.name, href: path, ...(photos[0] ? { image: photos[0] } : {}), order: {} },
    title: dish.name,
    subtitle: dishOrigin(dish),
    price: dish.median != null ? price(dish.median) : null,
    priceNote: dish.median != null ? 'precio mediano' : null,
    facts: [
      ...(dish.vendors > 0 ? [`${count(dish.vendors)} ${dish.vendors === 1 ? 'lugar' : 'lugares'}`] : dish.unpriced ? ['Sin precio publicado'] : []),
      ...(dish.delivers ? ['Con delivery'] : dish.delivers === false ? ['Solo retiro'] : []),
    ],
    diets: doubts.length > 0 ? { ask: doubts } : {},
    photos,
    href: dish.href ?? path,
    peek: dishPeekUrl(dish.slug),
  };
}

/** A place as the lists hold it, without what only its own page reads. */
export type PreviewPlace = Pick<
  Place,
  | 'id'
  | 'name'
  | 'kind'
  | 'category'
  | 'address'
  | 'street'
  | 'city'
  | 'cityName'
  | 'lat'
  | 'lng'
  | 'distanceMeters'
  | 'rating'
  | 'ratingCount'
  | 'logo'
  | 'vendorIds'
  | 'menuItems'
>;

export function toPreviewPlace(place: Place): PreviewPlace {
  const { id, name, kind, category, address, street, city, cityName: town, lat, lng, distanceMeters, rating, ratingCount, logo, vendorIds, menuItems } = place;
  return { id, name, kind, category, address, street, city, cityName: town, lat, lng, distanceMeters, rating, ratingCount, logo, vendorIds, menuItems };
}

/** "1,2 km · Av. Brasil 2550 · Montevideo". */
export function placeWhere(place: Pick<Place, 'distanceMeters' | 'street' | 'address' | 'cityName' | 'city'>): string | null {
  const street = place.street ?? place.address?.split(',')[0] ?? null;
  return [distance(place.distanceMeters), street, place.cityName ?? cityName(place.city)].filter(Boolean).join(' · ') || null;
}

export function placeCard(place: PreviewPlace): PreviewCard {
  const id = placeId(`carta:${place.id}`);
  const rating = ratingText(place.rating, place.ratingCount);
  return {
    id,
    favorite: {
      id,
      kind: 'lugar',
      name: place.name,
      ...(place.address ? { detail: place.address } : {}),
      href: placePath(place),
      ...(place.logo ? { image: place.logo } : {}),
      // Its contacts are read again when the favorites open.
      order: {},
    },
    title: place.name,
    subtitle: placeCategory(place),
    price: null,
    priceNote: null,
    facts: [rating ? `★ ${rating}` : null, placeWhere(place)].filter((fact) => fact !== null),
    diets: {},
    photos: [],
    href: placePath(place),
    peek: placePeekUrl(place.id),
  };
}

/** The price shown is the one on the place's own menu, not the app's. */
const pricedByPlace = (row: OfferRow) => row.source === 'carta' || lowestPrice(row) !== row.price;

/** `where`: the place line of the list, which knows the visitor's address. */
export function offerCard(row: OfferRow, where: string | null): PreviewCard {
  const favorite = rowFavorite(row);
  return {
    id: favorite.id,
    favorite,
    title: row.product,
    subtitle: row.vendor,
    price: price(rowPrice(row)),
    ...(row.card?.counts ? { priceNote: cardPriceSource(row.card), ofMyCard: true as const } : { priceNote: pricedByPlace(row) ? 'en su carta' : null }),
    facts: [
      where,
      row.rating ? `★ ${row.rating.toLocaleString('es-UY', { maximumFractionDigits: 1 })}` : null,
      row.delivers ? 'Delivery' : row.delivers === false ? 'Solo retiro' : null,
    ].filter((fact) => fact !== null),
    diets: { diets: row.diets, ask: row.ask, coeliac: row.coeliac, kitchen: row.kitchen },
    photos: row.image ? [row.image] : [],
    href: row.href,
    peek: null,
  };
}

/** What the server adds to a dish (`/api/vistazo?plato=`): only the index is read, no catalog. */
export interface DishPeek {
  summary: string;
  photos: string[];
}

/** The cheapest places of a dish, where its page looks for them (`/api/vistazo?plato=…&precios=1`). */
export interface DishPrices {
  /** "en Montevideo", "en Uruguay", "a 2 km de Pocitos". */
  scope: string;
  /** `own`: the price is on the place's own menu. `gluten`: glutenNote. */
  lines: { key: string; href: string; vendor: string | null; product: string; price: number; own: boolean; where: string | null; gluten: LineDiets }[];
}

/** What the server adds to a place (`/api/vistazo?lugar=`). */
export interface PlacePeek {
  photos: string[];
  /** Some dishes of its menu, the best photographed first. */
  menu: { name: string; price: string | null; gluten: LineDiets }[];
  order: OrderChannels;
  /** Google Maps has no phone for it. */
  noPhone: boolean;
  delivers: boolean | null;
}

export const CHEAPEST_SHOWN = 3;
/** Under this many, a list is read at a glance: no deck is offered. */
export const MIN_DECK = 5;

/**
 * What goes with a gluten-free line wherever it is named: that it is, and what
 * its menu warns. A kitchen nobody checked is one to ask, never a clean one.
 * Nothing for any other line.
 */
export function glutenNote({ diets, coeliac, kitchen }: LineDiets): LineDiets {
  if (!diets?.includes('sin-tacc')) return {};
  return { diets: ['sin-tacc'], ...(coeliac ? { coeliac } : {}), kitchen: kitchen ?? 'unread' };
}

/** The cheapest lines, one per place: three sizes of one pizzeria are one place to go. */
export function cheapestPlaces(rows: readonly OfferRow[], withCity: boolean): DishPrices['lines'] {
  const seen = new Set<string>();
  return [...rows]
    .sort((a, b) => lowestPrice(a) - lowestPrice(b))
    .filter((row) => !seen.has(row.vendorId) && seen.add(row.vendorId))
    .slice(0, CHEAPEST_SHOWN)
    .map((row) => ({
      key: row.key,
      href: (row.source === 'app' && pricedByPlace(row) && row.ownHref) || row.href,
      vendor: row.vendor,
      product: row.product,
      price: lowestPrice(row),
      own: pricedByPlace(row),
      where: [distance(row.distanceMeters), row.street, withCity && row.city ? cityName(row.city) : null].filter(Boolean).join(' · ') || null,
      gluten: glutenNote(row),
    }));
}

const query = (params: Record<string, string>) => `/api/vistazo?${new URLSearchParams(params)}`;
export const dishPeekUrl = (slug: string): string => query({ plato: slug });
export const placePeekUrl = (id: string): string => query({ lugar: id });
/** A card of a barrio leads to /plato/<slug>/<zona>: its prices are read there too. */
export function dishPricesUrl(dish: Pick<PreviewDish, 'slug' | 'href'>): string {
  const zone = dish.href?.match(/^\/plato\/[^/]+\/([^/?#]+)/)?.[1];
  return query({ plato: dish.slug, precios: '1', ...(zone ? { zona: zone } : {}) });
}
