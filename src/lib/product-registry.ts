/**
 * Registro central de Familias de Producto y Capacidades (Arquitectura Multi-Categoría Apolena).
 *
 * Principio arquitectónico (estilo Frame & Tail):
 * - Los productos pertenecen a una **Familia (`category`)**: `wall_art`, `drinkware`, `home_decor`,
 *   `apparel`, `accessories`, `digital`.
 * - **Solo los productos de la misma familia** comparten opciones/componentes especializados:
 *     - `wall_art` (`variant_schema = "wall_art_canvas"`): comparte `catalog_sizes` (300 DPI),
 *       `catalog_frames`, `catalog_finishes` y los componentes `src/components/canvas/*`.
 *     - Futuras familias (`drinkware` = tazas, `home_decor` = almohadas/mantas, `apparel` = polos,
 *       `accessories` = tote bags/fundas) usan `variant_schema = "option_groups"` con sus propios
 *       grupos de variantes aislados (`product_option_groups` / `product_option_values`) y sus
 *       propios componentes UI dedicados — NUNCA heredan marcos ni medidas 300 DPI de cuadros.
 * - Los diseños artísticos (`character_templates`) están desacoplados del producto físico mediante
 *   `compatible_categories`, permitiendo imprimir un mismo retrato sobre distintos soportes.
 */

export type ProductFamilyId =
  | "wall_art"
  | "drinkware"
  | "home_decor"
  | "apparel"
  | "accessories"
  | "digital"
  | (string & {});

export type ProductVariantSchema =
  | "wall_art_canvas"
  | "option_groups"
  | "fixed";

export type ProductCreationMode =
  | "ai_templates"
  | "ai_direct"
  | "photo_direct"
  | "artwork_reuse";

export type ProductFulfillmentType =
  | "physical_wall_art"
  | "physical_merch"
  | "digital_only";

export interface ProductFamilyMeta {
  id: ProductFamilyId;
  label: string;
  shortLabel: string;
  description: string;
  defaultVariantSchema: ProductVariantSchema;
  defaultFulfillmentType: ProductFulfillmentType;
  /** Solo `wall_art` comparte componentes de lienzo/bastidor/marcos 300 DPI */
  sharesCanvasComponents: boolean;
  /** Solo `wall_art` genera archivo maestro con remangado +5 cm en espejo */
  supportsPrintBleedExport: boolean;
  /** `false` en productos digitales (delivery = S/ 0 sin dirección física) */
  requiresShippingAddress: boolean;
  badgeClassName: string;
  dotClassName: string;
  exampleOptionGroups: Array<{
    name: string;
    uiStyle: "pills" | "swatches" | "cards" | "select";
    examples: string[];
  }>;
}

