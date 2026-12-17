'use client';

import type { GeoJSONSource, Map as MapLibreMap, Marker } from 'maplibre-gl';
import { useEffect, useRef, useState } from 'react';
import { circleRing, type DeliveryArea } from '@/lib/delivery';
import { cn } from '@/lib/utils';

/** OpenFreeMap: free vector tiles from OpenStreetMap data, no key, no request limits. */
const STYLE_URL = 'https://tiles.openfreemap.org/styles/positron';

/**
 * A theme color as "rgb(…)". The tokens are oklch, which the map's color
 * parser does not read, so the browser paints one pixel and reports it back.
 */
function themeColor(token: string, fallback: string): string {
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
function pin(kind: 'place' | 'address', color: string, paper: string): HTMLElement {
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

type MapLibre = typeof import('maplibre-gl');

/** The map library, loaded on demand (its UMD build may arrive as the default export). */
async function loadMapLibre(): Promise<MapLibre> {
  const module = await import('maplibre-gl');
  return (module as MapLibre & { default?: MapLibre }).default ?? module;
}

export interface MapPoint {
  lat: number;
  lng: number;
}

/**
 * The place, the area it delivers to (when it delivers) and the visitor's
 * address, on an OpenStreetMap base. The map library (about 270 kB compressed) loads
 * only when the map scrolls into view. Two fingers or Ctrl + wheel move it,
 * so the page scrolls normally over it.
 */
export function DeliveryMap({ place, area, address, className }: { place: MapPoint; area: DeliveryArea | null; address: MapPoint | null; className?: string }) {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<MapLibreMap | null>(null);
  const addressMarker = useRef<Marker | null>(null);
  const colors = useRef<{ primary: string; ember: string; paper: string } | null>(null);
  const [visible, setVisible] = useState(false);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);

  // Wait until the map is near the screen.
  useEffect(() => {
    const element = container.current;
    if (!element) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: '200px' },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  // Build the map once.
  useEffect(() => {
    if (!visible || !container.current) return;
    let cancelled = false;
    let instance: MapLibreMap | null = null;
    (async () => {
      try {
        const [maplibre] = await Promise.all([loadMapLibre(), import('maplibre-gl/dist/maplibre-gl.css')]);
        if (cancelled || !container.current) return;
        colors.current = {
          primary: themeColor('--primary', 'rgb(32, 70, 50)'),
          ember: themeColor('--ember', 'rgb(170, 60, 40)'),
          paper: themeColor('--card', 'rgb(255, 255, 255)'),
        };
        instance = new maplibre.Map({
          container: container.current,
          style: STYLE_URL,
          center: [place.lng, place.lat],
          zoom: 13,
          cooperativeGestures: true,
          attributionControl: { compact: true },
          locale: {
            'CooperativeGesturesHandler.WindowsHelpText': 'Usá Ctrl + rueda para acercar el mapa',
            'CooperativeGesturesHandler.MacHelpText': 'Usá ⌘ + rueda para acercar el mapa',
            'CooperativeGesturesHandler.MobileHelpText': 'Usá dos dedos para mover el mapa',
            'NavigationControl.ZoomIn': 'Acercar',
            'NavigationControl.ZoomOut': 'Alejar',
          },
        });
        instance.addControl(new maplibre.NavigationControl({ showCompass: false }), 'top-right');
        new maplibre.Marker({ element: pin('place', colors.current.ember, colors.current.paper) }).setLngLat([place.lng, place.lat]).addTo(instance);
        instance.on('load', () => {
          if (cancelled || !instance) return;
          instance.addSource('area', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
          instance.addLayer({ id: 'area-fill', type: 'fill', source: 'area', paint: { 'fill-color': colors.current!.primary, 'fill-opacity': 0.12 } });
          instance.addLayer({ id: 'area-line', type: 'line', source: 'area', paint: { 'line-color': colors.current!.primary, 'line-width': 2, 'line-dasharray': [2, 1.5] } });
          // The credit starts folded behind its (i) button so it does not cover the area.
          container.current?.querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show');
          map.current = instance;
          setReady(true);
        });
        instance.on('error', (event) => {
          // A missing tile is not fatal; a style that never loads is.
          if (!instance?.isStyleLoaded() && /style/i.test(String(event.error?.message))) setFailed(true);
        });
      } catch {
        if (!cancelled) setFailed(true);
      }
    })();
    return () => {
      cancelled = true;
      instance?.remove();
      map.current = null;
      setReady(false);
    };
  }, [visible, place.lat, place.lng]);

  // Area, address and framing follow the props.
  useEffect(() => {
    const instance = map.current;
    if (!ready || !instance) return;
    const source = instance.getSource<GeoJSONSource>('area');
    const ring = area ? circleRing(area) : null;
    source?.setData({
      type: 'FeatureCollection',
      features: ring ? [{ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [ring] } }] : [],
    });

    addressMarker.current?.remove();
    addressMarker.current = null;
    let cancelled = false;
    if (address) {
      loadMapLibre().then((maplibre) => {
        if (cancelled || !map.current) return;
        addressMarker.current = new maplibre.Marker({ element: pin('address', colors.current?.primary ?? 'rgb(32, 70, 50)', colors.current?.paper ?? 'rgb(255, 255, 255)') })
          .setLngLat([address.lng, address.lat])
          .addTo(map.current);
      });
    }

    const points: [number, number][] = [[place.lng, place.lat], ...(ring ?? []), ...(address ? [[address.lng, address.lat] as [number, number]] : [])];
    const lngs = points.map(([lng]) => lng);
    const lats = points.map(([, lat]) => lat);
    if (points.length > 1) {
      instance.fitBounds(
        [
          [Math.min(...lngs), Math.min(...lats)],
          [Math.max(...lngs), Math.max(...lats)],
        ],
        { padding: { top: 28, right: 28, left: 28, bottom: 40 }, maxZoom: 15, duration: 0 },
      );
    } else {
      instance.jumpTo({ center: [place.lng, place.lat], zoom: 15 });
    }
    return () => {
      cancelled = true;
    };
  }, [ready, area, address, place.lat, place.lng]);

  return (
    <div className={cn('relative overflow-hidden rounded-xl border border-border bg-muted', className)}>
      {/* maplibre-gl.css makes the container position: relative, so it is sized, not positioned. */}
      <div ref={container} className="h-full w-full" />
      {!ready && !failed ? <p className="absolute inset-0 grid place-items-center text-sm text-muted-foreground">Cargando mapa…</p> : null}
      {failed ? <p className="absolute inset-0 grid place-items-center px-4 text-center text-sm text-muted-foreground">No pudimos cargar el mapa.</p> : null}
    </div>
  );
}
