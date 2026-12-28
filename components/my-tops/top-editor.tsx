'use client';

import { ArrowDown, ArrowLeft, ArrowUp, Trash2, X } from 'lucide-react';
import Link from 'next/link';
import { useId, useRef, useState } from 'react';
import { useNavigation } from '@/components/layout/navigation-progress';
import { EntryMark } from '@/components/tops/entry-mark';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { Textarea } from '@/components/ui/textarea';
import { addPick, MAX_ENTRIES, movePick, OWN_TOPS_PATH, pickKey, TOP_TEXT, type OwnTop, type TopPick } from '@/lib/own-tops';
import { changeTop, deleteTop } from './own-top-store';
import { PickSearch } from './pick-search';
import { ShareTop } from './share-top';

/**
 * One top being edited. Everything is saved as it changes. An entry moves with
 * its number (a list to pick the position from, as in Letterboxd's ranked
 * lists: twenty places away in one go) or one step with the arrows: both work
 * by touch and with the keyboard, which dragging does not.
 */
export function TopEditor({ top, onDelete }: { top: OwnTop; onDelete: (top: OwnTop) => void }) {
  const id = useId();
  const { navigate } = useNavigation();
  const [said, setSaid] = useState('');
  const list = useRef<HTMLOListElement>(null);
  const { entries } = top;

  const move = (from: number, to: number) => {
    changeTop(top.id, (current) => ({ entries: movePick(current.entries, from, to) }));
    setSaid(`${entries[from].name}: puesto ${to + 1} de ${entries.length}.`);
  };
  const remove = (index: number) => {
    changeTop(top.id, (current) => ({ entries: current.entries.filter((_, at) => at !== index) }));
    setSaid(`Sacaste ${entries[index].name}.`);
    // The button that was tapped is gone: the list takes the focus.
    list.current?.focus();
  };
  const annotate = (index: number, note: string) => changeTop(top.id, (current) => ({ entries: current.entries.map((entry, at) => (at === index ? { ...entry, note } : entry)) }));
  const add = (pick: TopPick) => {
    changeTop(top.id, (current) => ({ entries: addPick(current.entries, pick) }));
    setSaid(`Agregaste ${pick.name} en el puesto ${entries.length + 1}.`);
  };

  return (
    <div className="mx-auto max-w-3xl" data-clarity-mask="true">
      <Link href={OWN_TOPS_PATH} className="mb-2 inline-flex min-h-10 items-center gap-1.5 text-sm font-medium text-primary underline-offset-4 hover:underline">
        <ArrowLeft className="size-4" aria-hidden="true" />
        Mis tops
      </Link>
      <h1 className="mb-4 text-2xl font-extrabold tracking-tight sm:text-3xl">Armá tu top</h1>

      <div className="mb-6 space-y-4">
        <div className="space-y-1.5">
          <label htmlFor={`${id}-title`} className="text-sm font-medium">
            Título
          </label>
          <Input
            id={`${id}-title`}
            value={top.title}
            maxLength={TOP_TEXT.title}
            autoComplete="off"
            placeholder="Las mejores milanesas del barrio"
            onChange={(event) => changeTop(top.id, () => ({ title: event.target.value }))}
            className="h-12 text-lg font-bold md:text-lg"
          />
        </div>
        <div className="space-y-1.5">
          <label htmlFor={`${id}-intro`} className="text-sm font-medium">
            Contá cómo los elegiste (opcional)
          </label>
          <Textarea id={`${id}-intro`} value={top.intro ?? ''} maxLength={TOP_TEXT.intro} rows={2} onChange={(event) => changeTop(top.id, () => ({ intro: event.target.value }))} />
        </div>
      </div>

      <h2 className="tabular mb-3 text-lg font-bold">
        Puestos{' '}
        <span className="text-sm font-medium text-muted-foreground">
          {entries.length} de {MAX_ENTRIES}
        </span>
      </h2>
      <ol ref={list} tabIndex={-1} aria-label="Puestos" className="mb-4 space-y-2 outline-none">
        {entries.map((entry, index) => (
          <li key={pickKey(entry)} className="space-y-2 rounded-2xl border border-border bg-card p-3">
            <div className="flex items-center gap-3">
              <NativeSelect
                aria-label={`Puesto de ${entry.name}`}
                value={index}
                onChange={(event) => move(index, Number(event.target.value))}
                className="tabular w-[4.25rem] text-lg font-bold md:text-lg"
              >
                {entries.map((other, position) => (
                  <option key={pickKey(other)} value={position}>
                    {position + 1}
                  </option>
                ))}
              </NativeSelect>
              <EntryMark entry={{ name: entry.name, logo: entry.image ?? null }} />
              <p className="min-w-0 flex-1 leading-tight">
                <span className="line-clamp-2 font-bold break-words">{entry.name}</span>
                {entry.detail ? <span className="line-clamp-1 text-sm text-muted-foreground">{entry.detail}</span> : null}
              </p>
              <Button type="button" variant="ghost" size="icon" aria-label={`Sacar ${entry.name}`} onClick={() => remove(index)}>
                <X aria-hidden="true" />
              </Button>
            </div>
            <div className="flex items-center gap-2">
              <Input
                aria-label={`Nota sobre ${entry.name}`}
                value={entry.note ?? ''}
                maxLength={TOP_TEXT.note}
                autoComplete="off"
                placeholder="Qué pedir, por qué va acá…"
                onChange={(event) => annotate(index, event.target.value)}
                className="h-10 min-w-0 flex-1"
              />
              <Button type="button" variant="outline" size="icon" aria-label={`Subir ${entry.name}`} disabled={index === 0} onClick={() => move(index, index - 1)}>
                <ArrowUp aria-hidden="true" />
              </Button>
              <Button type="button" variant="outline" size="icon" aria-label={`Bajar ${entry.name}`} disabled={index === entries.length - 1} onClick={() => move(index, index + 1)}>
                <ArrowDown aria-hidden="true" />
              </Button>
            </div>
          </li>
        ))}
      </ol>
      <p role="status" className="sr-only">
        {said}
      </p>
      {entries.length < MAX_ENTRIES ? (
        <PickSearch position={entries.length + 1} taken={new Set(entries.map(pickKey))} onPick={add} />
      ) : (
        <p className="text-sm text-muted-foreground">Llegaste a {MAX_ENTRIES} puestos. Sacá uno para agregar otro.</p>
      )}

      <ShareTop top={top} />

      <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4">
        <p className="text-sm text-muted-foreground">Se guarda solo a medida que lo cambiás.</p>
        <Button
          type="button"
          variant="ghost"
          onClick={() => {
            deleteTop(top.id);
            onDelete(top);
            navigate(OWN_TOPS_PATH);
          }}
        >
          <Trash2 aria-hidden="true" />
          Borrar este top
        </Button>
      </div>
    </div>
  );
}
