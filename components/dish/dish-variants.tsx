import Link from 'next/link';
import { ChipList } from '@/components/layout/chip-list';
import { SectionHeading } from '@/components/layout/page-header';
import { variantsOf, type Dish } from '@/lib/dish';
import { dishPath } from '@/lib/dish-path';
import { count, price } from '@/lib/format';
import { CATEGORIES } from '@/lib/taxonomy/schema';

/** The most sold ones: "Pizza" has hundreds, and the whole list is a tap away. */
const SHOWN = 40;

/**
 * The variants of a base dish ("Empanadas": carne, pollo, jamón y queso), or
 * on a variant's page the other ones of its family, each with the places that
 * sell it and its usual price. Nothing for a dish without a family.
 */
export function DishVariants({ dish }: { dish: Dish }) {
  const variants = variantsOf(dish);
  if (variants.length === 0) return null;
  const base = dish.family?.name ?? dish.name;
  const title = dish.family ? `Otras variantes de ${base.toLowerCase()}` : `Variantes de ${base.toLowerCase()}`;
  const cut = variants.length > SHOWN;
  return (
    <section aria-labelledby="variantes" className="mb-10">
      <SectionHeading
        id="variantes"
        title={title}
        lede={`${cut ? `Las ${SHOWN} más vendidas de ${count(variants.length)}` : 'De la más vendida a la menos'}: en cuántos lugares está cada una y su precio mediano en Uruguay.`}
        action={
          cut ? (
            <Link href={`/categoria/${dish.category}`} className="inline-flex min-h-10 items-center text-sm font-medium text-primary underline-offset-4 hover:underline">
              Todo {CATEGORIES[dish.category].toLowerCase()}
            </Link>
          ) : undefined
        }
      />
      <ChipList
        label={title}
        rows={dish.family ? 2 : 3}
        items={variants.slice(0, SHOWN).map(({ slug, label, vendors, median }) => ({
          href: dishPath({ slug, drinkType: null }),
          label,
          meta: [vendors > 0 ? count(vendors) : null, median == null ? null : price(median)].filter(Boolean).join(' · ') || undefined,
        }))}
      />
    </section>
  );
}
