import { ChevronDown } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { RADII, RARITIES, SORTS, UNITS, advancedCount, effectiveSort, searchHref, type SearchState, type Sort } from '@/lib/search';
import {
  CATEGORIES,
  CUISINES,
  DIETS,
  DRINK_TYPES,
  DRINK_TYPE_SLUGS,
  NON_DISH_CATEGORIES,
  CATEGORY_SLUGS,
  CUISINE_SLUGS,
  DIET_SLUGS,
  type DrinkTypeSlug,
} from '@/lib/taxonomy/schema';
import { count } from '@/lib/format';
import { ChoiceList, ChoicePills, Field, Toggle } from './form-fields';
import { LocateButton } from './locate-button';
import { TrackedFilterForm } from './tracked-form';

interface Props {
  state: SearchState;
  hasPoint: boolean;
  /** Zone currently searched, preselected in the picker. */
  zoneValue?: string;
  zoneGroups: { label: string; options: { value: string; label: string }[] }[];
  /** Makes ids unique when the form is rendered twice (sidebar and phone sheet). */
  idPrefix: string;
  /** Apply each pill, switch or select at once (the sidebar); the phone sheet waits for its button. */
  autoApply?: boolean;
}

/** A titled group of fields inside the form. */
function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="space-y-4">
      <legend className="mb-3 text-xs font-semibold tracking-wide text-muted-foreground uppercase">{title}</legend>
      {children}
    </fieldset>
  );
}

/** Dish types shown before "Ver todos": the ones people search most. */
const TOP_CATEGORIES = 8;
/** Kinds of drink people look for most; the rest fold under "Ver los N tipos". */
const TOP_DRINKS: readonly DrinkTypeSlug[] = ['cervezas', 'vinos', 'tragos', 'gaseosas', 'jugos', 'licuados', 'cafe'];
const MORE_DRINKS = DRINK_TYPE_SLUGS.filter((slug) => !TOP_DRINKS.includes(slug));
const drinkChoice = (slug: DrinkTypeSlug) => ({ value: slug, label: DRINK_TYPES[slug] });

/**
 * Every search filter as a plain GET form: it works without JavaScript and
 * each result page is a shareable URL. Laid out like the delivery apps'
 * filter panels, with the dish first because finding dishes is the point of
 * the site: rarity, type of food and cuisine, then price, place, order and
 * the everyday switches. Exact radius, pieces per line and diet sit in a
 * folded "Más filtros" that opens by itself when one of them is applied.
 * Dish filters come from the AI classification of the menus.
 * `autoApply` (the sidebar) applies each pill, switch or select at once.
 */
