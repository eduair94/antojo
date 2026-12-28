import { Star } from 'lucide-react';
import { TrackLink } from '@/components/analytics/track-link';
import { SectionHeading } from '@/components/layout/page-header';
import { Button } from '@/components/ui/button';
import { Carousel, CarouselContent, CarouselItem, CarouselNext, CarouselPrevious } from '@/components/ui/carousel';
import { count, shortDate } from '@/lib/format';
import { SITE } from '@/lib/site';
import { siteReviews } from '@/lib/site-reviews';
import { TRUSTPILOT, type SiteReview } from '@/lib/trustpilot';
import { cn } from '@/lib/utils';

const NEW_TAB = { target: '_blank', rel: 'noopener noreferrer' } as const;
const score = new Intl.NumberFormat('es-UY', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** Cards in view on a large screen; with no more than these there is nothing to move. */
const IN_VIEW = 3;

function Stars({ rating }: { rating: number }) {
  return (
    <span role="img" aria-label={`${rating} de 5 estrellas`} className="flex gap-0.5">
      {[1, 2, 3, 4, 5].map((star) => (
        <Star key={star} className={cn('size-4', star <= rating ? 'fill-gilt text-gilt' : 'text-muted-foreground/50')} aria-hidden="true" />
      ))}
    </span>
  );
}

function ReviewCard({ review }: { review: SiteReview }) {
  return (
    <figure className="flex w-full flex-col gap-3 rounded-2xl border border-border bg-card p-5">
      <Stars rating={review.rating} />
      <blockquote lang={review.language} className="flex-1 space-y-1">
        <p className={cn('line-clamp-5 wrap-anywhere', review.text && 'font-semibold')}>{review.title}</p>
        {review.text ? <p className="line-clamp-5 wrap-anywhere text-muted-foreground">{review.text}</p> : null}
      </blockquote>
      <figcaption className="mt-auto flex flex-wrap items-center justify-between gap-x-3 text-sm text-muted-foreground">
        <span className="min-w-0 truncate">
          {review.author} · <time dateTime={review.publishedAt}>{shortDate(review.publishedAt)}</time>
        </span>
        <TrackLink
          href={TRUSTPILOT.review(review.id)}
          {...NEW_TAB}
          event={{ name: 'trustpilot', params: { action: 'review' } }}
          // `relative` keeps the hidden words inside the carousel: without it they widen the page.
          className="relative -my-2 inline-flex h-10 items-center underline underline-offset-4 hover:text-foreground"
        >
          Leer en Trustpilot<span className="sr-only">: opinión de {review.author}</span>
        </TrackLink>
      </figcaption>
    </figure>
  );
}

/** What people say of this site on Trustpilot, or the invitation to be the first. Nothing while the site has no page there. */
export async function SiteReviewsSection({ className }: { className?: string }) {
  const page = await siteReviews();
  if (!page) return null;
  const { reviews, total } = page;
  const lede =
    total > 0
      ? `${total === 1 ? '1 opinión' : `${count(total)} opiniones`} en Trustpilot${page.score ? `, con un puntaje de ${score.format(page.score)} sobre 5` : ''}.${reviews.length > 0 ? ' Mostramos las últimas, buenas y malas.' : ''}`
      : `Todavía nadie opinó de ${SITE.name} en Trustpilot. Contá cómo te fue, bien o mal: le sirve a quien llega por primera vez.`;

  return (
    <section aria-labelledby="opiniones" className={className}>
      <SectionHeading
        id="opiniones"
        title={`Qué opinan de ${SITE.name}`}
        lede={lede}
        action={
          <div className="flex flex-wrap gap-2">
            <Button asChild>
              <TrackLink href={TRUSTPILOT.write} {...NEW_TAB} event={{ name: 'trustpilot', params: { action: 'write' } }}>
                <Star aria-hidden="true" /> Dejar una opinión
              </TrackLink>
            </Button>
            {total > 0 ? (
              <Button variant="outline" asChild>
                <TrackLink href={TRUSTPILOT.profile} {...NEW_TAB} event={{ name: 'trustpilot', params: { action: 'profile' } }}>
                  Ver todas
                </TrackLink>
              </Button>
            ) : null}
          </div>
        }
      />
      {reviews.length > 0 ? (
        <Carousel opts={{ align: 'start' }} aria-label={`Opiniones de ${SITE.name}`}>
          <CarouselContent className="-ml-3">
            {reviews.map((review, index) => (
              <CarouselItem key={review.id} aria-label={`${index + 1} de ${reviews.length}`} className="flex basis-[88%] pl-3 sm:basis-1/2 lg:basis-1/3">
                <ReviewCard review={review} />
              </CarouselItem>
            ))}
          </CarouselContent>
          {reviews.length > 1 ? (
            <div className={cn('mt-3 flex justify-end gap-2', reviews.length <= IN_VIEW && 'lg:hidden', reviews.length <= 2 && 'sm:hidden')}>
              <CarouselPrevious size="icon" className="static my-0" aria-label="Opinión anterior" />
              <CarouselNext size="icon" className="static my-0" aria-label="Opinión siguiente" />
            </div>
          ) : null}
        </Carousel>
      ) : null}
    </section>
  );
}
