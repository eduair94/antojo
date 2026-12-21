import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { acceptsDirectOrders, directOrder, phoneSearch, placePhoneSearch } from '@/lib/contacts';
import { NO_PHONE_LABEL, noPhoneOf, noPhoneSentence, searchDay, type PhoneSearchEntry, type PhoneSearchFile } from '@/lib/phone-search';

describe('outcome of a search', () => {
  it('is only "no phone" for a branch that was searched and has none', () => {
    expect(noPhoneOf(undefined)).toBeNull();
    expect(noPhoneOf({ via: 'search', at: '2026-12-21', name: 'Pizzetería Settebello', phone: '+59826135947' })).toBeNull();
    expect(noPhoneOf({ via: 'catalog', name: 'Napoli' })).toBe('listed');
    expect(noPhoneOf({ via: 'search', at: '2026-12-21', name: 'Grido helado', website: 'https://grido.com.uy' })).toBe('listed');
    expect(noPhoneOf({ via: 'search', at: '2026-12-21' })).toBe('unlisted');
  });

  it('writes the day in Uruguay, from a day or a full date', () => {
    expect(searchDay('2026-12-21')).toBe('21 dic 2026');
    // 01:30 UTC on the 17th is still the 16th in Montevideo.
    expect(searchDay('2026-12-17T01:30:00.000Z')).toBe('16 dic 2026');
    expect(searchDay('ayer')).toBeNull();
    expect(searchDay(null)).toBeNull();
  });

  it('says what was searched and what came of it', () => {
    expect(noPhoneSentence({ kind: 'listed', at: '2026-12-17T05:32:45.687Z' })).toBe(
      'Buscamos su teléfono en Google Maps el 17 dic 2026: el local figura, pero no publica ningún número.',
    );
    expect(noPhoneSentence({ kind: 'unlisted', at: '2026-12-21' })).toBe(
      'Buscamos este local en Google Maps el 21 dic 2026 y no lo encontramos en esa dirección, así que no tenemos un teléfono.',
    );
    expect(noPhoneSentence({ kind: 'listed', at: null })).toBe('Buscamos su teléfono en Google Maps: el local figura, pero no publica ningún número.');
    // The place at the branch's address has another name: the page says whose listing it is.
    expect(noPhoneSentence({ kind: 'listed', at: '2026-12-21', name: "McDonald's", host: true })).toBe(
      "Buscamos su teléfono en Google Maps el 21 dic 2026: en su dirección figura «McDonald's», que no publica ningún número.",
    );
    expect(NO_PHONE_LABEL).toBe('Sin teléfono en Google Maps');
  });
});

/**
 * The rules of lib/contacts.ts over the file the site ships: one branch of
 * each kind is picked from it, so a new run of the script does not break the
 * tests as long as every kind still exists.
 */
