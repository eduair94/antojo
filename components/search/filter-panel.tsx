'use client';

import { SlidersHorizontal } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { count } from '@/lib/format';
import { useOverlayBack } from '@/lib/use-overlay-back';

/**
 * The "Filtros" button of a list filtered in the browser, and the panel it
 * opens: the page keeps a single line of controls and the list starts right
 * below it. Each choice applies at once to the list behind; the button at the
 * foot says how many are left and closes the panel, as Back does.
 */
export function FilterPanel({
  active,
  total,
  clear,
  noun = 'La lista',
  children,
}: {
  active: number;
  /** How many pass the filters now. */
  total: number;
  clear: () => void;
  /** What changes behind it. */
  noun?: 'La lista' | 'El mapa';
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  useOverlayBack(open, () => setOpen(false));

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button variant="outline">
          <SlidersHorizontal aria-hidden="true" />
          Filtros
          {active > 0 ? <span className="rounded-full bg-primary px-2 py-0.5 text-xs text-primary-foreground">{active}</span> : null}
        </Button>
      </SheetTrigger>
      <SheetContent
        side="right"
        className="gap-0 data-[side=right]:w-full sm:data-[side=right]:w-3/4"
        onOpenAutoFocus={(event) => {
          // On a phone, a text box that opens with the focus brings the keyboard over the filters.
          event.preventDefault();
          if (event.currentTarget instanceof HTMLElement) event.currentTarget.focus();
        }}
      >
        <SheetHeader className="border-b border-border">
          <SheetTitle>Filtros</SheetTitle>
          <SheetDescription>{noun} cambia mientras elegís.</SheetDescription>
        </SheetHeader>
        <div className="min-h-0 flex-1 space-y-6 overflow-y-auto overscroll-contain p-4">{children}</div>
        <div className="flex gap-2 border-t border-border p-4">
          <Button variant="ember" className="flex-1" onClick={() => setOpen(false)}>
            Ver resultados ({count(total)})
          </Button>
          <Button variant="ghost" onClick={clear} disabled={active === 0}>
            Limpiar
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
