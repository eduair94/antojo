import { ExternalLink, UtensilsCrossed } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { SectionHeading } from '@/components/layout/page-header';
import { Badge } from '@/components/ui/badge';
import { ALL_CARD_DISCOUNTS } from '@/lib/card-discounts';
import { cityName, count, percent, price, shortDate, thumbnail } from '@/lib/format';
import { SITE } from '@/lib/site';
import { cn } from '@/lib/utils';
import { partsOf, type CardPick, type NewBranch, type NewLine, type PriceMove, type TopPickEntry, type VideoPick, type WeeklyNote, type WeeklyPart } from '@/lib/weekly/schema';

/** The pieces of /novedades and of the week's note: the same cards in both. */

const CARD = 'flex h-full min-w-0 flex-col gap-2 rounded-xl border border-border bg-card p-4';
const LINK = 'inline-flex min-h-10 items-center font-medium text-primary underline underline-offset-4';
/** "2027-02-28" as "28 feb 2027". */
const day = (date: string) => shortDate(`${date}T12:00:00Z`);

/** The name of a place as the heading of its card: a 40 px target for the finger. */
function PlaceTitle({ href, children, city }: { href: string; children: ReactNode; city?: string | null }) {
  return (
    <div className="min-w-0">
      <h3 className="font-heading text-lg leading-tight font-bold break-words">
        <Link href={href} className="inline-flex min-h-10 items-center underline-offset-4 hover:underline">
          {children}
        </Link>
      </h3>
      {city ? <p className="text-sm text-muted-foreground">{city}</p> : null}
    </div>
  );
}

/** Where a line is sold: the place as a 40 px link and, after it or under it, its city. */
function PlaceLine({ href, place, note }: { href: string; place: string; note: string | null }) {
  return (
    <p className="flex flex-wrap items-center gap-x-2 text-sm text-muted-foreground">
      <Link href={href} className="inline-flex min-h-10 min-w-0 items-center break-words underline underline-offset-4 hover:text-foreground">
        {place}
      </Link>
      {note ? <span>{note}</span> : null}
    </p>
  );
}

function Grid({ children, label, columns = 3 }: { children: ReactNode; label: string; columns?: 3 | 4 }) {
  return (
    <ul aria-label={label} className={cn('grid gap-4 sm:grid-cols-2', columns === 4 ? 'lg:grid-cols-4' : 'lg:grid-cols-3')}>
      {children}
    </ul>
  );
}

function BranchCards({ branches }: { branches: readonly NewBranch[] }) {
  return (
    <Grid label="Locales que se sumaron a PedidosYa" columns={4}>
      {branches.map(({ href, name, city, street, lines, sells, photo }) => (
        <li key={href} className="flex h-full min-w-0 flex-col overflow-hidden rounded-xl border border-border bg-card">
          {photo ? (
            // eslint-disable-next-line @next/next/no-img-element -- the app's own photo server resizes it (thumbnail)
            <img src={thumbnail(photo.url, 320)} alt={photo.name} loading="lazy" decoding="async" className="aspect-[16/10] w-full bg-muted object-cover" />
          ) : (
            <span className="flex aspect-[16/10] w-full items-center justify-center bg-muted text-muted-foreground" aria-hidden="true">
              <UtensilsCrossed className="size-8" />
            </span>
          )}
          <div className="flex flex-1 flex-col gap-2 p-4">
            <PlaceTitle href={href} city={[street, cityName(city)].filter(Boolean).join(', ')}>
              {name}
            </PlaceTitle>
            <ul className="space-y-1 text-sm">
              {sells.map((line) => (
                <li key={line.name} className="flex justify-between gap-3">
                  <span className="min-w-0 break-words">{line.name}</span>
                  <span className="tabular font-bold">{price(line.price)}</span>
                </li>
              ))}
            </ul>
            <p className="mt-auto pt-1 text-sm text-muted-foreground">{count(lines)} productos en su carta</p>
          </div>
        </li>
      ))}
    </Grid>
  );
}

