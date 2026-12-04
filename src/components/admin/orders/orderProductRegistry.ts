import type React from "react";
import type { OrderRecord, ProductType } from "@/lib/db-service";
import {
  getOrderProductMeta,
  getOrderProductType,
  ORIENTATION_LABELS,
  type OrderCardContentProps,
  type OrderPackageItem,
  type OrderProductVisualMeta,
  type OrderSpecCardProps,
} from "./types";
import { CuadroOrderCardContent } from "./products/cuadros-personalizados/CuadroOrderCardContent";
import { CuadroOrderSpecCard } from "./products/cuadros-personalizados/CuadroOrderSpecCard";
import { FotolienzoOrderCardContent } from "./products/fotolienzo/FotolienzoOrderCardContent";
import { FotolienzoOrderSpecCard } from "./products/fotolienzo/FotolienzoOrderSpecCard";

export interface OrderProductRegistryEntry {
  meta: OrderProductVisualMeta;
  CardContent: React.ComponentType<OrderCardContentProps>;
  SpecCard: React.ComponentType<OrderSpecCardProps>;
  /**
   * Construye las líneas específicas del producto para la ficha técnica del correo al proveedor.
   */
  buildSupplierHeaderLines: (item: OrderPackageItem | undefined) => string[];
}

export const ORDER_PRODUCT_REGISTRY: Record<
  ProductType,
  OrderProductRegistryEntry
> = {
  cuadros_personalizados: {
    meta: getOrderProductMeta("cuadros_personalizados"),
    CardContent: CuadroOrderCardContent,
    SpecCard: CuadroOrderSpecCard,
    buildSupplierHeaderLines: (item) => [
      `• Producto: Cuadro Personalizado IA`,
      `• Temática / Personaje: ${item?.customizations?.theme_name || "Personalizado"}`,
      `• Mascotas en retrato: ${item?.customizations?.pet_count || 1}`,
    ],
  },
  fotolienzo: {
    meta: getOrderProductMeta("fotolienzo"),
    CardContent: FotolienzoOrderCardContent,
    SpecCard: FotolienzoOrderSpecCard,
    buildSupplierHeaderLines: (item) => {
      const custom = item?.customizations as Record<string, unknown> | undefined;
      const rawOrientation = custom?.orientation as string | undefined;
      const orientationLabel = rawOrientation
        ? ORIENTATION_LABELS[rawOrientation] || rawOrientation
        : "Automática";
      const lines = [
        `• Producto: Fotolienzo Personalizado (Foto directa HD)`,
        `• Orientación: ${orientationLabel}`,
      ];
      const photoDims = custom?.photo_dimensions as
        | { width?: number; height?: number }
        | undefined;
      if (photoDims?.width && photoDims?.height) {
        lines.push(
          `• Resolución original: ${photoDims.width} × ${photoDims.height} px`,
        );
      }
      return lines;
    },
  },
};

export function resolveOrderProductEntry(
  orderOrType: OrderRecord | ProductType,
): OrderProductRegistryEntry {
  const productType: ProductType =
    typeof orderOrType === "string"
      ? orderOrType
      : getOrderProductType(orderOrType);
  return (
    ORDER_PRODUCT_REGISTRY[productType] ||
    ORDER_PRODUCT_REGISTRY.cuadros_personalizados
  );
}
