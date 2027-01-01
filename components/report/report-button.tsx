'use client';

import { Flag } from 'lucide-react';
import dynamic from 'next/dynamic';
import { useState } from 'react';
import type { ReportTarget } from './report-dialog';
import { cn } from '@/lib/utils';

/** A chunk of its own: fetched on hover or focus, or on the first open. */
const loadDialog = () => import('./report-dialog');
const ReportDialog = dynamic(loadDialog, { ssr: false });
const preload = () => void loadDialog();

/** "Reportar un error" on a line, a dish or a whole menu (lib/reports.ts). Quiet on purpose: it sits under what people came for. */
export function ReportButton({ target, label = 'Reportar un error', className }: { target: ReportTarget; label?: string; className?: string }) {
  const [asked, setAsked] = useState(false);
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        onPointerEnter={preload}
        onFocus={preload}
        onClick={() => {
          setAsked(true);
          setOpen(true);
        }}
        className={cn(
          'inline-flex min-h-10 items-center gap-1.5 self-start rounded text-sm text-muted-foreground underline underline-offset-4 outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50',
          className,
        )}
      >
        <Flag className="size-4 shrink-0" aria-hidden="true" />
        {label}
      </button>
      {asked ? <ReportDialog target={target} open={open} onOpenChange={setOpen} /> : null}
    </>
  );
}
