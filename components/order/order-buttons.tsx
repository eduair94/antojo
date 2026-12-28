'use client';

import { Bike, Globe, MessageCircle, Phone } from 'lucide-react';
import { TrackLink } from '@/components/analytics/track-link';
import { Button } from '@/components/ui/button';
import type { AnalyticsEvent } from '@/lib/analytics';
import { orderLinks, type OrderChannel, type OrderChannels } from '@/lib/order-channels';
import { cn } from '@/lib/utils';

const ICONS = { phone: Phone, whatsapp: MessageCircle, web: Globe, app: Bike } as const;

/** The same events as the "Cómo pedir" card of the place's page, so every way out is counted together. */
function eventOf(channel: OrderChannel, vendorId: string): AnalyticsEvent {
  if (channel === 'app') return { name: 'outbound_menu', params: { vendor_id: vendorId } };
  return { name: 'direct_contact', params: { vendor_id: vendorId, channel: channel === 'web' ? 'website' : channel } };
}

/**
 * Order from a place in one tap: call it, write to it, open its website or
 * its page on the delivery app. The best way is the big button, the others
 * share the row under it. Renders nothing when no way is known.
 */
export function OrderButtons({
  channels,
  vendorId,
  place,
  size = 'default',
  quiet = false,
  inline = false,
  onOrder,
  className,
}: {
  channels: OrderChannels;
  /** The place, as analytics know it (`contactId`). */
  vendorId: string;
  /** Its name, for screen readers: a list has many "WhatsApp" buttons. */
  place: string;
  size?: 'default' | 'lg';
  /** The place is closed or most likely does not deliver to the visitor: no button stands out, a line above says why. */
  quiet?: boolean;
  /** Side by side in one line, where height is scarce (under a photo). */
  inline?: boolean;
  /** Told which button was followed, besides the event every order button sends. */
  onOrder?: (channel: OrderChannel) => void;
  className?: string;
}) {
  const links = orderLinks(channels);
  if (links.length === 0) return null;
  return (
    <div className={cn('flex flex-wrap gap-2', className)}>
      {links.map(({ channel, href, label }, index) => {
        const Icon = ICONS[channel];
        const external = channel !== 'phone';
        return (
          <Button
            key={channel}
            asChild
            size={index === 0 ? size : 'default'}
            variant={index === 0 && !quiet ? 'ember' : 'outline'}
            className={index === 0 && !inline ? 'basis-full' : inline ? 'max-w-xs flex-auto' : 'flex-1'}
          >
            <TrackLink href={href} {...(external ? { target: '_blank', rel: 'nofollow noopener' } : {})} event={eventOf(channel, vendorId)} onClick={() => onOrder?.(channel)}>
              <Icon aria-hidden="true" />
              <span className="tabular">{label}</span>
              <span className="sr-only">
                {place}
                {external ? ' (se abre en otra pestaña)' : ''}
              </span>
            </TrackLink>
          </Button>
        );
      })}
      {channels.host && (channels.phone || channels.whatsapp || channels.web) ? (
        <p className="basis-full text-xs text-muted-foreground">El contacto es de «{channels.host}», el local que Google Maps ubica en esa dirección.</p>
      ) : null}
    </div>
  );
}
