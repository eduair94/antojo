import 'server-only';
import { loadVendor } from '../branch-reads';
import { fullMenu, overview, placeFacets, priceChanges, type Location } from '../catalog';
import { loadChain, loadChainMenu } from '../chain-reads';
import { CHAINS } from '../chains';
import { cityKind, cityPlaces, cuisineInCity } from '../city-places';
import { businessesWithVideos } from '../creators/list';
import { cardPlaces } from '../card-places-data';
import { attempt, comparableChanges, dishSummary } from '../data';
import { DIET_PAGES, DIET_PAGE_SLUGS, dietPath } from '../diet-pages';
import { dietPlaceLists } from '../diet-reads';
import { allDishPages, allDrinkPages, dishesWhere, getDish, getDrink, type Dish } from '../dish';
import { countryNumbers, localNumbers } from '../dish-facts';
import type { DishNumbers } from '../dish-places';
import { dishImage } from '../dishes';
import { cityName, count, percent, price, shortDate } from '../format';
import { allZones, montevideoBarrios, zoneBySlug, zoneLabel, zoneLocation } from '../location';
import { menuPhotos, ownPhotos } from '../menu-photos';
import { offerLook, showsFood } from '../photo-insight';
import { loadBranch, loadPlace, placeCity } from '../place-reads';
import { signedBy } from '../own-tops';
import { kindInfo, placeCategory, ratingText } from '../places';
import { readSharedTop } from '../shared-tops';
import { SITE } from '../site';
import { photoInsight } from '../taxonomy';
import { CATEGORIES, CUISINES, type CategorySlug, type CuisineSlug, type DietSlug } from '../taxonomy/schema';
import { allTops, topBySlug, type Top } from '../tops';
import { weeklyNote } from '../weekly';
import type { BoardRow, Card, Visual } from './card';
import { CATEGORY_IMAGES, CUISINE_IMAGES, DIET_IMAGES, DRINK_IMAGES, KIND_IMAGES, illustration, topImage } from './illustrations';

/**
 * The share card of each page, by the page's path (lib/og/path.ts). It reads
 * what the page itself reads, so the catalog calls are usually in Next's data
 * cache already. A number that cannot be read is left out, never guessed.
 */

const plural = (value: number, one: string, many: string) => `${count(value)} ${value === 1 ? one : many}`;

/* ---------- Dishes and drinks ---------- */

/** The most appetizing real photo of a dish, by what the photo model saw (3 = not seen yet). */
function bestPhoto(dish: Dish): string | null {
  const seen = dish.photos.map((url) => ({ url, insight: photoInsight(url) })).filter(({ insight }) => showsFood(insight));
  return seen.sort((a, b) => (offerLook(b.insight)?.appeal ?? 3) - (offerLook(a.insight)?.appeal ?? 3))[0]?.url ?? null;
}

function dishVisual(dish: Dish): Visual {
  if (dish.illustration) return { type: 'cutout', image: dish.illustration };
  const fallback = dish.drinkType ? DRINK_IMAGES[dish.drinkType] : CATEGORY_IMAGES[dish.category];
  const url = bestPhoto(dish);
  return url ? { type: 'photo', url, fallback } : { type: 'cutout', image: fallback };
}

function dishCard(dish: Dish, numbers: DishNumbers, where: string): Card {
  const { places, median, atLeast } = numbers;
  return {
    lead: dish.drinkType ? 'Dónde pedir' : 'Dónde comer',
    title: dish.name,
    detail: places > 0 ? `${atLeast ? 'al menos ' : ''}${plural(places, 'lugar', 'lugares')} ${where}` : where,
    // With one or two places a median says no more than their price.
    figure: median == null ? undefined : { value: price(median), label: places > 2 ? 'precio típico' : 'en la carta' },
    visual: dishVisual(dish),
  };
}

async function dishPage(dish: Dish | undefined): Promise<Card | null> {
  if (!dish) return null;
  const live = await countryNumbers(dish);
  // The last taxonomy build has the country's numbers too: they stand in for a failed read, also when some own menus answered.
  const partial = live.places === 0 || (live.atLeast && dish.vendors >= live.places);
  return dishCard(dish, !partial ? live : { places: dish.vendors, from: dish.min, median: dish.median }, 'en Uruguay');
}

