import { describe, expect, it } from 'vitest';
import {
  MATCH_METERS,
  MapsSearchError,
  brandOf,
  mapsPlaceUrl,
  mapsSearchUrl,
  matchReach,
  parseMapsSearch,
  pickPlace,
  searchQueries,
  type MapsPlace,
} from '@/lib/google-maps-search';

interface Listing {
  name: string;
  lat: number;
  lng: number;
  phone?: string;
  link?: string;
  category?: string;
  placeId?: string;
}

/** A place the way the answer carries it: a long array with a few known positions. */
function listing({ name, lat, lng, phone, link, category, placeId }: Listing): unknown[] {
  const place: unknown[] = [];
  place[11] = name;
  place[9] = [null, null, lat, lng];
  if (phone) place[178] = [[phone]];
  if (link) place[7] = [link];
  if (category) place[13] = [category];
  if (placeId) place[78] = placeId;
  const item: unknown[] = [];
  item[14] = place;
  return item;
}

/** The whole answer: a guard line, then `[[query, [items]]]`. A list of results starts with an item that is no place. */
function answer(query: string, listings: Listing[], { header = listings.length > 1 }: { header?: boolean } = {}): string {
  const items = [...(header ? [[query, null, null]] : []), ...listings.map(listing)];
  return `)]}'\n${JSON.stringify([[query, items]])}`;
}

const SETTEBELLO = { name: 'Settebello', lat: -34.8915, lng: -56.1258 };

describe('parseMapsSearch', () => {
  it('reads the one place of an exact match', () => {
    const places = parseMapsSearch(
      answer('Settebello', [{ name: 'Pizzetería Settebello', lat: -34.89151, lng: -56.12581, phone: '2613 5947', category: 'Pizzería a domicilio', placeId: 'ChIJWzbj' }]),
    );
    expect(places).toEqual([
      {
        name: 'Pizzetería Settebello',
        lat: -34.89151,
        lng: -56.12581,
        phone: '+59826135947',
        website: null,
        instagram: null,
        category: 'Pizzería a domicilio',
        placeId: 'ChIJWzbj',
      },
    ]);
  });

  it('reads every place of a list and skips the item that is not one', () => {
    const places = parseMapsSearch(
      answer('la familia pizzeria', [
        { name: 'Leo Bar', lat: -34.73, lng: -56.23, phone: '2364 5465' },
        { name: 'Pizzería "La Familia"', lat: -34.72, lng: -56.2, phone: '094 560 550' },
      ]),
    );
    expect(places.map((place) => [place.name, place.phone])).toEqual([
      ['Leo Bar', '+59823645465'],
      ['Pizzería "La Familia"', '+59894560550'],
    ]);
  });

  it('keeps a place without a phone and drops a number that is not Uruguayan', () => {
    const [feola, abroad] = parseMapsSearch(
      answer('x', [
        { name: 'Heladería Feola', lat: -34.48, lng: -54.33 },
        { name: 'Bendito Sushi', lat: -23.5, lng: -46.6, phone: '+55 11 4444 5555' },
      ]),
    );
    expect(feola.phone).toBeNull();
    expect(abroad.phone).toBeNull();
  });

  it('keeps the own website, reads Instagram as a handle and leaves delivery apps out', () => {
    const [own, wrapped, instagram, app] = parseMapsSearch(
      answer('x', [
        { name: 'A', lat: 0, lng: 0, link: 'http://www.pizzapi.com.uy/' },
        { name: 'B', lat: 0, lng: 0, link: '/url?q=https://www.lapasiva.com.uy/&opi=1' },
        { name: 'C', lat: 0, lng: 0, link: 'https://www.instagram.com/donnapolitanomvd/?__d=11' },
        { name: 'D', lat: 0, lng: 0, link: 'https://www.pedidosya.com.uy/restaurantes/montevideo/x-menu' },
      ]),
    );
    expect(own.website).toBe('https://www.pizzapi.com.uy');
    expect(wrapped.website).toBe('https://www.lapasiva.com.uy');
    expect([instagram.website, instagram.instagram]).toEqual([null, 'donnapolitanomvd']);
    expect([app.website, app.instagram]).toEqual([null, null]);
  });

  it('reads an answer without results as none', () => {
    expect(parseMapsSearch(`)]}'\n${JSON.stringify([['nada']])}`)).toEqual([]);
    expect(parseMapsSearch(`)]}'\n${JSON.stringify([['nada', null]])}`)).toEqual([]);
  });

  it('refuses anything that is not a search answer, so a block page is never "no results"', () => {
    expect(() => parseMapsSearch('<html><body>Our systems have detected unusual traffic</body></html>')).toThrow(MapsSearchError);
    expect(() => parseMapsSearch(`)]}'\n{"error":1}`)).toThrow(MapsSearchError);
    expect(() => parseMapsSearch('')).toThrow(MapsSearchError);
  });
});

