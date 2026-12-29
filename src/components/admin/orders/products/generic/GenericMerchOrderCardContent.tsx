"use client";

import React from "react";
import { getOrderProductMeta, type OrderCardContentProps } from "../../types";

/**
 * Resumen genérico para órdenes de productos multi-categoría no-cuadro
 * (tazas, almohadas, polos, accesorios, digitales) que usan `selected_options`.
 */
export function GenericMerchOrderCardContent({ item }: OrderCardContentProps) {
  const custom = item?.customizations as Record<string, any> | undefined;
  const meta = getOrderProductMeta(item?.product_type || "producto");
  const selectedOptions = Array.isArray(custom?.selected_options)
    ? (custom.selected_options as Array<{
        group_name?: string;
        value_label?: string;
      }>)
    : [];

  const summaryLine =
    selectedOptions
      .map((o) => o.value_label)
      .filter(Boolean)
      .join(" · ") ||
    (typeof custom?.theme_name === "string" ? custom.theme_name : meta.label);

  return (
    <div className="space-y-0.5 min-w-0">
      <span className="text-[10px] uppercase tracking-wider text-stone-400 font-semibold block">
        {meta.shortLabel} / Variantes
      </span>
      <p className="font-semibold text-stone-800 truncate" title={summaryLine}>
        {summaryLine}
      </p>
      {typeof custom?.theme_name === "string" &&
        selectedOptions.length > 0 && (
          <p className="text-[10px] text-stone-500 truncate">
            Arte: {custom.theme_name}
          </p>
        )}
    </div>
  );
}
