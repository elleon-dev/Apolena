"use client";

import React, { useEffect, useRef, Suspense } from "react";
import Script from "next/script";
import { usePathname, useSearchParams } from "next/navigation";
import {
  FACEBOOK_PIXEL_ID,
  isMetaPixelEnabled,
  syncMetaFbcCookieFromUrl,
  trackMetaHybridEvent,
} from "@/lib/meta-pixel-client";

function MetaPixelRouteTracker() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const lastTrackedRouteRef = useRef<string | null>(null);

  useEffect(() => {
    if (!isMetaPixelEnabled || !pathname) return;

    syncMetaFbcCookieFromUrl();

    const query = searchParams?.toString();
    const routeKey = query ? `${pathname}?${query}` : pathname;
    if (lastTrackedRouteRef.current === routeKey) return;
    lastTrackedRouteRef.current = routeKey;

    // 1. PageView híbrido (fbq + CAPI con el mismo event_id)
    trackMetaHybridEvent("PageView");

    // 2. ViewContent automático en páginas de producto/estudio
    if (pathname.startsWith("/products/")) {
      const slug = pathname.split("/")[2] || "cuadros-personalizados";
      trackMetaHybridEvent("ViewContent", {
        content_name:
          slug === "cuadros-personalizados"
            ? "Cuadros Personalizados de Mascotas"
            : slug,
        content_category: "cuadros-personalizados",
        content_type: "product",
        content_ids: [slug],
        currency: "PEN",
        value: 160,
      });
    }
  }, [pathname, searchParams]);

  return null;
}

export function MetaPixel() {
  if (!isMetaPixelEnabled) {
    return null;
  }

  return (
    <>
      {/* Bootstrap oficial de Meta Pixel SIN fbq('track','PageView') inline para evitar duplicidad */}
      <Script id="meta-pixel-bootstrap" strategy="afterInteractive">
        {`
          !function(f,b,e,v,n,t,s)
          {if(f.fbq)return;n=f.fbq=function(){n.callMethod?
          n.callMethod.apply(n,arguments):n.queue.push(arguments)};
          if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';
          n.queue=[];t=b.createElement(e);t.async=!0;
          t.src=v;s=b.getElementsByTagName(e)[0];
          s.parentNode.insertBefore(t,s)}(window, document,'script',
          'https://connect.facebook.net/en_US/fbevents.js');
          fbq('init', '${FACEBOOK_PIXEL_ID}');
        `}
      </Script>

      <Suspense fallback={null}>
        <MetaPixelRouteTracker />
      </Suspense>
    </>
  );
}
