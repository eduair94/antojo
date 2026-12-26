import { describe, expect, it } from 'vitest';
import {
  addressKind,
  deliveryParams,
  EMPTY_BOOK,
  freeLabel,
  isAddressPoint,
  MAX_ADDRESSES,
  mergeBooks,
  parseBook,
  resolveSync,
  toStored,
  removeAddress,
  lineAfterMove,
  sameStreet,
  updateAddress,
  saveAddress,
  selectAddress,
  selectedAddress,
  type Address,
} from '@/lib/addresses';
import { toPlace, uniquePlaces, withHouseNumber } from '@/lib/geocode';
import { activeFilters, parseSearch, searchHref } from '@/lib/search';

const casa: Address = { id: 'a', label: 'Casa', line: 'Bulevar Artigas 1454', area: 'Tres Cruces, Montevideo', lat: -34.901, lng: -56.1639, updatedAt: 10 };
const trabajo: Address = { id: 'b', label: 'Trabajo', line: '18 de Julio 1000', lat: -34.905, lng: -56.19, updatedAt: 20 };

describe('the name a new address gets', () => {
  it('is Casa first, then its own street', () => {
    expect(freeLabel(EMPTY_BOOK, 'Rivera 2010')).toBe('Casa');
    expect(freeLabel({ items: [casa], selectedId: 'a' }, 'Avenida Doctor Américo Ricaldoni 2500')).toBe('Avenida Doctor Américo Ricaldo');
    expect(freeLabel({ items: [trabajo], selectedId: 'b' }, 'Rivera 2010')).toBe('Casa');
  });
});

describe('address book', () => {
  it('drops broken rows, rows outside Uruguay and a selection that does not exist', () => {
    const book = parseBook({
      items: [casa, { ...trabajo, lat: 40.4 }, { id: 'c', label: '', line: 'x', lat: -34.9, lng: -56.1 }, casa, 'basura'],
      selectedId: 'b',
    });
    expect(book.items.map((item) => item.id)).toEqual(['a']);
    expect(book.selectedId).toBeNull();
    expect(parseBook(null)).toEqual(EMPTY_BOOK);
  });

  it('selects what it saves, keeps the newest first and caps the list', () => {
    let book = saveAddress(EMPTY_BOOK, casa);
    book = saveAddress(book, trabajo);
    expect(book.items.map((item) => item.id)).toEqual(['b', 'a']);
    expect(selectedAddress(book)?.id).toBe('b');
    for (let i = 0; i < MAX_ADDRESSES + 2; i++) book = saveAddress(book, { ...casa, id: `x${i}` });
    expect(book.items).toHaveLength(MAX_ADDRESSES);
  });

  it('updates an edited address in place: order and selection stay, the new version wins a merge', () => {
    const book = saveAddress(saveAddress(EMPTY_BOOK, casa), trabajo);
    const moved = { ...casa, label: 'Casa Mort', line: 'Bulevar Artigas 1460', lat: -34.9012, updatedAt: 99 };
    const updated = updateAddress(book, moved);
    expect(updated.items.map((item) => item.id)).toEqual(['b', 'a']);
    expect(updated.selectedId).toBe('b');
    expect(updated.items[1]).toEqual(moved);
    expect(updateAddress(book, { ...casa, id: 'nadie' })).toBe(book);
    expect(mergeBooks(updated, book).items.find((item) => item.id === 'a')?.label).toBe('Casa Mort');
  });

  it("keeps the visitor's door number when the pin moves along the same street", () => {
    const current = { line: 'Julián Laguna 4658', area: 'Nuevo París, Montevideo' };
    expect(lineAfterMove(current, { line: 'Julián Laguna', area: 'Nuevo París, Montevideo' })).toEqual(current);
    expect(lineAfterMove(current, { line: 'julián laguna 4700' })).toEqual({ line: 'Julián Laguna 4658', area: 'Nuevo París, Montevideo' });
    expect(lineAfterMove(current, { line: 'Camino Castro', area: 'Peñarol, Montevideo' })).toEqual({ line: 'Camino Castro', area: 'Peñarol, Montevideo' });
    expect(lineAfterMove(current, null)).toBe(current);
    expect(sameStreet('Julián Laguna 4658', 'julián  laguna 4660')).toBe(true);
    expect(sameStreet('18 de Julio 1000', '18 de Julio')).toBe(true);
    expect(sameStreet('Julián Laguna 4658', 'Camino Castro 4658')).toBe(false);
  });

  it('moves the selection to the next address when the selected one is removed', () => {
    const book = saveAddress(saveAddress(EMPTY_BOOK, casa), trabajo);
    expect(removeAddress(book, 'b').selectedId).toBe('a');
    expect(removeAddress(removeAddress(book, 'b'), 'a').selectedId).toBeNull();
    expect(selectAddress(book, 'nope').selectedId).toBeNull();
  });

  it('merges two books: newest edit wins, the account selection first', () => {
    const local = { items: [{ ...casa, line: 'vieja', updatedAt: 1 }, trabajo], selectedId: 'b' };
    const remote = { items: [casa], selectedId: 'a' };
    const merged = mergeBooks(local, remote);
    expect(merged.items.map((item) => [item.id, item.line])).toEqual([
      ['b', '18 de Julio 1000'],
      ['a', 'Bulevar Artigas 1454'],
    ]);
    expect(merged.selectedId).toBe('a');
    expect(mergeBooks(local, EMPTY_BOOK).selectedId).toBe('b');
  });

  it('merges on the first sync of a device and follows the account afterwards', () => {
    const local = { items: [trabajo], selectedId: 'b' };
    const remote = { items: [casa], selectedId: 'a' };
    expect(resolveSync(local, remote, true).items.map((item) => item.id)).toEqual(['b', 'a']);
    expect(resolveSync(local, remote, false)).toEqual(remote);
    expect(resolveSync(local, null, false)).toEqual(local);
    expect(toStored({ items: [{ ...trabajo, area: undefined }], selectedId: null }).items[0]).not.toHaveProperty('area');
  });

  it('turns an address into search parameters and recognizes its point', () => {
    expect(deliveryParams(casa)).toEqual({ lat: '-34.9010', lng: '-56.1639', envio: '1' });
    expect(isAddressPoint(casa, '-34.9010', '-56.1639')).toBe(true);
    expect(isAddressPoint(casa, '-34.9030', '-56.1639')).toBe(false);
    expect(addressKind('Casa de mamá')).toBe('Otra');
  });
});

