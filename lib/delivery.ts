/**
 * How a place hands food over (delivery, pickup) and whether an address falls
 * inside the area it delivers to. Pure, tested in tests/delivery.test.ts.
 *
 * No source publishes delivery areas: the delivery app decides per address on
 * its servers and Google Maps has no radius. Until the catalog measures them,
 * the area is a circle of DELIVERY_RADIUS_KM around the branch and every
 * answer says it is an estimate.
 */
import { DELIVERY_RADIUS_KM } from './addresses';
import { distanceMeters } from './contact-match';

export interface Handover {
  /** Takes orders to an address. */
  delivery: boolean;
  /** Customers can pick the order up. */
  pickup: boolean;
}

/** The delivery app's modes ("DeliveryModeOwnFleet", "DeliveryModePickUp") as plain facts; null when it lists none. */
export function appHandover(methods: string[]): Handover | null {
  if (!methods.length) return null;
  return { delivery: methods.some((method) => !/pick/i.test(method)), pickup: methods.some((method) => /pick/i.test(method)) };
}

/** Google Maps' service list ("Entrega a domicilio", "Para llevar", "Sin entrega a domicilio"); null when it says nothing about either. */
export function googleHandover(services: string[]): Handover | null {
  const words = services.map((service) => service.toLowerCase());
  const says = (pattern: RegExp) => words.find((service) => pattern.test(service));
  const delivery = says(/entrega|delivery|domicilio/);
  const pickup = says(/para llevar|retiro|retirar|take ?away|recogida/);
  if (!delivery && !pickup) return null;
  const denied = (service: string | undefined) => Boolean(service && /^(sin|no) /.test(service));
  return { delivery: Boolean(delivery) && !denied(delivery), pickup: Boolean(pickup) && !denied(pickup) };
}

export interface DeliveryArea {
  lat: number;
  lng: number;
  radiusMeters: number;
  /** True while the radius is the site's default, not a measured one. */
  estimated: boolean;
}

/** The area a branch at this point delivers to: a measured radius when the catalog has one, else the default circle. */
export function deliveryArea(point: { lat: number; lng: number }, measuredMeters?: number | null): DeliveryArea {
  const measured = measuredMeters != null && measuredMeters > 0 ? measuredMeters : null;
  return { lat: point.lat, lng: point.lng, radiusMeters: measured ?? DELIVERY_RADIUS_KM * 1000, estimated: measured == null };
}

export type Reach = 'inside' | 'edge' | 'outside';

/**
 * Where an address sits against the area: well inside, near the border (the
 * last 15 % either side, where only the place can say), or outside.
 */
export function reach(area: DeliveryArea, address: { lat: number; lng: number }): { verdict: Reach; meters: number } {
  const meters = distanceMeters(area, address);
  const verdict: Reach = meters <= area.radiusMeters * 0.85 ? 'inside' : meters <= area.radiusMeters * 1.15 ? 'edge' : 'outside';
  return { verdict, meters };
}

/**
 * How one place serves an address, for lists and order buttons, from best to
 * worst: delivers and is near; delivers and is at the limit; near, but nobody
 * says whether it delivers; does not deliver; too far.
 */
export type PlaceReach = 'likely' | 'edge' | 'ask' | 'pickup' | 'far';

export function placeReach(place: { lat: number; lng: number; delivers: boolean | null }, address: { lat: number; lng: number }): { reach: PlaceReach; meters: number } {
  const { verdict, meters } = reach(deliveryArea(place), address);
  if (verdict === 'outside') return { reach: 'far', meters };
  if (place.delivers == null) return { reach: 'ask', meters };
  if (!place.delivers) return { reach: 'pickup', meters };
  return { reach: verdict === 'inside' ? 'likely' : 'edge', meters };
}

/** Calling to have it delivered would most likely be for nothing: the order buttons step back and the page offers nearer places. */
export const hardlyServes = (served: PlaceReach) => served === 'far' || served === 'pickup';

