"use client";

import React, { useEffect, Suspense } from "react";
import Script from "next/script";
import { usePathname, useSearchParams } from "next/navigation";
import {
  GTM_CONTAINER_ID,
  GA_MEASUREMENT_ID,
  isGtmEnabled,
  isGaEnabled,
  isAnalyticsEnabled,
  trackPageView,
} from "@/lib/analytics";

function AnalyticsPageTracker({
  enabled,
  gaId,
}: {
  enabled: boolean;
  gaId: string;
}) {
  const pathname = usePathname();
  const searchParams = useSearchParams();

  useEffect(() => {
    if (!enabled || !pathname) return;
    const query = searchParams?.toString();
    const url = query ? `${pathname}?${query}` : pathname;
    trackPageView(url, gaId);
  }, [enabled, gaId, pathname, searchParams]);

  return null;
}

export function GoogleAnalytics({
  gtmId,
  gaMeasurementId,
}: {
  gtmId?: string;
  gaMeasurementId?: string;
}) {
  const activeGtmId = (gtmId !== undefined ? gtmId : GTM_CONTAINER_ID).trim();
  const activeGaId = (
    gaMeasurementId !== undefined ? gaMeasurementId : GA_MEASUREMENT_ID
  ).trim();
  const gtmReady =
    gtmId !== undefined
      ? Boolean(activeGtmId && activeGtmId.startsWith("GTM-"))
      : isGtmEnabled;
  const gaReady =
    gaMeasurementId !== undefined
      ? Boolean(activeGaId && activeGaId.startsWith("G-"))
      : isGaEnabled;
  const analyticsReady =
    gtmId !== undefined || gaMeasurementId !== undefined
      ? gtmReady || gaReady
      : isAnalyticsEnabled;

  if (!analyticsReady) {
    return null;
  }

  return (
    <>
      <Script id="google-analytics-bootstrap" strategy="lazyOnload">
        {`
          window.dataLayer = window.dataLayer || [];
          function gtag(){dataLayer.push(arguments);}
          window.gtag = window.gtag || gtag;
          gtag('js', new Date());
          ${
            gaReady
              ? `gtag('config', '${activeGaId}', { send_page_view: false });`
              : ""
          }
          ${
            gtmReady
              ? `window.dataLayer.push({ 'gtm.start': new Date().getTime(), event: 'gtm.js' });`
              : ""
          }
        `}
      </Script>

      {gaReady && (
        <Script
          id="google-analytics-script"
          src={`https://www.googletagmanager.com/gtag/js?id=${activeGaId}`}
          strategy="lazyOnload"
        />
      )}

      {gtmReady && (
        <>
          <Script
            id="google-tag-manager-script"
            src={`https://www.googletagmanager.com/gtm.js?id=${activeGtmId}`}
            strategy="lazyOnload"
          />
          <noscript>
            <iframe
              src={`https://www.googletagmanager.com/ns.html?id=${activeGtmId}`}
              height="0"
              width="0"
              style={{ display: "none", visibility: "hidden" }}
              title="Google Tag Manager"
            />
          </noscript>
        </>
      )}

      <Suspense fallback={null}>
        <AnalyticsPageTracker enabled={analyticsReady} gaId={activeGaId} />
      </Suspense>
    </>
  );
}
