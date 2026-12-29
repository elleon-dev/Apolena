import type React from "react";
import type { OrderRecord, ProductType } from "@/lib/db-service";
import { humanizeSlugOrType } from "@/lib/product-registry";

export type OrderPackageItem = NonNullable<
  NonNullable<OrderRecord["packages"]>[number]["items"]
>[number];

export interface ImagePreviewPayload {
  url: string;
  title: string;
  subtitle?: string;
  petInscriptionName?: string | null;
  petInscriptionColor?: "white" | "gold" | "green" | "dark" | null;
}

export interface OrderCardContentProps {
  order: OrderRecord;
  item: OrderPackageItem | undefined;
}

export interface OrderSpecCardProps {
  order: OrderRecord;
  item: OrderPackageItem | undefined;
  downloadingMasterOrderId: string | null;
  copiedDedicationId: string | null;
  onDownloadMasterWithBleed: (
    order: OrderRecord,
    item?: OrderPackageItem,
  ) => void;
  onCopyDedication: (
    text: string,
    key: string,
    e?: React.MouseEvent,
  ) => void;
  onPreviewImage: (payload: ImagePreviewPayload) => void;
}

export interface OrderProductVisualMeta {
  type: ProductType;
  label: string;
  shortLabel: string;
  supplierProductLabel: string;
  badgeClassName: string;
  dotClassName: string;
}

export const ORDER_PRODUCT_META: Record<ProductType, OrderProductVisualMeta> = {
  cuadros_personalizados: {
    type: "cuadros_personalizados",
    label: "Estilos Personalizados",
    shortLabel: "Cuadros",
    supplierProductLabel: "Cuadro Personalizado",
    badgeClassName:
      "bg-amber-50 text-amber-900 border-amber-200/90",
    dotClassName: "bg-terracotta-500",
  },
  fotolienzo: {
    type: "fotolienzo",
    label: "Fotolienzo",
    shortLabel: "Fotolienzo",
    supplierProductLabel: "Fotolienzo Personalizado",
    badgeClassName:
      "bg-[#174B3D]/10 text-[#174B3D] border-[#174B3D]/25",
    dotClassName: "bg-[#174B3D]",
  },
  retrato_lapiz: {
    type: "retrato_lapiz",
    label: "Retrato a Lápiz",
    shortLabel: "Lápiz",
    supplierProductLabel: "Retrato a Lápiz (Grafito 300 DPI)",
    badgeClassName:
      "bg-stone-100 text-stone-800 border-stone-300",
    dotClassName: "bg-stone-700",
  },
  cuadros_duo: {
    type: "cuadros_duo",
    label: "Cuadro Dúo (2 Mascotas)",
    shortLabel: "Dúo",
    supplierProductLabel: "Cuadro Dúo 2 Mascotas (Lienzo 300 DPI)",
    badgeClassName:
      "bg-amber-50 text-amber-900 border-amber-300",
    dotClassName: "bg-amber-600",
  },
};

export const ORIENTATION_LABELS: Record<string, string> = {
  portrait: "Vertical",
  landscape: "Horizontal",
  square: "Cuadrada",
};

export function getAllOrderItems(order: OrderRecord): OrderPackageItem[] {
  return (order.packages || []).flatMap((pkg) => pkg.items || []);
}

export function getItemProductType(
  item: OrderPackageItem | undefined,
): ProductType {
  const raw =
    item?.product_type ||
    (item?.customizations as unknown as Record<string, unknown> | undefined)
      ?.product_type;
  if (typeof raw === "string" && raw.trim().length > 0) {
    const clean = raw.trim().toLowerCase().replace(/-/g, "_");
    if (clean === "retrato_a_lapiz") return "retrato_lapiz";
    return clean;
  }
  return "cuadros_personalizados";
}

export function getOrderProductTypes(order: OrderRecord): ProductType[] {
  const items = getAllOrderItems(order);
  if (items.length === 0) return ["cuadros_personalizados"];
  return Array.from(new Set(items.map((it) => getItemProductType(it))));
}

export interface OrderConsolidationProgress {
  totalItems: number;
  totalUnits: number;
  pendingCount: number;
  manufacturingCount: number;
  readyAtHubCount: number;
  inTransitOrDeliveredCount: number;
  allReadyAtHub: boolean;
  isMultiItem: boolean;
}

