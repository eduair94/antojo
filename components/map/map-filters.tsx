'use client';

import { Check } from 'lucide-react';
import { useState } from 'react';
import { CollapsibleRow } from '@/components/layout/collapsible-row';
import { pillClass } from '@/components/search/pill';
import { APTO_LABEL } from '@/lib/diet-pages';
import { tapDiet } from '@/lib/search';
import { DIET_SLUGS, DIETS } from '@/lib/taxonomy/schema';
import { MAP_MAX_PRICES, MAP_MODES, MAP_ORDERS, MAP_RADII, type MapMode, type MapOrder, type MapState, type Radius } from '@/lib/map';

export type FilterChange = Partial<Pick<MapState, 'max' | 'modo' | 'oferta' | 'directo' | 'abierto' | 'orden' | 'radio' | 'dieta' | 'apto'>>;

function Pill({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <li>
      <button type="button" aria-pressed={active} onClick={onClick} className={pillClass(active)}>
        {active ? <Check className="size-4" aria-hidden="true" /> : null}
        {children}
      </button>
    </li>
  );
}

const selectClass =
  'h-10 rounded-full border border-border bg-card px-3 text-sm font-medium focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none hover:border-primary/40';

/**
 * The map's filters as one row of pills that wraps and folds to `rows` lines
 * (never scrolls sideways): open now, diets, price ceiling, delivery or pickup,
 * direct orders, discounts, then radius and order. Each tap applies at once.
 * Places shown for themselves (no dish) carry no price: the price, handover
 * and discount pills and the order are left out then.
 */
export function MapFilters({ state, onChange, rows = 1 }: { state: MapState; onChange: (change: FilterChange) => void; rows?: number }) {
  const priced = !state.lugares;
  // The diets of the link lead, or the folded row hides the one in use. Fixed from then on: no pill moves under a finger.
  const [diets] = useState(() => [...state.dieta, ...DIET_SLUGS.filter((diet) => !state.dieta.includes(diet))]);
  // Search accepts any ceiling. Keep a custom one visible and removable alongside the presets.
  const [prices] = useState(() => (state.max && !MAP_MAX_PRICES.some((max) => max === state.max) ? [state.max, ...MAP_MAX_PRICES] : MAP_MAX_PRICES));
  return (
    <CollapsibleRow label="Filtros del mapa" rows={rows} openClassName="max-h-[45dvh] overflow-y-auto lg:max-h-none">
      <Pill active={state.abierto} onClick={() => onChange({ abierto: !state.abierto })}>
        Abierto ahora
      </Pill>
      {diets.flatMap((diet) => [
        <Pill key={diet} active={state.dieta.includes(diet)} onClick={() => onChange(tapDiet(state, diet))}>
          {DIETS[diet]}
        </Pill>,
        diet === 'sin-tacc' && state.dieta.includes(diet) ? (
          <Pill key="apto" active={state.apto} onClick={() => onChange({ apto: !state.apto })}>
            {APTO_LABEL}
          </Pill>
        ) : null,
      ])}
      {priced
        ? prices.map((max) => (
            <Pill key={max} active={state.max === max} onClick={() => onChange({ max: state.max === max ? undefined : max })}>
              Hasta ${max}
            </Pill>
          ))
        : null}
      {priced
        ? (Object.keys(MAP_MODES) as MapMode[]).map((mode) => (
            <Pill key={mode} active={state.modo === mode} onClick={() => onChange({ modo: state.modo === mode ? undefined : mode })}>
              {MAP_MODES[mode]}
            </Pill>
          ))
        : null}
      <Pill active={state.directo} onClick={() => onChange({ directo: !state.directo })}>
        Pedido directo
      </Pill>
      {priced ? (
        <Pill active={state.oferta} onClick={() => onChange({ oferta: !state.oferta })}>
          Con descuento
        </Pill>
      ) : null}
      <li>
        <label className="sr-only" htmlFor="mapa-radio">
          Distancia
        </label>
        <select id="mapa-radio" value={state.radio} onChange={(event) => onChange({ radio: Number(event.target.value) as Radius })} className={selectClass}>
          {MAP_RADII.map((radius) => (
            <option key={radius} value={radius}>
              A {radius} km
            </option>
          ))}
        </select>
      </li>
      {priced ? (
        <li>
          <label className="sr-only" htmlFor="mapa-orden">
            Orden
          </label>
          <select id="mapa-orden" value={state.orden} onChange={(event) => onChange({ orden: event.target.value as MapOrder })} className={selectClass}>
            {(Object.keys(MAP_ORDERS) as MapOrder[]).map((order) => (
              <option key={order} value={order}>
                {MAP_ORDERS[order]}
              </option>
            ))}
          </select>
        </li>
      ) : null}
    </CollapsibleRow>
  );
}
