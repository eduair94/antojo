'use client';

import { ChevronDown } from 'lucide-react';
import { Children, useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { cn } from '@/lib/utils';

// useLayoutEffect warns on the server; the measurement only matters in the browser.
const useIsoLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

type Container = 'ul' | 'div' | 'nav';

/**
 * A row of pills that wraps instead of scrolling sideways (no horizontal
 * scroll anywhere on the site). Folded, it shows `rows` lines and a "+N"
 * button that unfolds the rest: at the end of the line when there is one,
 * under the lines when there are more. Unfolded, the pills take the whole
 * width and "Menos" follows the last one; in a row with a maximum height
 * (`openClassName`) it stays at the foot while the pills scroll.
 *
 * The fold is CSS from the first paint (no jump on load); the browser then
 * counts the hidden pills, makes them `inert` so the keyboard skips them, and
 * drops the button when everything fits. Without JavaScript the row is shown
 * whole (`.collapsible-row` rule under <noscript> in the root layout).
 *
 * Pass the pills as children: `<li>` for `as="ul"`, links or buttons otherwise.
 */
export function CollapsibleRow({
  as: Tag = 'ul',
  children,
  label,
  role,
  rows = 1,
  itemHeight = '2.5rem',
  closeOnSelect = false,
  openClassName,
  className,
  listClassName,
}: {
  as?: Container;
  children: ReactNode;
  /** Accessible name of the row (also names what the button unfolds). */
  label: string;
  role?: 'group';
  /** Lines shown while folded. */
  rows?: number;
  /** Height of one pill (`h-10` = 2.5rem, `h-8` = 2rem). */
  itemHeight?: string;
  /** Fold again after a pill is chosen (jump links in a sticky bar). */
  closeOnSelect?: boolean;
  /** Maximum height and scroll of the unfolded row, for a sticky bar ("max-h-[45dvh] overflow-y-auto"). */
  openClassName?: string;
  className?: string;
  listClassName?: string;
}) {
  const listId = useId();
  const items = Children.count(children);
  const listRef = useRef<HTMLElement>(null);
  const [open, setOpen] = useState(false);
  // null until measured: the button stays (folded rows are the common case) so nothing moves on load.
  const [hidden, setHidden] = useState<number | null>(null);

  const measure = useCallback(() => {
    const list = listRef.current;
    if (!list) return;
    const pills = Array.from(list.children) as HTMLElement[];
    if (open) {
      for (const pill of pills) pill.inert = false;
      return;
    }
    // The list is the items' offsetParent (relative): an item starting below the fold is hidden.
    const fold = list.clientHeight;
    let count = 0;
    for (const pill of pills) {
      const out = pill.offsetTop >= fold;
      pill.inert = out;
      if (out) count += 1;
    }
    setHidden(count);
  }, [open]);

  useIsoLayoutEffect(() => {
    measure();
    const list = listRef.current;
    if (!list || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(list);
    return () => observer.disconnect();
    // Items added below the fold leave the folded row the same size, so the observer alone would miss them.
  }, [measure, items]);

  const showButton = open || hidden === null || hidden > 0;
  // Pills have a 3px focus ring: the 0.25rem padding (p-1) keeps it inside the clipped box.
  const style: CSSProperties | undefined = open ? undefined : { maxHeight: `calc(${rows} * ${itemHeight} + ${(rows - 1) * 0.5 + 0.5}rem)` };

  return (
    <div className={className}>
      <div
        className={cn(
          'flex gap-2',
          open || rows > 1 ? 'flex-wrap' : 'items-start',
          // The box that scrolls needs room for the focus ring of the pills at its edges.
          open && openClassName && cn('-m-1 p-1', openClassName),
        )}
      >
        <Tag
          ref={listRef as never}
          id={listId}
          aria-label={label}
          role={role}
          style={style}
          onClick={
            closeOnSelect
              ? (event: React.MouseEvent) => {
                  if ((event.target as HTMLElement).closest('a,button')) setOpen(false);
                }
              : undefined
          }
          // Unfolded, the pills wrap in the outer row (`contents`), so they use its whole width and the button comes after the last.
          className={cn(
            'collapsible-row',
            open ? 'contents' : 'relative -m-1 flex min-w-0 flex-1 flex-wrap gap-2 overflow-hidden p-1',
            !open && rows > 1 && 'basis-full',
            listClassName,
          )}
        >
          {children}
        </Tag>
        {showButton ? (
          <button
            type="button"
            aria-expanded={open}
            aria-controls={listId}
            onClick={() => setOpen((value) => !value)}
            style={{ height: itemHeight }}
            className={cn(
              'collapsible-row-toggle inline-flex shrink-0 items-center justify-center gap-1 rounded-full border border-border bg-card px-3 text-sm font-medium whitespace-nowrap text-card-foreground transition-colors hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none',
              open && openClassName && 'sticky bottom-0 basis-full',
            )}
          >
            {/* The visible word starts the accessible name (WCAG 2.5.3); the rest says what it unfolds. */}
            {open ? 'Menos' : hidden ? `+${hidden}` : 'Más'}
            <span className="sr-only"> {label.toLowerCase()}</span>
            <ChevronDown className={cn('size-4 transition-transform', open && 'rotate-180')} aria-hidden="true" />
          </button>
        ) : null}
      </div>
    </div>
  );
}
