import { ChevronDown } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { RADII, RARITIES, SORTS, UNITS, advancedCount, searchHref, type SearchState, type Sort } from '@/lib/search';
import { CATEGORIES, CUISINES, DIETS, NON_DISH_CATEGORIES, CATEGORY_SLUGS, CUISINE_SLUGS, DIET_SLUGS } from '@/lib/taxonomy/schema';
import { LocateButton } from './locate-button';
import { TrackedFilterForm } from './tracked-form';

interface Props {
  state: SearchState;
  /** Order shown as selected (the default when the visitor did not choose one). */
  sort: Sort;
  hasPoint: boolean;
  /** Zone currently searched, preselected in the picker. */
  zoneValue?: string;
  zoneGroups: { label: string; options: { value: string; label: string }[] }[];
  /** Makes ids unique when the form is rendered twice (sidebar and phone sheet). */
  idPrefix: string;
}

function Field({ id, label, children, hint }: { id: string; label: string; children: ReactNode; hint?: string }) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      {children}
      {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

function Check({ id, name, label, checked }: { id: string; name: string; label: string; checked: boolean }) {
  return (
    <label htmlFor={id} className="flex min-h-10 cursor-pointer items-center gap-3 text-sm">
      <input id={id} type="checkbox" name={name} value="1" defaultChecked={checked} className="size-4 accent-primary" />
      {label}
    </label>
  );
}

/** A titled group of fields inside the form. */
function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="space-y-3">
      <legend className="mb-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">{title}</legend>
      {children}
    </fieldset>
  );
}

/**
 * Every search filter as a plain GET form: it works without JavaScript and
 * each result page is a shareable URL. The everyday filters (place, price,
 * discount, photo, order) are always visible; the rest sits in a folded
 * "Filtros avanzados" section that opens by itself when one of them is applied.
 * Dish filters (type, cuisine, rarity, diet) come from the AI classification of the menus.
 */
export function SearchFilters({ state, sort, hasPoint, zoneValue, zoneGroups, idPrefix }: Props) {
  const id = (name: string) => `${idPrefix}${name}`;
  const advanced = advancedCount(state);
  return (
    <TrackedFilterForm action="/buscar" method="get" aria-label="Filtros de búsqueda" className="space-y-5">
      {state.q ? <input type="hidden" name="q" value={state.q} /> : null}
      {state.lat && state.lng ? (
        <>
          <input type="hidden" name="lat" value={state.lat} />
          <input type="hidden" name="lng" value={state.lng} />
          {state.envio ? <input type="hidden" name="envio" value="1" /> : null}
        </>
      ) : null}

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

      <Group title="Precio">
        <Field id={id('max')} label="Hasta">
          <Input id={id('max')} type="number" name="max" min={0} step={10} inputMode="numeric" placeholder="$ sin límite" defaultValue={state.max} />
        </Field>
        <Check id={id('oferta')} name="oferta" label="Solo con descuento" checked={state.oferta} />
        <Check id={id('foto')} name="foto" label="Solo con foto" checked={state.foto} />
        <Check id={id('directo')} name="directo" label="Se puede pedir directo al local" checked={state.directo} />
      </Group>

      <Field id={id('orden')} label="Orden">
        <NativeSelect id={id('orden')} name="orden" defaultValue={sort}>
          {(Object.keys(SORTS) as Sort[])
            .filter((key) => key !== 'distance' || hasPoint)
            .map((key) => (
              <option key={key} value={key}>
                {SORTS[key]}
              </option>
            ))}
        </NativeSelect>
      </Field>

      <details open={advanced > 0} className="group/advanced rounded-xl border border-border bg-card">
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 rounded-xl px-4 text-sm font-semibold focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none [&::-webkit-details-marker]:hidden">
          <span>
            Filtros avanzados
            {advanced > 0 ? <span className="ml-2 rounded-full bg-primary px-2 py-0.5 text-xs text-primary-foreground">{advanced}</span> : null}
          </span>
          <ChevronDown className="size-4 transition-transform duration-200 group-open/advanced:rotate-180" aria-hidden="true" />
        </summary>
        <div className="space-y-5 border-t border-border px-4 pt-4 pb-5">
          <p className="text-xs text-muted-foreground">Para afinar: radio exacto, precio mínimo, piezas por porción y el tipo de plato.</p>
          <Group title="Zona y precio">
            <Field id={id('radio')} label="Radio">
              <NativeSelect id={id('radio')} name="radio" defaultValue={state.radio ?? ''}>
                <option value="">{hasPoint ? 'Automático' : 'Toda la ciudad'}</option>
                {RADII.map((km) => (
                  <option key={km} value={km}>
                    {km} km
                  </option>
                ))}
              </NativeSelect>
            </Field>
            <Field id={id('min')} label="Precio desde">
              <Input id={id('min')} type="number" name="min" min={0} step={10} inputMode="numeric" placeholder="$" defaultValue={state.min} />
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
          </Group>

          <Group title="Qué plato">
            <Field id={id('cat')} label="Tipo de comida">
              <NativeSelect id={id('cat')} name="cat" defaultValue={state.cat ?? ''}>
                <option value="">Todos</option>
                {CATEGORY_SLUGS.filter((slug) => !NON_DISH_CATEGORIES.has(slug)).map((slug) => (
                  <option key={slug} value={slug}>
                    {CATEGORIES[slug]}
                  </option>
                ))}
              </NativeSelect>
            </Field>
            <Field id={id('cocina')} label="Cocina">
              <NativeSelect id={id('cocina')} name="cocina" defaultValue={state.cocina ?? ''}>
                <option value="">Todas</option>
                {CUISINE_SLUGS.map((slug) => (
                  <option key={slug} value={slug}>
                    {CUISINES[slug]}
                  </option>
                ))}
              </NativeSelect>
            </Field>
            <Field id={id('rareza')} label="Rareza">
              <NativeSelect id={id('rareza')} name="rareza" defaultValue={state.rareza ?? ''}>
                <option value="">Cualquiera</option>
                {Object.entries(RARITIES).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </NativeSelect>
            </Field>
            <Field id={id('dieta')} label="Dieta" hint="Solo cuando la carta lo dice.">
              <NativeSelect id={id('dieta')} name="dieta" defaultValue={state.dieta ?? ''}>
                <option value="">Cualquiera</option>
                {DIET_SLUGS.map((slug) => (
                  <option key={slug} value={slug}>
                    {DIETS[slug]}
                  </option>
                ))}
              </NativeSelect>
            </Field>
          </Group>
        </div>
      </details>

      <div className="flex gap-2 pt-1">
        <Button type="submit" variant="ember" className="flex-1">
          Aplicar
        </Button>
        <Button variant="ghost" asChild>
          <Link href={searchHref({ q: state.q, envio: false, foto: false, oferta: false, directo: false, pagina: 1 })}>Limpiar</Link>
        </Button>
      </div>
    </TrackedFilterForm>
  );
}
