import { Star } from 'lucide-react';
import Link from 'next/link';
import type { Business } from '@/lib/creators/businesses';
import { VideoOpinion } from './video-opinion';

const SUMMARY = 'inline-flex min-h-10 cursor-pointer items-center text-sm font-medium underline underline-offset-4';

/** A business some creator went to: who it is, one of the videos, and the rest folded. */
export function BusinessCard({ business }: { business: Business }) {
  const { path, contextId, name, about, rating, branches, creators, videos } = business;
  const [first, ...rest] = videos;
  return (
    <article className="flex h-full min-w-0 flex-col gap-3 rounded-xl border border-border bg-card p-4">
      <header className="space-y-1 border-b border-border pb-3">
        <div className="flex items-start justify-between gap-3">
          <h2 className="min-w-0 text-lg leading-snug font-bold break-words">
            <Link href={path} prefetch={false} className="underline-offset-4 hover:underline focus-visible:underline">
              {name}
            </Link>
          </h2>
          {rating ? (
            <span className="tabular mt-0.5 inline-flex shrink-0 items-center gap-1 text-sm">
              <Star className="size-4 fill-gilt text-gilt" aria-hidden="true" />
              <span className="sr-only">Puntaje en Google:</span>
              {rating}
            </span>
          ) : null}
        </div>
        <p className="text-sm break-words text-muted-foreground">{about}</p>
        {creators > 1 ? <p className="text-sm font-medium">Fueron {creators} influencers</p> : null}
      </header>
      <VideoOpinion video={first} where={first.where} placeName={name} contextId={contextId} />
      {rest.length > 0 || branches.length > 0 ? (
        <div>
          {rest.length > 0 ? (
            <details>
              <summary className={SUMMARY}>{rest.length === 1 ? 'Ver otro video' : `Ver ${rest.length} videos más`}</summary>
              <ul className="divide-y divide-border">
                {rest.map((video) => (
                  <li key={`${video.platform}-${video.id}`} className="flex flex-col gap-3 py-4">
                    <VideoOpinion video={video} where={video.where} placeName={name} contextId={contextId} />
                  </li>
                ))}
              </ul>
            </details>
          ) : null}
          {branches.length > 0 ? (
            <details>
              <summary className={SUMMARY}>Sus {branches.length} locales</summary>
              <ul className="space-y-1">
                {branches.map((branch) => (
                  <li key={branch.path}>
                    <Link href={branch.path} prefetch={false} className="block rounded-md py-2 text-sm hover:bg-muted">
                      <span className="block font-medium break-words">{branch.name}</span>
                      <span className="block text-muted-foreground">{branch.where}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </details>
          ) : null}
        </div>
      ) : null}
    </article>
  );
}
