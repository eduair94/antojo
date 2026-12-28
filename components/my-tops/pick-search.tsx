'use client';

import { Command as CommandPrimitive } from 'cmdk';
import { LoaderCircle, Plus, Store, UtensilsCrossed } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { loadSuggestions, matchSuggestions, suggestionPath, type Suggestion } from '@/components/search/suggestions';
import { Command, CommandGroup, CommandItem, CommandList } from '@/components/ui/command';
import { pickKey, type TopPick } from '@/lib/own-tops';

const TYPING_MS = 400;
const MIN_LETTERS = 3;
const DISHES_SHOWN = 5;

type Places = { term: string; items: TopPick[]; error?: string };

/** Places whose name matches, asked to the catalog when the typing stops. */
function usePlaces(term: string): Places | null {
  const [found, setFound] = useState<Places | null>(null);
  useEffect(() => {
    if (term.length < MIN_LETTERS) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const response = await fetch(`/api/lugares?q=${encodeURIComponent(term)}`, { signal: controller.signal });
        const body = (await response.json()) as { items?: TopPick[]; error?: string };
        setFound({ term, items: body.items ?? [], error: body.error });
      } catch {
        if (!controller.signal.aborted) setFound({ term, items: [], error: 'No pudimos buscar lugares. Probá de nuevo.' });
      }
    }, TYPING_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [term]);
  return found?.term === term ? found : null;
}

/** Adds an entry to a top: a dish or drink with a page here, or any place of the catalog. */
export function PickSearch({ position, taken, onPick }: { position: number; taken: ReadonlySet<string>; onPick: (pick: TopPick) => void }) {
  const [value, setValue] = useState('');
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const term = value.trim();
  const places = usePlaces(term);
  const dishes = useMemo(() => matchSuggestions(term, suggestions, DISHES_SHOWN), [term, suggestions]);
  const open = term.length >= 2;
  const waiting = term.length >= MIN_LETTERS && !places;

  const pick = (item: TopPick) => {
    onPick(item);
    setValue('');
  };
  const row = (item: TopPick, Icon: typeof Store) => {
    const key = pickKey(item);
    const there = taken.has(key);
    return (
      <CommandItem key={key} value={key} disabled={there} onSelect={() => pick(item)} className="min-h-11 py-2">
        <Icon className="text-muted-foreground" aria-hidden="true" />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-medium">{item.name}</span>
          {item.detail ? <span className="block truncate text-xs text-muted-foreground">{item.detail}</span> : null}
        </span>
        {there ? <span className="text-xs">Ya está</span> : null}
      </CommandItem>
    );
  };

  return (
    <Command shouldFilter={false} loop className="h-auto overflow-visible bg-transparent p-0">
      <div className="flex h-12 items-center gap-2 rounded-xl border border-dashed border-input bg-card px-3 focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/40">
        <Plus className="size-5 shrink-0 text-ember" aria-hidden="true" />
        <CommandPrimitive.Input
          value={value}
          onValueChange={setValue}
          onFocus={() => void loadSuggestions().then(setSuggestions)}
          onKeyDown={(event) => {
            if (event.key === 'Escape') setValue('');
          }}
          aria-label={`Agregar el puesto ${position}: un lugar o un plato`}
          placeholder={`Agregá el puesto ${position}: un lugar o un plato`}
          autoComplete="off"
          maxLength={80}
          className="h-full w-full min-w-0 bg-transparent text-base outline-none placeholder:text-muted-foreground"
        />
        {waiting ? <LoaderCircle className="size-5 shrink-0 animate-spin text-muted-foreground" aria-hidden="true" /> : null}
      </div>
      {/* In the flow of the page, not floating: on a phone the keyboard already takes half of the screen. */}
      <CommandList hidden={!open} className="mt-1 max-h-80 rounded-xl border border-border bg-popover p-1">
        {dishes.length > 0 ? (
          <CommandGroup heading="Platos y bebidas">
            {dishes.map((dish) => row({ name: dish[1], href: suggestionPath(dish), detail: dish[4] ? 'Bebida' : 'Plato' }, UtensilsCrossed))}
          </CommandGroup>
        ) : null}
        {places && places.items.length > 0 ? <CommandGroup heading="Lugares">{places.items.map((place) => row(place, Store))}</CommandGroup> : null}
        <p role="status" className="px-3 py-2 text-sm text-muted-foreground empty:hidden">
          {waiting
            ? 'Buscando lugares…'
            : (places?.error ?? (places && places.items.length + dishes.length === 0 ? `No encontramos «${term}». Probá con el nombre del local o del plato.` : ''))}
        </p>
      </CommandList>
    </Command>
  );
}
