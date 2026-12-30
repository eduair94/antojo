import { MapPin, Star, UtensilsCrossed } from 'lucide-react';
import Link from 'next/link';
import { TriedButton } from '@/components/my-tops/tried-button';
import { count, price, thumbnail } from '@/lib/format';
import { ratingText } from '@/lib/places';
import type { TopLine } from '@/lib/tops/menu';
import { CARTA_TIERS, type TopDish, type TopEntry } from '@/lib/tops/schema';
import { madeText, onMenuText, opinionsText, optionsText, sourcesText } from '@/lib/tops/text';
import type { NewTried } from '@/lib/tried';
import { EntryMark } from './entry-mark';
import { SourceList } from './source-list';
import { TierBadge } from './tier-badge';
import { CardReach } from './top-reach';

/** One place of a ranking: how many recommend it (none, in the ranking of every source, when nobody named it), what they say, what to order and what it costs today. */
export function TopCard({
  entry,
  position,
  lines,
  buyHref,
  fromMenus = false,
  byDiet = false,
  tried,
}: {
  entry: TopEntry;
  position: number;
  lines: readonly TopLine[];
  buyHref: string | null;
  /** In a ranking made from the menus. */
  fromMenus?: boolean;
  /** In a ranking of what menus state for a diet. */
  byDiet?: boolean;
  /** The place as the checklist keeps it. */
  tried: NewTried;
}) {
  // In the ranking of every source the score has its own line, for all its places.
  const rating = fromMenus || entry.reviews ? null : ratingText(entry.google?.rating ?? null, entry.google?.count ?? null);
  const href = entry.href ?? buyHref;
  return (
    <li id={entry.slug} className="scroll-mt-[calc(var(--header-h)+1rem)] rounded-2xl border border-border bg-card p-4 target:border-primary sm:p-5">
      <div className="flex items-start gap-3">
        <span className="tabular w-7 shrink-0 pt-2.5 text-center text-xl font-bold text-muted-foreground">
          <span className="sr-only">Puesto </span>
          {position}
        </span>
        <EntryMark entry={entry} />
        <div className="min-w-0 flex-1">
          <h3 className="text-lg leading-snug font-bold break-words">
            {href ? (
              <Link href={href} className="underline-offset-4 hover:underline focus-visible:rounded focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none">
                {entry.name}
              </Link>
            ) : (
              entry.name
            )}
          </h3>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-sm text-muted-foreground">
            {entry.cities.length > 0 ? (
              <span className="inline-flex items-center gap-1">
                <MapPin className="size-3.5" aria-hidden="true" />
                {entry.cities.slice(0, 3).join(', ')}
                {entry.placeIds.length > 1 ? ` · ${count(entry.placeIds.length)} locales` : ''}
              </span>
            ) : entry.kind === 'marca' ? (
              'Marca envasada'
            ) : entry.dish ? (
              `En ${count(entry.dish.places)} lugares`
            ) : null}
            {rating ? (
              <span className="tabular inline-flex items-center gap-1">
                <Star className="size-3.5 fill-gilt text-gilt" aria-hidden="true" />
                {rating} en Google
              </span>
            ) : null}
          </p>
          <CardReach points={entry.points} />
        </div>
        <TierBadge tier={entry.tier} name={fromMenus ? CARTA_TIERS[entry.tier] : undefined} className="size-10 rounded-lg text-xl" />
      </div>

      <div className="mt-3 space-y-3 sm:pl-10">
        {entry.why ? <p className="max-w-2xl">{entry.why}.</p> : null}

        {entry.dish ? (
          <DishScores dish={entry.dish} reviews={entry.reviews} />
        ) : fromMenus || entry.reviews ? (
          <SourceScores entry={entry} fromMenus={fromMenus} byDiet={byDiet} />
        ) : (
          <Approval entry={entry} />
        )}

        {entry.products.length > 0 ? (
          <p className="text-sm">
            <span className="font-semibold">Nombran:</span> {entry.products.map(({ name, people }) => (people > 1 ? `${name} (${people})` : name)).join(', ')}
          </p>
        ) : null}

        {lines.length > 0 ? (
          <ul className="grid grid-cols-3 gap-2" aria-label={entry.dish ? `Dónde venden ${entry.name}` : `En la carta de ${entry.name}`}>
            {lines.map((line) => (
              <li key={line.place?.href ?? line.name} className="relative flex gap-x-3 gap-y-1.5 rounded-xl bg-muted/60 p-2 max-sm:flex-col sm:items-center">
                {line.image ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={thumbnail(line.image, 56)}
                    alt=""
                    width={56}
                    height={56}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    className="size-14 shrink-0 rounded-lg object-cover"
                  />
                ) : (
                  <span aria-hidden="true" className="flex size-14 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground/60">
                    <UtensilsCrossed className="size-5" />
                  </span>
                )}
                <span className="min-w-0">
                  <span className="line-clamp-2 text-sm leading-snug break-words">{line.name}</span>
                  <span className="tabular text-sm font-bold text-ember">{price(line.price)}</span>
                  {line.place ? (
                    <Link
                      href={line.place.href}
                      className="line-clamp-2 text-xs break-words text-muted-foreground underline underline-offset-2 after:absolute after:inset-0 after:rounded-xl focus-visible:outline-none focus-visible:after:ring-3 focus-visible:after:ring-ring/50"
                    >
                      {line.place.name}
                    </Link>
                  ) : null}
                </span>
              </li>
            ))}
          </ul>
        ) : null}

        <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
          <TriedButton item={tried} />
          {href ? (
            <Link href={href} className="inline-flex min-h-10 items-center text-sm font-semibold text-primary underline underline-offset-4 hover:decoration-2">
              {entry.dish ? 'Ver todos los lugares y precios' : entry.href ? (lines.length > 0 ? 'Ver la carta y cómo pedir' : 'Ver el local') : 'Dónde comprarlo'}
            </Link>
          ) : null}
          {entry.links.length > 0 ? (
            <details className="open:basis-full">
              <summary className="min-h-10 cursor-pointer py-2.5 text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground">Dónde lo dicen</summary>
              <SourceList links={entry.links} className="pt-1 pb-2" />
            </details>
          ) : null}
        </div>
      </div>
    </li>
  );
}

