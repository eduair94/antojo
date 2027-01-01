import { TrackTaps } from '@/components/analytics/track-taps';
import { SectionHeading } from '@/components/layout/page-header';
import type { Place } from '@/lib/catalog';
import { alikeTitle } from '@/lib/similar-places';
import { PlaceList } from './place-list';

/** On the page of a place whose menu we do not have: the closest ones of its kind that do have prices. */
export function SimilarPlaces({ of, places }: { of: Pick<Place, 'id' | 'name' | 'kind'>; places: Place[] }) {
  if (places.length === 0) return null;
  return (
    <section aria-labelledby="con-precios" className="mb-10">
      <SectionHeading id="con-precios" title={alikeTitle(of.kind)} lede={`No tenemos los precios de ${of.name}. De estos lugares sí, del más cercano al más lejano.`} />
      <TrackTaps event={{ name: 'similar_place', params: { place_id: of.id } }}>
        <PlaceList places={places} caption={alikeTitle(of.kind)} />
      </TrackTaps>
    </section>
  );
}
