import { describe, expect, it } from 'vitest';
import { drinkTypeOf, drinkTypeOfEntry } from '@/lib/taxonomy/drinks';

describe('drinkTypeOf', () => {
  it.each([
    ['Coca-Cola sin azúcar', 'gaseosas'],
    ['Paso de los Toros', 'gaseosas'],
    ['Pomelo light', 'gaseosas'],
    ['Agua tónica', 'gaseosas'],
    ['Malta', 'gaseosas'],
    ['Agua mineral con gas', 'aguas'],
    ['Agua saborizada pomelo', 'aguas'],
    ['Jugo de naranja', 'jugos'],
    ['Limonada con menta', 'jugos'],
    ['Agua de jamaica', 'jugos'],
    ['Refresher de dragon fruit', 'jugos'],
    ['Frutilla naranja', 'jugos'],
    ['Licuado de frutilla', 'licuados'],
    ['McShake de Oreo', 'licuados'],
    ['Smoothie verde', 'licuados'],
    ['Cappuccino frappé moca', 'cafe'],
    ['Café con leche', 'cafe'],
    ['Flat white frío', 'cafe'],
    ['Café vietnamita', 'cafe'],
    ['Frappuccino de caramelo', 'cafe'],
    ['Té chai latte helado', 'te'],
    ['Frappuccino de té matcha', 'te'],
    ['Kombucha', 'te'],
    ['Submarino', 'chocolate'],
    ['Chocolate blanco caliente', 'chocolate'],
    ['Red Bull', 'energizantes'],
    ['Pura vida', 'otras'],
  ] as const)('%s → %s', (name, type) => {
    expect(drinkTypeOf(name, 'bebidas')).toBe(type);
  });

  it.each([
    ['Cerveza MBC Session IPA', 'cervezas'],
    ['Cerveza sin alcohol', 'cervezas'],
    ['Vino tannat', 'vinos'],
    ['Sidra', 'vinos'],
    ['Fernandito', 'tragos'],
    ['Caipirosca de frutos rojos', 'tragos'],
    ['Sakana yuzu sour', 'tragos'],
    ['Gin tonic', 'tragos'],
    ['Batido de mango frozen', 'tragos'],
    ['Whisky Johnnie Walker', 'destilados'],
    ['Sake', 'destilados'],
    ['Algo de la casa', 'tragos'],
  ] as const)('%s (con alcohol) → %s', (name, type) => {
    expect(drinkTypeOf(name, 'bebidas-alcoholicas')).toBe(type);
  });

  it('finds alcohol in a drink filed without it', () => {
    expect(drinkTypeOf('Vino tinto', 'bebidas')).toBe('vinos');
  });
});

describe('drinkTypeOfEntry', () => {
  it('uses the menu names when the dish name says nothing', () => {
    expect(drinkTypeOfEntry('Jugo pura vida', 'bebidas', [])).toBe('jugos');
    expect(drinkTypeOfEntry('Pura vida', 'bebidas', ['pura vida jugo de naranja y zanahoria', 'pura vida'])).toBe('jugos');
    expect(drinkTypeOfEntry('Pura vida', 'bebidas', ['pura vida'])).toBe('otras');
  });
});