export const PRODUCT_FAMILY_REGISTRY: Record<string, ProductFamilyMeta> = {
  wall_art: {
    id: "wall_art",
    label: "Cuadros y Lienzos",
    shortLabel: "Cuadros",
    description:
      "Cuadros en lienzo algodón 300 DPI sobre bastidor 3D y marcos de galería. Comparten medidas, marcos y acabados.",
    defaultVariantSchema: "wall_art_canvas",
    defaultFulfillmentType: "physical_wall_art",
    sharesCanvasComponents: true,
    supportsPrintBleedExport: true,
    requiresShippingAddress: true,
    badgeClassName: "bg-amber-50 text-amber-900 border-amber-200/90",
    dotClassName: "bg-terracotta-500",
    exampleOptionGroups: [],
  },
  drinkware: {
    id: "drinkware",
    label: "Tazas y Termos",
    shortLabel: "Tazas",
    description:
      "Tazas cerámicas, mágicas y termos personalizados con variantes propias de capacidad, acabado y color interior.",
    defaultVariantSchema: "option_groups",
    defaultFulfillmentType: "physical_merch",
    sharesCanvasComponents: false,
    supportsPrintBleedExport: false,
    requiresShippingAddress: true,
    badgeClassName: "bg-sky-50 text-sky-900 border-sky-200",
    dotClassName: "bg-sky-600",
    exampleOptionGroups: [
      { name: "Capacidad", uiStyle: "pills", examples: ["11 oz", "15 oz"] },
      {
        name: "Color de asa e interior",
        uiStyle: "swatches",
        examples: ["Blanco", "Negro", "Verde Bosque"],
      },
      {
        name: "Presentación",
        uiStyle: "cards",
        examples: ["Caja estándar", "Caja de regalo"],
      },
    ],
  },
  home_decor: {
    id: "home_decor",
    label: "Almohadas y Hogar",
    shortLabel: "Hogar",
    description:
      "Almohadas, cojines y mantas personalizadas con variantes propias de formato, tela y relleno.",
    defaultVariantSchema: "option_groups",
    defaultFulfillmentType: "physical_merch",
    sharesCanvasComponents: false,
    supportsPrintBleedExport: false,
    requiresShippingAddress: true,
    badgeClassName: "bg-emerald-50 text-emerald-900 border-emerald-200",
    dotClassName: "bg-emerald-600",
    exampleOptionGroups: [
      {
        name: "Medida de almohada",
        uiStyle: "pills",
        examples: ["35 × 35 cm", "45 × 45 cm", "Silueta troquelada"],
      },
      {
        name: "Impresión",
        uiStyle: "cards",
        examples: ["Una cara", "Doble cara"],
      },
    ],
  },
  apparel: {
    id: "apparel",
    label: "Polos y Ropa",
    shortLabel: "Polos",
    description:
      "Polos, poleras y hoodies personalizados con variantes independientes de talla, color de prenda y corte.",
    defaultVariantSchema: "option_groups",
    defaultFulfillmentType: "physical_merch",
    sharesCanvasComponents: false,
    supportsPrintBleedExport: false,
    requiresShippingAddress: true,
    badgeClassName: "bg-violet-50 text-violet-900 border-violet-200",
    dotClassName: "bg-violet-600",
    exampleOptionGroups: [
      { name: "Talla", uiStyle: "pills", examples: ["S", "M", "L", "XL"] },
      {
        name: "Color de prenda",
        uiStyle: "swatches",
        examples: ["Blanco", "Negro", "Beige Arena", "Verde Oscuro"],
      },
      {
        name: "Corte",
        uiStyle: "pills",
        examples: ["Clásico Unisex", "Oversize"],
      },
    ],
  },
  accessories: {
    id: "accessories",
    label: "Accesorios y Tote Bags",
    shortLabel: "Accesorios",
    description:
      "Tote bags, fundas, llaveros y placas personalizadas con variantes específicas por accesorio.",
    defaultVariantSchema: "option_groups",
    defaultFulfillmentType: "physical_merch",
    sharesCanvasComponents: false,
    supportsPrintBleedExport: false,
    requiresShippingAddress: true,
    badgeClassName: "bg-rose-50 text-rose-900 border-rose-200",
    dotClassName: "bg-rose-500",
    exampleOptionGroups: [
      {
        name: "Color / Material",
        uiStyle: "swatches",
        examples: ["Crudo Algodón", "Negro"],
      },
    ],
  },
  digital: {
    id: "digital",
    label: "Arte Digital HD",
    shortLabel: "Digital",
    description:
      "Descargas digitales en alta resolución sin envío físico ni costo de delivery.",
    defaultVariantSchema: "fixed",
    defaultFulfillmentType: "digital_only",
    sharesCanvasComponents: false,
    supportsPrintBleedExport: false,
    requiresShippingAddress: false,
    badgeClassName: "bg-indigo-50 text-indigo-900 border-indigo-200",
    dotClassName: "bg-indigo-500",
    exampleOptionGroups: [],
  },
};

export interface KnownProductSpec {
  slug: string;
  productType: string;
  category: ProductFamilyId;
  variantSchema: ProductVariantSchema;
  creationMode: ProductCreationMode;
  fulfillmentType: ProductFulfillmentType;
  shortLabel: string;
  route: string;
  defaultPriceDeltaPen: number;
  supportsTemplates: boolean;
  subjectSlots: number;
  badgeClassName: string;
  dotClassName: string;
}

export const KNOWN_PRODUCT_SPECS: Record<string, KnownProductSpec> = {
  "cuadros-personalizados": {
    slug: "cuadros-personalizados",
    productType: "cuadros_personalizados",
    category: "wall_art",
    variantSchema: "wall_art_canvas",
    creationMode: "ai_templates",
    fulfillmentType: "physical_wall_art",
    shortLabel: "Estilos 1 Mascota",
    route: "/products/cuadros-personalizados",
    defaultPriceDeltaPen: 0,
    supportsTemplates: true,
    subjectSlots: 1,
    badgeClassName: "bg-amber-50 text-amber-900 border-amber-200/90",
    dotClassName: "bg-terracotta-500",
  },
  "cuadros-duo": {
    slug: "cuadros-duo",
    productType: "cuadros_duo",
    category: "wall_art",
    variantSchema: "wall_art_canvas",
    creationMode: "ai_templates",
    fulfillmentType: "physical_wall_art",
    shortLabel: "2 Mascotas (Dúo)",
    route: "/products/cuadros-duo",
    defaultPriceDeltaPen: 30,
    supportsTemplates: true,
    subjectSlots: 2,
    badgeClassName: "bg-amber-50 text-amber-900 border-amber-300",
    dotClassName: "bg-amber-600",
  },
  "retrato-a-lapiz": {
    slug: "retrato-a-lapiz",
    productType: "retrato_lapiz",
    category: "wall_art",
    variantSchema: "wall_art_canvas",
    creationMode: "ai_direct",
    fulfillmentType: "physical_wall_art",
    shortLabel: "Retrato a Lápiz",
    route: "/products/retrato-a-lapiz",
    defaultPriceDeltaPen: 0,
    supportsTemplates: false,
    subjectSlots: 1,
    badgeClassName: "bg-stone-100 text-stone-800 border-stone-300",
    dotClassName: "bg-stone-700",
  },
  fotolienzo: {
    slug: "fotolienzo",
    productType: "fotolienzo",
    category: "wall_art",
    variantSchema: "wall_art_canvas",
    creationMode: "photo_direct",
    fulfillmentType: "physical_wall_art",
    shortLabel: "Fotolienzo",
    route: "/products/fotolienzo",
    defaultPriceDeltaPen: -30,
    supportsTemplates: false,
    subjectSlots: 1,
    badgeClassName: "bg-[#174B3D]/10 text-[#174B3D] border-[#174B3D]/25",
    dotClassName: "bg-[#174B3D]",
  },
};

