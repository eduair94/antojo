'use client';

import { LayoutGrid, List, MapPinned } from 'lucide-react';
import { useSyncExternalStore } from 'react';
import { track } from '@/lib/analytics';
import { cn } from '@/lib/utils';
import { DEFAULT_VIEW, VIEW_EVENT, VIEW_LABELS, VIEW_STORAGE_KEY, parseViewMode, type ViewMode } from '@/lib/view-mode';

function subscribe(onChange: () => void) {
  // Another tab's choice arrives as a storage event: mirror it here too.
  const onStorage = (event: StorageEvent) => {
    if (event.key !== VIEW_STORAGE_KEY) return;
    document.documentElement.dataset.view = parseViewMode(event.newValue);
    onChange();
  };
  window.addEventListener(VIEW_EVENT, onChange);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(VIEW_EVENT, onChange);
    window.removeEventListener('storage', onStorage);
  };
}

const current = (): ViewMode => parseViewMode(document.documentElement.dataset.view);
const server = (): ViewMode => DEFAULT_VIEW;

/** The site's view of place lists (see `lib/view-mode.ts`), and the setter every toggle shares. */
export function useViewMode(): [ViewMode, (mode: ViewMode) => void] {
  const mode = useSyncExternalStore(subscribe, current, server);
  const set = (next: ViewMode) => {
    document.documentElement.dataset.view = next;
    try {
      localStorage.setItem(VIEW_STORAGE_KEY, next);
    } catch {
      // Storage refused (privacy mode): the choice lasts for this page.
    }
    window.dispatchEvent(new Event(VIEW_EVENT));
  };
  return [mode, set];
}

const ICONS = { tarjetas: LayoutGrid, lista: List, mapa: MapPinned } as const;

/**
 * "Tarjetas | Lista": switches every list of places on the site at once and
 * remembers it. Words from `sm`, icons with an accessible name on phones.
 * `context` says where it was used, for analytics.
 * `map`: this list can also be seen as a map, a third button. That one belongs
 * to the list and its link, not to the site: a map is heavy, and nobody who
 * used it once asked for one on every page.
 */
export function ViewToggle({ context, map, className }: { context: string; map?: { on: boolean; onChange: (on: boolean) => void }; className?: string }) {
  const [mode, setMode] = useViewMode();
  const shown = map?.on ? 'mapa' : mode;
  const choose = (next: ViewMode | 'mapa') => {
    if (next === shown) return;
    if (next !== 'mapa' && next !== mode) setMode(next);
    if (map && (next === 'mapa') !== map.on) map.onChange(next === 'mapa');
    track({ name: 'view_mode', params: { mode: next, context } });
  };
  const options = [...(Object.keys(VIEW_LABELS) as ViewMode[]), ...(map ? (['mapa'] as const) : [])];
  return (
    <div role="group" aria-label="Vista de la lista" className={cn('inline-flex shrink-0 rounded-lg border border-border bg-background p-0.5', className)}>
      {options.map((key) => {
        const Icon = ICONS[key];
        const on = key === shown;
        return (
          <button
            key={key}
            type="button"
            aria-pressed={on}
            onClick={() => choose(key)}
            className={cn(
              'inline-flex h-10 min-w-10 items-center justify-center gap-1.5 rounded-md px-2.5 text-sm font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
              on ? 'bg-secondary text-secondary-foreground shadow-xs' : 'text-muted-foreground hover:bg-muted hover:text-foreground',
            )}
          >
            <Icon className="size-4" aria-hidden="true" />
            <span className="sr-only sm:not-sr-only">{key === 'mapa' ? 'Mapa' : VIEW_LABELS[key]}</span>
          </button>
        );
      })}
    </div>
  );
}
