/**
 * How a place's menu was looked for (the catalog's `menuResearch`), in words
 * for its page: one line per source tried, and where the menu shown came
 * from. Pure, tested in tests/menu-research.test.ts.
 */
import type { MenuResearch, MenuResearchSource, PlaceMenu } from './catalog';
import { monthYear } from './format';

function host(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

function instagramHandle(url: string): string | null {
  return url.match(/instagram\.com\/([A-Za-z0-9._]+)/)?.[1] ?? null;
}

const OUTCOMES: Record<MenuResearchSource['outcome'], string> = {
  menu: 'tiene la carta con precios',
  no_menu: 'no publica precios',
  unreadable: 'no se pudo abrir',
  not_read: 'todavía no lo revisamos',
};

/** "Su sitio web (nostremamme.com.uy)", "Instagram @laruedda", … */
export function sourceLabel(source: Pick<MenuResearchSource, 'kind' | 'url'>): string {
  switch (source.kind) {
    case 'instagram': {
      const handle = instagramHandle(source.url);
      return handle ? `Instagram @${handle}` : 'Instagram';
    }
    case 'facebook':
      return 'Facebook';
    case 'website':
      return `Su sitio web (${host(source.url)})`;
    case 'google_menu':
      return `El enlace a la carta en Google Maps (${host(source.url)})`;
    case 'pdf':
      return `La carta en PDF (${host(source.url)})`;
    case 'link_page':
      return `Su página de enlaces (${host(source.url)})`;
    case 'menu_platform':
      return `Su carta digital (${host(source.url)})`;
    default:
      return host(source.url);
  }
}

export interface ResearchLine {
  label: string;
  outcome: string;
  url: string;
  found: boolean;
}

/** One line per source tried, menus first. Empty before the first look. */
export function researchLines(research: MenuResearch | null | undefined): ResearchLine[] {
  if (!research) return [];
  return [...research.sources]
    .sort((a, b) => Number(b.outcome === 'menu') - Number(a.outcome === 'menu'))
    .map((source) => ({
      label: sourceLabel(source),
      outcome: source.outcome === 'menu' && source.items > 0 ? `${OUTCOMES.menu} (${source.items})` : OUTCOMES[source.outcome],
      url: source.url,
      found: source.outcome === 'menu',
    }));
}

/** The look ended and no menu turned up. A look cut short proves nothing about the place. */
export function menuNotFound(search: Pick<MenuResearch, 'status' | 'incomplete'> | null | undefined): boolean {
  return search?.status === 'none' && !search.incomplete;
}

/** What to say on the page of a place whose menu has not turned up. `when` is "hoy", "hace 3 días"… */
export function menuSearchLede(research: MenuResearch, when: string): string {
  if (research.incomplete) return `Todavía estamos buscando su carta: la búsqueda de ${when} quedó a medias.${research.sources.length ? ' Hasta ahora miramos:' : ''}`;
  const where = research.sources.length ? ' en:' : ', pero no tiene sitio web ni Instagram que podamos confirmar como suyos.';
  return `Todavía no encontramos su carta con precios. La buscamos ${when}${where}`;
}

/** The menu was read from pictures (Instagram posts, scanned PDFs) by AI: its prices are not in any page text. */
export function menuFromPictures(menu: Pick<PlaceMenu, 'url' | 'items'>): boolean {
  return (menu.url ? /(^|\.)instagram\.com$/.test(host(menu.url)) : false) || (menu.items.length > 0 && menu.items.every((item) => !item.verified));
}

/** Where the menu shown on the page came from, for its lede. */
export function menuSourceText(menu: Pick<PlaceMenu, 'url' | 'items' | 'publishedAt'>): string {
  if (!menu.url) return 'Del propio local';
  if (/(^|\.)instagram\.com$/.test(host(menu.url))) {
    const handle = instagramHandle(menu.url);
    return `De las fotos de su Instagram${handle ? ` (@${handle})` : ''}${menu.publishedAt ? `, publicadas en ${monthYear(menu.publishedAt)}` : ''}`;
  }
  return menuFromPictures(menu) ? 'De la carta escaneada del propio local' : 'Del sitio del propio local';
}
