/**
 * What every MapLibre map of the site shares: the free OpenFreeMap style, the
 * library loaded on demand, theme colors in a form its parser reads, and the
 * round pin markers.
 */

/** OpenFreeMap: free vector tiles from OpenStreetMap data, no key, no request limits. */
export const STYLE_URL = 'https://tiles.openfreemap.org/styles/positron';

/** Fonts the OpenFreeMap styles serve glyphs for. */
export const MAP_FONT_BOLD = ['Noto Sans Bold'];

/**
 * A theme color as "rgb(…)". The tokens are oklch, which the map's color
 * parser does not read, so the browser paints one pixel and reports it back.
 */
export function themeColor(token: string, fallback: string): string {
  const value = getComputedStyle(document.documentElement).getPropertyValue(token).trim();
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1;
  const context = canvas.getContext('2d');
  if (!value || !context) return fallback;
  context.fillStyle = value;
  context.fillRect(0, 0, 1, 1);
  const [r, g, b] = context.getImageData(0, 0, 1, 1).data;
  return `rgb(${r}, ${g}, ${b})`;
}

/** A round pin: a filled dot for the place, a hollow ring for the address. */
export function pin(kind: 'place' | 'address', color: string, paper: string): HTMLElement {
  const element = document.createElement('div');
  const size = kind === 'place' ? 22 : 18;
  Object.assign(element.style, {
    width: `${size}px`,
    height: `${size}px`,
    borderRadius: '9999px',
    background: kind === 'place' ? color : paper,
    border: `${kind === 'place' ? 4 : 5}px solid ${kind === 'place' ? paper : color}`,
    boxShadow: '0 1px 4px rgb(0 0 0 / 0.35)',
  });
  return element;
}

export type MapLibre = typeof import('maplibre-gl');

/** The map library, loaded on demand (its UMD build may arrive as the default export). */
export async function loadMapLibre(): Promise<MapLibre> {
  const module = await import('maplibre-gl');
  return (module as MapLibre & { default?: MapLibre }).default ?? module;
}

/** Spanish labels for the map's own controls. */
export const MAP_LOCALE = {
  'Map.Title': 'Mapa',
  'AttributionControl.ToggleAttribution': 'Mostrar de quién es el mapa',
  'CooperativeGesturesHandler.WindowsHelpText': 'Usá Ctrl + rueda para acercar el mapa',
  'CooperativeGesturesHandler.MacHelpText': 'Usá ⌘ + rueda para acercar el mapa',
  'CooperativeGesturesHandler.MobileHelpText': 'Usá dos dedos para mover el mapa',
  'NavigationControl.ZoomIn': 'Acercar',
  'NavigationControl.ZoomOut': 'Alejar',
  'GeolocateControl.FindMyLocation': 'Mi ubicación',
} as const;