async function dishInZone(slug: string, zona: string): Promise<Card | null> {
  const dish = getDish(slug);
  const zone = dish && (await zoneBySlug(zona));
  if (!dish || !zone) return null;
  return dishCard(dish, await localNumbers(dish, zoneLocation(zone)), `${zone.kind === 'city' ? 'en' : 'cerca de'} ${zoneLabel(zone)}`);
}

/** Dishes of a category or cuisine: how many, and what the most sold one usually costs. */
function dishGroup(lead: string, title: string, dishes: Dish[], image: string): Card | null {
  if (!dishes.length) return null;
  const rows = dishes.filter((dish) => dish.median != null).slice(0, 4);
  return {
    lead,
    title,
    detail: 'en Uruguay, y a qué precio',
    figure: { value: count(dishes.length), label: dishes.length === 1 ? 'plato' : 'platos' },
    visual: { type: 'board', heading: 'Precio típico', rows: rows.map((dish) => ({ label: dish.name, value: price(dish.median) })), image },
  };
}

/* ---------- Places and zones ---------- */

/** What the usual dishes cost somewhere. */
async function priceRows(slugs: readonly string[], location: Location): Promise<BoardRow[]> {
  const rows = await Promise.all(
    slugs.map(async (slug) => {
      const dish = getDish(slug);
      const median = dish && (await dishSummary(dish, location))?.median;
      return dish && median != null ? [{ label: dish.name, value: price(median) }] : [];
    }),
  );
  return rows.flat();
}

const CLASSICS = ['milanesa-napolitana', 'chivito-al-pan', 'pizza-muzzarella', 'hamburguesa'] as const;

/** A board of prices, or the picture alone when none could be read. */
function pricesOr(rows: BoardRow[], image: string, heading = 'Precio típico'): Visual {
  return rows.length >= 2 ? { type: 'board', heading, rows, image } : { type: 'cutout', image };
}

async function zoneCard(slug: string, kind: 'ciudad' | 'barrio'): Promise<Card | null> {
  const zone = await zoneBySlug(slug);
  if (!zone || (zone.kind === 'city') !== (kind === 'ciudad')) return null;
  const rows = await priceRows(CLASSICS, zoneLocation(zone));
  return {
    lead: 'Dónde comer en',
    title: zone.name,
    detail: kind === 'ciudad' ? 'y a qué precio' : `${cityName(zone.city)}, y a qué precio`,
    visual: pricesOr(rows, kind === 'ciudad' ? dishImage('chivito-al-pan') : illustration('barrios')),
  };
}

async function cityCard(slug: string): Promise<Card | null> {
  const city = await cityPlaces(slug);
  if (!city) return null;
  const kinds = city.facets.kinds
    .filter((row) => !kindInfo(row.kind).shop)
    .sort((a, b) => b.places - a.places)
    .slice(0, 4);
  return {
    lead: 'Restaurantes en',
    title: city.name,
    detail: 'con teléfono, horario y puntaje',
    figure: { value: count(city.facets.total), label: city.facets.total === 1 ? 'lugar' : 'lugares' },
    visual: {
      type: 'board',
      heading: 'Para elegir',
      rows: kinds.map((row) => ({ label: kindInfo(row.kind).label, value: count(row.places) })),
      image: illustration('restaurantes'),
    },
  };
}

async function kindCard(ciudad: string, tipo: string): Promise<Card | null> {
  const found = await cityKind(ciudad, tipo);
  if (!found) return null;
  const { city, kind, total } = found;
  return {
    lead: 'De mejor a peor puntaje',
    title: kind.heading ?? kind.label,
    detail: `en ${city.name}`,
    figure: { value: count(total), label: total === 1 ? 'lugar' : 'lugares' },
    visual: pricesOr(await priceRows(kind.dishes, { city: ciudad }), KIND_IMAGES[kind.kind]),
  };
}

async function cuisineCityCard(cuisine: string, ciudad: string): Promise<Card | null> {
  if (!Object.hasOwn(CUISINES, cuisine)) return null;
  const slug = cuisine as CuisineSlug;
  const found = await cuisineInCity(slug, ciudad);
  if (!found) return null;
  const { city, places } = found;
  return {
    lead: 'Dónde comer comida',
    title: CUISINES[slug],
    detail: `en ${city.name}`,
    figure: { value: count(places.total), label: places.total === 1 ? 'lugar' : 'lugares' },
    visual: { type: 'cutout', image: CUISINE_IMAGES[slug] },
  };
}

