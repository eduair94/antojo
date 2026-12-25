import { ArrowRight } from 'lucide-react';
import Link from 'next/link';
import { SectionHeading } from '@/components/layout/page-header';
import { Button } from '@/components/ui/button';
import type { PlaceVideo } from '@/lib/creators/select';
import { VideoOpinion, VideosNote } from './video-opinion';

/** Cards shown before "Ver más". */
const FIRST = 6;

/** Videos in which food creators give an opinion of the place, good or bad. */
export function CreatorVideos({ videos, placeName, contextId }: { videos: readonly PlaceVideo[]; placeName: string; contextId: string }) {
  if (videos.length === 0) return null;
  const cards = (some: readonly PlaceVideo[]) => (
    <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {some.map((video) => (
        <li key={`${video.platform}-${video.id}`} className="flex min-w-0 flex-col gap-3 rounded-xl border border-border bg-card p-4">
          <VideoOpinion video={video} placeName={placeName} contextId={contextId} />
        </li>
      ))}
    </ul>
  );
  const rest = videos.slice(FIRST);
  return (
    <section aria-labelledby="videos" className="mb-10">
      <SectionHeading
        id="videos"
        title="Lo que dicen los influencers"
        lede="Videos de gente que fue a probar, les haya gustado o no."
        action={
          <Button variant="outline" asChild>
            <Link href="/videos">
              Más lugares con videos <ArrowRight />
            </Link>
          </Button>
        }
      />
      {cards(videos.slice(0, FIRST))}
      {rest.length > 0 ? (
        <details className="mt-3">
          <summary className="inline-flex min-h-10 cursor-pointer items-center font-medium underline underline-offset-4">Ver {rest.length} más</summary>
          <div className="mt-3">{cards(rest)}</div>
        </details>
      ) : null}
      <VideosNote />
    </section>
  );
}
