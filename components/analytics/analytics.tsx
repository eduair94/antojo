import Script from 'next/script';
import { Suspense } from 'react';
import { TRACKING, TRACKING_ENABLED } from '@/lib/site';
import { ClarityRecorder } from './clarity';
import { PageViews } from './page-views';

const GA_ID = TRACKING_ENABLED ? TRACKING.gaId : undefined;

/**
 * Vercel Web Analytics (cookieless, always on) plus, on the production
 * deployment, Google Analytics 4 and Microsoft Clarity. Page views are sent by
 * PageViews, which strips the coordinates of a delivery address from every URL;
 * Clarity stops while they are in the URL.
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
        {TRACKING_ENABLED ? <ClarityRecorder id={TRACKING.clarityId} /> : null}
      </Suspense>
    </>
  );
}
