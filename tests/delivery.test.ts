import { describe, expect, it } from 'vitest';
import { distanceMeters } from '@/lib/contact-match';
import { appHandover, circleRing, deliveryArea, googleHandover, hardlyServes, placeReach, reach, reachCopy, verdictCopy } from '@/lib/delivery';

describe('handover', () => {
  it('reads the delivery app modes', () => {
    expect(appHandover(['DeliveryModeOwnFleet', 'DeliveryModePickUp'])).toEqual({ delivery: true, pickup: true });
    expect(appHandover(['DeliveryModeOwnFleet'])).toEqual({ delivery: true, pickup: false });
    expect(appHandover(['DeliveryModePickUp'])).toEqual({ delivery: false, pickup: true });
    expect(appHandover([])).toBeNull();
  });

  it('reads Google services, a "Sin" included', () => {
    expect(googleHandover(['Consumo en el lugar', 'Para llevar', 'Entrega a domicilio'])).toEqual({ delivery: true, pickup: true });
    expect(googleHandover(['Sin entrega a domicilio', 'Para llevar'])).toEqual({ delivery: false, pickup: true });
    expect(googleHandover(['Consumo en el lugar'])).toBeNull();
    expect(googleHandover([])).toBeNull();
  });
});

describe('before calling a place', () => {
  const home = { lat: -34.9048, lng: -56.2025 };
  const at = (km: number, delivers: boolean | null) => placeReach({ lat: home.lat - km / 111.2, lng: home.lng, delivers }, home).reach;

  it('tells near from far, and what nobody says from what does not happen', () => {
    expect([at(1, true), at(3, true), at(1, null), at(1, false), at(12, true), at(12, null), at(12, false)]).toEqual(['likely', 'edge', 'ask', 'pickup', 'far', 'far', 'far']);
    expect(['likely', 'edge', 'ask'].some((served) => hardlyServes(served as 'likely'))).toBe(false);
    expect(hardlyServes('far') && hardlyServes('pickup')).toBe(true);
  });

  it('never promises that the order arrives', () => {
    for (const served of ['likely', 'edge', 'ask', 'pickup', 'far'] as const) {
      const { title, detail } = reachCopy(served, 'Casa', '1,2 km');
      expect(`${title} ${detail}`).toContain('1,2 km');
      expect(`${title} ${detail}`).not.toMatch(/te llega|llega a Casa/i);
    }
  });
});

describe('delivery area', () => {
  const branch = { lat: -34.9048, lng: -56.2025 };

  it('uses a measured radius when there is one, else the estimate', () => {
    expect(deliveryArea(branch)).toEqual({ ...branch, radiusMeters: 3000, estimated: true });
    expect(deliveryArea(branch, 4200)).toEqual({ ...branch, radiusMeters: 4200, estimated: false });
    expect(deliveryArea(branch, 0).estimated).toBe(true);
  });

  it('places an address inside, on the edge or outside', () => {
    const area = deliveryArea(branch);
    // About 111 m per thousandth of a degree of latitude.
    expect(reach(area, { lat: branch.lat - 0.01, lng: branch.lng }).verdict).toBe('inside');
    expect(reach(area, { lat: branch.lat - 0.027, lng: branch.lng }).verdict).toBe('edge');
    const far = reach(area, { lat: branch.lat - 0.05, lng: branch.lng });
    expect(far.verdict).toBe('outside');
    expect(Math.round(far.meters / 100)).toBe(56);
  });

  it('draws a closed ring at the radius', () => {
    const ring = circleRing({ ...branch, radiusMeters: 3000 }, 32);
    expect(ring).toHaveLength(33);
    expect(ring[0]).toEqual(ring[32]);
    for (const [lng, lat] of ring) expect(Math.abs(distanceMeters(branch, { lat, lng }) - 3000)).toBeLessThan(5);
  });
});

describe('verdictCopy', () => {
  it('says "it reaches" only when the place is known to deliver', () => {
    // The default circle never promises delivery: only a measured area does.
    expect(verdictCopy('inside', 'Casa', { estimated: true, unsure: false }).title).toBe('Casa está cerca');
    expect(verdictCopy('inside', 'Casa', { estimated: true, unsure: false }).detail).toMatch(/confirmalo/);
    expect(verdictCopy('inside', 'Casa', { estimated: false, unsure: false }).title).toBe('Llega a Casa');
    expect(verdictCopy('inside', 'Casa', { estimated: true, unsure: true }).title).toBe('Casa está cerca');
    expect(verdictCopy('inside', 'Casa', { estimated: true, unsure: true }).detail).toMatch(/^Si hace envíos/);
    expect(verdictCopy('outside', 'Trabajo', { estimated: false, unsure: false })).toEqual({ title: 'Trabajo queda lejos', detail: 'Queda fuera de su zona de envío.' });
  });
});
