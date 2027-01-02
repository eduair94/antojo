'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { count, thumbnail } from '@/lib/format';
import { cn } from '@/lib/utils';

/** A photo of a list or one of our painted pictures, which are files of the site. Decorative: the name stands beside it. */
export function PreviewPhoto({ src, width, eager = false, className }: { src: string; width: number; eager?: boolean; className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src.startsWith('/') ? src : thumbnail(src, width)}
      alt=""
      draggable={false}
      loading={eager ? 'eager' : 'lazy'}
      referrerPolicy="no-referrer"
      className={cn('object-cover', className)}
    />
  );
}

/** The initial of a name where a photo would go. */
export function PhotoInitial({ name, className }: { name: string; className?: string }) {
  return (
    <span className={cn('flex items-center justify-center bg-muted font-display text-7xl text-muted-foreground/60', className)} aria-hidden="true">
      {name.slice(0, 1)}
    </span>
  );
}

/** One photo at a time, with its arrows. `children` sit over it. */
export function PreviewPhotos({ photos, name, children }: { photos: string[]; name: string; children?: React.ReactNode }) {
  const [at, setAt] = useState(0);
  const photo = photos[at];
  const turn = (by: number) => setAt((current) => (current + by + photos.length) % photos.length);
  return (
    <div className="relative aspect-[4/3] w-full overflow-hidden bg-muted md:aspect-auto md:h-full">
      {photo ? <PreviewPhoto key={photo} src={photo} width={800} eager className="size-full" /> : <PhotoInitial name={name} className="size-full" />}
      {photos.length > 1 ? (
        <>
          <Button size="icon" variant="secondary" className="absolute top-1/2 left-3 -translate-y-1/2 rounded-full shadow-sm" onClick={() => turn(-1)} aria-label="Foto anterior">
            <ChevronLeft aria-hidden="true" />
          </Button>
          <Button size="icon" variant="secondary" className="absolute top-1/2 right-3 -translate-y-1/2 rounded-full shadow-sm" onClick={() => turn(1)} aria-label="Foto siguiente">
            <ChevronRight aria-hidden="true" />
          </Button>
          <span className="tabular absolute right-3 bottom-3 rounded-full bg-card px-2.5 py-1 text-xs font-medium text-foreground shadow-sm" aria-live="polite">
            <span className="sr-only">Foto </span>
            {count(at + 1)} de {count(photos.length)}
          </span>
        </>
      ) : null}
      {children}
    </div>
  );
}
