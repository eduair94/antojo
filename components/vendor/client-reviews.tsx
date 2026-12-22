import { SectionHeading } from '@/components/layout/page-header';
import type { VendorDetail } from '@/lib/catalog';

/** Review dates come as ISO dates or as words relative to when we read them ("Hoy"); only real dates are shown. */
function reviewDate(value: string | null): string | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}/.test(value)) return null;
  return new Date(value).toLocaleDateString('es-UY', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'America/Montevideo' });
}

/** Up to three reviews customers left on the delivery app. */
export function ClientReviews({ reviews }: { reviews: VendorDetail['reviews'] }) {
  if (reviews.length === 0) return null;
  return (
    <section aria-labelledby="opiniones" className="mb-10">
      <SectionHeading id="opiniones" title="Lo que dicen los clientes" lede="Opiniones publicadas en la app de delivery, sin editar." />
      <ul className="grid gap-3 md:grid-cols-3">
        {reviews.slice(0, 3).map((review, index) => (
          <li key={index} className="rounded-xl border border-border bg-card p-4">
            <blockquote className="text-pretty">“{review.text}”</blockquote>
            {reviewDate(review.date) ? <p className="mt-2 text-xs text-muted-foreground">{reviewDate(review.date)}</p> : null}
          </li>
        ))}
      </ul>
    </section>
  );
}
