import { TrackLink } from '@/components/analytics/track-link';
import { SectionHeading } from '@/components/layout/page-header';
import type { PlaceMedia } from '@/lib/catalog';

/** How the place describes itself on Instagram, as it wrote it, with the link to the account. */
export function PlaceBio({ media, placeId }: { media: PlaceMedia | null; placeId: string }) {
  if (!media?.bio) return null;
  const handle = new URL(media.url).pathname.replaceAll('/', '');
  return (
    <section aria-labelledby="presentacion" className="mb-10">
      <SectionHeading id="presentacion" title="Cómo se presentan" />
      <figure className="max-w-2xl rounded-xl border border-border bg-card p-4 sm:p-5">
        <blockquote className="break-words whitespace-pre-line">{media.bio}</blockquote>
        <figcaption className="mt-1 text-sm text-muted-foreground">
          En su Instagram,{' '}
          <TrackLink
            href={media.url}
            rel="nofollow noopener"
            target="_blank"
            className="inline-flex min-h-10 items-center font-medium text-foreground underline underline-offset-2"
            event={{ name: 'direct_contact', params: { vendor_id: `g${placeId}`, channel: 'instagram' } }}
          >
            @{handle}
            <span className="sr-only"> (se abre en otra pestaña)</span>
          </TrackLink>
        </figcaption>
      </figure>
    </section>
  );
}
