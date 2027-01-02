'use client';

import dynamic from 'next/dynamic';
import { use, useMemo, useState, type ReactNode } from 'react';
import { useNavigation } from '@/components/layout/navigation-progress';
import { ViewToggle } from '@/components/layout/view-toggle';
import { MapLoading } from '@/components/map/map-loading';
import type { MapChip } from '@/components/map/results-map';
import { PreviewContext } from '@/components/preview/preview-link';
import { OfferPreviews, useMyRows } from '@/components/preview/previews';
import { rowFavorite } from '@/lib/favorites';
import { offerPlace, type OfferRow } from '@/lib/offer-table';
import { searchHref, type SearchState } from '@/lib/search';
import { releaseOverlay } from '@/lib/use-overlay-back';

const ResultsMap = dynamic(() => import('@/components/map/results-map').then((module) => module.ResultsMap), { ssr: false, loading: () => <MapLoading /> });

/** The lines of a search, as a list or as a map. They change places on the page with the view, so it scrolls to them. */
const viewHref = (state: SearchState, map: boolean) => `${searchHref(state, { vista: map ? 'mapa' : undefined })}#resultados`;

/** The switch of the search results: "Mapa" is another address, because the server reads more places for it. */
export function SearchViewToggle({ state }: { state: SearchState }) {
  const { navigate } = useNavigation();
  return <ViewToggle context="search" map={{ on: state.vista === 'mapa', onChange: (on) => navigate(viewHref(state, on)) }} />;
}

interface Props {
  state: SearchState;
  /** The words searched, for who does not see the map. */
  label: string;
  note?: string;
  empty: ReactNode;
  filters: ReactNode;
  order: ReactNode;
  chips: readonly MapChip[];
}

function SearchMapView({ rows, state, label, note, empty, filters, order, chips }: Props & { rows: readonly OfferRow[] }) {
  const { navigate, pending } = useNavigation();
  const { items, from } = useMyRows(rows);
  const previews = use(PreviewContext);
  const page = searchHref(state);
  const point = useMemo(() => (state.lat && state.lng ? { lat: Number(state.lat), lng: Number(state.lng) } : null), [state.lat, state.lng]);

  // What was searched where: a new place frames the map again, a zone the visitor moved it to does not.
  const where = [state.q, state.zona, state.lat, state.lng, state.radio].join('|');
  const [framed, setFramed] = useState({ where, key: where });
  const [chosen, setChosen] = useState<string | null>(null);
  if (framed.where !== where) setFramed({ where, key: where === chosen ? framed.key : where });

  const around = ({ lat, lng }: { lat: number; lng: number }, radio?: number) => {
    const at = { lat: lat.toFixed(4), lng: lng.toFixed(4), radio: radio?.toString() };
    setChosen(radio ? [state.q, undefined, at.lat, at.lng, at.radio].join('|') : null);
    navigate(searchHref(state, { ...at, zona: undefined, envio: undefined }), { scroll: false });
  };

  return (
    <ResultsMap
      rows={items}
      placeOf={(row) => offerPlace(row, { from })}
      context="search"
      label={label}
      user={chosen === where ? null : point}
      fitKey={framed.key}
      page={page}
      busy={pending}
      note={note}
      empty={empty}
      filters={filters}
      order={order}
      chips={chips}
      onOpen={(row, element) => previews?.open(rowFavorite(row).id, element)}
      onArea={({ center, radius }) => around(center, radius)}
      onLocate={(point) => around(point)}
      onLeave={() => {
        // The list takes the place of the full screen's own history entry: going back for it would cancel the way there.
        releaseOverlay();
        navigate(viewHref(state, false), { replace: true });
      }}
    />
  );
}

/** The results of a search on a map (`vista=mapa`): filters and zones are addresses, as in the list, so the server answers them. */
export function SearchMap({ rows, ...props }: Props & { rows: readonly OfferRow[] }) {
  return (
    <OfferPreviews rows={rows} context="search" name="resultados" back="Volver al mapa">
      <SearchMapView rows={rows} {...props} />
    </OfferPreviews>
  );
}
