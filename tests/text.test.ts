import { describe, expect, it } from 'vitest';
import { normalize, productKey, slugify } from '@/lib/text';

describe('normalize', () => {
  it('lower-cases, strips accents and collapses spaces', () => {
    expect(normalize('  Milanesa   NAPOLITANA con Papás ')).toBe('milanesa napolitana con papas');
  });
});

describe('slugify', () => {
  it('builds URL slugs without accents or symbols', () => {
    expect(slugify('Tequeños (6 u.)')).toBe('tequenos-6-u');
    expect(slugify('Pulpo a la gallega')).toBe('pulpo-a-la-gallega');
  });

  it('caps the length at 80', () => {
    expect(slugify('a'.repeat(200))).toHaveLength(80);
  });
});

describe('productKey', () => {
  it('drops quantities, packaging and leading counts so variants share a key', () => {
    expect(productKey('Empanada de carne x 6 (unidad)')).toBe('empanada de carne');
    expect(productKey('6x Empanada de carne')).toBe('empanada de carne');
    expect(productKey('2 Galletas redondas')).toBe('galletas redondas');
    expect(productKey('Coca-Cola 600 ml')).toBe('coca cola');
  });
});

describe('productKey fractions', () => {
  it('drops portions written as fractions', () => {
    expect(productKey('1/2 Pulpa con guarnición')).toBe('pulpa con guarnicion');
  });
});
