'use client';

import { ChevronDown, Search } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { count as formatCount } from '@/lib/format';
import { isOutsidePress, matchingOptions, multiSummary, type MultiOption } from '@/lib/multi-select';
import { cn } from '@/lib/utils';

interface Props {
  /** Visible name of the filter ("Tipo de bebida"). */
  label: string;
  /** What the closed control says when nothing is ticked ("Todas"). */
  allLabel: string;
  options: MultiOption[];
  /** Unique per page: the form is rendered twice (sidebar and phone sheet). */
  id: string;
  /** Form mode: the boxes are sent as `name=value` (several with the same name), so a GET form works without JavaScript. */
  name?: string;
  /** Form mode: values ticked when the page loaded. */
  defaultValue?: readonly string[];
  /** Form mode in a form that applies itself (the sidebar): send the form when the list closes, not on every box. */
  applyOnClose?: boolean;
  /** Controlled mode (a list filtered in the browser): every tick applies at once. */
  value?: readonly string[];
  onChange?: (values: string[]) => void;
  /** Open over the content below instead of pushing it down (not inside a scrolling panel, which would clip it). */
  floating?: boolean;
  className?: string;
}

/** Lists longer than this get a box to narrow the options by typing. */
const SEARCHABLE_FROM = 10;

/**
 * The list to open again once the page comes back: closing one list to open
 * another applies the first (the sidebar), and the page that answers renders
 * a fresh form, so the second would otherwise close under the visitor's hand.
 */
let reopenAfterApply: string | null = null;

/**
 * Several choices of one filter folded into one row, like a select: closed it
 * says what is picked ("Cervezas y 1 más"), open it lists every option as a
 * checkbox (with a box to narrow long lists). It replaces rows of pills that
 * took half the filter panel. Built on <details> and real checkboxes, so it
 * opens and submits with JavaScript off; with it, Escape closes the list.
 * A press outside closes it only where that means something: a list floating
 * over the content, or one whose closing applies the choice (the sidebar).
 * In a panel with its own button the list is a section of the page: it stays
 * open until its own row or "Listo" folds it, so scrolling past it on a
 * phone does not make the panel jump.
 */
