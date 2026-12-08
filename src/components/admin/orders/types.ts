import type React from "react";
import type { OrderRecord, ProductType } from "@/lib/db-service";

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
  onDownloadMasterWithBleed: (order: OrderRecord) => void;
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
    shortLabel: "Cuadros IA",
    supplierProductLabel: "Cuadro Personalizado IA",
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
};

export const ORIENTATION_LABELS: Record<string, string> = {
  portrait: "Vertical",
  landscape: "Horizontal",
  square: "Cuadrada",
};

/**
 * Resuelve el product_type oficial de una orden a partir del primer item
 * (columna indexada order_items.product_type con fallback seguro a customizations).
 */
export function getOrderProductType(order: OrderRecord): ProductType {
  const item = order.packages?.[0]?.items?.[0];
  const raw =
    item?.product_type ||
    (item?.customizations as unknown as Record<string, unknown> | undefined)
      ?.product_type;
  if (raw === "fotolienzo") return "fotolienzo";
  return "cuadros_personalizados";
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
  return (
    ORDER_PRODUCT_META[productType] ||
    ORDER_PRODUCT_META.cuadros_personalizados
  );
}
