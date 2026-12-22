import { describe, expect, it } from 'vitest';
import { appOnlyBrand, cleanWebsite, distanceMeters, fixMojibake, formatPhone, instagramHandle, isMobile, namesMatch, normalizePhone } from '@/lib/contact-match';
import { headlinePhone, type VendorContact } from '@/lib/contacts';

describe('names', () => {
  it('repairs text read twice and leaves good text alone', () => {
    expect(fixMojibake('25 De Mayo - RotiserÃ­a')).toBe('25 De Mayo - Rotisería');
    expect(fixMojibake('Café Brasilero')).toBe('Café Brasilero');
  });

  it('matches a brand to its branch and ignores the kind of place', () => {
    expect(namesMatch("McDonald's", "McDonald's Boulevard Y Palmar")).toBe(true);
    expect(namesMatch('La Pasiva', 'Restaurante La Pasiva Pocitos')).toBe(true);
    expect(namesMatch('Cervantes', 'Pizzería Cervantes Jacinto Vera')).toBe(true);
    expect(namesMatch('Café Brasilero', 'Cafe Brasilero')).toBe(true);
    expect(namesMatch('Bar', 'Bar Facal')).toBe(false);
    expect(namesMatch('La Pasiva', 'La Pasta')).toBe(false);
    expect(namesMatch('Sushi Go', 'Sushi Bar')).toBe(false);
    expect(namesMatch('Dublin Resto Bar', 'Bar Dublin')).toBe(true);
    expect(namesMatch('Palmar', "McDonald's Boulevard Y Palmar")).toBe(false);
    expect(namesMatch('Mercado Ferrando', 'Ola Poke Mercado Ferrando')).toBe(false);
  });

  it('measures distance in meters', () => {
    expect(Math.round(distanceMeters({ lat: -34.9, lng: -56.16 }, { lat: -34.901, lng: -56.16 }))).toBe(111);
  });
});

describe('contacts', () => {
  it('normalizes Uruguayan phones and keeps the first valid one', () => {
    expect(normalizePhone('+598 2400 1234')).toBe('+59824001234');
    expect(normalizePhone('099 123 456')).toBe('+59899123456');
    expect(normalizePhone('00598 99 123 456')).toBe('+59899123456');
    expect(normalizePhone('123; 2400 1234')).toBe('+59824001234');
    expect(normalizePhone('+54 11 4444 5555')).toBeNull();
    expect(formatPhone('+59899123456')).toBe('099 123 456');
    expect(formatPhone('+59824001234')).toBe('2400 1234');
    expect(isMobile('+59899123456')).toBe(true);
    expect(isMobile('+59824001234')).toBe(false);
  });

  it('keeps only the place’s own website', () => {
    expect(cleanWebsite('www.lapasiva.com.uy/')).toBe('https://www.lapasiva.com.uy');
    expect(cleanWebsite('http://bar.uy/menu')).toBe('https://bar.uy/menu');
    expect(cleanWebsite('https://www.pedidosya.com.uy/restaurantes/x')).toBeNull();
    expect(cleanWebsite('https://www.facebook.com/bar')).toBeNull();
    expect(cleanWebsite('nada')).toBeNull();
  });

  it('reads Instagram handles in any form', () => {
    expect(instagramHandle('https://www.instagram.com/LaPasiva/')).toBe('lapasiva');
    expect(instagramHandle('@la.pasiva')).toBe('la.pasiva');
    expect(instagramHandle('https://instagram.com/p/')).toBeNull();
  });

  it('spots brands that sell only through apps', () => {
    const brands = [{ brand: 'Starbucks', match: ['starbucks'] }];
    expect(appOnlyBrand('Starbucks Punta Carretas', brands)?.brand).toBe('Starbucks');
    expect(appOnlyBrand('Café Starbuck', brands)).toBeNull();
  });
});

describe('headlinePhone', () => {
  const contact: VendorContact = { branch: 'La Pasiva', osmName: 'La Pasiva', phone: '+59824001234' };

  it("gives the place's own phone", () => {
    expect(headlinePhone({ kind: 'direct', contact })).toBe('+59824001234');
  });

  it('gives none for a shared kitchen, a brand sold only through apps or a place without a phone', () => {
    expect(headlinePhone({ kind: 'direct', contact: { ...contact, host: true } })).toBeNull();
    expect(headlinePhone({ kind: 'app-only', brand: 'x', note: 'y' })).toBeNull();
    expect(headlinePhone({ kind: 'direct', contact: { ...contact, phone: undefined } })).toBeNull();
    expect(headlinePhone(null)).toBeNull();
  });
});
