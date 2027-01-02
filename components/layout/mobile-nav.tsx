'use client';

import { Menu } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { AddressButton } from '@/components/address/address-button';
import { MyCardsButton } from '@/components/cards/my-cards-line';
import { AccountPanel } from '@/components/auth/account';
import { FeedbackEntries } from '@/components/feedback/feedback-entries';
import { Button } from '@/components/ui/button';
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { SITE } from '@/lib/site';
import { cn } from '@/lib/utils';
import { NAV, isCurrent } from './nav';

/**
 * Phone menu. The header lives in the layout and survives navigation, so the
 * sheet is controlled: a tapped link closes it, and so does any route change
 * (back button, a link elsewhere on the page).
 * It also holds the delivery address: on phones the address row scrolls away
 * with the page, and this is where it is changed from the middle of one.
 */
export function MobileNav() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const afterClose = useRef<(() => void) | null>(null);
  useEffect(() => setOpen(false), [pathname]);

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button variant="ghost" size="icon" aria-label="Abrir menú">
          <Menu className="size-5" />
        </Button>
      </SheetTrigger>
      {/*
        Every space here is set on purpose: the sheet's own gap and padding are turned off
        (gap-0 p-0) and each block says its own. The sheet is as tall as the visible screen
        (h-dvh follows the phone's address bar) and everything under the title scrolls, so a
        short screen never cuts off the account or the feedback entries.
      */}
      <SheetContent
        side="right"
        className="w-[min(20rem,88vw)] gap-0 p-0 data-[side=right]:h-dvh"
        onCloseAutoFocus={() => {
          const run = afterClose.current;
          afterClose.current = null;
          if (run) setTimeout(run, 0);
        }}
      >
        <SheetHeader className="shrink-0 gap-1 border-b border-border px-5 pt-4 pb-3 pr-14">
          <SheetTitle className="font-display text-2xl leading-tight text-primary">{SITE.name}</SheetTitle>
          <SheetDescription className="leading-snug">{SITE.tagline}</SheetDescription>
        </SheetHeader>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-[max(1rem,env(safe-area-inset-bottom))]">
          {/*
            The address manager is a dialog of its own. It opens once the sheet has closed and
            focus is back on the menu button, so closing the dialog returns focus there.
          */}
          <div className="px-4 pt-4">
            <AddressButton
              variant="bar"
              className="h-11 rounded-lg border border-border bg-card px-3"
              openVia={(openDialog) => {
                afterClose.current = openDialog;
                setOpen(false);
              }}
            />
            <MyCardsButton
              source="menu"
              className="mt-2 h-11 px-3"
              openVia={(openDialog) => {
                afterClose.current = openDialog;
                setOpen(false);
              }}
            />
          </div>
          <nav aria-label="Principal" className="px-2 pt-2">
            <ul className="flex flex-col">
              {NAV.map((item) => {
                const current = isCurrent(pathname, item.href);
                return (
                  <li key={item.href}>
                    <SheetClose asChild>
                      <Link
                        href={item.href}
                        aria-current={current ? 'page' : undefined}
                        className={cn('flex min-h-11 items-center rounded-md px-3 text-base font-medium hover:bg-muted', current && 'bg-muted text-primary')}
                      >
                        {item.label}
                      </Link>
                    </SheetClose>
                  </li>
                );
              })}
            </ul>
          </nav>
          {/* Like the address dialog: the form opens once the sheet has closed and focus is back on the menu button. */}
          <FeedbackEntries
            source="menu"
            tone="menu"
            className="mt-3 border-t border-border px-4 pt-3"
            openVia={(openForm) => {
              afterClose.current = openForm;
              setOpen(false);
            }}
          />
          <section aria-label="Tu cuenta" className="mt-3 border-t border-border px-4 pt-4">
            <AccountPanel />
          </section>
        </div>
      </SheetContent>
    </Sheet>
  );
}