/** How many are in favour, as a bar and in words. */
function Approval({ entry }: { entry: TopEntry }) {
  return (
    <div>
      {/* The words below say the same. */}
      <div className="h-1.5 max-w-md overflow-hidden rounded-full bg-muted" aria-hidden="true">
        <div className="h-full rounded-full bg-primary" style={{ width: `${Math.round((100 * entry.inFavour) / entry.people)}%` }} />
      </div>
      <p className="tabular mt-1.5 text-sm text-muted-foreground">{opinionsText(entry)}</p>
    </div>
  );
}

/** A dish: where it is, in what variants, and how those places are scored. */
function DishScores({ dish, reviews }: { dish: TopDish; reviews: TopEntry['reviews'] }) {
  return (
    <dl className="tabular grid gap-x-4 gap-y-1 text-sm sm:grid-cols-[auto_1fr]">
      <dt className="font-semibold">En las cartas</dt>
      <dd className="text-muted-foreground max-sm:mb-1">{madeText(dish)}.</dd>
      {dish.versions.length > 1 ? (
        <>
          <dt className="font-semibold">Cuáles</dt>
          <dd className="text-muted-foreground max-sm:mb-1">{dish.versions.map(({ name, places }) => `${name} (${count(places)})`).join(', ')}</dd>
        </>
      ) : null}
      {reviews ? (
        <>
          <dt className="font-semibold">Google Maps</dt>
          <dd className="inline-flex items-center gap-1 text-muted-foreground">
            <Star className="size-3.5 fill-gilt text-gilt" aria-hidden="true" />
            {ratingText(reviews.rating, null)} en {count(reviews.count)} reseñas de esos lugares
          </dd>
        </>
      ) : null}
    </dl>
  );
}

/** What each source says of it, one per line. */
function SourceScores({ entry, fromMenus, byDiet }: { entry: TopEntry; fromMenus: boolean; byDiet: boolean }) {
  const { reviews, menu } = entry;
  return (
    <dl className="tabular grid gap-x-4 gap-y-1 text-sm sm:grid-cols-[auto_1fr]">
      <dt className="font-semibold">Google Maps</dt>
      <dd className="inline-flex items-center gap-1 text-muted-foreground max-sm:mb-1">
        {reviews ? (
          <>
            <Star className="size-3.5 fill-gilt text-gilt" aria-hidden="true" />
            {ratingText(reviews.rating, null)} en {count(reviews.count)} reseñas
          </>
        ) : (
          'Con menos de cien reseñas, o sin ficha.'
        )}
      </dd>
      {fromMenus ? (
        <>
          <dt className="font-semibold">En su carta</dt>
          <dd className="text-muted-foreground max-sm:mb-1">{menu ? (byDiet ? optionsText(menu) : onMenuText(menu)) : 'No figura en la que leímos: lo recomienda la gente.'}</dd>
        </>
      ) : null}
      <dt className="font-semibold">Internet y prensa</dt>
      <dd className="text-muted-foreground">{entry.people > 0 ? `${sourcesText(entry.sources)}: ${opinionsText(entry)}` : 'Nadie lo nombró en lo que leímos.'}</dd>
    </dl>
  );
}
