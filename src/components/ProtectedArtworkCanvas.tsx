"use client";

import React, { useEffect, useRef } from "react";

interface ProtectedArtworkCanvasProps {
  src: string;
  alt?: string;
  className?: string;
  maxHeightPx?: number;
  cover?: boolean;
  objectPosition?: string;
  onDimensionsChange?: (dims: { width: number; height: number }) => void;
}

/**
 * Renders the artwork inside an HTML5 <canvas> element instead of an <img> tag,
 * compositing a live watermark grid on the same pixel buffer and disabling
 * right-click ("Save Image As..."), drag-and-drop, and touch callouts.
 */
export function ProtectedArtworkCanvas({
  src,
  alt = "Retrato Protegido Apolena",
  className = "",
  maxHeightPx = 560,
  cover = false,
  objectPosition,
  onDimensionsChange,
}: ProtectedArtworkCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const onDimensionsChangeRef = useRef(onDimensionsChange);
  onDimensionsChangeRef.current = onDimensionsChange;

  useEffect(() => {
    if (!src) return;
    let cancelled = false;

    const artImg = new Image();
    if (
      (src.startsWith("http://") || src.startsWith("https://")) &&
      typeof window !== "undefined" &&
      !src.startsWith(window.location.origin)
    ) {
      artImg.crossOrigin = "anonymous";
    }

    const logoImg = new Image();
    logoImg.src = "/logo-light.png";

    const renderToCanvas = () => {
      if (cancelled || !canvasRef.current) return;
      const canvas = canvasRef.current;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      const natW = artImg.naturalWidth || 800;
      const natH = artImg.naturalHeight || 1100;
      onDimensionsChangeRef.current?.({ width: natW, height: natH });

      const scale = Math.min(860 / natW, 860 / natH, 1);
      const w = Math.max(300, Math.round(natW * scale));
      const h = Math.max(300, Math.round(natH * scale));

      canvas.width = w;
      canvas.height = h;

      ctx.clearRect(0, 0, w, h);
      ctx.drawImage(artImg, 0, 0, w, h);

      // Only draw canvas watermark if the image has not already been watermarked by the server
      const isAlreadyServerWatermarked =
        src.includes("/uploads/previews/") || src.startsWith("data:image/jpeg");

      if (!isAlreadyServerWatermarked) {
        ctx.save();
        ctx.translate(w / 2, h / 2);
        ctx.rotate((-24 * Math.PI) / 180);
        ctx.font = "700 12px Georgia, serif";
        ctx.textAlign = "center";

        for (let y = -h; y <= h; y += 230) {
          for (let x = -w; x <= w; x += 330) {
            ctx.fillStyle = "rgba(23, 75, 61, 0.16)";
            ctx.fillText("APOLENA · MUESTRA PROTEGIDA", x + 1, y + 1);
            ctx.fillStyle = "rgba(255, 255, 255, 0.22)";
            ctx.fillText("APOLENA · MUESTRA PROTEGIDA", x, y);

            if (logoImg.complete && logoImg.naturalWidth > 0) {
              ctx.save();
              ctx.globalAlpha = 0.14;
              const lw = 68;
              const lh = Math.round(
                (logoImg.naturalHeight / logoImg.naturalWidth) * lw,
              );
              ctx.drawImage(logoImg, x - lw / 2, y - lh - 10, lw, lh);
              ctx.restore();
            }
          }
        }
        ctx.restore();
      }
    };

    artImg.onload = () => {
      if (logoImg.complete) {
        renderToCanvas();
      } else {
        logoImg.onload = renderToCanvas;
        logoImg.onerror = renderToCanvas;
      }
    };

    artImg.src = src;

    return () => {
      cancelled = true;
    };
  }, [src]);

  return (
    <canvas
      ref={canvasRef}
      aria-label={alt}
      role="img"
      onContextMenu={(e) => e.preventDefault()}
      onDragStart={(e) => e.preventDefault()}
      style={{
        ...(cover ? {} : { maxHeight: `${maxHeightPx}px` }),
        ...(objectPosition ? { objectPosition } : {}),
        WebkitTouchCallout: "none",
        userSelect: "none",
      }}
      className={
        cover
          ? `w-full h-full object-cover block select-none pointer-events-none ${className}`
          : `w-auto h-auto max-w-full object-contain block select-none pointer-events-none ${className}`
      }
    />
  );
}

export default ProtectedArtworkCanvas;
