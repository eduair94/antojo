import type { Metadata, Viewport } from 'next';
import { Alegreya, Alegreya_Sans, Berkshire_Swash } from 'next/font/google';
import { Suspense } from 'react';
import { AdSense } from '@/components/ads/adsense';
import { Analytics } from '@/components/analytics/analytics';
import { BottomNav } from '@/components/layout/bottom-nav';
import { NavigationProvider } from '@/components/layout/navigation-progress';
import { ScrollChrome } from '@/components/layout/scroll-chrome';
import { SiteFamily } from '@/components/layout/site-family';
import { SiteFooter } from '@/components/layout/site-footer';
import { SiteHeader } from '@/components/layout/site-header';
import { MotionProvider } from '@/components/motion/motion-provider';
import { RippleHost } from '@/components/motion/ripple-host';
import { AddressProvider } from '@/components/address/address-provider';
import { AuthBoot } from '@/components/auth/account';
import { SignInPromptHost } from '@/components/auth/sign-in-prompt';
import { CardsHost } from '@/components/cards/cards-host';
import { FeedbackHost } from '@/components/feedback/feedback-host';
import { FollowNotice } from '@/components/follow/follow-notice';
import { TooltipProvider } from '@/components/ui/tooltip';
import { CARD_HEIGHT, CARD_WIDTH, cardPath } from '@/lib/og/path';
import { SITE } from '@/lib/site';
import { VIEW_BOOT_SCRIPT } from '@/lib/view-mode';
import './globals.css';

// Sign-painter display for the wordmark only; a calligraphic serif for headings; its sans for reading.
const display = Berkshire_Swash({ weight: '400', subsets: ['latin'], variable: '--font-display', display: 'swap' });
const serif = Alegreya({ weight: ['700', '800'], subsets: ['latin'], variable: '--font-serif', display: 'swap' });
const sans = Alegreya_Sans({ weight: ['400', '500', '700'], subsets: ['latin'], variable: '--font-sans', display: 'swap' });

export const metadata: Metadata = {
  metadataBase: new URL(SITE.url),
  title: { default: `${SITE.name}: ${SITE.tagline}`, template: `%s · ${SITE.name}` },
  description: SITE.description,
  applicationName: SITE.name,
  appleWebApp: { title: SITE.name },
  // Phones and addresses are links already: the browser must not guess more in prices and dates.
  formatDetection: { telephone: false, address: false, email: false },
  // The error and "not found" pages only: every page brings its own (lib/seo.ts).
  openGraph: {
    type: 'website',
    locale: SITE.locale,
    siteName: SITE.name,
    images: [{ url: cardPath('/'), width: CARD_WIDTH, height: CARD_HEIGHT, type: 'image/jpeg', alt: SITE.tagline }],
  },
  twitter: { card: 'summary_large_image' },
  // Large pictures and whole snippets in results. No "index" here: Next adds "noindex" to a page not found, and the two contradicted each other.
  robots: { 'max-image-preview': 'large', 'max-snippet': -1, 'max-video-preview': -1 },
  other: { 'google-adsense-account': SITE.adsenseClient },
};

export const viewport: Viewport = {
  themeColor: '#fbf6ec',
  colorScheme: 'light',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // The view script writes `data-view` on <html> before React hydrates: React must not complain about it.
    <html lang="es-UY" className={`${display.variable} ${serif.variable} ${sans.variable}`} suppressHydrationWarning>
      <body className="min-h-dvh pb-[calc(3.5rem+env(safe-area-inset-bottom))] md:pb-0">
        {/*
          Cards or list (lib/view-mode.ts): runs before anything below it is parsed, so cached pages paint
          in the visitor's view. First in <body>, not in <head>: scripts of others may land in <head>
          before hydration, and React would then find them where this one was.
        */}
        <script dangerouslySetInnerHTML={{ __html: VIEW_BOOT_SCRIPT }} />
        {/* Folded pill rows (CollapsibleRow) unfold only with JavaScript: without it, show them whole. */}
        <noscript>
          <style>{'.collapsible-row{max-height:none!important;overflow:visible!important}.collapsible-row-toggle{display:none!important}'}</style>
        </noscript>
        <a
          href="#contenido"
          className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-primary focus:px-4 focus:py-2 focus:text-primary-foreground"
        >
          Saltar al contenido
        </a>
        <MotionProvider>
          <NavigationProvider>
            <AddressProvider>
              <TooltipProvider>
                <SiteFamily place="top" />
                <SiteHeader />
                <main id="contenido" className="mx-auto max-w-6xl px-4 pt-6 pb-8 transition-opacity duration-200 navigating:opacity-50 navigating:delay-300 sm:pt-8">
                  {children}
                </main>
                <SiteFooter />
                <BottomNav />
                <ScrollChrome />
                <AuthBoot />
                <SignInPromptHost />
                <FollowNotice />
                <FeedbackHost />
                <CardsHost />
                <RippleHost />
              </TooltipProvider>
            </AddressProvider>
          </NavigationProvider>
        </MotionProvider>
        <Analytics />
        <Suspense fallback={null}>
          <AdSense />
        </Suspense>
      </body>
    </html>
  );
}
