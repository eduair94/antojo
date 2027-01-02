import { ChipList } from '@/components/layout/chip-list';
import { Breadcrumbs } from '@/components/layout/breadcrumbs';
import { PageHeader, SectionHeading } from '@/components/layout/page-header';
import { DishPreviews } from '@/components/preview/previews';
import { ZonePlacesView } from '@/components/place/zone-places';
import { SearchBox } from '@/components/search/search-box';
import type { Zone } from '@/lib/catalog';
import { curatedDishes } from '@/lib/dish';
import { zoneLabel, zonePath, zoneSlug } from '@/lib/location';
import { toPreviewDish } from '@/lib/preview';
import type { ZonePlaces } from '@/lib/zone-places';
import { DishCard } from './dish-card';

/** Dishes shown as cards on a place's page; the rest go as links. */
const FEATURED = ['milanesa-napolitana', 'chivito-al-pan', 'pizza-muzzarella', 'hamburguesa', 'empanadas', 'milanesa-al-pan', 'rolls-de-sushi', 'ravioles'];

/**
 * A city or barrio: links to every curated dish in that place and a search
 * scoped to it. A barrio also lists its restaurants (`places`); a city has a
 * page of its own for that (/restaurantes/<ciudad>).
 */
export function ZoneView({ zone, parent, places }: { zone: Zone; parent?: { name: string; href: string }; places?: ZonePlaces }) {
  const dishes = curatedDishes();
  const featured = FEATURED.map((slug) => dishes.find((dish) => dish.slug === slug)!).filter(Boolean);
  const isBarrio = zone.kind !== 'city';
  const scope = isBarrio ? `a 2 km de ${zone.name}` : `en ${zone.name}`;
  const slug = zoneSlug(zone);

  return (
    <>
      <Breadcrumbs
        items={[{ name: 'Inicio', href: '/' }, { name: 'Barrios y ciudades', href: '/barrios' }, ...(parent ? [parent] : []), { name: zone.name, href: zonePath(zone) }]}
      />
      <PageHeader
        title={`${places ? 'Restaurantes' : 'Comer'} en ${zoneLabel(zone)}`}
        lede={
          places
            ? `Los lugares para comer mejor puntuados del barrio, y el precio de cada plato ${scope}, del más barato al más caro.`
            : `Cada plato ${scope}: los lugares que lo venden, ordenados por precio, con la distancia a cada uno.`
        }
      >
        <SearchBox hidden={{ zona: slug }} className="max-w-xl" size="lg" />
      </PageHeader>

      <section aria-labelledby="destacados" className="mb-10">
        <SectionHeading id="destacados" title={`Los clásicos ${scope}`} />
        <DishPreviews dishes={featured.map((dish) => toPreviewDish(dish, `/plato/${dish.slug}/${slug}`))}>
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
            {featured.map((dish) => (
              <li key={dish.slug}>
                <DishCard dish={dish} href={`/plato/${dish.slug}/${slug}`} zone={zone.name} />
              </li>
            ))}
          </ul>
        </DishPreviews>
      </section>

      {places ? <ZonePlacesView name={zone.name} city={zone.city} places={places} /> : null}

      <section aria-labelledby="todos">
        <SectionHeading id="todos" title={`Más platos ${scope}`} />
        <ChipList items={dishes.filter((dish) => !FEATURED.includes(dish.slug)).map((dish) => ({ href: `/plato/${dish.slug}/${slug}`, label: dish.name }))} />
      </section>
    </>
  );
}
