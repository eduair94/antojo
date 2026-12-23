import { SectionHeading } from '@/components/layout/page-header';
import { Badge } from '@/components/ui/badge';
import { PLATFORMS, VERDICTS } from '@/lib/creators/schema';
import type { PlaceVideo } from '@/lib/creators/select';
import { monthYear } from '@/lib/format';
import { VideoPlayer } from './video-player';

/** Cards shown before "Ver más". */
const FIRST = 6;

function VideoCard({ video, placeName, contextId }: { video: PlaceVideo; placeName: string; contextId: string }) {
  const { platform, creator, at, ad, verdict, product, said, second, chain } = video;
  return (
    <li className="flex min-w-0 flex-col gap-3 rounded-xl border border-border bg-card p-4">
      <div className="min-w-0">
        <p className="font-medium break-words">{creator}</p>
        <p className="text-sm text-muted-foreground">
          {PLATFORMS[platform]}, {monthYear(`${at}T12:00:00Z`)}
        </p>
      </div>
      <div className="flex flex-wrap gap-1.5">
        <Badge variant={verdict === 'mejor' ? 'default' : verdict === 'bueno' ? 'secondary' : 'outline'}>{VERDICTS[verdict]}</Badge>
        {ad ? <Badge variant="outline">Publicidad</Badge> : null}
      </div>
      <p className="flex-1 text-pretty">
        {said}.{product ? <span className="mt-1 block text-sm text-muted-foreground">Probó: {product}</span> : null}
        {chain ? <span className="mt-1 block text-sm text-muted-foreground">Habla de la cadena, no de este local en particular.</span> : null}
      </p>
      <div className="mt-auto">
        <VideoPlayer video={{ id: video.id, platform, creator }} second={second} placeName={placeName} contextId={contextId} />
      </div>
    </li>
  );
}

/** Videos in which food creators give an opinion of the place, good or bad. */
export function CreatorVideos({ videos, placeName, contextId }: { videos: readonly PlaceVideo[]; placeName: string; contextId: string }) {
  if (videos.length === 0) return null;
  const cards = (some: readonly PlaceVideo[]) => (
    <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {some.map((video) => (
        <VideoCard key={`${video.platform}-${video.id}`} video={video} placeName={placeName} contextId={contextId} />
      ))}
    </ul>
  );
  const rest = videos.slice(FIRST);
  return (
    <section aria-labelledby="videos" className="mb-10">
      <SectionHeading id="videos" title="Lo que dicen los influencers" lede="Videos de gente que fue a probar, les haya gustado o no." />
      {cards(videos.slice(0, FIRST))}
      {rest.length > 0 ? (
        <details className="mt-3">
          <summary className="inline-flex min-h-10 cursor-pointer items-center font-medium underline underline-offset-4">Ver {rest.length} más</summary>
          <div className="mt-3">{cards(rest)}</div>
        </details>
      ) : null}
      <p className="mt-3 text-xs text-muted-foreground">
        Una IA resume lo que dice cada video y puede equivocarse. Marcamos «Publicidad» cuando el video lo declara. ¿Es tuyo y querés corregirlo o sacarlo? Escribinos desde «Enviar
        una sugerencia», al pie de la página.
      </p>
    </section>
  );
}
