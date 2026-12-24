import type { Metadata } from 'next';
import { CARD_HEIGHT, CARD_WIDTH, cardPath } from './og/path';
import { SITE, absolute } from './site';

/**
 * Everything search engines and social networks read in a page's <head>.
 * Every page's metadata goes through pageMetadata: Next does not merge a
 * page's `openGraph` with the layout's, it replaces it, so a page that wrote
 * its own image lost the site's name, the language and the type.
 */

/** Google shows about 60 characters of a title; the template adds " · Antojo". */
const TITLE_MAX = 60 - ` · ${SITE.name}`.length;
/** And about 155-160 of a description. */
const DESCRIPTION_MAX = 160;

/** The first wording that fits whole in a result; the last one when none does. */
export function fitTitle(...wordings: string[]): string {
  return wordings.find((wording) => wording.length <= TITLE_MAX) ?? wordings[wordings.length - 1];
}

/** Sentences joined while they fit, the most telling first. One that does not fit is skipped, never cut. */
export function describe(...sentences: (string | null | undefined | false)[]): string {
  const [first = '', ...rest] = sentences.filter((sentence): sentence is string => Boolean(sentence));
  return rest.reduce((text, sentence) => (text.length + 1 + sentence.length <= DESCRIPTION_MAX ? `${text} ${sentence}` : text), first);
}

interface PageSeo {
  title: string;
  description: string;
  /** The page's canonical path; its share card lives at the same one (lib/og/path.ts). */
  path: string;
  /** False: too thin, a filter or a search. Links are still followed. */
  index?: boolean;
  /** The page whose card it shares, when it has none of its own (a search about a dish). */
  cardOf?: string;
  /** The title is the site's own: no " · Antojo" after it. */
  whole?: boolean;
}

export function pageMetadata({ title, description, path, index = true, cardOf = path, whole = false }: PageSeo): Metadata {
  const image = { url: cardPath(cardOf), width: CARD_WIDTH, height: CARD_HEIGHT, type: 'image/jpeg', alt: title };
  return {
    title: whole ? { absolute: title } : title,
    description,
    alternates: { canonical: path },
    // Left out, not undefined: an undefined `robots` erases the layout's (large previews in results).
    ...(index ? {} : { robots: { index: false, follow: true } }),
    openGraph: { type: 'website', locale: SITE.locale, siteName: SITE.name, url: absolute(path), title, description, images: [image] },
    twitter: { card: 'summary_large_image', title, description, images: [{ url: image.url, alt: title }] },
  };
}
