"use client";

import React, { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import type { CommunityCreationItem } from "@/lib/community-creations";

const DEFAULT_MIN_REQUIRED = 4; // Más de 3 resultados generados por usuarios

export interface CommunityCreationsSectionProps {
  /** Resultados precargados desde SSR (evita flash en páginas de servidor como `/producto/[slug]`). */
  items?: CommunityCreationItem[];
  /** Slug del diseño/personaje en `generation_jobs.template_id` (para carga automática en cliente). */
  templateId?: string | null;
  /** Tipo de producto en `order_items.product_type` (ej. `"fotolienzo"`, para carga automática en cliente). */
  productType?: string | null;
  /** Nombre legible del producto/diseño para accesibilidad (`alt`). */
  productLabel: string;
  /** Título visible de la sección. */
  title?: string;
  /** Mínimo estricto de resultados reales requeridos para mostrar la sección (por defecto 4, es decir > 3). */
  minRequired?: number;
  /** Cantidad máxima de tarjetas visibles en la grilla (por defecto 5). */
  maxVisible?: number;
  /** Callback opcional al hacer clic en una imagen (si se omite, abre vista ampliada limpia). */
  onSelectImage?: (imageUrl: string) => void;
  /** Clase opcional para ajustar el fondo o espaciado del contenedor. */
  className?: string;
}

/**
 * Componente genérico reutilizable "Mira lo que hicieron otros".
 *
 * Muestra únicamente creaciones reales generadas por usuarios para el diseño
 * o producto seleccionado, y permanece oculto automáticamente mientras no
 * existan más de 3 resultados válidos (`>= 4`).
 */
export function CommunityCreationsSection({
  items: initialItems,
  templateId = null,
  productType = null,
  productLabel,
  title = "Mira lo que hicieron otros",
  minRequired = DEFAULT_MIN_REQUIRED,
  maxVisible = 5,
  onSelectImage,
  className = "w-full bg-white py-12 sm:py-16",
}: CommunityCreationsSectionProps) {
  const [fetchedItems, setFetchedItems] = useState<CommunityCreationItem[]>(
    () => initialItems ?? [],
  );
  const [brokenIds, setBrokenIds] = useState<Set<string>>(() => new Set());
  const [zoomedItem, setZoomedItem] = useState<CommunityCreationItem | null>(
    null,
  );
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Sincronizar si el padre pasa nuevos items SSR (al cambiar de diseño)
  useEffect(() => {
    if (initialItems !== undefined) {
      setFetchedItems(initialItems);
      setBrokenIds(new Set());
    }
  }, [initialItems]);

  // Carga automática en cliente cuando no se inyectan items por SSR
  useEffect(() => {
    if (initialItems !== undefined) return;
    const cleanTemplate = (templateId || "").trim();
    const cleanProduct = (productType || "").trim();
    if (!cleanTemplate && !cleanProduct) {
      setFetchedItems([]);
      return;
    }

    let cancelled = false;
    const qs = new URLSearchParams();
    if (cleanTemplate) qs.set("templateId", cleanTemplate);
    else if (cleanProduct) qs.set("productType", cleanProduct);
    if (productLabel.trim()) qs.set("label", productLabel.trim());
    qs.set("limit", String(Math.max(10, maxVisible * 2)));

    fetch(`/api/community-creations?${qs.toString()}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled) return;
        const list = Array.isArray(data?.items)
          ? (data.items as CommunityCreationItem[])
          : [];
        setFetchedItems(list);
        setBrokenIds(new Set());
      })
      .catch(() => {
        if (!cancelled) setFetchedItems([]);
      });

    return () => {
      cancelled = true;
    };
  }, [initialItems, templateId, productType, productLabel, maxVisible]);

  useEffect(() => {
    if (!zoomedItem) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setZoomedItem(null);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [zoomedItem]);

  const validItems = useMemo(
    () => fetchedItems.filter((item) => !brokenIds.has(item.id)),
    [fetchedItems, brokenIds],
  );

  // Regla estricta: solo mostrar cuando haya más de 3 resultados reales (>= 4)
  if (validItems.length < minRequired) {
    return null;
  }

  const visibleItems = validItems.slice(0, maxVisible);

  return (
    <section className={className}>
      <div className="max-w-[1160px] mx-auto px-4 sm:px-6 lg:px-8">
        <h2 className="font-serif italic text-2xl sm:text-[32px] font-bold text-[#111816] text-center sm:text-left mb-7">
          {title}
        </h2>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4">
          {visibleItems.map((item, idx) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                if (onSelectImage) {
                  onSelectImage(item.imageUrl);
                } else {
                  setZoomedItem(item);
                }
              }}
              aria-label={`Ver resultado ${idx + 1} de ${productLabel}`}
              className="group relative aspect-[4/5] rounded-xl overflow-hidden bg-stone-100 border border-stone-200/70 hover:border-stone-400 transition-all cursor-pointer"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={item.imageUrl}
                alt={item.alt || `Resultado real ${idx + 1} de ${productLabel}`}
                loading="lazy"
                draggable={false}
                onContextMenu={(e) => e.preventDefault()}
                onError={() => {
                  setBrokenIds((prev) => {
                    if (prev.has(item.id)) return prev;
                    const next = new Set(prev);
                    next.add(item.id);
                    return next;
                  });
                }}
                className="w-full h-full object-cover object-top group-hover:scale-[1.03] transition-transform duration-300 select-none"
              />
            </button>
          ))}
        </div>
      </div>

      {zoomedItem &&
        mounted &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Resultado de ${productLabel}`}
            onClick={() => setZoomedItem(null)}
            className="fixed inset-0 z-[140] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-150"
          >
            <button
              type="button"
              onClick={() => setZoomedItem(null)}
              aria-label="Cerrar imagen"
              className="absolute top-4 right-4 z-20 w-10 h-10 rounded-full bg-white/95 text-[#111816] shadow-lg flex items-center justify-center cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div
              onClick={(e) => e.stopPropagation()}
              className="max-w-lg w-full rounded-2xl overflow-hidden bg-white shadow-2xl"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={zoomedItem.imageUrl}
                alt={zoomedItem.alt}
                draggable={false}
                onContextMenu={(e) => e.preventDefault()}
                className="w-full max-h-[82vh] object-contain bg-stone-950 select-none"
              />
            </div>
          </div>,
          document.body,
        )}
    </section>
  );
}