async function chainCard(slug: string): Promise<Card | null> {
  const found = await loadChain(slug);
  if (!found || found.branches.length === 0) return null;
  const { chain, branches } = found;
  const menu = await loadChainMenu(branches);
  const cities = new Set(branches.map((branch) => branch.city)).size;
  return {
    lead: 'Precios y locales',
    title: chain.name,
    detail: cities > 1 ? `en ${count(cities)} ciudades de Uruguay` : 'en Uruguay',
    figure: { value: count(branches.length), label: branches.length === 1 ? 'local' : 'locales' },
    visual: pricesOr(
      (menu.ok ? menu.value.lines : [])
        .filter((line) => line.name.length <= 28)
        .slice(0, 4)
        .map((line) => ({ label: line.name, value: line.range ? `desde ${price(line.range.lowest)}` : price(line.price) })),
      CATEGORY_IMAGES[chain.category],
      'En su carta',
    ),
  };
}

/** The places of a diet, in the country or in one city: the first four of the page. */
async function dietCard(diet: DietSlug, city?: string): Promise<Card | null> {
  const lists = await dietPlaceLists();
  const places = lists.ok ? lists.value[diet].filter((place) => !city || place.city === city) : [];
  if (city && places.length === 0) return null;
  const { title, options } = DIET_PAGES[diet];
  const image = DIET_IMAGES[diet];
  // The card has no room for a warning: the places with one stay out of it.
  const rows = places.filter((place) => place.options > 0 && !place.warned).slice(0, 4);
  return {
    lead: city ? `En ${cityName(city)}` : 'En todo Uruguay',
    title,
    detail: `Lugares con ${options} en su carta`,
    figure: places.length ? { value: count(places.length), label: places.length === 1 ? 'lugar' : 'lugares' } : undefined,
    visual:
      rows.length >= 2
        ? { type: 'board', heading: 'Opciones en su carta', rows: rows.map(({ name, options: total }) => ({ label: name, value: count(total) })), image }
        : { type: 'cutout', image },
  };
}

async function branchCard(id: string): Promise<Card | null> {
  const detail = await loadVendor(id);
  if (!detail) return null;
  const menu = await attempt(() => fullMenu(id));
  const photo = menu.ok ? menuPhotos(menu.value.items)[0]?.src : undefined;
  const kind = detail.googlePlace?.kind ?? 'restaurant';
  const fallback = KIND_IMAGES[kind];
  const rating = ratingText(detail.googlePlace?.rating ?? null, detail.googlePlace?.ratingCount ?? null);
  return {
    lead: 'Carta y precios',
    title: detail.name ?? 'Local',
    detail: [detail.address?.street, cityName(detail.city)].filter(Boolean).join(', '),
    figure: detail.menuProducts > 0 ? { value: count(detail.menuProducts), label: detail.menuProducts === 1 ? 'precio en su carta' : 'precios en su carta' } : undefined,
    rating: rating ?? undefined,
    visual: photo ? { type: 'photo', url: photo, logo: detail.logo, fallback } : { type: 'cutout', image: fallback },
  };
}

async function placeCard(slug: string): Promise<Card | null> {
  const detail = await loadPlace(slug);
  if (!detail) return null;
  const branch = await loadBranch(detail);
  const own = detail.menu?.items.length ?? 0;
  const prices = own || (branch?.lines.length ?? 0);
  const photo = [...ownPhotos(detail.media), ...menuPhotos([...(detail.menu?.items ?? []), ...(branch?.lines ?? [])])][0]?.src;
  const fallback = KIND_IMAGES[detail.kind];
  return {
    lead: placeCategory(detail),
    title: detail.name,
    detail: [detail.street, placeCity(detail)].filter(Boolean).join(', '),
    figure: prices > 0 ? { value: count(prices), label: prices === 1 ? 'precio en su carta' : 'precios en su carta' } : undefined,
    rating: ratingText(detail.rating, detail.ratingCount) ?? undefined,
    visual: photo ? { type: 'photo', url: photo, logo: detail.media?.logo ?? branch?.detail?.logo, fallback } : { type: 'cutout', image: fallback },
  };
}

