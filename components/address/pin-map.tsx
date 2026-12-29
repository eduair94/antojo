'use client';

import type { Map as MapLibreMap, Marker } from 'maplibre-gl';
import { useEffect, useRef, useState } from 'react';
import { loadMapLibre, MAP_LOCALE, pin, STYLE_URL, themeColor } from '@/components/map/maplibre';
import { cn } from '@/lib/utils';

interface MapPoint {
  lat: number;
  lng: number;
}

/** Close enough to see the block and the door: OpenStreetMap places a street number on its segment, not the house. */
const ZOOM = 17;

/**
 * A map to put an address on its door: drag the pin or tap the map where the
 * house is. `onMove` gets the new point when the pin is dropped. A new
 * `point` from outside (another search result) re-centres the map. `zoom` is
 * how close it starts: further out when `point` is a barrio and not a door.
 * With the keyboard, the arrows move the map and the pin stays in its middle.
 */
export function PinMap({
  point,
  onMove,
  onFail,
  failedText = 'No pudimos cargar el mapa. La dirección se guarda igual.',
  zoom = ZOOM,
  className,
}: {
  point: MapPoint;
  onMove: (point: MapPoint) => void;
  /** The map cannot be shown. */
  onFail?: () => void;
  failedText?: string;
  zoom?: number;
  className?: string;
}) {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<MapLibreMap | null>(null);
  const marker = useRef<Marker | null>(null);
  const moved = useRef(onMove);
  const couldNot = useRef(onFail);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    moved.current = onMove;
    couldNot.current = onFail;
  }, [onMove, onFail]);

  // Build the map once; the point it starts on comes from the first render.
  const start = useRef({ ...point, zoom });
  useEffect(() => {
    if (!container.current) return;
    let cancelled = false;
    let instance: MapLibreMap | null = null;
    const fail = () => {
      setFailed(true);
      couldNot.current?.();
    };
    (async () => {
      try {
        const [maplibre] = await Promise.all([loadMapLibre(), import('maplibre-gl/dist/maplibre-gl.css')]);
        if (cancelled || !container.current) return;
        const primary = themeColor('--primary', 'rgb(32, 70, 50)');
        const paper = themeColor('--card', 'rgb(255, 255, 255)');
        const center: [number, number] = [start.current.lng, start.current.lat];
        instance = new maplibre.Map({
          container: container.current,
          style: STYLE_URL,
          center,
          zoom: start.current.zoom,
          attributionControl: { compact: true },
          locale: MAP_LOCALE,
        });
        instance.addControl(new maplibre.NavigationControl({ showCompass: false }), 'top-right');
        const drop = new maplibre.Marker({ element: pin('address', primary, paper), draggable: true }).setLngLat(center).addTo(instance);
        drop.on('dragend', () => {
          const { lat, lng } = drop.getLngLat();
          moved.current({ lat, lng });
        });
        instance.on('click', (event) => {
          drop.setLngLat(event.lngLat);
          moved.current({ lat: event.lngLat.lat, lng: event.lngLat.lng });
        });
        instance.on('moveend', (event) => {
          if (!(event.originalEvent instanceof KeyboardEvent) || !event.originalEvent.key.startsWith('Arrow')) return;
          const { lat, lng } = event.target.getCenter();
          drop.setLngLat([lng, lat]);
          moved.current({ lat, lng });
        });
        instance.on('load', () => {
          if (cancelled) return;
          container.current?.querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show');
          setReady(true);
        });
        instance.on('error', (event) => {
          if (!instance?.isStyleLoaded() && /style/i.test(String(event.error?.message))) fail();
        });
        map.current = instance;
        marker.current = drop;
      } catch {
        if (!cancelled) fail();
      }
    })();
    return () => {
      cancelled = true;
      instance?.remove();
      map.current = null;
      marker.current = null;
    };
  }, []);

  // A point from outside (a search result, not a drag) moves the pin and the view.
  useEffect(() => {
    const drop = marker.current;
    if (!drop) return;
    const current = drop.getLngLat();
    if (Math.abs(current.lat - point.lat) < 1e-7 && Math.abs(current.lng - point.lng) < 1e-7) return;
    drop.setLngLat([point.lng, point.lat]);
    map.current?.easeTo({ center: [point.lng, point.lat], zoom: Math.max(map.current.getZoom(), ZOOM - 1), duration: 300 });
  }, [point.lat, point.lng]);

  return (
    <div className={cn('relative overflow-hidden rounded-xl border border-border bg-muted', className)}>
      {/* maplibre-gl.css makes the container position: relative, so it is sized, not positioned. */}
      <div
        ref={container}
        className="h-full w-full"
        role="application"
        aria-label="Mapa: arrastrá el punto hasta la puerta de tu casa o tocá el mapa donde queda. Con las flechas del teclado se mueve el mapa y el punto queda en el medio"
      />
      {!ready && !failed ? <p className="absolute inset-0 grid place-items-center text-sm text-muted-foreground">Cargando mapa…</p> : null}
      {failed ? <p className="absolute inset-0 grid place-items-center px-4 text-center text-sm text-muted-foreground">{failedText}</p> : null}
    </div>
  );
}
