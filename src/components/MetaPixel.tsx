"use client";

import React, { useEffect, useRef, Suspense } from "react";
import Script from "next/script";
import { usePathname, useSearchParams } from "next/navigation";
import {
  ensureMetaFbqInitialized,
  FACEBOOK_PIXEL_ID,
  isValidMetaPixelId,
  syncMetaFbcCookieFromUrl,
  trackMetaHybridEvent,
} from "@/lib/meta-pixel-client";

function MetaPixelRouteTracker({ pixelId }: { pixelId: string }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const lastTrackedRouteRef = useRef<string | null>(null);

  useEffect(() => {
    if (!isValidMetaPixelId(pixelId) || !pathname) return;

    ensureMetaFbqInitialized(pixelId);
    syncMetaFbcCookieFromUrl();

    const query = searchParams?.toString();
    const routeKey = query ? `${pathname}?${query}` : pathname;
    if (lastTrackedRouteRef.current === routeKey) return;
    lastTrackedRouteRef.current = routeKey;

    // 1. PageView híbrido (fbq + CAPI con el mismo event_id)
    trackMetaHybridEvent("PageView");

    // 2. ViewContent automático en páginas de producto, diseño v2 y catálogo
    if (pathname.startsWith("/producto/")) {
      const slug = decodeURIComponent(pathname.split("/")[2] || "retrato");
      trackMetaHybridEvent("ViewContent", {
        content_name: slug.replace(/-/g, " "),
        content_category: "retratos-artisticos",
        content_type: "product",
        content_ids: [slug],
        currency: "PEN",
        value: 160,
      });
    } else if (
      pathname === "/productos/fotolienzo" ||
      pathname.startsWith("/productos/fotolienzo/")
    ) {
      trackMetaHybridEvent("ViewContent", {
        content_name: "Fotolienzo Personalizado",
        content_category: "fotolienzo",
        content_type: "product",
        content_ids: ["fotolienzo"],
        currency: "PEN",
        value: 91,
      });
    } else if (
      pathname === "/productos" ||
      pathname.startsWith("/productos/")
    ) {
      const segments = pathname.split("/").filter(Boolean).slice(1);
      const groupSlug =
        segments.length > 0 ? decodeURIComponent(segments.join("/")) : "catalogo";
      trackMetaHybridEvent("ViewContent", {
        content_name: `Catálogo Apolena — ${groupSlug.replace(/-/g, " ")}`,
        content_category: "catalogo",
        content_type: "product_group",
        content_ids: [groupSlug],
        currency: "PEN",
        value: 160,
      });
    } else if (pathname.startsWith("/products/")) {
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
  }, [pathname, searchParams, pixelId]);

  return null;
}

export function MetaPixel({ pixelId }: { pixelId?: string }) {
  const activePixelId = (
    pixelId !== undefined ? pixelId : FACEBOOK_PIXEL_ID
  ).trim();

  if (!isValidMetaPixelId(activePixelId)) {
    return null;
  }

  return (
    <>
      {/* SDK oficial de Meta Pixel: procesa automáticamente la cola inicializada en ensureMetaFbqInitialized() */}
      <Script
        id="meta-pixel-sdk"
        src="https://connect.facebook.net/en_US/fbevents.js"
        strategy="afterInteractive"
      />

      <Suspense fallback={null}>
        <MetaPixelRouteTracker pixelId={activePixelId} />
      </Suspense>
    </>
  );
}