export function getOrderConsolidationProgress(
  order: OrderRecord,
): OrderConsolidationProgress {
  const items = getAllOrderItems(order);
  const totalItems = items.length;
  const totalUnits = items.reduce(
    (sum, it) => sum + Math.max(1, Number(it.quantity) || 1),
    0,
  );
  let pendingCount = 0;
  let manufacturingCount = 0;
  let readyAtHubCount = 0;
  let inTransitOrDeliveredCount = 0;

  for (const it of items) {
    const st = it.status || order.status || "pending";
    if (st === "ready_at_hub") readyAtHubCount++;
    else if (st === "manufacturing") manufacturingCount++;
    else if (st === "in_transit" || st === "delivered" || st === "completed")
      inTransitOrDeliveredCount++;
    else pendingCount++;
  }

  return {
    totalItems,
    totalUnits,
    pendingCount,
    manufacturingCount,
    readyAtHubCount,
    inTransitOrDeliveredCount,
    allReadyAtHub: totalItems > 0 && readyAtHubCount === totalItems,
    isMultiItem: totalItems > 1 || totalUnits > 1,
  };
}

export const ORDER_ITEM_STATUS_META: Record<
  string,
  { label: string; shortLabel: string; badgeClass: string }
> = {
  pending: {
    label: "Pendiente de taller",
    shortLabel: "Pendiente",
    badgeClass: "bg-amber-50 text-amber-900 border-amber-200",
  },
  manufacturing: {
    label: "En fabricación (Taller)",
    shortLabel: "En taller",
    badgeClass: "bg-orange-50 text-orange-900 border-orange-200",
  },
  ready_at_hub: {
    label: "Listo en oficina Apolena",
    shortLabel: "En oficina Apolena",
    badgeClass: "bg-emerald-50 text-emerald-800 border-emerald-200",
  },
  in_transit: {
    label: "En camino (Envío consolidado)",
    shortLabel: "En camino",
    badgeClass: "bg-sky-50 text-sky-800 border-sky-200",
  },
  delivered: {
    label: "Entregado",
    shortLabel: "Entregado",
    badgeClass: "bg-sage-100 text-sage-800 border-sage-200",
  },
  completed: {
    label: "Entregado",
    shortLabel: "Entregado",
    badgeClass: "bg-sage-100 text-sage-800 border-sage-200",
  },
  cancelled: {
    label: "Cancelado / Anulado",
    shortLabel: "Cancelado",
    badgeClass: "bg-rose-50 text-rose-700 border-rose-200",
  },
};

export function getOrderItemStatusMeta(status?: string | null) {
  return (
    ORDER_ITEM_STATUS_META[status || "pending"] ||
    ORDER_ITEM_STATUS_META.pending
  );
}

/**
 * Resuelve el product_type oficial de una orden a partir del primer item
 * (columna indexada order_items.product_type con fallback seguro a customizations).
 */
export function getOrderProductType(order: OrderRecord): ProductType {
  return getItemProductType(order.packages?.[0]?.items?.[0]);
}

export function getOrderItemOrientationLabel(
  item: OrderPackageItem | undefined,
): string | null {
  const raw = (
    item?.customizations as unknown as Record<string, unknown> | undefined
  )?.orientation as string | undefined;
  if (!raw) return null;
  return ORIENTATION_LABELS[raw] || raw;
}

export function getOrderItemSourceDimensions(
  item: OrderPackageItem | undefined,
): { width: number; height: number } | null {
  const custom = item?.customizations as unknown as
    | Record<string, unknown>
    | undefined;
  if (!custom) return null;
  const dims = (custom.source_dimensions || custom.photo_dimensions) as
    | { width?: number; height?: number }
    | undefined;
  const width = dims?.width ?? (custom.photo_width as number | undefined);
  const height = dims?.height ?? (custom.photo_height as number | undefined);
  if (typeof width === "number" && typeof height === "number" && width > 0 && height > 0) {
    return { width, height };
  }
  return null;
}

export function getOrderProductMeta(orderOrType: OrderRecord | ProductType): OrderProductVisualMeta {
  const productType: ProductType =
    typeof orderOrType === "string"
      ? orderOrType
      : getOrderProductType(orderOrType);
  if (ORDER_PRODUCT_META[productType]) {
    return ORDER_PRODUCT_META[productType];
  }
  const label = humanizeSlugOrType(productType);
  return {
    type: productType,
    label,
    shortLabel: label,
    supplierProductLabel: label,
    badgeClassName: "bg-sky-50 text-sky-900 border-sky-200",
    dotClassName: "bg-sky-600",
  };
}
