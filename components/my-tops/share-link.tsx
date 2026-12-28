'use client';

import { Check, Copy, Share2 } from 'lucide-react';
import { useEffect, useState, type ComponentProps } from 'react';
import { Button } from '@/components/ui/button';
import { track } from '@/lib/analytics';

/** Hands a link on: with the phone's own share sheet where there is one, and always by copying it. */
export function ShareLink({ url, title, from, variant = 'ember' }: { url: string; title: string; from: 'author' | 'page'; variant?: ComponentProps<typeof Button>['variant'] }) {
  // Known only in the browser; the first render is the server's.
  const [canShare, setCanShare] = useState(false);
  const [copied, setCopied] = useState<'no' | 'yes' | 'refused'>('no');
  useEffect(() => setCanShare(typeof navigator.share === 'function'), []);
  useEffect(() => {
    if (copied !== 'yes') return;
    const timer = setTimeout(() => setCopied('no'), 3000);
    return () => clearTimeout(timer);
  }, [copied]);

  const share = async () => {
    try {
      await navigator.share({ title, url });
      track({ name: 'top_share', params: { method: 'native', from } });
    } catch {
      // Closed without choosing where: nothing to say.
    }
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied('yes');
      track({ name: 'top_share', params: { method: 'copy', from } });
    } catch {
      setCopied('refused');
    }
  };
  return (
    <div className="flex flex-wrap items-center gap-2">
      {canShare ? (
        <Button type="button" variant={variant} onClick={share}>
          <Share2 aria-hidden="true" />
          Compartir
        </Button>
      ) : null}
      <Button type="button" variant={canShare ? 'outline' : variant} onClick={copy}>
        {copied === 'yes' ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
        {copied === 'yes' ? 'Enlace copiado' : 'Copiar enlace'}
      </Button>
      <span role="status" className="text-sm break-all empty:hidden">
        {copied === 'refused' ? `Copialo a mano: ${url}` : ''}
      </span>
    </div>
  );
}
