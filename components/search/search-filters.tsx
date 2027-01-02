import { ChevronDown } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { MyCardsButton } from '@/components/cards/my-cards-line';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { APTO_LABEL, coeliacRule } from '@/lib/diet-pages';
import { RADII, RARITIES, UNITS, advancedCount, searchHref, type SearchState } from '@/lib/search';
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
import { CheckPills, ChoicePills, DIET_ASK_HINT, Field, Toggle } from './form-fields';
import { MultiSelect } from './multi-select';
import { LocateButton } from './locate-button';
import { TrackedFilterForm } from './tracked-form';

interface Props {
  state: SearchState;
  hasPoint: boolean;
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

/** Kinds of drink people look for most go first in the list. */
const TOP_DRINKS: readonly DrinkTypeSlug[] = ['cervezas', 'vinos', 'tragos', 'gaseosas', 'jugos', 'licuados', 'cafe'];
const DRINK_ORDER: readonly DrinkTypeSlug[] = [...TOP_DRINKS, ...DRINK_TYPE_SLUGS.filter((slug) => !TOP_DRINKS.includes(slug))];

/**
 * Every search filter as a plain GET form: it works without JavaScript and
 * each result page is a shareable URL. Laid out like the delivery apps'
 * filter panels, with the dish first because finding dishes is the point of
 * the site: rarity, type of food and cuisine, then price, place and the
 * everyday switches (the order has its own select beside the results, `SearchSort`). Type of food, cuisine and kind of drink take several
 * values each, in one folded list (`MultiSelect`). Exact radius and pieces per line sit in a
 * folded "Más filtros" that opens by itself when one of them is applied.
 * Dish filters come from the AI classification of the menus.
 * `autoApply` (the sidebar) applies each pill, switch or select at once.
 */
export function SearchFilters({ state, hasPoint, zoneGroups, idPrefix, autoApply = false }: Props) {
  const id = (name: string) => `${idPrefix}${name}`;
  const advanced = advancedCount(state);
  const categories = CATEGORY_SLUGS.filter((slug) => !NON_DISH_CATEGORIES.has(slug));
  return (
    // Keyed by the URL so the uncontrolled fields reset when the search changes elsewhere (a chip removed, "Limpiar").
    <TrackedFilterForm key={searchHref(state)} action="/buscar" method="get" aria-label="Filtros de búsqueda" className="space-y-7" autoApply={autoApply}>
      {state.q ? <input type="hidden" name="q" value={state.q} /> : null}
      {state.orden ? <input type="hidden" name="orden" value={state.orden} /> : null}
      {state.vista ? <input type="hidden" name="vista" value={state.vista} /> : null}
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
        <MultiSelect
          id={id('cat')}
          name="cat"
          label="Tipo de comida"
          allLabel="Todos los tipos"
          defaultValue={state.cat}
          applyOnClose={autoApply}
          options={categories.map((slug) => ({ value: slug, label: CATEGORIES[slug] }))}
        />
        <MultiSelect
          id={id('cocina')}
          name="cocina"
          label="Cocina"
          allLabel="Todas las cocinas"
          defaultValue={state.cocina}
          applyOnClose={autoApply}
          options={CUISINE_SLUGS.map((slug) => ({ value: slug, label: CUISINES[slug] }))}
        />
        <CheckPills name="dieta" legend="Dieta" hint={DIET_ASK_HINT} value={state.dieta} options={DIET_SLUGS.map((slug) => ({ value: slug, label: DIETS[slug] }))} />
        {state.dieta.includes('sin-tacc') ? <Toggle id={id('apto')} name="apto" label={APTO_LABEL} hint={coeliacRule(true)} checked={state.apto} /> : null}
      </Group>

      <Group title="Bebidas">
        <MultiSelect
          id={id('bebida')}
          name="bebida"
          label="Tipo de bebida"
          allLabel="Todas"
          defaultValue={state.bebida}
          applyOnClose={autoApply}
          options={DRINK_ORDER.map((slug) => ({ value: slug, label: DRINK_TYPES[slug] }))}
        />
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
          <NativeSelect id={id('zona')} name="zona" defaultValue={state.zona ?? ''}>
            {/* A price change must not turn the default into an explicit choice of city. */}
            <option value="">{state.lat ? (state.envio ? 'Tu dirección' : 'Cerca tuyo') : 'Montevideo (por defecto)'}</option>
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

      <Group title="Descuentos">
        <div className="-my-1">
          <Toggle
            id={id('tarjeta')}
            name="tarjeta"
            label="Con descuento de tarjeta"
            hint="De las tuyas, si las elegiste. Suele valer al pagar en el local"
            checked={state.tarjeta}
          />
          <Toggle id={id('oferta')} name="oferta" label="Con descuento en la app" hint="El local rebajó el precio en PedidosYa" checked={state.oferta} />
        </div>
        <MyCardsButton source="filters" />
      </Group>

      <Group title="Opciones">
        <div className="-my-1">
          <Toggle id={id('foto')} name="foto" label="Con foto" checked={state.foto} />
          <Toggle id={id('entrega')} name="entrega" label="Con delivery" hint="Solo los que confirman envíos" checked={state.entrega} />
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
        </div>
      </details>

      {/* The sidebar applies as you pick (typed prices apply with Enter); the phone sheet keeps its button in reach while scrolling. */}
      <div className={autoApply ? 'flex gap-2' : 'sticky bottom-0 -mx-4 flex gap-2 border-t border-border bg-popover px-4 py-3'}>
        <Button type="submit" variant="ember" className={autoApply ? 'sr-only' : 'flex-1'}>
          Ver resultados
        </Button>
        <Button variant={autoApply ? 'outline' : 'ghost'} asChild className={autoApply ? 'w-full' : undefined}>
          {/* In the sheet, in place of the entry it added: Back finds the page, not a closed sheet. */}
          <Link href={searchHref({ q: state.q, orden: state.orden, vista: state.vista })} replace={!autoApply}>
            Limpiar filtros
          </Link>
        </Button>
      </div>
    </TrackedFilterForm>
  );
}
