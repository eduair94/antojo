import Script from 'next/script';
import { Suspense } from 'react';
import { PageViews } from './page-views';

const GA_ID = process.env.NEXT_PUBLIC_GA_ID;

/**
 * Vercel Web Analytics (cookieless, always on) plus Google Analytics 4 when
 * NEXT_PUBLIC_GA_ID is set. Page views are sent by PageViews, which strips the
 * coordinates of "usar mi ubicación" from every URL before reporting it.
 */
export function Analytics() {
  return (
    <>
      {GA_ID ? (
        <>
          <Script src={`https://www.googletagmanager.com/gtag/js?id=${GA_ID}`} strategy="afterInteractive" />
          <Script id="ga4" strategy="afterInteractive">
            {`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}window.gtag=gtag;gtag('js',new Date());gtag('config','${GA_ID}',{send_page_view:false,anonymize_ip:true});`}
          </Script>
        </>
      ) : null}
      <Suspense fallback={null}>
        <PageViews gaId={GA_ID} />
      </Suspense>
    </>
  );
}
