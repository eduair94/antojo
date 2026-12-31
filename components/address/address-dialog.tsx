'use client';

import { Check, LoaderCircle, LocateFixed, MapPin, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import dynamic from 'next/dynamic';
import { useCallback, useEffect, useId, useRef, useState, type RefObject } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { track } from '@/lib/analytics';
import { ADDRESS_LABELS, addressKind, freeLabel, inUruguay, lineAfterMove, MAX_LABEL_LENGTH, newAddressId, sameStreet, type Address } from '@/lib/addresses';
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

/** The barrio or city a line names, when no street was found: where the map opens to mark it. */
interface Near {
  name: string;
  lat: number;
  lng: number;
}

class LookupError extends Error {
  constructor(
    message: string,
    readonly near?: Near,
  ) {
    super(message);
  }
}

async function lookup(query: string): Promise<{ places: Place[]; near?: Near }> {
  const response = await fetch(`/api/direcciones?${query}`);
  const body = (await response.json().catch(() => ({}))) as { items?: Place[]; near?: Near; error?: string };
  if (!response.ok || body.error) throw new LookupError(body.error ?? 'No pudimos buscar la dirección.', body.near);
  return { places: body.items ?? [], near: body.near };
}

/** The place at a point; null when nobody knows its street or the service failed: the point is what searches use. */
async function placeAtPoint({ lat, lng }: { lat: number; lng: number }): Promise<Place | null> {
  const found = await lookup(new URLSearchParams({ lat: lat.toFixed(5), lng: lng.toFixed(5) }).toString()).catch(() => null);
  return found?.places[0] ?? null;
}

/** How the visitor got the point of an address, for analytics. */
type Method = 'search' | 'location' | 'map';

/** A computer without GPS answers with its provider's city: that far off, the visitor has to write the street. */
const ROUGH_METERS = 1500;

/**
 * The visitor's delivery addresses: pick one, edit one (name, street and
 * number, or the pin on the map), delete one, or add one. Adding is for
 * anybody (owner, 2026-12-25: "que mi tía pueda"): the device's location or
 * a street, and the tap on the answer saves it. The name is given ("Casa")
 * and, like the pin, can be changed later with the pencil.
 */
export function AddressDialog({
  open,
  startAdding,
  startLine,
  returnFocus,
  onOpenChange,
  onChosen,
}: {
  open: boolean;
  startAdding: boolean;
  /** A street the visitor already typed somewhere else. */
  startLine?: string;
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
        // One column that never grows past the dialog: a long street truncates instead of pushing the buttons off a phone.
        data-clarity-mask="true"
        className="max-h-[90dvh] grid-cols-[minmax(0,1fr)] gap-5 overflow-y-auto p-5 sm:max-w-md"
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
          <DialogTitle className="font-heading text-xl">{editing ? 'Editar dirección' : '¿A dónde te lo envían?'}</DialogTitle>
          <DialogDescription className="text-base">
            {editing
              ? 'Cambiá el nombre, la calle o el punto en el mapa.'
              : formOpen
                ? 'Así ves primero los lugares que te quedan cerca, y no llamás a uno que no llega.'
                : 'Elegí una dirección o cambiala con el lápiz.'}
          </DialogDescription>
        </DialogHeader>
        <DialogClose asChild>
          <Button variant="ghost" size="icon" className="absolute top-3 right-3" aria-label="Cerrar">
            <X aria-hidden="true" />
          </Button>
        </DialogClose>

        {editing ? (
          <EditForm
            key={editing.id}
            initial={editing}
            onCancel={closeForm}
            onSaved={(address, { pinned }) => {
              update(address);
              track({ name: 'address_edit', params: { kind: addressKind(address.label), changed: changedParts(editing, address), pinned: pinned ? 1 : 0 } });
              closeForm();
              // The address in use moved: searches follow it, as when one is chosen.
              if (editing.id === selected?.id) onChosen(address);
            }}
          />
        ) : formOpen ? (
          <AddForm
            line={startLine}
            onCancel={empty ? undefined : closeForm}
            onFound={(place, method) => {
              const address: Address = { id: newAddressId(), label: freeLabel(book, place.line), ...place, updatedAt: Date.now() };
              save(address);
              track({ name: 'address_add', params: { kind: addressKind(address.label), method, pinned: method === 'map' ? 1 : 0 } });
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
                        'flex min-h-14 min-w-0 flex-1 items-center gap-3 rounded-xl border px-3 py-2 text-left transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none',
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
        {/* One thing at a time: the account is offered where the addresses are listed. */}
        {formOpen ? null : (
          <div className="border-t border-border pt-4">
            <AccountPanel />
          </div>
        )}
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

interface Missed {
  reason: 'empty' | 'error' | 'other';
  near?: Near;
}

/** Street search and the device's location, with what to say meanwhile: shared by adding and editing. */
function usePlaceLookup(onLocated: (place: Place) => void) {
  const [results, setResults] = useState<Place[] | null>(null);
  const [status, setStatus] = useState<Status>({ kind: 'idle' });
  /** Why the street searched cannot be picked from a list, and the area it names: it is marked on a map instead. */
  const [missed, setMissed] = useState<Missed | null>(null);
  // Only the last thing asked counts, and nothing once the form is gone: a permission granted late must not save an address.
  const turn = useRef(0);
  useEffect(
    () => () => {
      turn.current += 1;
    },
    [],
  );

  /** Forgets what was found and what is still being looked for. */
  function reset() {
    turn.current += 1;
    setResults(null);
    setMissed(null);
    setStatus({ kind: 'idle' });
  }

  async function search(query: string) {
    const mine = ++turn.current;
    const q = query.trim();
    if (q.length < 3) {
      setStatus({ kind: 'error', text: 'Escribí tu calle y número.' });
      return;
    }
    setResults(null);
    setMissed(null);
    setStatus({ kind: 'busy', text: 'Buscando la dirección…' });
    try {
      const { places, near } = await lookup(new URLSearchParams({ direccion: q }).toString());
      if (turn.current !== mine) return;
      setResults(places);
      if (places.length === 0) setMissed({ reason: 'empty', near });
      setStatus(places.length ? { kind: 'idle' } : { kind: 'error', text: 'No la encontramos.' });
    } catch (error) {
      if (turn.current !== mine) return;
      setMissed({ reason: 'error', near: error instanceof LookupError ? error.near : undefined });
      setStatus({ kind: 'error', text: (error as Error).message });
    }
  }

  function locate() {
    const mine = ++turn.current;
    if (!('geolocation' in navigator)) {
      setStatus({ kind: 'error', text: 'Tu navegador no comparte la ubicación. Escribí tu calle y número.' });
      return;
    }
    setResults(null);
    setMissed(null);
    setStatus({ kind: 'busy', text: 'Buscando tu ubicación. Si te pregunta, tocá «Permitir».' });
    navigator.geolocation.getCurrentPosition(
      async ({ coords: { latitude: lat, longitude: lng, accuracy } }) => {
        if (turn.current !== mine) return;
        if (!inUruguay(lat, lng) || accuracy > ROUGH_METERS) {
          setStatus({ kind: 'error', text: 'Tu ubicación no salió exacta. Escribí tu calle y número.' });
          return;
        }
        // The point is what counts: without a street name it is still where the visitor is.
        const found = await placeAtPoint({ lat, lng });
        if (turn.current !== mine) return;
        setStatus({ kind: 'idle' });
        onLocated({ ...(found ?? { line: 'Mi ubicación' }), lat, lng });
      },
      () => {
        if (turn.current === mine) setStatus({ kind: 'error', text: 'No pudimos usar tu ubicación. Escribí tu calle y número.' });
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
    );
  }

  return { results, setResults, status, setStatus, missed, setMissed, reset, busy: status.kind === 'busy', search, locate };
}

function StatusLine({ status }: { status: Status }) {
  return (
    <p role="status" className={cn('empty:hidden', status.kind === 'error' ? 'font-medium text-destructive' : 'text-muted-foreground')}>
      {status.kind === 'idle' ? '' : status.text}
    </p>
  );
}

function FoundPlaces({ places, onChoose }: { places: Place[]; onChoose: (place: Place) => void }) {
  return (
    <div className="space-y-2">
      <p className="font-semibold">{places.length === 1 ? 'Tocala para usarla:' : 'Tocá la tuya:'}</p>
      <ul className="space-y-2" aria-label="Direcciones encontradas">
        {places.map((found) => (
          <li key={`${found.lat},${found.lng}`}>
            <button
              type="button"
              onClick={() => onChoose(found)}
              className="flex min-h-14 w-full items-center gap-3 rounded-xl border border-primary/40 bg-primary/5 px-3 py-2 text-left transition-colors hover:bg-primary/10 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
            >
              <MapPin className="size-5 shrink-0 text-primary" aria-hidden="true" />
              <span className="min-w-0">
                <span className="block font-semibold">{found.line}</span>
                {found.area ? <span className="block text-muted-foreground">{found.area}</span> : null}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Where the map opens when the line names no barrio or city: the middle of Montevideo, far enough out to see it whole. */
const MONTEVIDEO = { lat: -34.88, lng: -56.165, zoom: 11.5 };
/** Close enough to read the street names of a barrio. */
const AREA_ZOOM = 14.5;

/**
 * An address no search knows (a block and lot of the Costa, a new street) is
 * marked on the map, as in Uber and the delivery apps, and keeps the words
 * the visitor wrote: they are what the courier reads.
 */
function MarkOnMap({ line, missed, onMarked }: { line: string; missed: Missed; onMarked: (place: Place) => void }) {
  const [point, setPoint] = useState<{ lat: number; lng: number } | null>(null);
  const [saving, setSaving] = useState(false);
  /** The map did not load (no WebGL, or it is blocked): the middle of the area named has to do. */
  const [noMap, setNoMap] = useState(false);
  const gone = useRef(false);
  const start = missed.near ? { ...missed.near, zoom: AREA_ZOOM } : MONTEVIDEO;
  const chosen = point ?? (noMap && missed.near ? { lat: missed.near.lat, lng: missed.near.lng } : null);
  useEffect(() => {
    gone.current = false;
    track({ name: 'address_map', params: { reason: missed.reason } });
    return () => {
      gone.current = true;
    };
  }, [missed.reason]);

  async function save() {
    if (!chosen) return;
    setSaving(true);
    const found = point ? await placeAtPoint(point) : null;
    // The visitor wrote something else or closed the form meanwhile.
    if (gone.current) return;
    onMarked({ line: line.trim(), area: found?.area ?? missed.near?.name, lat: Number(chosen.lat.toFixed(6)), lng: Number(chosen.lng.toFixed(6)) });
  }

  if (noMap && !missed.near) return <p className="text-sm">Tampoco pudimos cargar el mapa. Agregá tu barrio o ciudad al final y buscá de nuevo.</p>;

  return (
    <div className="space-y-3">
      {noMap ? null : <p className="font-semibold">Tocá en el mapa dónde queda{missed.near ? ` (${missed.near.name})` : ''}:</p>}
      <PinMap
        point={start}
        zoom={start.zoom}
        onMove={setPoint}
        onFail={() => setNoMap(true)}
        failedText={`No pudimos cargar el mapa. Podés guardarla en el centro de ${missed.near?.name}.`}
        className={cn('h-64', saving && 'pointer-events-none')}
      />
      <Button type="button" size="lg" className="w-full" onClick={() => void save()} disabled={!chosen || saving}>
        {saving ? <LoaderCircle className="animate-spin" aria-hidden="true" /> : <Check aria-hidden="true" />}
        {point ? 'Usar este punto' : chosen ? 'Guardar así' : 'Marcá el punto para seguir'}
      </Button>
    </div>
  );
}

const SOURCES = <p className="text-xs text-muted-foreground">Direcciones: IDE Uruguay y OpenStreetMap.</p>;

/** A new address in as few steps as it takes: "Usar mi ubicación" saves it; so does the tap on the street found. */
function AddForm({ line = '', onFound, onCancel }: { line?: string; onFound: (place: Place, method: Method) => void; onCancel?: () => void }) {
  const id = useId();
  const [query, setQuery] = useState(line);
  const { results, status, missed, setMissed, reset, busy, search, locate } = usePlaceLookup((place) => onFound(place, 'location'));

  return (
    <div className="space-y-4">
      <Button type="button" size="lg" className="w-full" onClick={locate} disabled={busy}>
        {busy ? <LoaderCircle className="animate-spin" aria-hidden="true" /> : <LocateFixed aria-hidden="true" />}
        Usar mi ubicación
      </Button>

      <form
        onSubmit={(event) => {
          event.preventDefault();
          void search(query);
        }}
        className="space-y-2"
        role="search"
        aria-label="Buscar una dirección"
      >
        <label htmlFor={`${id}-q`} className="font-semibold">
          O escribí tu calle y número
        </label>
        <div className="flex gap-2">
          <Input
            id={`${id}-q`}
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              // What was found, or is on its way, is for what was written before.
              reset();
            }}
            placeholder="Ej.: 8 de Octubre 2700"
            autoComplete="street-address"
            enterKeyHint="search"
            maxLength={120}
            className="h-12 flex-1 text-base md:text-base"
          />
          <Button type="submit" size="lg" variant="outline" disabled={busy}>
            Buscar
          </Button>
        </div>
      </form>

      <StatusLine status={status} />
      {results && results.length > 0 ? (
        <>
          <FoundPlaces places={results} onChoose={(place) => onFound(place, 'search')} />
          {missed ? null : (
            <Button type="button" variant="ghost" onClick={() => setMissed({ reason: 'other', near: { ...results[0], name: results[0].area ?? results[0].line } })}>
              <MapPin aria-hidden="true" />
              No es ninguna: marcarla en el mapa
            </Button>
          )}
        </>
      ) : null}
      {missed ? <MarkOnMap line={query} missed={missed} onMarked={(place) => onFound(place, 'map')} /> : null}
      {onCancel ? (
        <Button type="button" variant="ghost" onClick={onCancel}>
          Volver
        </Button>
      ) : null}
      {SOURCES}
    </div>
  );
}

/**
 * A saved address: its name, its street, and the pin on the map, which the
 * visitor can drag to the door.
 */
function EditForm({ initial, onCancel, onSaved }: { initial: Address; onCancel: () => void; onSaved: (address: Address, how: { pinned: boolean }) => void }) {
  const id = useId();
  const known = (ADDRESS_LABELS as readonly string[]).includes(initial.label) && initial.label !== 'Otra';
  const [label, setLabel] = useState<string>(known ? initial.label : 'Otra');
  const [custom, setCustom] = useState(known ? '' : initial.label);
  const [query, setQuery] = useState(initial.line);
  const [place, setPlace] = useState<Place>({ line: initial.line, area: initial.area, lat: initial.lat, lng: initial.lng });
  const [pinned, setPinned] = useState(false);
  const { results, setResults, status, setStatus, reset, busy, search, locate } = usePlaceLookup(choose);
  const name = (label === 'Otra' ? custom.trim() : label) || 'Otra';
  // The place as of now, for answers that arrive after the pin moved again.
  const latest = useRef(place);
  useEffect(() => {
    latest.current = place;
  }, [place]);

  function choose(found: Place) {
    setPlace(found);
    setQuery(found.line);
    setResults(null);
    setPinned(false);
    setStatus({ kind: 'idle' });
  }

  // The pin was dropped: the point is the visitor's; the street name comes from the map, the door number stays theirs.
  const onMove = useCallback(async (point: { lat: number; lng: number }) => {
    const current = latest.current;
    const moved = { ...current, lat: Number(point.lat.toFixed(6)), lng: Number(point.lng.toFixed(6)) };
    latest.current = moved;
    setPlace(moved);
    setPinned(true);
    const found = await placeAtPoint(moved);
    // A later drop wins: only apply the answer if the pin is still where it was asked about.
    if (latest.current !== moved) return;
    const next = { ...moved, ...lineAfterMove(moved, found) };
    latest.current = next;
    setPlace(next);
    setQuery(next.line);
  }, []);

  function submit() {
    const typed = query.trim().slice(0, 120);
    // A new door number on the same street is kept as typed; another street has to be found first, or the pin would not match it.
    if (typed && !sameStreet(typed, place.line)) {
      setStatus({ kind: 'error', text: 'Buscá la calle nueva para ubicarla en el mapa.' });
      return;
    }
    const line = typed || place.line;
    onSaved({ id: initial.id, label: name, line, area: place.area, lat: place.lat, lng: place.lng, updatedAt: Date.now() }, { pinned });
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

      <form
        onSubmit={(event) => {
          event.preventDefault();
          void search(query);
        }}
        className="space-y-2"
        role="search"
        aria-label="Buscar una dirección"
      >
        <label htmlFor={`${id}-q`} className="text-sm font-semibold">
          Calle y número
        </label>
        <div className="flex gap-2">
          <Input
            id={`${id}-q`}
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              reset();
            }}
            placeholder="Ej.: Avenida 18 de Julio 1000"
            autoComplete="street-address"
            enterKeyHint="search"
            maxLength={120}
            className="h-10 flex-1"
          />
          <Button type="submit" variant="outline" disabled={busy} aria-label="Buscar dirección">
            <Search aria-hidden="true" />
            <span className="hidden sm:inline">Buscar</span>
          </Button>
        </div>
        <p className="text-xs text-muted-foreground">Para cambiar la calle, buscala de nuevo. Para corregir solo el número, escribilo y guardá.</p>
      </form>

      {results && results.length > 0 ? <FoundPlaces places={results} onChoose={choose} /> : null}

      <div className="space-y-2">
        <PinMap point={place} onMove={onMove} className="h-52" />
        <p className="text-sm text-muted-foreground">
          {pinned ? 'Listo: usamos el punto que marcaste.' : '¿No quedó en tu puerta? Arrastrá el punto o tocá el mapa donde queda.'}
          {place.area ? ` ${place.area}.` : ''}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" onClick={submit} disabled={busy}>
          <Check aria-hidden="true" />
          Guardar cambios
        </Button>
        <Button type="button" variant="outline" onClick={locate} disabled={busy}>
          {busy ? <LoaderCircle className="animate-spin" aria-hidden="true" /> : <LocateFixed aria-hidden="true" />}
          Usar mi ubicación
        </Button>
        <Button type="button" variant="ghost" onClick={onCancel}>
          Cancelar
        </Button>
      </div>

      <StatusLine status={status} />
      {SOURCES}
    </div>
  );
}
