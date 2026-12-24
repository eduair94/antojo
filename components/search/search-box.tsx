'use client';

import { Clock, LoaderCircle, Search, Sparkles } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useAddressBook } from '@/components/address/address-store';
import { useNavigation } from '@/components/layout/navigation-progress';
import { Command, CommandGroup, CommandItem, CommandList } from '@/components/ui/command';
import { Command as CommandPrimitive } from 'cmdk';
import { deliveryParams } from '@/lib/addresses';
import { track } from '@/lib/analytics';
import { forgetSearches, readRecent, rememberSearch } from '@/lib/recent-searches';
import { normalize } from '@/lib/text';
import { cn } from '@/lib/utils';

/** The last field is 1 for a drink; older cached lists lack it (dishes only). */
type Suggestion = readonly [slug: string, name: string, places: number, rarity: number, drink?: 0 | 1];

const suggestionPath = ([slug, , , , drink]: Suggestion) => (drink ? `/bebida/${slug}` : `/plato/${slug}`);

let suggestionsPromise: Promise<Suggestion[]> | null = null;
function loadSuggestions(): Promise<Suggestion[]> {
  suggestionsPromise ??= fetch('/sugerencias.json')
    .then((response) => (response.ok ? (response.json() as Promise<Suggestion[]>) : []))
    .catch(() => []);
  return suggestionsPromise;
}

const MAX_SHOWN = 7;
const DISCOVER_SHOWN = 4;

/** Unusual dishes sold in more than one place, a different handful each day: the "never knew it existed" row. */
function discoveryPicks(suggestions: readonly Suggestion[]): Suggestion[] {
  const pool = suggestions.filter(([, , places, rarity]) => rarity >= 2 && places >= 2);
  if (pool.length === 0) return [];
  const day = Math.floor(Date.now() / 86_400_000);
  const step = Math.max(1, Math.floor(pool.length / DISCOVER_SHOWN));
  return Array.from({ length: Math.min(DISCOVER_SHOWN, pool.length) }, (_, index) => pool[(day * 7 + index * step) % pool.length]);
}