describe('pickPlace', () => {
  const place = (name: string, lat: number, lng: number, phone: string | null = null): MapsPlace => ({
    name,
    lat,
    lng,
    phone,
    website: null,
    instagram: null,
    category: null,
    placeId: null,
  });

  it('takes the place next door whose name holds the branch name', () => {
    const match = pickPlace(SETTEBELLO, [place('Pizzetería Settebello', -34.89151, -56.12581, '+59826135947')]);
    expect(match?.place.name).toBe('Pizzetería Settebello');
    expect(match?.meters).toBeLessThan(5);
  });

  it('takes the brand of a "Brand - Barrio" name, a few blocks away at most', () => {
    const branch = { name: 'La Campeona - Punta Carretas', lat: -34.92395, lng: -56.15601 };
    expect(pickPlace(branch, [place('La Campeona Empanadas', -34.92396, -56.15603, '+59827145968')])?.place.phone).toBe('+59827145968');
    // The same brand 2.5 km away is its other branch.
    expect(pickPlace(branch, [place('La Campeona Empanadas', -34.905, -56.17, '+59824187541')])).toBeNull();
  });

  it('wants the name to come first once the place is not next door', () => {
    // About 220 m north: within reach of a name that starts the other, not of words found elsewhere in it.
    expect(pickPlace(SETTEBELLO, [place('Pizzetería Settebello', -34.8895, -56.1258, '+59826135947')])).toBeNull();
    expect(pickPlace(SETTEBELLO, [place('Settebello Carrasco', -34.8895, -56.1258)])?.place.name).toBe('Settebello Carrasco');
  });

  it('never takes a neighbour with another name', () => {
    // Four meters away: the next door, not the branch's own point.
    expect(pickPlace({ name: 'La Cocina De Sergio', lat: -34.8622, lng: -56.1806 }, [place('Los Tavarez', -34.86224, -56.1806, '+59822011634')])).toBeNull();
    expect(pickPlace({ name: 'Santa Rita - Colonia', lat: -34.4703, lng: -57.8532 }, [place('Calle de Sta. Rita', -34.4701, -57.8529)])).toBeNull();
  });

  it('prefers the listing with a phone when Google Maps has the business twice at one door', () => {
    const match = pickPlace(SETTEBELLO, [place('Settebello', -34.8915, -56.1258), place('Settebello', -34.89158, -56.12585, '+59826135947')]);
    expect(match).toMatchObject({ by: 'name', place: { phone: '+59826135947' } });
  });

  it("never trades the closest listing for the phone of the brand's next branch", () => {
    // About 330 m north: within reach of the name, but another shop.
    const match = pickPlace(SETTEBELLO, [place('Settebello', -34.8915, -56.1258), place('Settebello', -34.8885, -56.1258, '+59826135947')]);
    expect(match).toMatchObject({ by: 'name', place: { phone: null } });
    expect(match?.meters).toBeLessThan(20);
  });

  it('takes the place on the very point of the branch as its address, whatever its name', () => {
    const poke = { name: 'Club Del Poke - Lagomar', lat: -34.8352102, lng: -55.9816536 };
    const market = place('Columbia Market', -34.8352102, -55.9816536, '+59894004392');
    expect(pickPlace(poke, [place('Lagomar Country Club', -34.8388054, -55.9816741), market])).toMatchObject({ by: 'address', meters: 0, place: { name: 'Columbia Market' } });
    // A listing with the branch's own name comes first, even without a phone.
    expect(pickPlace(poke, [market, place('Club del Poke', -34.8353, -55.9817)])).toMatchObject({ by: 'name', place: { name: 'Club del Poke' } });
  });
});

