'use client';

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { cn } from '@/lib/utils';

export type SheetSnap = 'peek' | 'half' | 'full';

const ORDER: SheetSnap[] = ['peek', 'half', 'full'];
/** Share of the sheet a half-open sheet shows. */
const HALF = 0.5;
/** Pointer travel under which a press on the handle is a tap. */
const TAP_PX = 6;

/**
 * The list on phones and tablets: a sheet over the bottom of the map, like the
 * map apps. It rests at three heights: `peek` (its header: the count, or the
 * chosen place), `half` and `full`. Drag its header, or tap it to go up a step
 * (from full, back to half). From lg up it is a plain column beside the map.
 * `onHeight` reports how much of the map it covers, so the map keeps the
 * search circle clear of it.
 */
export function MapSheet({
  snap,
  onSnap,
  header,
  children,
  onHeight,
  className,
}: {
  snap: SheetSnap;
  onSnap: (snap: SheetSnap) => void;
  header: ReactNode;
  children: ReactNode;
  onHeight?: (pixels: number) => void;
  className?: string;
}) {
  const sheet = useRef<HTMLDivElement>(null);
  const head = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<{ sheet: number; head: number } | null>(null);
  // The gesture itself lives in a ref (pointerup must see the last move even before it renders); state only paints it.
  const gesture = useRef<{ startY: number; offset: number; moved: number } | null>(null);
  const [drag, setDrag] = useState<{ startY: number; offset: number; moved: number } | null>(null);

  useEffect(() => {
    const measure = () => {
      if (sheet.current && head.current) setSize({ sheet: sheet.current.offsetHeight, head: head.current.offsetHeight });
    };
    measure();
    const observer = new ResizeObserver(measure);
    if (sheet.current) observer.observe(sheet.current);
    if (head.current) observer.observe(head.current);
    return () => observer.disconnect();
  }, []);

  const visible = (which: SheetSnap) => {
    if (!size) return 0;
    if (which === 'full') return size.sheet;
    if (which === 'half') return Math.max(size.head, Math.round(size.sheet * HALF));
    return size.head;
  };

  const shown = size ? (drag ? Math.min(size.sheet, Math.max(size.head, visible(snap) - drag.offset)) : visible(snap)) : null;

  useEffect(() => {
    if (shown != null && !drag) onHeight?.(shown);
  }, [shown, drag, onHeight]);

  function release() {
    const drag = gesture.current;
    gesture.current = null;
    setDrag(null);
    if (!drag || !size) return;
    if (drag.moved < TAP_PX) {
      onSnap(snap === 'full' ? 'half' : ORDER[ORDER.indexOf(snap) + 1]);
      return;
    }
    const now = Math.min(size.sheet, Math.max(size.head, visible(snap) - drag.offset));
    // The nearest rest height, nudged one step in the direction of a clear swipe.
    let best = ORDER.reduce((a, b) => (Math.abs(visible(a) - now) <= Math.abs(visible(b) - now) ? a : b));
    if (best === snap && Math.abs(drag.offset) > 40) best = ORDER[Math.min(2, Math.max(0, ORDER.indexOf(snap) + (drag.offset < 0 ? 1 : -1)))];
    onSnap(best);
  }

  // Before the first measurement the sheet rests showing about its header.
  const style = { '--sheet-y': shown == null ? 'calc(100% - 7.5rem)' : `${(size?.sheet ?? 0) - shown}px` } as CSSProperties;

  return (
    <div
      ref={sheet}
      style={style}
      className={cn(
        'flex flex-col rounded-t-2xl border-t border-border bg-background shadow-[0_-4px_16px_rgb(0_0_0/0.12)]',
        'translate-y-(--sheet-y) lg:translate-y-0 lg:rounded-none lg:border-0 lg:bg-transparent lg:shadow-none',
        drag ? '' : 'transition-transform duration-300 ease-out',
        className,
      )}
    >
      <div
        ref={head}
        className="shrink-0 touch-none select-none lg:touch-auto lg:select-auto"
        onPointerDown={(event) => {
          if (window.matchMedia('(min-width: 1024px)').matches) return;
          if ((event.target as HTMLElement).closest('a,input,select,button')) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          gesture.current = { startY: event.clientY, offset: 0, moved: 0 };
          setDrag(gesture.current);
        }}
        onPointerMove={(event) => {
          const current = gesture.current;
          if (!current) return;
          const offset = event.clientY - current.startY;
          gesture.current = { ...current, offset, moved: Math.max(current.moved, Math.abs(offset)) };
          setDrag(gesture.current);
        }}
        onPointerUp={release}
        onPointerCancel={() => {
          gesture.current = null;
          setDrag(null);
        }}
      >
        <div className="flex justify-center pt-2 pb-1 lg:hidden" aria-hidden="true">
          <span className="h-1.5 w-10 rounded-full bg-border" />
        </div>
        {header}
      </div>
      <div className={cn('min-h-0 flex-1 overscroll-contain px-3 pb-4 lg:px-0', snap === 'peek' ? 'overflow-hidden lg:overflow-y-auto' : 'overflow-y-auto')}>{children}</div>
    </div>
  );
}
