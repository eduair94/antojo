import { describe, expect, it } from 'vitest';
import { brandEverywhere, everywhereKey, letterChanges, reachOf } from '@/lib/discount-match';

describe('reachOf', () => {
  it.each([
    ['Freddo', 'Freddo - Portones', null],
    ["Alberto's", 'Alberto´s', null],
    ['Porto Vanila', 'Cafetería Porto Vanila Express', null],
    ['La Cigale', 'Heladería La Cigale Las Piedras', null],
    ['Restaurant Fans', 'Fans Pocitos', null],
    // The same name with other words for the kind of place, or with the city.
    ['La Huella', 'Parador La Huella', 'faro-de-jose-ignacio'],
    ['Helados El Faro', 'El Faro Heladería', 'piriapolis'],
    ['La Perdiz Rivera', 'La Perdiz', 'rivera'],
    ['BBC BURGER & SUSHI', 'BBC - Burger & Sushi Pocitos', 'montevideo'],
    ['BBC BURGER & SUSHI', 'BBC - Burger & Sushi Las Piedras', 'las-piedras'],
  ])('%s is %s, as far as a shopping centre goes', (brand, name, city) => {
    expect(reachOf(brand, { name, city })).toBe(200);
  });

  // Found on the live data of 2027-01-01: [brand, place, metres between their points].
  it.each([
    ['Light House', 'Lighthouse Restaurant', 5],
    ['Heladería Cherry', "Heladeria Cherry's", 0],
    ['Lo de Dani', 'Lo de Dany', 0],
    ['Bodega Bouza', 'Bousa Restaurant', 45],
    ['Clavelini Helados Artesanales', 'Heladería Calvelini', 0],
    ['Costero Beach Club', 'Coster Beach Club', 5],
    ['Brot Haus', 'Brothaus - Tu Panaderia Alemana - Pocitos', 3],
    ['A la Par', 'A La Par Burgers', 2],
    ['SIO', 'SIO SUSHI', 0],
    ['OPB', 'OPB', 43],
    ['El Asador (José Ignacio)', 'El Asador at Estancia Vik Jose Ignacio', 2],
    ['Club de Pesca de La Coronilla', 'Club de Pesca y Náutica de La Coronilla', 3],
    ['Montevideo Beer Company', 'MBC Punta Carretas', 0],
    ['Parador La Balsa', 'La Balsa Restaurante y Lodge', 57],
    ['La Perrera', 'La Perre', 0],
  ])('%s is %s at %i m', (brand, name, meters) => {
    expect(reachOf(brand, { name })).toBeGreaterThanOrEqual(meters);
  });

  // Neighbours on one point, and pairs a looser rule made.
  it.each([
    ['Rosa', 'La Panera Rosa', null],
    ['Rosa', 'La vida en Rosa', null],
    ['Heladería Atlántida', 'Atlántida Beer Company', 'atlantida'],
    ['TaTa', 'Pagnifique Resto 322', null],
    ['TaTa', 'Panteca Tata Molino', null],
    ['Burger time', 'Sushi Club Carrasco', null],
    ['Deli (Hyatt Centric)', 'Deli Deli', 'montevideo'],
    ['La Cocina del Club', 'La Cocina de Fabian', 'paysandu'],
    ['La Perrera', 'El Bar de La Pedrera', 'la-pedrera'],
    ['Tienda Inglesa', 'Panaderia Inglesa', 'montevideo'],
    ['Restaurant Rincón del Este', 'Rincón gurmen', 'punta-del-este'],
    ['Parador El Paso', 'Mil delicias comidas al paso', 'paso-de-los-toros'],
    ['Las Palmas', 'La Palma', 'maldonado'],
    ['Forno di Roma', 'Mandala Pizza - Punta Ballena', null],
  ])('%s is not %s', (brand, name, city) => {
    expect(reachOf(brand, { name, city })).toBe(0);
  });

  it('asks for the same door when the names only resemble each other', () => {
    expect(reachOf('Emporio de los Sándwiches', { name: 'Emporio Café' })).toBeLessThanOrEqual(15);
    expect(reachOf('Burger King', { name: 'King Sao 1965', city: 'punta-del-este' })).toBeLessThanOrEqual(15);
    expect(reachOf('Ladero Parrilla', { name: 'Ladero Heladería' })).toBeLessThanOrEqual(15);
  });
});

it('letterChanges stops counting past the most it is asked for', () => {
  expect([letterChanges('dani', 'dany', 2), letterChanges('calvelini', 'clavelini', 2), letterChanges('pizza', 'sushi', 2), letterChanges('a', 'abcd', 2)]).toEqual([1, 2, 3, 3]);
});

describe('brandEverywhere', () => {
  it.each([
    ['Grido helado', 'rocha', 'Grido'],
    ['Heladería La Cigale - Atlantida', 'costa-de-oro', 'La Cigale'],
    ['El Emporio De Los Sandwiches - Ciudad De La Costa', 'ciudad-de-la-costa', 'Emporio de los Sándwiches'],
    ['BOCATTI MINAS', 'minas', 'Bocatti Empanadas'],
    ['Zero Helados - Pocitos', 'montevideo', 'Helados Zero'],
    ['Gonza Food Empanadas', 'maldonado', 'Gonza Food'],
  ])('%s (%s) has the discount of %s', (name, city, brand) => {
    expect(everywhereKey(brand)).not.toBeNull();
    expect(brandEverywhere({ name, city })).toBe(everywhereKey(brand));
  });

  it.each([
    ['La Pasiva Entrevero', 'montevideo'],
    ["McDonald's - Tres Cruces", 'montevideo'],
    // The same words in another town, or a longer name that opens with one word.
    ['Zazú', 'montevideo'],
    ['La bohemia', 'maldonado'],
    ['Deli Deli', 'montevideo'],
    ['Torta de Grido', 'rocha'],
  ])('%s (%s) gets nobody else’s', (name, city) => {
    expect(brandEverywhere({ name, city })).toBeNull();
  });

  it('tells the bakery called like a pizza chain from the chain', () => {
    expect(brandEverywhere({ name: 'Rodelu', city: 'jose-batlle-y-ordonez' })).toBeNull();
    expect(brandEverywhere({ name: 'Pizzería Rodelu Salto', city: 'salto' })).toBe('rodelu');
  });
});
