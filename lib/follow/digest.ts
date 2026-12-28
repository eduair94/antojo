import { count } from '../format';
import { SITE, SITE_HOST, absolute } from '../site';
import { newsText, type News } from './news';
import type { FollowKind } from './subject';

/**
 * The one notice a day: everything new about what somebody follows, as an
 * email and as a push notice. Pure, tested in tests/follow-digest.test.ts.
 */

export interface DigestItem {
  kind: FollowKind;
  /** "Ramen en Pocitos", "La Pasiva". */
  name: string;
  /** Its page on this site. */
  href: string;
  news: News[];
}

export const FOLLOWS_PATH = '/avisos';

/** Followed things one notice spells out; the rest are counted and wait on the page. */
export const DIGEST_ITEMS = 12;
/** Phones cut the text of a notice around here. */
const PUSH_BODY = 160;

const cut = (text: string, max: number) => (text.length <= max ? text : `${text.slice(0, max - 1).trimEnd()}…`);

/** What costs less, or is new, before what went up. */
const RANK: Record<News['kind'], number> = { minimo: 0, baja: 1, carta: 2, lugar: 3, nuevo: 4, sube: 5 };
const rank = (item: DigestItem) => Math.min(...item.news.map(({ kind }) => RANK[kind]));

/** One entry per followed thing, the best news first; days that piled up are read together. */
export function digestItems(items: DigestItem[]): DigestItem[] {
  return items
    .filter(({ news }) => news.length > 0)
    .map((item) => ({ ...item, news: [...item.news].sort((a, b) => RANK[a.kind] - RANK[b.kind]) }))
    .sort((a, b) => rank(a) - rank(b));
}

const names = (items: DigestItem[]) => {
  const shown = items.slice(0, 2).map(({ name }) => name);
  const rest = items.length - shown.length;
  return rest > 0 ? `${shown.join(', ')} y ${count(rest)} más` : shown.join(' y ');
};

export function digestSubject(items: DigestItem[]): string {
  const [first] = items;
  return cut(items.length === 1 ? `${first.name}: ${lower(newsText(first.news[0], first.kind))}` : `Novedades de ${names(items)}`, 110);
}

const lower = (text: string) => text[0].toLowerCase() + text.slice(1);

/** The link a notice carries: where the visit came from, and nothing about who. */
const tagged = (href: string, medium: 'email' | 'push') => {
  const url = new URL(absolute(href));
  url.searchParams.set('utm_source', 'avisos');
  url.searchParams.set('utm_medium', medium);
  return url.toString();
};

export interface PushMessage {
  title: string;
  body: string;
  url: string;
}

export function digestPush(items: DigestItem[]): PushMessage {
  const [first] = items;
  if (items.length === 1) return { title: cut(first.name, 60), body: cut(newsText(first.news[0], first.kind), PUSH_BODY), url: tagged(first.href, 'push') };
  return {
    title: `${count(items.length)} novedades de lo que seguís`,
    body: cut(items.map((item) => `${item.name}: ${lower(newsText(item.news[0], item.kind))}`).join('. '), PUSH_BODY),
    url: tagged(FOLLOWS_PATH, 'push'),
  };
}

const escape = (text: string) => text.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);

/** Mail programs read no stylesheet of ours: the theme's colors (app/globals.css) as hex, for the emails and the page their link opens. */
export const MAIL_COLORS = { ground: '#fbf6ec', card: '#fffdf8', ink: '#2f1f14', soft: '#665447', line: '#e4d9c6', green: '#20382a', ember: '#9b2a1a' } as const;

export interface DigestMail {
  subject: string;
  text: string;
  html: string;
}

export function digestMail(items: DigestItem[], unsubscribeUrl: string): DigestMail {
  const shown = items.slice(0, DIGEST_ITEMS);
  const rest = items.length - shown.length;
  const more = rest > 0 ? `Hay novedades de ${count(rest)} ${rest === 1 ? 'cosa más' : 'cosas más'} que seguís.` : '';
  const manage = tagged(FOLLOWS_PATH, 'email');
  const why = `Te escribimos porque en ${SITE_HOST} elegiste seguir esto. Es un correo por día como máximo, y sólo cuando algo cambia. Los precios salen de las cartas publicadas: confirmalos antes de ir.`;
  const { ground, card, ink, soft, line, green } = MAIL_COLORS;

  const text = [
    ...shown.flatMap((item) => [item.name, ...item.news.map((news) => `- ${newsText(news, item.kind)}.`), tagged(item.href, 'email'), '']),
    ...(more ? [more, ''] : []),
    `Lo que seguís: ${manage}`,
    '',
    why,
    `Dejar de recibir estos correos: ${unsubscribeUrl}`,
    '',
  ].join('\n');

  const rows = shown
    .map(
      (item) =>
        `<tr><td style="padding:16px 20px;border-bottom:1px solid ${line}">` +
        `<a href="${escape(tagged(item.href, 'email'))}" style="font-size:18px;font-weight:bold;color:${green}">${escape(item.name)}</a>` +
        item.news.map((news) => `<p style="margin:6px 0 0;font-size:16px;line-height:1.45;color:${ink}">${escape(newsText(news, item.kind))}.</p>`).join('') +
        '</td></tr>',
    )
    .join('');
  const html =
    `<!doctype html><html lang="es-UY"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${escape(digestSubject(items))}</title></head>` +
    `<body style="margin:0;background:${ground};font-family:Georgia,'Times New Roman',serif">` +
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px">` +
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px">` +
    `<tr><td style="padding:0 4px 16px;font-size:28px;font-weight:bold;color:${green}">${SITE.name}</td></tr>` +
    `<tr><td><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${card};border:1px solid ${line};border-radius:12px">${rows}` +
    (more ? `<tr><td style="padding:12px 20px;font-size:16px;color:${ink}">${more}</td></tr>` : '') +
    `</table></td></tr>` +
    `<tr><td style="padding:20px 4px"><a href="${escape(manage)}" style="display:inline-block;background:${green};color:${ground};padding:12px 18px;border-radius:10px;font-size:16px;text-decoration:none">Ver lo que seguís</a></td></tr>` +
    `<tr><td style="padding:0 4px;font-size:14px;line-height:1.5;color:${soft}">${escape(why)}<br><br><a href="${escape(unsubscribeUrl)}" style="color:${soft}">Dejar de recibir estos correos</a></td></tr>` +
    `</table></td></tr></table></body></html>`;
  return { subject: digestSubject(items), text, html };
}