/* ---------- Rankings ---------- */

function topCard(top: Top | undefined, view: 'gente' | 'fuentes'): Card | null {
  const entries = view === 'gente' ? top?.list.entries : top?.list.broad?.entries;
  if (!top || !entries?.length) return null;
  const { carta } = top.list;
  const dishes = top.carta?.ranks === 'platos';
  return {
    lead: carta ? 'Comparando las cartas' : view === 'gente' ? 'Según la gente' : 'Según todas las fuentes',
    title: top.title,
    detail: 'de Uruguay',
    figure: carta
      ? { value: count(carta.places), label: dishes ? 'cartas leídas' : 'lugares comparados' }
      : view === 'gente'
        ? { value: count(top.list.opinions), label: 'opiniones contadas' }
        : { value: count(top.list.broad!.places), label: 'lugares comparados' },
    visual: { type: 'board', heading: 'Los primeros', rows: entries.slice(0, 4).map(({ name, tier }) => ({ label: name, mark: tier })), image: topImage(top) },
  };
}

/** /tops/compartido/<address>/<version>: a top somebody shared, by its version, so an old card never stands for a new list. */
export const isSharedTop = (segments: readonly string[]): boolean => segments.length === 4 && segments[0] === 'tops' && segments[1] === 'compartido';

async function sharedTopCard(address: string, version: string, visitor: string): Promise<Card | null> {
  const top = await readSharedTop(address, visitor);
  if (!top || String(top.updatedAt) !== version) return null;
  return {
    lead: signedBy(top.author),
    title: top.title,
    detail: `${count(top.entries.length)} puestos, en Antojo`,
    visual: {
      type: 'board',
      heading: 'Los primeros',
      rows: top.entries.slice(0, 4).map(({ name }, index) => ({ label: name, mark: String(index + 1) })),
      image: illustration('tops'),
    },
  };
}

/* ---------- Pages of the site ---------- */

