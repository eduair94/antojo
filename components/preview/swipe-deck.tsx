'use client';

import { Eye, Heart, Undo2, X, type LucideIcon } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from 'react';
import { DietTags } from '@/components/dish/diet-tags';
import { Button } from '@/components/ui/button';
import type { DeckChoice, DeckDecision } from '@/lib/deck';
import { dishPhotos, type DishPeek, type PlacePeek, type PreviewCard } from '@/lib/preview';
import { swipeAxis, swipeOutcome, swipeProgress, tapZone, TAP_PX, type SwipeAxis } from '@/lib/swipe';
import { cn } from '@/lib/utils';
import { PhotoInitial, PreviewPhoto } from './preview-photos';
import { usePeek } from './use-peek';

const FLING_MS = 200;
const RETURN_MS = 220;
/** Degrees of turn: one for every 22 px, as if the card hung from its foot. */
const PX_PER_DEGREE = 22;

const moved = (dx: number) => `translateX(${dx}px) rotate(${dx / PX_PER_DEGREE}deg)`;
const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** "Me tienta" or "Paso", over the card: it lights up as the drag gets near to counting. */
function Stamp({ side }: { side: 'like' | 'pass' }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'pointer-events-none absolute top-5 z-1 rounded-xl border-4 bg-card px-3 py-1 font-heading text-2xl font-extrabold',
        side === 'like' ? 'left-5 -rotate-12 border-primary text-primary opacity-[var(--like,0)]' : 'right-5 rotate-12 border-ember text-ember opacity-[var(--pass,0)]',
      )}
    >
      {side === 'like' ? 'Me tienta' : 'Paso'}
    </span>
  );
}

function Face({ card, photo, photos }: { card: PreviewCard; photo: number; photos: string[] }) {
  return (
    <div className="flex size-full flex-col overflow-hidden rounded-3xl border border-border bg-card shadow-lg">
      <div className="relative min-h-0 flex-1 bg-muted">
        {photos.length > 0 ? (
          <PreviewPhoto src={photos[photo % photos.length]} width={640} eager className="absolute inset-0 size-full" />
        ) : (
          <PhotoInitial name={card.title} className="absolute inset-0" />
        )}
        {photos.length > 1 ? (
          <span className="absolute inset-x-4 top-3 flex gap-1.5" aria-hidden="true">
            {photos.map((src, index) => (
              <span key={src} className={cn('h-1 flex-1 rounded-full shadow-sm', index === photo % photos.length ? 'bg-card' : 'bg-card/50')} />
            ))}
          </span>
        ) : null}
      </div>
      <div className="flex min-h-32 shrink-0 flex-col gap-1 p-4">
        <div className="flex items-start justify-between gap-3">
          <p className="line-clamp-2 font-heading text-2xl leading-tight font-bold break-words text-foreground">{card.title}</p>
          {card.price ? (
            <p className="tabular shrink-0 text-right">
              <span className="block text-2xl leading-tight font-bold text-foreground">{card.price}</span>
              {card.priceNote ? (
                <span data-clarity-mask={card.ofMyCard} className="block text-xs text-muted-foreground">
                  {card.priceNote}
                </span>
              ) : null}
            </p>
          ) : null}
        </div>
        {card.subtitle ? <p className="truncate text-base text-muted-foreground">{card.subtitle}</p> : null}
        <p className="flex flex-wrap gap-x-3 gap-y-0.5 text-sm empty:hidden">
          <DietTags line={card.diets} />
        </p>
        {card.facts.length > 0 ? <p className="tabular mt-auto line-clamp-2 text-sm text-muted-foreground">{card.facts.join(' · ')}</p> : null}
      </div>
    </div>
  );
}

interface Drag {
  x: number;
  y: number;
  at: number;
  axis: SwipeAxis | null;
  dx: number;
}

