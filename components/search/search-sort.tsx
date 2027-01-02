import { Button } from '@/components/ui/button';
import { effectiveSort, searchFields, searchHref, sortOptions, type SearchState } from '@/lib/search';
import { SortSelect } from './sort-select';
import { TrackedFilterForm } from './tracked-form';

/**
 * The order of the /buscar results: a choice applies at once and keeps every
 * filter. A plain GET form underneath, with its own button without JavaScript.
 */
export function SearchSort({
  state,
  hasPoint,
  id = 'buscar-orden',
  className,
}: {
  state: SearchState;
  hasPoint: boolean;
  /** Of its own when there are two. */ id?: string;
  className?: string;
}) {
  return (
    // Keyed by the URL so the select follows a search changed elsewhere (back button, a chip removed).
    <TrackedFilterForm key={searchHref(state)} action="/buscar" method="get" aria-label="Orden de los resultados" className={className} autoApply>
      {Object.entries(searchFields(state, { orden: undefined })).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <SortSelect id={id} name="orden" defaultValue={effectiveSort(state, hasPoint)} options={sortOptions(hasPoint)} />
      <noscript>
        <Button type="submit" variant="outline" className="mt-2">
          Ordenar
        </Button>
      </noscript>
    </TrackedFilterForm>
  );
}
