import { UtensilsCrossed } from 'lucide-react';
import Link from 'next/link';
import { SectionHeading } from '@/components/layout/page-header';
import { Button } from '@/components/ui/button';
import { amount, count } from '@/lib/format';
import type { MenuLine } from '@/lib/menu';
import { isDishProduct } from '@/lib/taxonomy';

/** Dishes shown before the link to the whole menu. */
const SHOWN = 8;

/** The first dishes of a place's menu on the delivery app, for the page of a place that publishes no menu of its own. */
export function MenuPreview({ lines, href, name }: { lines: MenuLine[]; href: string; name: string }) {
  const dishes = lines.filter((line) => isDishProduct(line.name)).slice(0, SHOWN);
  if (dishes.length < 3) return null;
  return (
    <section aria-labelledby="platos" className="mb-10">
      <SectionHeading id="platos" title="Algunos platos y precios" lede="Los primeros de su carta en PedidosYa, con el precio de la app." />
      <ul className="grid gap-x-8 md:grid-cols-2" aria-label={`Platos de ${name}`}>
        {dishes.map((dish) => (
          <li key={dish.id} className="flex items-baseline justify-between gap-4 border-b border-border py-3">
            <span className="min-w-0 leading-snug font-medium break-words">{dish.name}</span>
            <span className="tabular shrink-0 font-bold">{amount(dish.price)}</span>
          </li>
        ))}
      </ul>
      <Button className="mt-4" asChild>
        <Link href={href}>
          <UtensilsCrossed aria-hidden="true" />
          Ver la carta completa ({count(lines.length)})
        </Link>
      </Button>
    </section>
  );
}
