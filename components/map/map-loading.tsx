/** The size of a list's map in its page. */
export const MAP_HEIGHT = 'h-[max(24rem,68dvh)] lg:h-[min(40rem,calc(100dvh-var(--header-h)-6rem))]';

/** The room of a list's map while its code arrives, so nothing under it moves. */
export function MapLoading() {
  return (
    <div>
      <p className={`grid place-items-center rounded-2xl border border-border bg-muted text-sm text-muted-foreground ${MAP_HEIGHT}`}>Cargando mapa…</p>
      <p className="mt-2 text-xs text-muted-foreground">Mapa © OpenStreetMap.</p>
    </div>
  );
}
