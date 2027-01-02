'use client';

import { ChevronDown } from 'lucide-react';
import { Children, useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';

// useLayoutEffect warns on the server; the measurement only matters in the browser.
const useIsoLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

type Container = 'ul' | 'div' | 'nav';

/**
 * A row of pills that wraps instead of scrolling sideways (no horizontal
 * scroll anywhere on the site). Folded, it shows `rows` lines and a "+N"
 * button that unfolds the rest: right after the last pill in view when there
 * is one line, under the lines when there are more. Unfolded, the pills take the whole
 * width and "Menos" follows the last one; in a row with a maximum height
 * (`openClassName`) the pills scroll and it stays under them.
 *
 * With `overlay` the row never unfolds in place: "+N" opens the pills that did
 * not fit in a panel over the page, so nothing around it moves or grows.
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
  overlay = false,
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
  /** Show the rest in a floating panel, where the height must not change (the home banner). The pills take its text color: style them with `current`. */
  overlay?: boolean;
  /** Maximum height and scroll of the unfolded row, for a sticky bar ("max-h-[45dvh] overflow-y-auto"). */
  openClassName?: string;
  className?: string;
  listClassName?: string;
}) {
  const listId = useId();
  const listRef = useRef<HTMLElement>(null);
  const rowRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  // null until measured: the button stays (folded rows are the common case) so nothing moves on load.
  const [hidden, setHidden] = useState<number | null>(null);

  // In a panel the row itself stays folded.
  const unfolded = open && !overlay;
  const showButton = unfolded || hidden === null || hidden > 0;

  const measure = useCallback(() => {
    const list = listRef.current;
    if (!list) return;
    const pills = Array.from(list.children) as HTMLElement[];
    // Back to the whole room there is: the width set below is the answer, not the question.
    list.style.width = '';
    list.style.flex = '';
    if (unfolded) {
      for (const pill of pills) pill.inert = false;
      return;
    }
    // The list is the items' offsetParent (relative): an item starting below the fold is hidden.
    const fold = list.clientHeight;
    let count = 0;
    let end = 0;
    for (const pill of pills) {
      const out = pill.offsetTop >= fold;
      pill.inert = out;
      if (out) count += 1;
      else end = Math.max(end, pill.getBoundingClientRect().right);
    }
    // One line: the row ends with its last pill in view, so the button is one more pill and not a loose one across a gap.
    if (count > 0 && rows === 1) {
      list.style.width = `${Math.ceil(end - list.getBoundingClientRect().left + parseFloat(getComputedStyle(list).paddingRight))}px`;
      list.style.flex = '0 1 auto';
    }
    setHidden(count);
  }, [unfolded, rows]);

  useIsoLayoutEffect(() => {
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    // The room for the pills: the whole row, less the button ("+9" is narrower than "+10"). Not the list, whose width is set here.
    const observer = new ResizeObserver(measure);
    for (const element of [rowRef.current, buttonRef.current]) if (element) observer.observe(element);
    return () => observer.disconnect();
    // Pills that change below the fold (one added, one chosen) leave the row the same size, so the observer alone would miss them.
    // Nor does the button when it appears: it takes room from the pills, and the observer only knows the one that was there.
  }, [measure, children, showButton]);

  // Pills have a 3px focus ring: the 0.25rem padding (p-1) keeps it inside the clipped box.
  const style: CSSProperties | undefined = unfolded ? undefined : { maxHeight: `calc(${rows} * ${itemHeight} + ${(rows - 1) * 0.5 + 0.5}rem)` };

  const toggle = (
    <button
      ref={buttonRef}
      type="button"
      {...(overlay ? {} : { 'aria-expanded': open, 'aria-controls': listId, onClick: () => setOpen((value) => !value) })}
      style={{ height: itemHeight }}
      className={cn(
        // Digits of one width: with "+5" narrower than "+4" one more pill fitted, the count changed, it no longer fitted, and so on without end.
        'collapsible-row-toggle inline-flex shrink-0 items-center justify-center gap-1 rounded-full border border-border bg-card px-3 text-sm font-medium whitespace-nowrap text-card-foreground tabular-nums transition-colors hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none',
        unfolded && openClassName && 'basis-full',
      )}
    >
      {/* The visible word starts the accessible name (WCAG 2.5.3); the rest says what it unfolds. */}
      {unfolded ? 'Menos' : hidden ? `+${hidden}` : 'Más'}
      <span className="sr-only"> {label.charAt(0).toLowerCase() + label.slice(1)}</span>
      <ChevronDown className={cn('size-4 transition-transform', open && 'rotate-180')} aria-hidden="true" />
    </button>
  );

  return (
    <div className={className}>
      <div ref={rowRef} className={cn('flex gap-2', unfolded || rows > 1 ? 'flex-wrap' : 'items-start')}>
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
          className={cn(
            // No transition: with reduced motion every property has a 0.01 ms one (globals.css), and `measure` would read the width it just cleared.
            'collapsible-row transition-none',
            // Unfolded, the pills wrap in the outer row (`contents`): its whole width, and the button after the last one.
            // A row that scrolls inside a maximum height keeps its own box, with the button under it.
            unfolded && !openClassName ? 'contents' : 'relative -m-1 flex min-w-0 flex-1 flex-wrap gap-2 p-1',
            unfolded ? openClassName : 'overflow-hidden',
            (unfolded || rows > 1) && 'basis-full',
            listClassName,
          )}
        >
          {children}
        </Tag>
        {!showButton ? null : overlay ? (
          <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger asChild>{toggle}</PopoverTrigger>
            <PopoverContent
              aria-label={label}
              align="end"
              sideOffset={8}
              collisionPadding={16}
              className="max-h-(--radix-popover-content-available-height) w-auto max-w-[min(24rem,calc(100vw-2rem))] overflow-y-auto rounded-2xl p-3"
              onClick={(event) => {
                if ((event.target as HTMLElement).closest('a')) setOpen(false);
              }}
            >
              <Tag className="flex flex-wrap gap-2">{Children.toArray(children).slice(-(hidden ?? 0))}</Tag>
            </PopoverContent>
          </Popover>
        ) : (
          toggle
        )}
      </div>
    </div>
  );
}
