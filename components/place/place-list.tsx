import { MapPin, Phone, PhoneOff, SearchX, Star, UtensilsCrossed } from 'lucide-react';
import type { ReactNode } from 'react';
import type { Place } from '@/lib/catalog';
import { PreviewLink } from '@/components/preview/preview-link';
import { PlacePreviews } from '@/components/preview/previews';
import { placeId } from '@/lib/favorites';
import { placeWhere, toPreviewPlace } from '@/lib/preview';
import { PlaceLogo } from './place-logo';
import { menuNotFound } from '@/lib/menu-research';
import { NO_PHONE_LABEL } from '@/lib/phone-search';
import { placeCategory, placePath, ratingText } from '@/lib/places';

/**
 * Places to eat as Google Maps lists them, each linking to its own page; a
 * tap opens it in the quick view first (components/preview).
 * Says when the place also has a menu with prices here (or that we looked
 * for one and it publishes none), and whether it has a
 * phone to order from or Google Maps lists none for it. `notes`: a line of
 * the page's own under what the place is, by place id. `name`: for a
 * <DeckButton> in the heading above it.
 */
export function PlaceList({ places, caption, notes, name }: { places: Place[]; caption: string; notes?: Readonly<Record<string, ReactNode>>; name?: string }) {
  if (places.length === 0) return null;
  return (
    <PlacePreviews places={places.map(toPreviewPlace)} name={name}>
      <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card" aria-label={caption}>
        {places.map((place) => {
          const rating = ratingText(place.rating, place.ratingCount);
          const location = placeWhere(place);
          return (
            <li key={place.id}>
              <PreviewLink
                previewId={placeId(`carta:${place.id}`)}
                href={placePath(place)}
                className="flex items-start justify-between gap-4 px-4 py-3.5 transition-colors hover:bg-muted focus-visible:bg-muted focus-visible:outline-none sm:px-5"
              >
                {place.logo ? <PlaceLogo src={place.logo} size="small" /> : null}
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="leading-snug font-bold break-words">{place.name}</p>
                  <p className="text-sm text-muted-foreground">{placeCategory(place)}</p>
                  {notes?.[place.id]}
                  {location ? (
                    <p className="flex items-center gap-1 text-sm text-muted-foreground">
                      <MapPin className="size-3.5 shrink-0" aria-hidden="true" />
                      <span className="truncate">{location}</span>
                    </p>
                  ) : null}
                  <p className="flex flex-wrap gap-x-3 gap-y-1 pt-0.5 text-xs font-medium">
                    {place.vendorIds.length > 0 || place.menuItems ? (
                      <span className="inline-flex items-center gap-1 text-primary">
                        <UtensilsCrossed className="size-3.5" aria-hidden="true" />
                        Carta con precios
                      </span>
                    ) : menuNotFound(place.menuSearch) ? (
                      <span className="inline-flex items-center gap-1 font-normal text-muted-foreground">
                        <SearchX className="size-3.5" aria-hidden="true" />
                        No encontramos su carta
                      </span>
                    ) : null}
                    {place.phone ? (
                      <span className="inline-flex items-center gap-1 text-foreground">
                        <Phone className="size-3.5" aria-hidden="true" />
                        Pedido por teléfono
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 font-normal text-muted-foreground">
                        <PhoneOff className="size-3.5" aria-hidden="true" />
                        {NO_PHONE_LABEL}
                      </span>
                    )}
                  </p>
                </div>
                {rating ? (
                  <span className="tabular inline-flex shrink-0 items-center gap-1 text-sm">
                    <Star className="size-4 fill-gilt text-gilt" aria-hidden="true" />
                    <span className="sr-only">Puntaje en Google:</span>
                    {rating}
                  </span>
                ) : null}
              </PreviewLink>
            </li>
          );
        })}
      </ul>
    </PlacePreviews>
  );
}