/** One card: dragged sideways when it is on top, still and a little smaller when it waits under it. */
function DeckCard({
  card,
  top,
  returned,
  box,
  onSwipe,
  onOpen,
}: {
  card: PreviewCard;
  top: boolean;
  returned: DeckChoice | null;
  /** The element that moves, for the buttons and keys to throw it too. */
  box: (element: HTMLDivElement | null) => void;
  onSwipe: (choice: DeckChoice) => void;
  onOpen: () => void;
}) {
  const { data } = usePeek<DishPeek | PlacePeek>(card.peek);
  const photos = dishPhotos({ illustration: null, photos: card.photos }, data?.photos);
  const [photo, setPhoto] = useState(0);
  const element = useRef<HTMLDivElement | null>(null);
  const drag = useRef<Drag | null>(null);
  /** A drag ends in a click of its own, which is not a tap. */
  const dragged = useRef(false);

  useLayoutEffect(() => {
    if (!returned || !element.current || calm()) return;
    const from = (returned === 'like' ? 1 : -1) * window.innerWidth;
    element.current.animate([{ transform: moved(from) }, { transform: 'none' }], { duration: RETURN_MS, easing: 'ease-out' });
    // Only when it comes back, not on each render.
  }, [returned]);

  const place = (dx: number) => {
    const style = element.current?.style;
    if (!style) return;
    style.transform = dx ? moved(dx) : '';
    const progress = swipeProgress(dx);
    style.setProperty('--like', String(Math.max(0, progress)));
    style.setProperty('--pass', String(Math.max(0, -progress)));
  };

  const down = (event: PointerEvent<HTMLDivElement>) => {
    dragged.current = false;
    if (!top || !event.isPrimary || event.button !== 0) return;
    drag.current = { x: event.clientX, y: event.clientY, at: event.timeStamp, axis: null, dx: 0 };
  };
  const move = (event: PointerEvent<HTMLDivElement>) => {
    const now = drag.current;
    if (!now || !event.isPrimary) return;
    // The button was let go outside the card, before the drag was ours.
    if (event.buttons === 0) return back();
    const dx = event.clientX - now.x;
    const dy = event.clientY - now.y;
    if (Math.hypot(dx, dy) >= TAP_PX) dragged.current = true;
    if (!now.axis) {
      now.axis = swipeAxis(dx, dy);
      if (now.axis === 'y') drag.current = null;
      if (now.axis === 'x') event.currentTarget.setPointerCapture(event.pointerId);
    }
    if (now.axis !== 'x') return;
    now.dx = dx;
    place(dx);
  };
  const back = () => {
    const dx = drag.current?.dx ?? 0;
    drag.current = null;
    place(0);
    if (dx && !calm()) element.current?.animate([{ transform: moved(dx) }, { transform: 'none' }], { duration: RETURN_MS, easing: 'ease-out' });
  };
  const up = (event: PointerEvent<HTMLDivElement>) => {
    const now = drag.current;
    if (!now) return;
    const outcome = now.axis === 'x' ? swipeOutcome(now.dx, event.timeStamp - now.at) : 0;
    if (outcome === 0) return back();
    drag.current = null;
    onSwipe(outcome === 1 ? 'like' : 'pass');
  };

  return (
    <div className={cn('absolute inset-0 transition-[scale,translate] duration-200', top ? '' : 'translate-y-2 scale-95')} aria-hidden={top ? undefined : true}>
      <div
        ref={(node) => {
          element.current = node;
          if (top) box(node);
        }}
        data-deck-card={top ? 'top' : 'next'}
        className={cn('size-full touch-pan-y select-none', top ? 'cursor-grab active:cursor-grabbing' : 'pointer-events-none')}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={back}
        // The buttons under the card do the same for the keyboard and for screen readers.
        onClick={(event) => {
          if (dragged.current) return;
          const { left, width } = event.currentTarget.getBoundingClientRect();
          const zone = photos.length > 1 ? tapZone(event.clientX - left, width) : 'open';
          if (zone === 'open') onOpen();
          else setPhoto((current) => (current + (zone === 'next' ? 1 : -1) + photos.length) % photos.length);
        }}
      >
        <Stamp side="like" />
        <Stamp side="pass" />
        <Face card={card} photo={photo} photos={photos} />
      </div>
    </div>
  );
}

