import { describe, expect, it } from 'vitest';
import { buildVocabulary, correctQuery, editDistance, withoutCount } from '@/lib/spelling';
import { spellingSuggestion } from '@/lib/taxonomy';

describe('editDistance', () => {
  it('counts insertions, deletions, substitutions and swapped neighbours as one edit each', () => {
    expect(editDistance('chivto', 'chivito', 2)).toBe(1);
    expect(editDistance('milaneza', 'milanesa', 2)).toBe(1);
    expect(editDistance('mialnesa', 'milanesa', 2)).toBe(1);
    expect(editDistance('muzarela', 'muzzarella', 2)).toBe(2);
    expect(editDistance('pizza', 'pizza', 2)).toBe(0);
  });

  it('stops at max + 1 when the words are further apart', () => {
    expect(editDistance('sushi', 'milanesa', 2)).toBe(3);
    expect(editDistance('a', 'abcdef', 1)).toBe(2);
  });
});

describe('correctQuery', () => {
  const vocabulary = buildVocabulary([
    { name: 'Chivito canadiense', weight: 300 },
    { name: 'Milanesa napolitana', weight: 900 },
    { name: 'Pizza muzzarella', weight: 500 },
    { name: 'Chipá', weight: 5 },
  ]);

  it('fixes the misspelled words and keeps the rest', () => {
    expect(correctQuery('chivto', vocabulary)).toBe('chivito');
    expect(correctQuery('Milaneza napolitana', vocabulary)).toBe('milanesa napolitana');
    expect(correctQuery('pizza muzarela', vocabulary)).toBe('pizza muzzarella');
  });

  it('prefers the word more places sell when two are as close', () => {
    const words = buildVocabulary([
      { name: 'Pasta', weight: 10 },
      { name: 'Pasto', weight: 1 },
    ]);
    expect(correctQuery('pastu', words)).toBe('pasta');
  });

  it('returns null when nothing needs fixing or nothing is close', () => {
    expect(correctQuery('chivito', vocabulary)).toBeNull();
    expect(correctQuery('xqzwv', vocabulary)).toBeNull();
    // Short words are left alone: "ojo" is not a typo of anything here.
    expect(correctQuery('ojo', vocabulary)).toBeNull();
  });
});

describe('spellingSuggestion (dish index)', () => {
  it('suggests the dish people meant for common typos', () => {
    expect(spellingSuggestion('chivto')).toBe('chivito');
    expect(spellingSuggestion('milaneza')).toBe('milanesa');
    expect(spellingSuggestion('pizza muzarela')).toBe('pizza muzzarella');
  });

  // 2026-12-30: a visitor sent this search twice and left; 31 places sell them.
  it('leaves out how many are wanted', () => {
    expect(spellingSuggestion('100 sandwiches surtidos')).toBe('sandwiches surtidos');
    expect(spellingSuggestion('100 sandwiches surtodos')).toBe('sandwiches surtidos');
    expect(withoutCount('3 docenas de empanadas')).toBe('empanadas');
    expect(withoutCount('50 empanadas')).toBe('empanadas');
    for (const q of ['7up', '4 quesos', 'pizza 4 quesos', 'agua 600 ml', '100', '2x1']) expect(withoutCount(q), q).toBe(q === '4 quesos' ? 'quesos' : q);
    expect(spellingSuggestion('100 qwxzrt')).toBeNull();
    // A dish with its number, searched with a filter that leaves it out, is no quantity.
    expect(spellingSuggestion('4 quesos')).toBeNull();
  });

  it('suggests nothing for words the index already knows or cannot place', () => {
    expect(spellingSuggestion('chivito')).toBeNull();
    expect(spellingSuggestion('qwxzrt')).toBeNull();
  });
});
