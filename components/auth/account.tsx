'use client';

import { Bell, CircleUserRound, ListOrdered, LogOut } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';
import { FOLLOWS_PATH } from '@/lib/follow/ids';
import { OWN_TOPS_PATH } from '@/lib/own-tops';
import { waysIn } from '@/lib/sign-in';
import { bootAuth, signOut, useAuth, type AccountUser } from './auth-store';
import { SignInForm } from './sign-in-form';

/** Restores a previous session after the page loads (renders nothing). */
export function AuthBoot() {
  useEffect(() => bootAuth(), []);
  return null;
}

function Avatar({ user, className }: { user: AccountUser; className?: string }) {
  if (user.photo) {
    // Google profile pictures: small, already sized; no optimization needed.
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={user.photo} alt="" referrerPolicy="no-referrer" className={cn('size-8 rounded-full object-cover', className)} />;
  }
  return <CircleUserRound className={cn('size-8 text-muted-foreground', className)} aria-hidden="true" />;
}

/** Sign-in or the signed-in account, as a block: used in the account popover, the phone menu and the address dialog. */
export function AccountPanel() {
  const auth = useAuth();

  if (auth.status === 'signed-in') {
    return (
      <div className="space-y-3">
        <div className="flex items-center gap-3">
          <Avatar user={auth.user} className="size-10" />
          <div className="min-w-0">
            <p className="truncate font-semibold">{auth.user.name ?? 'Tu cuenta'}</p>
            {auth.user.email ? (
              <p className="truncate text-sm text-muted-foreground" data-clarity-mask="true">
                {auth.user.email}
              </p>
            ) : null}
          </div>
        </div>
        <p className="text-sm text-muted-foreground" role="status">
          {auth.syncError || auth.listsError
            ? 'No pudimos guardar lo último en tu cuenta. Sigue en este dispositivo.'
            : ['Tus direcciones, tarjetas, favoritos y tops se guardan en tu cuenta.', waysIn(auth.user.providers)].filter(Boolean).join(' ')}
        </p>
        <Button variant="outline" className="w-full" asChild>
          <Link href={FOLLOWS_PATH}>
            <Bell aria-hidden="true" />
            Lo que seguís
          </Link>
        </Button>
        <Button variant="outline" className="w-full" asChild>
          <Link href={OWN_TOPS_PATH}>
            <ListOrdered aria-hidden="true" />
            Mis tops
          </Link>
        </Button>
        <Button variant="ghost" className="w-full" onClick={() => void signOut()}>
          <LogOut aria-hidden="true" />
          Cerrar sesión
        </Button>
        {/* A button of its own: a second tap on the one above must not confirm the loss. */}
        {auth.unsaved ? (
          <div role="alert" className="space-y-2 text-sm">
            <p className="font-medium text-destructive">
              Hay cosas guardadas que no llegaron a tu cuenta. Si cerrás sesión ahora se pierden: probá de nuevo cuando tengas conexión.
            </p>
            <Button variant="destructive" className="w-full" onClick={() => void signOut({ discard: true })}>
              Cerrar sesión y perderlos
            </Button>
          </div>
        ) : null}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">Ingresá para tener tus direcciones, tarjetas, favoritos y tops en todos tus dispositivos.</p>
      <SignInForm />
    </div>
  );
}

/** Header control: the account picture once signed in, "Ingresar" before. */
export function AccountMenu({ className }: { className?: string }) {
  const auth = useAuth();
  const signedIn = auth.status === 'signed-in';
  // The header stays through a page change: a link inside closes the panel.
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [pathname]);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size={signedIn ? 'icon' : 'default'} className={className} aria-label={signedIn ? 'Tu cuenta' : undefined}>
          {signedIn ? (
            <Avatar user={auth.user} />
          ) : (
            <>
              <CircleUserRound aria-hidden="true" />
              Ingresar
            </>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-72">
        <AccountPanel />
      </PopoverContent>
    </Popover>
  );
}
