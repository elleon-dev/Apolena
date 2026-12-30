"use client";

import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Star } from "lucide-react";

interface LoaderReview {
  author: string;
  text: string;
}

const LOADER_REVIEWS: LoaderReview[] = [
  {
    author: "Yoced C.",
    text: "“Nos encantó, buenos acabados y excelente material, súper recomendado para nuestros engreídos de la casa.”",
  },
  {
    author: "Ruth O.",
    text: "“¡Me encantó mi cuadro! Quedé muy contenta con el resultado. La calidad es muy buena en la impresión y en la tela canvas.”",
  },
  {
    author: "Noel M.",
    text: "“Excelente producto, me encantó la calidad de impresión y los colores.”",
  },
  {
    author: "Alberto T.",
    text: "“Excelente trabajo, me encanta porque es muy original. Seguro y recomendado, gracias al equipo de Apolena.”",
  },
];

export interface PortraitPaintingLoaderModalProps {
  open: boolean;
  progress: number;
  title?: string;
}

/**
 * Overlay modal con fondo desenfocado (frosted glass) estilo Frame & Tail:
 * muestra progreso suavizado, tiempo estimado y reseñas reales de clientes Apolena.
 */
export function PortraitPaintingLoaderModal({
  open,
  progress,
  title = "Pintando tu retrato",
}: PortraitPaintingLoaderModalProps) {
  const [mounted, setMounted] = useState(false);
  const [displayProgress, setDisplayProgress] = useState(0);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [reviewIndex, setReviewIndex] = useState(0);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Reset al abrir + bloqueo de scroll del documento
  useEffect(() => {
    if (!open) {
      setDisplayProgress(0);
      setElapsedSeconds(0);
      return;
    }

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    setDisplayProgress(Math.max(4, Math.min(progress, 99)));
    setElapsedSeconds(0);
    setReviewIndex(Math.floor(Math.random() * LOADER_REVIEWS.length));

    const secondTimer = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);

    const reviewTimer = window.setInterval(() => {
      setReviewIndex((prev) => (prev + 1) % LOADER_REVIEWS.length);
    }, 5000);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.clearInterval(secondTimer);
      window.clearInterval(reviewTimer);
    };
  }, [open]);

  // Avance visual orgánico para que la barra nunca se quede congelada esperando respuesta de la IA
  useEffect(() => {
    if (!open) return;

    const tick = window.setInterval(() => {
      setDisplayProgress((prev) => {
        const target = Math.max(prev, Math.min(100, progress));
        if (target >= 100) return 100;
        if (target > prev) {
          return Math.min(target, prev + Math.max(1, Math.ceil((target - prev) / 3)));
        }
        // Creep suave hasta 92% mientras el modelo procesa
        if (prev < 92) {
          const step = prev < 45 ? 1.5 : prev < 75 ? 0.9 : 0.4;
          return Math.min(92, Number((prev + step).toFixed(1)));
        }
        return prev;
      });
    }, 650);

    return () => window.clearInterval(tick);
  }, [open, progress]);

  if (!open || !mounted || typeof document === "undefined") return null;

  const roundedPercent = Math.min(100, Math.max(0, Math.round(displayProgress)));
  const estimatedRemaining = Math.max(
    5,
    Math.min(45, Math.round(45 - elapsedSeconds * 0.85)),
  );
  const remainingText =
    roundedPercent >= 100
      ? "¡Listo! Abriendo tu vista previa..."
      : roundedPercent >= 94
        ? "Dando los últimos retoques..."
        : `Quedan aproximadamente ${estimatedRemaining} segundos`;
  const activeReview = LOADER_REVIEWS[reviewIndex] || LOADER_REVIEWS[0];

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-busy="true"
      aria-label={title}
      className="fixed inset-0 z-[140] flex items-center justify-center p-4 bg-black/25 backdrop-blur-md animate-in fade-in duration-200"
    >
      <div className="w-full max-w-[356px] rounded-2xl bg-white border border-stone-200/80 shadow-[0_24px_60px_-12px_rgba(17,24,22,0.3)] px-6 py-6 text-center space-y-3.5 animate-in zoom-in-95 duration-200">
        <h2 className="font-sans text-[15px] sm:text-base font-bold text-[#111816] tracking-tight">
          {title}
        </h2>

        {/* Barra de progreso fina minimalista */}
        <div className="w-full h-1.5 rounded-full bg-stone-200 overflow-hidden">
          <div
            className="h-full rounded-full bg-[#111816] transition-[width] duration-500 ease-out"
            style={{ width: `${Math.max(6, roundedPercent)}%` }}
          />
        </div>

        <div className="space-y-1">
          <p className="text-[15px] font-semibold text-[#111816] tabular-nums">
            {roundedPercent} %
          </p>
          <p className="text-xs text-stone-500">{remainingText}</p>
        </div>

        {/* Reseña real de cliente Apolena */}
        <div className="pt-2.5 border-t border-stone-100 text-left">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[13px] font-bold text-[#111816]">
              {activeReview.author}
            </span>
            <span
              className="inline-flex items-center gap-0.5 text-[#D99B26]"
              aria-label="5 de 5 estrellas"
            >
              {Array.from({ length: 5 }).map((_, idx) => (
                <Star
                  key={idx}
                  className="w-3.5 h-3.5 fill-[#D99B26] text-[#D99B26]"
                />
              ))}
            </span>
          </div>
          <p className="mt-1.5 text-[12.5px] leading-relaxed text-stone-600">
            {activeReview.text}
          </p>
        </div>
      </div>
    </div>,
    document.body,
  );
}
