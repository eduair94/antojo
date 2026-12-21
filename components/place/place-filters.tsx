import { Search } from 'lucide-react';
import { Check, Field } from '@/components/search/form-fields';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import type { PlaceFacets } from '@/lib/catalog';
import { cityName, count } from '@/lib/format';
import { KINDS, type DirectorySearch } from '@/lib/places';

const SORT_OPTIONS = [
  { value: 'mejores', label: 'Mejor puntuados' },
  { value: 'populares', label: 'Más opiniones' },
  { value: 'nombre', label: 'Por nombre' },
] as const;

const SORT_VALUE: Record<DirectorySearch['sort'], string> = { score: 'mejores', reviews: 'populares', name: 'nombre' };

/** Plain GET form for /restaurantes: works without JavaScript. */
export function PlaceFilters({ search, cities: all }: { search: DirectorySearch; cities: PlaceFacets['cities'] }) {
  const cities = all.filter((city) => city.places >= 3 || city.city === search.city);
  return (
    <form action="/restaurantes" method="get" className="grid gap-4 rounded-xl border border-border bg-card p-4 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_1fr] lg:items-end">
      <Field id="lugar-q" label="Nombre o tipo de comida">
        <Input id="lugar-q" name="q" type="search" defaultValue={search.q} placeholder="Tsubo, peruana, chivitos…" className="h-10" />
      </Field>
      <Field id="lugar-ciudad" label="Ciudad">
        <NativeSelect id="lugar-ciudad" name="ciudad" defaultValue={search.city ?? ''} className="h-10">
          <option value="">Todo Uruguay</option>
          {search.city && !cities.some((city) => city.city === search.city) ? <option value={search.city}>{cityName(search.city)}</option> : null}
          {cities.map((city) => (
            <option key={city.city} value={city.city}>
              {city.name} ({count(city.places)})
            </option>
          ))}
        </NativeSelect>
      </Field>
      <Field id="lugar-tipo" label="Tipo">
        <NativeSelect id="lugar-tipo" name="tipo" defaultValue={search.kind?.slug ?? ''} className="h-10">
          <option value="">Todos</option>
          {KINDS.map((kind) => (
            <option key={kind.slug} value={kind.slug}>
              {kind.label}
            </option>
          ))}
        </NativeSelect>
      </Field>
      <Field id="lugar-orden" label="Orden">
        <NativeSelect id="lugar-orden" name="orden" defaultValue={SORT_VALUE[search.sort]} className="h-10">
          {SORT_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </NativeSelect>
      </Field>
      <div className="flex flex-wrap items-center justify-between gap-3 sm:col-span-2 lg:col-span-4">
        <Check id="lugar-envio" name="envio" label="Solo con delivery (los que están en PedidosYa)" checked={search.delivery} />
        <Check id="lugar-fuera" name="fuera" label="Solo los que no están en apps de delivery" checked={search.offApp} />
        <Check id="lugar-carta" name="carta" label="Solo los que publican su carta con precios" checked={search.withMenu} />
        <Check id="lugar-sincarta" name="sincarta" label="Solo los que todavía no tienen carta acá" checked={search.withoutMenu} />
        <Button type="submit" className="h-10">
          <Search aria-hidden="true" />
          Buscar lugares
        </Button>
      </div>
    </form>
  );
}