function Control({ icon: Icon, label, big = false, tone, ...props }: { icon: LucideIcon; label: string; big?: boolean; tone?: string; disabled?: boolean; onClick: () => void }) {
  return (
    <Button variant="ghost" className="h-auto flex-col gap-1.5 px-1 py-1 text-xs font-medium" {...props}>
      <span className={cn('flex items-center justify-center rounded-full border-2 border-border bg-card shadow-sm', big ? 'size-16' : 'my-2 size-12', tone)}>
        <Icon className={big ? 'size-7' : 'size-5'} aria-hidden="true" />
      </span>
      {label}
    </Button>
  );
}

/**
 * The deck: one card at a time, to the right what tempts, to the left what
 * does not. Dragging is never the only way: the same four actions are buttons
 * with their words, and keys on a computer. The card under the top one is the
 * real next one.
 */
export function SwipeDeck({
  card,
  next,
  returned,
  canUndo,
  onChoose,
  onUndo,
  onOpen,
}: {
  card: PreviewCard;
  next: PreviewCard | null;
  returned: DeckDecision | null;
  canUndo: boolean;
  /** Decides at once, so nothing is lost if the deck closes meanwhile, and answers how to go on to the next card. */
  onChoose: (choice: DeckChoice, method: 'gesture' | 'button' | 'key') => () => void;
  onUndo: () => void;
  onOpen: () => void;
}) {
  const box = useRef<HTMLDivElement | null>(null);
  const throwing = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => clearTimeout(throwing.current ?? undefined), []);

  const choose = (choice: DeckChoice, method: 'gesture' | 'button' | 'key') => {
    if (throwing.current) return;
    const element = box.current;
    const wait = element && !calm() ? FLING_MS : 0;
    if (element && wait) {
      const from = element.style.transform || 'none';
      element.style.setProperty(choice === 'like' ? '--like' : '--pass', '1');
      const out = (choice === 'like' ? 1 : -1) * (window.innerWidth / 2 + element.offsetWidth);
      element.animate([{ transform: from }, { transform: moved(out) }], { duration: FLING_MS, easing: 'ease-in', fill: 'forwards' });
    }
    const goOn = onChoose(choice, method);
    // A timer and not the animation's own end, which never comes in a hidden tab.
    throwing.current = setTimeout(() => {
      throwing.current = null;
      goOn();
    }, wait);
  };
  const undo = () => {
    if (!throwing.current && canUndo) onUndo();
  };
  const open = () => {
    if (!throwing.current) onOpen();
  };

  const keys = useRef<(event: KeyboardEvent) => void>(undefined);
  useEffect(() => {
    keys.current = (event) => {
      if (event.repeat || event.altKey || event.metaKey || event.shiftKey) return;
      if (event.key === 'ArrowRight') choose('like', 'key');
      else if (event.key === 'ArrowLeft') choose('pass', 'key');
      else if (event.key === 'Backspace' || (event.ctrlKey && event.key === 'z')) undo();
    };
  });
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => keys.current?.(event);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-hidden px-4 pt-4 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
      <div className="relative mx-auto min-h-0 w-full max-w-md flex-1">
        {[next, card].map((each) =>
          each ? (
            <DeckCard
              // The card that waited is the same one that comes on top: its photo is already there.
              key={each.id}
              card={each}
              top={each.id === card.id}
              returned={returned?.id === each.id ? returned.choice : null}
              box={(node) => {
                box.current = node;
              }}
              onSwipe={(choice) => choose(choice, 'gesture')}
              onOpen={open}
            />
          ) : null,
        )}
      </div>
      <p className="sr-only" aria-live="polite">
        {[card.title, card.subtitle, card.price, ...card.facts].filter(Boolean).join(', ')} <DietTags line={card.diets} />
      </p>
      <div role="group" aria-label="Decidir esta carta" className="mx-auto grid w-full max-w-md shrink-0 grid-cols-4">
        <Control icon={Undo2} label="Deshacer" disabled={!canUndo} onClick={undo} />
        <Control icon={X} label="Paso" big tone="text-ember" onClick={() => choose('pass', 'button')} />
        <Control icon={Heart} label="Me tienta" big tone="text-primary" onClick={() => choose('like', 'button')} />
        <Control icon={Eye} label="Ver más" onClick={open} />
      </div>
      <p className="hidden text-center text-xs text-muted-foreground pointer-fine:block">Con el teclado: ← paso, → me tienta, Retroceso deshace.</p>
    </div>
  );
}
