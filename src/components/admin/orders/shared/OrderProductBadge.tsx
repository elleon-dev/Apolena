"use client";

import React from "react";
import { Frame, Image as ImageIcon, Package } from "lucide-react";
import type { OrderRecord, ProductType } from "@/lib/db-service";
import {
  getOrderProductGroupKeys,
  getOrderProductMeta,
  getOrderProductType,
  isArtisticPortraitProductType,
} from "../types";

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
  const distinctGroups =
    !productType && order ? getOrderProductGroupKeys(order) : [];
  if (distinctGroups.length > 1) {
    return (
      <span
        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-bold tracking-tight shrink-0 bg-purple-50 text-purple-900 border-purple-200 ${className}`}
      >
        <Package className="w-3 h-3 shrink-0" />
        <span>{compact ? "Mixto" : "Multi-producto"}</span>
      </span>
    );
  }

  const resolvedType: ProductType =
    productType || (order ? getOrderProductType(order) : "cuadros_personalizados");
  const isAllArtisticGroup =
    !productType &&
    distinctGroups.length === 1 &&
    distinctGroups[0] === "retratos_artisticos";
  const meta = getOrderProductMeta(
    isAllArtisticGroup ? "cuadros_personalizados" : resolvedType,
  );
  const Icon =
    resolvedType === "fotolienzo"
      ? ImageIcon
      : isArtisticPortraitProductType(resolvedType)
        ? Frame
        : Package;

  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-bold tracking-tight shrink-0 ${meta.badgeClassName} ${className}`}
    >
      <Icon className="w-3 h-3 shrink-0" />
      <span>{compact ? meta.shortLabel : meta.label}</span>
    </span>
  );
}