/**
 * Dish search with suggestions, like the delivery apps' search bar. It is a
 * plain GET form to /buscar, so it works without JavaScript; with it,
 * typing suggests dish pages and Enter on the first row runs the full
 * search. An empty search is allowed: it lists the newest menu lines. On
 * focus with nothing typed, the list offers the newest lines, the
 * visitor's recent searches and a few unusual dishes to discover. A chosen
 * delivery address travels with the search as its point (?lat&lng&envio=1).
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
  const { navigate, pending } = useNavigation();
  // This box started the page change in progress: its button says so (other navigations leave it alone).
  const [sent, setSent] = useState(false);
  useEffect(() => {
    if (!pending) setSent(false);
  }, [pending]);
  const busy = sent && pending;
  const formRef = useRef<HTMLFormElement>(null);
  const [value, setValue] = useState(defaultValue);
  const [open, setOpen] = useState(false);
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [recent, setRecent] = useState<string[]>([]);
  // Focus given by `autoFocus` readies the box without dropping the list over the page.
  const quietFocus = useRef(autoFocus);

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

  const typed = value.trim();
  const discover = useMemo(() => (typed ? [] : discoveryPicks(suggestions)), [typed, suggestions]);
  const showList = open && (typed.length >= 2 || typed.length === 0);
  const { selected } = useAddressBook();
  const address: Record<string, string> = deliverToAddress && selected && !hidden.zona && !hidden.lat ? deliveryParams(selected) : {};
  const params = Object.entries({ ...hidden, ...address }).filter((entry): entry is [string, string] => Boolean(entry[1]));
  const submit = (term = typed) => {
    const q = term.trim();
    track({ name: 'search', params: { search_term: q.slice(0, 80) || '(vacía)', zone: hidden.zona, filters: params.map(([key]) => key).join(',') } });
    if (q) setRecent(rememberSearch(q));
    const query = new URLSearchParams([...(q ? [['q', q]] : []), ...params]);
    setOpen(false);
    setSent(true);
    navigate(query.size ? `/buscar?${query.toString()}` : '/buscar');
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
      <Command shouldFilter={false} loop className="overflow-visible bg-transparent p-0">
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
              if (quietFocus.current) quietFocus.current = false;
              else setOpen(true);
              setRecent(readRecent());
              loadSuggestions().then(setSuggestions);
            }}
            onClick={() => setOpen(true)}
            onBlur={() => setTimeout(() => setOpen(false), 120)}
            onKeyDown={(event) => {
              if (event.key === 'Escape') setOpen(false);
            }}
            placeholder="Buscá un plato: milanesa, ramen, ceviche…"
            aria-label="Plato o comida"
            autoComplete="off"
            enterKeyHint="search"
            maxLength={80}
            autoFocus={autoFocus}
            className={cn('h-full w-full min-w-0 bg-transparent outline-none placeholder:text-muted-foreground', size === 'lg' ? 'text-lg' : 'text-base')}
          />
          <button
            type="submit"
            aria-busy={busy || undefined}
            className={cn(
              'relative shrink-0 rounded-lg bg-ember px-4 font-semibold text-ember-foreground transition-colors hover:bg-ember/90 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none aria-busy:cursor-progress',
              size === 'lg' ? 'h-10' : 'h-8 text-sm',
            )}
          >
            {/* The word keeps the button's width while the spinner takes its place: the box does not move. */}
            <span className={cn(busy && 'invisible')}>Buscar</span>
            {busy ? (
              <span className="absolute inset-0 flex items-center justify-center">
                <LoaderCircle className="size-5 animate-spin" aria-hidden="true" />
                <span className="sr-only">Buscando…</span>
              </span>
            ) : null}
          </button>
        </div>
        {/* cmdk always points the input's aria-controls at the list, so the list stays mounted and is hidden when closed. */}
        <CommandList hidden={!showList} className="absolute inset-x-0 top-full z-50 mt-1 max-h-80 rounded-xl border border-border bg-popover p-1 shadow-lg">
          <CommandGroup>
            <CommandItem value={`__buscar__${value}`} onSelect={() => submit()} className="py-2.5">
              <Search aria-hidden="true" />
              {typed ? <>Buscar «{typed}» en todas las cartas</> : 'Ver lo último que leímos de las cartas'}
            </CommandItem>
          </CommandGroup>
          {!typed && recent.length > 0 ? (
            <CommandGroup
              heading={
                <span className="flex items-center justify-between">
                  Búsquedas recientes
                  <button
                    type="button"
                    className="rounded px-1 text-xs font-medium text-primary hover:underline focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none"
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => {
                      forgetSearches();
                      setRecent([]);
                    }}
                  >
                    Borrar
                  </button>
                </span>
              }
            >
              {recent.map((term) => (
                <CommandItem key={term} value={`__reciente__${term}`} onSelect={() => submit(term)} className="py-2.5">
                  <Clock aria-hidden="true" className="text-muted-foreground" />
                  <span className="flex-1 truncate">{term}</span>
                </CommandItem>
              ))}
            </CommandGroup>
          ) : null}
          {discover.length > 0 ? (
            <CommandGroup heading="Para descubrir">
              {discover.map((suggestion) => {
                const [slug, name, places] = suggestion;
                return (
                  <CommandItem
                    key={slug}
                    value={`__descubrir__${slug}`}
                    className="py-2.5"
                    onSelect={() => {
                      track({ name: 'search_suggestion', params: { dish: slug } });
                      setOpen(false);
                      navigate(suggestionPath(suggestion));
                    }}
                  >
                    <Sparkles className="text-ember" aria-hidden="true" />
                    <span className="flex-1 truncate">{name}</span>
                    <span className="tabular text-xs text-muted-foreground">
                      {places} {places === 1 ? 'lugar' : 'lugares'}
                    </span>
                  </CommandItem>
                );
              })}
            </CommandGroup>
          ) : null}
          {matches.length > 0 ? (
            <CommandGroup heading={matches.some(([, , , , drink]) => drink) ? 'Platos y bebidas' : 'Platos'}>
              {matches.map((suggestion) => {
                const [slug, name, places, rarity] = suggestion;
                return (
                  <CommandItem
                    key={slug}
                    value={slug}
                    className="py-2.5"
                    onSelect={() => {
                      track({ name: 'search_suggestion', params: { dish: slug } });
                      setOpen(false);
                      navigate(suggestionPath(suggestion));
                    }}
                  >
                    {rarity >= 2 ? <Sparkles className="text-ember" aria-label="Poco común" /> : <span className="size-4" aria-hidden="true" />}
                    <span className="flex-1 truncate">{name}</span>
                    <span className="tabular text-xs text-muted-foreground">
                      {places} {places === 1 ? 'lugar' : 'lugares'}
                    </span>
                  </CommandItem>
                );
              })}
            </CommandGroup>
          ) : null}
        </CommandList>
      </Command>
    </form>
  );
}
