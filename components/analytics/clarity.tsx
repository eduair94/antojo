'use client';

import { usePathname, useSearchParams } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { isUnrecorded } from '@/lib/tracking-url';
import { RECORDING_EVENT, recordingHeld } from './recording';

declare global {
  interface Window {
    clarity?: ((...args: unknown[]) => void) & { q?: unknown[] };
  }
}

// Clarity reads the current URL again when it sends a batch. Its delayed
// restart after navigation can run before a queued stop, and Back changes
// the URL before popstate fires. Redact those values in the tag itself too.
// The tag can only drop whole fields. Ordinary searches still arrive through
// the sanitized search_term event, even when the URL field is hidden.
const PRIVATE_PARAMS = ['lat', 'lng', 'direccion', 'oobCode', 'q', 'texto'];

/** Microsoft's loader: queues calls until the tag arrives. */
function loadClarity(id: string): void {
  if (window.clarity) return;
  const queue: unknown[] = [];
  const enqueue = (...args: unknown[]) => {
    // The tag puts its own start with the project settings first in the queue.
    const [command, settings] = args;
    if (command === 'start' && settings && typeof settings === 'object') {
      const drop = 'drop' in settings && Array.isArray(settings.drop) ? settings.drop : [];
      const mask = 'mask' in settings && Array.isArray(settings.mask) ? settings.mask : [];
      args[1] = {
        ...settings,
        drop: [...drop, ...PRIVATE_PARAMS.flatMap((key) => [key, `amp;${key}`])],
        // Snapshots keep the href of a delivery link even before it is clicked.
        mask: [...mask, ...PRIVATE_PARAMS.map((key) => `a[href*="${key}="]`)],
      };
    }
    queue.push(args);
  };
  window.clarity = Object.assign(enqueue, { q: queue });
  const script = document.createElement('script');
  script.async = true;
  script.src = `https://www.clarity.ms/tag/${encodeURIComponent(id)}`;
  document.head.appendChild(script);
}

/**
 * Microsoft Clarity session recording, kept away from the visitor's address:
 * it never starts on a URL with coordinates (`lat`/`lng` of a delivery
 * address). Stop it before changing history, with the tag's own redaction
 * for batches sent during navigation. The tops visitors share are not
 * recorded either: their text is a stranger's. It also stops while
 * `holdRecording` is on (the cards picker).
 */
export function ClarityRecorder({ id }: { id: string }) {
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const running = useRef(false);

  useEffect(() => {
    const stop = () => {
      if (!running.current) return;
      window.clarity?.('stop');
      running.current = false;
    };
    const { pushState, replaceState } = window.history;
    window.history.pushState = function (data: unknown, unused: string, url?: string | URL | null) {
      if (isUnrecorded(url)) stop();
      return pushState.call(this, data, unused, url);
    };
    window.history.replaceState = function (data: unknown, unused: string, url?: string | URL | null) {
      if (isUnrecorded(url)) stop();
      return replaceState.call(this, data, unused, url);
    };
    const onPopState = () => {
      if (isUnrecorded(window.location.href)) stop();
    };
    window.addEventListener('popstate', onPopState, true);
    return () => {
      window.history.pushState = pushState;
      window.history.replaceState = replaceState;
      window.removeEventListener('popstate', onPopState, true);
    };
  }, []);

  useEffect(() => {
    const start = () => {
      // The tag sends document.referrer verbatim, even with URL redaction on.
      if (recordingHeld() || isUnrecorded(window.location.href) || isUnrecorded(document.referrer) || running.current) return;
      if (window.clarity) window.clarity('start');
      else loadClarity(id);
      running.current = true;
    };
    const onHold = () => {
      if (!recordingHeld()) return start();
      if (running.current) window.clarity?.('stop');
      running.current = false;
    };
    start();
    window.addEventListener(RECORDING_EVENT, onHold);
    return () => window.removeEventListener(RECORDING_EVENT, onHold);
  }, [id, pathname, search]);

  return null;
}