export function SearchFilters({ state, hasPoint, zoneValue, zoneGroups, idPrefix, autoApply = false }: Props) {
  const id = (name: string) => `${idPrefix}${name}`;
  const advanced = advancedCount(state);
  const categories = CATEGORY_SLUGS.filter((slug) => !NON_DISH_CATEGORIES.has(slug));
  const moreCategories = categories.slice(TOP_CATEGORIES);
  const categoryChoice = (slug: (typeof categories)[number]) => ({ value: slug, label: CATEGORIES[slug] });
  return (
    // Keyed by the URL so the uncontrolled fields reset when the search changes elsewhere (a chip removed, "Limpiar").
    <TrackedFilterForm key={searchHref(state)} action="/buscar" method="get" aria-label="Filtros de búsqueda" className="space-y-7" autoApply={autoApply}>
      {state.q ? <input type="hidden" name="q" value={state.q} /> : null}
      {state.lat && state.lng ? (
        <>
          <input type="hidden" name="lat" value={state.lat} />
          <input type="hidden" name="lng" value={state.lng} />
          {state.envio ? <input type="hidden" name="envio" value="1" /> : null}
        </>
      ) : null}

      <Group title="Qué plato">
        <ChoicePills
          name="rareza"
          legend="Rareza"
          value={state.rareza ?? ''}
          options={[{ value: '', label: 'Todos' }, ...Object.entries(RARITIES).map(([value, label]) => ({ value, label }))]}
        />
        <ChoicePills
          name="cat"
          legend="Tipo de comida"
          value={state.cat ?? ''}
          options={[{ value: '', label: 'Todos' }, ...categories.slice(0, TOP_CATEGORIES).map(categoryChoice)]}
        />
        <details open={Boolean(state.cat && moreCategories.includes(state.cat))} className="group/more -mt-2">
          <summary className="inline-flex min-h-9 cursor-pointer list-none items-center gap-1 text-sm font-medium text-primary hover:underline [&::-webkit-details-marker]:hidden">
            Ver los {count(categories.length)} tipos
            <ChevronDown className="size-4 transition-transform duration-200 group-open/more:rotate-180" aria-hidden="true" />
          </summary>
          <ChoicePills name="cat" legend="Más tipos de comida" className="mt-2 [&_legend]:sr-only" value={state.cat ?? ''} options={moreCategories.map(categoryChoice)} />
        </details>
        <Field id={id('cocina')} label="Cocina">
          <NativeSelect id={id('cocina')} name="cocina" defaultValue={state.cocina ?? ''}>
            <option value="">Todas las cocinas</option>
            {CUISINE_SLUGS.map((slug) => (
              <option key={slug} value={slug}>
                {CUISINES[slug]}
              </option>
            ))}
          </NativeSelect>
        </Field>
      </Group>

      <Group title="Bebidas">
        <ChoicePills name="bebida" legend="Tipo de bebida" value={state.bebida ?? ''} options={[{ value: '', label: 'Todas' }, ...TOP_DRINKS.map(drinkChoice)]} />
        <details open={Boolean(state.bebida && MORE_DRINKS.includes(state.bebida))} className="group/more -mt-2">
          <summary className="inline-flex min-h-9 cursor-pointer list-none items-center gap-1 text-sm font-medium text-primary hover:underline [&::-webkit-details-marker]:hidden">
            Ver los {count(DRINK_TYPE_SLUGS.length)} tipos
            <ChevronDown className="size-4 transition-transform duration-200 group-open/more:rotate-180" aria-hidden="true" />
          </summary>
          <ChoicePills name="bebida" legend="Más tipos de bebida" className="mt-2 [&_legend]:sr-only" value={state.bebida ?? ''} options={MORE_DRINKS.map(drinkChoice)} />
        </details>
      </Group>

      <Group title="Precio">
        <div className="grid grid-cols-2 gap-3">
          <Field id={id('min')} label="Desde">
            <Input id={id('min')} type="number" name="min" min={0} step={10} inputMode="numeric" placeholder="$ 0" defaultValue={state.min} />
          </Field>
          <Field id={id('max')} label="Hasta">
            <Input id={id('max')} type="number" name="max" min={0} step={10} inputMode="numeric" placeholder="$ sin límite" defaultValue={state.max} />
          </Field>
        </div>
      </Group>

      <Group title="Dónde">
        <Field id={id('zona')} label="Barrio o ciudad">
          <NativeSelect id={id('zona')} name="zona" defaultValue={state.lat ? '' : (zoneValue ?? '')}>
            {state.lat ? <option value="">{state.envio ? 'Tu dirección' : 'Cerca tuyo'}</option> : null}
            {zoneGroups.map((group) => (
              <optgroup key={group.label} label={group.label}>
                {group.options.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </optgroup>
            ))}
          </NativeSelect>
        </Field>
        <LocateButton />
      </Group>

      <Group title="Ordenar por">
        <ChoiceList
          name="orden"
          legend="Orden de los resultados"
          value={state.orden ?? ''}
          options={[
            // No choice: the newest lines without words, the nearest or cheapest with them (lib/search effectiveSort).
            { value: '', label: `Recomendado (${SORTS[effectiveSort({ ...state, orden: undefined }, hasPoint)].toLowerCase()})` },
            ...(Object.keys(SORTS) as Sort[]).filter((key) => key !== 'distance' || hasPoint).map((key) => ({ value: key, label: SORTS[key] })),
          ]}
        />
      </Group>

      <Group title="Opciones">
        <div className="-my-1">
          <Toggle id={id('oferta')} name="oferta" label="Con descuento" checked={state.oferta} />
          <Toggle id={id('foto')} name="foto" label="Con foto" checked={state.foto} />
          <Toggle id={id('directo')} name="directo" label="Pedido directo al local" hint="Con teléfono o WhatsApp" checked={state.directo} />
        </div>
      </Group>

      <details open={advanced > 0} className="group/advanced rounded-xl border border-border bg-card">
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 rounded-xl px-4 text-sm font-semibold focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none [&::-webkit-details-marker]:hidden">
          <span>
            Más filtros
            {advanced > 0 ? <span className="ml-2 rounded-full bg-primary px-2 py-0.5 text-xs text-primary-foreground">{advanced}</span> : null}
          </span>
          <ChevronDown className="size-4 transition-transform duration-200 group-open/advanced:rotate-180" aria-hidden="true" />
        </summary>
        <div className="space-y-4 border-t border-border px-4 pt-4 pb-5">
          <Field id={id('radio')} label="Radio">
            <NativeSelect id={id('radio')} name="radio" defaultValue={state.radio ?? ''}>
              <option value="">{hasPoint ? 'Automático' : 'Toda la zona'}</option>
              {RADII.map((km) => (
                <option key={km} value={km}>
                  {km} km
                </option>
              ))}
            </NativeSelect>
          </Field>
          <Field id={id('unidades')} label="Unidades" hint="Cuántas piezas trae cada producto: x6, docena…">
            <NativeSelect id={id('unidades')} name="unidades" defaultValue={state.unidades ?? ''}>
              <option value="">Cualquier cantidad</option>
              {Object.entries(UNITS).map(([value, range]) => (
                <option key={value} value={value}>
                  {range.label}
                </option>
              ))}
            </NativeSelect>
          </Field>
          <ChoicePills
            name="dieta"
            legend="Dieta"
            value={state.dieta ?? ''}
            options={[{ value: '', label: 'Cualquiera' }, ...DIET_SLUGS.map((slug) => ({ value: slug, label: DIETS[slug] }))]}
          />
          <p className="-mt-2 text-xs text-muted-foreground">Solo cuando la carta lo dice.</p>
        </div>
      </details>

      {/* The sidebar applies as you pick (typed prices apply with Enter); the phone sheet keeps its button in reach while scrolling. */}
      <div className={autoApply ? 'flex gap-2' : 'sticky bottom-0 -mx-4 flex gap-2 border-t border-border bg-popover px-4 py-3'}>
        <Button type="submit" variant="ember" className={autoApply ? 'sr-only' : 'flex-1'}>
          Ver resultados
        </Button>
        <Button variant={autoApply ? 'outline' : 'ghost'} asChild className={autoApply ? 'w-full' : undefined}>
          <Link href={searchHref({ q: state.q, envio: false, foto: false, oferta: false, directo: false, pagina: 1 })}>Limpiar filtros</Link>
        </Button>
      </div>
    </TrackedFilterForm>
  );
}
