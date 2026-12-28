'use client';

import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { track } from '@/lib/analytics';
import { SIGN_IN_COPY } from '@/lib/sign-in';
import { onSignInRequest, rememberNo, type SignInRequest } from './ask-sign-in';
import { useAuth } from './auth-store';
import { SignInForm } from './sign-in-form';

/** The dialog behind `askSignIn` and `offerSignIn` (root layout): why an account helps with what was just tapped, the two ways in, and "Ahora no". */
export function SignInPromptHost() {
  const auth = useAuth();
  const [request, setRequest] = useState<SignInRequest | null>(null);
  const [open, setOpen] = useState(false);
  // It has no trigger of its own: whatever had focus when it was asked for gets it back.
  const opener = useRef<HTMLElement | null>(null);

  useEffect(
    () =>
      onSignInRequest((next) => {
        opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
        setRequest(next);
        setOpen(true);
        track({ name: 'sign_in_prompt', params: { reason: next.reason, result: 'shown' } });
      }),
    [],
  );

  const signedIn = auth.status === 'signed-in';
  useEffect(() => {
    if (!signedIn || !request) return;
    track({ name: 'sign_in_prompt', params: { reason: request.reason, result: 'done' } });
    setOpen(false);
    setRequest(null);
    request.onDone?.();
  }, [signedIn, request]);

  const later = () => {
    setOpen(false);
    rememberNo();
    if (!request) return;
    track({ name: 'sign_in_prompt', params: { reason: request.reason, result: 'later' } });
    // With a link on its way the visitor went to their mailbox: what they tapped waits for it.
    if (!(auth.status === 'signed-out' && auth.sentTo)) setRequest(null);
  };

  const copy = SIGN_IN_COPY[request?.reason ?? 'favorite'];
  const waiting = auth.status === 'signed-out' && auth.sentTo;
  return (
    <Dialog open={open} onOpenChange={(next) => (next ? undefined : later())}>
      <DialogContent
        className="max-h-[90dvh] gap-4 overflow-y-auto p-5 text-base"
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          if (opener.current?.isConnected) opener.current.focus();
        }}
      >
        <DialogHeader className="pr-8">
          <DialogTitle className="font-heading text-xl leading-snug">{copy.title}</DialogTitle>
          <DialogDescription className="text-base">{copy.text}</DialogDescription>
        </DialogHeader>
        <SignInForm />
        <Button variant="ghost" className="w-full" onClick={later}>
          {waiting ? 'Cerrar' : 'Ahora no'}
        </Button>
      </DialogContent>
    </Dialog>
  );
}
