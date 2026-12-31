'use client';

import { SlidersHorizontal } from 'lucide-react';
import { usePathname, useSearchParams } from 'next/navigation';
import { useEffect, useState, type MouseEvent, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { isPageChange } from '@/lib/navigation';
import { cn } from '@/lib/utils';
import { useOverlayBack } from '@/lib/use-overlay-back';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';

/**
 * The filter form of a list the server draws. By default a bottom sheet for phones, for pages that
 * show the filters in a sidebar on large screens; `side="right"` is a drawer at every width, for
 * pages whose filters live only here.
 * Applying the form only changes the query string, so the page keeps this component mounted:
 * the sheet closes on submit, whenever the URL changes (a chip removed) and with Back, which stays on the page.
 */
export function FilterSheet({
  active,
  children,
  side = 'bottom',
  description = 'Qué plato, precio, zona y opciones.',
}: {
  active: number;
  children: ReactNode;
  side?: 'bottom' | 'right';
  description?: string;
}) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const query = useSearchParams().toString();
  useEffect(() => setOpen(false), [pathname, query]);
  useOverlayBack(open, () => setOpen(false));

  // A link to where we are ("Limpiar filtros" with none applied) has nothing to load: it closes the sheet, as "Ver resultados" does.
  const onClickCapture = (event: MouseEvent) => {
    const link = event.target instanceof Element ? event.target.closest('a') : null;
    if (!link || isPageChange(window.location.href, link.href)) return;
    event.preventDefault();
    setOpen(false);
  };

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button variant="outline" className={cn(side === 'bottom' && 'lg:hidden')}>
          <SlidersHorizontal aria-hidden="true" />
          Filtros{active > 0 ? ` (${active})` : ''}
        </Button>
      </SheetTrigger>
      <SheetContent
        side={side}
        className={side === 'bottom' ? 'max-h-[85dvh] overflow-y-auto rounded-t-2xl' : 'overflow-y-auto overscroll-contain data-[side=right]:w-[min(24rem,88vw)]'}
      >
        <SheetHeader>
          <SheetTitle>Filtros</SheetTitle>
          <SheetDescription>{description}</SheetDescription>
        </SheetHeader>
        <div className="px-4" onSubmitCapture={() => setOpen(false)} onClickCapture={onClickCapture}>
          {children}
        </div>
      </SheetContent>
    </Sheet>
  );
}