export function MultiSelect({ label, allLabel, options, id, name, defaultValue = [], applyOnClose = false, value, onChange, floating = false, className }: Props) {
  const controlled = value !== undefined;
  const [own, setOwn] = useState<readonly string[]>(defaultValue);
  const selected = controlled ? value : own;
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [query, setQuery] = useState('');
  const rootRef = useRef<HTMLDivElement>(null);
  const detailsRef = useRef<HTMLDetailsElement>(null);
  const initial = useRef(defaultValue.join(','));

  useEffect(() => {
    setMounted(true);
    if (reopenAfterApply === id && detailsRef.current) {
      reopenAfterApply = null;
      detailsRef.current.open = true;
    }
  }, [id]);

  const changed = () => applyOnClose && selected.join(',') !== initial.current;
  const closesOutside = floating || applyOnClose;

  useEffect(() => {
    if (!open || !closesOutside) return;
    const away = (event: PointerEvent) => {
      if (!isOutsidePress(event)) return;
      const target = event.target as Element;
      if (!detailsRef.current || rootRef.current?.contains(target)) return;
      // Going to another list: open it again once this choice is applied.
      const other = target.closest<HTMLElement>('[data-multi-select]');
      if (other && changed()) reopenAfterApply = other.dataset.multiSelect ?? null;
      detailsRef.current.open = false;
    };
    document.addEventListener('pointerdown', away);
    document.addEventListener('pointerup', away);
    return () => {
      document.removeEventListener('pointerdown', away);
      document.removeEventListener('pointerup', away);
    };
  });

  const set = (next: string[]) => {
    if (!controlled) setOwn(next);
    onChange?.(next);
  };
  const toggle = (option: string) => set(selected.includes(option) ? selected.filter((item) => item !== option) : [...selected, option]);
  const close = () => {
    if (detailsRef.current) detailsRef.current.open = false;
  };

  const onToggle = () => {
    const isOpen = Boolean(detailsRef.current?.open);
    setOpen(isOpen);
    if (!isOpen) setQuery('');
    // The sidebar applies the choice once the list closes, and only when it changed.
    if (!isOpen && changed()) detailsRef.current?.closest('form')?.requestSubmit();
  };

  const searchable = mounted && options.length > SEARCHABLE_FROM;
  const shown = matchingOptions(options, query);
  const pending = changed();

  return (
    <div ref={rootRef} className={cn('space-y-1.5', className)} data-apply={applyOnClose ? 'on-close' : undefined} data-multi-select={id}>
      <p id={`${id}-label`} className="text-sm font-medium">
        {label}
      </p>
      <details
        ref={detailsRef}
        onToggle={onToggle}
        onKeyDown={(event) => {
          if (event.key !== 'Escape' || !detailsRef.current?.open) return;
          event.preventDefault();
          event.stopPropagation();
          close();
          detailsRef.current.querySelector('summary')?.focus();
        }}
        className={cn('group/multi', floating && 'relative')}
      >
        <summary
          aria-labelledby={`${id}-label ${id}-value`}
          className={cn(
            'flex h-10 w-full cursor-pointer list-none items-center gap-2 rounded-lg border bg-card px-3 text-sm transition-colors select-none hover:border-primary/40 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none group-open/multi:border-ring [&::-webkit-details-marker]:hidden',
            selected.length > 0 ? 'border-primary/60' : 'border-input',
          )}
        >
          <span id={`${id}-value`} className={cn('min-w-0 flex-1 truncate', selected.length === 0 ? 'text-muted-foreground' : 'font-medium')}>
            {multiSummary(selected, options, allLabel)}
          </span>
          <ChevronDown className="size-4 shrink-0 text-muted-foreground transition-transform duration-200 group-open/multi:rotate-180" aria-hidden="true" />
        </summary>
        <div
          className={cn(
            'mt-1 overflow-hidden rounded-lg border border-border bg-popover text-popover-foreground',
            floating ? 'absolute inset-x-0 top-full z-30 min-w-64 shadow-lg' : 'shadow-sm',
          )}
        >
          {searchable ? (
            <div className="relative border-b border-border p-1">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                // Enter here narrows the list; it must not send the whole form.
                onKeyDown={(event) => event.key === 'Enter' && event.preventDefault()}
                placeholder="Buscar…"
                aria-label={`Buscar en ${label.toLowerCase()}`}
                autoComplete="off"
                className="h-10 w-full rounded-md bg-transparent pr-2 pl-9 text-sm outline-none placeholder:text-muted-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
              />
            </div>
          ) : null}
          <div role="group" aria-labelledby={`${id}-label`} className="max-h-72 overflow-y-auto p-1">
            {options.map((option) => (
              // Filtered out options stay in the form (hidden), so a ticked one is still sent.
              <label
                key={option.value}
                hidden={!shown.includes(option)}
                className="flex min-h-10 cursor-pointer items-center gap-3 rounded-md px-2 text-sm hover:bg-muted has-checked:font-semibold"
              >
                <input
                  type="checkbox"
                  name={name}
                  value={option.value}
                  checked={selected.includes(option.value)}
                  onChange={() => toggle(option.value)}
                  className="size-4 shrink-0 accent-primary"
                />
                <span className="min-w-0 flex-1">{option.label}</span>
                {option.count != null ? <span className="tabular text-xs font-normal text-muted-foreground">{formatCount(option.count)}</span> : null}
              </label>
            ))}
            {shown.length === 0 ? <p className="px-2 py-3 text-sm text-muted-foreground">Ninguno con «{query.trim()}».</p> : null}
          </div>
          {/* Buttons need JavaScript; without it the summary closes the list and the form's own button sends it. */}
          {mounted ? (
            <div className="flex items-center justify-between gap-2 border-t border-border p-1">
              <button
                type="button"
                onClick={() => set([])}
                disabled={selected.length === 0}
                className="h-10 rounded-md px-3 text-sm font-medium text-primary hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none disabled:text-muted-foreground disabled:hover:bg-transparent"
              >
                Limpiar
              </button>
              <span className="tabular min-w-0 flex-1 truncate text-center text-xs text-muted-foreground" aria-live="polite">
                {selected.length > 0 ? `${selected.length} ${selected.length === 1 ? 'elegido' : 'elegidos'}` : ''}
              </span>
              <button
                type="button"
                onClick={close}
                className="h-10 rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-primary/90 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
              >
                {pending ? 'Aplicar' : 'Listo'}
              </button>
            </div>
          ) : null}
        </div>
      </details>
    </div>
  );
}