/** Four dishes of the places a note names, beside its summary. Each photo leads to its place. */
export function NotePhotos({ branches }: { branches: readonly NewBranch[] }) {
  const pictured = branches.flatMap(({ href, name, photo }) => (photo ? [{ href, name, photo }] : [])).slice(0, 4);
  if (pictured.length < 4) return null;
  return (
    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-2">
      {pictured.map(({ href, name, photo }) => (
        <li key={href} className="min-w-0">
          <Link href={href} className="group block">
            {/* eslint-disable-next-line @next/next/no-img-element -- the app's own photo server resizes it (thumbnail) */}
            <img
              src={thumbnail(photo.url, 280)}
              alt={photo.name}
              loading="lazy"
              decoding="async"
              className="aspect-[16/10] w-full rounded-lg bg-primary-foreground/10 object-cover"
            />
            <span className="mt-1 block truncate text-sm text-primary-foreground/85 underline-offset-4 group-hover:underline">{name}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

const MOVES = {
  ups: { title: 'Subieron', about: 'Precio de lista', tone: 'text-ember' },
  downs: { title: 'Bajaron', about: 'Precio de lista', tone: 'text-primary' },
  offers: { title: 'Entraron en oferta', about: 'Descuento de la app: puede terminar en cualquier momento', tone: 'text-primary' },
} as const;

/** List prices that went up, the ones that went down and the offers that began, side by side and never mixed. */
export function PriceColumns(moves: Record<keyof typeof MOVES, readonly PriceMove[]>) {
  const columns = (Object.keys(MOVES) as (keyof typeof MOVES)[]).filter((key) => moves[key].length > 0);
  return (
    <div className={cn('grid gap-4', columns.length === 3 ? 'lg:grid-cols-3' : columns.length === 2 && 'lg:grid-cols-2')}>
      {columns.map((key) => (
        <section key={key} aria-label={MOVES[key].title} className={CARD}>
          <div>
            <h3 className="font-heading text-lg font-bold">{MOVES[key].title}</h3>
            <p className="text-sm text-muted-foreground">{MOVES[key].about}</p>
          </div>
          <ul className="divide-y divide-border">
            {moves[key].map(({ href, place, city, product, before, price: now, pct }) => (
              <li key={`${href}-${product}`} className="flex items-start justify-between gap-3 py-2">
                <div className="min-w-0">
                  <p className="font-medium break-words">{product}</p>
                  <PlaceLine href={href} place={place} note={cityName(city)} />
                </div>
                <div className="tabular shrink-0 text-right">
                  <p className={cn('text-lg font-bold', MOVES[key].tone)}>{percent(pct)}</p>
                  <p className="text-sm text-muted-foreground">
                    {price(before)} → {price(now)}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

function CardDiscountCards({ cards }: { cards: readonly CardPick[] }) {
  return (
    <>
      <Grid label="Descuentos con tarjeta">
        {cards.map(({ href, place, city, bank, label, cards: taken, days, cap, until }) => (
          <li key={`${href}-${bank}`} className={CARD}>
            <PlaceTitle href={`${href}#tarjetas`} city={cityName(city)}>
              {place}
            </PlaceTitle>
            <p className="text-lg font-bold text-primary">
              {label} con {bank}
            </p>
            <p className="text-sm">{taken}</p>
            <p className="mt-auto pt-1 text-sm text-muted-foreground">
              {[days && days.charAt(0).toUpperCase() + days.slice(1), cap, until && `Hasta el ${day(until)}`].filter(Boolean).join(' · ')}
            </p>
          </li>
        ))}
      </Grid>
      <p className="mt-3 text-sm text-muted-foreground">
        Suelen valer al pagar en el local. Si pedís por una app, preguntá antes. Datos de{' '}
        <a href={ALL_CARD_DISCOUNTS} className="inline-flex min-h-10 items-center underline underline-offset-4">
          Cambio Uruguay
        </a>
        .
      </p>
    </>
  );
}

export function VideoCards({ videos }: { videos: readonly VideoPick[] }) {
  return (
    <Grid label="Videos de influencers">
      {videos.map(({ href, place, city, creator, platform, at, url, verdict, product, said, ad }) => (
        <li key={url} className={CARD}>
          <PlaceTitle href={href} city={cityName(city)}>
            {place}
          </PlaceTitle>
          <div className="flex flex-wrap gap-1.5">
            <Badge variant="secondary">{verdict}</Badge>
            {ad ? <Badge variant="outline">Publicidad</Badge> : null}
          </div>
          <p className="text-pretty break-words">{said}.</p>
          {product ? <p className="text-sm text-muted-foreground">Probó: {product}</p> : null}
          <p className="mt-auto text-sm text-muted-foreground">
            {creator}, {day(at)}
            <br />
            <a href={url} target="_blank" rel="noopener nofollow" className={cn(LINK, 'gap-1.5')}>
              Ver el video en {platform}
              <ExternalLink className="size-4" aria-hidden="true" />
              <span className="sr-only">(se abre en otra pestaña)</span>
            </a>
          </p>
        </li>
      ))}
    </Grid>
  );
}

function PickCards({ picks }: { picks: readonly TopPickEntry[] }) {
  return (
    <Grid label="Lugares recomendados">
      {picks.map(({ href, place, food, topHref, position, people, inFavour, why }) => (
        <li key={href} className={CARD}>
          <PlaceTitle href={href} city={`${food}, puesto ${position} según la gente`}>
            {place}
          </PlaceTitle>
          <p className="text-pretty break-words">{why}.</p>
          <p className="mt-auto text-sm text-muted-foreground">
            {count(inFavour)} de {count(people)} personas opinan a favor.
            <br />
            <Link href={topHref} className={LINK}>
              Ver el top de {food.toLowerCase()}
            </Link>
          </p>
        </li>
      ))}
    </Grid>
  );
}

/** What the menus added, as the day's page lists it. */
export function NewLines({ lines }: { lines: readonly NewLine[] }) {
  return (
    <Grid label="Platos nuevos en las cartas">
      {lines.map(({ href, place, city, product, price: value, at, image }) => (
        <li key={`${href}-${product}`} className="flex h-full min-w-0 gap-4 rounded-xl border border-border bg-card p-3">
          {image ? (
            // eslint-disable-next-line @next/next/no-img-element -- the app's own photo server resizes it (thumbnail)
            <img src={thumbnail(image, 112)} alt="" loading="lazy" decoding="async" className="size-28 shrink-0 rounded-lg bg-muted object-cover" />
          ) : (
            <span className="flex size-28 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground" aria-hidden="true">
              <UtensilsCrossed className="size-7" />
            </span>
          )}
          <div className="flex min-w-0 flex-1 flex-col">
            <h3 className="font-heading text-lg leading-tight font-bold break-words">{product}</h3>
            <p className="tabular mt-1 text-lg font-bold text-primary">{price(value)}</p>
            <div className="mt-auto">
              <PlaceLine href={href} place={place} note={[cityName(city), `visto el ${shortDate(at)}`].filter(Boolean).join(', ')} />
            </div>
          </div>
        </li>
      ))}
    </Grid>
  );
}

const TITLES: Record<WeeklyPart, string> = {
  branches: 'Se sumaron a PedidosYa',
  prices: 'Precios que se movieron',
  cards: 'Descuentos con tarjeta',
  videos: 'Lo que probaron los influencers',
  picks: 'Tres lugares que recomienda la gente',
};

/** Every part of a note that has facts: its heading, its comment and its cards. */
export function WeeklySections({ note: { facts, words } }: { note: WeeklyNote }) {
  const body: Record<WeeklyPart, ReactNode> = {
    branches: <BranchCards branches={facts.branches} />,
    prices: <PriceColumns ups={facts.ups} downs={facts.downs} offers={facts.offers} />,
    cards: <CardDiscountCards cards={facts.cards} />,
    videos: <VideoCards videos={facts.videos} />,
    picks: <PickCards picks={facts.picks} />,
  };
  return partsOf(facts).map((part) => (
    <section key={part} aria-labelledby={part} className="mb-10">
      <SectionHeading id={part} title={TITLES[part]} lede={words[part]} />
      {body[part]}
    </section>
  ));
}

/** Who made the text and who answers for it. */
export function WeeklyByline({ date }: { date: string }) {
  return (
    <p className="text-sm text-muted-foreground">
      {day(date)}. Nota preparada con IA a partir de los datos de Antojo, sin revisión humana previa. Responsable del sitio:{' '}
      <Link href="/acerca" className="underline underline-offset-4 hover:text-foreground">
        {SITE.owner}
      </Link>
      . ¿Viste un error?{' '}
      <Link href="/contacto" className="underline underline-offset-4 hover:text-foreground">
        Avisanos
      </Link>
      .
    </p>
  );
}
