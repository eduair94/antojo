import { ArrowRight } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { DishGrid } from '@/components/dish/dish-card';
import { Breadcrumbs } from '@/components/layout/breadcrumbs';
import { ChipList } from '@/components/layout/chip-list';
import { PageHeader, SectionHeading } from '@/components/layout/page-header';
import { Button } from '@/components/ui/button';
import { allDishPages, type Dish } from '@/lib/dish';
import { DIET_PAGES } from '@/lib/diet-pages';
import { count } from '@/lib/format';
import { parseSearch, searchHref } from '@/lib/search';
import { CATEGORIES, CATEGORY_SLUGS, DIET_SLUGS, NON_DISH_CATEGORIES } from '@/lib/taxonomy/schema';
import { pageMetadata } from '@/lib/seo';

export const revalidate = 1800;

const PER_CATEGORY = 8;

export function generateMetadata(): Metadata {
  return pageMetadata({
    title: 'Todos los platos de Uruguay y cuánto cuestan',
    description: `Los ${count(allDishPages().length)} platos del directorio, de la milanesa al ramen: cuántos lugares los venden en Uruguay y su precio típico.`,
    path: '/platos',
  });
}

export default function DishesPage() {
  const dishes = allDishPages();
  const groups = CATEGORY_SLUGS.filter((slug) => !NON_DISH_CATEGORIES.has(slug))
    .map((slug) => ({ slug, dishes: dishes.filter((dish) => dish.category === slug).sort(byPlaces) }))
    .filter((group) => group.dishes.length > 0)
    .sort((a, b) => b.dishes.length - a.dishes.length);

  return (
    <>
      <Breadcrumbs
        items={[
          { name: 'Inicio', href: '/' },
          { name: 'Platos', href: '/platos' },
        ]}
      />
      <PageHeader title="Todos los platos" lede={`${count(dishes.length)} platos, cada uno con los lugares que lo venden ordenados por precio. Los números son de todo Uruguay.`} />
      <nav aria-label="Platos según la dieta" className="mb-4">
        <ChipList items={DIET_SLUGS.map((diet) => ({ href: searchHref(parseSearch({ dieta: diet })), label: `Platos ${DIET_PAGES[diet].dishes}` }))} />
      </nav>
      <nav aria-label="Tipos de comida" className="mb-10">
        <ChipList label="Tipos de comida" rows={3} items={groups.map((group) => ({ href: `#${group.slug}`, label: CATEGORIES[group.slug], meta: count(group.dishes.length) }))} />
      </nav>
      {groups.map((group) => (
        <section key={group.slug} id={group.slug} aria-labelledby={`cat-${group.slug}`} className="mb-12 scroll-mt-[calc(var(--header-h)+1rem)]">
          <SectionHeading
            id={`cat-${group.slug}`}
            title={CATEGORIES[group.slug]}
            action={
              group.dishes.length > PER_CATEGORY ? (
                <Button variant="outline" asChild>
                  <Link href={`/categoria/${group.slug}`}>
                    Los {count(group.dishes.length)} platos <ArrowRight />
                  </Link>
                </Button>
              ) : undefined
            }
          />
          <DishGrid dishes={group.dishes.slice(0, PER_CATEGORY)} />
        </section>
      ))}
    </>
  );
}

function byPlaces(a: Dish, b: Dish) {
  return Number(b.curated) - Number(a.curated) || b.vendors - a.vendors;
}
