'use client';

import { ChevronDown } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { count as formatCount } from '@/lib/format';
import { cn } from '@/lib/utils';

export interface MultiOption {
  value: string;
  label: string;
  /** How many items of the list have it, shown beside the label. */
  count?: number;
}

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

function summary(selected: readonly string[], options: MultiOption[], allLabel: string): string {
  if (selected.length === 0) return allLabel;
  const labels = options.filter((option) => selected.includes(option.value)).map((option) => option.label);
  return labels.join(', ');
}

/**
 * Several choices of one filter folded into one row, like a select: closed it
 * says what is picked ("Cervezas, Vinos"), open it lists every option as a
 * checkbox. It replaces rows of pills that took half the filter panel.
 * Built on <details> and real checkboxes, so it opens and submits with
 * JavaScript off; with it, a click outside or Escape closes the list.
 */
export function MultiSelect({ label, allLabel, options, id, name, defaultValue = [], applyOnClose = false, value, onChange, floating = false, className }: Props) {
  const controlled = value !== undefined;
  const [own, setOwn] = useState<readonly string[]>(defaultValue);
  const selected = controlled ? value : own;
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const detailsRef = useRef<HTMLDetailsElement>(null);
  const initial = useRef(defaultValue.join(','));

  useEffect(() => setMounted(true), []);

  // A click or a tap outside closes the list, as a select would.
  useEffect(() => {
    if (!open) return;
    const away = (event: PointerEvent) => {
      if (detailsRef.current && !rootRef.current?.contains(event.target as Node)) detailsRef.current.open = false;
    };
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [open]);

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
    // The sidebar applies the choice once the list closes, and only when it changed.
    if (!isOpen && applyOnClose && selected.join(',') !== initial.current) detailsRef.current?.closest('form')?.requestSubmit();
  };

  const text = summary(selected, options, allLabel);
  return (
    <div ref={rootRef} className={cn('space-y-1.5', className)} data-apply={applyOnClose ? 'on-close' : undefined}>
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
          className="flex h-10 w-full cursor-pointer list-none items-center gap-2 rounded-lg border border-input bg-card px-3 text-sm transition-colors select-none hover:border-primary/40 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none group-open/multi:border-ring [&::-webkit-details-marker]:hidden"
        >
          <span id={`${id}-value`} className={cn('min-w-0 flex-1 truncate', selected.length === 0 && 'text-muted-foreground')}>
            {text}
          </span>
          {selected.length > 1 ? (
            <span className="tabular shrink-0 rounded-full bg-primary px-2 py-0.5 text-xs font-semibold text-primary-foreground" aria-hidden="true">
              {selected.length}
            </span>
          ) : null}
          <ChevronDown className="size-4 shrink-0 text-muted-foreground transition-transform duration-200 group-open/multi:rotate-180" aria-hidden="true" />
        </summary>
        <div
          className={cn(
            'mt-1 overflow-hidden rounded-lg border border-border bg-popover text-popover-foreground',
            floating ? 'absolute inset-x-0 top-full z-30 min-w-60 shadow-lg' : 'shadow-sm',
          )}
        >
          <div role="group" aria-labelledby={`${id}-label`} className="max-h-72 overflow-y-auto p-1">
            {options.map((option) => (
              <label key={option.value} className="flex min-h-10 cursor-pointer items-center gap-3 rounded-md px-2 text-sm hover:bg-muted has-checked:font-semibold">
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
                {allLabel}
              </button>
              <button
                type="button"
                onClick={close}
                className="h-10 rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-primary/90 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
              >
                {applyOnClose ? 'Aplicar' : 'Listo'}
              </button>
            </div>
          ) : null}
        </div>
      </details>
    </div>
  );
}