/** What to know before calling, in one line and one sentence. Never promises that the order arrives. */
export function reachCopy(served: PlaceReach, label: string, away: string): { title: string; detail: string } {
  switch (served) {
    case 'likely':
      return { title: `Cerca de ${label}: a ${away}`, detail: 'Hace envíos y estás a la distancia a la que suelen llegar. Al pedir, decí tu dirección primero.' };
    case 'edge':
      return { title: `Un poco lejos de ${label}: a ${away}`, detail: 'Hace envíos, pero capaz no llega. Preguntá primero si van hasta tu dirección.' };
    case 'ask':
      return { title: `Cerca de ${label}: a ${away}`, detail: 'No sabemos si hace envíos. Es lo primero que tenés que preguntar.' };
    case 'pickup':
      return { title: 'No hace envíos', detail: `Tendrías que ir a buscarlo: queda a ${away} de ${label}.` };
    case 'far':
      return { title: `Queda lejos de ${label}: a ${away}`, detail: 'Seguramente no envía hasta ahí.' };
  }
}

/**
 * What to say about an address. Only a measured area may say "it reaches":
 * with the default circle the place can still leave the address out (zones
 * follow streets and barrios, not circles: Stuart Food, 0.9 km from an
 * address in Nuevo París, does not deliver there). `unsure`: no source says
 * whether the place delivers at all.
 */
export function verdictCopy(verdict: Reach, label: string, { estimated, unsure }: { estimated: boolean; unsure: boolean }): { title: string; detail: string } {
  if (verdict === 'inside') {
    if (unsure) return { title: `${label} está cerca`, detail: 'Si hace envíos, estás dentro de la distancia a la que suelen llegar. Preguntalo al llamar.' };
    if (estimated) {
      return {
        title: `${label} está cerca`,
        detail: 'Estás dentro de la distancia a la que suelen enviar, pero cada local elige su zona: confirmalo en la app o al pedir.',
      };
    }
    return { title: `Llega a ${label}`, detail: 'Estás dentro de su zona de envío.' };
  }
  if (verdict === 'edge') {
    return {
      title: `${label} queda en el límite`,
      detail: unsure ? 'Si hace envíos, puede que llegue: preguntalo al llamar.' : 'Puede que llegue: preguntalo al pedir o elegí retirar en el local.',
    };
  }
  return {
    title: `${label} queda lejos`,
    detail: estimated || unsure ? 'Seguramente no envía hasta ahí. Podés retirar en el local o buscar lugares que lleguen a tu dirección.' : 'Queda fuera de su zona de envío.',
  };
}

/**
 * The area as a closed ring of [lng, lat] points (GeoJSON order), for a map.
 * 64 points keep the circle round at any zoom a page shows.
 */
export function circleRing(area: Pick<DeliveryArea, 'lat' | 'lng' | 'radiusMeters'>, points = 64): [number, number][] {
  const earth = 6_371_000;
  const rad = Math.PI / 180;
  const lat = area.lat * rad;
  const lng = area.lng * rad;
  const angular = area.radiusMeters / earth;
  const ring: [number, number][] = [];
  for (let index = 0; index <= points; index++) {
    const bearing = ((index % points) / points) * 2 * Math.PI;
    const pointLat = Math.asin(Math.sin(lat) * Math.cos(angular) + Math.cos(lat) * Math.sin(angular) * Math.cos(bearing));
    const pointLng = lng + Math.atan2(Math.sin(bearing) * Math.sin(angular) * Math.cos(lat), Math.cos(angular) - Math.sin(lat) * Math.sin(pointLat));
    ring.push([Number((pointLng / rad).toFixed(6)), Number((pointLat / rad).toFixed(6))]);
  }
  return ring;
}

/** Google Maps with the way to a place, from wherever the person is: only the place's point goes in the address. */
export function directionsUrl(point: { lat: number; lng: number }): string {
  return `https://www.google.com/maps/dir/?${new URLSearchParams({ api: '1', destination: `${point.lat},${point.lng}` })}`;
}
