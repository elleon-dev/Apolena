"use client";

import React, { useEffect, useState } from "react";
import { Frame, Eye, PenTool, Loader2, Download, Sparkles, Check } from "lucide-react";
import {
  resolvePrintBleedSpec,
  CANVAS_WRAP_BLEED_CM,
} from "@/lib/print-export";
import type { OrderSpecCardProps } from "../../types";
import { OrderDedicationBox } from "../../shared/OrderDedicationBox";
import { OrderProductBadge } from "../../shared/OrderProductBadge";
import type { CharacterShowcaseMap } from "@/lib/character-showcase";

let cachedShowcaseMap: CharacterShowcaseMap | null = null;
let inflightShowcaseReq: Promise<CharacterShowcaseMap> | null = null;

function loadShowcaseMapOnce(): Promise<CharacterShowcaseMap> {
  if (cachedShowcaseMap) return Promise.resolve(cachedShowcaseMap);
  if (inflightShowcaseReq) return inflightShowcaseReq;
  inflightShowcaseReq = fetch("/api/admin/characters/showcase", {
    cache: "no-store",
  })
    .then((r) => (r.ok ? r.json() : null))
    .then((data) => {
      const map = (data?.map || {}) as CharacterShowcaseMap;
      cachedShowcaseMap = map;
      return map;
    })
    .catch(() => ({}))
    .finally(() => {
      inflightShowcaseReq = null;
    });
  return inflightShowcaseReq;
}

/**
 * Ficha técnica de imprenta 300 DPI específica para órdenes de
 * "Estilos Personalizados / Cuadros Personalizados" (con fusión IA).
 */
