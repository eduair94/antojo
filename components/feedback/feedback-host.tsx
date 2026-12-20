'use client';

import dynamic from 'next/dynamic';
import { useEffect, useRef, useState } from 'react';
import { kindFromHash, type FeedbackKind, type FeedbackSource } from '@/lib/feedback';
import { FEEDBACK_OPEN_EVENT, loadFeedbackDialog, type FeedbackOpenDetail } from './open';

const FeedbackDialog = dynamic(loadFeedbackDialog, { ssr: false });

interface Request {
  open: boolean;
  kind: FeedbackKind;
  source: FeedbackSource;
  /** Grows with every request, so asking again re-applies the kind. */
  seq: number;
}

/**
 * The one feedback dialog of the page (root layout). It opens on
 * `openFeedback()` from the entries and on the deep links `#sugerencia` /
 * `#reportar-error`, which error pages, notices and mails link to. Until the
 * first request it renders nothing, so pages ship only this small file.
 */
export function FeedbackHost() {
  const [request, setRequest] = useState<Request | null>(null);
  // The dialog has no trigger of its own: whatever had focus when it was asked for gets it back.
  const opener = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const open = ({ kind, source }: FeedbackOpenDetail) => {
      opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      setRequest((prev) => ({ open: true, kind, source, seq: (prev?.seq ?? 0) + 1 }));
    };
    const onEvent = (event: Event) => open((event as CustomEvent<FeedbackOpenDetail>).detail);
    const onHash = () => {
      const kind = kindFromHash(window.location.hash);
      if (kind) open({ kind, source: 'link' });
    };
    window.addEventListener(FEEDBACK_OPEN_EVENT, onEvent);
    window.addEventListener('hashchange', onHash);
    onHash();
    return () => {
      window.removeEventListener(FEEDBACK_OPEN_EVENT, onEvent);
      window.removeEventListener('hashchange', onHash);
    };
  }, []);

  if (!request) return null;
  return (
    <FeedbackDialog
      open={request.open}
      kind={request.kind}
      source={request.source}
      seq={request.seq}
      returnFocus={opener}
      onOpenChange={(open) => {
        if (open) return;
        // Closing a deep link leaves the address as it was, so the same link opens it again.
        if (kindFromHash(window.location.hash)) window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search);
        setRequest((prev) => (prev ? { ...prev, open: false } : prev));
      }}
    />
  );
}
