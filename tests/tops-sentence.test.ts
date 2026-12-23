import { describe, expect, it } from 'vitest';
import { printable } from '../scripts/tops/sentence';

describe('the sentence of a ranked place', () => {
  it('keeps what people say of the food, praise and criticism', () => {
    expect(printable('Gustan los sabores, aunque algunos la notan cara.')).toBe('Gustan los sabores, aunque algunos la notan cara');
  });

  it('leaves out suspicions about health or where the food comes from', () => {
    expect(printable('Los buenos precios suman puntos, y destacan el tamaño, aunque alguno desconfía de su procedencia')).toBe(
      'Los buenos precios suman puntos, y destacan el tamaño',
    );
    expect(printable('Varios contaron una intoxicación')).toBeNull();
    expect(printable(null)).toBeNull();
  });
});
