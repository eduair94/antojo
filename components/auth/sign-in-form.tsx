'use client';

import { LoaderCircle, LogIn, Mail, MailCheck } from 'lucide-react';
import { useId, useRef, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { emailProblem, FEEDBACK_EMAIL_MAX } from '@/lib/feedback';
import { forgetSentLink, sendSignInLink, signIn, useAuth } from './auth-store';

/**
 * The two ways in: Google in one tap, or a link sent by email (no password).
 * The one place that draws them: the account panel, the sign-in prompt and
 * /ingresar share it.
 */
export function SignInForm() {
  const auth = useAuth();
  const id = useId();
  const [email, setEmail] = useState('');
  const [invalid, setInvalid] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const working = auth.status === 'working' ? auth.method : null;
  const error = invalid ?? (auth.status === 'signed-out' ? auth.error : undefined);

  if (auth.status === 'signed-out' && auth.sentTo) {
    return (
      <div className="space-y-3" role="status">
        <p className="flex gap-2.5">
          <MailCheck className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden="true" />
          <span className="min-w-0">
            Te mandamos un enlace a{' '}
            <strong className="font-semibold break-all" data-clarity-mask="true">
              {auth.sentTo}
            </strong>
            . Abrilo en este navegador y ya entrás.
          </span>
        </p>
        <p className="text-sm text-muted-foreground">Puede tardar un minuto. Si no lo ves, mirá en el correo no deseado.</p>
        <Button
          variant="outline"
          className="w-full"
          onClick={() => {
            setEmail(auth.sentTo ?? '');
            forgetSentLink();
          }}
        >
          Mandarlo de nuevo o a otro correo
        </Button>
      </div>
    );
  }

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const problem = email.trim() ? emailProblem(email) : 'Escribí tu correo.';
    setInvalid(problem);
    if (problem) input.current?.focus();
    else void sendSignInLink(email.trim());
  };

  return (
    <div className="space-y-3">
      <Button className="w-full" onClick={() => void signIn()} disabled={working !== null}>
        {working === 'google' ? <LoaderCircle className="animate-spin" aria-hidden="true" /> : <LogIn aria-hidden="true" />}
        Ingresar con Google
      </Button>
      <form onSubmit={submit} noValidate className="space-y-2">
        <label htmlFor={id} className="block text-sm font-medium">
          O con tu correo, sin contraseña
        </label>
        <Input
          ref={input}
          id={id}
          name="email"
          type="email"
          inputMode="email"
          autoComplete="email"
          placeholder="nombre@correo.com"
          maxLength={FEEDBACK_EMAIL_MAX}
          value={email}
          onChange={(event) => {
            setEmail(event.target.value);
            setInvalid(null);
          }}
          aria-invalid={invalid ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
        />
        <Button type="submit" variant="outline" className="w-full" disabled={working !== null}>
          {working === 'email' ? <LoaderCircle className="animate-spin" aria-hidden="true" /> : <Mail aria-hidden="true" />}
          Mandame un enlace para entrar
        </Button>
      </form>
      <p id={`${id}-error`} role="alert" className="text-sm font-medium text-destructive empty:hidden">
        {error ?? ''}
      </p>
    </div>
  );
}