export function getProductFamilyMeta(
  category?: string | null,
): ProductFamilyMeta {
  const key = String(category || "wall_art")
    .trim()
    .toLowerCase();
  if (PRODUCT_FAMILY_REGISTRY[key]) {
    return PRODUCT_FAMILY_REGISTRY[key];
  }
  return {
    id: key || "accessories",
    label: humanizeSlugOrType(key || "Otros Productos"),
    shortLabel: humanizeSlugOrType(key || "Otros"),
    description: "Categoría personalizada con grupos de variantes propios.",
    defaultVariantSchema: "option_groups",
    defaultFulfillmentType: "physical_merch",
    sharesCanvasComponents: false,
    supportsPrintBleedExport: false,
    requiresShippingAddress: true,
    badgeClassName: "bg-stone-100 text-stone-800 border-stone-300",
    dotClassName: "bg-stone-500",
    exampleOptionGroups: [],
  };
}

export function normalizeVariantSchema(
  raw?: string | null,
  category?: string | null,
): ProductVariantSchema {
  const val = String(raw || "")
    .trim()
    .toLowerCase();
  if (val === "wall_art_canvas" || val === "option_groups" || val === "fixed") {
    return val;
  }
  return getProductFamilyMeta(category).defaultVariantSchema;
}

export function normalizeCreationMode(
  raw?: string | null,
  slug?: string | null,
): ProductCreationMode {
  const val = String(raw || "")
    .trim()
    .toLowerCase();
  if (
    val === "ai_templates" ||
    val === "ai_direct" ||
    val === "photo_direct" ||
    val === "artwork_reuse"
  ) {
    return val;
  }
  const known = slug ? KNOWN_PRODUCT_SPECS[slug.trim().toLowerCase()] : undefined;
  if (known) return known.creationMode;
  return "artwork_reuse";
}

export function normalizeFulfillmentType(
  raw?: string | null,
  category?: string | null,
): ProductFulfillmentType {
  const val = String(raw || "")
    .trim()
    .toLowerCase();
  if (
    val === "physical_wall_art" ||
    val === "physical_merch" ||
    val === "digital_only"
  ) {
    return val;
  }
  return getProductFamilyMeta(category).defaultFulfillmentType;
}

/**
 * Determina si un producto pertenece a la familia de cuadros/lienzos 300 DPI
 * (los ÚNICOS que deben compartir `catalog_sizes`, `catalog_frames` y `catalog_finishes`).
 */
export function isWallArtCanvasProduct(input?: {
  category?: string | null;
  variant_schema?: string | null;
  slug?: string | null;
}): boolean {
  if (!input) return true;
  if (input.variant_schema) {
    return input.variant_schema === "wall_art_canvas";
  }
  if (input.category) {
    return input.category === "wall_art";
  }
  const normSlug = String(input.slug || "")
    .trim()
    .toLowerCase();
  if (normSlug === "personalized-wall-art") return true;
  const known = normSlug ? KNOWN_PRODUCT_SPECS[normSlug] : undefined;
  return known ? known.variantSchema === "wall_art_canvas" : false;
}

export function resolveProductRoute(input?: {
  slug?: string | null;
  product_type?: string | null;
}): string {
  const slug = String(input?.slug || "")
    .trim()
    .toLowerCase();
  if (slug && KNOWN_PRODUCT_SPECS[slug]) {
    return KNOWN_PRODUCT_SPECS[slug].route;
  }
  const type = String(input?.product_type || "")
    .trim()
    .toLowerCase();
  const byType = Object.values(KNOWN_PRODUCT_SPECS).find(
    (s) => s.productType === type,
  );
  if (byType) return byType.route;
  if (slug) return `/products/${slug}`;
  return "/products";
}

export function humanizeSlugOrType(raw?: string | null): string {
  const clean = String(raw || "").trim();
  if (!clean) return "Producto";
  return clean
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

export function listAllProductFamilies(): ProductFamilyMeta[] {
  return Object.values(PRODUCT_FAMILY_REGISTRY);
}
