'use client';

import type { GeoJSONSource, Map as MapLibreMap, MapLayerMouseEvent, Marker } from 'maplibre-gl';
import { useEffect, useRef, useState } from 'react';
import { circleRing } from '@/lib/delivery';
import { price } from '@/lib/format';
import { pinLabel, radiusForView, type MapPin, type Radius } from '@/lib/map';
import { cn } from '@/lib/utils';
import { MAP_FONT_BOLD, MAP_LOCALE, STYLE_URL, loadMapLibre, pin as roundPin, themeColor } from './maplibre';

export interface LatLng {
  lat: number;
  lng: number;
}

export interface MapView {
  center: LatLng;
  radius: Radius;
}

interface Colors {
  primary: string;
  ember: string;
  card: string;
  foreground: string;
  border: string;
  onPrimary: string;
}

const EMPTY = { type: 'FeatureCollection' as const, features: [] };

/**
 * A rounded tag the price sits on: a signed-distance image, so its fill and
 * outline take any color, stretched to the text by icon-text-fit.
 */
function tagImage(): { width: number; height: number; data: Uint8ClampedArray } {
  const width = 48;
  const height = 32;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d')!;
  context.fillStyle = '#000';
  context.beginPath();
  context.roundRect(2, 2, width - 4, height - 4, 13);
  context.fill();
  return { width, height, data: context.getImageData(0, 0, width, height).data };
}

function toFeatures(pins: MapPin[]) {
  return {
    type: 'FeatureCollection' as const,
    features: pins.map((item) => ({
      type: 'Feature' as const,
      // Crowded tags give way by `rank`: the cheapest, or a place with a menu before one without.
      properties: { id: item.id, label: pinLabel(item, price), rank: item.price ?? (item.hasMenu ? 0 : 1) },
      geometry: { type: 'Point' as const, coordinates: [item.lng, item.lat] },
    })),
  };
}

function circleFeature(center: LatLng, radiusKm: number) {
  const ring = circleRing({ lat: center.lat, lng: center.lng, radiusMeters: radiusKm * 1000 });
  return { type: 'FeatureCollection' as const, features: [{ type: 'Feature' as const, properties: {}, geometry: { type: 'Polygon' as const, coordinates: [ring] } }] };
}

/**
 * The map of /mapa: one OpenStreetMap base (OpenFreeMap), every pin with its
 * price, nearby pins grouped with a count (tap to zoom in), the searched
 * circle and the visitor's point. It reports pin taps and, after the visitor
 * moves or zooms it, the view to search again; it never searches by itself.
 * `fitKey` changes when a new search arrives: the map then frames its circle.
 * `padding` keeps the circle clear of what covers the map (the phone sheet).
 */
