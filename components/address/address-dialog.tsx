'use client';

import { Check, LoaderCircle, LocateFixed, MapPin, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { useEffect, useId, useState, type FormEvent, type RefObject } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { track } from '@/lib/analytics';
import { ADDRESS_LABELS, addressKind, DELIVERY_RADIUS_KM, MAX_LABEL_LENGTH, newAddressId, type Address } from '@/lib/addresses';
import { cn } from '@/lib/utils';
import { AccountPanel } from '@/components/auth/account';
import { useAddressBook } from './address-store';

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

/**
 * The visitor's delivery addresses: pick one, delete one, or add one by
 * street search (OpenStreetMap) or by the device's location.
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
  const { book, selected, save, remove, rename, select } = useAddressBook();
  const [adding, setAdding] = useState(false);
  const [renaming, setRenaming] = useState<string | null>(null);
  const empty = book.items.length === 0;

  useEffect(() => {
    if (!open) return;
    setAdding(startAdding);
    setRenaming(null);
  }, [open, startAdding]);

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
          // Escape while renaming leaves the name as it was and keeps the dialog open.
          if (!renaming) return;
          event.preventDefault();
          setRenaming(null);
        }}
        onCloseAutoFocus={(event) => {
          const target = returnFocus?.current;
          if (!target?.isConnected) return;
          event.preventDefault();
          target.focus();
        }}
      >
        <DialogHeader className="pr-10">
          <DialogTitle className="font-heading text-xl">{adding || empty ? 'Agregar dirección' : '¿A dónde te lo envían?'}</DialogTitle>
          <DialogDescription>Mostramos los locales a menos de {DELIVERY_RADIUS_KM} km, la distancia a la que suelen enviar.</DialogDescription>
        </DialogHeader>
        <DialogClose asChild>
          <Button variant="ghost" size="icon" className="absolute top-3 right-3" aria-label="Cerrar">
            <X aria-hidden="true" />
          </Button>
        </DialogClose>

        {adding || empty ? (
          <NewAddress
            canCancel={!empty}
            onCancel={() => setAdding(false)}
            onSaved={(address, method) => {
              save(address);
              track({ name: 'address_add', params: { kind: addressKind(address.label), method } });
              setAdding(false);
              onChosen(address);
            }}
          />
        ) : (
          <>
            <ul className="space-y-2" aria-label="Tus direcciones">
              {book.items.map((address) => {
                const current = address.id === selected?.id;
                if (renaming === address.id) {
                  return (
                    <li key={address.id}>
                      <RenameAddress
                        address={address}
                        onDone={(label) => {
                          if (label !== null) rename(address.id, label);
                          setRenaming(null);
                        }}
                      />
                    </li>
                  );
                }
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
                      onClick={() => setRenaming(address.id)}
                      aria-label={`Cambiar el nombre de ${address.label}`}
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

/** One address's name, edited where the row was. `onDone(null)` = left as it was. */
function RenameAddress({ address, onDone }: { address: Address; onDone: (label: string | null) => void }) {
  const id = useId();
  const [label, setLabel] = useState(address.label);

  function submit(event: FormEvent) {
    event.preventDefault();
    onDone(label.trim() ? label : null);
  }

  return (
    <form onSubmit={submit} className="space-y-2 rounded-xl border border-primary bg-primary/5 p-3" aria-label={`Nombre de ${address.label}`}>
      <label htmlFor={`${id}-label`} className="text-sm font-semibold">
        Nombre
      </label>
      <Input
        id={`${id}-label`}
        value={label}
        onChange={(event) => setLabel(event.target.value)}
        maxLength={MAX_LABEL_LENGTH}
        placeholder="Ej.: Casa de mamá"
        autoFocus
        className="h-10"
      />
      <p className="truncate text-sm text-muted-foreground">{[address.line, address.area].filter(Boolean).join(' · ')}</p>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={!label.trim()}>
          <Check aria-hidden="true" />
          Guardar
        </Button>
        <Button type="button" variant="ghost" onClick={() => onDone(null)}>
          Cancelar
        </Button>
      </div>
    </form>
  );
}

function NewAddress({ canCancel, onCancel, onSaved }: { canCancel: boolean; onCancel: () => void; onSaved: (address: Address, method: 'search' | 'location') => void }) {
  const id = useId();
  const [label, setLabel] = useState<string>(ADDRESS_LABELS[0]);
  const [custom, setCustom] = useState('');
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Place[] | null>(null);
  const [status, setStatus] = useState<Status>({ kind: 'idle' });
  const busy = status.kind === 'busy';
  const name = (label === 'Otra' ? custom.trim() : label) || 'Otra';

  function finish(place: Place, method: 'search' | 'location') {
    onSaved({ id: newAddressId(), label: name, line: place.line, area: place.area, lat: place.lat, lng: place.lng, updatedAt: Date.now() }, method);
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
          const [place] = await lookup(new URLSearchParams({ lat: lat.toFixed(5), lng: lng.toFixed(5) }).toString());
          finish(place ?? { line: 'Mi ubicación', lat, lng }, 'location');
        } catch (error) {
          setStatus({ kind: 'error', text: (error as Error).message });
        }
      },
      () => setStatus({ kind: 'error', text: 'No pudimos usar tu ubicación. Escribí la dirección.' }),
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
    );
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
          <Button type="submit" disabled={busy} aria-label="Buscar dirección">
            <Search aria-hidden="true" />
            <span className="hidden sm:inline">Buscar</span>
          </Button>
        </div>
      </form>

      {results && results.length > 0 ? (
        <div className="space-y-2">
          <p className="text-sm text-muted-foreground">Elegí la de tu barrio:</p>
          <ul className="space-y-2" aria-label="Direcciones encontradas">
            {results.map((place) => (
              <li key={`${place.lat},${place.lng}`}>
                <button
                  type="button"
                  onClick={() => finish(place, 'search')}
                  className="flex min-h-12 w-full items-center gap-3 rounded-xl border border-border px-3 py-2 text-left transition-colors hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                >
                  <MapPin className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
                  <span className="min-w-0">
                    <span className="block font-medium">{place.line}</span>
                    {place.area ? <span className="block text-muted-foreground">{place.area}</span> : null}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="outline" onClick={locate} disabled={busy}>
          {busy ? <LoaderCircle className="animate-spin" aria-hidden="true" /> : <LocateFixed aria-hidden="true" />}
          Usar mi ubicación
        </Button>
        {canCancel ? (
          <Button type="button" variant="ghost" onClick={onCancel}>
            Volver
          </Button>
        ) : null}
      </div>

      <p role="status" className={cn('text-sm empty:hidden', status.kind === 'error' ? 'text-destructive' : 'text-muted-foreground')}>
        {status.kind === 'idle' ? '' : status.text}
      </p>
      <p className="text-xs text-muted-foreground">Direcciones de OpenStreetMap.</p>
    </div>
  );
}
