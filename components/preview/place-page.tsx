'use client';

import { MapPin, Star } from 'lucide-react';
import { AskAddress } from '@/components/address/ask-address';
import { useAddressBook } from '@/components/address/address-store';
import { DietTags } from '@/components/dish/diet-tags';
import { FavoriteButton } from '@/components/favorites/favorite-button';
import { HolidayNote } from '@/components/order/holiday-note';
import { OpenLine, useOpenNow } from '@/components/order/open-line';
import { OrderButtons } from '@/components/order/order-buttons';
import { PlaceReachNote, usePlaceReach } from '@/components/order/place-reach';
import { PlaceLogo } from '@/components/place/place-logo';
import { DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { hardlyServes } from '@/lib/delivery';
import { contactId } from '@/lib/favorites';
import { orderLinks } from '@/lib/order-channels';
import { NO_PHONE_DETAIL } from '@/lib/phone-search';
import { placeCategory, ratingText } from '@/lib/places';
import { placeCard, placePeekUrl, placeWhere, type PlacePeek, type PreviewPlace } from '@/lib/preview';
import { PreviewPhotos } from './preview-photos';
import { QuickViewPage } from './quick-view';
import { usePeek } from './use-peek';

/** A place before its page: where it is, whether it is open and reaches the visitor, how to order, and some of its menu. */
export function PlacePage({ place }: { place: PreviewPlace }) {
  const { data, failed } = usePeek<PlacePeek>(placePeekUrl(place.id));
  const { selected } = useAddressBook();
  const served = usePlaceReach(data && place.lat != null && place.lng != null ? { lat: place.lat, lng: place.lng, delivers: data.delivers } : null);
  const openNow = useOpenNow(`carta:${place.id}`);
  const { favorite } = placeCard(place);
  const rating = ratingText(place.rating, place.ratingCount);
  const where = placeWhere(place);
  const canOrder = data != null && orderLinks(data.order).length > 0;
  return (
    <QuickViewPage media={<PreviewPhotos photos={data?.photos ?? []} name={place.name} />}>
      <div className="flex items-start gap-3">
        {place.logo ? <PlaceLogo src={place.logo} size="small" /> : null}
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <DialogTitle className="font-heading text-2xl leading-tight font-bold break-words text-foreground">{place.name}</DialogTitle>
          <DialogDescription className="text-base leading-snug text-muted-foreground">{placeCategory(place)}</DialogDescription>
        </div>
        <FavoriteButton favorite={favorite} />
      </div>

      <div className="flex flex-col gap-1.5 text-sm text-muted-foreground">
        {rating ? (
          <p className="tabular flex items-center gap-1.5">
            <Star className="size-4 shrink-0 fill-gilt text-gilt" aria-hidden="true" />
            <span>
              <span className="font-semibold text-foreground">{rating}</span> en Google Maps
            </span>
          </p>
        ) : null}
        {where ? (
          <p className="flex items-start gap-1.5">
            <MapPin className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            {where}
          </p>
        ) : null}
      </div>

      {served ? (
        <PlaceReachNote served={served} />
      ) : selected ? null : (
        <AskAddress title="¿Te lo envían a tu casa?" className="py-3">
          Antes de llamar, poné tu dirección y te decimos si te queda cerca.
        </AskAddress>
      )}
      <OpenLine now={openNow} />
      <HolidayNote />
      {data ? (
        canOrder ? (
          <OrderButtons
            channels={data.order}
            vendorId={contactId(favorite.id) ?? place.id}
            place={place.name}
            size="lg"
            quiet={(served != null && hardlyServes(served.reach)) || openNow?.open === false}
          />
        ) : data.noPhone ? (
          <p className="text-sm text-muted-foreground">{NO_PHONE_DETAIL}</p>
        ) : null
      ) : failed ? null : (
        <Skeleton className="h-12 w-full rounded-lg" />
      )}

      {data && data.menu.length > 0 ? (
        <section aria-label="De su carta" className="space-y-2">
          <h3 className="text-base font-bold text-foreground">De su carta</h3>
          <ul className="divide-y divide-border text-base">
            {data.menu.map((line) => (
              <li key={line.name} className="flex justify-between gap-4 py-2">
                <span className="min-w-0">
                  <span className="block truncate text-foreground">{line.name}</span>
                  <span className="flex flex-wrap gap-x-3 gap-y-0.5 text-xs empty:hidden">
                    <DietTags line={line.gluten} />
                  </span>
                </span>
                {line.price ? <span className="tabular shrink-0 font-semibold text-foreground">{line.price}</span> : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </QuickViewPage>
  );
}
