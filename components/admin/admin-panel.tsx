'use client';

import { RefreshCw } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { accountFetch } from '@/components/auth/account-fetch';
import { bootAuth, signOut, useAuth } from '@/components/auth/auth-store';
import { SignInForm } from '@/components/auth/sign-in-form';
import { Notice } from '@/components/layout/page-header';
import { Button } from '@/components/ui/button';
import type { AdminReport } from '@/lib/admin/report';
import { ago } from '@/lib/admin/view';
import { AdminReportView } from './admin-report';

type Load = { status: 'loading' } | { status: 'ready'; report: AdminReport; at: number; error?: string } | { status: 'failed'; error: string; forbidden: boolean };

const OFFLINE = 'No pudimos conectarnos. Probá de nuevo en un rato.';
/** The server keeps each report for a minute. */
const REFRESH_MS = 5 * 60_000;

type Answer = { report: AdminReport } | { error: string; forbidden: boolean };

/** Null when the account changed while the answer was on its way. */
async function ask(): Promise<Answer | null> {
  try {
    const asked = await accountFetch('/api/admin/progreso');
    if (!asked) return { error: 'Ingresá de nuevo a tu cuenta.', forbidden: false };
    const body = (await asked.response.json()) as AdminReport & { error?: string };
    if (!asked.current()) return null;
    return asked.response.ok ? { report: body } : { error: body.error ?? OFFLINE, forbidden: asked.response.status === 403 };
  } catch {
    return { error: OFFLINE, forbidden: false };
  }
}

/** /admin: signs the owner in, asks for the numbers and asks again every five minutes while the page is in view. */
export function AdminPanel() {
  const auth = useAuth();
  const uid = auth.status === 'signed-in' ? auth.user.uid : null;
  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const [busy, setBusy] = useState(false);

  useEffect(() => bootAuth(), []);

  const refresh = useCallback(async () => {
    setBusy(true);
    const answer = await ask();
    setBusy(false);
    if (!answer) return;
    setLoad((before) => {
      if ('report' in answer) return { status: 'ready', report: answer.report, at: Date.now() };
      // Numbers from a moment ago say more than an error alone.
      return before.status === 'ready' && !answer.forbidden ? { ...before, error: answer.error } : { status: 'failed', ...answer };
    });
  }, []);

  useEffect(() => {
    if (!uid) return;
    setLoad({ status: 'loading' });
    void refresh();
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') void refresh();
    }, REFRESH_MS);
    return () => clearInterval(timer);
  }, [uid, refresh]);

  if (auth.status === 'unknown') return <Notice>Cargando…</Notice>;
  if (!uid) {
    return (
      <div className="max-w-sm space-y-4 rounded-2xl border border-border bg-card p-5">
        <p className="text-muted-foreground">Ingresá con la cuenta de administración.</p>
        <SignInForm />
      </div>
    );
  }
  if (load.status === 'loading') return <Notice>Leyendo los números…</Notice>;
  if (load.status === 'failed') {
    return (
      <div className="space-y-4">
        <Notice>{load.error}</Notice>
        {load.forbidden ? (
          <Button variant="outline" onClick={() => void signOut()}>
            Entrar con otra cuenta
          </Button>
        ) : (
          <Button variant="outline" onClick={() => void refresh()} disabled={busy}>
            Probar de nuevo
          </Button>
        )}
      </div>
    );
  }
  return (
    <>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <p role="status" className="text-sm text-muted-foreground">
          {load.error ? `${load.error} Lo que ves es de ${ago(load.report.progress.generatedAt, Date.now())}.` : `Números de ${ago(load.report.progress.generatedAt, load.at)}.`}
        </p>
        <Button variant="outline" onClick={() => void refresh()} disabled={busy}>
          <RefreshCw aria-hidden="true" className={busy ? 'animate-spin' : undefined} />
          Actualizar
        </Button>
      </div>
      <AdminReportView report={load.report} now={load.at} />
    </>
  );
}
