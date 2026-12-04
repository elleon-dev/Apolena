"use client";

import React from "react";
import { Frame, Image as ImageIcon } from "lucide-react";
import type { OrderRecord, ProductType } from "@/lib/db-service";
import { getOrderProductMeta, getOrderProductType } from "../types";

interface OrderProductBadgeProps {
  order?: OrderRecord;
  productType?: ProductType;
  compact?: boolean;
  className?: string;
}

export function OrderProductBadge({
  order,
  productType,
  compact = false,
  className = "",
}: OrderProductBadgeProps) {
  const resolvedType: ProductType =
    productType || (order ? getOrderProductType(order) : "cuadros_personalizados");
  const meta = getOrderProductMeta(resolvedType);
  const Icon = resolvedType === "fotolienzo" ? ImageIcon : Frame;

  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-bold tracking-tight shrink-0 ${meta.badgeClassName} ${className}`}
    >
      <Icon className="w-3 h-3 shrink-0" />
      <span>{compact ? meta.shortLabel : meta.label}</span>
    </span>
  );
}
