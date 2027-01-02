'use client';

import type { GeoJSONSource, Map as MapLibreMap, MapGeoJSONFeature, Marker, Point } from 'maplibre-gl';
import { useEffect, useRef, useState } from 'react';
import { circleRing } from '@/lib/delivery';
import { price } from '@/lib/format';
import { paddingWithin, pinLabel, pinsFrame, radiusForView, type Bounds, type MapPin, type Radius } from '@/lib/map';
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

/** A pin of any map. `tag` and `rank` when it says something else than its price: with crowded tags the lowest rank stays. */
export type CanvasPin = Pick<MapPin, 'id' | 'lat' | 'lng' | 'price' | 'hasMenu'> & { tag?: string; rank?: number };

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

function toFeatures(pins: readonly CanvasPin[]) {
  return {
    type: 'FeatureCollection' as const,
    features: pins.map((item) => ({
      type: 'Feature' as const,
      // Crowded tags give way by `rank`: the cheapest, or a place with a menu before one without.
      properties: { id: item.id, label: item.tag ?? pinLabel(item, price), rank: item.rank ?? item.price ?? (item.hasMenu ? 0 : 1) },
      geometry: { type: 'Point' as const, coordinates: [item.lng, item.lat] },
    })),
  };
}

function circleFeature(center: LatLng, radiusKm: number) {
  const ring = circleRing({ lat: center.lat, lng: center.lng, radiusMeters: radiusKm * 1000 });
  return { type: 'FeatureCollection' as const, features: [{ type: 'Feature' as const, properties: {}, geometry: { type: 'Polygon' as const, coordinates: [ring] } }] };
}

/** Closer than this every place has its own pin. */
const CLUSTER_MAX_ZOOM = 14;
/** Pins this near on screen share a group, in pixels. */
const CLUSTER_RADIUS = 30;
/** What answers a tap, the top one first. */
const TAPPABLE = ['pin-selected', 'pin-hover', 'pins', 'pin-dots', 'clusters'];
/** A finger is wider than a dot: a tap this close to one counts. */
const TAP_MARGIN = 12;
/** With fewer of the pins than this in view, a map nobody moved frames them again. */
const ENOUGH_IN_VIEW = 0.6;

/** What is drawn at a point of the map or, with nothing right there, the nearest thing a finger could have meant. */
function tapped(map: MapLibreMap, point: Point): MapGeoJSONFeature[] {
  const exact = map.queryRenderedFeatures(point, { layers: TAPPABLE });
  if (exact.length > 0) return exact;
  const around = map.queryRenderedFeatures(
    [
      [point.x - TAP_MARGIN, point.y - TAP_MARGIN],
      [point.x + TAP_MARGIN, point.y + TAP_MARGIN],
    ],
    { layers: TAPPABLE },
  );
  const away = ({ geometry }: MapGeoJSONFeature) => (geometry.type === 'Point' ? map.project(geometry.coordinates as [number, number]).dist(point) : Infinity);
  return around.sort((a, b) => away(a) - away(b));
}

/**
 * The map of /mapa, of the lists seen as a map (results-map.tsx) and of
 * /descuentos-con-tarjeta: one
 * OpenStreetMap base (OpenFreeMap), every pin with its
 * price, nearby pins grouped with a count (tap to zoom in), the searched
 * circle and the visitor's point. A price that does not fit leaves a dot, so
 * the place still shows. It reports pin taps and, after the visitor
 * moves or zooms it, the view to search again; it never searches by itself.
 * `fitKey` changes when a new search arrives: the map then frames its circle
 * or, without one (`radiusKm` null), `area` or else the pins. `onBounds` says
 * what part of the map is in view, after every move.
 * `padding` keeps the circle clear of what covers the map (the phone sheet).
 * `inPage`: part of a page that scrolls, so one finger moves the page and two
 * the map. When it changes the map has another size: it frames itself again,
 * unless the visitor had moved it.
 */
