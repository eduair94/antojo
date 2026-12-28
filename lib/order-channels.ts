import { formatPhone } from './contact-match';

/**
 * The ways to order from a place in one tap, and the buttons that offer them:
 * its phone, WhatsApp and own website first (nobody takes a cut there), then
 * the delivery app. Pure: the server fills the channels (`orderChannels` in
 * lib/contacts.ts), components/order/order-buttons.tsx draws them.
 */
export interface OrderChannels {
  /** International form, "+59826192230". */
  phone?: string;
  whatsapp?: string;
  /** The place's own website. */
  web?: string;
  /** Its page on the delivery app. */
  app?: string;
  /** Whose contacts these are, when Google Maps has another place at the branch's address (`VendorContact.host`). */
  host?: string;
}

export type OrderChannel = 'phone' | 'whatsapp' | 'web' | 'app';

export interface OrderLink {
  channel: OrderChannel;
  href: string;
  label: string;
}

export const whatsappUrl = (number: string) => `https://wa.me/${number.replace('+', '')}`;

/** The first button says what it does in full; the others share a row and keep to a word or two. */
const LABELS: Record<Exclude<OrderChannel, 'phone'>, { main: string; short: string }> = {
  whatsapp: { main: 'Pedir por WhatsApp', short: 'WhatsApp' },
  web: { main: 'Ir a su sitio web', short: 'Sitio web' },
  app: { main: 'Pedir en PedidosYa', short: 'PedidosYa' },
};

/** The best way of its own and the delivery app: what fits where there is room for two buttons. */
export function shortOrder({ phone, whatsapp, web, app, host }: OrderChannels): OrderChannels {
  const own: OrderChannels = phone ? { phone } : whatsapp ? { whatsapp } : web ? { web } : {};
  return { ...own, ...(app ? { app } : {}), ...(host && (phone || whatsapp || web) ? { host } : {}) };
}

/** The buttons of a place, best way first. Empty when nothing is known. */
export function orderLinks({ phone, whatsapp, web, app }: OrderChannels): OrderLink[] {
  const found: { channel: OrderChannel; href: string }[] = [];
  if (phone) found.push({ channel: 'phone', href: `tel:${phone}` });
  if (whatsapp) found.push({ channel: 'whatsapp', href: whatsappUrl(whatsapp) });
  if (web) found.push({ channel: 'web', href: web });
  if (app) found.push({ channel: 'app', href: app });
  return found.map(({ channel, href }, index) => ({
    channel,
    href,
    label: channel === 'phone' ? `Llamar al ${formatPhone(phone!)}` : LABELS[channel][index === 0 ? 'main' : 'short'],
  }));
}

const PHONE = /^\+?\d{6,15}$/;

function webUrl(value: unknown): string | undefined {
  return typeof value === 'string' && value.length <= 500 && /^https?:\/\/[^\s/]+\.[^\s/]+/i.test(value) ? value : undefined;
}

/** Channels from untrusted storage: only phone numbers and web addresses pass, never another kind of link. */
export function parseChannels(value: unknown): OrderChannels {
  if (!value || typeof value !== 'object') return {};
  const raw = value as Record<string, unknown>;
  const number = (entry: unknown) => (typeof entry === 'string' && PHONE.test(entry) ? entry : undefined);
  const channels = {
    phone: number(raw.phone),
    whatsapp: number(raw.whatsapp),
    web: webUrl(raw.web),
    app: webUrl(raw.app),
    host: typeof raw.host === 'string' && raw.host ? raw.host.slice(0, 120) : undefined,
  };
  return Object.fromEntries(Object.entries(channels).filter(([, entry]) => entry)) as OrderChannels;
}
