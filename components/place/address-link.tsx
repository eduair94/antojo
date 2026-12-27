import { MapPin } from 'lucide-react';
import { TrackLink } from '@/components/analytics/track-link';

/**
 * A place's address under its name; a tap opens it in Google Maps, as on
 * PedidosYa and Uber Eats. As plain text people tapped it and then selected it
 * to copy (Clarity, 2026-12-25 and 26). Plain text when the map is not known.
 */
export function AddressLink({ address, mapUrl, placeId }: { address: string; mapUrl: string | null; placeId: string }) {
  const content = (
    <>
      <MapPin className="mt-1 size-4 shrink-0" aria-hidden="true" />
      <span className="min-w-0 break-words">{address}</span>
    </>
  );
  if (!mapUrl) return <p className="flex items-start gap-1.5">{content}</p>;
  return (
    <TrackLink
      href={mapUrl}
      target="_blank"
      rel="nofollow noopener"
      event={{ name: 'outbound_place', params: { place_id: placeId, target: 'maps' } }}
      className="flex min-h-10 w-fit items-start gap-1.5 py-1.5 underline decoration-muted-foreground/50 underline-offset-4 hover:text-foreground"
    >
      {content}
      <span className="sr-only">: ver en Google Maps (se abre en otra pestaña)</span>
    </TrackLink>
  );
}
