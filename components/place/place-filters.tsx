import { Search } from 'lucide-react';
import { AppliedFilters } from '@/components/search/applied-filters';
import { FilterSheet } from '@/components/search/filter-sheet';
import { CheckPills, DIET_HINT, Field, Toggle } from '@/components/search/form-fields';
import { SortSelect } from '@/components/search/sort-select';
import { TrackedFilterForm } from '@/components/search/tracked-form';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import type { PlaceFacets } from '@/lib/catalog';
import { cityName, count } from '@/lib/format';
import { DIETS, DIET_SLUGS } from '@/lib/taxonomy/schema';
import { DIRECTORY_SORTS, KINDS, directoryChips, directoryFields, directoryHref, directorySortWord, type DirectorySearch } from '@/lib/places';

const WORDS_ID = 'lugar-q';
const PANEL_FIELDS = ['ciudad', 'tipo', 'envio', 'fuera', 'carta', 'sincarta'];

function HiddenFields({ search, without }: { search: DirectorySearch; without: readonly string[] }) {
  return directoryFields(search, without).map(([name, value]) => <input key={name} type="hidden" name={name} value={value} />);
}

/** City, kind of place, delivery and menu: the form inside the drawer (`id` starts the ids of its fields). */
function PanelForm({ id, search, cities: all }: { id: string; search: DirectorySearch; cities: PlaceFacets['cities'] }) {
  const cities = all.filter((city) => city.places >= 3 || city.city === search.city);
  return (
    <TrackedFilterForm action="/restaurantes" method="get" className="space-y-5 pb-4" carry={WORDS_ID}>
      <HiddenFields search={search} without={PANEL_FIELDS} />
      <Field id={`${id}-ciudad`} label="Ciudad">
        <NativeSelect id={`${id}-ciudad`} name="ciudad" defaultValue={search.city ?? ''}>
          <option value="">Todo Uruguay</option>
          {search.city && !cities.some((city) => city.city === search.city) ? <option value={search.city}>{cityName(search.city)}</option> : null}
          {cities.map((city) => (
            <option key={city.city} value={city.city}>
              {city.name} ({count(city.places)})
            </option>
          ))}
        </NativeSelect>
      </Field>
      <Field id={`${id}-tipo`} label="Tipo de lugar">
        <NativeSelect id={`${id}-tipo`} name="tipo" defaultValue={search.kind?.slug ?? ''}>
          <option value="">Todos</option>
          {KINDS.map((kind) => (
            <option key={kind.slug} value={kind.slug}>
              {kind.label}
            </option>
          ))}
        </NativeSelect>
      </Field>
      {/* Answered by the diet's own page, which knows each place's menu (app/restaurantes sends it there). */}
      <CheckPills name="dieta" legend="Con opciones en su carta" value={[]} hint={DIET_HINT} options={DIET_SLUGS.map((value) => ({ value, label: DIETS[value] }))} />
      <div className="space-y-1">
        <Toggle id={`${id}-envio`} name="envio" label="Con delivery" hint="Los que están en PedidosYa." checked={search.delivery} />
        <Toggle id={`${id}-fuera`} name="fuera" label="Fuera de apps de delivery" hint="Para pedirles directo." checked={search.offApp} />
        <Toggle id={`${id}-carta`} name="carta" label="Con carta y precios" hint="Publicados por el propio lugar." checked={search.withMenu} />
        <Toggle id={`${id}-sincarta`} name="sincarta" label="Sin carta todavía" hint="Los que no tienen ninguna acá." checked={search.withoutMenu} />
      </div>
      <Button type="submit" variant="ember" className="w-full">
        Ver lugares
      </Button>
    </TrackedFilterForm>
  );
}

/**
 * The controls of /restaurantes: the words, then one line with "Filtros" (a
 * drawer) and the order, then what is chosen. The places start right below.
 * Forms are plain GET forms; each is keyed by the URL so its fields follow a
 * search changed elsewhere (a chip taken off, the back button).
 */
export function PlaceFilters({ search, cities }: { search: DirectorySearch; cities: PlaceFacets['cities'] }) {
  const chips = directoryChips(search);
  const key = directoryHref(search);
  return (
    <div role="search" aria-label="Buscar lugares" className="space-y-2">
      <div className="flex flex-wrap gap-2">
        <TrackedFilterForm key={`q-${search.q ?? ''}`} action="/restaurantes" method="get" className="flex w-full gap-2 sm:w-auto sm:min-w-72 sm:flex-1">
          <HiddenFields search={search} without={['q']} />
          <label htmlFor={WORDS_ID} className="sr-only">
            Nombre o tipo de comida
          </label>
          <Input
            id={WORDS_ID}
            name="q"
            type="search"
            enterKeyHint="search"
            defaultValue={search.q}
            placeholder="Nombre o comida: Tsubo, peruana…"
            className="h-10 min-w-0 flex-1 bg-card"
          />
          <Button type="submit" size="icon" className="size-10" aria-label="Buscar lugares">
            <Search aria-hidden="true" />
          </Button>
        </TrackedFilterForm>
        <FilterSheet active={chips.length} side="right" description="Ciudad, tipo de lugar, dieta, delivery y carta.">
          <PanelForm key={key} id="lugar" search={search} cities={cities} />
        </FilterSheet>
        <TrackedFilterForm
          key={`orden-${key}`}
          action="/restaurantes"
          method="get"
          aria-label="Orden de los lugares"
          className="min-w-0 flex-1 sm:flex-none"
          carry={WORDS_ID}
          autoApply
        >
          <HiddenFields search={search} without={['orden']} />
          <SortSelect id="lugar-orden" name="orden" defaultValue={directorySortWord(search.sort)} options={DIRECTORY_SORTS} />
          <noscript>
            <Button type="submit" variant="outline" className="mt-2">
              Ordenar
            </Button>
          </noscript>
        </TrackedFilterForm>
      </div>
      <AppliedFilters filters={chips} />
      {/* The drawer opens only with JavaScript: without it, the same form in the page. */}
      <noscript>
        <PanelForm id="lugar-sinjs" search={search} cities={cities} />
      </noscript>
    </div>
  );
}
