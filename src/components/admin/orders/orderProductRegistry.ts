import type React from "react";
import type { OrderRecord, ProductType } from "@/lib/db-service";
import {
  getOrderItemOrientationLabel,
  getOrderItemSourceDimensions,
  getOrderProductMeta,
  getOrderProductType,
  type OrderCardContentProps,
  type OrderPackageItem,
  type OrderProductVisualMeta,
  type OrderSpecCardProps,
} from "./types";
import { CuadroOrderCardContent } from "./products/cuadros-personalizados/CuadroOrderCardContent";
import { CuadroOrderSpecCard } from "./products/cuadros-personalizados/CuadroOrderSpecCard";
import { FotolienzoOrderCardContent } from "./products/fotolienzo/FotolienzoOrderCardContent";
import { FotolienzoOrderSpecCard } from "./products/fotolienzo/FotolienzoOrderSpecCard";
import { GenericMerchOrderCardContent } from "./products/generic/GenericMerchOrderCardContent";
import { GenericMerchOrderSpecCard } from "./products/generic/GenericMerchOrderSpecCard";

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
      `• Producto: Cuadro Personalizado`,
      `• Temática / Personaje: ${item?.customizations?.theme_name || "Personalizado"}`,
      `• Mascotas en retrato: ${item?.customizations?.pet_count || 1}`,
    ],
  },
  fotolienzo: {
    meta: getOrderProductMeta("fotolienzo"),
    CardContent: FotolienzoOrderCardContent,
    SpecCard: FotolienzoOrderSpecCard,
    buildSupplierHeaderLines: (item) => {
      const orientationLabel =
        getOrderItemOrientationLabel(item) || "Automática";
      const lines = [
        `• Producto: Fotolienzo Personalizado (Foto directa HD)`,
        `• Orientación: ${orientationLabel}`,
      ];
      const sourceDims = getOrderItemSourceDimensions(item);
      if (sourceDims) {
        lines.push(
          `• Resolución original: ${sourceDims.width} × ${sourceDims.height} px`,
        );
      }
      return lines;
    },
  },
  retrato_lapiz: {
    meta: getOrderProductMeta("retrato_lapiz"),
    CardContent: CuadroOrderCardContent,
    SpecCard: CuadroOrderSpecCard,
    buildSupplierHeaderLines: (item) => {
      const lines = [
        `• Producto: Retrato a Lápiz (Dibujo Grafito 300 DPI)`,
        `• Mascotas en retrato: ${item?.customizations?.pet_count || 1}`,
      ];
      const quote = (item?.customizations as any)?.dedication_quote;
      if (typeof quote === "string" && quote.trim()) {
        lines.push(`• Dedicatoria en lienzo: ${quote.trim()}`);
      }
      return lines;
    },
  },
  cuadros_duo: {
    meta: getOrderProductMeta("cuadros_duo"),
    CardContent: CuadroOrderCardContent,
    SpecCard: CuadroOrderSpecCard,
    buildSupplierHeaderLines: (item) => {
      const themeName = item?.customizations?.theme_name || "Estilo Dúo";
      return [
        `• Producto: Cuadro Dúo (2 Mascotas · ${themeName})`,
        `• Mascotas en retrato: 2`,
      ];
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
  if (ORDER_PRODUCT_REGISTRY[productType]) {
    return ORDER_PRODUCT_REGISTRY[productType];
  }
  const dynamicMeta = getOrderProductMeta(productType);
  return {
    meta: dynamicMeta,
    CardContent: GenericMerchOrderCardContent,
    SpecCard: GenericMerchOrderSpecCard,
    buildSupplierHeaderLines: (item) => {
      const custom = item?.customizations as Record<string, any> | undefined;
      const lines = [`• Producto: ${dynamicMeta.supplierProductLabel}`];
      if (custom?.theme_name) {
        lines.push(`• Diseño / Arte: ${custom.theme_name}`);
      }
      if (Array.isArray(custom?.selected_options)) {
        for (const opt of custom.selected_options) {
          if (opt?.value_label) {
            lines.push(
              `• ${opt.group_name || "Opción"}: ${opt.value_label}`,
            );
          }
        }
      }
      return lines;
    },
  };
}
