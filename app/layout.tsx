import type { Metadata, Viewport } from 'next';
import { Alegreya, Alegreya_Sans, Berkshire_Swash } from 'next/font/google';
import { SiteFooter } from '@/components/SiteFooter';
import { SiteHeader } from '@/components/SiteHeader';
import { SITE } from '@/lib/site';
import '@/styles/globals.scss';

// Sign-painter display, a calligraphic serif for names and prices, its sans for interface text.
const display = Berkshire_Swash({ weight: '400', subsets: ['latin'], variable: '--font-display', display: 'swap' });
const serif = Alegreya({ weight: ['500', '700', '800'], style: ['normal', 'italic'], subsets: ['latin'], variable: '--font-serif', display: 'swap' });
const sans = Alegreya_Sans({ weight: ['400', '500', '700'], subsets: ['latin'], variable: '--font-sans', display: 'swap' });

export const metadata: Metadata = {
  metadataBase: new URL(SITE.url),
  title: { default: `${SITE.name}: ${SITE.tagline}`, template: `%s · ${SITE.name}` },
  description: SITE.description,
  applicationName: SITE.name,
  openGraph: { type: 'website', locale: SITE.locale, siteName: SITE.name, images: [{ url: '/og.jpg', width: 1200, height: 630, alt: SITE.tagline }] },
  twitter: { card: 'summary_large_image' },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = {
  themeColor: '#12241b',
  colorScheme: 'dark',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es-UY" className={`${display.variable} ${serif.variable} ${sans.variable}`}>
      <body>
        <a className="skip-link" href="#contenido">
          Saltar al contenido
        </a>
        <SiteHeader />
        <main id="contenido">{children}</main>
        <SiteFooter />
      </body>
    </html>
  );
}
