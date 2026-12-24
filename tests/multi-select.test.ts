import { describe, expect, it } from 'vitest';
import { isOutsidePress, matchingOptions, multiSummary } from '@/lib/multi-select';

const OPTIONS = [
  { value: 'cafe', label: 'Café' },
  { value: 'licuados', label: 'Licuados, smoothies y batidos' },
  { value: 'cervezas', label: 'Cervezas' },
];

describe('multiSummary', () => {
  it('says "all" with nothing ticked, the label with one, the first plus a count with more', () => {
    expect(multiSummary([], OPTIONS, 'Todas')).toBe('Todas');
    expect(multiSummary(['licuados'], OPTIONS, 'Todas')).toBe('Licuados, smoothies y batidos');
    // In the options' order, never joined with commas: the labels hold commas.
    expect(multiSummary(['cervezas', 'licuados'], OPTIONS, 'Todas')).toBe('Licuados, smoothies y batidos y 1 más');
    expect(multiSummary(['cervezas', 'cafe', 'licuados'], OPTIONS, 'Todas')).toBe('Café y 2 más');
  });

  it('ignores values the list does not offer', () => {
    expect(multiSummary(['nada'], OPTIONS, 'Todas')).toBe('Todas');
    expect(multiSummary(['nada', 'cafe'], OPTIONS, 'Todas')).toBe('Café');
  });
});

describe('matchingOptions', () => {
  it('finds labels by typed words, without accents or case', () => {
    expect(matchingOptions(OPTIONS, 'cafe').map((option) => option.value)).toEqual(['cafe']);
    expect(matchingOptions(OPTIONS, ' SMOOTH ').map((option) => option.value)).toEqual(['licuados']);
    expect(matchingOptions(OPTIONS, '')).toHaveLength(3);
    expect(matchingOptions(OPTIONS, 'vino')).toEqual([]);
  });
});

describe('isOutsidePress', () => {
  it('takes a mouse button going down and a finger lifted, never a finger that may be starting a scroll', () => {
    expect(isOutsidePress({ type: 'pointerdown', pointerType: 'mouse' })).toBe(true);
    expect(isOutsidePress({ type: 'pointerup', pointerType: 'mouse' })).toBe(false);
    expect(isOutsidePress({ type: 'pointerdown', pointerType: 'touch' })).toBe(false);
    expect(isOutsidePress({ type: 'pointerup', pointerType: 'touch' })).toBe(true);
    expect(isOutsidePress({ type: 'pointerup', pointerType: 'pen' })).toBe(true);
  });
});
