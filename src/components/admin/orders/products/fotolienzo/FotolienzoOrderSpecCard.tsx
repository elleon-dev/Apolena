"use client";

import React from "react";
import {
  Image as ImageIcon,
  Eye,
  PenTool,
  Loader2,
  Download,
  ExternalLink,
} from "lucide-react";
import {
  resolvePrintBleedSpec,
  CANVAS_WRAP_BLEED_CM,
} from "@/lib/print-export";
import { ORIENTATION_LABELS, type OrderSpecCardProps } from "../../types";
import { OrderDedicationBox } from "../../shared/OrderDedicationBox";
import { OrderProductBadge } from "../../shared/OrderProductBadge";

/**
 * Ficha técnica de imprenta 300 DPI específica para órdenes de
 * "Fotolienzo Personalizado" (fotografía directa HD sin fusión IA).
 */
export function FotolienzoOrderSpecCard({
  order,
  item,
  downloadingMasterOrderId,
  copiedDedicationId,
  onDownloadMasterWithBleed,
  onCopyDedication,
  onPreviewImage,
}: OrderSpecCardProps) {
  const custom = item?.customizations as Record<string, unknown> | undefined;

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

  const originalPhotoUrl =
    item?.customizations?.master_art_url ||
    item?.generated_art_url ||
    item?.pet_photo_url ||
    "/samples/cat-suit.jpg";

  const rawOrientation = custom?.orientation as string | undefined;
  const orientationLabel = rawOrientation
    ? ORIENTATION_LABELS[rawOrientation] || rawOrientation
    : "Automática";

  const photoDims = custom?.photo_dimensions as
    | { width?: number; height?: number }
    | undefined;
  const photoWidth =
    photoDims?.width ?? (custom?.photo_width as number | undefined);
  const photoHeight =
    photoDims?.height ?? (custom?.photo_height as number | undefined);
  const resolutionLabel =
    photoWidth && photoHeight ? `${photoWidth} × ${photoHeight} px` : null;

  const inscriptionName = item?.customizations?.pet_inscription?.enabled
    ? item.customizations.pet_inscription.pet_name?.trim() || null
    : null;

  return (
    <div className="p-5 rounded-2xl bg-cream-50 border border-cream-200 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[11px] font-bold uppercase tracking-wider text-[#174B3D] flex items-center gap-1.5">
          <ImageIcon className="w-3.5 h-3.5" />
          <span>Especificación de Fotolienzo (300 DPI)</span>
        </span>
        <OrderProductBadge productType="fotolienzo" />
      </div>

      {item ? (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-[auto_1fr] gap-4 items-start">
            {/* Vista previa única de la fotografía HD original del cliente */}
            <div className="flex sm:flex-col items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() =>
                  onPreviewImage({
                    url: originalPhotoUrl,
                    title: `Fotolienzo HD Original · ${order.order_code}`,
                    subtitle: `Orientación: ${orientationLabel} · ${bleedSpec?.faceCmLabel || item.customizations?.size_label || ""}${resolutionLabel ? ` · ${resolutionLabel}` : ""}${inscriptionName ? ` · Nombre: "${inscriptionName}"` : ""}`,
                    petInscriptionName: inscriptionName,
                  })
                }
                title="Clic para inspeccionar la fotografía HD original"
                className="group relative w-28 h-28 rounded-2xl overflow-hidden border border-cream-200 flex-shrink-0 shadow-soft bg-white cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#174B3D]"
              >
                <img
                  src={originalPhotoUrl}
                  alt="Fotografía HD Fotolienzo"
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                />
                <span className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/95 text-[#174B3D] text-[10px] font-bold shadow-xs">
                    <Eye className="w-3 h-3" />
                    <span>Ver HD</span>
                  </span>
                </span>
              </button>
              <span className="text-[10px] font-semibold text-stone-500">
                Foto directa del cliente
              </span>
            </div>

            {/* Datos técnicos propios de Fotolienzo */}
            <div className="space-y-1.5 text-stone-700 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <p>
                  <strong>Orientación:</strong> {orientationLabel}
                </p>
                {resolutionLabel && (
                  <span className="px-2 py-0.5 rounded-full bg-white border border-cream-200 text-[10px] font-mono font-semibold text-stone-700">
                    {resolutionLabel}
                  </span>
                )}
              </div>
              <p>
                <strong>Medida del fotolienzo:</strong>{" "}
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
                  <strong>Acabado:</strong>{" "}
                  {item.customizations?.finish_label || "Lienzo Completo"}
                </p>
                <p>
                  <strong>Marco:</strong> {item.customizations?.frame_name}
                </p>
              </div>
            </div>
          </div>

          {inscriptionName && (
            <p className="text-amber-900 bg-amber-50 p-2.5 rounded-xl border border-amber-200 mt-1 flex items-center gap-2">
              <PenTool className="w-4 h-4 text-[#c6a26c] shrink-0" />
              <span>
                <strong>Nombre opcional en lienzo:</strong> &ldquo;
                {inscriptionName}&rdquo; (Brush blanco inferior derecha)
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

          <div className="flex flex-col sm:flex-row gap-2">
            <button
              type="button"
              disabled={downloadingMasterOrderId === order.id}
              onClick={() => onDownloadMasterWithBleed(order)}
              className="flex-1 py-2.5 px-4 rounded-full bg-stone-900 hover:bg-stone-800 disabled:opacity-60 text-white font-semibold flex items-center justify-center gap-1.5 shadow-soft transition-all cursor-pointer"
            >
              {downloadingMasterOrderId === order.id ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-terracotta-400" />
                  <span>
                    Generando imprenta (+{CANVAS_WRAP_BLEED_CM} cm)...
                  </span>
                </>
              ) : (
                <>
                  <Download className="w-3.5 h-3.5 text-terracotta-400" />
                  <span>
                    Archivo Maestro HD (
                    {bleedSpec
                      ? `${bleedSpec.totalCmLabel} +${CANVAS_WRAP_BLEED_CM} cm`
                      : "300 DPI"}
                    )
                  </span>
                </>
              )}
            </button>

            <a
              href={originalPhotoUrl}
              target="_blank"
              rel="noopener noreferrer"
              download={`fotolienzo-original-${order.order_code}.jpg`}
              className="py-2.5 px-4 rounded-full bg-white hover:bg-cream-100 border border-cream-200 text-stone-800 font-semibold flex items-center justify-center gap-1.5 transition-all shrink-0"
              title="Abrir o descargar la foto original HD sin márgenes"
            >
              <ExternalLink className="w-3.5 h-3.5 text-[#174B3D]" />
              <span>Foto Original HD</span>
            </a>
          </div>
        </>
      ) : (
        <p className="text-stone-500">Sin especificaciones adjuntas.</p>
      )}
    </div>
  );
}