export function CuadroOrderSpecCard({
  order,
  item,
  downloadingMasterOrderId,
  copiedDedicationId,
  onDownloadMasterWithBleed,
  onCopyDedication,
  onPreviewImage,
}: OrderSpecCardProps) {
  const bleedSpec = item
    ? resolvePrintBleedSpec(
        {
          sizeId: item.customizations?.size_id,
          cmDimensions:
            item.customizations?.cm_dimensions ||
            item.customizations?.size_label,
        },
        CANVAS_WRAP_BLEED_CM,
      )
    : null;

  const masterArtUrl =
    item?.customizations?.master_art_url ||
    item?.generated_art_url ||
    "/samples/cat-suit.jpg";

  const inscriptionName = item?.customizations?.pet_inscription?.enabled
    ? item.customizations.pet_inscription.pet_name?.trim() || null
    : null;

  const characterSlug = (item?.customizations?.theme_id || "")
    .trim()
    .toLowerCase();
  const safeShowcaseUrl =
    masterArtUrl &&
    !masterArtUrl.startsWith("data:") &&
    masterArtUrl !== "/samples/cat-suit.jpg"
      ? masterArtUrl.trim()
      : null;
  const showcaseItemKey = `${order.id}:${item?.id || characterSlug}`;
  const canToggleShowcase = Boolean(
    order.status !== "cancelled" &&
      characterSlug &&
      characterSlug !== "custom-reference" &&
      safeShowcaseUrl,
  );

  const [isFeaturedInShowcase, setIsFeaturedInShowcase] = useState(false);
  const [isTogglingShowcase, setIsTogglingShowcase] = useState(false);

  useEffect(() => {
    if (!canToggleShowcase) return;
    let active = true;
    loadShowcaseMapOnce().then((map) => {
      if (!active) return;
      const entries = map[characterSlug] || [];
      setIsFeaturedInShowcase(
        entries.some(
          (e) => e.id === showcaseItemKey || e.imageUrl === safeShowcaseUrl,
        ),
      );
    });
    return () => {
      active = false;
    };
  }, [canToggleShowcase, characterSlug, showcaseItemKey, safeShowcaseUrl]);

  const handleToggleShowcase = async () => {
    if (!canToggleShowcase || !safeShowcaseUrl || isTogglingShowcase) return;
    setIsTogglingShowcase(true);
    try {
      const res = await fetch("/api/admin/characters/showcase", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          characterSlug,
          itemKey: showcaseItemKey,
          orderCode: order.order_code,
          imageUrl: safeShowcaseUrl,
          petName: inscriptionName || null,
          themeName: item?.customizations?.theme_name || null,
        }),
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data) {
        setIsFeaturedInShowcase(Boolean(data.isFeatured));
        if (data.map) cachedShowcaseMap = data.map;
      }
    } finally {
      setIsTogglingShowcase(false);
    }
  };

  return (
    <div className="p-5 rounded-2xl bg-cream-50 border border-cream-200 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[11px] font-bold uppercase tracking-wider text-terracotta-600 flex items-center gap-1.5">
          <Frame className="w-3.5 h-3.5" />
          <span>Especificación de Imprenta (300 DPI)</span>
        </span>
        <OrderProductBadge productType="cuadros_personalizados" />
      </div>

      {item ? (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-[auto_1fr] gap-4 items-start">
            {/* Previews clicables: Retrato IA HD + Foto Original de Mascota */}
            <div className="flex sm:flex-col items-end sm:items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() =>
                  onPreviewImage({
                    url: masterArtUrl,
                    title: `Retrato Generado · ${order.order_code}`,
                    subtitle: `${item.customizations?.theme_name || "Personalizado"} · ${bleedSpec?.faceCmLabel || item.customizations?.size_label || ""}${inscriptionName ? ` · Nombre: "${inscriptionName}"` : ""}`,
                    petInscriptionName: inscriptionName,
                    petInscriptionColor:
                      item.customizations?.pet_inscription?.color || "white",
                  })
                }
                title="Clic para ver el retrato en pantalla completa"
                className="group relative w-24 h-24 rounded-2xl overflow-hidden border border-cream-200 flex-shrink-0 shadow-soft cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#174B3D]"
              >
                <img
                  src={masterArtUrl}
                  alt="Arte Generado HD"
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                />
                <span className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                  <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-white/95 text-[#174B3D] text-[10px] font-bold shadow-xs">
                    <Eye className="w-3 h-3" />
                    <span>Ver</span>
                  </span>
                </span>
              </button>

              {item.pet_photo_url && (
                <button
                  type="button"
                  onClick={() =>
                    onPreviewImage({
                      url: item.pet_photo_url!,
                      title: `Foto Original de Mascota · ${order.order_code}`,
                      subtitle: order.shipping?.name || "Subida por el cliente",
                    })
                  }
                  title="Clic para ver la foto original de la mascota en pantalla completa"
                  className="group relative w-16 h-16 rounded-2xl overflow-hidden border border-cream-200 flex-shrink-0 cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#174B3D]"
                >
                  <img
                    src={item.pet_photo_url}
                    alt="Mascota Original"
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                  />
                  <span className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                    <Eye className="w-4 h-4 text-white drop-shadow" />
                  </span>
                </button>
              )}
            </div>

            {/* Datos técnicos propios de Cuadros Personalizados IA */}
            <div className="space-y-1.5 text-stone-700 min-w-0">
              <p>
                <strong>Temática IA:</strong>{" "}
                {item.customizations?.theme_name || "Personalizado"}
              </p>
              <p>
                <strong>Medida del cuadro:</strong>{" "}
                {item.customizations?.size_label} (
                {bleedSpec?.faceCmLabel || item.customizations?.cm_dimensions})
              </p>
              {bleedSpec && (
                <p className="text-[#174B3D] bg-[#174B3D]/8 px-2.5 py-1.5 rounded-xl border border-[#174B3D]/20 font-medium">
                  <strong>
                    Medida de impresión (+{CANVAS_WRAP_BLEED_CM} cm en 4 lados):
                  </strong>{" "}
                  <span className="font-bold">{bleedSpec.totalCmLabel}</span>{" "}
                  <span className="text-[10px] text-stone-600 block">
                    Incluye +{CANVAS_WRAP_BLEED_CM} cm arriba, abajo, izquierda
                    y derecha para remangar en el bastidor de madera.
                  </span>
                </p>
              )}
              <div className="grid grid-cols-2 gap-x-3 gap-y-1 pt-0.5">
                <p>
                  <strong>Acabado:</strong> {item.customizations?.finish_label}
                </p>
                <p>
                  <strong>Marco:</strong> {item.customizations?.frame_name}
                </p>
                <p className="col-span-2">
                  <strong>Mascotas en retrato:</strong>{" "}
                  {item.customizations?.pet_count || 1}
                </p>
              </div>
            </div>
          </div>

          {inscriptionName && (
            <p className="text-amber-900 bg-amber-50 p-2.5 rounded-xl border border-amber-200 mt-1 flex items-center gap-2">
              <PenTool className="w-4 h-4 text-[#c6a26c] shrink-0" />
              <span>
                <strong>Nombre de Mascota:</strong> &ldquo;{inscriptionName}
                &rdquo; (Brush blanco inferior derecha en diagonal)
              </span>
            </p>
          )}

          <OrderDedicationBox
            orderId={order.id}
            dedicationNote={item.customizations?.dedication_note}
            tallerNotes={item.customizations?.notes}
            copiedDedicationId={copiedDedicationId}
            onCopyDedication={onCopyDedication}
          />

          <button
            type="button"
            disabled={downloadingMasterOrderId === order.id}
            onClick={() => onDownloadMasterWithBleed(order)}
            className="w-full py-2.5 px-4 rounded-full bg-stone-900 hover:bg-stone-800 disabled:opacity-60 text-white font-semibold flex items-center justify-center gap-1.5 shadow-soft transition-all cursor-pointer"
          >
            {downloadingMasterOrderId === order.id ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin text-terracotta-400" />
                <span>
                  Generando imprenta (+{CANVAS_WRAP_BLEED_CM} cm en 4 lados)...
                </span>
              </>
            ) : (
              <>
                <Download className="w-3.5 h-3.5 text-terracotta-400" />
                <span>
                  Descargar Archivo Maestro HD (
                  {bleedSpec
                    ? `${bleedSpec.totalCmLabel} con +${CANVAS_WRAP_BLEED_CM} cm`
                    : "Sin Marca"}
                  )
                </span>
              </>
            )}
          </button>

          {canToggleShowcase && (
            <button
              type="button"
              disabled={isTogglingShowcase}
              onClick={handleToggleShowcase}
              className={`w-full py-2 px-4 rounded-full text-xs font-bold flex items-center justify-center gap-1.5 border transition-all cursor-pointer disabled:opacity-60 ${
                isFeaturedInShowcase
                  ? "bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-200"
                  : "bg-white hover:bg-[#FAF5EB] text-[#174B3D] border-[#D9C7AE]"
              }`}
            >
              {isTogglingShowcase ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : isFeaturedInShowcase ? (
                <Check className="w-3.5 h-3.5 text-emerald-700" />
              ) : (
                <Sparkles className="w-3.5 h-3.5 text-[#c6a26c]" />
              )}
              <span>
                {isFeaturedInShowcase
                  ? "Mostrándose en galería del estilo (clic para quitar)"
                  : "Mostrar este retrato en galería del estilo (hover)"}
              </span>
            </button>
          )}
        </>
      ) : (
        <p className="text-stone-500">Sin especificaciones adjuntas.</p>
      )}
    </div>
  );
}
