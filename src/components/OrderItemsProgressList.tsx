"use client";

import React from "react";
import {
  Building2,
  CheckCircle2,
  Download,
  Eye,
  Loader2,
  Lock,
  Package,
  Truck,
} from "lucide-react";
import type { OrderRecord } from "@/lib/db-service";
import {
  getAllOrderItems,
  getItemProductType,
  getOrderConsolidationProgress,
  getOrderItemOrientationLabel,
  getOrderItemStatusMeta,
  getOrderProductMeta,
  isWallArtProductType,
  type OrderPackageItem,
} from "@/components/admin/orders/types";

export interface OrderItemsProgressListProps {
  order: OrderRecord;
  onPreviewItem?: (item: OrderPackageItem) => void;
  onDownloadWatermarked?: (item: OrderPackageItem) => void;
  onDownloadCleanHd?: (item: OrderPackageItem) => void;
  canDownloadCleanHd?: boolean;
  isDownloadingPreview?: boolean;
  isDownloadingCleanHd?: boolean;
}

/**
 * Muestra el desglose, estado individual, vista previa y descargas de cada producto
 * cuando una orden proviene de un carrito multi-producto (consolidación en oficina Apolena).
 */
export function OrderItemsProgressList({
  order,
  onPreviewItem,
  onDownloadWatermarked,
  onDownloadCleanHd,
  canDownloadCleanHd = false,
  isDownloadingPreview = false,
  isDownloadingCleanHd = false,
}: OrderItemsProgressListProps) {
  const allItems = getAllOrderItems(order);
  if (allItems.length === 0) return null;

  const isMulti = allItems.length > 1;
  const progress = getOrderConsolidationProgress(order);
  const isShippedOrDelivered =
    order.status === "in_transit" ||
    order.status === "delivered" ||
    order.status === "completed";

  return (
    <div className="rounded-2xl bg-[#F6F8F7] border border-[#E6ECE9] p-4 sm:p-5 space-y-3.5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-primary">
          <Package className="w-4 h-4 text-[#B87D14] shrink-0" />
          <span>
            {isMulti
              ? `Detalle por producto (${progress.totalItems} productos · ${progress.totalUnits} unidades)`
              : `Detalle del producto (${progress.totalUnits} ${progress.totalUnits === 1 ? "unidad" : "unidades"})`}
          </span>
        </div>

        {!isShippedOrDelivered && order.status !== "cancelled" && (
          <span
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold border self-start sm:self-auto ${
              progress.allReadyAtHub
                ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                : "bg-white text-stone-700 border-[#E6ECE9]"
            }`}
          >
            {progress.allReadyAtHub ? (
              <>
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                <span>Todos listos en oficina Apolena para envío único</span>
              </>
            ) : (
              <>
                <Building2 className="w-3.5 h-3.5 text-primary" />
                <span>
                  En oficina Apolena: {progress.readyAtHubCount} de{" "}
                  {progress.totalItems}
                </span>
              </>
            )}
          </span>
        )}
      </div>

      {isMulti && (
        <p className="text-[11px] text-stone-600 leading-relaxed flex items-start gap-2">
          <Truck className="w-3.5 h-3.5 text-primary shrink-0 mt-0.5" />
          <span>
            Cada producto se fabrica en su taller correspondiente y luego los
            reunimos en nuestra oficina de Apolena para entregártelos juntos en
            un solo envío.
          </span>
        </p>
      )}

      <div
        className={`grid grid-cols-1 ${isMulti ? "md:grid-cols-2" : ""} gap-3`}
      >
        {allItems.map((it, idx) => {
          const itemType = getItemProductType(it);
          const productMeta = getOrderProductMeta(itemType);
          const isFotolienzo = itemType === "fotolienzo";
          const isWallArt = isWallArtProductType(itemType);
          const customRecord = it.customizations as unknown as
            | Record<string, any>
            | undefined;
          const selectedOptions = Array.isArray(customRecord?.selected_options)
            ? (customRecord.selected_options as Array<{
                group_name?: string;
                value_label?: string;
              }>)
            : [];
          const orient = getOrderItemOrientationLabel(it);
          const effectiveStatus = isShippedOrDelivered
            ? order.status
            : it.status || order.status || "pending";
          const statusMeta = getOrderItemStatusMeta(effectiveStatus);
          const previewSrc =
            it.generated_art_url || it.pet_photo_url || "/samples/cat-suit.jpg";

          return (
            <div
              key={it.id}
              className="flex items-start gap-3 p-3.5 rounded-2xl bg-white border border-[#E6ECE9] shadow-2xs"
            >
              {onPreviewItem ? (
                <button
                  type="button"
                  onClick={() => onPreviewItem(it)}
                  title="Ver muestra del producto"
                  className="group relative w-16 h-20 rounded-xl overflow-hidden border border-[#E6ECE9] shrink-0 cursor-pointer focus:outline-none focus:ring-2 focus:ring-primary"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={previewSrc}
                    alt={`Producto ${idx + 1}`}
                    className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-black/0 group-hover:bg-black/35 transition-colors flex items-center justify-center">
                    <span className="opacity-0 group-hover:opacity-100 transition-opacity w-7 h-7 rounded-full bg-white/95 text-primary flex items-center justify-center shadow-sm">
                      <Eye className="w-3.5 h-3.5" />
                    </span>
                  </div>
                </button>
              ) : (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={previewSrc}
                  alt={`Producto ${idx + 1}`}
                  className="w-16 h-20 rounded-xl object-cover border border-[#E6ECE9] shrink-0"
                />
              )}

              <div className="min-w-0 flex-1 space-y-1.5 text-xs">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border ${productMeta.badgeClassName}`}
                  >
                    {productMeta.shortLabel}
                  </span>
                  <span
                    className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border ${statusMeta.badgeClass}`}
                  >
                    {statusMeta.label}
                  </span>
                </div>

                <div>
                  <p className="font-semibold text-stone-900 truncate">
                    {it.quantity}x{" "}
                    {isFotolienzo
                      ? `Fotolienzo${orient ? ` (${orient})` : ""}`
                      : it.customizations?.theme_name || productMeta.label}
                  </p>
                  <p className="text-[11px] text-stone-500 truncate">
                    {isWallArt ? (
                      <>
                        {it.customizations?.cm_dimensions ||
                          it.customizations?.size_label ||
                          "Medida personalizada"}
                        {it.customizations?.frame_name
                          ? ` · ${it.customizations.frame_name}`
                          : ""}
                      </>
                    ) : selectedOptions.length > 0 ? (
                      selectedOptions
                        .map((o) =>
                          o.group_name
                            ? `${o.group_name}: ${o.value_label}`
                            : o.value_label,
                        )
                        .filter(Boolean)
                        .join(" · ")
                    ) : (
                      productMeta.supplierProductLabel
                    )}
                  </p>
                  <p className="text-[11px] font-bold text-primary mt-0.5">
                    S/ {Number(it.subtotal || 0).toFixed(2)}
                  </p>
                </div>

                {(onPreviewItem || onDownloadWatermarked || (canDownloadCleanHd && onDownloadCleanHd)) && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    {onPreviewItem && (
                      <button
                        type="button"
                        onClick={() => onPreviewItem(it)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white hover:bg-cream-100 border border-[#E6ECE9] text-primary text-[10px] font-semibold transition-colors cursor-pointer"
                      >
                        <Eye className="w-3 h-3 text-[#B87D14]" />
                        <span>Ver imagen</span>
                      </button>
                    )}

                    {onDownloadWatermarked && (
                      <button
                        type="button"
                        disabled={isDownloadingPreview}
                        onClick={() => onDownloadWatermarked(it)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white hover:bg-cream-100 border border-[#E6ECE9] disabled:opacity-60 text-stone-800 text-[10px] font-semibold transition-colors cursor-pointer"
                      >
                        {isDownloadingPreview ? (
                          <Loader2 className="w-3 h-3 animate-spin text-primary" />
                        ) : (
                          <Download className="w-3 h-3 text-primary" />
                        )}
                        <span>Descargar muestra</span>
                      </button>
                    )}

                    {canDownloadCleanHd && onDownloadCleanHd && (
                      <button
                        type="button"
                        disabled={isDownloadingCleanHd}
                        onClick={() => onDownloadCleanHd(it)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-primary hover:bg-primary-600 disabled:opacity-60 text-white text-[10px] font-bold transition-colors cursor-pointer"
                      >
                        {isDownloadingCleanHd ? (
                          <Loader2 className="w-3 h-3 animate-spin text-[#D99B26]" />
                        ) : (
                          <Download className="w-3 h-3 text-[#D99B26]" />
                        )}
                        <span>Recuerdo HD</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {!canDownloadCleanHd && (
        <p className="text-[11px] text-stone-500 flex items-center gap-1.5 pt-1">
          <Lock className="w-3 h-3 text-primary shrink-0" />
          <span>
            El Recuerdo Digital HD sin marca de cada producto se desbloquea al
            entregar el pedido (solo para el dueño).
          </span>
        </p>
      )}
    </div>
  );
}