const PAGES: Record<string, () => Promise<Card> | Card> = {
  platos: () => ({
    lead: 'De la milanesa al ramen',
    title: 'Todos los platos',
    detail: `${count(allDishPages().length)} platos con lugares y precios`,
    visual: { type: 'cutout', image: dishImage('ravioles') },
  }),
  exoticos: () => ({
    lead: 'Lo que casi nadie vende',
    title: 'Comidas exóticas',
    detail: `${count(dishesWhere((dish) => dish.rarity >= 2, 'todo').length)} platos y bebidas poco comunes en Uruguay`,
    visual: { type: 'cutout', image: illustration('exoticos') },
  }),
  bebidas: () => ({
    lead: 'De la gaseosa al tannat',
    title: 'Bebidas',
    detail: `${count(allDrinkPages().length)} bebidas, dónde pedirlas y a qué precio`,
    visual: { type: 'cutout', image: illustration('bebidas') },
  }),
  tops: () => ({
    lead: 'Tier lists según la gente',
    title: 'Los mejores lugares',
    detail: `${count(allTops().reduce((sum, { list }) => sum + list.opinions, 0))} opiniones contadas, comida por comida`,
    visual: { type: 'cutout', image: illustration('tops') },
  }),
  videos: async () => {
    const { businesses } = await businessesWithVideos();
    return {
      lead: 'En TikTok, Instagram y YouTube',
      title: 'Dónde comieron los influencers',
      detail: 'Qué pidieron y qué les pareció',
      figure: { value: count(businesses.length), label: 'lugares con video' },
      visual: {
        type: 'board',
        heading: 'Los más visitados',
        rows: businesses.slice(0, 4).map(({ name, unpaid }) => ({ label: name, value: count(unpaid) })),
        image: dishImage('hamburguesa'),
      },
    };
  },
  'descuentos-con-tarjeta': async () => {
    const places = await cardPlaces();
    return {
      lead: 'Itaú, BROU, Santander, OCA y más',
      title: 'Comé con descuento de tu tarjeta',
      detail: 'Cuánto sale cada plato, en lista o en el mapa',
      figure: places ? { value: count(places.length), label: 'lugares con descuento' } : undefined,
      visual: { type: 'cutout', image: dishImage('hamburguesa') },
    };
  },
  barrios: async () => {
    const [zones, barrios] = await Promise.all([allZones(), montevideoBarrios()]);
    const towns = zones.filter((zone) => zone.kind === 'city').length;
    return {
      lead: 'Cuánto cuesta comer',
      title: 'Barrio por barrio',
      detail: barrios.length ? `${count(barrios.length)} barrios de Montevideo y ${count(towns)} ciudades` : 'en Montevideo y todo Uruguay',
      visual: { type: 'cutout', image: illustration('barrios') },
    };
  },
  mapa: () => ({
    lead: 'Buscá un plato y miralo',
    title: 'En el mapa',
    detail: 'Los lugares cerca tuyo, con el precio en cada punto',
    visual: { type: 'cutout', image: illustration('mapa') },
  }),
  'abierto-ahora': () => ({
    lead: 'Restaurantes, pizzerías, panaderías y bares',
    title: 'Abierto ahora',
    detail: 'En Montevideo y en el mapa, hasta qué hora',
    visual: { type: 'cutout', image: illustration('mapa') },
  }),
  buscar: () => ({
    lead: '¿Qué tenés ganas de comer?',
    title: 'Buscá tu plato',
    detail: 'y mirá dónde lo venden y a qué precio',
    visual: { type: 'cutout', image: illustration('buscar') },
  }),
  restaurantes: async () => {
    const facets = await attempt(() => placeFacets());
    return {
      lead: 'Estén o no en apps de delivery',
      title: 'Restaurantes de Uruguay',
      detail: facets.ok ? `${count(facets.value.total)} lugares con teléfono, horario y puntaje` : 'Teléfono, horario, dirección y puntaje',
      visual: { type: 'cutout', image: illustration('restaurantes') },
    };
  },
  cadenas: () => ({
    lead: 'Cuánto cobra cada una',
    title: 'Cadenas de comida',
    detail: `Precios y locales de ${CHAINS.slice(0, 3)
      .map((chain) => chain.name)
      .join(', ')} y más`,
    visual: { type: 'cutout', image: dishImage('hamburguesa') },
  }),
  subas: async () => {
    const found = await attempt(() => priceChanges({ kind: 'price', sort: 'newest', limit: 100 }));
    const changes = found.ok ? comparableChanges(found.value.items).filter((change) => change.changePct) : [];
    // The biggest of the latest changes, one per place and per product: a chain moves its whole menu by 1 % at once.
    const biggest = [...changes].sort((a, b) => Math.abs(b.changePct!) - Math.abs(a.changePct!));
    const perPlace = [...new Map(biggest.map((change) => [change.vendor.id, change] as const).reverse()).values()].reverse();
    const latest = perPlace.filter((change, index) => perPlace.findIndex((other) => other.product.name === change.product.name) === index).slice(0, 4);
    return {
      lead: 'Lo que cambió en las cartas',
      title: 'Subas y bajas',
      detail: 'Precio anterior, precio nuevo y dónde',
      visual:
        latest.length >= 3
          ? {
              type: 'board',
              heading: 'Cambios recientes',
              rows: latest.map((change) => ({ label: change.product.name, value: percent(Math.round(change.changePct!)) })),
              image: illustration('subas'),
            }
          : { type: 'cutout', image: illustration('subas') },
    };
  },
  analiticas: async () => ({
    lead: 'Datos de precios',
    title: 'Cuánto cuesta comer afuera',
    detail: 'Por barrio, por plato y por cocina',
    visual: pricesOr(await priceRows(CLASSICS, { city: 'montevideo' }), illustration('analiticas')),
  }),
  negocios: () => ({
    lead: 'Para restaurantes',
    title: '¿A cuánto vende tu competencia?',
    detail: 'Precio de mercado de cada plato, por barrio',
    visual: { type: 'cutout', image: illustration('negocios') },
  }),
  desarrolladores: () => ({
    lead: 'Para desarrolladores',
    title: 'API, MCP y skill',
    detail: 'Los precios de la comida en Uruguay, sin clave',
    visual: { type: 'cutout', image: illustration('desarrolladores') },
  }),
  novedades: () => ({
    lead: 'Lo que cambió en las cartas',
    title: 'Novedades para comer',
    detail: 'Platos nuevos, precios, descuentos y videos',
    visual: { type: 'cutout', image: illustration('restaurantes') },
  }),
  acerca: () => ({
    lead: 'Quién hace Antojo',
    title: 'Quiénes somos',
    detail: 'De dónde salen los datos y cómo los corregimos',
    visual: { type: 'cutout', image: illustration('buscar') },
  }),
  contacto: () => ({
    lead: 'Un error, una idea, tu local',
    title: 'Contacto',
    detail: SITE.email,
    visual: { type: 'cutout', image: illustration('negocios') },
  }),
  terminos: () => ({
    lead: 'Antes de usar los datos',
    title: 'Términos de uso',
    detail: 'Los precios pueden cambiar: confirmá con el local',
    visual: { type: 'cutout', image: illustration('privacidad') },
  }),
  privacidad: () => ({
    lead: 'Qué se guarda y qué se mide',
    title: 'Privacidad',
    detail: 'Se puede usar sin cuenta',
    visual: { type: 'cutout', image: illustration('privacidad') },
  }),
};

