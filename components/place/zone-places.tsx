import Link from 'next/link';
import { Notice, SectionHeading } from '@/components/layout/page-header';
import type { ZonePlaces } from '@/lib/zone-places';
import { cityName, count } from '@/lib/format';
import { kindPath } from '@/lib/places';
import { PlaceList } from './place-list';

/** The best rated places to eat around a barrio, and the best of the kinds people look for by barrio ("bares en Pocitos"). */
export function ZonePlacesView({ name, city, places }: { name: string; city: string; places: ZonePlaces }) {
  const { best, kinds, radiusKm } = places;
  const around = `a menos de ${radiusKm} km del centro de ${name}`;
  return (
    <>
      <section aria-labelledby="mejores" className="mb-12">
        <SectionHeading
          id="mejores"
          title={`Los mejor puntuados de ${name}`}
          lede={
            best.ok
              ? `${count(best.value.total)} ${best.value.total === 1 ? 'lugar' : 'lugares'} para comer ${around}. Puntaje de Google Maps, pesado por la cantidad de opiniones.`
              : undefined
          }
        />
        {!best.ok ? (
          <Notice report>No pudimos leer los lugares en este momento. Probá de nuevo en un rato.</Notice>
        ) : best.value.items.length === 0 ? (
          <Notice>Google Maps no lista lugares para comer {around}.</Notice>
        ) : (
          <PlaceList places={best.value.items} caption={`Mejor puntuados en ${name}`} />
        )}
      </section>

      {kinds.length > 0 ? (
        <div className="mb-12 grid gap-x-8 gap-y-10 lg:grid-cols-2">
          {kinds.map(({ kind, total, items }) => (
            <section key={kind.kind} aria-labelledby={kind.slug} className="min-w-0">
              <SectionHeading
                id={kind.slug}
                title={`${kind.heading ?? kind.label} en ${name}`}
                lede={`${count(total)} ${around}.`}
                action={
                  // The circle can reach another city; its places do not prove this one has the kind.
                  items.some((place) => place.city === city) ? (
                    <Link href={kindPath(city, kind.kind)} className="inline-flex min-h-10 items-center text-sm font-medium text-primary underline underline-offset-4">
                      Todo {cityName(city)}
                    </Link>
                  ) : null
                }
              />
              <PlaceList places={items} caption={`${kind.heading ?? kind.label} en ${name}`} />
            </section>
          ))}
        </div>
      ) : null}
    </>
  );
}
