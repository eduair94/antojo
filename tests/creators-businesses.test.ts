import { describe, expect, it } from 'vitest';
import { businessList, type Business } from '@/lib/creators/businesses';
import { EMPTY_VIDEO_FILTERS, filterBusinesses, parseVideoFilters, videoChips, videoFacets, videoFilterNames, videoQuery, withoutVideoFilters } from '@/lib/creators/filter';
import type { CreatorOpinion, CreatorPlace, CreatorsData, CreatorVideo } from '@/lib/creators/schema';
import { placesOf } from '@/scripts/creators/publish';

const place = (id: string, extra: Partial<CreatorPlace> = {}): CreatorPlace => ({
  id,
  branch: false,
  name: `Lugar ${id}`,
  kind: 'cafe',
  street: `Calle ${id}`,
  city: 'Montevideo',
  lat: -34.9,
  lng: -56.15,
  rating: 4.5,
  ratingCount: 10,
  ...extra,
});
type Said = Partial<Omit<CreatorOpinion, 'video'>> & Partial<CreatorVideo>;
const list = (places: CreatorPlace[], said: Said[]): CreatorsData => ({
  updated: '2026-12-24',
  places,
  videos: said.map(({ id, platform = 'tiktok', creator = '@ana', at = '2026-05-01' }, index) => ({ id: id ?? `v${index}`, platform, creator, at })),
  opinions: said.map(({ verdict = 'bueno', ad = false, product = null, placeIds = [], vendorIds = [] }, video) => ({
    video,
    verdict,
    ad,
    product,
    said: 'Le gustó',
    second: 0,
    chain: placeIds.length > 1,
    placeIds,
    vendorIds,
  })),
});
const POCITOS = { slug: 'pocitos', name: 'Pocitos', lat: -34.9, lng: -56.15 };
const CERRO = { slug: 'cerro', name: 'Cerro', lat: -34.88, lng: -56.26 };
const names = (businesses: readonly Business[]) => businesses.map(({ name }) => name);

