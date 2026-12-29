import { describe, expect, it } from 'vitest';
import type { Place } from '@/lib/catalog';
import { rememberPlaces, seenPlace } from '@/lib/seen-places';

const row = (id: string, name = id) => ({ id, name }) as Place;

describe('rows of places read lately', () => {
  it('keeps the newest row of each and forgets the oldest past the limit', () => {
    rememberPlaces([row('a'), row('b'), row('c')], 3);
    rememberPlaces([row('a', 'renamed'), row('d')], 3);
    expect(seenPlace('b')).toBeNull();
    expect(seenPlace('a')?.name).toBe('renamed');
    expect(seenPlace('c')).not.toBeNull();
    expect(seenPlace('d')).not.toBeNull();
  });
});
