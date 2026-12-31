import React from "react";

export function CatalogCardSkeleton({ count = 4 }: { count?: number }) {
  return (
    <>
      {Array.from({ length: count }).map((_, idx) => (
        <div key={idx} className="flex flex-col" aria-hidden="true">
          <div className="aspect-square w-full rounded-2xl ap-shimmer-skeleton shadow-[0_6px_20px_-8px_rgba(17,24,22,0.08)]" />
          <div className="mt-2.5 px-0.5 flex items-center justify-between gap-2">
            <div className="h-4 w-3/5 rounded-full ap-shimmer-skeleton" />
            <div className="h-4 w-5 rounded-full ap-shimmer-skeleton shrink-0" />
          </div>
        </div>
      ))}
    </>
  );
}

/**
 * Skeleton completo de página para `/productos`, `/productos/[...slug]` y `/products`.
 * Replica exactamente las proporciones de la cabecera, círculos de categoría y grilla 4 columnas
 * para evitar saltos de layout (CLS = 0) mientras responde el servidor.
 */
export function ProductsCatalogPageSkeleton() {
  return (
    <div
      className="min-h-screen flex flex-col bg-[#F6F8F7] text-[#111816]"
      aria-busy="true"
      aria-label="Cargando catálogo de cuadros personalizados"
    >
      {/* Barra superior placeholder */}
      <div className="h-16 sm:h-[72px] w-full bg-white border-b border-[#E6ECE9] px-4 sm:px-8 flex items-center justify-between">
        <div className="hidden md:flex items-center gap-5">
          <div className="h-3.5 w-24 rounded-full ap-shimmer-skeleton" />
          <div className="h-3.5 w-14 rounded-full ap-shimmer-skeleton" />
          <div className="h-3.5 w-14 rounded-full ap-shimmer-skeleton" />
          <div className="h-3.5 w-28 rounded-full ap-shimmer-skeleton" />
        </div>
        <div className="h-10 w-24 rounded-lg ap-shimmer-skeleton mx-auto md:mx-0" />
        <div className="flex items-center gap-3">
          <div className="h-8 w-8 rounded-full ap-shimmer-skeleton" />
          <div className="h-8 w-8 rounded-full ap-shimmer-skeleton" />
        </div>
      </div>

      {/* Franja promocional placeholder */}
      <div className="h-9 w-full bg-[#122E23]" />

      {/* Cabecera blanca + círculos de categorías */}
      <section className="bg-white border-b border-[#E6ECE9] pt-6 sm:pt-9 pb-6 sm:pb-8">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 space-y-6 sm:space-y-8">
          <div className="flex justify-center">
            <div className="h-8 sm:h-10 w-64 sm:w-80 rounded-full ap-shimmer-skeleton" />
          </div>

          <div className="flex items-start justify-center gap-4 sm:gap-6 lg:gap-8 overflow-hidden">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div
                key={idx}
                className="flex flex-col items-center gap-2.5 shrink-0"
              >
                <div className="w-[88px] h-[88px] sm:w-[116px] sm:h-[116px] lg:w-[128px] lg:h-[128px] rounded-full ap-shimmer-skeleton" />
                <div className="h-3.5 w-16 sm:w-20 rounded-full ap-shimmer-skeleton" />
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Grilla 4 columnas con shimmer */}
      <section className="max-w-[1440px] w-full mx-auto px-4 sm:px-6 lg:px-8 pt-6 sm:pt-8 pb-16 sm:pb-20">
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-x-4 gap-y-7 sm:gap-x-6 sm:gap-y-8">
          <CatalogCardSkeleton count={12} />
        </div>
      </section>
    </div>
  );
}