describe('businesses with videos', () => {
  it('is one card for the branches a video talks about at once, under the shortest name', () => {
    const { businesses } = businessList(
      list(
        [place('1', { name: 'Donut City Cordón' }), place('2', { name: 'Donut City' }), place('3', { name: 'Otro' })],
        [{ placeIds: ['1', '2'] }, { placeIds: ['1'], creator: '@beto' }, { placeIds: ['3'] }],
      ),
      [],
    );
    expect(names(businesses)).toEqual(['Donut City', 'Otro']);
    const [donut, other] = businesses;
    expect(donut).toMatchObject({ path: '/restaurante/donut-city-2', about: 'Cafetería · 2 locales en Montevideo', creators: 2, rating: null });
    // The video about one branch says which, and goes before the one about the chain.
    expect(donut.videos.map(({ creator, where }) => [creator, where])).toEqual([
      ['@beto', 'Calle 1'],
      ['@ana', null],
    ]);
    expect(donut.branches.map(({ path }) => path)).toEqual(['/restaurante/donut-city-2', '/restaurante/donut-city-cordon-1']);
    expect(other).toMatchObject({ about: 'Cafetería · Calle 3, Montevideo', rating: '4,5 (10)', branches: [] });
    expect(other.videos[0].where).toBeNull();
  });

  it('is one card for a chain that different videos went to, and two for two places with one name', () => {
    const { businesses } = businessList(
      list(
        [
          place('1', { name: 'KFC' }),
          place('2', { name: 'KFC', city: 'Las Piedras' }),
          place('3', { name: 'KFCito' }),
          place('4', { name: 'Flora' }),
          place('5', { name: 'Flora' }),
        ],
        [{ placeIds: ['1'] }, { placeIds: ['2'], creator: '@beto' }, { placeIds: ['3'] }, { placeIds: ['4'] }, { placeIds: ['5'] }],
      ),
      [],
    );
    expect(businesses.map(({ name, creators, branches }) => [name, creators, branches.length])).toEqual([
      ['KFC', 2, 2],
      ['Flora', 1, 0],
      ['Flora', 1, 0],
      ['KFCito', 1, 0],
    ]);
  });

  it('is one place, the one people rate, when Google has two entries for a door', () => {
    const { businesses } = businessList(
      list(
        [
          place('1', { name: 'Kentucky', street: 'San Jose 1193', ratingCount: 0, rating: null }),
          place('2', { name: 'Pizzería Kentucky', street: 'S. José 1193', ratingCount: 1230, rating: 3.9 }),
        ],
        [{ placeIds: ['1', '2'] }, { placeIds: ['1'], creator: '@beto' }],
      ),
      [],
    );
    expect(businesses).toHaveLength(1);
    expect(businesses[0]).toMatchObject({ name: 'Pizzería Kentucky', about: 'Cafetería · S. José 1193, Montevideo', rating: '3,9 (1.230)', branches: [], creators: 2 });
    expect(businesses[0].videos.map(({ where }) => where)).toEqual([null, null]);
  });

  it('orders by how many people went, without the paid videos', () => {
    const { businesses } = businessList(
      list(
        [place('1'), place('2')],
        [
          { placeIds: ['1'], creator: '@ana', ad: true },
          { placeIds: ['1'], creator: '@beto', ad: true },
          { placeIds: ['2'], creator: '@re_comiendo_' },
          { placeIds: ['2'], creator: '@re_comiendo___', platform: 'instagram' },
        ],
      ),
      [],
    );
    expect(businesses.map(({ name, creators, unpaid }) => [name, creators, unpaid])).toEqual([
      ['Lugar 2', 1, 1],
      ['Lugar 1', 2, 0],
    ]);
  });

  it('links a delivery branch without a place to its own page', () => {
    const branch = place('77', { branch: true, name: 'Per Tutti', kind: null, street: null });
    const [business] = businessList(list([branch], [{ vendorIds: ['77'] }]), []).businesses;
    expect(business).toMatchObject({ path: '/local/77', contextId: '77', about: 'Montevideo', kind: null });
  });

  it('knows the city and, in Montevideo, the barrio; without barrios the list is whole', () => {
    const data = list(
      [place('1'), place('2', { city: 'canelones' }), place('3', { city: null, lat: null, lng: null })],
      [{ placeIds: ['1'] }, { placeIds: ['2'] }, { placeIds: ['3'] }],
    );
    const { businesses, zones } = businessList(data, [POCITOS, CERRO]);
    expect(Object.fromEntries(businesses.map(({ name, zones }) => [name, zones]))).toEqual({ 'Lugar 1': ['montevideo', 'pocitos'], 'Lugar 2': ['canelones'], 'Lugar 3': [] });
    expect(zones).toEqual({ montevideo: 'Montevideo', pocitos: 'Pocitos', canelones: 'Canelones' });
    expect(businessList(data, []).businesses).toHaveLength(3);
  });

  it('leaves the codes out of a street', () => {
    const about = (street: string) => businessList(list([place('1', { street })], [{ placeIds: ['1'] }]), []).businesses[0].about;
    expect(about('4W6V+3CC, Av. Alfredo Arocena')).toBe('Cafetería · Av. Alfredo Arocena, Montevideo');
    expect(about('Mercado del Puerto Local 038, Piedras, 11000')).toBe('Cafetería · Mercado del Puerto Local 038, Piedras, Montevideo');
    expect(about('3VPX+2R')).toBe('Cafetería · Montevideo');
    expect(about('11100, Ejido 1327')).toBe('Cafetería · Ejido 1327, Montevideo');
    expect(about('11700 Millán y')).toBe('Cafetería · Millán y, Montevideo');
    expect(about('Paraíso Suizo, 34.7850922,-55.4306676')).toBe('Cafetería · Paraíso Suizo, Montevideo');
    expect(about('Av. Giannattasio 21750')).toBe('Cafetería · Av. Giannattasio 21750, Montevideo');
    expect(about('Av. Giannattasio km. 21,500')).toBe('Cafetería · Av. Giannattasio km. 21,500, Montevideo');
    expect(about('Cno. Carrasco 12345 bis')).toBe('Cafetería · Cno. Carrasco 12345 bis, Montevideo');
  });

  it('skips an opinion whose place the file does not describe', () => {
    expect(businessList(list([], [{ placeIds: ['9'] }]), []).businesses).toEqual([]);
  });

  it('gets its places from the catalog: branches only when no place is linked', () => {
    const { opinions } = list([], [{ placeIds: ['1'], vendorIds: ['50'] }, { vendorIds: ['77'] }]);
    const row = { lat: 0, lng: 0, rating: null, ratingCount: null };
    const catalog = {
      places: ['1', '2'].map((id) => ({
        ...row,
        id,
        name: id,
        kind: 'bar',
        street: null,
        city: 'Minas',
        vendorIds: [],
        closed: null,
        instagram: null,
        logo: null,
        menuItems: 0,
        menuSearch: null,
      })),
      vendors: ['50', '77'].map((id) => ({ ...row, id, name: id, city: 'punta-del-este', menuProducts: 0, logo: null, deliveryMethods: [] })),
    } as unknown as Parameters<typeof placesOf>[1];
    expect(placesOf(opinions, catalog).map(({ id, branch, city }) => [id, branch, city])).toEqual([
      ['1', false, 'Minas'],
      ['77', true, 'Punta del Este'],
    ]);
  });
});

