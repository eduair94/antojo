'use client';

import { Search, Sparkles } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useAddressBook } from '@/components/address/address-store';
import { Command, CommandGroup, CommandItem, CommandList } from '@/components/ui/command';
import { Command as CommandPrimitive } from 'cmdk';
import { deliveryParams } from '@/lib/addresses';
import { track } from '@/lib/analytics';
import { normalize } from '@/lib/text';
import { cn } from '@/lib/utils';

type Suggestion = readonly [slug: string, name: string, places: number, rarity: number];

let suggestionsPromise: Promise<Suggestion[]> | null = null;
function loadSuggestions(): Promise<Suggestion[]> {
  suggestionsPromise ??= fetch('/sugerencias.json')
    .then((response) => (response.ok ? (response.json() as Promise<Suggestion[]>) : []))
    .catch(() => []);
  return suggestionsPromise;
}

const MAX_SHOWN = 7;

/**
 * Dish search with suggestions. It is a plain GET form to /buscar, so it
 * works without JavaScript; with it, typing suggests dish pages and Enter
 * on the first row runs the full search. A chosen delivery address travels
 * with the search as its point (?lat&lng&envio=1).
 */
export function SearchBox({
  defaultValue = '',
  hidden = {},
  size = 'default',
  autoFocus = false,
  deliverToAddress = true,
  className,
}: {
  defaultValue?: string;
  /** Other search parameters to keep (zone, filters). */
  hidden?: Record<string, string | undefined>;
  size?: 'default' | 'lg';
  autoFocus?: boolean;
  /** Start the search at the visitor's chosen delivery address. Off where the page already carries a place (/buscar). */
  deliverToAddress?: boolean;
  className?: string;
}) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [value, setValue] = useState(defaultValue);
  const [open, setOpen] = useState(false);
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);

  useEffect(() => setValue(defaultValue), [defaultValue]);

  const matches = useMemo(() => {
    const needle = normalize(value);
    if (needle.length < 2) return [];
    const starts: Suggestion[] = [];
    const contains: Suggestion[] = [];
    for (const row of suggestions) {
      const name = normalize(row[1]);
      if (name.startsWith(needle)) starts.push(row);
      else if (name.includes(needle)) contains.push(row);
      if (starts.length >= MAX_SHOWN) break;
    }
    return [...starts, ...contains].slice(0, MAX_SHOWN);
  }, [value, suggestions]);

  const showList = open && value.trim().length >= 2;
  const { selected } = useAddressBook();
  const address: Record<string, string> = deliverToAddress && selected && !hidden.zona && !hidden.lat ? deliveryParams(selected) : {};
  const params = Object.entries({ ...hidden, ...address }).filter((entry): entry is [string, string] => Boolean(entry[1]));
  const submit = () => {
    const q = value.trim();
    if (q.length < 2) return;
    track({ name: 'search', params: { search_term: q.slice(0, 80), zone: hidden.zona, filters: params.map(([key]) => key).join(',') } });
    const query = new URLSearchParams([['q', q], ...params]);
    setOpen(false);
    router.push(`/buscar?${query.toString()}`);
  };

  return (
    <form
      ref={formRef}
      action="/buscar"
      method="get"
      role="search"
      className={cn('relative', className)}
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      {params.map(([name, hiddenValue]) => (
        <input key={name} type="hidden" name={name} value={hiddenValue} />
      ))}
      <Command shouldFilter={false} loop className="overflow-visible bg-transparent">
        <div
          className={cn(
            'flex items-center gap-2 rounded-xl border border-input bg-card px-3 shadow-xs transition-shadow focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/40',
            size === 'lg' ? 'h-14' : 'h-11',
          )}
        >
          <Search className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
          <CommandPrimitive.Input
            name="q"
            value={value}
            onValueChange={(next) => {
              setValue(next);
              setOpen(true);
            }}
            onFocus={() => {
              setOpen(true);
              loadSuggestions().then(setSuggestions);
            }}
            onBlur={() => setTimeout(() => setOpen(false), 120)}
            onKeyDown={(event) => {
              if (event.key === 'Escape') setOpen(false);
            }}
            placeholder="Milanesa, ramen, chivito, ceviche…"
            aria-label="Plato o comida"
            autoComplete="off"
            enterKeyHint="search"
            maxLength={80}
            autoFocus={autoFocus}
            className={cn('h-full w-full min-w-0 bg-transparent outline-none placeholder:text-muted-foreground', size === 'lg' ? 'text-lg' : 'text-base')}
          />
          <button
            type="submit"
            className={cn(
              'shrink-0 rounded-lg bg-ember px-4 font-semibold text-ember-foreground transition-colors hover:bg-ember/90 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none',
              size === 'lg' ? 'h-10' : 'h-8 text-sm',
            )}
          >
            Buscar
          </button>
        </div>
        {/* cmdk always points the input's aria-controls at the list, so the list stays mounted and is hidden when closed. */}
        <CommandList hidden={!showList} className="absolute inset-x-0 top-full z-50 mt-1 max-h-80 rounded-xl border border-border bg-popover p-1 shadow-lg">
          <CommandGroup>
            <CommandItem value={`__buscar__${value}`} onSelect={submit} className="py-2.5">
              <Search aria-hidden="true" />
              Buscar «{value.trim()}» en todas las cartas
            </CommandItem>
          </CommandGroup>
          {matches.length > 0 ? (
            <CommandGroup heading="Platos">
              {matches.map(([slug, name, places, rarity]) => (
                <CommandItem
                  key={slug}
                  value={slug}
                  className="py-2.5"
                  onSelect={() => {
                    track({ name: 'search_suggestion', params: { dish: slug } });
                    setOpen(false);
                    router.push(`/plato/${slug}`);
                  }}
                >
                  {rarity >= 2 ? <Sparkles className="text-ember" aria-label="Poco común" /> : <span className="size-4" aria-hidden="true" />}
                  <span className="flex-1 truncate">{name}</span>
                  <span className="tabular text-xs text-muted-foreground">
                    {places} {places === 1 ? 'lugar' : 'lugares'}
                  </span>
                </CommandItem>
              ))}
            </CommandGroup>
          ) : null}
        </CommandList>
      </Command>
    </form>
  );
}
