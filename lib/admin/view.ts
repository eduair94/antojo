import { KINDS } from '../places';
import type { AdminProgress, GroupCoverage, WatchReport } from './report';

/**
 * What /admin says about the numbers of the report. Pure.
 */

/** The sources the watcher looks at (its `reglas.mjs`), in the order they matter. */
export const SOURCE_NAMES: Record<string, string> = {
  servidor: 'Servidor de casa',
  sitio: 'Sitio antojate.uy',
  catalogo: 'API del catálogo',
  lugares: 'Lugares nuevos (Google Maps)',
  'google-maps': 'Control de locales cerrados',
  cartas: 'Búsqueda de cartas propias',
  instagram: 'Lecturas de Instagram',
  'pedidosya-corridas': 'PedidosYa: corridas',
  'pedidosya-lecturas': 'PedidosYa: páginas leídas',
  'pedidosya-menus': 'PedidosYa: menús',
  'pedidosya-bloqueo': 'PedidosYa: verificación humana',
  'pedidosya-sitemap': 'PedidosYa: lista de locales',
  tops: 'Tops',
  videos: 'Videos de creadores',
  taxonomia: 'Clasificación de platos',
  telefonos: 'Teléfonos',
  copia: 'Copia de seguridad',
};

/** It looks every 20 minutes: past this, what it saw is no longer news. */
export const STALE_MIN = 70;

export type Level = 'ok' | 'problem' | 'unknown';
export interface Health {
  level: Level;
  title: string;
}

export const minutesSince = (iso: string, now: number): number => Math.max(0, Math.round((now - Date.parse(iso)) / 60_000));

/** "hace 4 min", "hace 3 h", "hace 2 días". */
export function ago(iso: string, now: number): string {
  const minutes = minutesSince(iso, now);
  if (minutes < 1) return 'recién';
  if (minutes < 90) return `hace ${minutes} min`;
  const hours = Math.round(minutes / 60);
  return hours < 48 ? `hace ${hours} h` : `hace ${Math.round(hours / 24)} días`;
}

export function health(watch: WatchReport | null, now: number): Health {
  if (!watch) return { level: 'unknown', title: 'El control de las fuentes todavía no reportó' };
  if (minutesSince(watch.at, now) > STALE_MIN) return { level: 'problem', title: `El control de las fuentes no reporta desde ${ago(watch.at, now)}` };
  const broken = watch.open.length;
  if (broken) return { level: 'problem', title: broken === 1 ? 'Hay 1 problema abierto' : `Hay ${broken} problemas abiertos` };
  const unread = watch.unread.length;
  if (unread) return { level: 'unknown', title: `Sin problemas abiertos, pero ${unread === 1 ? '1 fuente no se pudo' : `${unread} fuentes no se pudieron`} leer` };
  return { level: 'ok', title: 'Todas las fuentes andan bien' };
}

export interface SourceRow {
  source: string;
  name: string;
  level: Level;
  text: string;
}

/** Problems first; a look that is too old says nothing about any source. */
export function sourceRows(watch: WatchReport | null, now: number): SourceRow[] {
  if (!watch) return [];
  const stale = minutesSince(watch.at, now) > STALE_MIN;
  const open = new Map(watch.open.map((incident) => [incident.source, incident]));
  const known = new Set([...Object.keys(SOURCE_NAMES), ...open.keys()]);
  const rows = [...known].map((source): SourceRow => {
    const name = SOURCE_NAMES[source] ?? source;
    const incident = open.get(source);
    if (incident) {
      const since = Number.isNaN(Date.parse(incident.since)) ? '' : ` (${ago(incident.since, now)})`;
      const repairs = incident.repairs ? ` Reparaciones intentadas: ${incident.repairs}.` : '';
      return { source, name, level: 'problem', text: `${incident.text}${since}.${repairs}` };
    }
    if (watch.muted.includes(source)) return { source, name, level: 'unknown', text: 'Pausado a propósito' };
    if (stale || watch.unread.includes(source)) return { source, name, level: 'unknown', text: 'Sin datos en el último control' };
    return { source, name, level: 'ok', text: 'Bien' };
  });
  const order: Level[] = ['problem', 'unknown', 'ok'];
  return rows.sort((a, b) => order.indexOf(a.level) - order.indexOf(b.level));
}

export function share(part: number, whole: number): string {
  if (!whole) return '0 %';
  const percent = (part / whole) * 100;
  return `${percent > 0 && percent < 10 ? percent.toFixed(1).replace('.', ',') : Math.round(percent)} %`;
}

/** Below this many places a department of the report is a misspelled address, not a department. */
const MIN_DEPARTMENT = 50;

export function departmentRows(groups: GroupCoverage[]): GroupCoverage[] {
  const [named, rest] = [groups.filter((group) => group.name && group.open >= MIN_DEPARTMENT), groups.filter((group) => !group.name || group.open < MIN_DEPARTMENT)];
  if (!rest.length) return named;
  const add = (key: 'open' | 'withMenu' | 'withPrices' | 'researched') => rest.reduce((sum, group) => sum + group[key], 0);
  return [...named, { name: 'Sin departamento claro', open: add('open'), withMenu: add('withMenu'), withPrices: add('withPrices'), researched: add('researched') }];
}

/** A kind the catalog has and the site does not know yet keeps its own name: `kindInfo` would call it a restaurant. */
export const kindRows = (groups: GroupCoverage[]): GroupCoverage[] =>
  groups.map((group) => ({ ...group, name: KINDS.find(({ kind }) => kind === group.name)?.label ?? (group.name || 'Sin tipo') }));

/** What changed since the kept row of about a week ago, or the oldest one; null with a single day. */
export function gained({ history }: Pick<AdminProgress, 'history'>, key: 'open' | 'withMenu'): { value: number; days: number } | null {
  const last = history.at(-1);
  const before = history.length > 1 ? history[Math.max(0, history.length - 8)] : undefined;
  if (!last || !before) return null;
  return { value: last[key] - before[key], days: Math.round((Date.parse(last.day) - Date.parse(before.day)) / 86_400_000) };
}

/** "28/12". */
export const dayLabel = (day: string): string => `${Number(day.slice(8, 10))}/${Number(day.slice(5, 7))}`;