export function MapCanvas({
  pins,
  center,
  radiusKm,
  user,
  selectedId,
  hoveredId,
  fitKey,
  padding,
  onSelect,
  onMoved,
  className,
}: {
  pins: MapPin[];
  center: LatLng;
  radiusKm: number;
  user: LatLng | null;
  selectedId: string | null;
  hoveredId: string | null;
  fitKey: string;
  padding: { top: number; bottom: number; left: number; right: number };
  onSelect: (id: string | null) => void;
  onMoved: (view: MapView) => void;
  className?: string;
}) {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<MapLibreMap | null>(null);
  const userMarker = useRef<Marker | null>(null);
  const colors = useRef<Colors | null>(null);
  const centered = useRef<string | null>(null);
  const callbacks = useRef({ onSelect, onMoved });
  callbacks.current = { onSelect, onMoved };
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);

  // Build the map once.
  useEffect(() => {
    if (!container.current) return;
    let cancelled = false;
    let instance: MapLibreMap | null = null;
    (async () => {
      try {
        const [maplibre] = await Promise.all([loadMapLibre(), import('maplibre-gl/dist/maplibre-gl.css')]);
        if (cancelled || !container.current) return;
        const palette: Colors = {
          primary: themeColor('--primary', 'rgb(32, 70, 50)'),
          ember: themeColor('--ember', 'rgb(170, 60, 40)'),
          card: themeColor('--card', 'rgb(255, 255, 255)'),
          foreground: themeColor('--foreground', 'rgb(30, 30, 30)'),
          border: themeColor('--border', 'rgb(210, 210, 210)'),
          onPrimary: themeColor('--primary-foreground', 'rgb(255, 255, 255)'),
        };
        colors.current = palette;
        instance = new maplibre.Map({
          container: container.current,
          style: STYLE_URL,
          center: [center.lng, center.lat],
          zoom: 13,
          attributionControl: { compact: true },
          locale: MAP_LOCALE,
          dragRotate: false,
          pitchWithRotate: false,
          touchPitch: false,
        });
        instance.touchZoomRotate.disableRotation();
        // Phones zoom with two fingers; the buttons would sit under the search bar.
        if (window.matchMedia('(min-width: 1024px)').matches) instance.addControl(new maplibre.NavigationControl({ showCompass: false }), 'top-right');
        instance.on('load', () => {
          if (cancelled || !instance) return;
          instance.addImage('tag', tagImage(), { sdf: true, pixelRatio: 2, stretchX: [[14, 34]], stretchY: [[14, 18]], content: [9, 5, 39, 27] });
          instance.addSource('radius', { type: 'geojson', data: EMPTY });
          instance.addLayer({ id: 'radius-fill', type: 'fill', source: 'radius', paint: { 'fill-color': palette.primary, 'fill-opacity': 0.06 } });
          instance.addLayer({ id: 'radius-line', type: 'line', source: 'radius', paint: { 'line-color': palette.primary, 'line-width': 1.5, 'line-dasharray': [2, 1.5] } });
          instance.addSource('pins', { type: 'geojson', data: EMPTY, cluster: true, clusterRadius: 30, clusterMaxZoom: 14 });
          instance.addLayer({
            id: 'clusters',
            type: 'circle',
            source: 'pins',
            filter: ['has', 'point_count'],
            paint: {
              'circle-color': palette.primary,
              'circle-radius': ['step', ['get', 'point_count'], 16, 10, 20, 50, 25],
              'circle-stroke-width': 3,
              'circle-stroke-color': palette.card,
            },
          });
          instance.addLayer({
            id: 'cluster-count',
            type: 'symbol',
            source: 'pins',
            filter: ['has', 'point_count'],
            layout: { 'text-field': ['get', 'point_count_abbreviated'], 'text-font': MAP_FONT_BOLD, 'text-size': 13, 'text-allow-overlap': true },
            paint: { 'text-color': palette.onPrimary },
          });
          // Crowded tags give way by rank (sort key); hover and selection always draw.
          const tag = (id: string, fill: string, text: string, filter: unknown[], overlap: boolean) =>
            instance!.addLayer({
              id,
              type: 'symbol',
              source: 'pins',
              filter: filter as never,
              layout: {
                'icon-image': 'tag',
                'icon-text-fit': 'both',
                'icon-text-fit-padding': [2, 6, 2, 6],
                'icon-allow-overlap': overlap,
                'text-allow-overlap': overlap,
                'text-field': ['get', 'label'],
                'text-font': MAP_FONT_BOLD,
                'text-size': 13,
                'symbol-sort-key': ['get', 'rank'],
              },
              paint: { 'icon-color': fill, 'icon-halo-color': palette.border, 'icon-halo-width': 1, 'text-color': text },
            });
          tag('pins', palette.card, palette.foreground, ['!', ['has', 'point_count']], false);
          const nothing = ['all', ['!', ['has', 'point_count']], ['==', ['get', 'id'], '']];
          tag('pin-hover', palette.primary, palette.onPrimary, nothing, true);
          tag('pin-selected', palette.ember, palette.onPrimary, nothing, true);

          const pick = (event: MapLayerMouseEvent) => {
            const id = event.features?.[0]?.properties?.id;
            if (typeof id === 'string') callbacks.current.onSelect(id);
          };
          for (const layer of ['pins', 'pin-hover', 'pin-selected']) {
            instance.on('click', layer, pick);
            instance.on('mouseenter', layer, () => (instance!.getCanvas().style.cursor = 'pointer'));
            instance.on('mouseleave', layer, () => (instance!.getCanvas().style.cursor = ''));
          }
          instance.on('click', 'clusters', async (event) => {
            const feature = event.features?.[0];
            const clusterId = feature?.properties?.cluster_id;
            if (feature?.geometry.type !== 'Point' || clusterId == null) return;
            const zoom = await instance!.getSource<GeoJSONSource>('pins')!.getClusterExpansionZoom(clusterId);
            instance!.easeTo({ center: feature.geometry.coordinates as [number, number], zoom: zoom + 0.5 });
          });
          instance.on('mouseenter', 'clusters', () => (instance!.getCanvas().style.cursor = 'pointer'));
          instance.on('mouseleave', 'clusters', () => (instance!.getCanvas().style.cursor = ''));
          instance.on('click', (event) => {
            const hit = instance!.queryRenderedFeatures(event.point, { layers: ['pins', 'pin-hover', 'pin-selected', 'clusters'] });
            if (hit.length === 0) callbacks.current.onSelect(null);
          });
          // Only the visitor's own moves count: framing a new search is not a reason to search again.
          instance.on('moveend', (event) => {
            if (!('originalEvent' in event) || !event.originalEvent) return;
            const middle = instance!.getCenter();
            const bounds = instance!.getBounds();
            const corner = bounds.getNorthEast();
            callbacks.current.onMoved({
              center: { lat: middle.lat, lng: middle.lng },
              radius: radiusForView({ lat: middle.lat, lng: middle.lng }, { lat: corner.lat, lng: corner.lng }),
            });
          });
          container.current?.querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show');
          map.current = instance;
          setReady(true);
        });
        instance.on('error', (event) => {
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
    // The map is built once; later centers arrive through fitKey.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Pins.
  useEffect(() => {
    if (!ready) return;
    map.current?.getSource<GeoJSONSource>('pins')?.setData(toFeatures(pins));
  }, [ready, pins]);

  // Hover and selection draw the same tag on top, in their colors.
  useEffect(() => {
    if (!ready || !map.current) return;
    map.current.setFilter('pin-hover', ['all', ['!', ['has', 'point_count']], ['==', ['get', 'id'], hoveredId ?? '']]);
    map.current.setFilter('pin-selected', ['all', ['!', ['has', 'point_count']], ['==', ['get', 'id'], selectedId ?? '']]);
  }, [ready, hoveredId, selectedId]);

  // A pin chosen in the list comes into view.
  useEffect(() => {
    const instance = map.current;
    if (!ready || !instance || !selectedId || centered.current === selectedId) return;
    const chosen = pins.find((item) => item.id === selectedId);
    if (!chosen) return;
    // Once per selection: new pins (hours arriving) must not pull a map the visitor has moved since.
    centered.current = selectedId;
    const point = instance.project([chosen.lng, chosen.lat]);
    const canvas = instance.getCanvas();
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    const inside = point.x > padding.left && point.x < width - padding.right && point.y > padding.top && point.y < height - padding.bottom;
    if (!inside) instance.easeTo({ center: [chosen.lng, chosen.lat], padding, duration: 300 });
    // Only a new selection moves the map, not new padding.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, selectedId, pins]);

  useEffect(() => {
    if (!selectedId) centered.current = null;
  }, [selectedId]);

  // The searched circle, the visitor's point, and framing each new search.
  useEffect(() => {
    const instance = map.current;
    if (!ready || !instance) return;
    instance.getSource<GeoJSONSource>('radius')?.setData(circleFeature(center, radiusKm));
    const ring = circleRing({ lat: center.lat, lng: center.lng, radiusMeters: radiusKm * 1000 });
    const lngs = ring.map(([lng]) => lng);
    const lats = ring.map(([, lat]) => lat);
    instance.fitBounds(
      [
        [Math.min(...lngs), Math.min(...lats)],
        [Math.max(...lngs), Math.max(...lats)],
      ],
      { padding, maxZoom: 16, duration: 0 },
    );
    // Framing follows a new search only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, fitKey]);

  useEffect(() => {
    if (!ready) return;
    userMarker.current?.remove();
    userMarker.current = null;
    if (!user) return;
    let cancelled = false;
    loadMapLibre().then((maplibre) => {
      if (cancelled || !map.current) return;
      const palette = colors.current;
      userMarker.current = new maplibre.Marker({ element: roundPin('address', palette?.primary ?? 'rgb(32, 70, 50)', palette?.card ?? 'rgb(255, 255, 255)') })
        .setLngLat([user.lng, user.lat])
        .addTo(map.current);
    });
    return () => {
      cancelled = true;
    };
  }, [ready, user]);

  return (
    <div className={cn('relative overflow-hidden bg-muted', className)}>
      {/* maplibre-gl.css makes the container position: relative, so it is sized, not positioned. */}
      <div ref={container} className="h-full w-full" />
      {!ready && !failed ? <p className="absolute inset-0 grid place-items-center text-sm text-muted-foreground">Cargando mapa…</p> : null}
      {failed ? (
        <p className="absolute inset-0 grid place-items-center px-4 text-center text-sm text-muted-foreground">No pudimos cargar el mapa. Probá recargar la página.</p>
      ) : null}
    </div>
  );
}