describe('filters of /videos', () => {
  const { businesses, zones } = businessList(
    list(
      [place('1', { name: 'Café Ñandú' }), place('2', { name: 'Bar Dos', kind: 'bar', city: 'Minas' })],
      [
        { placeIds: ['1'], creator: '@ana', verdict: 'bueno', product: 'Medialunas', at: '2026-09-01' },
        { placeIds: ['1'], creator: 'Beto, el que come', platform: 'youtube', verdict: 'malo' },
        { placeIds: ['2'], creator: '@ana', verdict: 'mejor', at: '2026-10-01' },
      ],
    ),
    [POCITOS],
  );
  const kept = (patch: Partial<typeof EMPTY_VIDEO_FILTERS>) => names(filterBusinesses(businesses, { ...EMPTY_VIDEO_FILTERS, ...patch }));

  it('narrow by zone, kind, words and order', () => {
    expect(kept({})).toEqual(['Café Ñandú', 'Bar Dos']);
    expect(kept({ zona: ['pocitos'] })).toEqual(['Café Ñandú']);
    expect(kept({ zona: ['pocitos', 'minas'] })).toHaveLength(2);
    expect(kept({ tipo: ['bares'] })).toEqual(['Bar Dos']);
    expect(kept({ texto: ' MEDIALUNAS cafe' })).toEqual(['Café Ñandú']);
    expect(kept({ texto: 'sushi' })).toEqual([]);
    expect(kept({ orden: 'nuevos' })).toEqual(['Bar Dos', 'Café Ñandú']);
  });

  it('ask one video for the network, the person and the opinion, and open the card with it', () => {
    expect(kept({ quien: ['@ana'], opinion: 'peros' })).toEqual([]);
    const [cafe] = filterBusinesses(businesses, { ...EMPTY_VIDEO_FILTERS, opinion: 'peros' });
    expect(cafe.videos.map(({ verdict }) => verdict)).toEqual(['malo', 'bueno']);
    // The page's own list is left as it was.
    expect(businesses[0].videos[0].verdict).toBe('bueno');
  });

  it('take someone with a name per network as one person', () => {
    const { businesses: pair } = businessList(
      list(
        [place('1'), place('2')],
        [
          { placeIds: ['1'], creator: 'Leandro Sosa Uy', platform: 'youtube' },
          { placeIds: ['1'], creator: 'Leandro Sosa Uy', platform: 'youtube' },
          { placeIds: ['2'], creator: '@leandrososa_uy' },
        ],
      ),
      [],
    );
    expect(videoFacets(pair, {}).creators).toEqual([{ value: 'Leandro Sosa Uy', label: 'Leandro Sosa Uy', count: 2 }]);
    for (const quien of ['Leandro Sosa Uy', '@leandrososa_uy']) expect(filterBusinesses(pair, { ...EMPTY_VIDEO_FILTERS, quien: [quien] })).toHaveLength(2);
  });

  it('order by the newest of the videos asked for', () => {
    const { businesses: two } = businessList(
      list(
        [place('1'), place('2')],
        [
          { placeIds: ['1'], at: '2026-01-01' },
          { placeIds: ['1'], creator: '@beto', at: '2026-12-01' },
          { placeIds: ['2'], at: '2026-06-01' },
        ],
      ),
      [],
    );
    const newestFirst = (quien: string[]) => names(filterBusinesses(two, { ...EMPTY_VIDEO_FILTERS, orden: 'nuevos', quien }));
    expect(newestFirst([])).toEqual(['Lugar 1', 'Lugar 2']);
    expect(newestFirst(['@ana'])).toEqual(['Lugar 2', 'Lugar 1']);
  });

  it('find a name whatever its apostrophe is', () => {
    const { businesses: burgers } = businessList(list([place('1', { name: 'LARRY´S BURGER' })], [{ placeIds: ['1'] }]), []);
    for (const texto of ["larry's burger", 'larrys', 'Larry’s']) expect(filterBusinesses(burgers, { ...EMPTY_VIDEO_FILTERS, texto })).toHaveLength(1);
  });

  it('survive the trip to the URL, a name with a comma too', () => {
    const filters = {
      texto: 'ñoquis',
      zona: ['pocitos', 'minas'],
      tipo: ['bares'],
      red: 'youtube',
      quien: ['@ana', 'Beto, el que come'],
      opinion: 'peros',
      orden: 'nombre',
    } as const;
    expect(parseVideoFilters(new URLSearchParams(videoQuery({ ...filters, zona: [...filters.zona], tipo: [...filters.tipo], quien: [...filters.quien] })))).toEqual(filters);
    expect(videoQuery(EMPTY_VIDEO_FILTERS)).toBe('');
    expect(parseVideoFilters(new URLSearchParams('red=vimeo&tipo=toString&opinion=x&orden=x&zona=<b>'))).toEqual(EMPTY_VIDEO_FILTERS);
  });

  it('say what is chosen and take it out one by one', () => {
    const filters = { ...EMPTY_VIDEO_FILTERS, texto: 'cafe', zona: ['pocitos', 'minas'], quien: ['@ana'] };
    const chips = videoChips(filters, zones);
    expect(chips.map(({ label }) => label)).toEqual(['Pocitos', 'Minas', '@ana']);
    expect(chips[0].remove).toEqual({ zona: ['minas'] });
    expect(videoChips({ ...EMPTY_VIDEO_FILTERS, zona: ['constructor'] }, zones)[0].label).toBe('constructor');
    expect(videoFilterNames(filters)).toEqual(['texto', 'zona', 'quien']);
    expect(withoutVideoFilters({ ...filters, orden: 'nuevos' })).toEqual({ ...EMPTY_VIDEO_FILTERS, orden: 'nuevos' });
  });

  it('offer only what the list has, the most common first', () => {
    const facets = videoFacets(businesses, zones);
    expect(facets.creators.map(({ value, count }) => [value, count])).toEqual([
      ['@ana', 2],
      ['Beto, el que come', 1],
    ]);
    expect(facets.platforms).toEqual(['tiktok', 'youtube']);
    expect(facets.kinds.map(({ label }) => label)).toEqual(['Bares', 'Cafeterías']);
  });
});
