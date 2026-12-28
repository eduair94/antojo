'use client';

import { Bug, CircleCheck, Lightbulb, LoaderCircle } from 'lucide-react';
import { useEffect, useId, useRef, useState, type FormEvent, type RefObject } from 'react';
import { useAuth } from '@/components/auth/auth-store';
import { ChoicePills } from '@/components/search/form-fields';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { track } from '@/lib/analytics';
import {
  emailProblem,
  FEEDBACK_COPY,
  FEEDBACK_COUNTER_FROM,
  FEEDBACK_EMAIL_MAX,
  FEEDBACK_HEADING,
  FEEDBACK_MESSAGE_MAX,
  FEEDBACK_TECH_HINT,
  messageProblem,
  REPORT_TOP_COPY,
  topReport,
  type FeedbackKind,
  type FeedbackSource,
  type FeedbackTech,
} from '@/lib/feedback';

const KIND_OPTIONS = [
  { value: 'suggestion', label: 'Sugerencia', icon: <Lightbulb aria-hidden="true" /> },
  { value: 'bug', label: 'Error', icon: <Bug aria-hidden="true" /> },
];

type Phase = { name: 'form' } | { name: 'sending' } | { name: 'done'; id: string; email?: string };

/** Only what the hint lists: the path (no query string or hash), the build, the screen, the language and the time. */
function techData(): FeedbackTech {
  return {
    path: window.location.pathname,
    version: process.env.ANTOJO_COMMIT || undefined,
    screen: `${window.innerWidth}x${window.innerHeight}`,
    language: navigator.language,
    time: new Date().toISOString(),
  };
}

/**
 * The form of "¿Algo para mejorar?" (lazy chunk, opened by FeedbackHost): a
 * suggestion or a bug report, an optional email used only to answer, and for a
 * bug the technical data the visitor can untick. It keeps the draft when it
 * closes or the send fails, and starts empty after a message went through.
 */
