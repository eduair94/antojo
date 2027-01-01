'use client';

import { Pause, Play } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { cn } from '@/lib/utils';

/** From here the scene is wide (Tailwind's `sm`); the still picture uses the same one in its `<source>`. */
const WIDE = '(min-width: 640px)';

/** The loop's file, or null for who asked for less motion or is saving data. */
function loopFile(): string | null {
  const connection = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || connection?.saveData || /2g/.test(connection?.effectiveType ?? '')) return null;
  return matchMedia(WIDE).matches ? '/portada/portada.mp4' : '/portada/portada-movil.mp4';
}

/**
 * The home's scene: a painted-by-AI still that arrives with the page, and the
 * same picture moving (a 4 s loop without sound) once everything else has
 * loaded. It stops out of view and with its own button. `className` places it
 * in the panel; the edges that touch text fade into the panel's color.
 */
export function HeroScene({ className }: { className?: string }) {
  const video = useRef<HTMLVideoElement>(null);
  const [file, setFile] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    const start = () => setFile(loopFile());
    if (document.readyState === 'complete') {
      start();
      return;
    }
    window.addEventListener('load', start, { once: true });
    return () => window.removeEventListener('load', start);
  }, []);

  useEffect(() => {
    const element = video.current;
    if (!element || !file) return;
    if (paused) {
      element.pause();
      return;
    }
    const observer = new IntersectionObserver(([entry]) => {
      // A browser that refuses to play on its own (battery saver) leaves the still.
      if (entry.isIntersecting) void element.play().catch(() => undefined);
      else element.pause();
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [file, paused]);

  return (
    <div className={cn('overflow-hidden', className)}>
      <picture>
        <source media={WIDE} srcSet="/portada/portada.webp" />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/portada/portada-movil.webp" alt="" fetchPriority="high" className="absolute inset-0 size-full object-cover object-right" />
      </picture>
      {file ? (
        <video
          ref={video}
          src={file}
          muted
          loop
          playsInline
          preload="auto"
          aria-hidden="true"
          onPlaying={() => setPlaying(true)}
          className={cn('absolute inset-0 size-full object-cover object-right transition-opacity duration-500', playing ? 'opacity-100' : 'opacity-0')}
        />
      ) : null}
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-linear-to-t from-primary via-primary/0 via-55% to-primary/0 md:bg-linear-to-r md:from-primary md:from-5% md:via-primary/0 md:via-50%"
      />
      <div className="absolute top-2 right-2 flex items-center gap-1 md:top-auto md:right-4 md:bottom-3">
        <span className="rounded-full bg-primary/80 px-2.5 py-1 text-xs text-primary-foreground">Imagen ilustrativa</span>
        {playing ? (
          <button
            type="button"
            onClick={() => setPaused(!paused)}
            aria-label={paused ? 'Reproducir el video de portada' : 'Pausar el video de portada'}
            className="group/pause flex size-10 items-center justify-center rounded-full outline-none focus-visible:ring-3 focus-visible:ring-primary-foreground/60"
          >
            <span className="flex size-7 items-center justify-center rounded-full bg-primary/80 text-primary-foreground transition-colors group-hover/pause:bg-primary">
              {paused ? <Play className="size-3.5" aria-hidden="true" /> : <Pause className="size-3.5" aria-hidden="true" />}
            </span>
          </button>
        ) : null}
      </div>
    </div>
  );
}
