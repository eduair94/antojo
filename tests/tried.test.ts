import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { MAX_ENTRIES, MAX_SHARED, STORED_TOPS, TOP_TEXT } from '@/lib/own-tops';
import { allDishPages, allDrinkPages } from '@/lib/dish';
import { dishPath } from '@/lib/dish-path';
import { allTops } from '@/lib/tops';
import { asPick, MAX_TRIED, parseTriedBook, progressText, toTried, triedDishes, triedDishId, triedEntryId, triedInTop } from '@/lib/tried';

describe('what was tried', () => {
  const mark = (id: string, savedAt: number) => ({ id, name: id, savedAt });

  it('is kept per ranking: a chivito says nothing of the pizza', () => {
    const book = parseTriedBook({ items: [mark('top:pizzas:bar-tito', 1), mark('top:pizzas:otro', 2), mark('top:chivitos:bar-tito', 3), mark('plato:/plato/ramen', 4)] });
    expect(triedInTop(book, 'pizzas').map(({ id }) => id)).toEqual(['top:pizzas:bar-tito', 'top:pizzas:otro']);
    expect(triedInTop(book, 'pizza')).toEqual([]);
    expect(triedDishes(book).map(({ id }) => id)).toEqual(['plato:/plato/ramen']);
  });

  it('drops ids of another kind', () => {
    expect(toTried({ id: 'lugar:1', name: 'x' })).toBeNull();
    expect(toTried({ id: 'plato:/buscar', name: 'x' })).toBeNull();
    expect(toTried({ id: 'plato:/plato/ramen' })).toBeNull();
  });

  it('has a valid id for every place of every ranking and every dish, with room for all the places', () => {
    const ids = new Set(allTops().flatMap((top) => [...top.list.entries, ...(top.list.broad?.entries ?? [])].map(({ slug }) => triedEntryId(top.slug, slug))));
    for (const id of ids) expect(toTried({ id, name: 'x' }), id).not.toBeNull();
    expect(ids.size).toBeLessThan(MAX_TRIED);
    for (const dish of [...allDishPages(), ...allDrinkPages()]) expect(toTried({ id: triedDishId(dishPath(dish)), name: 'x' }), dish.slug).not.toBeNull();
  });

  it('counts in words', () => {
    expect(progressText(0, 20)).toBe('¿Cuáles probaste?');
    expect(progressText(6, 20)).toBe('Probaste 6 de 20');
    expect(progressText(20, 20)).toBe('¡Probaste los 20!');
  });

  it('becomes an entry of a top without what only the checklist needs', () => {
    expect(asPick({ id: 'x', savedAt: 1, name: 'Bar', href: '/local/1' } as never)).toEqual({ name: 'Bar', href: '/local/1' });
  });
});

describe('firestore.rules', () => {
  const rules = readFileSync('firestore.rules', 'utf8');
  const block = (collection: string) => rules.slice(rules.indexOf(`match /${collection}/`)).split(/\n    \}\n/)[0];

  it('allow as much as the lists hold', () => {
    expect(block('antojo_tried')).toContain(`isList(${MAX_TRIED})`);
    expect(block('antojo_own_tops')).toContain(`isList(${STORED_TOPS})`);
    const shared = block('antojo_shared_tops');
    expect(shared).toContain(`slot < ${MAX_SHARED}`);
    expect(shared).toContain(`e.size() <= ${MAX_ENTRIES}`);
    expect(shared).toContain(`entryOk(e, ${MAX_ENTRIES - 1})`);
    for (const field of ['title', 'intro', 'author'] as const) expect(shared).toContain(`text(data.${field}, ${TOP_TEXT[field]})`);
  });
});
