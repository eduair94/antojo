'use client';

import { SlidersHorizontal } from 'lucide-react';
import { useId, useState } from 'react';
import { ChoicePills, Field, Toggle } from '@/components/search/form-fields';
import { MultiSelect } from '@/components/search/multi-select';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import {
  EXPLORER_CHANNELS,
  EXPLORER_KINDS,
  EXPLORER_RARITIES,
  activeExplorerCount,
  type ExplorerChannel,
  type ExplorerFacets,
  type ExplorerFilters,
  type ExplorerKind,
  type ExplorerRarity,
} from '@/lib/dish-filter';
import { count } from '@/lib/format';
import { CATEGORIES, CUISINES, DIETS, DIET_SLUGS, DRINK_TYPES, type CategorySlug, type CuisineSlug, type DrinkTypeSlug } from '@/lib/taxonomy/schema';
import { useOverlayBack } from '@/lib/use-overlay-back';
import { CHANNEL_ICON } from './dish-channels';

/**
 * Every filter of a dish list in one panel, opened from the "Filtros" button:
 * the page keeps a single line of controls and the dishes start right below
 * it. Each choice applies at once to the list behind; the button at the foot
 * says how many are left and closes the panel, as Back does.
 */
export function ExplorerFilterSheet({
  filters,
  facets,
  total,
  update,
  clear,
}: {
  filters: ExplorerFilters;
  /** What this list can be filtered by; an empty facet shows no control. */
  facets: ExplorerFacets;
  /** Dishes that pass the filters now. */
  total: number;
  update: (patch: Partial<ExplorerFilters>) => void;
  clear: () => void;
}) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const active = activeExplorerCount(filters);
  useOverlayBack(open, () => setOpen(false));

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button variant="outline">
          <SlidersHorizontal aria-hidden="true" />
          Filtros
          {active > 0 ? <span className="rounded-full bg-primary px-2 py-0.5 text-xs text-primary-foreground">{active}</span> : null}
        </Button>
      </SheetTrigger>
      <SheetContent side="right" className="gap-0 data-[side=right]:w-full sm:data-[side=right]:w-3/4">
        <SheetHeader className="border-b border-border">
          <SheetTitle>Filtros</SheetTitle>
          <SheetDescription>La lista cambia mientras elegís.</SheetDescription>
        </SheetHeader>
        <div className="min-h-0 flex-1 space-y-6 overflow-y-auto overscroll-contain p-4">
          {facets.kinds.length > 0 ? (
            <ChoicePills
              name={`${id}-que`}
              legend="Platos o bebidas"
              value={filters.que ?? ''}
              // Dishes only: a kind of drink chosen before no longer applies.
              onValueChange={(value) => update({ que: (value || undefined) as ExplorerKind | undefined, bebida: value === 'platos' ? [] : filters.bebida })}
              options={[{ value: '', label: 'Todo' }, ...facets.kinds.map((value) => ({ value, label: EXPLORER_KINDS[value] }))]}
            />
          ) : null}
          {facets.rarities.length > 0 ? (
            <ChoicePills
              name={`${id}-rareza`}
              legend="Rareza"
              value={filters.rareza ?? ''}
              onValueChange={(value) => update({ rareza: (value || undefined) as ExplorerRarity | undefined })}
              options={[{ value: '', label: 'Todos' }, ...facets.rarities.map((value) => ({ value, label: EXPLORER_RARITIES[value] }))]}
            />
          ) : null}
          {facets.channels.length > 0 ? (
            <ChoicePills
              name={`${id}-pedir`}
              legend="Cómo pedirlo"
              value={filters.pedir ?? ''}
              onValueChange={(value) => update({ pedir: (value || undefined) as ExplorerChannel | undefined })}
              options={[
                { value: '', label: 'Da igual' },
                ...facets.channels.map((value) => {
                  const Icon = CHANNEL_ICON[value];
                  return { value, label: EXPLORER_CHANNELS[value], icon: <Icon aria-hidden="true" /> };
                }),
              ]}
            />
          ) : null}
          {facets.categories.length > 0 ? (
            <MultiSelect
              id={`${id}-cat`}
              label="Tipo de comida"
              allLabel="Todos los tipos"
              value={filters.cat}
              onChange={(cat) => update({ cat: cat as CategorySlug[] })}
              options={facets.categories.map(({ value, count: dishes }) => ({ value, label: CATEGORIES[value], count: dishes }))}
            />
          ) : null}
          {/* Drinks show no cuisine: the list would only narrow them by accident. */}
          {facets.cuisines.length > 0 && filters.que !== 'bebidas' ? (
            <MultiSelect
              id={`${id}-cocina`}
              label="Cocina"
              allLabel="Todas las cocinas"
              value={filters.cocina}
              onChange={(cocina) => update({ cocina: cocina as CuisineSlug[] })}
              options={facets.cuisines.map(({ value, count: dishes }) => ({ value, label: CUISINES[value], count: dishes }))}
            />
          ) : null}
          {facets.drinkTypes.length > 0 && filters.que !== 'platos' ? (
            <MultiSelect
              id={`${id}-bebida`}
              label="Tipo de bebida"
              allLabel="Todas las bebidas"
              value={filters.bebida}
              onChange={(bebida) => update({ bebida: bebida as DrinkTypeSlug[] })}
              options={facets.drinkTypes.map(({ value, count: dishes }) => ({ value, label: DRINK_TYPES[value], count: dishes }))}
            />
          ) : null}
          <Field id={`${id}-max`} label="Precio de mercado hasta" hint="La mediana de todos los lugares.">
            <Input
              id={`${id}-max`}
              type="number"
              inputMode="numeric"
              min={0}
              step={50}
              placeholder="$ sin límite"
              className="h-10"
              value={filters.max ?? ''}
              onChange={(event) => update({ max: Number(event.target.value) > 0 ? Math.round(Number(event.target.value)) : undefined })}
            />
          </Field>
          <Field id={`${id}-dieta`} label="Dieta" hint="Solo cuando la carta lo dice.">
            <NativeSelect id={`${id}-dieta`} value={filters.dieta ?? ''} onChange={(event) => update({ dieta: (event.target.value || undefined) as ExplorerFilters['dieta'] })}>
              <option value="">Cualquiera</option>
              {DIET_SLUGS.map((slug) => (
                <option key={slug} value={slug}>
                  {DIETS[slug]}
                </option>
              ))}
            </NativeSelect>
          </Field>
          <Toggle id={`${id}-foto`} label="Solo con foto" checked={filters.foto} onCheckedChange={(foto) => update({ foto })} />
        </div>
        <div className="flex gap-2 border-t border-border p-4">
          <Button variant="ember" className="flex-1" onClick={() => setOpen(false)}>
            Ver resultados ({count(total)})
          </Button>
          <Button variant="ghost" onClick={clear} disabled={active === 0}>
            Limpiar
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
