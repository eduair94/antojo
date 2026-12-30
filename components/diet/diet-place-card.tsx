import { MapPin, Star, TriangleAlert } from 'lucide-react';
import Link from 'next/link';
import { COELIAC_WARNINGS, DietIcon } from '@/components/dish/diet-tags';
import { EntryMark } from '@/components/tops/entry-mark';
import { DIET_PAGES, dietParam } from '@/lib/diet-pages';
import type { ListedDietPlace } from '@/lib/diet-places';
import { cityName, count, distance, price } from '@/lib/format';
import { kindBySlug } from '@/lib/places';
import { DIETS, type DietSlug } from '@/lib/taxonomy/schema';

/** A place with something for a diet: who it is, some of what it has with its price, and what its menu warns. The whole card opens the place on its menu, with only the lines for that diet. */
export function DietPlaceCard({ place, diet, withCity }: { place: ListedDietPlace; diet: DietSlug; withCity: boolean }) {
  const { path, name, logo, city, street, kind, rating, dedicated, options, more, also, examples, apt, warned } = place;
  const page = DIET_PAGES[diet];
  const about = [kindBySlug(kind ?? undefined)?.one, distance(place.distance)].filter(Boolean).join(' · ');
  const where = [street, withCity ? cityName(city) : null].filter(Boolean).join(', ');
  // Vegan food is vegetarian: beside it the word adds nothing.
  const others = also.filter((other) => !(diet === 'vegano' && other === 'vegetariano'));
  return (
    <article className="relative flex h-full w-full min-w-0 flex-col gap-3 rounded-xl border border-border bg-card p-4 transition-colors focus-within:ring-3 focus-within:ring-ring/50 hover:border-primary/40">
      <header className="flex items-start gap-3">
        <EntryMark entry={{ name, logo }} />
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex items-start justify-between gap-3">
            <h2 className="min-w-0 text-lg leading-snug font-bold break-words">
              <Link href={options > 0 ? `${path}${dietParam([diet])}#carta` : path} prefetch={false} className="outline-none after:absolute after:inset-0 after:rounded-xl">
                {name}
              </Link>
            </h2>
            {rating ? (
              <span className="tabular mt-0.5 inline-flex shrink-0 items-center gap-1 text-sm">
                <Star className="size-4 fill-gilt text-gilt" aria-hidden="true" />
                <span className="sr-only">Puntaje:</span>
                {rating}
              </span>
            ) : null}
          </div>
          {about ? <p className="text-sm text-muted-foreground">{about}</p> : null}
          {where ? (
            <p className="flex items-center gap-1 text-sm text-muted-foreground">
              <MapPin className="size-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">{where}</span>
            </p>
          ) : null}
          {dedicated ? (
            <p className="flex items-center gap-1.5 text-sm font-semibold text-primary">
              <DietIcon diet={diet} className="size-4 shrink-0" />
              {page.dedicated}
            </p>
          ) : null}
        </div>
      </header>

      {examples.length > 0 ? (
        <ul className="flex-1 space-y-1.5 border-t border-border pt-3 text-sm">
          {examples.map((example, index) => (
            <li key={index} className="flex items-baseline justify-between gap-3">
              <span className="min-w-0">
                <span className="line-clamp-2 break-words">{example.name}</span>
                {example.coeliac && example.coeliac !== 'apto' ? <span className="block text-xs font-semibold text-ember">{COELIAC_WARNINGS[example.coeliac]}</span> : null}
              </span>
              {example.price != null ? <span className="tabular shrink-0 font-semibold">{price(example.price)}</span> : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className="flex-1 border-t border-border pt-3 text-sm text-muted-foreground">No tenemos su carta con platos marcados. Llamá para saber qué hay.</p>
      )}

      <footer className="space-y-1 text-sm">
        {options > 0 ? (
          <p className="font-medium">
            {more ? 'Al menos ' : ''}
            {options === 1 ? `1 opción ${page.one}` : `${count(options)} opciones ${page.word}`}
          </p>
        ) : null}
        {others.length > 0 ? <p className="text-muted-foreground">También: {others.map((other) => DIETS[other].toLowerCase()).join(', ')}</p> : null}
        {apt ? <p>Su carta dice que {apt === options ? (options === 1 ? 'es apta' : 'son aptas') : apt === 1 ? '1 es apta' : `${apt} son aptas`} para celíacos</p> : null}
        {warned ? (
          <p className="flex items-start gap-1.5 font-semibold text-ember">
            <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            Su carta avisa que {warned === options ? 'no' : warned === 1 ? '1 no' : `${warned} no`}{' '}
            {warned === 1 || (warned === options && options === 1) ? 'es apta' : 'son aptas'} para celíacos o puede haber trazas
          </p>
        ) : null}
      </footer>
    </article>
  );
}
