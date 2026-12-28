'use client';

import { BellRing, X } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { FOLLOWS_PATH } from '@/lib/follow/ids';
import type { FollowBookView } from '@/lib/follow/view';
import { onFollowNews, type FollowNews } from './follow-notice-bus';
import { useFollowBook, useFollowing } from './follow-store';
import { useFollow } from './use-follow';
import { restOffers } from './visit-store';

const SHOWN_MS = 9_000;

/** How the account will hear of it, as things are now. */
function how({ mail, email, devices, paused }: FollowBookView): string {
  if (paused) return 'Tenés los avisos en pausa.';
  if (mail && email) return devices ? 'Te avisamos por correo y con una notificación, una vez por día como máximo.' : 'Te avisamos por correo, una vez por día como máximo.';
  return devices ? 'Te avisamos con una notificación, una vez por día como máximo.' : 'Falta elegir cómo avisarte.';
}

function Offer({ id, name, close }: { id: string; name: string; close: () => void }) {
  const { busy, toggle } = useFollow(id, 'favorite');
  return (
    <>
      <p className="min-w-0 flex-1 leading-snug">
        ¿Te avisamos si cambia <strong className="font-semibold">{name}</strong>?
      </p>
      <Button onClick={toggle} disabled={busy}>
        Avisarme
      </Button>
      <Button
        variant="ghost"
        size="icon"
        aria-label="No, gracias"
        onClick={() => {
          restOffers();
          close();
        }}
      >
        <X aria-hidden="true" />
      </Button>
    </>
  );
}

/**
 * One short notice at the bottom of the page: what a tap on "Seguir" did, or the
 * offer to follow what a heart just saved. It leaves by itself, takes no focus
 * and blocks nothing; on a phone it stands on the tab bar and leaves with it.
 */
export function FollowNotice() {
  const [news, setNews] = useState<FollowNews | null>(null);
  const book = useFollowBook();
  const offered = useFollowing(news?.type === 'offer' ? news.id : '');
  useEffect(() => onFollowNews(setNews), []);
  useEffect(() => {
    if (!news) return;
    const timer = setTimeout(() => setNews(null), SHOWN_MS);
    return () => clearTimeout(timer);
  }, [news]);

  const close = () => setNews(null);
  const shown = news && !(news.type === 'offer' && offered) ? news : null;
  const followed = shown?.type === 'followed' ? book?.follows.find(({ id }) => id === shown.id) : undefined;
  return (
    <div data-site-chrome="bottom" className="pointer-events-none fixed inset-x-0 bottom-0 z-30 px-3 pb-[calc(4.25rem+env(safe-area-inset-bottom))] md:pb-5">
      <div role="status" className="mx-auto max-w-md" data-clarity-mask="true">
        {shown ? (
          <div className="pointer-events-auto flex items-center gap-2 rounded-2xl border border-border bg-card py-2 pr-2 pl-4 text-sm shadow-lg">
            {shown.type === 'offer' ? (
              <Offer id={shown.id} name={shown.name} close={close} />
            ) : (
              <>
                {shown.type === 'followed' ? <BellRing className="size-5 shrink-0 text-ember" aria-hidden="true" /> : null}
                <p className="min-w-0 flex-1 leading-snug">
                  {shown.type === 'error' ? (
                    shown.text
                  ) : shown.type === 'left' ? (
                    'Listo, ya no lo seguís.'
                  ) : (
                    <>
                      <strong className="font-semibold">Seguís {followed?.name ?? 'esto'}.</strong> {book ? how(book) : null}
                    </>
                  )}
                </p>
                {shown.type === 'followed' ? (
                  <Button variant="outline" asChild>
                    <Link href={`${FOLLOWS_PATH}#como`} onClick={close}>
                      Cambiar
                    </Link>
                  </Button>
                ) : null}
                <Button variant="ghost" size="icon" aria-label="Cerrar" onClick={close}>
                  <X aria-hidden="true" />
                </Button>
              </>
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
}
