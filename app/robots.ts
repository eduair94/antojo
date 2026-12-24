import type { MetadataRoute } from 'next';
import { absolute } from '@/lib/site';

const LINK_PREVIEWS = ['facebookexternalhit', 'Twitterbot', 'LinkedInBot', 'WhatsApp', 'TelegramBot', 'Slackbot-LinkExpanding', 'Discordbot', 'Pinterestbot'];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: '*', allow: '/', disallow: ['/buscar'] },
      // Not search engines: they read a page once, to draw the card of a link somebody shared. A shared search has one too.
      { userAgent: LINK_PREVIEWS, allow: '/' },
    ],
    sitemap: absolute('/sitemap.xml'),
  };
}