export default function FeedbackDialog({
  open,
  kind: requestedKind,
  source,
  seq,
  returnFocus,
  onOpenChange,
}: {
  open: boolean;
  kind: FeedbackKind;
  source: FeedbackSource;
  seq: number;
  returnFocus: RefObject<HTMLElement | null>;
  onOpenChange: (open: boolean) => void;
}) {
  const id = useId();
  const auth = useAuth();
  const accountEmail = auth.status === 'signed-in' ? (auth.user.email ?? '') : '';

  /** Somebody's shared top, not the site: one kind of message. */
  const reportsTop = source === 'top';
  const [kind, setKind] = useState<FeedbackKind>(requestedKind);
  const [message, setMessage] = useState('');
  const [email, setEmail] = useState('');
  const [emailTouched, setEmailTouched] = useState(false);
  const [attachTech, setAttachTech] = useState(true);
  const [website, setWebsite] = useState('');
  const [phase, setPhase] = useState<Phase>({ name: 'form' });
  const [error, setError] = useState<{ text: string; field?: 'message' | 'email' } | null>(null);
  const openedAt = useRef(0);
  const messageRef = useRef<HTMLTextAreaElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const thanksRef = useRef<HTMLHeadingElement>(null);

  // Every request re-applies its kind and starts the fill clock.
  useEffect(() => {
    if (!open) return;
    setKind(requestedKind);
    setError(null);
    openedAt.current = Date.now();
    track({ name: 'feedback_open', params: { kind: requestedKind, source } });
  }, [open, seq, requestedKind, source]);

  // Signed in: the account's address, until the visitor edits the field.
  useEffect(() => {
    if (!emailTouched && accountEmail) setEmail(accountEmail);
  }, [accountEmail, emailTouched]);

  useEffect(() => {
    if (phase.name === 'done') thanksRef.current?.focus();
  }, [phase.name]);

  function changeOpen(next: boolean) {
    if (!next && phase.name === 'done') {
      setMessage('');
      setPhase({ name: 'form' });
    }
    onOpenChange(next);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (phase.name === 'sending') return;
    const problem = messageProblem(message);
    if (problem) {
      setError({ text: problem, field: 'message' });
      messageRef.current?.focus();
      return;
    }
    const badEmail = emailProblem(email);
    if (badEmail) {
      setError({ text: badEmail, field: 'email' });
      emailRef.current?.focus();
      return;
    }
    setError(null);
    setPhase({ name: 'sending' });
    try {
      const response = await fetch('/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          kind,
          source,
          message: reportsTop ? topReport(window.location.pathname, message) : message,
          email: email.trim() || undefined,
          tech: kind === 'bug' && attachTech && !reportsTop ? techData() : undefined,
          website,
          elapsedMs: Date.now() - openedAt.current,
        }),
      });
      const body = (await response.json().catch(() => ({}))) as { ok?: boolean; id?: string; error?: string; field?: string };
      if (!response.ok || !body.ok || !body.id) {
        setError({
          text: body.error || 'No pudimos enviar tu mensaje. Probá de nuevo en un minuto.',
          field: body.field === 'email' ? 'email' : body.field === 'message' ? 'message' : undefined,
        });
        setPhase({ name: 'form' });
        return;
      }
      track({ name: 'feedback_sent', params: { kind } });
      setPhase({ name: 'done', id: body.id, email: email.trim() || undefined });
    } catch {
      setError({ text: 'No pudimos enviar tu mensaje: revisá tu conexión y probá de nuevo.' });
      setPhase({ name: 'form' });
    }
  }

  const copy = reportsTop ? REPORT_TOP_COPY : FEEDBACK_COPY[kind];
  const left = FEEDBACK_MESSAGE_MAX - message.length;
  const sending = phase.name === 'sending';
  const errorId = `${id}-error`;

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogContent
        className="max-h-[90dvh] gap-5 overflow-y-auto p-5 sm:max-w-lg"
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          (phase.name === 'done' ? thanksRef.current : messageRef.current)?.focus();
        }}
        onCloseAutoFocus={(event) => {
          const target = returnFocus.current;
          if (!target?.isConnected) return;
          event.preventDefault();
          target.focus();
        }}
      >
        {phase.name === 'done' ? (
          <div className="space-y-4 pt-2">
            <DialogHeader className="pr-10">
              <CircleCheck className="size-8 text-primary" aria-hidden="true" />
              <DialogTitle ref={thanksRef} tabIndex={-1} className="font-heading text-xl outline-none">
                ¡Gracias! Lo recibimos.
              </DialogTitle>
              <DialogDescription>
                Tu número de mensaje es <strong className="tabular font-semibold text-foreground">{phase.id}</strong>.{' '}
                {phase.email ? (
                  <>
                    Te respondemos a <strong className="font-semibold break-all text-foreground">{phase.email}</strong>.
                  </>
                ) : (
                  'Lo leemos y lo usamos para mejorar el sitio.'
                )}
              </DialogDescription>
            </DialogHeader>
            <div className="flex justify-end">
              <Button onClick={() => changeOpen(false)}>Cerrar</Button>
            </div>
          </div>
        ) : (
          <>
            <DialogHeader className="pr-10">
              <DialogTitle className="font-heading text-xl">{copy.title}</DialogTitle>
              <DialogDescription>
                {reportsTop ? 'Lo revisa una persona y, si no corresponde, lo sacamos.' : `${FEEDBACK_HEADING} Leemos cada mensaje y respondemos a quien deja su correo.`}
              </DialogDescription>
            </DialogHeader>
            <form className="space-y-5" onSubmit={submit} noValidate>
              {reportsTop ? null : (
                <ChoicePills
                  name={`${id}-kind`}
                  legend="Tipo de mensaje"
                  options={KIND_OPTIONS}
                  value={kind}
                  onValueChange={(value) => setKind(value === 'bug' ? 'bug' : 'suggestion')}
                />
              )}

              <div className="space-y-1.5">
                <div className="flex items-baseline justify-between gap-3">
                  <label htmlFor={`${id}-message`} className="text-sm font-medium">
                    {copy.label}
                  </label>
                  <span className="tabular text-xs text-muted-foreground" aria-live="polite">
                    {left <= FEEDBACK_COUNTER_FROM ? `Quedan ${Math.max(left, 0)}` : ''}
                  </span>
                </div>
                <Textarea
                  ref={messageRef}
                  id={`${id}-message`}
                  name="message"
                  required
                  rows={5}
                  maxLength={FEEDBACK_MESSAGE_MAX}
                  value={message}
                  onChange={(event) => setMessage(event.target.value)}
                  placeholder={copy.placeholder}
                  aria-invalid={error?.field === 'message' ? true : undefined}
                  aria-describedby={error?.field === 'message' ? errorId : undefined}
                  className="min-h-32 resize-y"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor={`${id}-email`} className="text-sm font-medium">
                  Tu correo (opcional)
                </label>
                <Input
                  ref={emailRef}
                  id={`${id}-email`}
                  name="email"
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  maxLength={FEEDBACK_EMAIL_MAX}
                  value={email}
                  onChange={(event) => {
                    setEmailTouched(true);
                    setEmail(event.target.value);
                  }}
                  aria-invalid={error?.field === 'email' ? true : undefined}
                  aria-describedby={error?.field === 'email' ? `${id}-email-hint ${errorId}` : `${id}-email-hint`}
                  className="h-10"
                />
                <p id={`${id}-email-hint`} className="text-xs text-muted-foreground">
                  Sólo para responderte. No lo usamos para nada más.
                </p>
              </div>

              {kind === 'bug' && !reportsTop ? (
                <div className="flex items-start gap-3">
                  <Checkbox
                    id={`${id}-tech`}
                    checked={attachTech}
                    onCheckedChange={(value) => setAttachTech(value === true)}
                    aria-describedby={`${id}-tech-hint`}
                    className="mt-0.5"
                  />
                  <div className="space-y-1">
                    <label htmlFor={`${id}-tech`} className="cursor-pointer text-sm font-medium">
                      Adjuntar datos técnicos
                    </label>
                    <p id={`${id}-tech-hint`} className="text-xs text-muted-foreground">
                      {FEEDBACK_TECH_HINT}
                    </p>
                  </div>
                </div>
              ) : null}

              {/* Honeypot: hidden from people and assistive technology; bots fill it in. */}
              <div aria-hidden="true" className="sr-only">
                <label>
                  Sitio web
                  <input type="text" name="website" tabIndex={-1} autoComplete="off" value={website} onChange={(event) => setWebsite(event.target.value)} />
                </label>
              </div>

              <p id={errorId} role="alert" className="text-sm font-medium text-destructive empty:hidden">
                {error?.text ?? ''}
              </p>

              <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <Button type="button" variant="ghost" onClick={() => changeOpen(false)}>
                  Cancelar
                </Button>
                <Button type="submit" variant="ember" disabled={sending}>
                  {sending ? <LoaderCircle className="animate-spin" aria-hidden="true" /> : null}
                  {sending ? 'Enviando…' : 'Enviar'}
                </Button>
              </div>
            </form>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
