import Script from 'next/script';
import { Suspense } from 'react';
import { TRACKING, TRACKING_ENABLED } from '@/lib/site';
import { gaPageFieldsScript } from '@/lib/tracking-url';
import { ClarityRecorder } from './clarity';
import { PageViews } from './page-views';

const GA_ID = TRACKING_ENABLED ? TRACKING.gaId : undefined;

/**
 * On the production deployment: Google Analytics 4 and Microsoft Clarity. The
 * page fields are pinned without the coordinates of a delivery address before
 * the tag starts (gaPageFieldsScript), so gtag's own page_view on load is clean;
 * PageViews reports client-side navigations. Clarity stops while they are in the URL.
 */
export function Analytics() {
  return (
    <>
      {GA_ID ? (
        <>
          <Script src={`https://www.googletagmanager.com/gtag/js?id=${GA_ID}`} strategy="afterInteractive" />
          <Script id="ga4" strategy="afterInteractive">
            {`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}window.gtag=gtag;gtag('js',new Date());${gaPageFieldsScript()}gtag('config','${GA_ID}',{send_page_view:false,anonymize_ip:true});`}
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