export function MapCanvas({
  pins,
  center,
  radiusKm,
  area,
  user,
  selectedId,
  hoveredId,
  fitKey,
  padding,
  inPage = false,
  onSelect,
  onMoved,
  onBounds,
  className,
}: {
  pins: readonly CanvasPin[];
  center: LatLng;
  radiusKm: number | null;
  area?: Bounds | null;
  user: LatLng | null;
  selectedId: string | null;
  hoveredId: string | null;
  fitKey: string;
  padding: { top: number; bottom: number; left: number; right: number };
  inPage?: boolean;
  onSelect: (id: string | null) => void;
  onMoved?: (view: MapView) => void;
  onBounds?: (bounds: Bounds) => void;
  className?: string;
}) {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<MapLibreMap | null>(null);
  const userMarker = useRef<Marker | null>(null);
  const colors = useRef<Colors | null>(null);
  const centered = useRef<string | null>(null);
  /** The visitor moved the map since it was last framed: their view stays. */
  const moved = useRef(false);
  const latest = useRef({ onSelect, onMoved, onBounds, selectedId });
  latest.current = { onSelect, onMoved, onBounds, selectedId };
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
          cooperativeGestures: inPage,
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
          instance.addSource('pins', { type: 'geojson', data: EMPTY, cluster: true, clusterRadius: CLUSTER_RADIUS, clusterMaxZoom: CLUSTER_MAX_ZOOM });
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
          // Under the tags: seen only where a price did not fit.
          instance.addLayer({
            id: 'pin-dots',
            type: 'circle',
            source: 'pins',
            filter: ['!', ['has', 'point_count']],
            paint: { 'circle-color': palette.primary, 'circle-radius': 5, 'circle-stroke-width': 2, 'circle-stroke-color': palette.card },
          });
          tag('pins', palette.card, palette.foreground, ['!', ['has', 'point_count']], false);
          const nothing = ['all', ['!', ['has', 'point_count']], ['==', ['get', 'id'], '']];
          tag('pin-hover', palette.primary, palette.onPrimary, nothing, true);
          tag('pin-selected', palette.ember, palette.onPrimary, nothing, true);

          for (const layer of TAPPABLE) {
            instance.on('mouseenter', layer, () => (instance!.getCanvas().style.cursor = 'pointer'));
            instance.on('mouseleave', layer, () => (instance!.getCanvas().style.cursor = ''));
          }
          instance.on('click', async (event) => {
            const hits = tapped(instance!, event.point);
            const ids = [...new Set(hits.flatMap(({ properties }) => (typeof properties.id === 'string' ? [properties.id] : [])))];
            if (ids.length > 0) {
              // Places at one point (a food court) lie under each other: each tap goes on to the next.
              const next = ids[(ids.indexOf(latest.current.selectedId ?? '') + 1) % ids.length];
              latest.current.onSelect(next);
              return;
            }
            const cluster = hits[0];
            if (cluster?.geometry.type !== 'Point') return latest.current.onSelect(null);
            const zoom = await instance!.getSource<GeoJSONSource>('pins')!.getClusterExpansionZoom(cluster.properties.cluster_id);
            // A tap on a group is a move of the visitor's: with its event, the new view offers to search there.
            instance!.easeTo({ center: cluster.geometry.coordinates as [number, number], zoom: zoom + 0.5 }, { originalEvent: event.originalEvent });
          });
          const report = () => {
            const bounds = instance!.getBounds();
            latest.current.onBounds?.({ west: bounds.getWest(), south: bounds.getSouth(), east: bounds.getEast(), north: bounds.getNorth() });
          };
          report();
          instance.on('moveend', report);
          // Only the visitor's own moves count: framing a new search is not a reason to search again.
          instance.on('moveend', (event) => {
            if (!('originalEvent' in event) || !event.originalEvent) return;
            moved.current = true;
            const middle = instance!.getCenter();
            const bounds = instance!.getBounds();
            const corner = bounds.getNorthEast();
            latest.current.onMoved?.({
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

  /** Frames what was searched: its circle or, without one, the pins and the visitor's point. */
  const frame = () => {
    const instance = map.current;
    if (!instance) return;
    const around = radiusKm == null ? null : circleRing({ lat: center.lat, lng: center.lng, radiusMeters: radiusKm * 1000 }).map(([lng, lat]) => ({ lat, lng }));
    const box = around ? pinsFrame(around) : (area ?? pinsFrame([...pins, ...(user ? [user] : [])]));
    if (!box) return;
    instance.fitBounds([box.west, box.south, box.east, box.north], { padding: paddingWithin(padding, instance.getCanvas().clientHeight), maxZoom: 16, duration: 0 });
  };

  // Pins.
  useEffect(() => {
    const instance = map.current;
    if (!ready || !instance) return;
    instance.getSource<GeoJSONSource>('pins')?.setData(toFeatures(pins));
    if (radiusKm != null || pins.length === 0) return;
    // A filter keeps the view, unless what is left is mostly out of it.
    const bounds = instance.getBounds();
    const inView = pins.filter((item) => bounds.contains([item.lng, item.lat])).length;
    if (inView === 0 || (!moved.current && inView < pins.length * ENOUGH_IN_VIEW)) frame();
    // Framing reads the rest as it is when the pins change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, pins]);

  // From the page to the whole screen and back.
  const wasInPage = useRef(inPage);
  useEffect(() => {
    const instance = map.current;
    if (!ready || !instance) return;
    if (inPage) instance.cooperativeGestures.enable();
    else instance.cooperativeGestures.disable();
    if (wasInPage.current === inPage) return;
    wasInPage.current = inPage;
    instance.resize();
    if (!moved.current) frame();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, inPage]);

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
    const { top, bottom, left, right } = paddingWithin(padding, height);
    const inside = point.x > left && point.x < width - right && point.y > top && point.y < height - bottom;
    // Chosen in the list while its pin is inside a group: closer, until it stands alone.
    const alone = instance.queryRenderedFeatures({ layers: ['pin-dots'], filter: ['==', ['get', 'id'], chosen.id] }).length > 0;
    if (inside && alone) return;
    // Out of view nothing is drawn, so its neighbours say whether it is in a group (they group by whole zooms: up to twice the radius on screen).
    const grouped =
      inside ||
      pins.some((pin) => {
        if (pin.id === chosen.id) return false;
        const other = instance.project([pin.lng, pin.lat]);
        return Math.hypot(other.x - point.x, other.y - point.y) < CLUSTER_RADIUS * 2;
      });
    instance.easeTo({
      center: [chosen.lng, chosen.lat],
      // Not `padding`: the map would keep it, and the next framing would add its own.
      offset: [(left - right) / 2, (top - bottom) / 2],
      ...(grouped ? { zoom: Math.max(instance.getZoom(), CLUSTER_MAX_ZOOM + 1) } : {}),
      duration: 300,
    });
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
    instance.getSource<GeoJSONSource>('radius')?.setData(radiusKm == null ? EMPTY : circleFeature(center, radiusKm));
    moved.current = false;
    frame();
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
