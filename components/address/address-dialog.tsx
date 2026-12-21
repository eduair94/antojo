'use client';

import { Check, LoaderCircle, LocateFixed, MapPin, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import dynamic from 'next/dynamic';
import { useCallback, useEffect, useId, useRef, useState, type FormEvent, type RefObject } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { track } from '@/lib/analytics';
import { ADDRESS_LABELS, addressKind, DELIVERY_RADIUS_KM, lineAfterMove, MAX_LABEL_LENGTH, newAddressId, sameStreet, type Address } from '@/lib/addresses';
import { cn } from '@/lib/utils';
import { AccountPanel } from '@/components/auth/account';
import { useAddressBook } from './address-store';

// The map needs the browser's canvas and loads its library only when a place is on screen.
const PinMap = dynamic(() => import('./pin-map').then((module) => module.PinMap), {
  ssr: false,
  loading: () => <div className="h-52 rounded-xl border border-border bg-muted" />,
});

interface Place {
  line: string;
  area?: string;
  lat: number;
  lng: number;
}

type Status = { kind: 'idle' } | { kind: 'busy'; text: string } | { kind: 'error'; text: string };

async function lookup(query: string): Promise<Place[]> {
  const response = await fetch(`/api/direcciones?${query}`);
  const body = (await response.json().catch(() => ({}))) as { items?: Place[]; error?: string };
  if (!response.ok) throw new Error(body.error ?? 'No pudimos buscar la dirección.');
  return body.items ?? [];
}

/** How the visitor got the point of an address, for analytics. */
type Method = 'search' | 'location';

/**
 * The visitor's delivery addresses: pick one, edit one (name, street and
 * number, or the pin on the map), delete one, or add one by street search
 * (OpenStreetMap) or by the device's location.
 */
export function AddressDialog({
  open,
  startAdding,
  returnFocus,
  onOpenChange,
  onChosen,
}: {
  open: boolean;
  startAdding: boolean;
  /** What had focus when the dialog was asked for. Radix only knows a trigger of its own, and this dialog has none. */
  returnFocus?: RefObject<HTMLElement | null>;
  onOpenChange: (open: boolean) => void;
  onChosen: (address: Address | null) => void;
}) {
  const { book, selected, save, update, remove, select } = useAddressBook();
  const [adding, setAdding] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const empty = book.items.length === 0;
  const editing = book.items.find((item) => item.id === editingId) ?? null;
  const formOpen = adding || empty || editing !== null;

  useEffect(() => {
    if (!open) return;
    setAdding(startAdding);
    setEditingId(null);
  }, [open, startAdding]);

  function closeForm() {
    setAdding(false);
    setEditingId(null);
  }

  function choose(address: Address) {
    select(address.id);
    track({ name: 'address_select', params: { kind: addressKind(address.label) } });
    onChosen(address);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        className="max-h-[90dvh] gap-5 overflow-y-auto p-5 sm:max-w-md"
        onEscapeKeyDown={(event) => {
          // Escape while editing leaves the address as it was and goes back to the list.
          if (!editing) return;
          event.preventDefault();
          setEditingId(null);
        }}
        onCloseAutoFocus={(event) => {
          const target = returnFocus?.current;
          if (!target?.isConnected) return;
          event.preventDefault();
          target.focus();
        }}
      >
        <DialogHeader className="pr-10">
          <DialogTitle className="font-heading text-xl">{editing ? 'Editar dirección' : adding || empty ? 'Agregar dirección' : '¿A dónde te lo envían?'}</DialogTitle>
          <DialogDescription>Mostramos los locales a menos de {DELIVERY_RADIUS_KM} km, la distancia a la que suelen enviar.</DialogDescription>
        </DialogHeader>
        <DialogClose asChild>
          <Button variant="ghost" size="icon" className="absolute top-3 right-3" aria-label="Cerrar">
            <X aria-hidden="true" />
          </Button>
        </DialogClose>

        {formOpen ? (
          <AddressForm
            key={editing?.id ?? 'new'}
            initial={editing}
            canCancel={!empty}
            onCancel={closeForm}
            onSaved={(address, { method, pinned }) => {
              if (editing) {
                update(address);
                track({ name: 'address_edit', params: { kind: addressKind(address.label), changed: changedParts(editing, address), pinned: pinned ? 1 : 0 } });
                closeForm();
                // The address in use moved: searches follow it, as when one is chosen.
                if (editing.id === selected?.id) onChosen(address);
                return;
              }
              save(address);
              track({ name: 'address_add', params: { kind: addressKind(address.label), method: method ?? 'search', pinned: pinned ? 1 : 0 } });
              closeForm();
              onChosen(address);
            }}
          />
        ) : (
          <>
            <ul className="space-y-2" aria-label="Tus direcciones">
              {book.items.map((address) => {
                const current = address.id === selected?.id;
                return (
                  <li key={address.id} className="flex items-stretch gap-1">
                    <button
                      type="button"
                      onClick={() => choose(address)}
                      aria-pressed={current}
                      className={cn(
                        'flex min-h-14 flex-1 items-center gap-3 rounded-xl border px-3 py-2 text-left transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none',
                        current ? 'border-primary bg-primary/5' : 'border-border hover:bg-muted',
                      )}
                    >
                      <MapPin className={cn('size-5 shrink-0', current ? 'text-primary' : 'text-muted-foreground')} aria-hidden="true" />
                      <span className="min-w-0 flex-1">
                        <span className="block font-semibold">{address.label}</span>
                        <span className="block truncate text-muted-foreground">{[address.line, address.area].filter(Boolean).join(' · ')}</span>
                      </span>
                      {current ? <Check className="size-5 shrink-0 text-primary" aria-hidden="true" /> : null}
                    </button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-auto min-h-14 w-11 text-muted-foreground"
                      onClick={() => setEditingId(address.id)}
                      aria-label={`Editar ${address.label}`}
                    >
                      <Pencil aria-hidden="true" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-auto min-h-14 w-11 text-muted-foreground"
                      onClick={() => remove(address.id)}
                      aria-label={`Borrar ${address.label}`}
                    >
                      <Trash2 aria-hidden="true" />
                    </Button>
                  </li>
                );
              })}
            </ul>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Button variant="outline" onClick={() => setAdding(true)}>
                <Plus aria-hidden="true" />
                Agregar dirección
              </Button>
              {selected ? (
                <Button
                  variant="ghost"
                  onClick={() => {
                    select(null);
                    onChosen(null);
                  }}
                >
                  Buscar sin dirección
                </Button>
              ) : null}
            </div>
          </>
        )}
        <div className="border-t border-border pt-4">
          <AccountPanel />
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** What an edit changed, for analytics (never the values). */
function changedParts(before: Address, after: Address): 'name' | 'place' | 'both' | 'none' {
  const name = before.label !== after.label;
  const place = before.line !== after.line || before.lat !== after.lat || before.lng !== after.lng;
  return name && place ? 'both' : name ? 'name' : place ? 'place' : 'none';
}

/**
 * One address, new or edited: its name, where it is (street search or the
 * device's location) and the pin on the map, which the visitor can drag to
 * the door. OpenStreetMap rarely knows door numbers in Uruguay, so a search
 * lands on the street's segment and the pin is how the point gets exact.
 */
function AddressForm({
  initial,
  canCancel,
  onCancel,
  onSaved,
}: {
  initial: Address | null;
  canCancel: boolean;
  onCancel: () => void;
  onSaved: (address: Address, how: { method: Method | null; pinned: boolean }) => void;
}) {
  const id = useId();
  const known = initial && (ADDRESS_LABELS as readonly string[]).includes(initial.label) && initial.label !== 'Otra';
  const [label, setLabel] = useState<string>(initial ? (known ? initial.label : 'Otra') : ADDRESS_LABELS[0]);
  const [custom, setCustom] = useState(initial && !known ? initial.label : '');
  const [query, setQuery] = useState(initial?.line ?? '');
  const [results, setResults] = useState<Place[] | null>(null);
  const [place, setPlace] = useState<Place | null>(initial ? { line: initial.line, area: initial.area, lat: initial.lat, lng: initial.lng } : null);
  const [method, setMethod] = useState<Method | null>(null);
  const [pinned, setPinned] = useState(false);
  const [status, setStatus] = useState<Status>({ kind: 'idle' });
  const busy = status.kind === 'busy';
  const name = (label === 'Otra' ? custom.trim() : label) || 'Otra';
  // The place as of now, for answers that arrive after the pin moved again.
  const latest = useRef(place);
  useEffect(() => {
    latest.current = place;
  }, [place]);

  function choose(found: Place, how: Method) {
    setPlace(found);
    setQuery(found.line);
    setResults(null);
    setMethod(how);
    setPinned(false);
    setStatus({ kind: 'idle' });
  }

  async function search(event: FormEvent) {
    event.preventDefault();
    const q = query.trim();
    if (q.length < 3) {
      setStatus({ kind: 'error', text: 'Escribí calle y número.' });
      return;
    }
    setStatus({ kind: 'busy', text: 'Buscando la dirección…' });
    try {
      const places = await lookup(new URLSearchParams({ q }).toString());
      setResults(places);
      setStatus(places.length ? { kind: 'idle' } : { kind: 'error', text: 'No la encontramos. Probá con calle y número, o calle y esquina.' });
    } catch (error) {
      setStatus({ kind: 'error', text: (error as Error).message });
    }
  }

  function locate() {
    if (!('geolocation' in navigator)) {
      setStatus({ kind: 'error', text: 'Tu navegador no comparte la ubicación. Escribí la dirección.' });
      return;
    }
    setStatus({ kind: 'busy', text: 'Buscando tu ubicación…' });
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const lat = position.coords.latitude;
        const lng = position.coords.longitude;
        try {
          const [found] = await lookup(new URLSearchParams({ lat: lat.toFixed(5), lng: lng.toFixed(5) }).toString());
          choose({ ...(found ?? { line: 'Mi ubicación' }), lat, lng }, 'location');
        } catch (error) {
          setStatus({ kind: 'error', text: (error as Error).message });
        }
      },
      () => setStatus({ kind: 'error', text: 'No pudimos usar tu ubicación. Escribí la dirección.' }),
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
    );
  }

  // The pin was dropped: the point is the visitor's; the street name comes from the map, the door number stays theirs.
  const onMove = useCallback(async (point: { lat: number; lng: number }) => {
    const current = latest.current;
    if (!current) return;
    const moved = { ...current, lat: Number(point.lat.toFixed(6)), lng: Number(point.lng.toFixed(6)) };
    latest.current = moved;
    setPlace(moved);
    setPinned(true);
    try {
      const [found] = await lookup(new URLSearchParams({ lat: moved.lat.toFixed(5), lng: moved.lng.toFixed(5) }).toString());
      // A later drop wins: only apply the answer if the pin is still where it was asked about.
      if (latest.current !== moved) return;
      const next = { ...moved, ...lineAfterMove(moved, found ?? null) };
      latest.current = next;
      setPlace(next);
      setQuery(next.line);
    } catch {
      // The name of the street is a nicety: the point is what searches use.
    }
  }, []);

  function submit() {
    if (!place) return;
    const typed = query.trim().slice(0, 120);
    // A new door number on the same street is kept as typed; another street has to be found first, or the pin would not match it.
    if (typed && !sameStreet(typed, place.line)) {
      setStatus({ kind: 'error', text: 'Buscá la calle nueva para ubicarla en el mapa.' });
      return;
    }
    const line = typed || place.line;
    onSaved({ id: initial?.id ?? newAddressId(), label: name, line, area: place.area, lat: place.lat, lng: place.lng, updatedAt: Date.now() }, { method, pinned });
  }

  return (
    <div className="space-y-4">
      <fieldset className="space-y-2">
        <legend className="mb-2 text-sm font-semibold">Nombre</legend>
        <div className="flex flex-wrap gap-2">
          {ADDRESS_LABELS.map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={label === option}
              onClick={() => setLabel(option)}
              className={cn(
                'inline-flex h-10 items-center rounded-full border px-4 text-sm font-medium transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none',
                label === option ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-card hover:bg-muted',
              )}
            >
              {option}
            </button>
          ))}
        </div>
        {label === 'Otra' ? (
          <Input
            aria-label="Nombre de la dirección"
            placeholder="Ej.: Casa de mamá"
            maxLength={MAX_LABEL_LENGTH}
            value={custom}
            onChange={(event) => setCustom(event.target.value)}
            className="h-10"
          />
        ) : null}
      </fieldset>

      <form onSubmit={search} className="space-y-2" role="search" aria-label="Buscar una dirección">
        <label htmlFor={`${id}-q`} className="text-sm font-semibold">
          Calle y número
        </label>
        <div className="flex gap-2">
          <Input
            id={`${id}-q`}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Ej.: Avenida 18 de Julio 1000"
            autoComplete="street-address"
            enterKeyHint="search"
            maxLength={120}
            className="h-10 flex-1"
          />
          <Button type="submit" variant={place ? 'outline' : 'default'} disabled={busy} aria-label="Buscar dirección">
            <Search aria-hidden="true" />
            <span className="hidden sm:inline">Buscar</span>
          </Button>
        </div>
        {place ? <p className="text-xs text-muted-foreground">Para cambiar la calle, buscala de nuevo. Para corregir solo el número, escribilo y guardá.</p> : null}
      </form>

      {results && results.length > 0 ? (
        <div className="space-y-2">
          <p className="text-sm text-muted-foreground">Elegí la de tu barrio:</p>
          <ul className="space-y-2" aria-label="Direcciones encontradas">
            {results.map((found) => (
              <li key={`${found.lat},${found.lng}`}>
                <button
                  type="button"
                  onClick={() => choose(found, 'search')}
                  className="flex min-h-12 w-full items-center gap-3 rounded-xl border border-border px-3 py-2 text-left transition-colors hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                >
                  <MapPin className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
                  <span className="min-w-0">
                    <span className="block font-medium">{found.line}</span>
                    {found.area ? <span className="block text-muted-foreground">{found.area}</span> : null}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {place ? (
        <div className="space-y-2">
          <PinMap point={place} onMove={onMove} className="h-52" />
          <p className="text-sm text-muted-foreground">
            {pinned ? 'Listo: usamos el punto que marcaste.' : '¿No quedó en tu puerta? Arrastrá el punto o tocá el mapa donde queda.'}
            {place.area ? ` ${place.area}.` : ''}
          </p>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-2">
        {place ? (
          <Button type="button" onClick={submit} disabled={busy}>
            <Check aria-hidden="true" />
            {initial ? 'Guardar cambios' : 'Guardar dirección'}
          </Button>
        ) : null}
        <Button type="button" variant="outline" onClick={locate} disabled={busy}>
          {busy ? <LoaderCircle className="animate-spin" aria-hidden="true" /> : <LocateFixed aria-hidden="true" />}
          Usar mi ubicación
        </Button>
        {canCancel ? (
          <Button type="button" variant="ghost" onClick={onCancel}>
            {initial ? 'Cancelar' : 'Volver'}
          </Button>
        ) : null}
      </div>

      <p role="status" className={cn('text-sm empty:hidden', status.kind === 'error' ? 'text-destructive' : 'text-muted-foreground')}>
        {status.kind === 'idle' ? '' : status.text}
      </p>
      <p className="text-xs text-muted-foreground">Direcciones y mapa de OpenStreetMap.</p>
    </div>
  );
}