describe('delivery searches', () => {
  it('keeps envio only with a point and drops it when a zone is chosen', () => {
    expect(parseSearch({ lat: '-34.9', lng: '-56.16', envio: '1' }).envio).toBe(true);
    expect(parseSearch({ envio: '1' }).envio).toBe(false);
    expect(parseSearch({ zona: 'pocitos', lat: '-34.9', lng: '-56.16', envio: '1' }).envio).toBe(false);
  });

  it('labels the point as the address and removes the whole delivery filter at once', () => {
    const state = parseSearch({ q: 'sushi', lat: '-34.9', lng: '-56.16', envio: '1' });
    const [chip] = activeFilters(state, undefined);
    expect(chip.label).toBe('Envío a tu dirección');
    expect(chip.removeHref).toBe('/buscar?q=sushi');
    expect(searchHref(state)).toBe('/buscar?q=sushi&lat=-34.9&lng=-56.16&envio=1');
  });
});

describe('geocoder answers', () => {
  it('builds a street line and an area, and rejects places outside Uruguay', () => {
    const place = toPlace({
      lat: '-34.9010123',
      lon: '-56.1639456',
      address: { road: 'Bulevar General Artigas', house_number: '1454', suburb: 'Tres Cruces', city: 'Montevideo' },
    });
    expect(place).toEqual({ line: 'Bulevar General Artigas 1454', area: 'Tres Cruces, Montevideo', lat: -34.901012, lng: -56.163946 });
    expect(toPlace({ lat: '-34.6', lon: '-58.4', address: { road: 'Corrientes', country_code: 'ar' } })).toBeNull();
    expect(toPlace({ lat: '-34.9', lon: '-56.16', name: 'Plaza Independencia', address: { city: 'Montevideo', state: 'Montevideo' } })?.area).toBe('Montevideo');
  });

  it('keeps the door number the visitor typed when the map has only the street', () => {
    const street = { line: 'Bulevar General Artigas', area: 'Tres Cruces, Montevideo', lat: -34.898, lng: -56.164 };
    expect(withHouseNumber(street, 'bulevar artigas 1454').line).toBe('Bulevar General Artigas 1454');
    expect(withHouseNumber({ ...street, line: 'Rivera 2000' }, 'rivera 2010').line).toBe('Rivera 2000');
    expect(withHouseNumber(street, '18 de julio').line).toBe('Bulevar General Artigas');
    expect(withHouseNumber({ ...street, line: '18 de Julio' }, '18 de julio 1000').line).toBe('18 de Julio 1000');
  });

  it('removes repeated places', () => {
    const a = { line: 'Rivera 2000', area: 'Cordón, Montevideo', lat: -34.9, lng: -56.17 };
    expect(uniquePlaces([a, { ...a, lat: -34.9001 }, null])).toHaveLength(1);
  });
});
