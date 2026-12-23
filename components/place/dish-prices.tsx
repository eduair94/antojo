import Link from 'next/link';
import { SectionHeading } from '@/components/layout/page-header';
import type { PriceSummary } from '@/lib/catalog';
import type { Dish } from '@/lib/dish';
import { count, price } from '@/lib/format';

/** Fewer places than this selling a dish in the city, and its median says little. */
const MIN_PLACES = 5;

/** What a few dishes cost in a city: the median and the cheapest, each linking to who sells it. Renders nothing without enough places. */
export function DishPrices({ city, prices }: { city: { slug: string; name: string }; prices: { dish: Dish; summary: PriceSummary | null }[] }) {
  // Dishes sold by the piece mix a single unit with a tray of thirty: no one price sums them up.
  const shown = prices.flatMap(({ dish, summary }) => (summary && summary.median != null && summary.vendors >= MIN_PLACES && !dish.byUnit ? [{ dish, summary }] : []));
  if (shown.length === 0) return null;
  return (
    <section aria-labelledby="precios" className="mb-12">
      <SectionHeading id="precios" title={`Cuánto cuesta en ${city.name}`} lede="Precio del medio de todos los lugares de la ciudad que venden el plato en su carta de delivery." />
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {shown.map(({ dish, summary }) => (
          <li key={dish.slug}>
            <Link
              href={`/plato/${dish.slug}/${city.slug}`}
              className="flex h-full flex-col gap-1 rounded-xl border border-border bg-card p-4 transition-colors hover:border-primary/40 hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
            >
              <span className="font-bold">{dish.name}</span>
              <span className="tabular text-2xl font-bold text-ember">{price(summary.median)}</span>
              <span className="tabular text-sm text-muted-foreground">
                Desde {price(summary.min)} en {count(summary.vendors)} lugares
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
