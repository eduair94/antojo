import { Badge } from '@/components/ui/badge';
import { PLATFORMS, VERDICTS } from '@/lib/creators/schema';
import type { PlaceVideo } from '@/lib/creators/select';
import { monthYear } from '@/lib/format';
import { VideoPlayer } from './video-player';

/** What one creator says of a place in one video, and the button that plays it. Fills a column (`flex flex-col gap-3`). */
export function VideoOpinion({
  video,
  placeName,
  contextId,
  where,
}: {
  video: PlaceVideo;
  placeName: string;
  contextId: string;
  /** The branch they went to. */ where?: string | null;
}) {
  const { id, platform, creator, at, ad, verdict, product, said, second, chain } = video;
  return (
    <>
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
      <p className="flex-1 text-pretty break-words">
        {said}.{product ? <span className="mt-1 block text-sm text-muted-foreground">Probó: {product}</span> : null}
        {where ? <span className="mt-1 block text-sm text-muted-foreground">Fue al local de {where}</span> : null}
        {chain ? <span className="mt-1 block text-sm text-muted-foreground">Habla de la cadena, no de un local en particular.</span> : null}
      </p>
      <div className="mt-auto">
        <VideoPlayer video={{ id, platform, creator }} second={second} placeName={placeName} contextId={contextId} />
      </div>
    </>
  );
}

/** Where the sentences come from and how to have a video corrected or taken out. */
export function VideosNote() {
  return (
    <p className="mt-3 text-xs text-muted-foreground">
      Una IA resume lo que dice cada video y puede equivocarse. Marcamos «Publicidad» cuando el video lo declara. ¿Es tuyo y querés corregirlo o sacarlo? Escribinos desde «Enviar
      una sugerencia», al pie de la página.
    </p>
  );
}
