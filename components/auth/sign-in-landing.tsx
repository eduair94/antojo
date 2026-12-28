'use client';

import { LoaderCircle } from 'lucide-react';
import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { useNavigation } from '@/components/layout/navigation-progress';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { emailProblem, FEEDBACK_EMAIL_MAX } from '@/lib/feedback';
import { safeReturn } from '@/lib/sign-in';
import { finishSignInLink, signOut, useAuth, type LinkOutcome } from './auth-store';
import { SignInForm } from './sign-in-form';

/**
 * /ingresar: finishes the sign-in of the email's link and goes back to the page
 * that asked for it. Opened in the browser that asked, it needs nothing; in
 * another one (a phone's mail app, another device) it asks which email the link
 * went to, because the link alone could have been sent by somebody else.
 */
export function SignInLanding() {
  const auth = useAuth();
  const { navigate } = useNavigation();
  const [outcome, setOutcome] = useState<LinkOutcome | null>(null);
  const [email, setEmail] = useState('');
  const [invalid, setInvalid] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const started = useRef(false);
  const left = useRef(false);
  const id = useId();

  const finish = useCallback(async (typed?: string) => {
    setBusy(true);
    setOutcome(await finishSignInLink(typed));
    setBusy(false);
  }, []);

  useEffect(() => {
    // The code works once: StrictMode's second run must not spend it.
    if (started.current) return;
    started.current = true;
    void finish();
  }, [finish]);

  // Signed in by the link, by Google below, or already: back to where they were.
  const done = outcome !== null && outcome.status !== 'other-account' && auth.status === 'signed-in';
  useEffect(() => {
    if (!done || left.current) return;
    left.current = true;
    navigate(safeReturn(new URLSearchParams(window.location.search).get('volver')));
  }, [done, navigate]);

  if (!outcome || done || outcome.status === 'signed-in' || (busy && outcome.status !== 'needs-email')) {
    return (
      <p role="status" className="flex items-center gap-2.5 py-6 text-lg">
        <LoaderCircle className="size-5 animate-spin text-ember" aria-hidden="true" />
        {done ? 'Listo, ya entraste. Te llevamos a donde estabas…' : 'Entrando a tu cuenta…'}
      </p>
    );
  }

  if (outcome.status === 'other-account') {
    return (
      <div className="max-w-md space-y-4">
        <p>
          En este navegador ya entraste como{' '}
          <strong className="break-all" data-clarity-mask="true">
            {outcome.email}
          </strong>
          . {outcome.known ? 'El enlace es de otro correo: para usarlo, primero cerrá esa sesión.' : 'Si el enlace llegó a ese correo, no tenés que hacer nada más.'}
        </p>
        {auth.status === 'signed-in' && auth.unsaved ? (
          <p role="alert" className="font-medium text-destructive">
            Hay cosas guardadas que no llegaron a esa cuenta. Probá de nuevo cuando tengas conexión.
          </p>
        ) : null}
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => navigate(safeReturn(new URLSearchParams(window.location.search).get('volver')))}>Seguir con esta cuenta</Button>
          <Button
            variant="outline"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              const out = await signOut();
              if (out) await finish();
              setBusy(false);
            }}
          >
            Cerrar sesión y usar el enlace
          </Button>
        </div>
      </div>
    );
  }

  if (outcome.status === 'needs-email') {
    const error = invalid ?? outcome.error;
    const submit = (event: FormEvent) => {
      event.preventDefault();
      const problem = email.trim() ? emailProblem(email) : 'Escribí tu correo.';
      setInvalid(problem);
      if (problem) input.current?.focus();
      else void finish(email.trim());
    };
    return (
      <form onSubmit={submit} noValidate className="max-w-md space-y-3">
        <p className="text-muted-foreground">Estás abriendo el enlace en otro navegador. Confirmanos a qué correo te lo mandamos y listo.</p>
        <label htmlFor={id} className="block font-medium">
          Tu correo
        </label>
        <Input
          ref={input}
          id={id}
          name="email"
          type="email"
          inputMode="email"
          autoComplete="email"
          maxLength={FEEDBACK_EMAIL_MAX}
          value={email}
          onChange={(event) => {
            setEmail(event.target.value);
            setInvalid(null);
          }}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
        />
        <p id={`${id}-error`} role="alert" className="text-sm font-medium text-destructive empty:hidden">
          {error ?? ''}
        </p>
        <Button type="submit" disabled={busy} className="w-full sm:w-auto">
          {busy ? <LoaderCircle className="animate-spin" aria-hidden="true" /> : null}
          Entrar
        </Button>
      </form>
    );
  }

  return (
    <div className="max-w-md space-y-4">
      <p role="alert" className="text-lg font-medium">
        {outcome.error}
      </p>
      {outcome.status === 'failed' ? (
        <Button onClick={() => void finish(email.trim() || undefined)}>Probar de nuevo</Button>
      ) : (
        <p className="text-muted-foreground">Cada enlace sirve una sola vez y por unas horas. Lo que tenías guardado en este dispositivo sigue acá. Podés pedir otro:</p>
      )}
      <div className="rounded-2xl border border-border bg-card p-4">
        <SignInForm />
      </div>
    </div>
  );
}
