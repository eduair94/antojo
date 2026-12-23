'use client';

import { ExternalLink, Play } from 'lucide-react';
import { useState } from 'react';
import { TrackLink } from '@/components/analytics/track-link';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { track } from '@/lib/analytics';
import { playerUrl, videoUrl } from '@/lib/creators/player';
import { PLATFORMS, type CreatorVideo } from '@/lib/creators/schema';
import { cn } from '@/lib/utils';

/**
 * Opens the video in its platform's own player. The frame exists only while
 * the dialog is open: before that nothing is asked of the platform, and
 * closing it stops the sound.
 */
export function VideoPlayer({
  video,
  second,
  placeName,
  contextId,
}: {
  video: Pick<CreatorVideo, 'id' | 'platform' | 'creator'>;
  second: number;
  placeName: string;
  contextId: string;
}) {
  const [open, setOpen] = useState(false);
  const { platform, creator } = video;
  const event = (action: 'play' | 'open') => ({ name: 'creator_video', params: { vendor_id: contextId, platform, action } }) as const;
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) track(event('play'));
      }}
    >
      <DialogTrigger asChild>
        <Button variant="outline">
          <Play aria-hidden="true" />
          Ver video
          <span className="sr-only">
            de {creator} en {PLATFORMS[platform]}
          </span>
        </Button>
      </DialogTrigger>
      <DialogContent className={platform === 'youtube' ? 'sm:max-w-3xl' : 'sm:max-w-md'}>
        <DialogTitle className="pr-8 leading-snug">
          {creator} en {placeName}
        </DialogTitle>
        <DialogDescription className="sr-only">Video de {PLATFORMS[platform]}</DialogDescription>
        <iframe
          src={playerUrl(video, second)}
          title={`Video de ${creator} sobre ${placeName}`}
          allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
          allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin"
          className={cn('w-full rounded-lg bg-muted', platform === 'youtube' ? 'aspect-video' : 'h-[min(70dvh,44rem)]')}
        />
        <TrackLink
          href={videoUrl(video, second)}
          target="_blank"
          rel="noopener nofollow ugc"
          event={event('open')}
          className="inline-flex min-h-10 items-center gap-1.5 justify-self-start font-medium underline underline-offset-4"
        >
          Abrir en {PLATFORMS[platform]}
          <ExternalLink className="size-3.5" aria-hidden="true" />
          <span className="sr-only">(se abre en otra pestaña)</span>
        </TrackLink>
      </DialogContent>
    </Dialog>
  );
}
