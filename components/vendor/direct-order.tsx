import { AtSign, Globe, MessageCircle, Phone, Smartphone } from 'lucide-react';
import type { ReactNode } from 'react';
import { TrackLink } from '@/components/analytics/track-link';
import { Notice } from '@/components/layout/page-header';
import { formatPhone, isMobile } from '@/lib/contact-match';
import { hasOrderLine, type DirectOrder as DirectOrderInfo } from '@/lib/contacts';

type Channel = 'phone' | 'whatsapp' | 'website' | 'instagram';

function ContactLink({ vendorId, channel, href, icon, children }: { vendorId: string; channel: Channel; href: string; icon: ReactNode; children: ReactNode }) {
  const external = channel === 'website' || channel === 'instagram' || channel === 'whatsapp';
  return (
    <TrackLink
      href={href}
      {...(external ? { target: '_blank', rel: 'nofollow noopener' } : {})}
      event={{ name: 'direct_contact', params: { vendor_id: vendorId, channel } }}
      className="inline-flex h-11 items-center gap-2 rounded-xl border border-border bg-background px-4 font-medium transition-colors hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
    >
      {icon}
      {children}
      {external ? <span className="sr-only">(se abre en otra pestaña)</span> : null}
    </TrackLink>
  );
}

/**
 * How to order without a delivery app: the phone, WhatsApp, website or
 * Instagram mapped on OpenStreetMap or listed on Google Maps, or the note that the brand sells only
 * through apps. Says where the data comes from and what to confirm.
 */
export function DirectOrder({ vendorId, order, headingLevel = 2 }: { vendorId: string; order: DirectOrderInfo; headingLevel?: 2 | 3 }) {
  if (!order) return null;
  if (order.kind === 'app-only') {
    return (
      <div className="mt-5">
        <Notice>
          <strong>Solo por app de delivery.</strong> {order.note}
        </Notice>
      </div>
    );
  }

  const { contact } = order;
  const Heading = headingLevel === 2 ? 'h2' : 'h3';
  const callable = hasOrderLine(contact);
  const mobile = contact.phone ? isMobile(contact.phone) : false;
  return (
    <section aria-labelledby="pedir-directo" className="mt-5 rounded-xl border border-primary/25 bg-primary/5 p-4">
      <Heading id="pedir-directo" className="font-heading text-lg font-bold">
        {callable ? 'Pedí directo al local' : 'Contacto del local'}
      </Heading>
      <p className="mt-1 text-sm text-muted-foreground">
        {callable ? 'Sin app de por medio. Confirmá con el local si hace envíos a tu zona, el costo y el horario.' : 'No tiene un teléfono publicado: escribile por estos canales.'}
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        {contact.phone ? (
          <ContactLink
            vendorId={vendorId}
            channel="phone"
            href={`tel:${contact.phone}`}
            icon={mobile ? <Smartphone className="size-4" aria-hidden="true" /> : <Phone className="size-4" aria-hidden="true" />}
          >
            <span className="tabular">{formatPhone(contact.phone)}</span>
          </ContactLink>
        ) : null}
        {contact.whatsapp ? (
          <ContactLink
            vendorId={vendorId}
            channel="whatsapp"
            href={`https://wa.me/${contact.whatsapp.replace('+', '')}`}
            icon={<MessageCircle className="size-4" aria-hidden="true" />}
          >
            WhatsApp
          </ContactLink>
        ) : null}
        {contact.website ? (
          <ContactLink vendorId={vendorId} channel="website" href={contact.website} icon={<Globe className="size-4" aria-hidden="true" />}>
            {new URL(contact.website).hostname.replace(/^www\./, '')}
          </ContactLink>
        ) : null}
        {contact.instagram ? (
          <ContactLink vendorId={vendorId} channel="instagram" href={`https://www.instagram.com/${contact.instagram}/`} icon={<AtSign className="size-4" aria-hidden="true" />}>
            Instagram @{contact.instagram}
          </ContactLink>
        ) : null}
      </div>
      {contact.host ? (
        <p className="mt-3 text-sm text-muted-foreground">
          Son los datos de «{contact.osmName}», el local que Google Maps ubica en esta misma dirección: preguntá ahí por «{contact.branch}».
        </p>
      ) : null}
      {contact.source === 'google' ? (
        <p className="mt-3 text-xs text-muted-foreground">
          Datos de{' '}
          {contact.mapsUrl ? (
            <a href={contact.mapsUrl} rel="nofollow noopener" target="_blank" className="underline underline-offset-2">
              Google Maps
            </a>
          ) : (
            'Google Maps'
          )}
          {contact.host ? '.' : <>, donde figura como «{contact.osmName}».</>} ¿Están mal? El local los corrige en su perfil de Google.
        </p>
      ) : (
        <p className="mt-3 text-xs text-muted-foreground">
          Datos de{' '}
          <a href={`https://www.openstreetmap.org/${contact.osm}`} rel="nofollow noopener" target="_blank" className="underline underline-offset-2">
            OpenStreetMap
          </a>{' '}
          (© colaboradores de OpenStreetMap), donde figura como «{contact.osmName}». ¿Están mal? Se corrigen ahí.
        </p>
      )}
    </section>
  );
}
