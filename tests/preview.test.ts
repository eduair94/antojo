import { describe, expect, it } from 'vitest';
import type { OfferRow } from '@/lib/offer-table';
import { menuGluten } from '@/lib/menu-gluten';
import { cheapestPlaces, dishCard, dishPeekUrl, dishPhotos, dishPricesUrl, offerCard, placeCard, toPreviewDish, type PreviewDish, type PreviewPlace } from '@/lib/preview';

const ramen: PreviewDish = {
  slug: 'ramen',
  name: 'Ramen',
  cuisine: 'japonesa',
  rarity: 2,
  vendors: 41,
  appVendors: 38,
  delivers: true,
  median: 590,
  photos: ['https://fotos.example/ramen.jpg'],
  illustration: '/ilustraciones/ramen.webp',
  drinkType: null,
};

const row = (patch: Partial<OfferRow> = {}): OfferRow => ({
  key: '12-345',
  source: 'app',
  href: '/local/12',
  vendorId: '12',
  vendor: 'Trouville',
  productId: '345',
  product: 'Muzzarella',
  price: 400,
  ownPrice: null,
  ownHref: null,
  originalPrice: null,
  units: null,
  unitPrice: null,
  image: null,
  observedAt: '2026-12-30T12:00:00Z',
  street: 'Av. Brasil 2550',
  distanceMeters: null,
  lat: null,
  lng: null,
  delivers: true,
  city: 'montevideo',
  rating: 4.5,
  direct: true,
  order: { phone: '+59827000000' },
  look: null,
  ...patch,
});

const place: PreviewPlace = {
  id: '9876543210',
  name: 'Lo de Vicente',
  kind: 'restaurant',
  category: null,
  address: 'Ellauri 300, Montevideo',
  street: 'Ellauri 300',
  city: 'montevideo',
  cityName: 'Montevideo',
  lat: -34.9,
  lng: -56.1,
  distanceMeters: null,
  rating: 4.7,
  ratingCount: 320,
  logo: null,
  vendorIds: [],
  menuItems: 30,
};

describe('dishCard', () => {
  it('saves the same favorite as the heart of its card', () => {
    const card = dishCard(ramen);
    expect(card.id).toBe('plato:/plato/ramen');
    expect(card.favorite).toMatchObject({ id: card.id, kind: 'plato', href: '/plato/ramen', image: '/ilustraciones/ramen.webp' });
  });

  it('leads to the prices of the barrio its card is about, and saves the dish', () => {
    const card = dishCard({ ...ramen, href: '/plato/ramen/montevideo-pocitos' });
    expect(card.href).toBe('/plato/ramen/montevideo-pocitos');
    expect(card.favorite.href).toBe('/plato/ramen');
  });

  it('tells the doubts about the diets asked for, and no others', () => {
    const pizza: PreviewDish = { ...ramen, diets: ['vegetariano'], ask: ['sin-tacc', 'vegano'] };
    expect(dishCard(pizza, ['sin-tacc', 'vegetariano']).diets).toEqual({ ask: ['sin-tacc'] });
    expect(dishCard(pizza).diets).toEqual({});
  });

  it('says when nobody publishes a price', () => {
    const card = dishCard({ ...ramen, vendors: 0, unpriced: 2, median: null, delivers: null });
    expect(card).toMatchObject({ price: null, priceNote: null, facts: ['Sin precio publicado'] });
  });

  it('shows the painted picture first and no photo twice', () => {
    expect(dishPhotos(ramen, ['https://fotos.example/ramen.jpg', 'https://fotos.example/2.jpg'])).toEqual([
      '/ilustraciones/ramen.webp',
      'https://fotos.example/ramen.jpg',
      'https://fotos.example/2.jpg',
    ]);
  });
});

describe('toPreviewDish', () => {
  it('sends the browser only what a preview shows', () => {
    const whole = { ...ramen, photos: ['a', 'b', 'c'], names: ['ramen de cerdo'], queries: ['ramen'] };
    const dish = toPreviewDish(whole);
    expect(dish).not.toHaveProperty('names');
    expect(dish).not.toHaveProperty('queries');
    expect(dish.photos).toEqual(['a']);
  });
});

describe('placeCard', () => {
  it('saves the place and leads to its page', () => {
    const card = placeCard(place);
    expect(card.id).toBe('lugar:carta:9876543210');
    expect(card.href).toMatch(/^\/restaurante\/.*9876543210$/);
    expect(card.facts.join(' ')).toContain('Ellauri 300');
  });
});