describe('data/google-phones.json on the site', () => {
  const file = JSON.parse(readFileSync(join(process.cwd(), 'data', 'google-phones.json'), 'utf8')) as PhoneSearchFile;
  const osm = (JSON.parse(readFileSync(join(process.cwd(), 'data', 'contacts.json'), 'utf8')) as { vendors: Record<string, unknown> }).vendors;
  const appOnly = (JSON.parse(readFileSync(join(process.cwd(), 'data', 'app-only.json'), 'utf8')) as { brands: { match: string[] }[] }).brands.flatMap((brand) =>
    brand.match.map((word) => word.toLowerCase()),
  );
  /** A branch only this file knows about: not on OpenStreetMap, not an app-only brand. */
  const pick = (test: (entry: PhoneSearchEntry) => boolean) => {
    const found = Object.entries(file.vendors).find(
      ([id, entry]) => test(entry) && !osm[id] && !appOnly.some((word) => `${entry.branch ?? ''} ${entry.name ?? ''}`.toLowerCase().includes(word)),
    );
    if (!found) throw new Error('data/google-phones.json has no branch of this kind');
    return { id: found[0], entry: found[1], name: found[1].branch ?? found[1].name ?? null };
  };

  it('covers the catalog: thousands of branches, searched or matched', () => {
    const entries = Object.values(file.vendors);
    expect(entries.length).toBeGreaterThan(2000);
    expect(entries.filter((entry) => entry.via === 'search').length).toBeGreaterThan(500);
    expect(entries.every((entry) => entry.via === 'catalog' || /^\d{4}-\d{2}-\d{2}$/.test(entry.at ?? ''))).toBe(true);
    expect(entries.every((entry) => !entry.phone || /^\+598\d{8}$/.test(entry.phone))).toBe(true);
  });

  it('gives a list the phone a search found, with the credit to Google Maps', () => {
    const { id, entry, name } = pick((row) => row.via === 'search' && Boolean(row.phone));
    const order = directOrder({ id, name });
    expect(order).toMatchObject({ kind: 'direct', contact: { source: 'google', phone: entry.phone, osmName: entry.name } });
    expect(acceptsDirectOrders({ id, name })).toBe(true);
    expect(phoneSearch({ id, name })).toBeNull();
    // The branch page knows the catalog matched no place and still gets the search.
    expect(directOrder({ id, name, googlePlace: null })).toEqual(order);
  });

  it('says whose phone it is when the listing is the place at the address, under another name', () => {
    const { id, entry, name } = pick((row) => Boolean(row.host && row.phone));
    expect(entry.meters).toBeLessThanOrEqual(1);
    expect(directOrder({ id, name })).toMatchObject({ kind: 'direct', contact: { host: true, phone: entry.phone, osmName: entry.name, branch: entry.branch } });
    const named = pick((row) => row.via === 'search' && Boolean(row.phone) && !row.host);
    expect(directOrder({ id: named.id, name: named.name })).not.toHaveProperty('contact.host');
  });

  it('gives a list the phone of the place the catalog matched', () => {
    const { id, name } = pick((row) => row.via === 'catalog' && Boolean(row.phone));
    expect(acceptsDirectOrders({ id, name })).toBe(true);
    // On the branch page the catalog's answer wins: it says it matched no place now, so the copied line is not used.
    expect(directOrder({ id, name, googlePlace: null })).toBeNull();
  });

  it('says a branch was searched and is not on Google Maps', () => {
    const { id, entry, name } = pick((row) => row.via === 'search' && !row.name);
    expect(acceptsDirectOrders({ id, name })).toBe(false);
    expect(phoneSearch({ id, name })).toEqual({ kind: 'unlisted', at: entry.at, name: undefined, mapsUrl: undefined });
    expect(phoneSearch({ id, name, googlePlace: null })?.kind).toBe('unlisted');
  });

  it('says a branch is on Google Maps without a phone', () => {
    const { id, entry, name } = pick((row) => Boolean(row.name) && !row.phone && !row.website && !row.instagram);
    expect(phoneSearch({ id, name })).toMatchObject({ kind: 'listed', name: entry.name });
  });

  it('says nothing about a branch that was never searched', () => {
    expect(phoneSearch({ id: 'not-a-branch', name: 'Local nuevo' })).toBeNull();
    expect(directOrder({ id: 'not-a-branch', name: 'Local nuevo' })).toBeNull();
  });

  it('reads the place of a branch page before the file', () => {
    const place = { name: 'Napoli', phone: null, website: null, instagram: null, mapsUrl: 'https://www.google.com/maps?cid=1', lastSeenAt: '2026-12-17T05:32:45.687Z' };
    expect(phoneSearch({ id: 'not-a-branch', name: 'Napoli Pizzas', googlePlace: place })).toEqual({
      kind: 'listed',
      at: place.lastSeenAt,
      name: 'Napoli',
      mapsUrl: place.mapsUrl,
    });
    expect(phoneSearch({ id: 'not-a-branch', name: 'Napoli Pizzas', googlePlace: { ...place, phone: '+59824001234' } })).toBeNull();
    expect(placePhoneSearch(place)?.kind).toBe('listed');
    expect(placePhoneSearch({ ...place, phone: '+59824001234' })).toBeNull();
  });

  it('keeps quiet about brands that sell only through apps', () => {
    const place = { name: 'Starbucks Punta Carretas', phone: null, website: null, instagram: null, mapsUrl: 'https://www.google.com/maps?cid=2' };
    expect(directOrder({ id: 'not-a-branch', name: place.name })?.kind).toBe('app-only');
    expect(phoneSearch({ id: 'not-a-branch', name: place.name, googlePlace: place })).toBeNull();
    expect(placePhoneSearch(place)).toBeNull();
  });
});
