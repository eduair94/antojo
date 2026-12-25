'use client';

import { CircleUserRound, LoaderCircle, LogIn, LogOut } from 'lucide-react';
import { useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';
import { bootAuth, signIn, signOut, useAuth, type AccountUser } from './auth-store';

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
            {auth.user.email ? <p className="truncate text-sm text-muted-foreground">{auth.user.email}</p> : null}
          </div>
        </div>
        <p className="text-sm text-muted-foreground" role="status">
          {auth.syncError || auth.favoritesError
            ? 'No pudimos guardar tus direcciones y favoritos en tu cuenta. Siguen en este dispositivo.'
            : 'Tus direcciones y favoritos se guardan en tu cuenta.'}
        </p>
        <Button variant="outline" className="w-full" onClick={() => void signOut()}>
          <LogOut aria-hidden="true" />
          Cerrar sesión
        </Button>
        {/* A button of its own: a second tap on the one above must not confirm the loss. */}
        {auth.unsaved ? (
          <div role="alert" className="space-y-2 text-sm">
            <p className="font-medium text-destructive">Hay favoritos que no llegaron a tu cuenta. Si cerrás sesión ahora se pierden: probá de nuevo cuando tengas conexión.</p>
            <Button variant="destructive" className="w-full" onClick={() => void signOut({ discard: true })}>
              Cerrar sesión y perderlos
            </Button>
          </div>
        ) : null}
      </div>
    );
  }

  const working = auth.status === 'working';
  return (
    <div className="space-y-2">
      <p className="text-sm text-muted-foreground">Ingresá para tener tus direcciones y favoritos en todos tus dispositivos.</p>
      <Button className="w-full" onClick={() => void signIn()} disabled={working}>
        {working ? <LoaderCircle className="animate-spin" aria-hidden="true" /> : <LogIn aria-hidden="true" />}
        Ingresar con Google
      </Button>
      <p role="status" className="text-sm text-destructive empty:hidden">
        {auth.status === 'signed-out' && auth.error ? auth.error : ''}
      </p>
    </div>
  );
}

/** Header control: the account picture once signed in, "Ingresar" before. */
export function AccountMenu({ className }: { className?: string }) {
  const auth = useAuth();
  const signedIn = auth.status === 'signed-in';

  return (
    <Popover>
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