/** The home's card, and the one that stands in when another cannot be drawn. */
export async function homeCard(): Promise<Card> {
  const totals = await attempt(() => overview());
  return {
    lead: 'Dónde comer cada plato',
    title: 'Antojo',
    detail: 'en Uruguay, y a qué precio',
    figure: totals.ok ? { value: count(totals.value.products), label: 'precios de cartas' } : undefined,
    visual: { type: 'cutout', image: dishImage('milanesa-napolitana') },
  };
}

/** The card of a page, or null when there is no such page. Catalog outages propagate. */
/** The week's note: its title is a sentence, so the card names what it holds. */
function noteCard(date: string): Card | null {
  const note = weeklyNote(date);
  if (!note) return null;
  const { branchesTotal, cards, videos } = note.facts;
  return {
    lead: `La nota del ${shortDate(`${date}T12:00:00Z`)}`,
    title: 'Novedades para comer',
    detail: [branchesTotal > 0 && `${count(branchesTotal)} locales nuevos en PedidosYa`, cards.length > 0 && 'descuentos', videos.length > 0 && 'videos']
      .filter(Boolean)
      .join(', '),
    visual: { type: 'cutout', image: illustration('restaurantes') },
  };
}

export async function cardFor(segments: readonly string[], visitor = 'unknown'): Promise<Card | null> {
  const [section, slug, sub, ...rest] = segments;
  if (!section) return homeCard();
  if (isSharedTop(segments)) return sharedTopCard(sub, rest[0], visitor);
  if (rest.length) return null;
  const diet = DIET_PAGE_SLUGS.find((entry) => dietPath(entry) === `/${section}`);
  if (diet) return sub ? null : dietCard(diet, slug);
  if (!slug) return Object.hasOwn(PAGES, section) ? PAGES[section]() : null;
  if (sub) {
    if (section === 'plato') return dishInZone(slug, sub);
    if (section === 'restaurantes') return kindCard(slug, sub);
    if (section === 'cocina') return cuisineCityCard(slug, sub);
    if (section === 'tops' && sub === 'todas-las-fuentes') return topCard(topBySlug(slug), 'fuentes');
    return null;
  }
  switch (section) {
    case 'plato':
      return dishPage(getDish(slug));
    case 'bebida':
      return dishPage(getDrink(slug));
    case 'categoria':
      return Object.hasOwn(CATEGORIES, slug)
        ? dishGroup(
            'Dónde comer',
            CATEGORIES[slug as CategorySlug],
            dishesWhere((dish) => dish.category === slug),
            CATEGORY_IMAGES[slug as CategorySlug],
          )
        : null;
    case 'cocina':
      return Object.hasOwn(CUISINES, slug)
        ? dishGroup(
            'Comida',
            CUISINES[slug as CuisineSlug],
            dishesWhere((dish) => dish.cuisine === slug),
            CUISINE_IMAGES[slug as CuisineSlug],
          )
        : null;
    case 'tops':
      return topCard(topBySlug(slug), 'gente');
    case 'ciudad':
    case 'barrio':
      return zoneCard(slug, section);
    case 'restaurantes':
      return cityCard(slug);
    case 'cadena':
      return chainCard(slug);
    case 'novedades':
      return noteCard(slug);
    case 'local':
      return branchCard(slug);
    case 'restaurante':
      return placeCard(slug);
    default:
      return null;
  }
}