describe('offerCard', () => {
  it('shows the lowest of the two prices and whose it is', () => {
    expect(offerCard(row({ ownPrice: 350, ownHref: '/restaurante/x#carta' }), null)).toMatchObject({ price: '$350', priceNote: 'en su carta' });
    expect(offerCard(row(), null).priceNote).toBeNull();
  });

  it('shows what the visitor pays with their card, marked as theirs, only when it counts', () => {
    const deal = { bank: 'itau', bankName: 'Itaú', pct: 25, label: '25\u00a0%', kind: 'credit' as const, cards: [], days: null, daysKnown: true, cap: null, sure: true };
    expect(offerCard(row({ card: { price: 300, deal, counts: true } }), null)).toMatchObject({ price: '$300', priceNote: 'con Itaú · 25\u00a0%', ofMyCard: true });
    expect(offerCard(row({ card: { price: 300, deal, counts: false } }), null)).toMatchObject({ price: '$400', priceNote: null });
  });

  it('keeps every warning for people with coeliac disease', () => {
    const warned = row({ diets: ['sin-tacc'], coeliac: 'trazas', kitchen: 'warns', ask: ['vegano'] });
    expect(offerCard(warned, null).diets).toEqual({ diets: ['sin-tacc'], coeliac: 'trazas', kitchen: 'warns', ask: ['vegano'] });
  });

  it('says nothing of a delivery nobody knows about', () => {
    expect(offerCard(row({ delivers: null, rating: null }), 'Pocitos').facts).toEqual(['Pocitos']);
  });
});

describe('gluten-free lines named in a preview', () => {
  it('carry their warning among the cheapest places', () => {
    const [trace, unread, plain] = cheapestPlaces(
      [
        row({ key: '1-1', vendorId: '1', price: 100, diets: ['sin-tacc', 'vegano'], coeliac: 'trazas', ask: ['vegetariano'] }),
        row({ key: '2-1', vendorId: '2', price: 200, diets: ['sin-tacc'] }),
        row({ key: '3-1', vendorId: '3', price: 300, diets: ['vegano'] }),
      ],
      false,
    );
    expect(trace.gluten).toEqual({ diets: ['sin-tacc'], coeliac: 'trazas', kitchen: 'unread' });
    expect(unread.gluten).toEqual({ diets: ['sin-tacc'], kitchen: 'unread' });
    expect(plain.gluten).toEqual({});
  });

  it('carry what any other line of their menu warns', () => {
    const pizza = { name: 'Pizza sin gluten' };
    const warning = { name: 'Alfajor sin gluten', description: 'Puede contener trazas de gluten' };
    expect(menuGluten([pizza, { name: 'Fainá' }])('Pizza sin gluten')).toEqual({ diets: ['sin-tacc'], kitchen: 'unread' });
    expect(menuGluten([pizza, warning])('Pizza sin gluten').kitchen).toBe('warns');
    expect(menuGluten([pizza, warning])('Alfajor sin gluten').coeliac).toBe('trazas');
    expect(menuGluten([pizza, { name: 'Fainá' }])('Fainá')).toEqual({});
  });

  it('never call gluten free a name that an ordinary line has too', () => {
    const wheat = { name: 'Muzzarella', section: 'Pizzas' };
    const without = { name: 'Muzzarella', section: 'Pizzas sin gluten' };
    const traces = { ...without, description: 'Puede contener trazas de gluten' };
    expect(menuGluten([without])('Muzzarella').diets).toEqual(['sin-tacc']);
    for (const lines of [
      [wheat, without],
      [without, wheat],
      [wheat, traces],
      [traces, wheat, without],
    ])
      expect(menuGluten(lines)('Muzzarella')).toEqual({});
    expect(menuGluten([without, traces])('Muzzarella').coeliac).toBe('trazas');
  });
});

describe('cheapestPlaces', () => {
  it('takes one line per place, by the lowest of its two prices', () => {
    const lines = cheapestPlaces(
      [
        row({ key: '1-1', vendorId: '1', price: 500 }),
        row({ key: '1-2', vendorId: '1', price: 300 }),
        row({ key: '2-1', vendorId: '2', price: 600, ownPrice: 250 }),
        row({ key: '3-1', vendorId: '3', price: 400 }),
        row({ key: '4-1', vendorId: '4', price: 900 }),
      ],
      false,
    );
    expect(lines.map((line) => [line.key, line.price])).toEqual([
      ['2-1', 250],
      ['1-2', 300],
      ['3-1', 400],
    ]);
    // Whose price each one is.
    expect(lines.map(({ own }) => own)).toEqual([true, false, false]);
  });
});

describe('what is asked to the server', () => {
  it('reads the prices where the card leads', () => {
    expect(dishPeekUrl('ramen')).toBe('/api/vistazo?plato=ramen');
    expect(dishPricesUrl(ramen)).toBe('/api/vistazo?plato=ramen&precios=1');
    expect(dishPricesUrl({ slug: 'ramen', href: '/plato/ramen/montevideo-pocitos?dieta=vegano' })).toBe('/api/vistazo?plato=ramen&precios=1&zona=montevideo-pocitos');
    expect(dishPricesUrl({ slug: 'ramen', href: '/plato/ramen?dieta=vegano' })).toBe('/api/vistazo?plato=ramen&precios=1');
  });
});
