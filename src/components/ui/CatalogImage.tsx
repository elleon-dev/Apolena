"use client";

import React, { useEffect, useRef, useState } from "react";
import Image, { type ImageProps } from "next/image";
import { shouldBypassNextImageOptimizer } from "@/lib/image-delivery";

export interface CatalogImageProps extends Omit<ImageProps, "src"> {
  src: string;
  /** Tono del shimmer skeleton mientras descarga la imagen */
  skeletonTone?: "light" | "dark";
  /** Oculta el shimmer si el padre ya gestiona su propio estado de carga */
  disableSkeleton?: boolean;
}

/**
 * Imagen optimizada para grillas y carruseles de catálogo en Apolena:
 * - Sirve directamente desde Cloudflare CDN de Supabase los WebP ya optimizados
 *   (evitando el proxy lento `/_next/image`).
 * - Muestra un shimmer skeleton GPU-composited mientras la imagen descarga y
 *   aplica una transición suave de opacidad al completarse (`onLoad`).
 * - Si la imagen ya está en caché del navegador (`img.complete`), se revela al instante
 *   sin parpadeo.
 */
export function CatalogImage({
  src,
  alt,
  className = "",
  skeletonTone = "light",
  disableSkeleton = false,
  unoptimized,
  onLoad,
  onError,
  decoding = "async",
  ...rest
}: CatalogImageProps) {
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);

  const isLoaded = loadedSrc === src;
  const resolvedUnoptimized =
    typeof unoptimized === "boolean"
      ? unoptimized
      : shouldBypassNextImageOptimizer(src);

  // Detectar imágenes ya presentes en caché del navegador al montar o cambiar `src`
  useEffect(() => {
    const img = imgRef.current;
    if (img && img.complete && img.naturalWidth > 0) {
      setLoadedSrc(src);
    }
  }, [src]);

  const showSkeleton = !disableSkeleton && !isLoaded;

  return (
    <>
      {showSkeleton && (
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 z-[1] ${
            skeletonTone === "dark"
              ? "ap-shimmer-skeleton-dark"
              : "ap-shimmer-skeleton"
          }`}
        />
      )}
      <Image
        ref={imgRef}
        src={src}
        alt={alt}
        unoptimized={resolvedUnoptimized}
        decoding={decoding}
        onLoad={(event) => {
          setLoadedSrc(src);
          onLoad?.(event);
        }}
        onError={(event) => {
          setLoadedSrc(src);
          onError?.(event);
        }}
        className={`${className} transition-opacity duration-300 ${
          isLoaded || disableSkeleton ? "opacity-100" : "opacity-0"
        }`}
        {...rest}
      />
    </>
  );
}