describe('matchReach', () => {
  it('goes furthest for the same words', () => {
    expect(matchReach('Sushiapp Zonamerica', 'Sushiapp Zonamerica')).toBe(MATCH_METERS.same);
    expect(matchReach('La Campeona - Punta Carretas', 'La Campeona Empanadas')).toBe(MATCH_METERS.same);
    expect(matchReach('Cibo Empanadas - Paseo Del Este', 'CIBO paseo del este')).toBe(MATCH_METERS.same);
    expect(matchReach('Chichone - Lagomar', 'Chichone')).toBe(MATCH_METERS.same);
    // The same name written without its spaces.
    expect(matchReach('Sushiapp Parque Miramar', 'Sushi App Parque Miramar')).toBe(MATCH_METERS.same);
  });

  it('follows a name that starts the other for a few blocks', () => {
    expect(matchReach("McDonald's Costa Urbana Exterior", "McDonald's")).toBe(MATCH_METERS.brand);
    expect(matchReach('Settebello', 'Settebello Carrasco')).toBe(MATCH_METERS.brand);
  });

  it('keeps a short name next door, however well it fits', () => {
    // "Mila" starts half the milanesa places of the country.
    expect(matchReach('Mila Oriental - Paysandú', 'Mila cafe')).toBe(MATCH_METERS.nextDoor);
    expect(matchReach('Grot Carrasco', 'Grøt')).toBe(MATCH_METERS.nextDoor);
    expect(matchReach('Pronto - Centro', 'Pronto!')).toBe(MATCH_METERS.nextDoor);
    expect(matchReach('Fábrica - Burgers & Milas', 'Fabrica de Pastas "Mi Plato"')).toBe(MATCH_METERS.nextDoor);
  });

  it('takes words found elsewhere in the name only next door, and not a short one', () => {
    expect(matchReach('Settebello', 'Pizzetería Settebello')).toBe(MATCH_METERS.nextDoor);
    expect(matchReach('Churros Facal', 'Bar Facal')).toBe(MATCH_METERS.nextDoor);
    expect(matchReach('Veggie Time - 100% Vegano', 'PIZZA TIME')).toBe(0);
  });

  it('asks less of the names in the same building', () => {
    expect(matchReach('KFC - Portones', 'KFC')).toBe(MATCH_METERS.door);
    expect(matchReach('Grido Portones - 4150', 'Grido helado')).toBe(MATCH_METERS.door);
    expect(matchReach('Il Mondo Prado', 'Il Mondo della Pizza')).toBe(MATCH_METERS.door);
    expect(matchReach('Mundo Mila Prado', 'MundoMila - Mob Garden Prado')).toBe(MATCH_METERS.door);
    expect(matchReach('Don Pepe', 'Don Juan')).toBe(0);
    expect(matchReach('Pizza Mozza Pérez Castellano', 'Pizza Mania Pérez Castellano')).toBe(0);
  });

  it('is not fooled by a place called like the barrio or by a kind of place', () => {
    expect(matchReach('Chichone - Lagomar', 'Lagomar')).toBe(0);
    expect(matchReach('La Cocina De Sergio', 'Los Tavarez')).toBe(0);
    expect(matchReach('Mila Oriental - Pocitos', 'Rodelu Pocitos')).toBe(0);
    expect(matchReach('Bar', 'Bar Facal')).toBe(0);
    // Before the dash there is no brand: the name is what follows.
    expect(matchReach('Empanadas - Pal´ Fuego', 'Pal´ Fuego')).toBe(MATCH_METERS.same);
    expect(matchReach('Pizzería - Boston', 'Esquina Boston')).toBe(MATCH_METERS.nextDoor);
    expect(matchReach('Milas - Esquina Boston', 'Esquina Boston')).toBe(0);
  });

  it('reads the brand before the dash', () => {
    expect(brandOf('La Campeona - Punta Carretas')).toBe('La Campeona');
    expect(brandOf('Mima- Empanadas Caseras')).toBe('Mima');
    expect(brandOf('Coca-Cola Store')).toBe('Coca-Cola Store');
  });
});

describe('searchQueries', () => {
  it('searches the whole name, then the brand of a "Brand - Barrio" name', () => {
    expect(searchQueries('Napoli Pizzas Napoletanas - Parque Batlle')).toEqual(['Napoli Pizzas Napoletanas Parque Batlle', 'Napoli Pizzas Napoletanas']);
    expect(searchQueries('Mima- Empanadas Caseras')).toEqual(['Mima Empanadas Caseras', 'Mima']);
    expect(searchQueries('Settebello')).toEqual(['Settebello']);
    expect(searchQueries('Coca-Cola Store')).toEqual(['Coca-Cola Store']);
    // A brand too short to search alone.
    expect(searchQueries('Bo - Pocitos')).toEqual(['Bo Pocitos']);
  });
});

describe('links', () => {
  it('builds the search around the branch point', () => {
    const url = new URL(mapsSearchUrl('Settebello', SETTEBELLO));
    expect(url.origin + url.pathname).toBe('https://www.google.com/search');
    expect(url.searchParams.get('tbm')).toBe('map');
    expect(url.searchParams.get('q')).toBe('Settebello');
    expect(url.searchParams.get('pb')).toContain('!2d-56.1258!3d-34.8915');
  });

  it('links to the listing when Google Maps gave its id', () => {
    expect(mapsPlaceUrl({ name: 'Pizzetería Settebello', placeId: 'ChIJWzbj' })).toBe(
      'https://www.google.com/maps/search/?api=1&query=Pizzeter%C3%ADa+Settebello&query_place_id=ChIJWzbj',
    );
    expect(mapsPlaceUrl({ name: 'X', placeId: null })).toBeNull();
  });
});
