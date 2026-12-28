'use client';

import { ExternalLink, Globe, LoaderCircle, Lock, Share2 } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useId, useState } from 'react';
import { askSignIn } from '@/components/auth/ask-sign-in';
import { useAuth } from '@/components/auth/auth-store';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { MIN_SHARED_ENTRIES, shareProblem, sharedPath, TOP_TEXT, topTitle, type OwnTop } from '@/lib/own-tops';
import { SITE } from '@/lib/site';
import { sharedAddressOf, shareTop, unshareTop, type ShareOutcome } from './own-top-store';
import { ShareLink } from './share-link';

/** Under a top being edited: private, or public with its link, and the way from one to the other. */
export function ShareTop({ top }: { top: OwnTop }) {
  const auth = useAuth();
  const signedIn = auth.status === 'signed-in';
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [address, setAddress] = useState<string | null>(null);
  const { shared } = top;
  const slot = shared?.slot;

  useEffect(() => {
    if (!signedIn || slot === undefined) return setAddress(null);
    let current = true;
    void sharedAddressOf(top).then(
      (found) => current && setAddress(found),
      () => {},
    );
    return () => {
      current = false;
    };
    // The address depends on the account, the top and its slot, not on its texts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signedIn, slot, top.id]);

  const run = async (action: () => Promise<ShareOutcome>) => {
    setBusy(true);
    setError(null);
    const outcome = await action();
    setBusy(false);
    if (!outcome.ok) setError(outcome.error);
    return outcome.ok;
  };
  const start = () => {
    // Before asking for an account: what is missing would stop them after signing in.
    const problem = shareProblem(top, '');
    setError(problem);
    if (!problem) void askSignIn({ reason: 'share', onDone: () => setAsking(true) });
  };

  return (
    <section aria-labelledby="compartir" className="mt-8 rounded-2xl border border-border bg-card p-4 sm:p-5">
      <h2 id="compartir" className="flex items-center gap-2 text-lg font-bold">
        {shared ? <Globe className="size-5 text-primary" aria-hidden="true" /> : <Lock className="size-5 text-muted-foreground" aria-hidden="true" />}
        {shared ? 'Compartido' : 'Privado'}
      </h2>
      {shared ? (
        <div className="mt-1 space-y-3">
          <p className="text-sm text-muted-foreground">Lo ve quien tenga el enlace. {shared.author ? `Está firmado como «${shared.author}».` : 'Está sin firma.'}</p>
          {shared.version === top.savedAt ? null : (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-muted/60 p-3">
              <p className="text-sm font-medium">Hay cambios que todavía no se ven en el enlace.</p>
              <Button type="button" disabled={busy} onClick={() => void run(() => shareTop(top.id, shared.author))}>
                Publicar los cambios
              </Button>
            </div>
          )}
          {address ? <ShareLink url={`${SITE.url}${sharedPath(address)}`} title={topTitle(top)} from="author" /> : null}
          <div className="flex flex-wrap items-center gap-x-4">
            {address ? (
              <Link
                href={sharedPath(address)}
                className="inline-flex min-h-10 items-center gap-1.5 text-sm font-medium text-primary underline underline-offset-4 hover:decoration-2"
              >
                <ExternalLink className="size-4" aria-hidden="true" />
                Ver cómo quedó
              </Link>
            ) : null}
            <Button type="button" variant="ghost" disabled={busy} onClick={() => setAsking(true)}>
              Cambiar la firma
            </Button>
            <Button type="button" variant="ghost" disabled={busy} onClick={() => void run(() => unshareTop(top.id))}>
              Dejar de compartir
            </Button>
          </div>
        </div>
      ) : (
        <div className="mt-1 space-y-3">
          <p className="text-sm text-muted-foreground">Sólo lo ves vos. Para mandarlo, creá un enlace.</p>
          <Button type="button" variant="ember" disabled={busy} onClick={start}>
            <Share2 aria-hidden="true" />
            Compartir este top
          </Button>
        </div>
      )}
      <p role="alert" className="mt-3 text-sm font-medium text-destructive empty:hidden">
        {error ?? ''}
      </p>
      <SignDialog
        open={asking && signedIn}
        top={top}
        suggested={shared ? shared.author : auth.status === 'signed-in' ? (auth.user.name?.trim().split(/\s+/)[0] ?? '') : ''}
        onClose={() => setAsking(false)}
      />
    </section>
  );
}

/** Before a top goes public: how it is signed, and exactly what others will see. */
function SignDialog({ open, top, suggested, onClose }: { open: boolean; top: OwnTop; suggested: string; onClose: () => void }) {
  const id = useId();
  const [author, setAuthor] = useState(suggested);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (open) {
      setAuthor(suggested);
      setError(null);
    }
    // Only when it opens: a name arriving late must not overwrite what is being typed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  return (
    <Dialog open={open} onOpenChange={(next) => (next || busy ? undefined : onClose())}>
      <DialogContent className="max-h-[90dvh] gap-4 overflow-y-auto p-5 text-base" data-clarity-mask="true">
        <DialogHeader className="pr-8">
          <DialogTitle className="font-heading text-xl leading-snug">Compartir «{topTitle(top)}»</DialogTitle>
          <DialogDescription className="text-base">
            Se publican el título, tu texto, los {Math.max(top.entries.length, MIN_SHARED_ENTRIES)} puestos con sus notas y tu firma. Nada más de tu cuenta.
          </DialogDescription>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={async (event) => {
            event.preventDefault();
            setBusy(true);
            const outcome = await shareTop(top.id, author);
            setBusy(false);
            if (outcome.ok) onClose();
            else setError(outcome.error);
          }}
        >
          <div className="space-y-1.5">
            <label htmlFor={id} className="text-sm font-medium">
              Firmar como
            </label>
            <Input
              id={id}
              value={author}
              maxLength={TOP_TEXT.author}
              autoComplete="off"
              aria-describedby={`${id}-hint`}
              onChange={(event) => setAuthor(event.target.value)}
              className="h-11"
            />
            <p id={`${id}-hint`} className="text-sm text-muted-foreground">
              Esto lo ve todo el mundo. Poné un apodo si preferís, o dejalo vacío.
            </p>
          </div>
          <p role="alert" className="text-sm font-medium text-destructive empty:hidden">
            {error ?? ''}
          </p>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button type="button" variant="ghost" disabled={busy} onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" variant="ember" disabled={busy}>
              {busy ? <LoaderCircle className="animate-spin" aria-hidden="true" /> : <Globe aria-hidden="true" />}
              {top.shared ? 'Publicar' : 'Crear el enlace'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
