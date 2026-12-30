"use client";

import { useEffect } from "react";
import Link from "next/link";
import { ArrowLeft, RotateCcw } from "lucide-react";

export default function GlobalSegmentError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[Apolena ErrorBoundary]", error);
  }, [error]);

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F8F7] text-[#111816]">
      <header className="w-full border-b border-[#E6ECE9] bg-white/95 backdrop-blur">
        <div className="max-w-5xl mx-auto px-4 h-16 flex items-center justify-center">
          <Link
            href="/"
            className="inline-flex items-center gap-2 font-serif text-xl font-bold tracking-tight text-primary"
          >
            <img
              src="/logos/square-primary.png"
              alt="Apolena"
              width={32}
              height={32}
              className="w-8 h-8 rounded-lg object-contain"
            />
            <span>APOLENA</span>
          </Link>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 py-14 sm:py-24">
        <div className="w-full max-w-md bg-white border border-[#E6ECE9] rounded-3xl shadow-xs px-7 py-10 sm:p-11 text-center space-y-6">
          <div className="space-y-2.5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-primary">
              Ups, algo salió mal
            </p>
            <h1 className="font-serif italic text-3xl sm:text-4xl font-bold text-[#111816] leading-tight">
              No pudimos cargar esta vista
            </h1>
            <p className="text-xs sm:text-sm text-[#52605B] leading-relaxed max-w-xs mx-auto">
              Ocurrió un inconveniente temporal. Tu progreso y tus pedidos están
              a salvo; intenta recargar o vuelve al inicio.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => reset()}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-full bg-primary hover:bg-primary-600 text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Reintentar</span>
            </button>

            <Link
              href="/"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-full bg-white hover:bg-[#F6F8F7] border border-[#E6ECE9] text-[#111816] text-sm font-semibold transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Inicio</span>
            </Link>
          </div>

          <div className="pt-4 border-t border-[#E6ECE9] flex items-center justify-center gap-4 text-xs font-semibold text-[#52605B]">
            <Link
              href="/track"
              className="hover:text-primary transition-colors"
            >
              Rastrear pedido
            </Link>
            <span className="text-[#CBD5D0]" aria-hidden="true">
              ·
            </span>
            <Link
              href="/contacto"
              className="hover:text-primary transition-colors"
            >
              Soporte
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
