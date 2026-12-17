'use client';

import { Check, Copy } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { track } from '@/lib/analytics';
import type { Snippet } from '@/lib/developers';

/** One copyable snippet: a title, where it goes, the code and a copy button. */
export function CodeSnippet({ snippet, headingLevel = 3 }: { snippet: Snippet; headingLevel?: 3 | 4 }) {
  const [copied, setCopied] = useState(false);
  const Heading = headingLevel === 3 ? 'h3' : 'h4';

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [copied]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(snippet.code);
      setCopied(true);
      track({ name: 'snippet_copy', params: { snippet: snippet.id } });
    } catch {
      // No clipboard access (insecure context, denied): the code stays selectable.
    }
  };

  return (
    <div className="flex h-full min-w-0 flex-col gap-2 rounded-xl border border-border bg-card p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 space-y-0.5">
          <Heading className="font-bold">{snippet.title}</Heading>
          <p className="text-sm text-muted-foreground">{snippet.where}</p>
        </div>
        <Button type="button" variant="outline" size="icon" onClick={copy} aria-label={copied ? 'Copiado' : `Copiar: ${snippet.title}`}>
          {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
        </Button>
      </div>
      {/* Wrapped, not scrolled: on a phone the end of a command or URL must stay visible. */}
      <pre className="rounded-lg bg-muted px-3 py-2.5 font-mono text-xs leading-relaxed whitespace-pre-wrap text-foreground [overflow-wrap:anywhere] sm:text-[13px]">
        <code>{snippet.code}</code>
      </pre>
      <span role="status" className="sr-only">
        {copied ? 'Copiado al portapapeles' : ''}
      </span>
    </div>
  );
}
