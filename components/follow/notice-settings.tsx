'use client';

import { useEffect, useState } from 'react';
import { SectionHeading } from '@/components/layout/page-header';
import { Toggle } from '@/components/search/form-fields';
import { Button } from '@/components/ui/button';
import { track } from '@/lib/analytics';
import type { FollowBookView } from '@/lib/follow/view';
import { deleteFollows, setNotices, type Answer } from './follow-store';
import { pushIsOn, pushSupport, turnOffPush, turnOnPush, type PushSupport } from './push';

/** Why this browser gives no notices, and what to do about it. */
const NO_PUSH: Record<Exclude<PushSupport, 'yes'>, string> = {
  'home-screen': 'En iPhone y iPad llegan sólo si agregás Antojo a la pantalla de inicio: tocá Compartir, «Agregar a inicio», y abrilo desde ahí.',
  blocked: 'Este navegador tiene bloqueadas las notificaciones de Antojo. Permitilas en la configuración del sitio y volvé a esta página.',
  no: 'Este navegador no recibe notificaciones.',
};

/** "Cómo te avisamos": the emails, the notices of this browser, a pause and the way out. */
export function NoticeSettings({ book }: { book: FollowBookView }) {
  const [push, setPush] = useState<{ support: PushSupport; on: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<{ text: string; error: boolean } | null>(null);
  const [leaving, setLeaving] = useState(false);
  const empty = book.follows.length === 0;

  // The browser is asked again when the account's count of browsers changes.
  const look = async () => setPush({ support: pushSupport(), on: (await pushIsOn()) && book.devices > 0 });
  useEffect(() => {
    void look();
  }, [book.devices]);
  // The notice after "Seguir" links here, and the page is filled after it loads.
  useEffect(() => {
    if (window.location.hash === '#como') document.getElementById('como')?.scrollIntoView();
  }, []);

  const run = async (work: () => Promise<Answer | null>, done: string) => {
    if (busy) return;
    setBusy(true);
    const answer = await work();
    setBusy(false);
    setSaid(answer && !answer.ok ? { text: answer.error, error: true } : { text: done, error: false });
    if (!answer || answer.ok) return true;
  };

  const mail = async (on: boolean) => {
    if (await run(() => setNotices({ mail: on }), on ? 'Listo: te escribimos cuando algo cambie.' : 'Listo: no te escribimos más.')) {
      track({ name: 'follow_channel', params: { channel: 'mail', action: on ? 'on' : 'off' } });
    }
  };
  const browser = async (on: boolean) => {
    const done = await run(
      () => (on ? turnOnPush(book.pushKey) : turnOffPush()),
      on ? 'Listo: las novedades llegan a este dispositivo.' : 'Listo: este dispositivo no recibe más avisos.',
    );
    if (done) track({ name: 'follow_channel', params: { channel: 'push', action: on ? 'on' : 'off' } });
    await look();
  };
  const pause = async (on: boolean) => {
    if (await run(() => setNotices({ paused: on }), on ? 'En pausa: no te avisamos hasta que vuelvas.' : 'Listo: volvemos a avisarte.')) {
      track({ name: 'follow_channel', params: { channel: 'all', action: on ? 'off' : 'on' } });
    }
  };
  const leave = async () => {
    await run(async () => {
      await turnOffPush();
      return deleteFollows();
    }, 'Listo: borramos lo que seguías, tu correo y tus dispositivos de nuestros avisos.');
    setLeaving(false);
  };

  if (empty) {
    // With nothing followed there is nothing to be told, and our server holds nothing of the account.
    return said ? (
      <p role="status" className="text-sm text-muted-foreground">
        {said.text}
      </p>
    ) : null;
  }
  return (
    <section aria-labelledby="como">
      <SectionHeading id="como" title="Cómo te avisamos" lede="Un aviso por día como máximo, y sólo si algo cambió." />
      <div className="max-w-xl divide-y divide-border rounded-2xl border border-border bg-card px-4">
        <div className="py-2">
          {book.email ? (
            <Toggle id="aviso-correo" label="Por correo" checked={book.mail} onCheckedChange={(on) => void mail(on)} />
          ) : (
            <p className="py-2 text-sm">Tu cuenta no tiene un correo confirmado: los avisos llegan sólo como notificación.</p>
          )}
          {book.email ? (
            <p className="pb-1 text-sm break-words text-muted-foreground" data-clarity-mask="true">
              {book.email}
            </p>
          ) : null}
        </div>
        <div className="py-2">
          {push === null || push.support === 'yes' ? (
            <Toggle id="aviso-push" label="Con una notificación en este dispositivo" checked={push?.on ?? false} onCheckedChange={(on) => void browser(on)} />
          ) : (
            <>
              <p className="pt-2 text-sm font-medium">Con una notificación en este dispositivo</p>
              <p className="pb-1 text-sm text-muted-foreground">{NO_PUSH[push.support]}</p>
            </>
          )}
        </div>
        <div className="py-2">
          <Toggle id="aviso-pausa" label="Pausar todo" hint="Lo que seguís queda guardado." checked={book.paused} onCheckedChange={(on) => void pause(on)} />
        </div>
      </div>
      <p role="status" className={said?.error ? 'mt-3 min-h-5 text-sm text-destructive' : 'mt-3 min-h-5 text-sm text-muted-foreground'}>
        {said?.text}
      </p>
      {leaving ? (
        <div className="mt-2 max-w-xl space-y-3 rounded-2xl border border-border bg-card p-4 text-sm">
          <p>Dejás de seguir todo y borramos tu correo y tus dispositivos de los avisos. Tu cuenta y tus favoritos quedan.</p>
          <div className="flex flex-wrap gap-2">
            <Button variant="destructive" disabled={busy} onClick={() => void leave()}>
              Dejar de seguir todo
            </Button>
            <Button variant="ghost" onClick={() => setLeaving(false)}>
              Cancelar
            </Button>
          </div>
        </div>
      ) : (
        <Button variant="ghost" className="-ml-2.5 text-muted-foreground" onClick={() => setLeaving(true)}>
          Dejar de seguir todo
        </Button>
      )}
    </section>
  );
}
