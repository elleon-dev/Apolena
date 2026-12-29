"use client";

import React from "react";
import { Package, Eye, ExternalLink } from "lucide-react";
import {
  getItemProductType,
  getOrderProductMeta,
  type OrderSpecCardProps,
} from "../../types";
import { OrderDedicationBox } from "../../shared/OrderDedicationBox";
import { OrderProductBadge } from "../../shared/OrderProductBadge";

/**
 * Ficha técnica genérica aislada para productos multi-categoría
 * (tazas, almohadas, polos, tote bags, arte digital) — NO asume marcos ni remangado +5 cm.
 */
export function GenericMerchOrderSpecCard({
  order,
  item,
  copiedDedicationId,
  onCopyDedication,
  onPreviewImage,
}: OrderSpecCardProps) {
  const productType = getItemProductType(item);
  const meta = getOrderProductMeta(productType);
  const custom = item?.customizations as Record<string, any> | undefined;

  const artUrl =
    custom?.master_art_url ||
    item?.generated_art_url ||
    item?.pet_photo_url ||
    "/samples/cat-suit.jpg";

  const selectedOptions = Array.isArray(custom?.selected_options)
    ? (custom.selected_options as Array<{
        group_id?: string;
        group_name?: string;
        value_id?: string;
        value_label?: string;
        price_modifier_pen?: number;
      }>)
    : [];

  return (
    <div className="p-5 rounded-2xl bg-cream-50 border border-cream-200 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[11px] font-bold uppercase tracking-wider text-sky-900 flex items-center gap-1.5">
          <Package className="w-3.5 h-3.5" />
          <span>Especificación de {meta.label}</span>
        </span>
        <OrderProductBadge productType={productType} />
      </div>

      {item ? (
        <div className="grid grid-cols-1 sm:grid-cols-[auto_1fr] gap-4 items-start">
          <button
            type="button"
            onClick={() =>
              onPreviewImage({
                url: artUrl,
                title: `${meta.label} · ${order.order_code}`,
                subtitle: selectedOptions
                  .map((o) => `${o.group_name}: ${o.value_label}`)
                  .join(" · "),
              })
            }
            className="group relative w-28 h-28 rounded-2xl overflow-hidden border border-cream-200 flex-shrink-0 shadow-soft bg-white cursor-pointer"
          >
            <img
              src={artUrl}
              alt={`Arte ${meta.label}`}
              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
            />
            <span className="absolute inset-0 bg-stone-900/0 group-hover:bg-stone-900/35 transition-colors flex items-center justify-center">
              <Eye className="w-5 h-5 text-white opacity-0 group-hover:opacity-100 transition-opacity" />
            </span>
          </button>

          <div className="space-y-2.5 text-xs text-stone-700">
            {custom?.theme_name && (
              <p>
                <span className="text-stone-500">Diseño / Arte:</span>{" "}
                <strong className="text-stone-900">{custom.theme_name}</strong>
              </p>
            )}

            {selectedOptions.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {selectedOptions.map((opt, idx) => (
                  <span
                    key={`${opt.group_id || idx}-${opt.value_id || idx}`}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white border border-cream-200 text-[11px]"
                  >
                    <span className="text-stone-500">
                      {opt.group_name || "Opción"}:
                    </span>
                    <strong className="text-stone-900">
                      {opt.value_label || opt.value_id}
                    </strong>
                    {typeof opt.price_modifier_pen === "number" &&
                      opt.price_modifier_pen > 0 && (
                        <span className="text-emerald-700 font-semibold">
                          (+S/ {opt.price_modifier_pen.toFixed(2)})
                        </span>
                      )}
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-stone-500 italic">
                Producto estándar sin variantes adicionales.
              </p>
            )}

            {artUrl && artUrl !== "/samples/cat-suit.jpg" && (
              <a
                href={artUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-stone-900 hover:bg-stone-800 text-white text-[11px] font-semibold"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Abrir archivo de diseño HD</span>
              </a>
            )}
          </div>
        </div>
      ) : null}

      {custom?.dedication_note && (
        <OrderDedicationBox
          orderId={order.id}
          dedicationNote={String(custom.dedication_note)}
          copiedDedicationId={copiedDedicationId}
          onCopyDedication={onCopyDedication}
        />
      )}
    </div>
  );
}
