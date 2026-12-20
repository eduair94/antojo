'use client';

import { Menu } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { AddressButton } from '@/components/address/address-button';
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
      <SheetContent
        side="right"
        className="w-72"
        onCloseAutoFocus={() => {
          const run = afterClose.current;
          afterClose.current = null;
          if (run) setTimeout(run, 0);
        }}
      >
        <SheetHeader>
          <SheetTitle className="font-display text-2xl text-primary">{SITE.name}</SheetTitle>
          <SheetDescription>{SITE.tagline}</SheetDescription>
        </SheetHeader>
        {/*
          The address manager is a dialog of its own. It opens once the sheet has closed and
          focus is back on the menu button, so closing the dialog returns focus there.
        */}
        <div className="px-4">
          <AddressButton
            variant="bar"
            className="h-11 rounded-lg border border-border bg-card px-3"
            openVia={(openDialog) => {
              afterClose.current = openDialog;
              setOpen(false);
            }}
          />
        </div>
        <nav aria-label="Principal" className="px-4">
          <ul className="flex flex-col">
            {NAV.map((item) => {
              const current = isCurrent(pathname, item.href);
              return (
                <li key={item.href}>
                  <SheetClose asChild>
                    <Link
                      href={item.href}
                      aria-current={current ? 'page' : undefined}
                      className={cn('block rounded-md px-3 py-3 text-base font-medium hover:bg-muted', current && 'bg-muted text-primary')}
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
          className="mt-auto border-t border-border px-4 pt-4"
          openVia={(openForm) => {
            afterClose.current = openForm;
            setOpen(false);
          }}
        />
        <section aria-label="Tu cuenta" className="border-t border-border p-4">
          <AccountPanel />
        </section>
      </SheetContent>
    </Sheet>
  );
}
