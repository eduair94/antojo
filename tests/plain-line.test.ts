import { describe, expect, it } from 'vitest';
import { isPlainLine } from '@/lib/plain-line';

describe('isPlainLine', () => {
  const plain = (product: string) => isPlainLine(product, 'Milanesa napolitana');

  it('takes the dish with its sides, whatever the spelling', () => {
    for (const name of ['Milanesa napolitana', 'MILANESA A LA NAPOLITANA', 'Milanesas napolitanas con papas fritas', 'Milanesa napolitana con guarnición'])
      expect(plain(name), name).toBe(true);
  });

  it('refuses a line the picture would lie about', () => {
    for (const name of ['Milanesas de zapallito a la napolitana', 'Milanesa de pollo a la napolitana', 'Milanesa de soja napolitana', 'Milanesa', 'Pizza napolitana'])
      expect(plain(name), name).toBe(false);
  });
});
