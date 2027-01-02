import fs from "fs";
import path from "path";
import { Prisma } from "@prisma/client";
import { prisma, isDatabaseConfigured } from "@/lib/prisma";
import {
  getSessionUser,
  hashPassword,
  resolveUserRole,
  SessionUser,
  SUPER_ADMIN_EMAIL,
  UserRole,
} from "@/lib/auth";
import { PRINT_PRESETS, FRAME_OPTIONS } from "@/lib/print-export";
import {
  normalizeProductPricingDiscount,
  resolveBestDiscountOrder,
  type ProductPricingDiscount,
} from "@/lib/pricing-discounts";
import { FAMOUS_CHARACTERS, FamousCharacter } from "@/data/characters";
import {
  DEFAULT_DUO_CHARACTERS,
  DEFAULT_DUO_WALL_ART_PRODUCT_ID,
  DUO_WALL_ART_PRODUCT_SLUG,
  DUO_WALL_ART_PRODUCT_TYPE,
  isDuoCharacterId,
} from "./duo-wall-art";
import {
  PENCIL_PORTRAIT_TEMPLATE_ID,
  PENCIL_PORTRAIT_VIRTUAL_CHARACTER,
} from "./pencil-portrait";
import {
  inferCharacterCategory,
  resolveCatalogCategories,
} from "@/lib/character-categories";
import { getCharacterShowcaseMap } from "@/lib/character-showcase";
import {
  invalidateTemplateVisualSpecCache,
  isStructuredVisualSpec,
} from "@/lib/template-visual-spec";
import {
  parseTemplateManifest,
  TEMPLATE_MANIFEST_VERSION,
} from "@/lib/ai-engine/manifest-schema";
import { invalidateTemplateManifestCache } from "@/lib/ai-engine/manifest-extractor";
import {
  resolveTemplateMeta,
  subjectModeUsesDualSlots,
} from "@/lib/studio-templates";
import {
  MAX_CHARACTER_VARIANTS,
  ensureAtLeastOneVariant,
  parseCharacterVariantUrls,
  serializeCharacterVariantUrls,
} from "@/lib/character-variants";
import { dispatchEmailWithResend } from "@/lib/email-service";
import { resolveAppUrl } from "@/lib/app-url";
import { broadcastAdminOrderEvent } from "@/lib/realtime-broadcast";
import {
  externalizeBase64Image,
  isolateOrderAsset,
  stripHeavyFieldsForEmailData,
} from "@/lib/image-storage";
import {
  incrementCouponUsage,
  validateCouponCode,
  type CouponValidationResult,
} from "@/lib/coupons";
import {
  getCharacterEngagementStats,
  getCharacterManualOrder,
  saveCharacterManualOrder,
  sortCharactersByPriority,
} from "@/lib/character-engagement";
import {
  isWallArtCanvasProduct,
  normalizeCreationMode,
  normalizeFulfillmentType,
  normalizeVariantSchema,
  type ProductCreationMode,
  type ProductFulfillmentType,
  type ProductVariantSchema,
} from "@/lib/product-registry";
import {
  resolveEffectivePricingDiscountForProduct,
  type CampaignTargetScope,
  type PromotionalCampaignRecord,
} from "@/lib/promotional-campaigns";

export type OrderStatus =
  | "pending"
  | "manufacturing"
  | "in_transit"
  | "delivered"
  | "completed"
  | "cancelled";

export type PaymentStatus =
  "partial_pending" | "partial_paid" | "paid_full" | "refunded";

export type PaymentMethod =
  | "culqi"
  | "paypal"
  | "mercadopago"
  | "pagoefectivo"
  | "stripe"
  | "courtesy"
  | "yape"
  | "plin"
  | "bank_transfer"
  | (string & {});

export type PaymentStage = "advance_50" | "final_50";

export interface ProfileRecord {
  id: string;
  email: string;
  password_hash: string | null;
  name: string | null;
  phone: string | null;
  avatar_url: string | null;
  role: UserRole;
  address: string | null;
  department: string | null;
  province: string | null;
  district: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface ProductFinishOption {
  id: "full-bleed" | "museum-matte";
  name: string;
  description: string;
  priceModifierPen: number;
  isAvailable?: boolean;
}

export interface ProductSizePriceOverride {
  pricePen?: number;
  compareAtPricePen?: number | null;
  isAvailable?: boolean;
}

export interface ProductCustomizationConfig {
  characters?: FamousCharacter[];
  categories?: string[];
  sizes: typeof PRINT_PRESETS;
  frames: typeof FRAME_OPTIONS;
  finishes: ProductFinishOption[];
  pricingDiscount?: ProductPricingDiscount | null;
  priceDeltaPen?: number;
  sizePriceOverrides?: Record<string, ProductSizePriceOverride>;
}

export type ProductType =
  | "cuadros_personalizados"
  | "cuadros_duo"
  | "fotolienzo"
  | "retrato_lapiz"
  | (string & {});

export function resolveProductType(input?: {
  productType?: string | null;
  slug?: string | null;
  themeId?: string | null;
}): ProductType {
  const candidates = [input?.productType, input?.slug, input?.themeId];
  for (const raw of candidates) {
    if (!raw || typeof raw !== "string") continue;
    const norm = raw.trim().toLowerCase().replace(/-/g, "_");
    if (norm === "fotolienzo") return "fotolienzo";
    if (norm === "retrato_lapiz" || norm === "retrato_a_lapiz") {
      return "retrato_lapiz";
    }
    if (norm === "cuadros_duo" || norm === "estilos_duo" || norm.startsWith("duo_")) {
      return "cuadros_duo";
    }
    if (norm === "cuadros_personalizados" || norm === "personalized_wall_art") {
      return "cuadros_personalizados";
    }
    if (input?.productType && raw === input.productType && norm) {
      return norm;
    }
  }
  return "cuadros_personalizados";
}

export interface ProductOptionValueRecord {
  id: string;
  group_id: string;
  label: string;
  description: string | null;
  sku_code: string | null;
  price_modifier_pen: number;
  compare_at_modifier_pen: number | null;
  color_hex: string | null;
  image_url: string | null;
  metadata: Record<string, any>;
  is_available: boolean;
  position: number;
}

export interface ProductOptionGroupRecord {
  id: string;
  name: string;
  product_category: string;
  selection_type: "single" | "multiple";
  ui_style: "pills" | "swatches" | "cards" | "select";
  is_required: boolean;
  position: number;
  is_active: boolean;
  values: ProductOptionValueRecord[];
}

export interface CatalogCategoryRecord {
  id: string;
  name: string;
  description: string | null;
  cover_image_url: string | null;
  show_on_home: boolean;
  position: number;
  is_active: boolean;
}

export interface ProductRecord {
  id: string;
  title: string;
  slug: string;
  description: string | null;
  category: string;
  product_type: ProductType;
  variant_schema?: ProductVariantSchema;
  creation_mode?: ProductCreationMode;
  fulfillment_type?: ProductFulfillmentType;
  base_price: number;
  status: "active" | "inactive" | "archived";
  stock: number;
  specifications: Record<string, any>;
  customization_config: ProductCustomizationConfig;
  option_groups?: ProductOptionGroupRecord[];
  images: Array<{
    id: string;
    product_id: string;
    url: string;
    alt_text: string | null;
    position: number;
  }>;
  created_at: string;
  updated_at: string;
}

export interface OrderItemCustomizations {
  product_type?: ProductType;
  orientation?: "portrait" | "landscape" | "square";
  source_dimensions?: { width: number; height: number } | null;
  crop_position?: { x: number; y: number } | null;
  theme_id: string;
  theme_name: string;
  size_id: string;
  size_label: string;
  cm_dimensions: string;
  dpi: number;
  finish_mode: "full-bleed" | "museum-matte";
  finish_label: string;
  frame_id: string;
  frame_name: string;
  frame_price_pen: number;
  catalog_discount_label?: string | null;
  catalog_discount_pen?: number;
  replaced_catalog_discount_label?: string | null;
  replaced_catalog_discount_pen?: number;
  original_size_price_pen?: number;
  allow_coupon_stacking?: boolean;
  pet_count: number;
  notes?: string | null;
  selected_variant_id?: string | null;
  master_art_url?: string | null;
  pet_name?: string | null;
  dedication_note?: string | null;
  pet_inscription?: {
    enabled: boolean;
    pet_name: string;
    color?: "white" | "gold" | "green" | "dark";
    style?: string;
  } | null;
  /** Variantes genéricas seleccionadas en productos con `variant_schema = "option_groups"` (tazas, almohadas, polos, etc.) */
  selected_options?: Array<{
    group_id: string;
    group_name: string;
    value_id: string;
    value_label: string;
    price_modifier_pen: number;
  }>;
  delivery_location?: {
    lat: number;
    lng: number;
    label?: string | null;
    google_maps_url?: string;
  } | null;
}

export interface OrderRecord {
  id: string;
  order_code: string;
  tracking_id: string;
  buyer_id: string | null;
  status: OrderStatus;
  payment_status: PaymentStatus;
  payment_method: PaymentMethod;
  subtotal: number;
  shipping_cost: number;
  tax_amount: number;
  total_amount: number;
  advance_amount: number;
  remaining_amount: number;
  notes: string | null;
  manufacturing_started_at: string | null;
  shipped_at: string | null;
  delivered_at: string | null;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
  shipping: {
    id: string;
    order_id: string;
    name: string;
    phone: string;
    email: string | null;
    address: string;
    department: string | null;
    province: string | null;
    district: string | null;
    reference: string | null;
    document_type: string | null;
    document_number: string | null;
    latitude?: number | null;
    longitude?: number | null;
    map_url?: string | null;
  } | null;
  invoice: {
    id: string;
    order_id: string;
    type: "boleta" | "factura";
    doc_type: string | null;
    number: string | null;
    legal_name: string | null;
    tax_address: string | null;
    sunat_status: string | null;
    sunat_pdf_url: string | null;
  } | null;
  packages: Array<{
    id: string;
    order_id: string;
    package_number: number;
    total_packages: number;
    status: OrderStatus;
    courier: string | null;
    tracking_number: string | null;
    tracking_url: string | null;
    carrier_phone: string | null;
    estimated_delivery: string | null;
    destination_address: string | null;
    subtotal: number;
    items: Array<{
      id: string;
      package_id: string;
      product_id: string;
      product_type?: ProductType;
      generation_job_id: string | null;
      quantity: number;
      unit_price: number;
      subtotal: number;
      status: string;
      pet_photo_url: string | null;
      generated_art_url: string | null;
      customizations: OrderItemCustomizations;
    }>;
  }>;
  paymentTransactions: Array<{
    id: string;
    order_id: string;
    payment_stage: PaymentStage;
    payment_method: PaymentMethod;
    status: "pending_verification" | "verified" | "rejected" | "refunded";
    amount: number;
    currency: string;
    operation_number: string | null;
    proof_image_url: string | null;
    payer_name: string | null;
    payer_phone: string | null;
    notes: string | null;
    raw_metadata?: Record<string, unknown> | null;
    verified_by: string | null;
    verified_at: string | null;
    created_at: string;
  }>;
  reviews: Array<{
    id: string;
    product_id: string;
    buyer_id: string;
    order_id: string | null;
    rating: number;
    comment: string | null;
    photo_url: string | null;
    created_at: string;
  }>;
}

export interface EmailQueueRecord {
  id: string;
  to_email: string;
  subject: string;
  template: string;
  data: Record<string, any>;
  cc: string[];
  status: "pending" | "sent" | "failed";
  attempts: number;
  max_attempts: number;
  last_error: string | null;
  created_at: string;
  updated_at: string;
}

export interface PlatformSettingsMap {
  PAYMENT_METHODS_CONFIG: {
    advance_percentage: number;
    yape: {
      enabled: boolean;
      phone: string;
      holder_name: string;
      qr_url: string;
    };
    plin: {
      enabled: boolean;
      phone: string;
      holder_name: string;
      qr_url: string;
    };
    bank_transfer: {
      enabled: boolean;
      bank_name: string;
      account_number: string;
      cci: string;
      holder_name: string;
      ruc: string;
    };
  };
  SHIPPING_RATES_CONFIG: {
    lima_metropolitana_pen: number;
    provincias_pen: number;
    estimated_manufacturing_days: string;
    delivery_lima_days?: string;
    delivery_provincias_days?: string;
  };
  ADMIN_NOTIFICATION_EMAILS: {
    emails: string[];
    whatsapp_support: string;
    supplier_email?: string;
  };
  OPERATIONS_CONFIG?: {
    active_countries: string[];
    unpurchased_job_retention_days: number;
  };
}

interface LocalDbState {
  profiles: ProfileRecord[];
  products: ProductRecord[];
  orders: OrderRecord[];
  platform_settings: PlatformSettingsMap;
  email_queue: EmailQueueRecord[];
}

const LOCAL_DB_PATH = path.join(process.cwd(), ".apolena-dev-db.json");

export const DEFAULT_PLATFORM_SETTINGS: PlatformSettingsMap = {
  PAYMENT_METHODS_CONFIG: {
    advance_percentage: 0.5,
    yape: {
      enabled: true,
      phone: "978 323 984",
      holder_name: "APOLENA STUDIO SAC",
      qr_url: "/samples/cat-suit.jpg",
    },
    plin: {
      enabled: true,
      phone: "978 323 984",
      holder_name: "APOLENA STUDIO SAC",
      qr_url: "/samples/cat-suit.jpg",
    },
    bank_transfer: {
      enabled: true,
      bank_name: "BCP Soles",
      account_number: "191-98451234-0-42",
      cci: "002-191009845123404251",
      holder_name: "APOLENA STUDIO SAC",
      ruc: "20612345678",
    },
  },
  SHIPPING_RATES_CONFIG: {
    lima_metropolitana_pen: 0,
    provincias_pen: 20,
    estimated_manufacturing_days: "3 a 5 días hábiles",
    delivery_lima_days: "3 a 5 días hábiles luego de realizada la compra",
    delivery_provincias_days: "5 a 7 días hábiles luego de realizada la compra",
  },
  ADMIN_NOTIFICATION_EMAILS: {
    emails: ["apolenaperu@gmail.com", "nmoriano26@gmail.com"],
    whatsapp_support: "+51 993 920 853",
    supplier_email: "mariano260996@gmail.com",
  },
  OPERATIONS_CONFIG: {
    active_countries: (process.env.NEXT_PUBLIC_ACTIVE_COUNTRIES || "PE")
      .split(",")
      .map((c) => c.trim().toUpperCase())
      .filter((c) => /^[A-Z]{2}$/.test(c)),
    unpurchased_job_retention_days: Math.max(
      1,
      Number(process.env.UNPURCHASED_JOB_RETENTION_DAYS) || 7,
    ),
  },
};

export const DEFAULT_WALL_ART_PRODUCT: ProductRecord = {
  id: "00000000-0000-4000-8000-000000000101",
  title: "Cuadro Artístico Personalizado para Mascota",
  slug: "cuadros-personalizados",
  description:
    "Retrato de alta definición a 300 DPI fusionando a tu mascota con personajes históricos o temáticas exclusivas, elaborado en lienzo de tela canvas sobre bastidor de madera.",
  category: "wall_art",
  product_type: "cuadros_personalizados",
  base_price: 160,
  status: "active",
  stock: 999,
  specifications: {
    dpi: 300,
    canvas_material: "Lienzo de tela canvas",
    ink: "Pigmentos minerales resistentes UV por 80+ años",
    customizable_frame: true,
  },
  customization_config: {
    characters: FAMOUS_CHARACTERS.map((c) => ({
      ...c,
      isAvailable: c.isAvailable ?? true,
    })),
    sizes: PRINT_PRESETS.map((s) => ({
      ...s,
      isAvailable: s.isAvailable ?? true,
    })),
    frames: FRAME_OPTIONS,
    finishes: [
      {
        id: "full-bleed",
        name: "Lienzo Completo (Full Bleed)",
        description: "La obra cubre de borde a borde todo el cuadro",
        priceModifierPen: 0,
        isAvailable: true,
      },
      {
        id: "museum-matte",
        name: "Con Paspartú de Galería (Museum Matte)",
        description: "Margen blanco museo alrededor de la obra principal",
        priceModifierPen: 0,
        isAvailable: true,
      },
    ],
  },
  images: [
    {
      id: "00000000-0000-4000-8000-000000000201",
      product_id: "00000000-0000-4000-8000-000000000101",
      url: "/samples/cat-suit.jpg",
      alt_text: "Cuadro Personalizado Mascota Ejecutivo",
      position: 0,
    },
    {
      id: "00000000-0000-4000-8000-000000000202",
      product_id: "00000000-0000-4000-8000-000000000101",
      url: "/samples/dog-sample.jpg",
      alt_text: "Muestra Retrato Perro",
      position: 1,
    },
  ],
  created_at: new Date().toISOString(),
  updated_at: new Date().toISOString(),
};

export const DEFAULT_FOTOLIENZO_PRODUCT: ProductRecord = {
  id: "00000000-0000-4000-8000-000000000102",
  title: "Fotolienzo Personalizado de Mascota",
  slug: "fotolienzo",
  description:
    "Tu fotografía favorita impresa en alta definición a 300 DPI sobre lienzo de tela canvas tensado en bastidor de madera, adaptada automáticamente a la orientación de tu foto.",
  category: "wall_art",
  product_type: "fotolienzo",
  base_price: 160,
  status: "active",
  stock: 999,
  specifications: {
    dpi: 300,
    canvas_material: "Lienzo de tela canvas",
    ink: "Pigmentos minerales resistentes UV por 80+ años",
    customizable_frame: true,
    product_type: "fotolienzo",
  },
  customization_config: {
    characters: [],
    sizes: PRINT_PRESETS.map((s) => ({
      ...s,
      isAvailable: s.isAvailable ?? true,
    })),
    frames: FRAME_OPTIONS,
    finishes: [
      {
        id: "full-bleed",
        name: "Lienzo Completo (Full Bleed)",
        description: "Tu fotografía cubre de borde a borde todo el cuadro",
        priceModifierPen: 0,
        isAvailable: true,
      },
    ],
  },
  images: [
    {
      id: "00000000-0000-4000-8000-000000000203",
      product_id: "00000000-0000-4000-8000-000000000102",
      url: "/images/services/fotolienzo.jpg",
      alt_text: "Fotolienzo personalizado de mascota en sala",
      position: 0,
    },
  ],
  created_at: new Date().toISOString(),
  updated_at: new Date().toISOString(),
};

export const DEFAULT_PENCIL_PORTRAIT_PRODUCT: ProductRecord = {
  id: "00000000-0000-4000-8000-000000000103",
  title: "Retrato a Lápiz de Mascota",
  slug: "retrato-a-lapiz",
  description:
    "Dibujo hiperrealista a lápiz grafito y carboncillo fiel a la foto real de tu mascota, con nombre caligráfico y dedicatoria opcional a 300 DPI en lienzo canvas.",
  category: "wall_art",
  product_type: "retrato_lapiz",
  base_price: 160,
  status: "active",
  stock: 999,
  specifications: {
    dpi: 300,
    canvas_material: "Lienzo de tela canvas",
    ink: "Pigmentos minerales resistentes UV por 80+ años",
    customizable_frame: true,
    product_type: "retrato_lapiz",
  },
  customization_config: {
    characters: [],
    sizes: PRINT_PRESETS.map((s) => ({
      ...s,
      isAvailable: s.isAvailable ?? true,
    })),
    frames: FRAME_OPTIONS,
    finishes: [
      {
        id: "full-bleed",
        name: "Lienzo Completo (Full Bleed)",
        description: "Tu retrato a lápiz cubre de borde a borde todo el cuadro",
        priceModifierPen: 0,
        isAvailable: true,
      },
    ],
  },
  images: [
    {
      id: "00000000-0000-4000-8000-000000000204",
      product_id: "00000000-0000-4000-8000-000000000103",
      url: "/images/services/retrato-a-lapiz.webp",
      alt_text: "Retrato a lápiz personalizado de mascota en marco negro",
      position: 0,
    },
  ],
  created_at: new Date().toISOString(),
  updated_at: new Date().toISOString(),
};

export const DEFAULT_DUO_WALL_ART_PRODUCT: ProductRecord = {
  id: DEFAULT_DUO_WALL_ART_PRODUCT_ID,
  title: "Cuadros Dúo (2 Mascotas)",
  slug: DUO_WALL_ART_PRODUCT_SLUG,
  description:
    "Retratos personalizados donde tus 2 mascotas protagonizan juntas una sola obra de arte sobre lienzo canvas 300 DPI. Elige qué mascota va en cada lado.",
  category: "wall_art",
  product_type: DUO_WALL_ART_PRODUCT_TYPE,
  base_price: 190,
  status: "active",
  stock: 999,
  specifications: {
    dpi: 300,
    canvas_material: "Lienzo de tela canvas",
    ink: "Pigmentos minerales resistentes UV por 80+ años",
    customizable_frame: true,
    product_type: DUO_WALL_ART_PRODUCT_TYPE,
    pet_slots: 2,
  },
  customization_config: {
    characters: DEFAULT_DUO_CHARACTERS,
    sizes: PRINT_PRESETS.map((s) => ({
      ...s,
      pricePen: s.pricePen + 30,
      isAvailable: s.isAvailable ?? true,
    })),
    frames: FRAME_OPTIONS,
    finishes: [
      {
        id: "full-bleed",
        name: "Lienzo Completo (Full Bleed)",
        description: "Tu cuadro dúo cubre de borde a borde todo el lienzo",
        priceModifierPen: 0,
        isAvailable: true,
      },
    ],
  },
  images: [
    {
      id: "00000000-0000-4000-8000-000000000205",
      product_id: DEFAULT_DUO_WALL_ART_PRODUCT_ID,
      url: "/images/services/cuadros-duo.webp",
      alt_text: "Cuadro Dúo personalizado de 2 mascotas Dinastía Inca",
      position: 0,
    },
  ],
  created_at: new Date().toISOString(),
  updated_at: new Date().toISOString(),
};

async function createInitialLocalState(): Promise<LocalDbState> {
  const superAdminPasswordHash = await hashPassword("admin123", "apolenasuper");
  const adminPasswordHash = await hashPassword("admin123", "apolenaadmin");
  const userPasswordHash = await hashPassword("cliente123", "apolenauser");
  const now = new Date().toISOString();

  const superAdminProfile: ProfileRecord = {
    id: "00000000-0000-4000-8000-000000000000",
    email: SUPER_ADMIN_EMAIL,
    password_hash: superAdminPasswordHash,
    name: "Noel Moriano (Super Admin)",
    phone: "987654321",
    avatar_url: null,
    role: "super_admin",
    address: "Lima, Perú",
    department: "Lima",
    province: "Lima",
    district: "Miraflores",
    is_active: true,
    created_at: now,
    updated_at: now,
  };

  const adminProfile: ProfileRecord = {
    id: "00000000-0000-4000-8000-000000000001",
    email: "admin@apolena.pe",
    password_hash: adminPasswordHash,
    name: "Administrador Apolena",
    phone: "987654321",
    avatar_url: null,
    role: "admin",
    address: "Av. Primavera 1240, Santiago de Surco",
    department: "Lima",
    province: "Lima",
    district: "Santiago de Surco",
    is_active: true,
    created_at: now,
    updated_at: now,
  };

  const demoUserProfile: ProfileRecord = {
    id: "00000000-0000-4000-8000-000000000002",
    email: "cliente@apolena.pe",
    password_hash: userPasswordHash,
    name: "Valeria Mendoza",
    phone: "999888777",
    avatar_url: null,
    role: "user",
    address: "Calle Los Pinos 450 Dpto 302, Miraflores",
    department: "Lima",
    province: "Lima",
    district: "Miraflores",
    is_active: true,
    created_at: now,
    updated_at: now,
  };

  const sampleOrderId = "00000000-0000-4000-8000-000000000501";
  const samplePackageId = "00000000-0000-4000-8000-000000000601";

  const sampleOrder: OrderRecord = {
    id: sampleOrderId,
    order_code: "ORD-2026-0001",
    tracking_id: "APO-2026-849201",
    buyer_id: demoUserProfile.id,
    status: "manufacturing",
    payment_status: "partial_paid",
    payment_method: "yape",
    subtotal: 215,
    shipping_cost: 15,
    tax_amount: 0,
    total_amount: 230,
    advance_amount: 115,
    remaining_amount: 115,
    notes: "Por favor resaltar el brillo de los ojos de mi gatito.",
    manufacturing_started_at: now,
    shipped_at: null,
    delivered_at: null,
    completed_at: null,
    created_at: now,
    updated_at: now,
    shipping: {
      id: "00000000-0000-4000-8000-000000000701",
      order_id: sampleOrderId,
      name: "Valeria Mendoza",
      phone: "999888777",
      email: "cliente@apolena.pe",
      address: "Calle Los Pinos 450 Dpto 302",
      department: "Lima",
      province: "Lima",
      district: "Miraflores",
      reference: "Frente al Parque Reducto, edificio ladrillo visto",
      document_type: "DNI",
      document_number: "72849102",
    },
    invoice: {
      id: "00000000-0000-4000-8000-000000000801",
      order_id: sampleOrderId,
      type: "boleta",
      doc_type: "DNI",
      number: "72849102",
      legal_name: "Valeria Mendoza",
      tax_address: "Calle Los Pinos 450 Dpto 302, Miraflores",
      sunat_status: "pending",
      sunat_pdf_url: null,
    },
    packages: [
      {
        id: samplePackageId,
        order_id: sampleOrderId,
        package_number: 1,
        total_packages: 1,
        status: "manufacturing",
        courier: "Apolena Express Lima",
        tracking_number: "APO-2026-849201",
        tracking_url: "/track/APO-2026-849201",
        carrier_phone: "987 654 321",
        estimated_delivery: new Date(
          Date.now() + 4 * 24 * 60 * 60 * 1000,
        ).toISOString(),
        destination_address: "Calle Los Pinos 450 Dpto 302, Miraflores, Lima",
        subtotal: 215,
        items: [
          {
            id: "00000000-0000-4000-8000-000000000901",
            package_id: samplePackageId,
            product_id: DEFAULT_WALL_ART_PRODUCT.id,
            generation_job_id: null,
            quantity: 1,
            unit_price: 215,
            subtotal: 215,
            status: "manufacturing",
            pet_photo_url: "/samples/cat-sample.jpg",
            generated_art_url: "/samples/cat-suit.jpg",
            customizations: {
              theme_id: "inca-emperor",
              theme_name: "Sapa Inca del Tahuantinsuyo",
              size_id: "lg-40x50",
              size_label: "Grande (L) · 40 × 50 cm",
              cm_dimensions: "40 × 50 cm",
              dpi: 300,
              finish_mode: "museum-matte",
              finish_label: "Con Paspartú de Galería",
              frame_id: "frame-oak",
              frame_name: "Marco de Madera Roble Natural",
              frame_price_pen: 35,
              pet_count: 1,
              notes: "Con marco de roble natural",
            },
          },
        ],
      },
    ],
    paymentTransactions: [
      {
        id: "00000000-0000-4000-8000-000000000951",
        order_id: sampleOrderId,
        payment_stage: "advance_50",
        payment_method: "yape",
        status: "verified",
        amount: 115,
        currency: "PEN",
        operation_number: "YAPE-492819",
        proof_image_url: null,
        payer_name: "Valeria Mendoza",
        payer_phone: "999888777",
        notes: "Adelanto del 50% validado para iniciar fabricación",
        verified_by: adminProfile.id,
        verified_at: now,
        created_at: now,
      },
    ],
    reviews: [],
  };

  return {
    profiles: [superAdminProfile, adminProfile, demoUserProfile],
    products: [DEFAULT_WALL_ART_PRODUCT, DEFAULT_FOTOLIENZO_PRODUCT],
    orders: [sampleOrder],
    platform_settings: DEFAULT_PLATFORM_SETTINGS,
    email_queue: [],
  };
}

interface InMemoryDbCache {
  localDb?: LocalDbState;
  productsAll?: { data: ProductRecord[]; expiresAt: number };
  productsActive?: { data: ProductRecord[]; expiresAt: number };
  settings?: { data: PlatformSettingsMap; expiresAt: number };
  profilesById?: Map<string, { data: ProfileRecord; expiresAt: number }>;
}

const globalForDbCache = globalThis as unknown as {
  __apolenaDbCache?: InMemoryDbCache;
};

const memCache: InMemoryDbCache =
  globalForDbCache.__apolenaDbCache ?? (globalForDbCache.__apolenaDbCache = {});

const CACHE_TTL_MS = 60 * 1000; // 60 seconds in-memory cache with instant write invalidation

export function invalidateProductsCache(): void {
  memCache.productsAll = undefined;
  memCache.productsActive = undefined;
}

export function invalidateSettingsCache(): void {
  memCache.settings = undefined;
}

export function invalidateProfileCache(profileId?: string): void {
  if (!memCache.profilesById) return;
  if (profileId) {
    memCache.profilesById.delete(profileId);
  } else {
    memCache.profilesById.clear();
  }
}

export async function readLocalDb(): Promise<LocalDbState> {
  if (memCache.localDb) {
    return memCache.localDb;
  }
  try {
    if (fs.existsSync(LOCAL_DB_PATH)) {
      const raw = fs.readFileSync(LOCAL_DB_PATH, "utf-8");
      const parsed = JSON.parse(raw) as LocalDbState;
      if (parsed && Array.isArray(parsed.profiles)) {
        memCache.localDb = parsed;
        return parsed;
      }
    }
  } catch (err) {
    console.warn("Recreating local fallback DB:", err);
  }
  const initial = await createInitialLocalState();
  writeLocalDb(initial);
  return initial;
}

export function writeLocalDb(state: LocalDbState): void {
  memCache.localDb = state;
  setImmediate(() => {
    try {
      fs.writeFileSync(LOCAL_DB_PATH, JSON.stringify(state, null, 2), "utf-8");
    } catch (err) {
      console.error("Error writing local DB:", err);
    }
  });
}

export function generateTrackingId(): string {
  const year = new Date().getFullYear();
  const randomDigits = Math.floor(100000 + Math.random() * 900000);
  return `APO-${year}-${randomDigits}`;
}

export function generateOrderCode(sequence: number): string {
  const year = new Date().getFullYear();
  return `ORD-${year}-${String(sequence).padStart(4, "0")}`;
}

// ═══════════════════════════════════════════════════════════════════════
// PROFILES & AUTHENTICATION REPOSITORY (Prisma + Local Fallback)
// ═══════════════════════════════════════════════════════════════════════

export async function findProfileByEmail(
  email: string,
): Promise<ProfileRecord | null> {
  const cleanEmail = email.trim().toLowerCase();
  if (isDatabaseConfigured()) {
    try {
      const profile = await prisma.profile.findUnique({
        where: { email: cleanEmail },
      });
      if (profile) {
        const resolvedRole = resolveUserRole(profile.email, profile.role);
        if (profile.role !== resolvedRole) {
          await prisma.profile.update({
            where: { id: profile.id },
            data: { role: resolvedRole },
          });
        }
        return {
          ...profile,
          role: resolvedRole,
          created_at: profile.created_at.toISOString(),
          updated_at: profile.updated_at.toISOString(),
        };
      }
    } catch (e) {
      console.warn("Prisma findProfileByEmail fallback:", e);
    }
  }
  const db = await readLocalDb();
  const local =
    db.profiles.find((p) => p.email.toLowerCase() === cleanEmail) || null;
  if (local) {
    local.role = resolveUserRole(local.email, local.role);
  }
  return local;
}

export async function findProfileById(
  id: string,
): Promise<ProfileRecord | null> {
  const now = Date.now();
  if (!memCache.profilesById) {
    memCache.profilesById = new Map();
  }

  if (isDatabaseConfigured()) {
    try {
      const profile = await prisma.profile.findUnique({ where: { id } });
      if (profile) {
        const resolvedRole = resolveUserRole(profile.email, profile.role);
        const record: ProfileRecord = {
          ...profile,
          role: resolvedRole,
          created_at: profile.created_at.toISOString(),
          updated_at: profile.updated_at.toISOString(),
        };
        memCache.profilesById.set(id, {
          data: record,
          expiresAt: now + CACHE_TTL_MS,
        });
        return record;
      }
      return null;
    } catch (e) {
      console.warn("Prisma findProfileById fallback:", e);
    }
  }

  const cached = memCache.profilesById.get(id);
  if (cached && cached.expiresAt > now) {
    return cached.data;
  }

  const db = await readLocalDb();
  const local = db.profiles.find((p) => p.id === id) || null;
  if (local) {
    local.role = resolveUserRole(local.email, local.role);
    memCache.profilesById.set(id, {
      data: local,
      expiresAt: now + CACHE_TTL_MS,
    });
  }
  return local;
}

/**
 * Obtiene el usuario en sesión verificando siempre su rol y estado activo en tiempo real
 * contra la tabla `profiles` de PostgreSQL. Garantiza que cambios de rol (user <-> admin <-> super_admin)
 * tengan efecto inmediato en todas las rutas de servidor sin depender de cookies desactualizadas.
 */
export async function getAuthoritativeSessionUser(
  request?: Request,
): Promise<SessionUser | null> {
  const session = await getSessionUser(request);
  if (!session) return null;

  const profile =
    (await findProfileById(session.id)) ||
    (await findProfileByEmail(session.email));

  if (!profile) return session;
  if (profile.is_active === false) return null;

  return {
    ...session,
    id: profile.id,
    email: profile.email,
    name: profile.name || session.name,
    phone: profile.phone ?? session.phone,
    avatar_url: profile.avatar_url ?? session.avatar_url ?? null,
    role: resolveUserRole(profile.email, profile.role),
  };
}

export async function createProfile(input: {
  email: string;
  passwordHash: string;
  name: string;
  phone?: string;
  role?: UserRole;
}): Promise<ProfileRecord> {
  const cleanEmail = input.email.trim().toLowerCase();
  const role = resolveUserRole(cleanEmail, input.role);

  if (isDatabaseConfigured()) {
    try {
      const created = await prisma.profile.create({
        data: {
          email: cleanEmail,
          password_hash: input.passwordHash,
          name: input.name.trim(),
          phone: input.phone?.trim() || null,
          role,
        },
      });
      return {
        ...created,
        role: resolveUserRole(created.email, created.role),
        created_at: created.created_at.toISOString(),
        updated_at: created.updated_at.toISOString(),
      };
    } catch (e) {
      console.warn("Prisma createProfile fallback:", e);
    }
  }

  const db = await readLocalDb();
  const now = new Date().toISOString();
  const newProfile: ProfileRecord = {
    id: crypto.randomUUID(),
    email: cleanEmail,
    password_hash: input.passwordHash,
    name: input.name.trim(),
    phone: input.phone?.trim() || null,
    avatar_url: null,
    role,
    address: null,
    department: null,
    province: null,
    district: null,
    is_active: true,
    created_at: now,
    updated_at: now,
  };
  db.profiles.push(newProfile);
  writeLocalDb(db);
  return newProfile;
}

export async function upsertOAuthProfile(input: {
  email: string;
  name?: string | null;
  avatarUrl?: string | null;
}): Promise<ProfileRecord> {
  const cleanEmail = input.email.trim().toLowerCase();
  const displayName =
    input.name?.trim() || cleanEmail.split("@")[0] || "Usuario Apolena";
  const avatarUrl = input.avatarUrl?.trim() || null;

  if (isDatabaseConfigured()) {
    try {
      const existing = await prisma.profile.findUnique({
        where: { email: cleanEmail },
      });

      if (existing) {
        const resolvedRole = resolveUserRole(cleanEmail, existing.role);
        const updated = await prisma.profile.update({
          where: { id: existing.id },
          data: {
            role: resolvedRole,
            avatar_url: existing.avatar_url || avatarUrl,
            name: existing.name || displayName,
          },
        });
        const record: ProfileRecord = {
          ...updated,
          role: resolvedRole,
          created_at: updated.created_at.toISOString(),
          updated_at: updated.updated_at.toISOString(),
        };
        invalidateProfileCache(record.id);
        return record;
      }

      const role = resolveUserRole(cleanEmail);
      const created = await prisma.profile.create({
        data: {
          email: cleanEmail,
          name: displayName,
          avatar_url: avatarUrl,
          role,
        },
      });
      const record: ProfileRecord = {
        ...created,
        role: resolveUserRole(created.email, created.role),
        created_at: created.created_at.toISOString(),
        updated_at: created.updated_at.toISOString(),
      };
      invalidateProfileCache(record.id);
      return record;
    } catch (e) {
      console.warn("Prisma upsertOAuthProfile fallback:", e);
    }
  }

  const db = await readLocalDb();
  const existingLocal = db.profiles.find(
    (p) => p.email.toLowerCase() === cleanEmail,
  );
  if (existingLocal) {
    existingLocal.role = resolveUserRole(cleanEmail, existingLocal.role);
    existingLocal.avatar_url = existingLocal.avatar_url || avatarUrl;
    existingLocal.name = existingLocal.name || displayName;
    existingLocal.updated_at = new Date().toISOString();
    writeLocalDb(db);
    return existingLocal;
  }

  const now = new Date().toISOString();
  const newProfile: ProfileRecord = {
    id: crypto.randomUUID(),
    email: cleanEmail,
    password_hash: null,
    name: displayName,
    phone: null,
    avatar_url: avatarUrl,
    role: resolveUserRole(cleanEmail),
    address: null,
    department: null,
    province: null,
    district: null,
    is_active: true,
    created_at: now,
    updated_at: now,
  };
  db.profiles.push(newProfile);
  writeLocalDb(db);
  return newProfile;
}

export async function getAllProfiles(): Promise<ProfileRecord[]> {
  if (isDatabaseConfigured()) {
    try {
      const rows = await prisma.profile.findMany({
        orderBy: { created_at: "desc" },
      });
      return rows.map((p) => ({
        ...p,
        role: resolveUserRole(p.email, p.role),
        created_at: p.created_at.toISOString(),
        updated_at: p.updated_at.toISOString(),
      }));
    } catch (e) {
      console.warn("Prisma getAllProfiles fallback:", e);
    }
  }
  const db = await readLocalDb();
  return db.profiles.map((p) => ({
    ...p,
    role: resolveUserRole(p.email, p.role),
  }));
}

export async function updateProfileByAdmin(input: {
  actorRole: UserRole;
  targetProfileId: string;
  role?: UserRole;
  is_active?: boolean;
  name?: string;
  phone?: string;
}): Promise<ProfileRecord> {
  const existing = await findProfileById(input.targetProfileId);
  if (!existing) {
    throw new Error("El usuario seleccionado no existe.");
  }

  const targetEffectiveRole = resolveUserRole(existing.email, existing.role);

  // Regla RBAC: Un "admin" solo puede gestionar usuarios con rol "user" o "admin"
  if (input.actorRole === "admin") {
    if (targetEffectiveRole === "super_admin") {
      throw new Error(
        "Permiso denegado: Un administrador no puede modificar a un Super Admin.",
      );
    }
    if (input.role === "super_admin") {
      throw new Error(
        "Permiso denegado: Solo un Super Admin puede asignar el rol super_admin.",
      );
    }
  }

  // Regla Inalterable: nmoriano26@gmail.com SIEMPRE es super_admin y activo
  const isRootSuperAdmin =
    existing.email.trim().toLowerCase() === SUPER_ADMIN_EMAIL;
  const nextRole: UserRole = isRootSuperAdmin
    ? "super_admin"
    : resolveUserRole(existing.email, input.role ?? existing.role);
  const nextActive = isRootSuperAdmin
    ? true
    : typeof input.is_active === "boolean"
      ? input.is_active
      : existing.is_active;

  if (isDatabaseConfigured()) {
    try {
      const updated = await prisma.profile.update({
        where: { id: existing.id },
        data: {
          role: nextRole,
          is_active: nextActive,
          name: input.name !== undefined ? input.name.trim() : existing.name,
          phone:
            input.phone !== undefined
              ? input.phone.trim() || null
              : existing.phone,
        },
      });
      const record: ProfileRecord = {
        ...updated,
        role: resolveUserRole(updated.email, updated.role),
        created_at: updated.created_at.toISOString(),
        updated_at: updated.updated_at.toISOString(),
      };
      invalidateProfileCache(record.id);
      return record;
    } catch (e) {
      console.warn("Prisma updateProfileByAdmin fallback:", e);
    }
  }

  const db = await readLocalDb();
  const idx = db.profiles.findIndex((p) => p.id === existing.id);
  if (idx !== -1) {
    db.profiles[idx] = {
      ...db.profiles[idx],
      role: nextRole,
      is_active: nextActive,
      name:
        input.name !== undefined ? input.name.trim() : db.profiles[idx].name,
      phone:
        input.phone !== undefined
          ? input.phone.trim() || null
          : db.profiles[idx].phone,
      updated_at: new Date().toISOString(),
    };
    writeLocalDb(db);
    return db.profiles[idx];
  }

  return existing;
}

export async function updateProfilePassword(
  userId: string,
  newPasswordHash: string,
): Promise<boolean> {
  invalidateProfileCache(userId);
  if (isDatabaseConfigured()) {
    try {
      await prisma.profile.update({
        where: { id: userId },
        data: { password_hash: newPasswordHash },
      });
      void readLocalDb().then((db) => {
        const idx = db.profiles.findIndex((p) => p.id === userId);
        if (idx !== -1) {
          db.profiles[idx].password_hash = newPasswordHash;
          writeLocalDb(db);
        }
      });
      return true;
    } catch (e) {
      console.warn("Prisma updateProfilePassword fallback:", e);
    }
  }

  const db = await readLocalDb();
  const idx = db.profiles.findIndex((p) => p.id === userId);
  if (idx !== -1) {
    db.profiles[idx].password_hash = newPasswordHash;
    writeLocalDb(db);
    return true;
  }
  return false;
}

// ═══════════════════════════════════════════════════════════════════════
// PRODUCTS & SETTINGS REPOSITORY
// ═══════════════════════════════════════════════════════════════════════

function normalizeWallArtCustomizationConfig(
  raw: any,
): ProductCustomizationConfig {
  const defaults = DEFAULT_WALL_ART_PRODUCT.customization_config;
  if (!raw || typeof raw !== "object") {
    return {
      ...defaults,
      characters: [],
      categories: resolveCatalogCategories(null, []),
    };
  }
  const normalizedCharacters =
    Array.isArray(raw.characters) && raw.characters.length > 0
      ? raw.characters.map((c: FamousCharacter) => ({
          ...c,
          isAvailable: c.isAvailable ?? true,
        }))
      : [];
  return {
    characters: normalizedCharacters,
    categories: resolveCatalogCategories(raw.categories, normalizedCharacters),
    sizes:
      Array.isArray(raw.sizes) && raw.sizes.length > 0
        ? raw.sizes.map((s: any) => ({
            ...s,
            isAvailable: s.isAvailable ?? true,
          }))
        : defaults.sizes,
    frames:
      Array.isArray(raw.frames) && raw.frames.length > 0
        ? raw.frames.map((f: any) => {
            const imgs = Array.isArray(f.images)
              ? f.images.filter(Boolean)
              : f.imageUrl
                ? [f.imageUrl]
                : [];
            return {
              ...f,
              images: imgs,
              imageUrl: imgs[0] || f.imageUrl || null,
              isAvailable: f.isAvailable ?? true,
            };
          })
        : defaults.frames,
    finishes:
      Array.isArray(raw.finishes) && raw.finishes.length > 0
        ? raw.finishes
        : defaults.finishes,
    pricingDiscount: normalizeProductPricingDiscount(raw.pricingDiscount),
  };
}

function isWallArtProductSlug(slug?: string | null): boolean {
  if (!slug) return false;
  const clean = slug.trim().toLowerCase();
  return (
    clean === "cuadros-personalizados" || clean === "personalized-wall-art"
  );
}

function isFotolienzoProductSlug(slug?: string | null): boolean {
  if (!slug) return false;
  return slug.trim().toLowerCase() === "fotolienzo";
}

function isPencilPortraitProductSlug(slug?: string | null): boolean {
  if (!slug) return false;
  const norm = slug.trim().toLowerCase();
  return norm === "retrato-a-lapiz" || norm === "retrato_lapiz";
}

function isDuoWallArtProductSlug(slug?: string | null): boolean {
  if (!slug) return false;
  const norm = slug.trim().toLowerCase();
  return norm === "cuadros-duo" || norm === "cuadros_duo";
}

function roundCurrency2(val: number): number {
  return Math.round((Number(val) + Number.EPSILON) * 100) / 100;
}

// Proyección ligera para listados de catálogo (674+ diseños): omite `template_manifest` (~1 MB JSONB)
// para evitar transferencia innecesaria desde PostgreSQL y sobrepeso en SSR/API de tienda.
// El manifiesto completo se carga únicamente en lecturas puntuales (`getWallArtCharacterById`).
const CHARACTER_TEMPLATE_LIST_SELECT = {
  id: true,
  slug: true,
  name: true,
  character_title: true,
  category: true,
  collection_id: true,
  universe: true,
  description: true,
  character_image_url: true,
  mask_url: true,
  fusion_sample_url: true,
  lifestyle_preview_url: true,
  accent_color: true,
  tag_color: true,
  prompt: true,
  negative_prompt: true,
  subject_mode: true,
  art_mode: true,
  audience_tags: true,
  compatible_categories: true,
  price_tier: true,
  supports_pet_name: true,
  supports_dedication: true,
  slot_labels: true,
  style_blueprint: true,
  is_featured: true,
  is_new: true,
  is_available: true,
  position: true,
  created_at: true,
  updated_at: true,
} as const;

function mapCharacterTemplateRowToCharacter(
  row: {
    slug: string;
    name: string;
    character_title: string | null;
    category: string;
    universe: string;
    description: string | null;
    character_image_url: string;
    mask_url: string | null;
    fusion_sample_url: string | null;
    lifestyle_preview_url: string | null;
    accent_color: string | null;
    tag_color: string | null;
    prompt: string | null;
    negative_prompt: string | null;
    subject_mode?: string | null;
    art_mode?: string | null;
    audience_tags?: string[] | null;
    compatible_categories?: string[] | null;
    price_tier?: string | null;
    supports_pet_name?: boolean | null;
    supports_dedication?: boolean | null;
    slot_labels?: unknown;
    style_blueprint?: string | null;
    template_manifest?: unknown;
    manifest_version?: number | null;
    is_featured?: boolean | null;
    is_new?: boolean | null;
    is_available: boolean;
    position?: number | null;
  },
  showcaseMap?: Record<string, Array<{ imageUrl: string }>>,
  catalogRank?: number,
): FamousCharacter {
  const variantUrls = parseCharacterVariantUrls(row.lifestyle_preview_url);
  const rawSlotLabels =
    row.slot_labels &&
    typeof row.slot_labels === "object" &&
    !Array.isArray(row.slot_labels)
      ? (row.slot_labels as { left?: unknown; right?: unknown })
      : null;

  const baseChar: FamousCharacter = {
    id: row.slug,
    name: row.name,
    characterTitle: row.character_title || "",
    category: inferCharacterCategory({
      category: row.category,
      slug: row.slug,
      name: row.name,
      universe: row.universe,
    }),
    universe: row.universe,
    description: row.description || "",
    characterImageUrl: row.character_image_url,
    maskUrl: row.mask_url || "",
    fusionSampleUrl: row.fusion_sample_url || row.character_image_url,
    lifestylePreviewUrl: variantUrls[0] || "",
    variantPreviewUrls: variantUrls,
    ...(showcaseMap
      ? {
          showcaseImages: (
            showcaseMap[row.slug.trim().toLowerCase()] || []
          ).map((e) => e.imageUrl),
        }
      : {}),
    accentColor: row.accent_color || "bg-terracotta-500",
    tagColor: row.tag_color || "bg-white/90 text-stone-800 border-stone-200/80",
    prompt: row.prompt || "",
    negativePrompt: row.negative_prompt || "",
    isAvailable: row.is_available,
    ...(row.subject_mode ? { subjectMode: row.subject_mode as any } : {}),
    ...(row.art_mode ? { artMode: row.art_mode as any } : {}),
    ...(Array.isArray(row.audience_tags) && row.audience_tags.length > 0
      ? { audienceTags: row.audience_tags as any }
      : {}),
    ...(row.price_tier ? { priceTier: row.price_tier as any } : {}),
    ...(Array.isArray(row.compatible_categories) &&
    row.compatible_categories.length > 0
      ? { compatibleCategories: row.compatible_categories }
      : { compatibleCategories: ["wall_art"] }),
    ...(typeof row.supports_pet_name === "boolean"
      ? { supportsPetName: row.supports_pet_name }
      : {}),
    ...(typeof row.supports_dedication === "boolean"
      ? { supportsDedication: row.supports_dedication }
      : {}),
    ...(rawSlotLabels &&
    (typeof rawSlotLabels.left === "string" ||
      typeof rawSlotLabels.right === "string")
      ? {
          slotLabels: {
            left:
              typeof rawSlotLabels.left === "string"
                ? rawSlotLabels.left
                : "Izquierda",
            right:
              typeof rawSlotLabels.right === "string"
                ? rawSlotLabels.right
                : "Derecha",
          },
        }
      : {}),
    ...(row.style_blueprint ? { styleBlueprint: row.style_blueprint } : {}),
    ...(row.template_manifest
      ? { templateManifest: parseTemplateManifest(row.template_manifest) }
      : {}),
    ...(typeof row.manifest_version === "number"
      ? { manifestVersion: row.manifest_version }
      : {}),
    ...(typeof row.is_featured === "boolean"
      ? { isFeatured: row.is_featured }
      : {}),
    ...(typeof row.is_new === "boolean" ? { isNew: row.is_new } : {}),
  };

  const resolvedMeta = resolveTemplateMeta(baseChar);
  const resolvedRank =
    typeof catalogRank === "number"
      ? catalogRank
      : typeof row.position === "number"
        ? row.position
        : undefined;
  return {
    ...baseChar,
    ...resolvedMeta,
    petSlots: subjectModeUsesDualSlots(resolvedMeta.subjectMode) ? 2 : 1,
    ...(resolvedRank !== undefined ? { catalogPosition: resolvedRank } : {}),
  };
}

function buildCharacterTemplateDbPayload(
  ch: FamousCharacter,
  resolvedCategory: string,
  lifestyleVal: string | null,
  position?: number,
) {
  const meta = resolveTemplateMeta(ch);
  return {
    name: ch.name,
    character_title: ch.characterTitle || null,
    category: resolvedCategory,
    collection_id: slugifyCatalogCategoryId(resolvedCategory),
    universe: ch.universe || "General",
    description: ch.description || null,
    character_image_url: ch.characterImageUrl,
    mask_url: ch.maskUrl || null,
    fusion_sample_url: ch.fusionSampleUrl || null,
    lifestyle_preview_url: lifestyleVal,
    accent_color: ch.accentColor || "bg-terracotta-500",
    tag_color:
      ch.tagColor || "bg-white/90 text-stone-800 border-stone-200/80",
    prompt: ch.prompt || "",
    negative_prompt:
      ch.negativePrompt ||
      "human face, deformed mouth, cartoon, plastic, blurry, bad anatomy",
    subject_mode: meta.subjectMode,
    art_mode: meta.artMode,
    audience_tags: meta.audienceTags,
    compatible_categories:
      Array.isArray(ch.compatibleCategories) &&
      ch.compatibleCategories.length > 0
        ? ch.compatibleCategories
        : ["wall_art"],
    price_tier: meta.priceTier,
    supports_pet_name: meta.supportsPetName,
    supports_dedication: meta.supportsDedication,
    slot_labels: subjectModeUsesDualSlots(meta.subjectMode)
      ? (meta.slotLabels as any)
      : null,
    style_blueprint: meta.styleBlueprint || null,
    is_featured: meta.isFeatured,
    is_new: meta.isNew,
    is_available: ch.isAvailable !== false,
    ...(typeof position === "number" ? { position } : {}),
  };
}

const PRODUCT_DB_INCLUDE = {
  images: { orderBy: { position: "asc" as const } },
  optionAssignments: {
    orderBy: { position: "asc" as const },
    include: {
      group: {
        include: {
          values: {
            orderBy: [{ position: "asc" as const }, { id: "asc" as const }],
          },
        },
      },
    },
  },
};

function slugifyCatalogCategoryId(label: string): string {
  return (
    String(label || "")
      .trim()
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "") || "general"
  );
}

function hydrateProductOptionGroups(
  assignments: Array<{
    position: number;
    price_overrides: unknown;
    group: {
      id: string;
      name: string;
      product_category: string;
      selection_type: string;
      ui_style: string;
      is_required: boolean;
      position: number;
      is_active: boolean;
      values: Array<{
        id: string;
        group_id: string;
        label: string;
        description: string | null;
        sku_code: string | null;
        price_modifier_pen: unknown;
        compare_at_modifier_pen: unknown;
        color_hex: string | null;
        image_url: string | null;
        metadata: unknown;
        is_available: boolean;
        position: number;
      }>;
    };
  }> = [],
): ProductOptionGroupRecord[] {
  return assignments
    .filter((a) => a.group && a.group.is_active)
    .map((a) => {
      const overrides =
        a.price_overrides &&
        typeof a.price_overrides === "object" &&
        !Array.isArray(a.price_overrides)
          ? (a.price_overrides as Record<
              string,
              { priceModifierPen?: number; isAvailable?: boolean }
            >)
          : {};
      return {
        id: a.group.id,
        name: a.group.name,
        product_category: a.group.product_category,
        selection_type:
          a.group.selection_type === "multiple" ? "multiple" : "single",
        ui_style: (["pills", "swatches", "cards", "select"].includes(
          a.group.ui_style,
        )
          ? a.group.ui_style
          : "pills") as ProductOptionGroupRecord["ui_style"],
        is_required: a.group.is_required,
        position: a.position ?? a.group.position,
        is_active: a.group.is_active,
        values: a.group.values.map((v) => {
          const ov = overrides[v.id];
          return {
            id: v.id,
            group_id: v.group_id,
            label: v.label,
            description: v.description,
            sku_code: v.sku_code,
            price_modifier_pen:
              typeof ov?.priceModifierPen === "number"
                ? roundCurrency2(ov.priceModifierPen)
                : Number(v.price_modifier_pen),
            compare_at_modifier_pen:
              v.compare_at_modifier_pen != null
                ? Number(v.compare_at_modifier_pen)
                : null,
            color_hex: v.color_hex,
            image_url: v.image_url,
            metadata:
              v.metadata && typeof v.metadata === "object"
                ? (v.metadata as Record<string, any>)
                : {},
            is_available:
              typeof ov?.isAvailable === "boolean"
                ? ov.isAvailable
                : v.is_available,
            position: v.position,
          };
        }),
      };
    });
}

function mapPromotionalCampaignRow(row: {
  id: string;
  name: string;
  type: string;
  value: unknown;
  target_scope: string;
  target_families: string[];
  target_product_ids: string[];
  size_scope: string;
  size_ids: string[];
  ends_at: string | null;
  allow_coupon_stacking: boolean;
  is_active: boolean;
  priority: number;
  created_at?: Date;
  updated_at?: Date;
}): PromotionalCampaignRecord {
  const scope: CampaignTargetScope =
    row.target_scope === "all_store" || row.target_scope === "products"
      ? row.target_scope
      : "family";
  return {
    id: row.id,
    name: row.name,
    type: row.type === "fixed" ? "fixed" : "percentage",
    value: Number(row.value) || 0,
    target_scope: scope,
    target_families: Array.isArray(row.target_families)
      ? row.target_families
      : [],
    target_product_ids: Array.isArray(row.target_product_ids)
      ? row.target_product_ids
      : [],
    size_scope: row.size_scope === "selected" ? "selected" : "all",
    size_ids: Array.isArray(row.size_ids) ? row.size_ids : [],
    ends_at: row.ends_at || null,
    allow_coupon_stacking: Boolean(row.allow_coupon_stacking),
    is_active: Boolean(row.is_active),
    priority: Number(row.priority) || 0,
    created_at: row.created_at?.toISOString(),
    updated_at: row.updated_at?.toISOString(),
  };
}

async function loadSharedCatalogTables(): Promise<{
  sizes: typeof PRINT_PRESETS;
  frames: typeof FRAME_OPTIONS;
  finishes: ProductFinishOption[];
  categories: string[];
  campaigns: PromotionalCampaignRecord[];
  hasNormalizedTables: boolean;
}> {
  const [sizeRows, frameRows, finishRows, categoryRows, campaignRows] =
    await Promise.all([
      prisma.catalogSize
        .findMany({ orderBy: [{ position: "asc" }, { id: "asc" }] })
        .catch(() => []),
      prisma.catalogFrame
        .findMany({ orderBy: [{ position: "asc" }, { id: "asc" }] })
        .catch(() => []),
      prisma.catalogFinish
        .findMany({ orderBy: [{ position: "asc" }, { id: "asc" }] })
        .catch(() => []),
      prisma.portraitCollection
        .findMany({
          where: { is_active: true },
          orderBy: [{ position: "asc" }, { name: "asc" }],
        })
        .catch(() => []),
      prisma.promotionalCampaign
        .findMany({
          orderBy: [{ priority: "desc" }, { created_at: "desc" }],
        })
        .catch(() => []),
    ]);

  const hasNormalizedTables =
    sizeRows.length > 0 || frameRows.length > 0 || finishRows.length > 0;

  const fallbackSizeMap = new Map(PRINT_PRESETS.map((p) => [p.id, p]));
  const sizes: typeof PRINT_PRESETS =
    sizeRows.length > 0
      ? sizeRows.map((s) => {
          const fb = fallbackSizeMap.get(s.id);
          return {
            id: s.id,
            tier: s.tier,
            label: s.label,
            cmDimensions: s.cm_dimensions,
            inchDimensions: s.inch_dimensions,
            dpi: s.dpi,
            baseWidthPx: s.width_px,
            baseHeightPx: s.height_px,
            recommendedUse: s.recommended_use || fb?.recommendedUse || "",
            pricePen: Number(s.price_pen),
            ...(s.compare_at_price_pen != null
              ? { compareAtPricePen: Number(s.compare_at_price_pen) }
              : {}),
            isAvailable: s.is_available,
          };
        })
      : PRINT_PRESETS;

  const frames: typeof FRAME_OPTIONS =
    frameRows.length > 0
      ? frameRows.map((f) => {
          const imgs = Array.isArray(f.images)
            ? (f.images as unknown[]).filter(
                (u): u is string => typeof u === "string" && u.trim().length > 0,
              )
            : [];
          const primaryImg = f.image_url || imgs[0] || null;
          return {
            id: f.id,
            name: f.name,
            description: f.description || "",
            priceModifierPen: Number(f.price_modifier_pen),
            colorHex: f.color_hex || "#1C1917",
            imageUrl: primaryImg,
            images: imgs.length > 0 ? imgs : primaryImg ? [primaryImg] : [],
            isAvailable: f.is_available,
          };
        })
      : FRAME_OPTIONS;

  const finishes: ProductFinishOption[] =
    finishRows.length > 0
      ? finishRows.map((fin) => ({
          id:
            fin.id === "museum-matte"
              ? ("museum-matte" as const)
              : ("full-bleed" as const),
          name: fin.name,
          description: fin.description || "",
          priceModifierPen: Number(fin.price_modifier_pen),
          isAvailable: fin.is_available,
        }))
      : DEFAULT_WALL_ART_PRODUCT.customization_config.finishes;

  const categories = categoryRows.map((c) => c.name);
  const campaigns = campaignRows.map(mapPromotionalCampaignRow);

  return { sizes, frames, finishes, categories, campaigns, hasNormalizedTables };
}

function composeSizesForProduct(
  sharedSizes: typeof PRINT_PRESETS,
  rawProductCfg: Record<string, any>,
): typeof PRINT_PRESETS {
  const delta =
    typeof rawProductCfg.priceDeltaPen === "number"
      ? rawProductCfg.priceDeltaPen
      : 0;
  const overrides =
    rawProductCfg.sizePriceOverrides &&
    typeof rawProductCfg.sizePriceOverrides === "object"
      ? (rawProductCfg.sizePriceOverrides as Record<
          string,
          ProductSizePriceOverride
        >)
      : {};

  return sharedSizes.map((s) => {
    const ov = overrides[s.id];
    const effectivePrice =
      typeof ov?.pricePen === "number"
        ? roundCurrency2(ov.pricePen)
        : Math.max(0, roundCurrency2(s.pricePen + delta));
    const effectiveCompare =
      ov && ov.compareAtPricePen !== undefined
        ? ov.compareAtPricePen ?? undefined
        : typeof s.compareAtPricePen === "number"
          ? Math.max(0, roundCurrency2(s.compareAtPricePen + delta))
          : undefined;
    const effectiveAvail =
      typeof ov?.isAvailable === "boolean" ? ov.isAvailable : s.isAvailable;

    return {
      ...s,
      pricePen: effectivePrice,
      ...(effectiveCompare !== undefined
        ? { compareAtPricePen: effectiveCompare }
        : {}),
      isAvailable: effectiveAvail,
    };
  });
}

let coreTemplatesSeedChecked = false;

/**
 * Materializa de forma idempotente los diseños núcleo (`retrato-a-lapiz` y los
 * 8 diseños base de Varias Mascotas / Dúo) en `character_templates` la primera
 * vez para que el catálogo, el conteo del sidebar y el reordenamiento unificado
 * siempre reflejen 100% la tabla maestra PostgreSQL sin resucitar diseños
 * eliminados posteriormente por un administrador.
 */
export async function ensureCoreCharacterTemplatesSeeded(): Promise<boolean> {
  if (coreTemplatesSeedChecked || !isDatabaseConfigured()) {
    return false;
  }
  coreTemplatesSeedChecked = true;
  let mutated = false;

  try {
    const [existingSlugsRows, seedFlagRow] = await Promise.all([
      prisma.characterTemplate
        .findMany({ select: { slug: true } })
        .catch(() => []),
      prisma.platformSetting
        .findUnique({
          where: { key: "CORE_TEMPLATES_SEEDED_V2" },
          select: { key: true },
        })
        .catch(() => null),
    ]);

    const existingSlugs = new Set(existingSlugsRows.map((r) => r.slug));

    // 1. Auto-seed idempotente de `retrato-a-lapiz` si nunca se sembró o falta antes del flag
    if (!seedFlagRow && !existingSlugs.has(PENCIL_PORTRAIT_TEMPLATE_ID)) {
      await prisma.portraitCollection
        .upsert({
          where: { id: "fine-art" },
          update: {},
          create: {
            id: "fine-art",
            name: "Fine Art",
            description:
              "Ilustraciones artísticas en grafito, carboncillo y estilos de galería.",
            cover_image_url: "/images/services/retrato-a-lapiz.webp",
            show_on_home: true,
            position: 99,
            is_active: true,
          },
        })
        .catch(() => null);

      const pencilPayload = buildCharacterTemplateDbPayload(
        PENCIL_PORTRAIT_VIRTUAL_CHARACTER,
        "Fine Art",
        serializeCharacterVariantUrls(
          PENCIL_PORTRAIT_VIRTUAL_CHARACTER.variantPreviewUrls,
          PENCIL_PORTRAIT_VIRTUAL_CHARACTER.lifestylePreviewUrl,
        ),
        existingSlugs.size,
      );
      await prisma.characterTemplate.upsert({
        where: { slug: PENCIL_PORTRAIT_TEMPLATE_ID },
        update: {},
        create: {
          slug: PENCIL_PORTRAIT_TEMPLATE_ID,
          ...pencilPayload,
        },
      });
      existingSlugs.add(PENCIL_PORTRAIT_TEMPLATE_ID);
      mutated = true;
    }

    // 2. Auto-seed idempotente de los diseños base Dúo (Varias Mascotas) una sola vez
    if (!seedFlagRow) {
      let nextPos = existingSlugs.size;
      for (const duoChar of DEFAULT_DUO_CHARACTERS) {
        if (existingSlugs.has(duoChar.id)) continue;
        const resolvedCat = inferCharacterCategory({
          category: duoChar.category,
          slug: duoChar.id,
          name: duoChar.name,
          universe: duoChar.universe,
        });
        const duoPayload = buildCharacterTemplateDbPayload(
          duoChar,
          resolvedCat,
          serializeCharacterVariantUrls(
            duoChar.variantPreviewUrls,
            duoChar.lifestylePreviewUrl,
          ),
          nextPos++,
        );
        await prisma.characterTemplate.upsert({
          where: { slug: duoChar.id },
          update: {},
          create: {
            slug: duoChar.id,
            ...duoPayload,
          },
        });
        existingSlugs.add(duoChar.id);
        mutated = true;
      }

      await prisma.platformSetting
        .upsert({
          where: { key: "CORE_TEMPLATES_SEEDED_V2" },
          update: {},
          create: {
            key: "CORE_TEMPLATES_SEEDED_V2",
            value: { seededAt: new Date().toISOString() },
          },
        })
        .catch(() => null);
    }

    if (mutated) {
      invalidateProductsCache();
    }
  } catch (err) {
    coreTemplatesSeedChecked = false;
    console.warn("ensureCoreCharacterTemplatesSeeded warning:", err);
  }

  return mutated;
}

export async function getProducts(onlyActive = true): Promise<ProductRecord[]> {
  const now = Date.now();
  const cached = onlyActive ? memCache.productsActive : memCache.productsAll;
  const cachedHasCharacters = Boolean(
    cached?.data?.some(
      (p) => (p.customization_config?.characters?.length ?? 0) > 0,
    ),
  );
  if (cached && cached.expiresAt > now && cachedHasCharacters) {
    return cached.data;
  }

  if (isDatabaseConfigured()) {
    try {
      await ensureCoreCharacterTemplatesSeeded();

      // 1. Consulta paralela única a las tablas maestras normalizadas (cero duplicación JSONB)
      const [
        initialCharRows,
        engagementMap,
        pinnedSlugs,
        showcaseMap,
        sharedCatalog,
        initialProductRows,
      ] = await Promise.all([
        prisma.characterTemplate
          .findMany({
            where: onlyActive ? { is_available: true } : undefined,
            select: CHARACTER_TEMPLATE_LIST_SELECT,
            orderBy: [{ position: "asc" }, { created_at: "desc" }],
          })
          .catch((err) => {
            console.warn(
              "[getProducts] CHARACTER_TEMPLATE_LIST_SELECT fallback:",
              err?.message || err,
            );
            return prisma.characterTemplate
              .findMany({
                where: onlyActive ? { is_available: true } : undefined,
                orderBy: [{ position: "asc" }, { created_at: "desc" }],
              })
              .catch(() => []);
          }),
        getCharacterEngagementStats(),
        getCharacterManualOrder(),
        getCharacterShowcaseMap(),
        loadSharedCatalogTables(),
        prisma.product.findMany({
          where: onlyActive ? { status: "active" } : undefined,
          include: PRODUCT_DB_INCLUDE,
          orderBy: { created_at: "asc" },
        }),
      ]);

      const charRows = initialCharRows;

      const allMappedChars = sortCharactersByPriority(
        charRows.map((c) => ({ ...c, id: c.slug, createdAt: c.created_at })),
        engagementMap,
        pinnedSlugs,
      ).map((c, idx) => mapCharacterTemplateRowToCharacter(c, showcaseMap, idx));

      const dbDuoCharacters = allMappedChars.filter(
        (c) => c.subjectMode === "duo_pets" || isDuoCharacterId(c.id),
      );
      const dbUniversalCharacters = allMappedChars.filter(
        (c) => c.subjectMode !== "duo_pets" && !isDuoCharacterId(c.id),
      );

      let rows = initialProductRows;

      // Auto-seed default wall-art product row in PostgreSQL if products table is empty
      if (rows.length === 0) {
        const totalProducts = await prisma.product.count();
        if (totalProducts === 0) {
          const seeded = await prisma.product.upsert({
            where: { slug: DEFAULT_WALL_ART_PRODUCT.slug },
            update: {},
            create: {
              title: DEFAULT_WALL_ART_PRODUCT.title,
              slug: DEFAULT_WALL_ART_PRODUCT.slug,
              description: DEFAULT_WALL_ART_PRODUCT.description,
              category: DEFAULT_WALL_ART_PRODUCT.category,
              product_type: DEFAULT_WALL_ART_PRODUCT.product_type,
              base_price: DEFAULT_WALL_ART_PRODUCT.base_price,
              status: DEFAULT_WALL_ART_PRODUCT.status,
              stock: DEFAULT_WALL_ART_PRODUCT.stock,
              specifications: DEFAULT_WALL_ART_PRODUCT.specifications as any,
              customization_config: { priceDeltaPen: 0 } as any,
            },
            include: PRODUCT_DB_INCLUDE,
          });
          rows = [seeded];
        }
      }

      // Idempotent auto-seed of official Fotolienzo product if absent in PostgreSQL
      if (!rows.some((r) => isFotolienzoProductSlug(r.slug))) {
        const existingFoto = await prisma.product
          .findUnique({ where: { slug: DEFAULT_FOTOLIENZO_PRODUCT.slug } })
          .catch(() => null);
        if (!existingFoto) {
          const seededFoto = await prisma.product
            .upsert({
              where: { slug: DEFAULT_FOTOLIENZO_PRODUCT.slug },
              update: {},
              create: {
                title: DEFAULT_FOTOLIENZO_PRODUCT.title,
                slug: DEFAULT_FOTOLIENZO_PRODUCT.slug,
                description: DEFAULT_FOTOLIENZO_PRODUCT.description,
                category: DEFAULT_FOTOLIENZO_PRODUCT.category,
                product_type: DEFAULT_FOTOLIENZO_PRODUCT.product_type,
                variant_schema: "wall_art_canvas",
                creation_mode: "photo_direct",
                fulfillment_type: "physical_wall_art",
                base_price: DEFAULT_FOTOLIENZO_PRODUCT.base_price,
                status: DEFAULT_FOTOLIENZO_PRODUCT.status,
                stock: DEFAULT_FOTOLIENZO_PRODUCT.stock,
                specifications: DEFAULT_FOTOLIENZO_PRODUCT.specifications as any,
                customization_config: { priceDeltaPen: -30 } as any,
              },
              include: PRODUCT_DB_INCLUDE,
            })
            .catch(() => null);
          if (seededFoto && (!onlyActive || seededFoto.status === "active")) {
            rows = [...rows, seededFoto];
          }
        }
      }

      // Idempotent auto-seed of official Retrato a Lápiz product if absent in PostgreSQL
      if (!rows.some((r) => isPencilPortraitProductSlug(r.slug))) {
        const existingPencil = await prisma.product
          .findUnique({ where: { slug: DEFAULT_PENCIL_PORTRAIT_PRODUCT.slug } })
          .catch(() => null);
        if (!existingPencil) {
          const seededPencil = await prisma.product
            .upsert({
              where: { slug: DEFAULT_PENCIL_PORTRAIT_PRODUCT.slug },
              update: {},
              create: {
                title: DEFAULT_PENCIL_PORTRAIT_PRODUCT.title,
                slug: DEFAULT_PENCIL_PORTRAIT_PRODUCT.slug,
                description: DEFAULT_PENCIL_PORTRAIT_PRODUCT.description,
                category: DEFAULT_PENCIL_PORTRAIT_PRODUCT.category,
                product_type: DEFAULT_PENCIL_PORTRAIT_PRODUCT.product_type,
                variant_schema: "wall_art_canvas",
                creation_mode: "ai_direct",
                fulfillment_type: "physical_wall_art",
                base_price: DEFAULT_PENCIL_PORTRAIT_PRODUCT.base_price,
                status: DEFAULT_PENCIL_PORTRAIT_PRODUCT.status,
                stock: DEFAULT_PENCIL_PORTRAIT_PRODUCT.stock,
                specifications: DEFAULT_PENCIL_PORTRAIT_PRODUCT.specifications as any,
                customization_config: { priceDeltaPen: 0 } as any,
              },
              include: PRODUCT_DB_INCLUDE,
            })
            .catch(() => null);
          if (seededPencil && (!onlyActive || seededPencil.status === "active")) {
            rows = [...rows, seededPencil];
          }
        }
      }

      // Idempotent auto-seed of official Cuadros Dúo (2 Mascotas) product if absent in PostgreSQL
      if (!rows.some((r) => isDuoWallArtProductSlug(r.slug))) {
        const existingDuo = await prisma.product
          .findUnique({ where: { slug: DEFAULT_DUO_WALL_ART_PRODUCT.slug } })
          .catch(() => null);
        if (!existingDuo) {
          const seededDuo = await prisma.product
            .upsert({
              where: { slug: DEFAULT_DUO_WALL_ART_PRODUCT.slug },
              update: {},
              create: {
                title: DEFAULT_DUO_WALL_ART_PRODUCT.title,
                slug: DEFAULT_DUO_WALL_ART_PRODUCT.slug,
                description: DEFAULT_DUO_WALL_ART_PRODUCT.description,
                category: DEFAULT_DUO_WALL_ART_PRODUCT.category,
                product_type: DEFAULT_DUO_WALL_ART_PRODUCT.product_type,
                variant_schema: "wall_art_canvas",
                creation_mode: "ai_templates",
                fulfillment_type: "physical_wall_art",
                base_price: DEFAULT_DUO_WALL_ART_PRODUCT.base_price,
                status: DEFAULT_DUO_WALL_ART_PRODUCT.status,
                stock: DEFAULT_DUO_WALL_ART_PRODUCT.stock,
                specifications: DEFAULT_DUO_WALL_ART_PRODUCT.specifications as any,
                customization_config: { priceDeltaPen: 30 } as any,
              },
              include: PRODUCT_DB_INCLUDE,
            })
            .catch(() => null);
          if (seededDuo && (!onlyActive || seededDuo.status === "active")) {
            rows = [...rows, seededDuo];
          }
        }
      }

      if (rows.length > 0) {
        const mapped = rows.map((r) => {
          const rawCfg =
            r.customization_config &&
            typeof r.customization_config === "object" &&
            !Array.isArray(r.customization_config)
              ? (r.customization_config as Record<string, any>)
              : {};

          const variantSchema = normalizeVariantSchema(
            (r as any).variant_schema,
            r.category,
          );
          const creationMode = normalizeCreationMode(
            (r as any).creation_mode,
            r.slug,
          );
          const fulfillmentType = normalizeFulfillmentType(
            (r as any).fulfillment_type,
            r.category,
          );
          const usesWallArtCanvasOptions = variantSchema === "wall_art_canvas";
          const hydratedOptionGroups = hydrateProductOptionGroups(
            (r as any).optionAssignments || [],
          );

          // AISLAMIENTO ESTRICTO POR FAMILIA:
          // Solo los productos `wall_art_canvas` (cuadros) reciben `catalog_sizes`, `catalog_frames` y `catalog_finishes`.
          // Futuros productos (`drinkware` = tazas, `home_decor` = almohadas, `apparel` = polos, `digital`)
          // usan exclusivamente sus `option_groups` propios y jamás heredan marcos ni medidas 300 DPI.
          const legacyNorm = usesWallArtCanvasOptions
            ? normalizeWallArtCustomizationConfig(rawCfg)
            : null;

          const resolvedSizes = usesWallArtCanvasOptions
            ? sharedCatalog.hasNormalizedTables
              ? composeSizesForProduct(sharedCatalog.sizes, rawCfg)
              : legacyNorm!.sizes
            : [];
          const resolvedFrames = usesWallArtCanvasOptions
            ? sharedCatalog.hasNormalizedTables
              ? sharedCatalog.frames
              : legacyNorm!.frames
            : [];
          const resolvedFinishes = usesWallArtCanvasOptions
            ? sharedCatalog.hasNormalizedTables
              ? sharedCatalog.finishes
              : legacyNorm!.finishes
            : [];

          const resolvedCharacters = isWallArtProductSlug(r.slug)
            ? dbUniversalCharacters
            : isDuoWallArtProductSlug(r.slug)
              ? dbDuoCharacters
              : creationMode === "ai_templates" ||
                  creationMode === "artwork_reuse"
                ? allMappedChars.filter((c) =>
                    (c.compatibleCategories || ["wall_art"]).includes(
                      r.category,
                    ),
                  )
                : [];

          const canonicalCategories =
            sharedCatalog.categories.length > 0
              ? sharedCatalog.categories
              : rawCfg.categories;

          const resolvedCategories =
            resolvedCharacters.length > 0 ||
            isWallArtProductSlug(r.slug) ||
            isDuoWallArtProductSlug(r.slug)
              ? resolveCatalogCategories(
                  canonicalCategories,
                  resolvedCharacters,
                )
              : [];

          const resolvedCampaignDiscount =
            sharedCatalog.campaigns.length > 0
              ? resolveEffectivePricingDiscountForProduct(
                  { id: r.id, slug: r.slug, category: r.category },
                  sharedCatalog.campaigns,
                )
              : normalizeProductPricingDiscount(rawCfg.pricingDiscount);

          const composedConfig: ProductCustomizationConfig = {
            characters: resolvedCharacters,
            categories: resolvedCategories,
            sizes: resolvedSizes,
            frames: resolvedFrames,
            finishes: resolvedFinishes,
            pricingDiscount: resolvedCampaignDiscount,
            ...(usesWallArtCanvasOptions
              ? {
                  priceDeltaPen:
                    typeof rawCfg.priceDeltaPen === "number"
                      ? rawCfg.priceDeltaPen
                      : isDuoWallArtProductSlug(r.slug)
                        ? 30
                        : isFotolienzoProductSlug(r.slug)
                          ? -30
                          : 0,
                  ...(rawCfg.sizePriceOverrides &&
                  typeof rawCfg.sizePriceOverrides === "object"
                    ? { sizePriceOverrides: rawCfg.sizePriceOverrides }
                    : {}),
                }
              : {}),
          };

          return {
            id: r.id,
            title: r.title,
            slug: r.slug,
            description: r.description,
            category: r.category,
            product_type: resolveProductType({
              productType: (r as any).product_type,
              slug: r.slug,
            }),
            variant_schema: variantSchema,
            creation_mode: creationMode,
            fulfillment_type: fulfillmentType,
            base_price: Number(r.base_price),
            status: r.status as "active" | "inactive" | "archived",
            stock: r.stock,
            specifications: (r.specifications as Record<string, any>) || {},
            customization_config: composedConfig,
            option_groups: hydratedOptionGroups,
            images: r.images.map((img) => ({
              id: img.id,
              product_id: img.product_id,
              url: img.url,
              alt_text: img.alt_text,
              position: img.position,
            })),
            created_at: r.created_at.toISOString(),
            updated_at: r.updated_at.toISOString(),
          };
        });
        if (allMappedChars.length > 0) {
          if (onlyActive) {
            memCache.productsActive = {
              data: mapped,
              expiresAt: now + CACHE_TTL_MS,
            };
          } else {
            memCache.productsAll = {
              data: mapped,
              expiresAt: now + CACHE_TTL_MS,
            };
          }
        }
        return mapped;
      }
    } catch (e) {
      console.warn("Prisma getProducts fallback:", e);
    }
  }
  const db = await readLocalDb();
  const baseList = db.products.some((p) => isFotolienzoProductSlug(p.slug))
    ? db.products
    : [...db.products, DEFAULT_FOTOLIENZO_PRODUCT];
  const list = onlyActive
    ? baseList.filter((p) => p.status === "active")
    : baseList;
  const fallbackMapped = list.map((p) => ({
    ...p,
    product_type: resolveProductType({
      productType: p.product_type,
      slug: p.slug,
    }),
    customization_config: isWallArtProductSlug(p.slug) || isFotolienzoProductSlug(p.slug)
      ? {
          ...normalizeWallArtCustomizationConfig(p.customization_config),
          characters: [],
        }
      : p.customization_config,
  }));
  return fallbackMapped;
}

export async function getWallArtCharacters(
  onlyActive = true,
): Promise<FamousCharacter[]> {
  if (isDatabaseConfigured()) {
    try {
      const [rows, engagementMap, pinnedSlugs] = await Promise.all([
        prisma.characterTemplate.findMany({
          where: onlyActive ? { is_available: true } : undefined,
          select: CHARACTER_TEMPLATE_LIST_SELECT,
          orderBy: [{ position: "asc" }, { created_at: "desc" }],
        }),
        getCharacterEngagementStats(),
        getCharacterManualOrder(),
      ]);
      const sortedRows = sortCharactersByPriority(
        rows.map((c) => ({ ...c, id: c.slug, createdAt: c.created_at })),
        engagementMap,
        pinnedSlugs,
      );
      return sortedRows.map((c) => mapCharacterTemplateRowToCharacter(c));
    } catch (e) {
      console.warn("getWallArtCharacters db error:", e);
    }
  }

  return [];
}

export async function getWallArtCharacterById(
  characterId: string,
): Promise<FamousCharacter> {
  if (isDatabaseConfigured()) {
    try {
      const isUuid =
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
          characterId,
        );
      const row = await prisma.characterTemplate.findFirst({
        where: isUuid
          ? { OR: [{ id: characterId }, { slug: characterId }] }
          : { slug: characterId },
      });
      if (row) {
        return mapCharacterTemplateRowToCharacter(row);
      }
    } catch (err) {
      console.warn("Prisma getWallArtCharacterById direct lookup fallback:", err);
    }
  }

  try {
    const products = await getProducts(false);
    for (const prod of products) {
      const chars = prod?.customization_config?.characters || [];
      const found = chars.find((c) => c.id === characterId);
      if (found) return found;
    }
  } catch {}
  if (characterId.toLowerCase() === PENCIL_PORTRAIT_TEMPLATE_ID) {
    return PENCIL_PORTRAIT_VIRTUAL_CHARACTER;
  }
  const defaultDuo = DEFAULT_DUO_CHARACTERS.find((c) => c.id === characterId);
  if (defaultDuo) return defaultDuo;
  return (
    FAMOUS_CHARACTERS.find((c) => c.id === characterId) || FAMOUS_CHARACTERS[0]
  );
}

export async function upsertSingleCharacterTemplate(
  character: FamousCharacter,
): Promise<FamousCharacter> {
  const slug =
    (character.id || "").trim() || `char-${Date.now().toString().slice(-5)}`;

  const rawVariants = parseCharacterVariantUrls(
    character.lifestylePreviewUrl,
    character.variantPreviewUrls,
  ).slice(0, MAX_CHARACTER_VARIANTS);

  // Externalizar primero la imagen de referencia/muestra y reutilizar su URL si también figura en variantes
  const [extCharImg, extFusionImg] = await Promise.all([
    externalizeBase64Image(character.characterImageUrl, "characters", {
      maxDimension: 900,
      quality: 82,
    }),
    character.fusionSampleUrl &&
    character.fusionSampleUrl !== character.characterImageUrl
      ? externalizeBase64Image(character.fusionSampleUrl, "characters", {
          maxDimension: 900,
          quality: 82,
        })
      : Promise.resolve(null),
  ]);

  const finalCharImage = extCharImg || character.characterImageUrl;
  const finalFusionImage =
    character.fusionSampleUrl === character.characterImageUrl
      ? finalCharImage
      : extFusionImg || character.fusionSampleUrl || finalCharImage;

  const extVariantImgs = await Promise.all(
    rawVariants.map(async (variantUrl) => {
      if (variantUrl === character.characterImageUrl) return finalCharImage;
      if (
        character.fusionSampleUrl &&
        variantUrl === character.fusionSampleUrl
      ) {
        return finalFusionImage;
      }
      const ext = await externalizeBase64Image(variantUrl, "characters", {
        maxDimension: 1280,
        quality: 86,
      });
      return ext || variantUrl;
    }),
  );

  const finalVariantUrls = ensureAtLeastOneVariant(
    parseCharacterVariantUrls(null, extVariantImgs).slice(
      0,
      MAX_CHARACTER_VARIANTS,
    ),
    finalCharImage,
  );
  const finalLifestyleImage = finalVariantUrls[0] || "";

  const resolvedCategory = inferCharacterCategory({
    category: character.category,
    slug,
    name: character.name,
    universe: character.universe,
  });

  const lifestyleVal = serializeCharacterVariantUrls(finalVariantUrls);
  const preparedChar: FamousCharacter = {
    ...character,
    id: slug,
    category: resolvedCategory,
    characterImageUrl: finalCharImage,
    fusionSampleUrl: finalFusionImage,
    lifestylePreviewUrl: finalLifestyleImage,
    variantPreviewUrls: finalVariantUrls,
    isAvailable: character.isAvailable !== false,
  };
  const dbUpdatePayload = buildCharacterTemplateDbPayload(
    preparedChar,
    resolvedCategory,
    lifestyleVal,
  );
  const dbCreatePayload = buildCharacterTemplateDbPayload(
    preparedChar,
    resolvedCategory,
    lifestyleVal,
    0,
  );

  if (isDatabaseConfigured()) {
    const existingRow = await prisma.characterTemplate.findUnique({
      where: { slug },
      select: { character_image_url: true, style_blueprint: true },
    });
    const imageChanged =
      Boolean(existingRow?.character_image_url) &&
      existingRow!.character_image_url !== finalCharImage;
    if (
      imageChanged &&
      isStructuredVisualSpec(dbUpdatePayload.style_blueprint) &&
      dbUpdatePayload.style_blueprint === existingRow?.style_blueprint
    ) {
      dbUpdatePayload.style_blueprint = null;
    }
    await prisma.characterTemplate.upsert({
      where: { slug },
      update: dbUpdatePayload,
      create: {
        slug,
        ...dbCreatePayload,
      },
    });
    if (preparedChar.templateManifest) {
      const nextVersion =
        preparedChar.manifestVersion || TEMPLATE_MANIFEST_VERSION;
      await prisma
        .$executeRaw`
          UPDATE "character_templates"
          SET "template_manifest" = ${JSON.stringify(preparedChar.templateManifest)}::jsonb,
              "manifest_version" = ${nextVersion}
          WHERE "slug" = ${slug}
        `
        .catch(() => null);
    } else if (imageChanged || preparedChar.templateManifest === null) {
      await prisma
        .$executeRaw`
          UPDATE "character_templates"
          SET "template_manifest" = NULL,
              "manifest_version" = 0
          WHERE "slug" = ${slug}
        `
        .catch(() => null);
    }
    invalidateTemplateVisualSpecCache(slug);
    invalidateTemplateManifestCache(slug);
  }

  invalidateProductsCache();

  const resolvedMeta = resolveTemplateMeta(preparedChar);
  return {
    ...preparedChar,
    ...resolvedMeta,
    petSlots: subjectModeUsesDualSlots(resolvedMeta.subjectMode) ? 2 : 1,
  };
}

export async function toggleSingleCharacterTemplate(
  slug: string,
  isAvailable?: boolean,
): Promise<FamousCharacter | null> {
  const cleanSlug = String(slug || "").trim();
  if (!cleanSlug || !isDatabaseConfigured()) return null;

  const existing = await prisma.characterTemplate.findUnique({
    where: { slug: cleanSlug },
  });
  if (!existing) return null;

  const nextAvailable =
    typeof isAvailable === "boolean" ? isAvailable : !existing.is_available;

  const updated = await prisma.characterTemplate.update({
    where: { slug: cleanSlug },
    data: { is_available: nextAvailable },
  });

  invalidateProductsCache();
  return mapCharacterTemplateRowToCharacter(updated);
}

export async function deleteSingleCharacterTemplate(
  slug: string,
): Promise<boolean> {
  const cleanSlug = String(slug || "").trim();
  if (!cleanSlug || !isDatabaseConfigured()) return false;

  const deleted = await prisma.characterTemplate.deleteMany({
    where: { slug: cleanSlug },
  });

  if (deleted.count > 0) {
    // Limpiar también de la lista de pines manuales si estaba fijado
    try {
      const currentPinned = await getCharacterManualOrder();
      if (currentPinned.includes(cleanSlug)) {
        await saveCharacterManualOrder(
          currentPinned.filter((id) => id !== cleanSlug),
        );
      }
    } catch {}
    invalidateProductsCache();
    return true;
  }

  return false;
}

export async function updateProductCustomizationConfig(
  productId: string,
  updates: Partial<{
    title: string;
    description: string;
    base_price: number;
    stock: number;
    customization_config: ProductCustomizationConfig;
  }>,
): Promise<ProductRecord | null> {
  // Automatically externalize any base64 character images before writing to DB
  if (updates.customization_config?.characters) {
    updates.customization_config = {
      ...updates.customization_config,
      characters: await Promise.all(
        updates.customization_config.characters.map(async (ch) => {
          const rawVariants = parseCharacterVariantUrls(
            ch.lifestylePreviewUrl,
            ch.variantPreviewUrls,
          ).slice(0, MAX_CHARACTER_VARIANTS);
          const finalCharImg =
            (await externalizeBase64Image(ch.characterImageUrl, "characters", {
              maxDimension: 900,
              quality: 82,
            })) || ch.characterImageUrl;
          const finalFusionImg =
            ch.fusionSampleUrl === ch.characterImageUrl
              ? finalCharImg
              : (await externalizeBase64Image(ch.fusionSampleUrl, "characters", {
                  maxDimension: 900,
                  quality: 82,
                })) || ch.fusionSampleUrl;
          const externalizedVariants = ensureAtLeastOneVariant(
            parseCharacterVariantUrls(
              null,
              await Promise.all(
                rawVariants.map(async (vUrl) => {
                  if (vUrl === ch.characterImageUrl) return finalCharImg;
                  if (ch.fusionSampleUrl && vUrl === ch.fusionSampleUrl) {
                    return finalFusionImg;
                  }
                  const ext = await externalizeBase64Image(vUrl, "characters", {
                    maxDimension: 1280,
                    quality: 86,
                  });
                  return ext || vUrl;
                }),
              ),
            ).slice(0, MAX_CHARACTER_VARIANTS),
            finalCharImg,
          );
          return {
            ...ch,
            characterImageUrl: finalCharImg,
            fusionSampleUrl: finalFusionImg,
            lifestylePreviewUrl: externalizedVariants[0] || "",
            variantPreviewUrls: externalizedVariants,
          };
        }),
      ),
    };
  }

  // Automatically externalize any base64 frame images before writing to DB
  if (updates.customization_config?.frames) {
    updates.customization_config = {
      ...updates.customization_config,
      frames: await Promise.all(
        updates.customization_config.frames.map(async (fr) => {
          const rawImages = Array.isArray(fr.images)
            ? fr.images.filter(Boolean)
            : fr.imageUrl
              ? [fr.imageUrl]
              : [];
          const externalizedImages = (
            await Promise.all(
              rawImages.map(async (imgUrl) => {
                const ext = await externalizeBase64Image(imgUrl, "products", {
                  maxDimension: 900,
                  quality: 85,
                });
                return ext || imgUrl;
              }),
            )
          ).filter(Boolean);

          const primaryUrl = externalizedImages[0] || null;

          return {
            ...fr,
            imageUrl: primaryUrl,
            images: externalizedImages,
          };
        }),
      ),
    };
  }

  invalidateProductsCache();

  if (isDatabaseConfigured()) {
    try {
      const isUuid =
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
          productId,
        );
      let existingRow = isUuid
        ? await prisma.product.findUnique({ where: { id: productId } })
        : await prisma.product.findUnique({ where: { slug: productId } });

      if (!existingRow) {
        existingRow = await prisma.product.findUnique({
          where: { slug: DEFAULT_WALL_ART_PRODUCT.slug },
        });
      }

      const isTargetWallArt = isWallArtProductSlug(existingRow?.slug);
      const isTargetDuo = isDuoWallArtProductSlug(existingRow?.slug);
      const isTargetFotolienzoOrPencil =
        isFotolienzoProductSlug(existingRow?.slug) ||
        isPencilPortraitProductSlug(existingRow?.slug);

      const prevProductCfg =
        existingRow?.customization_config &&
        typeof existingRow.customization_config === "object" &&
        !Array.isArray(existingRow.customization_config)
          ? (existingRow.customization_config as Record<string, any>)
          : {};

      const isTargetWallArtCanvas = isWallArtCanvasProduct(
        existingRow
          ? {
              category: existingRow.category,
              variant_schema: (existingRow as any).variant_schema,
              slug: existingRow.slug,
            }
          : undefined,
      );

      const currentPriceDelta =
        typeof updates.customization_config?.priceDeltaPen === "number"
          ? updates.customization_config.priceDeltaPen
          : typeof prevProductCfg.priceDeltaPen === "number"
            ? prevProductCfg.priceDeltaPen
            : isTargetDuo
              ? 30
              : isFotolienzoProductSlug(existingRow?.slug)
                ? -30
                : 0;

      // 1. Persistencia normalizada en tabla maestra `catalog_frames` (exclusiva de familia `wall_art_canvas`)
      if (
        isTargetWallArtCanvas &&
        Array.isArray(updates.customization_config?.frames) &&
        updates.customization_config.frames.length > 0
      ) {
        const frameIds = new Set<string>();
        for (let i = 0; i < updates.customization_config.frames.length; i++) {
          const fr = updates.customization_config.frames[i];
          if (!fr?.id) continue;
          frameIds.add(fr.id);
          const imgs = Array.isArray(fr.images)
            ? fr.images.filter(Boolean)
            : fr.imageUrl
              ? [fr.imageUrl]
              : [];
          await prisma.catalogFrame.upsert({
            where: { id: fr.id },
            update: {
              name: fr.name,
              description: fr.description || null,
              price_modifier_pen: roundCurrency2(fr.priceModifierPen ?? 0),
              color_hex: fr.colorHex || "#1C1917",
              image_url: fr.imageUrl || imgs[0] || null,
              images: imgs as any,
              is_available: fr.isAvailable !== false,
              position: i,
            },
            create: {
              id: fr.id,
              name: fr.name,
              description: fr.description || null,
              price_modifier_pen: roundCurrency2(fr.priceModifierPen ?? 0),
              color_hex: fr.colorHex || "#1C1917",
              image_url: fr.imageUrl || imgs[0] || null,
              images: imgs as any,
              is_available: fr.isAvailable !== false,
              position: i,
            },
          });
        }
        if (frameIds.size > 0) {
          await prisma.catalogFrame.deleteMany({
            where: { id: { notIn: Array.from(frameIds) } },
          });
        }
      }

      // 2. Persistencia normalizada en tabla maestra `catalog_finishes` (exclusiva de familia `wall_art_canvas`)
      if (
        isTargetWallArtCanvas &&
        Array.isArray(updates.customization_config?.finishes) &&
        updates.customization_config.finishes.length > 0
      ) {
        const finishIds = new Set<string>();
        for (let i = 0; i < updates.customization_config.finishes.length; i++) {
          const fin = updates.customization_config.finishes[i];
          if (!fin?.id) continue;
          finishIds.add(fin.id);
          await prisma.catalogFinish.upsert({
            where: { id: fin.id },
            update: {
              name: fin.name,
              description: fin.description || null,
              price_modifier_pen: roundCurrency2(fin.priceModifierPen ?? 0),
              is_available: fin.isAvailable !== false,
              position: i,
            },
            create: {
              id: fin.id,
              name: fin.name,
              description: fin.description || null,
              price_modifier_pen: roundCurrency2(fin.priceModifierPen ?? 0),
              is_available: fin.isAvailable !== false,
              position: i,
            },
          });
        }
        if (finishIds.size > 0) {
          await prisma.catalogFinish.deleteMany({
            where: { id: { notIn: Array.from(finishIds) } },
          });
        }
      }

      // 3. Persistencia normalizada en tabla maestra `catalog_sizes` + overrides compactos solo si difiere de base + delta
      let nextSizeOverrides: Record<string, ProductSizePriceOverride> =
        prevProductCfg.sizePriceOverrides &&
        typeof prevProductCfg.sizePriceOverrides === "object"
          ? { ...prevProductCfg.sizePriceOverrides }
          : {};

      if (
        isTargetWallArtCanvas &&
        Array.isArray(updates.customization_config?.sizes) &&
        updates.customization_config.sizes.length > 0
      ) {
        const incomingSizes = updates.customization_config.sizes;
        const isBasePricingProduct = isTargetWallArt;

        if (isBasePricingProduct) {
          const sizeIds = new Set<string>();
          for (let i = 0; i < incomingSizes.length; i++) {
            const s = incomingSizes[i];
            if (!s?.id) continue;
            sizeIds.add(s.id);
            await prisma.catalogSize.upsert({
              where: { id: s.id },
              update: {
                tier: s.tier || s.label || "Estándar",
                label: s.label || s.cmDimensions,
                cm_dimensions: s.cmDimensions,
                inch_dimensions: s.inchDimensions || "",
                width_px: Number(s.baseWidthPx) || 2362,
                height_px: Number(s.baseHeightPx) || 3543,
                dpi: Number(s.dpi) || 300,
                recommended_use: s.recommendedUse || "",
                price_pen: roundCurrency2(s.pricePen ?? 160),
                compare_at_price_pen:
                  typeof s.compareAtPricePen === "number"
                    ? roundCurrency2(s.compareAtPricePen)
                    : null,
                is_available: s.isAvailable !== false,
                position: i,
              },
              create: {
                id: s.id,
                tier: s.tier || s.label || "Estándar",
                label: s.label || s.cmDimensions,
                cm_dimensions: s.cmDimensions,
                inch_dimensions: s.inchDimensions || "",
                width_px: Number(s.baseWidthPx) || 2362,
                height_px: Number(s.baseHeightPx) || 3543,
                dpi: Number(s.dpi) || 300,
                recommended_use: s.recommendedUse || "",
                price_pen: roundCurrency2(s.pricePen ?? 160),
                compare_at_price_pen:
                  typeof s.compareAtPricePen === "number"
                    ? roundCurrency2(s.compareAtPricePen)
                    : null,
                is_available: s.isAvailable !== false,
                position: i,
              },
            });
          }
          if (sizeIds.size > 0) {
            await prisma.catalogSize.deleteMany({
              where: { id: { notIn: Array.from(sizeIds) } },
            });
          }
          nextSizeOverrides = {};
        } else {
          // Producto derivado (Dúo, Fotolienzo, Retrato a Lápiz): asegura existencia en `catalog_sizes`
          // y guarda únicamente diferencias de precio/disponibilidad en `sizePriceOverrides`.
          const existingCanonical = await prisma.catalogSize.findMany({
            orderBy: { position: "asc" },
          });
          const canonicalMap = new Map(existingCanonical.map((c) => [c.id, c]));
          const recomputedOverrides: Record<string, ProductSizePriceOverride> =
            {};

          for (let i = 0; i < incomingSizes.length; i++) {
            const s = incomingSizes[i];
            if (!s?.id) continue;
            let baseRow = canonicalMap.get(s.id);
            if (!baseRow) {
              const baseAdjustedPrice = Math.max(
                0,
                roundCurrency2((s.pricePen ?? 160) - currentPriceDelta),
              );
              baseRow = await prisma.catalogSize.create({
                data: {
                  id: s.id,
                  tier: s.tier || s.label || "Estándar",
                  label: s.label || s.cmDimensions,
                  cm_dimensions: s.cmDimensions,
                  inch_dimensions: s.inchDimensions || "",
                  width_px: Number(s.baseWidthPx) || 2362,
                  height_px: Number(s.baseHeightPx) || 3543,
                  dpi: Number(s.dpi) || 300,
                  recommended_use: s.recommendedUse || "",
                  price_pen: baseAdjustedPrice,
                  compare_at_price_pen:
                    typeof s.compareAtPricePen === "number"
                      ? Math.max(
                          0,
                          roundCurrency2(
                            s.compareAtPricePen - currentPriceDelta,
                          ),
                        )
                      : null,
                  is_available: s.isAvailable !== false,
                  position: existingCanonical.length + i,
                },
              });
              canonicalMap.set(s.id, baseRow);
            }

            const expectedPrice = roundCurrency2(
              Number(baseRow.price_pen) + currentPriceDelta,
            );
            const actualPrice = roundCurrency2(s.pricePen ?? expectedPrice);
            const expectedCompare =
              baseRow.compare_at_price_pen != null
                ? roundCurrency2(
                    Number(baseRow.compare_at_price_pen) + currentPriceDelta,
                  )
                : null;
            const actualCompare =
              typeof s.compareAtPricePen === "number"
                ? roundCurrency2(s.compareAtPricePen)
                : null;

            const ov: ProductSizePriceOverride = {};
            if (actualPrice !== expectedPrice) ov.pricePen = actualPrice;
            if (actualCompare !== expectedCompare) {
              ov.compareAtPricePen = actualCompare;
            }
            if ((s.isAvailable !== false) !== baseRow.is_available) {
              ov.isAvailable = s.isAvailable !== false;
            }
            if (Object.keys(ov).length > 0) {
              recomputedOverrides[s.id] = ov;
            }
          }
          nextSizeOverrides = recomputedOverrides;
        }
      }

      // 4. Persistencia normalizada en tabla única `character_templates` (tanto Universal como Dúo)
      if (
        (isTargetWallArt || isTargetDuo) &&
        Array.isArray(updates.customization_config?.characters)
      ) {
        try {
          const chars = updates.customization_config.characters.filter((ch) =>
            isTargetDuo
              ? ch.subjectMode === "duo_pets" || isDuoCharacterId(ch.id)
              : ch.subjectMode !== "duo_pets" && !isDuoCharacterId(ch.id),
          );
          const currentSlugs = new Set<string>();

          for (let i = 0; i < chars.length; i++) {
            const ch = chars[i];
            const slug = ch.id || `char-${i}`;
            currentSlugs.add(slug);
            const resolvedCategory = inferCharacterCategory({
              category: ch.category,
              slug,
              name: ch.name,
              universe: ch.universe,
            });
            const lifestyleVal = serializeCharacterVariantUrls(
              ch.variantPreviewUrls,
              ch.lifestylePreviewUrl,
            );
            const payload = buildCharacterTemplateDbPayload(
              isTargetDuo ? { ...ch, subjectMode: "duo_pets" } : ch,
              resolvedCategory,
              lifestyleVal,
              i,
            );
            await prisma.characterTemplate.upsert({
              where: { slug },
              update: payload,
              create: { slug, ...payload },
            });
          }

          if (currentSlugs.size > 0) {
            await prisma.characterTemplate.deleteMany({
              where: isTargetDuo
                ? {
                    AND: [
                      {
                        OR: [
                          { subject_mode: "duo_pets" },
                          { slug: { startsWith: "duo-" } },
                        ],
                      },
                      { slug: { notIn: Array.from(currentSlugs) } },
                    ],
                  }
                : {
                    AND: [
                      { subject_mode: { not: "duo_pets" } },
                      { NOT: { slug: { startsWith: "duo-" } } },
                      { slug: { notIn: Array.from(currentSlugs) } },
                    ],
                  },
            });
          }
        } catch (charSyncErr) {
          console.warn("Error syncing characterTemplate:", charSyncErr);
        }
      }

      // 4b. Persistencia normalizada de colecciones de diseños en tabla relacional `portrait_collections`
      if (
        !isTargetFotolienzoOrPencil &&
        Array.isArray(updates.customization_config?.categories) &&
        updates.customization_config.categories.length > 0
      ) {
        try {
          const cleanCats = Array.from(
            new Set(
              updates.customization_config.categories
                .map((c) => String(c || "").trim())
                .filter(Boolean),
            ),
          );
          const keptIds = new Set<string>();
          for (let i = 0; i < cleanCats.length; i++) {
            const name = cleanCats[i];
            const id = slugifyCatalogCategoryId(name);
            keptIds.add(id);
            await prisma.portraitCollection.upsert({
              where: { id },
              update: { name, position: i, is_active: true },
              create: { id, name, position: i, is_active: true },
            });
          }
          if (keptIds.size > 0) {
            await prisma.portraitCollection.deleteMany({
              where: { id: { notIn: Array.from(keptIds) } },
            });
          }
        } catch (catSyncErr) {
          console.warn("Error syncing portraitCollection:", catSyncErr);
        }
      }

      // 5. En `products.customization_config` persistir SOLO configuración liviana específica del producto (cero redundancia;
      //    las promociones viven en `promotional_campaigns`, las colecciones en `portrait_collections` y los marcos/medidas/acabados en sus tablas maestras).
      const leanCustomizationConfig =
        updates.customization_config !== undefined
          ? {
              ...(isTargetWallArtCanvas
                ? { priceDeltaPen: currentPriceDelta }
                : {}),
              ...(isTargetWallArtCanvas &&
              Object.keys(nextSizeOverrides).length > 0
                ? { sizePriceOverrides: nextSizeOverrides }
                : {}),
            }
          : undefined;

      const updatedRow = existingRow
        ? await prisma.product.update({
            where: { id: existingRow.id },
            data: {
              ...(updates.title !== undefined ? { title: updates.title } : {}),
              ...(updates.description !== undefined
                ? { description: updates.description }
                : {}),
              ...(updates.base_price !== undefined
                ? { base_price: updates.base_price }
                : {}),
              ...(updates.stock !== undefined ? { stock: updates.stock } : {}),
              ...(leanCustomizationConfig !== undefined
                ? { customization_config: leanCustomizationConfig as any }
                : {}),
            },
            include: { images: { orderBy: { position: "asc" } } },
          })
        : await prisma.product.create({
            data: {
              title: updates.title ?? DEFAULT_WALL_ART_PRODUCT.title,
              slug: DEFAULT_WALL_ART_PRODUCT.slug,
              description:
                updates.description ?? DEFAULT_WALL_ART_PRODUCT.description,
              category: DEFAULT_WALL_ART_PRODUCT.category,
              base_price:
                updates.base_price ?? DEFAULT_WALL_ART_PRODUCT.base_price,
              status: DEFAULT_WALL_ART_PRODUCT.status,
              stock: updates.stock ?? DEFAULT_WALL_ART_PRODUCT.stock,
              specifications: DEFAULT_WALL_ART_PRODUCT.specifications as any,
              customization_config: (leanCustomizationConfig ?? {
                priceDeltaPen: 0,
              }) as any,
            },
            include: { images: { orderBy: { position: "asc" } } },
          });

      invalidateProductsCache();

      // Rehidratar inmediatamente desde las tablas normalizadas (100% consistente)
      const freshProducts = await getProducts(false);
      const mappedProduct =
        freshProducts.find(
          (p) => p.id === updatedRow.id || p.slug === updatedRow.slug,
        ) || freshProducts[0];

      if (mappedProduct) {
        void readLocalDb().then((db) => {
          const idx = db.products.findIndex((p) => p.id === productId);
          if (idx !== -1) {
            db.products[idx] = mappedProduct;
            writeLocalDb(db);
          }
        });
        return mappedProduct;
      }
    } catch (e) {
      console.warn("Prisma updateProductCustomizationConfig fallback:", e);
    }
  }
  const db = await readLocalDb();
  const idx = db.products.findIndex((p) => p.id === productId);
  if (idx === -1) return null;
  db.products[idx] = {
    ...db.products[idx],
    ...(updates.title !== undefined ? { title: updates.title } : {}),
    ...(updates.description !== undefined
      ? { description: updates.description }
      : {}),
    ...(updates.base_price !== undefined
      ? { base_price: updates.base_price }
      : {}),
    ...(updates.stock !== undefined ? { stock: updates.stock } : {}),
    ...(updates.customization_config !== undefined
      ? { customization_config: updates.customization_config }
      : {}),
    updated_at: new Date().toISOString(),
  };
  writeLocalDb(db);
  return db.products[idx];
}

// ═══════════════════════════════════════════════════════════════════════
// PORTRAIT CATEGORIES (`portrait_categories`) & COLLECTIONS (`portrait_collections`)
// ═══════════════════════════════════════════════════════════════════════

export interface PortraitCategoryRecord {
  id: string;
  parent_id: string | null;
  name: string;
  description: string | null;
  image_url: string | null;
  image_position: string;
  show_on_home: boolean;
  position: number;
  is_active: boolean;
}

export async function getPortraitCategories(
  onlyActive = false,
  options?: { includeSubcategories?: boolean },
): Promise<PortraitCategoryRecord[]> {
  if (!isDatabaseConfigured()) return [];
  const includeSubcategories = options?.includeSubcategories ?? false;
  try {
    const where: Record<string, unknown> = {};
    if (onlyActive) where.is_active = true;
    if (!includeSubcategories) where.parent_id = null;

    const rows = await prisma.portraitCategory.findMany({
      where: Object.keys(where).length > 0 ? where : undefined,
      orderBy: [{ position: "asc" }, { name: "asc" }],
    });
    return rows.map((r) => ({
      id: r.id,
      parent_id: r.parent_id ?? null,
      name: r.name,
      description: r.description,
      image_url: r.image_url ?? null,
      image_position: r.image_position || "object-top",
      show_on_home: r.show_on_home ?? true,
      position: r.position,
      is_active: r.is_active,
    }));
  } catch (err) {
    console.warn("getPortraitCategories fallback:", err);
    return [];
  }
}

export async function upsertPortraitCategory(input: {
  id?: string;
  parent_id?: string | null;
  name: string;
  description?: string | null;
  image_url?: string | null;
  image_position?: string;
  show_on_home?: boolean;
  position?: number;
  is_active?: boolean;
}): Promise<PortraitCategoryRecord | null> {
  if (!isDatabaseConfigured()) return null;
  const cleanName = input.name.trim();
  if (!cleanName) return null;

  const slugId =
    (input.id || "").trim() ||
    cleanName
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "");
  if (!slugId) return null;

  let resolvedImage: string | null | undefined = input.image_url;
  if (typeof resolvedImage === "string" && resolvedImage.startsWith("data:image/")) {
    try {
      resolvedImage = await externalizeBase64Image(resolvedImage, "categories", {
        maxDimension: 640,
        quality: 86,
      });
    } catch (err) {
      console.warn("Could not externalize portrait category image:", err);
    }
  } else if (typeof resolvedImage === "string") {
    resolvedImage = resolvedImage.trim() || null;
  }

  const existing = await prisma.portraitCategory.findUnique({
    where: { id: slugId },
  });
  const nextPosition =
    typeof input.position === "number"
      ? input.position
      : existing
        ? existing.position
        : await prisma.portraitCategory.count();

  const resolvedParentId =
    input.parent_id !== undefined
      ? typeof input.parent_id === "string" && input.parent_id.trim()
        ? input.parent_id.trim()
        : null
      : existing?.parent_id ?? null;

  const updateData: Record<string, unknown> = {
    name: cleanName,
  };
  if (input.parent_id !== undefined) {
    updateData.parent_id = resolvedParentId;
  }
  if (input.description !== undefined) {
    updateData.description =
      typeof input.description === "string"
        ? input.description.trim() || null
        : null;
  }
  if (resolvedImage !== undefined) {
    updateData.image_url = resolvedImage;
  }
  if (typeof input.image_position === "string" && input.image_position.trim()) {
    updateData.image_position = input.image_position.trim();
  }
  if (typeof input.show_on_home === "boolean") {
    updateData.show_on_home = input.show_on_home;
  }
  if (typeof input.position === "number") {
    updateData.position = input.position;
  }
  if (typeof input.is_active === "boolean") {
    updateData.is_active = input.is_active;
  }

  const row = await prisma.portraitCategory.upsert({
    where: { id: slugId },
    create: {
      id: slugId,
      parent_id: resolvedParentId,
      name: cleanName,
      description:
        typeof input.description === "string"
          ? input.description.trim() || null
          : null,
      image_url: resolvedImage ?? null,
      image_position: input.image_position?.trim() || "object-top",
      show_on_home:
        input.show_on_home ?? (resolvedParentId ? false : true),
      position: nextPosition,
      is_active: input.is_active ?? true,
    },
    update: updateData,
  });

  invalidateProductsCache();

  return {
    id: row.id,
    parent_id: row.parent_id ?? null,
    name: row.name,
    description: row.description,
    image_url: row.image_url ?? null,
    image_position: row.image_position || "object-top",
    show_on_home: row.show_on_home ?? true,
    position: row.position,
    is_active: row.is_active,
  };
}

export async function reorderPortraitCategories(
  orderedIds: string[],
): Promise<PortraitCategoryRecord[]> {
  if (!isDatabaseConfigured() || orderedIds.length === 0) {
    return getPortraitCategories(false, { includeSubcategories: true });
  }
  await prisma.$transaction(
    orderedIds.map((id, idx) =>
      prisma.portraitCategory.updateMany({
        where: { id },
        data: { position: idx },
      }),
    ),
  );
  invalidateProductsCache();
  return getPortraitCategories(false, { includeSubcategories: true });
}

export async function deletePortraitCategory(id: string): Promise<boolean> {
  if (!isDatabaseConfigured() || !id.trim()) return false;
  const cleanId = id.trim();
  await prisma.$transaction([
    prisma.portraitCategory.deleteMany({ where: { parent_id: cleanId } }),
    prisma.portraitCategory.delete({ where: { id: cleanId } }),
  ]);
  invalidateProductsCache();
  return true;
}

export async function getCatalogCategories(): Promise<CatalogCategoryRecord[]> {
  if (!isDatabaseConfigured()) return [];
  try {
    const rows = await prisma.portraitCollection.findMany({
      orderBy: [{ position: "asc" }, { name: "asc" }],
    });
    if (rows.length > 0) {
      return rows.map((r) => ({
        id: r.id,
        name: r.name,
        description: r.description,
        cover_image_url: r.cover_image_url ?? null,
        show_on_home: r.show_on_home ?? true,
        position: r.position,
        is_active: r.is_active,
      }));
    }
    return [];
  } catch (err) {
    console.warn("getCatalogCategories fallback:", err);
    return [];
  }
}

export const getPortraitCollections = getCatalogCategories;

export async function updateCatalogCategoryMeta(input: {
  name: string;
  description?: string | null;
  cover_image_url?: string | null;
  show_on_home?: boolean;
}): Promise<CatalogCategoryRecord | null> {
  if (!isDatabaseConfigured()) return null;
  const cleanName = input.name.trim();
  if (!cleanName) return null;
  const slugId = cleanName
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  if (!slugId) return null;

  let resolvedCover: string | null | undefined = input.cover_image_url;
  if (typeof resolvedCover === "string" && resolvedCover.startsWith("data:image/")) {
    try {
      resolvedCover = await externalizeBase64Image(
        resolvedCover,
        "categories",
        { maxDimension: 1200, quality: 86 },
      );
    } catch (err) {
      console.warn("Could not externalize category cover image:", err);
    }
  } else if (typeof resolvedCover === "string") {
    resolvedCover = resolvedCover.trim() || null;
  }

  const updateData: Record<string, unknown> = {};
  if (input.description !== undefined) {
    updateData.description =
      typeof input.description === "string" ? input.description.trim() || null : null;
  }
  if (resolvedCover !== undefined) {
    updateData.cover_image_url = resolvedCover;
  }
  if (typeof input.show_on_home === "boolean") {
    updateData.show_on_home = input.show_on_home;
  }

  const createPayload = {
    id: slugId,
    name: cleanName,
    description:
      typeof input.description === "string"
        ? input.description.trim() || null
        : null,
    cover_image_url: resolvedCover ?? null,
    show_on_home: input.show_on_home ?? true,
    is_active: true,
  };

  const row = await prisma.portraitCollection.upsert({
    where: { id: slugId },
    create: createPayload,
    update: updateData,
  });

  return {
    id: row.id,
    name: row.name,
    description: row.description,
    cover_image_url: row.cover_image_url ?? null,
    show_on_home: row.show_on_home ?? true,
    position: row.position,
    is_active: row.is_active,
  };
}

export async function getProductOptionGroups(
  productCategory?: string,
): Promise<ProductOptionGroupRecord[]> {
  if (!isDatabaseConfigured()) return [];
  const rows = await prisma.productOptionGroup.findMany({
    where: productCategory ? { product_category: productCategory } : undefined,
    include: {
      values: { orderBy: [{ position: "asc" }, { id: "asc" }] },
    },
    orderBy: [{ product_category: "asc" }, { position: "asc" }, { name: "asc" }],
  });
  return rows.map((g) => ({
    id: g.id,
    name: g.name,
    product_category: g.product_category,
    selection_type: g.selection_type === "multiple" ? "multiple" : "single",
    ui_style: (["pills", "swatches", "cards", "select"].includes(g.ui_style)
      ? g.ui_style
      : "pills") as ProductOptionGroupRecord["ui_style"],
    is_required: g.is_required,
    position: g.position,
    is_active: g.is_active,
    values: g.values.map((v) => ({
      id: v.id,
      group_id: v.group_id,
      label: v.label,
      description: v.description,
      sku_code: v.sku_code,
      price_modifier_pen: Number(v.price_modifier_pen),
      compare_at_modifier_pen:
        v.compare_at_modifier_pen != null
          ? Number(v.compare_at_modifier_pen)
          : null,
      color_hex: v.color_hex,
      image_url: v.image_url,
      metadata:
        v.metadata && typeof v.metadata === "object"
          ? (v.metadata as Record<string, any>)
          : {},
      is_available: v.is_available,
      position: v.position,
    })),
  }));
}

export interface UpsertProductOptionGroupInput {
  id?: string;
  name: string;
  product_category: string;
  selection_type?: "single" | "multiple";
  ui_style?: "pills" | "swatches" | "cards" | "select";
  is_required?: boolean;
  position?: number;
  is_active?: boolean;
  values: Array<{
    id?: string;
    label: string;
    description?: string | null;
    sku_code?: string | null;
    price_modifier_pen?: number;
    compare_at_modifier_pen?: number | null;
    color_hex?: string | null;
    image_url?: string | null;
    metadata?: Record<string, any>;
    is_available?: boolean;
  }>;
}

export async function upsertProductOptionGroup(
  input: UpsertProductOptionGroupInput,
): Promise<ProductOptionGroupRecord> {
  if (!isDatabaseConfigured()) {
    throw new Error("Base de datos no configurada.");
  }
  const cleanCategory =
    String(input.product_category || "accessories")
      .trim()
      .toLowerCase() || "accessories";
  const groupId =
    input.id?.trim() ||
    `${cleanCategory}-${slugifyCatalogCategoryId(input.name)}`;

  await prisma.productOptionGroup.upsert({
    where: { id: groupId },
    update: {
      name: input.name.trim(),
      product_category: cleanCategory,
      selection_type:
        input.selection_type === "multiple" ? "multiple" : "single",
      ui_style: input.ui_style || "pills",
      is_required: input.is_required !== false,
      position: typeof input.position === "number" ? input.position : 0,
      is_active: input.is_active !== false,
    },
    create: {
      id: groupId,
      name: input.name.trim(),
      product_category: cleanCategory,
      selection_type:
        input.selection_type === "multiple" ? "multiple" : "single",
      ui_style: input.ui_style || "pills",
      is_required: input.is_required !== false,
      position: typeof input.position === "number" ? input.position : 0,
      is_active: input.is_active !== false,
    },
  });

  const keptValueIds = new Set<string>();
  const rawValues = Array.isArray(input.values) ? input.values : [];
  for (let i = 0; i < rawValues.length; i++) {
    const val = rawValues[i];
    if (!val?.label?.trim()) continue;
    const valId =
      val.id?.trim() || `${groupId}-${slugifyCatalogCategoryId(val.label)}`;
    keptValueIds.add(valId);
    const externalizedImg = val.image_url
      ? (await externalizeBase64Image(val.image_url, "products", {
          maxDimension: 900,
          quality: 85,
        })) || val.image_url
      : null;

    await prisma.productOptionValue.upsert({
      where: { id: valId },
      update: {
        group_id: groupId,
        label: val.label.trim(),
        description: val.description || null,
        sku_code: val.sku_code || null,
        price_modifier_pen: roundCurrency2(val.price_modifier_pen ?? 0),
        compare_at_modifier_pen:
          typeof val.compare_at_modifier_pen === "number"
            ? roundCurrency2(val.compare_at_modifier_pen)
            : null,
        color_hex: val.color_hex || null,
        image_url: externalizedImg,
        metadata: (val.metadata || {}) as any,
        is_available: val.is_available !== false,
        position: i,
      },
      create: {
        id: valId,
        group_id: groupId,
        label: val.label.trim(),
        description: val.description || null,
        sku_code: val.sku_code || null,
        price_modifier_pen: roundCurrency2(val.price_modifier_pen ?? 0),
        compare_at_modifier_pen:
          typeof val.compare_at_modifier_pen === "number"
            ? roundCurrency2(val.compare_at_modifier_pen)
            : null,
        color_hex: val.color_hex || null,
        image_url: externalizedImg,
        metadata: (val.metadata || {}) as any,
        is_available: val.is_available !== false,
        position: i,
      },
    });
  }

  if (keptValueIds.size > 0) {
    await prisma.productOptionValue.deleteMany({
      where: {
        group_id: groupId,
        id: { notIn: Array.from(keptValueIds) },
      },
    });
  }

  invalidateProductsCache();
  const list = await getProductOptionGroups(cleanCategory);
  const found = list.find((g) => g.id === groupId);
  if (!found) {
    throw new Error("No se pudo recuperar el grupo de opciones guardado.");
  }
  return found;
}

export async function deleteProductOptionGroup(groupId: string): Promise<void> {
  if (!isDatabaseConfigured()) return;
  await prisma.productOptionGroup.delete({ where: { id: groupId } });
  invalidateProductsCache();
}

export async function assignOptionGroupsToProduct(
  productId: string,
  assignments: Array<{
    groupId: string;
    position?: number;
    priceOverrides?: Record<
      string,
      { priceModifierPen?: number; isAvailable?: boolean }
    >;
  }>,
): Promise<ProductRecord | null> {
  if (!isDatabaseConfigured()) return null;
  const keptGroupIds = new Set<string>();
  for (let i = 0; i < assignments.length; i++) {
    const a = assignments[i];
    if (!a?.groupId) continue;
    keptGroupIds.add(a.groupId);
    await prisma.productOptionAssignment.upsert({
      where: {
        product_id_group_id: {
          product_id: productId,
          group_id: a.groupId,
        },
      },
      update: {
        position: typeof a.position === "number" ? a.position : i,
        price_overrides: (a.priceOverrides ?? null) as any,
      },
      create: {
        product_id: productId,
        group_id: a.groupId,
        position: typeof a.position === "number" ? a.position : i,
        price_overrides: (a.priceOverrides ?? null) as any,
      },
    });
  }

  await prisma.productOptionAssignment.deleteMany({
    where: {
      product_id: productId,
      ...(keptGroupIds.size > 0
        ? { group_id: { notIn: Array.from(keptGroupIds) } }
        : {}),
    },
  });

  invalidateProductsCache();
  const fresh = await getProducts(false);
  return fresh.find((p) => p.id === productId) || null;
}

export interface CreateCatalogProductInput {
  title: string;
  slug: string;
  description?: string | null;
  category: string;
  product_type?: string;
  variant_schema?: ProductVariantSchema;
  creation_mode?: ProductCreationMode;
  fulfillment_type?: ProductFulfillmentType;
  base_price: number;
  status?: "active" | "inactive" | "archived";
  stock?: number;
  priceDeltaPen?: number;
  optionGroupIds?: string[];
}

export async function createCatalogProduct(
  input: CreateCatalogProductInput,
): Promise<ProductRecord> {
  if (!isDatabaseConfigured()) {
    throw new Error("Base de datos no configurada.");
  }
  const cleanSlug = slugifyCatalogCategoryId(input.slug || input.title);
  const cleanCategory =
    String(input.category || "accessories")
      .trim()
      .toLowerCase() || "accessories";
  const variantSchema = normalizeVariantSchema(
    input.variant_schema,
    cleanCategory,
  );
  const creationMode = normalizeCreationMode(input.creation_mode, cleanSlug);
  const fulfillmentType = normalizeFulfillmentType(
    input.fulfillment_type,
    cleanCategory,
  );
  const productType =
    input.product_type?.trim() || cleanSlug.replace(/-/g, "_");

  const created = await prisma.product.create({
    data: {
      title: input.title.trim(),
      slug: cleanSlug,
      description: input.description?.trim() || null,
      category: cleanCategory,
      product_type: productType,
      variant_schema: variantSchema,
      creation_mode: creationMode,
      fulfillment_type: fulfillmentType,
      base_price: roundCurrency2(Math.max(0, Number(input.base_price) || 0)),
      status: input.status || "inactive",
      stock: typeof input.stock === "number" ? input.stock : 999,
      specifications: {},
      customization_config:
        variantSchema === "wall_art_canvas"
          ? ({ priceDeltaPen: Number(input.priceDeltaPen) || 0 } as any)
          : ({} as any),
    },
  });

  if (
    variantSchema === "option_groups" &&
    Array.isArray(input.optionGroupIds) &&
    input.optionGroupIds.length > 0
  ) {
    await assignOptionGroupsToProduct(
      created.id,
      input.optionGroupIds.map((groupId, idx) => ({ groupId, position: idx })),
    );
  }

  invalidateProductsCache();
  const fresh = await getProducts(false);
  const hydrated = fresh.find((p) => p.id === created.id);
  if (!hydrated) {
    throw new Error("No se pudo hidratar el producto recién creado.");
  }
  return hydrated;
}

// ═══════════════════════════════════════════════════════════════════════
// PROMOTIONAL CAMPAIGNS CRUD (1 campaña -> Toda la tienda / Familias / Productos)
// ═══════════════════════════════════════════════════════════════════════

export async function getPromotionalCampaigns(): Promise<
  PromotionalCampaignRecord[]
> {
  if (!isDatabaseConfigured()) return [];
  const rows = await prisma.promotionalCampaign.findMany({
    orderBy: [{ priority: "desc" }, { created_at: "desc" }],
  });
  return rows.map(mapPromotionalCampaignRow);
}

export interface UpsertPromotionalCampaignInput {
  id?: string;
  name: string;
  type: "percentage" | "fixed";
  value: number;
  target_scope: CampaignTargetScope;
  target_families?: string[];
  target_product_ids?: string[];
  size_scope?: "all" | "selected";
  size_ids?: string[];
  ends_at?: string | null;
  allow_coupon_stacking?: boolean;
  is_active?: boolean;
  priority?: number;
}

export async function upsertPromotionalCampaign(
  input: UpsertPromotionalCampaignInput,
): Promise<PromotionalCampaignRecord> {
  if (!isDatabaseConfigured()) {
    throw new Error("Base de datos no configurada.");
  }
  const targetScope: CampaignTargetScope =
    input.target_scope === "all_store" || input.target_scope === "products"
      ? input.target_scope
      : "family";
  const type = input.type === "fixed" ? "fixed" : "percentage";
  const rawVal = roundCurrency2(Math.max(0.01, Number(input.value) || 0));
  const value = type === "percentage" ? Math.min(90, rawVal) : rawVal;
  const sizeScope = input.size_scope === "selected" ? "selected" : "all";

  const payload = {
    name: input.name.trim() || "Promoción de Temporada",
    type,
    value,
    target_scope: targetScope,
    target_families:
      targetScope === "family" && Array.isArray(input.target_families)
        ? Array.from(
            new Set(
              input.target_families
                .map((f) => String(f || "").trim().toLowerCase())
                .filter(Boolean),
            ),
          )
        : [],
    target_product_ids:
      targetScope === "products" && Array.isArray(input.target_product_ids)
        ? Array.from(
            new Set(
              input.target_product_ids
                .map((id) => String(id || "").trim())
                .filter(Boolean),
            ),
          )
        : [],
    size_scope: sizeScope,
    size_ids:
      sizeScope === "selected" && Array.isArray(input.size_ids)
        ? Array.from(
            new Set(
              input.size_ids.map((id) => String(id || "").trim()).filter(Boolean),
            ),
          )
        : [],
    ends_at: input.ends_at?.trim() ? input.ends_at.trim().slice(0, 10) : null,
    allow_coupon_stacking: Boolean(input.allow_coupon_stacking),
    is_active: input.is_active !== false,
    priority: typeof input.priority === "number" ? input.priority : 10,
  };

  const saved = input.id
    ? await prisma.promotionalCampaign.update({
        where: { id: input.id },
        data: payload,
      })
    : await prisma.promotionalCampaign.create({
        data: payload,
      });

  invalidateProductsCache();
  return mapPromotionalCampaignRow(saved);
}

export async function togglePromotionalCampaign(
  id: string,
  isActive: boolean,
): Promise<PromotionalCampaignRecord> {
  if (!isDatabaseConfigured()) {
    throw new Error("Base de datos no configurada.");
  }
  const updated = await prisma.promotionalCampaign.update({
    where: { id },
    data: { is_active: Boolean(isActive) },
  });
  invalidateProductsCache();
  return mapPromotionalCampaignRow(updated);
}

export async function deletePromotionalCampaign(id: string): Promise<void> {
  if (!isDatabaseConfigured()) return;
  await prisma.promotionalCampaign.delete({ where: { id } });
  invalidateProductsCache();
}

export async function reorderWallArtCharacters(
  orderedSlugs: string[],
  pinnedSlugs?: string[],
): Promise<{ orderedIds: string[]; pinnedIds: string[] }> {
  const uniqueSlugs = Array.from(
    new Set(
      orderedSlugs
        .map((s) => String(s || "").trim())
        .filter((s) => s.length > 0),
    ),
  );

  // Guardar la lista de personajes con orden manual prioritario (Drag & Drop)
  const savedPinned =
    pinnedSlugs !== undefined
      ? await saveCharacterManualOrder(pinnedSlugs)
      : await saveCharacterManualOrder(uniqueSlugs);

  invalidateProductsCache();

  if (isDatabaseConfigured()) {
    const [allRows, engagementMap] = await Promise.all([
      prisma.characterTemplate.findMany({
        orderBy: [{ created_at: "desc" }],
        select: { slug: true, created_at: true },
      }),
      getCharacterEngagementStats(),
    ]);

    const sortedRows = sortCharactersByPriority(
      allRows.map((r) => ({ id: r.slug, createdAt: r.created_at })),
      engagementMap,
      savedPinned,
    );
    const finalOrder = sortedRows.map((r) => r.id);

    if (finalOrder.length > 0) {
      // Una sola transacción sincroniza position con la jerarquía final (Manual -> Likes DESC -> Recientes DESC)
      await prisma.$transaction(
        finalOrder.map((slug, idx) =>
          prisma.characterTemplate.updateMany({
            where: { slug },
            data: { position: idx },
          }),
        ),
      );
    }
    invalidateProductsCache();

    // Sincronizar fallback local sin bloquear la respuesta
    void readLocalDb().then((db) => {
      const prod = db.products.find((p) => isWallArtProductSlug(p.slug));
      if (prod?.customization_config?.characters) {
        const orderMap = new Map(finalOrder.map((s, idx) => [s, idx]));
        prod.customization_config.characters = [
          ...prod.customization_config.characters,
        ].sort((a, b) => {
          const pa = orderMap.has(a.id) ? (orderMap.get(a.id) as number) : 9999;
          const pb = orderMap.has(b.id) ? (orderMap.get(b.id) as number) : 9999;
          return pa - pb;
        });
        writeLocalDb(db);
      }
    });

    return { orderedIds: finalOrder, pinnedIds: savedPinned };
  }

  return { orderedIds: uniqueSlugs, pinnedIds: savedPinned };
}

export async function getPlatformSettings(): Promise<PlatformSettingsMap> {
  const now = Date.now();
  if (memCache.settings && memCache.settings.expiresAt > now) {
    return memCache.settings.data;
  }

  const deepMergeSettings = (source?: any): PlatformSettingsMap => {
    const raw = source || {};
    const rawPay = raw.PAYMENT_METHODS_CONFIG || {};
    const rawShip = raw.SHIPPING_RATES_CONFIG || {};
    const rawAdmin = raw.ADMIN_NOTIFICATION_EMAILS || {};
    const rawOps = raw.OPERATIONS_CONFIG || {};
    const defaultOps = DEFAULT_PLATFORM_SETTINGS.OPERATIONS_CONFIG!;
    const parsedCountries: string[] = Array.isArray(rawOps.active_countries)
      ? Array.from(
          new Set<string>(
            rawOps.active_countries
              .map((c: unknown) =>
                typeof c === "string" ? c.trim().toUpperCase() : "",
              )
              .filter((c: string) => /^[A-Z]{2}$/.test(c)),
          ),
        )
      : [];
    const parsedRetention = Number(rawOps.unpurchased_job_retention_days);

    return {
      PAYMENT_METHODS_CONFIG: {
        advance_percentage:
          typeof rawPay.advance_percentage === "number"
            ? rawPay.advance_percentage
            : DEFAULT_PLATFORM_SETTINGS.PAYMENT_METHODS_CONFIG
                .advance_percentage,
        yape: {
          enabled:
            rawPay.yape?.enabled ??
            DEFAULT_PLATFORM_SETTINGS.PAYMENT_METHODS_CONFIG.yape.enabled,
          phone:
            rawPay.yape?.phone ||
            DEFAULT_PLATFORM_SETTINGS.PAYMENT_METHODS_CONFIG.yape.phone,
          holder_name:
            rawPay.yape?.holder_name ||
            rawPay.bank_transfer?.holder_name ||
            DEFAULT_PLATFORM_SETTINGS.PAYMENT_METHODS_CONFIG.yape.holder_name,
          qr_url:
            rawPay.yape?.qr_url ||
            DEFAULT_PLATFORM_SETTINGS.PAYMENT_METHODS_CONFIG.yape.qr_url,
        },
        plin: {
          enabled:
            rawPay.plin?.enabled ??
            DEFAULT_PLATFORM_SETTINGS.PAYMENT_METHODS_CONFIG.plin.enabled,
          phone:
            rawPay.plin?.phone ||
            DEFAULT_PLATFORM_SETTINGS.PAYMENT_METHODS_CONFIG.plin.phone,
          holder_name:
            rawPay.plin?.holder_name ||
            rawPay.bank_transfer?.holder_name ||
            DEFAULT_PLATFORM_SETTINGS.PAYMENT_METHODS_CONFIG.plin.holder_name,
          qr_url:
            rawPay.plin?.qr_url ||
            DEFAULT_PLATFORM_SETTINGS.PAYMENT_METHODS_CONFIG.plin.qr_url,
        },
        bank_transfer: {
          enabled:
            rawPay.bank_transfer?.enabled ??
            DEFAULT_PLATFORM_SETTINGS.PAYMENT_METHODS_CONFIG.bank_transfer
              .enabled,
          bank_name:
            rawPay.bank_transfer?.bank_name ||
            DEFAULT_PLATFORM_SETTINGS.PAYMENT_METHODS_CONFIG.bank_transfer
              .bank_name,
          account_number:
            rawPay.bank_transfer?.account_number ||
            DEFAULT_PLATFORM_SETTINGS.PAYMENT_METHODS_CONFIG.bank_transfer
              .account_number,
          cci:
            rawPay.bank_transfer?.cci ||
            DEFAULT_PLATFORM_SETTINGS.PAYMENT_METHODS_CONFIG.bank_transfer.cci,
          holder_name:
            rawPay.bank_transfer?.holder_name ||
            DEFAULT_PLATFORM_SETTINGS.PAYMENT_METHODS_CONFIG.bank_transfer
              .holder_name,
          ruc:
            rawPay.bank_transfer?.ruc ||
            DEFAULT_PLATFORM_SETTINGS.PAYMENT_METHODS_CONFIG.bank_transfer.ruc,
        },
      },
      SHIPPING_RATES_CONFIG: {
        lima_metropolitana_pen:
          typeof rawShip.lima_metropolitana_pen === "number"
            ? rawShip.lima_metropolitana_pen
            : DEFAULT_PLATFORM_SETTINGS.SHIPPING_RATES_CONFIG
                .lima_metropolitana_pen,
        provincias_pen:
          typeof rawShip.provincias_pen === "number"
            ? rawShip.provincias_pen
            : DEFAULT_PLATFORM_SETTINGS.SHIPPING_RATES_CONFIG.provincias_pen,
        estimated_manufacturing_days:
          rawShip.estimated_manufacturing_days ||
          DEFAULT_PLATFORM_SETTINGS.SHIPPING_RATES_CONFIG
            .estimated_manufacturing_days,
      },
      ADMIN_NOTIFICATION_EMAILS: {
        emails:
          Array.isArray(rawAdmin.emails) && rawAdmin.emails.length > 0
            ? rawAdmin.emails
            : DEFAULT_PLATFORM_SETTINGS.ADMIN_NOTIFICATION_EMAILS.emails,
        supplier_email:
          typeof rawAdmin.supplier_email === "string" &&
          rawAdmin.supplier_email.trim().includes("@")
            ? rawAdmin.supplier_email.trim().toLowerCase()
            : DEFAULT_PLATFORM_SETTINGS.ADMIN_NOTIFICATION_EMAILS
                .supplier_email,
        whatsapp_support:
          rawAdmin.whatsapp_support ||
          DEFAULT_PLATFORM_SETTINGS.ADMIN_NOTIFICATION_EMAILS.whatsapp_support,
      },
      OPERATIONS_CONFIG: {
        active_countries:
          parsedCountries.length > 0
            ? parsedCountries
            : defaultOps.active_countries.length > 0
              ? defaultOps.active_countries
              : ["PE"],
        unpurchased_job_retention_days:
          Number.isFinite(parsedRetention) && parsedRetention >= 1
            ? Math.min(365, Math.floor(parsedRetention))
            : defaultOps.unpurchased_job_retention_days,
      },
    };
  };

  if (isDatabaseConfigured()) {
    try {
      const rows = await prisma.platformSetting.findMany();
      if (rows.length > 0) {
        const rawMap: Record<string, any> = {};
        for (const row of rows) {
          rawMap[row.key] = row.value;
        }
        const merged = deepMergeSettings(rawMap);
        memCache.settings = { data: merged, expiresAt: now + CACHE_TTL_MS };
        return merged;
      }
    } catch (e) {
      console.warn("Prisma getPlatformSettings fallback:", e);
    }
  }
  const db = await readLocalDb();
  const fallbackSettings = deepMergeSettings(db.platform_settings);
  memCache.settings = { data: fallbackSettings, expiresAt: now + CACHE_TTL_MS };
  return fallbackSettings;
}

export async function updatePlatformSettings(
  partial: Partial<PlatformSettingsMap>,
  updatedBy?: string,
): Promise<PlatformSettingsMap> {
  invalidateSettingsCache();

  if (isDatabaseConfigured()) {
    try {
      const ops = Object.entries(partial)
        .filter(([, value]) => Boolean(value))
        .map(([key, value]) =>
          prisma.platformSetting.upsert({
            where: { key },
            update: { value: value as any, updated_by: updatedBy || null },
            create: {
              key,
              value: value as any,
              category: "general",
              updated_by: updatedBy || null,
            },
          }),
        );
      if (ops.length > 0) {
        await prisma.$transaction(ops);
      }
    } catch (e) {
      console.warn("Prisma updatePlatformSettings fallback:", e);
    }
  }
  const db = await readLocalDb();
  db.platform_settings = {
    ...db.platform_settings,
    ...partial,
  };
  writeLocalDb(db);
  memCache.settings = {
    data: db.platform_settings,
    expiresAt: Date.now() + CACHE_TTL_MS,
  };
  return db.platform_settings;
}

// ═══════════════════════════════════════════════════════════════════════
// EMAIL QUEUE REPOSITORY & NOTIFICATION DISPATCHER
// ═══════════════════════════════════════════════════════════════════════

export async function enqueueEmail(input: {
  to_email: string;
  subject: string;
  template: string;
  data: Record<string, any>;
  cc?: string[];
}): Promise<EmailQueueRecord> {
  const now = new Date().toISOString();
  const safeData = {
    ...input.data,
    ...(input.data?.customizations
      ? {
          customizations: stripHeavyFieldsForEmailData(
            input.data.customizations,
          ),
        }
      : {}),
  };

  const dispatchResult = await dispatchEmailWithResend({
    to: input.to_email,
    cc: input.cc,
    subject: input.subject,
    template: input.template,
    data: safeData,
  });

  const record: EmailQueueRecord = {
    id: crypto.randomUUID(),
    to_email: input.to_email,
    subject: input.subject,
    template: input.template,
    data: safeData,
    cc: input.cc || [],
    status: dispatchResult.sent
      ? "sent"
      : dispatchResult.simulated
        ? "pending"
        : "pending",
    attempts: dispatchResult.sent ? 1 : 0,
    max_attempts: 3,
    last_error: dispatchResult.error || null,
    created_at: now,
    updated_at: now,
  };

  if (isDatabaseConfigured()) {
    try {
      await prisma.emailQueue.create({
        data: {
          id: record.id,
          to_email: record.to_email,
          subject: record.subject,
          template: record.template,
          data: record.data as any,
          cc: record.cc,
          status: record.status,
          attempts: record.attempts,
          max_attempts: record.max_attempts,
          last_error: record.last_error,
        },
      });
    } catch (e) {
      console.warn("Prisma enqueueEmail fallback:", e);
    }
  }

  void readLocalDb().then((db) => {
    db.email_queue.unshift(record);
    writeLocalDb(db);
  });
  return record;
}

/**
 * Despacha un correo previamente encolado (Patrón Outbox) fuera de la transacción SQL.
 */
export async function dispatchQueuedEmailById(emailId: string): Promise<void> {
  if (!isDatabaseConfigured() || !emailId) return;
  try {
    const row = await prisma.emailQueue.findUnique({ where: { id: emailId } });
    if (!row || row.status !== "pending") return;

    const dispatchResult = await dispatchEmailWithResend({
      to: row.to_email,
      cc: row.cc,
      subject: row.subject,
      template: row.template,
      data: (row.data as Record<string, any>) || {},
    });

    await prisma.emailQueue.update({
      where: { id: emailId },
      data: {
        status: dispatchResult.sent ? "sent" : "pending",
        attempts: { increment: 1 },
        last_error: dispatchResult.error || null,
      },
    });
  } catch (err) {
    console.warn(`[dispatchQueuedEmailById] Outbox email ${emailId} warning:`, err);
  }
}

export async function getEmailQueue(limit = 50): Promise<EmailQueueRecord[]> {
  if (isDatabaseConfigured()) {
    try {
      const rows = await prisma.emailQueue.findMany({
        orderBy: { created_at: "desc" },
        take: limit,
      });
      if (rows.length > 0) {
        return rows.map((r) => ({
          id: r.id,
          to_email: r.to_email,
          subject: r.subject,
          template: r.template,
          data: (r.data as Record<string, any>) || {},
          cc: r.cc,
          status: r.status as "pending" | "sent" | "failed",
          attempts: r.attempts,
          max_attempts: r.max_attempts,
          last_error: r.last_error,
          created_at: r.created_at.toISOString(),
          updated_at: r.updated_at.toISOString(),
        }));
      }
    } catch (e) {
      console.warn("Prisma getEmailQueue fallback:", e);
    }
  }
  const db = await readLocalDb();
  return db.email_queue.slice(0, limit);
}

// ═══════════════════════════════════════════════════════════════════════
// ORDERS, 50/50 PAYMENTS & 3-STEP LOGISTICS TRACKING
// ═══════════════════════════════════════════════════════════════════════

export function mapPrismaOrderToRecord(o: any): OrderRecord {
  return {
    id: o.id,
    order_code: o.order_code,
    tracking_id: o.tracking_id,
    buyer_id: o.buyer_id,
    status: o.status as OrderStatus,
    payment_status: o.payment_status as PaymentStatus,
    payment_method: o.payment_method as PaymentMethod,
    subtotal: Number(o.subtotal),
    shipping_cost: Number(o.shipping_cost),
    tax_amount: Number(o.tax_amount),
    total_amount: Number(o.total_amount),
    advance_amount: Number(o.advance_amount),
    remaining_amount: Number(o.remaining_amount),
    notes: o.notes,
    manufacturing_started_at:
      o.manufacturing_started_at?.toISOString?.() ||
      o.manufacturing_started_at ||
      null,
    shipped_at: o.shipped_at?.toISOString?.() || o.shipped_at || null,
    delivered_at: o.delivered_at?.toISOString?.() || o.delivered_at || null,
    completed_at: o.completed_at?.toISOString?.() || o.completed_at || null,
    created_at: o.created_at?.toISOString?.() || o.created_at,
    updated_at: o.updated_at?.toISOString?.() || o.updated_at,
    shipping: o.shipping || null,
    invoice: o.invoice || null,
    packages: (o.packages || []).map((pkg: any) => ({
      ...pkg,
      subtotal: Number(pkg.subtotal),
      estimated_delivery:
        pkg.estimated_delivery?.toISOString?.() ||
        pkg.estimated_delivery ||
        null,
      items: (pkg.items || []).map((it: any) => ({
        ...it,
        product_type: resolveProductType({
          productType: it.product_type || it.customizations?.product_type,
          themeId: it.customizations?.theme_id,
        }),
        unit_price: Number(it.unit_price),
        subtotal: Number(it.subtotal),
      })),
    })),
    paymentTransactions: (o.paymentTransactions || []).map((pt: any) => ({
      ...pt,
      amount: Number(pt.amount),
      raw_metadata:
        pt.raw_metadata && typeof pt.raw_metadata === "object"
          ? (pt.raw_metadata as Record<string, unknown>)
          : null,
      verified_at: pt.verified_at?.toISOString?.() || pt.verified_at || null,
      created_at: pt.created_at?.toISOString?.() || pt.created_at,
    })),
    reviews: (o.reviews || []).map((rev: any) => ({
      ...rev,
      created_at: rev.created_at?.toISOString?.() || rev.created_at,
    })),
  };
}

/**
 * Garantiza que exista un buyer_id válido en la tabla profiles de PostgreSQL
 * antes de insertar o sincronizar una orden (evita violación de FK orders_buyer_id_fkey).
 */
async function ensureValidBuyerIdInDatabase(
  candidateBuyerId: string,
  shippingInfo?: {
    email?: string | null;
    name?: string | null;
    phone?: string | null;
  } | null,
): Promise<string> {
  if (!isDatabaseConfigured()) return candidateBuyerId;
  try {
    const byId = await prisma.profile.findUnique({
      where: { id: candidateBuyerId },
    });
    if (byId) return byId.id;

    const cleanEmail = shippingInfo?.email?.trim().toLowerCase();
    if (cleanEmail) {
      const byEmail = await prisma.profile.findUnique({
        where: { email: cleanEmail },
      });
      if (byEmail) return byEmail.id;

      const created = await prisma.profile.create({
        data: {
          id: candidateBuyerId,
          email: cleanEmail,
          name: shippingInfo?.name?.trim() || "Cliente Apolena",
          phone: shippingInfo?.phone?.trim() || null,
          role: resolveUserRole(cleanEmail, "user"),
        },
      });
      return created.id;
    }

    const fallbackProfile = await prisma.profile.findFirst({
      orderBy: { created_at: "asc" },
    });
    if (fallbackProfile) return fallbackProfile.id;
  } catch (e) {
    console.warn("ensureValidBuyerIdInDatabase warning:", e);
  }
  return candidateBuyerId;
}

/**
 * Garantiza que exista un product_id válido en la tabla products de PostgreSQL
 * antes de insertar order_items (evita violación de FK order_items_product_id_fkey).
 */
async function ensureValidProductIdInDatabase(
  candidateProductId?: string | null,
  productType?: string | null,
): Promise<string> {
  const isFotolienzo =
    productType === "fotolienzo" ||
    candidateProductId === "fotolienzo" ||
    candidateProductId === DEFAULT_FOTOLIENZO_PRODUCT.id;
  const isPencilPortrait =
    productType === "retrato_lapiz" ||
    productType === "retrato-a-lapiz" ||
    candidateProductId === "retrato-a-lapiz" ||
    candidateProductId === DEFAULT_PENCIL_PORTRAIT_PRODUCT.id;
  const isDuoWallArt =
    productType === "cuadros_duo" ||
    productType === "cuadros-duo" ||
    candidateProductId === "cuadros-duo" ||
    candidateProductId === DEFAULT_DUO_WALL_ART_PRODUCT.id;
  const targetTemplate = isFotolienzo
    ? DEFAULT_FOTOLIENZO_PRODUCT
    : isPencilPortrait
      ? DEFAULT_PENCIL_PORTRAIT_PRODUCT
      : isDuoWallArt
        ? DEFAULT_DUO_WALL_ART_PRODUCT
        : DEFAULT_WALL_ART_PRODUCT;
  const targetId = candidateProductId || targetTemplate.id;
  if (!isDatabaseConfigured()) return targetId;

  const isUuid =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      targetId,
    );

  try {
    if (isUuid) {
      const byId = await prisma.product.findUnique({
        where: { id: targetId },
      });
      if (byId) return byId.id;
    }

    const slugLookup = isFotolienzo
      ? DEFAULT_FOTOLIENZO_PRODUCT.slug
      : isPencilPortrait
        ? DEFAULT_PENCIL_PORTRAIT_PRODUCT.slug
        : isDuoWallArt
          ? DEFAULT_DUO_WALL_ART_PRODUCT.slug
          : !isUuid
            ? targetId
            : DEFAULT_WALL_ART_PRODUCT.slug;
    const bySlug = await prisma.product.findUnique({
      where: { slug: slugLookup },
    });
    if (bySlug) return bySlug.id;

    if (isFotolienzo) {
      const seededFoto = await prisma.product.upsert({
        where: { slug: DEFAULT_FOTOLIENZO_PRODUCT.slug },
        update: {},
        create: {
          title: DEFAULT_FOTOLIENZO_PRODUCT.title,
          slug: DEFAULT_FOTOLIENZO_PRODUCT.slug,
          description: DEFAULT_FOTOLIENZO_PRODUCT.description,
          category: DEFAULT_FOTOLIENZO_PRODUCT.category,
          product_type: DEFAULT_FOTOLIENZO_PRODUCT.product_type,
          base_price: DEFAULT_FOTOLIENZO_PRODUCT.base_price,
          status: DEFAULT_FOTOLIENZO_PRODUCT.status,
          stock: DEFAULT_FOTOLIENZO_PRODUCT.stock,
          specifications: DEFAULT_FOTOLIENZO_PRODUCT.specifications as any,
          customization_config: { priceDeltaPen: -30 } as any,
        },
      });
      return seededFoto.id;
    }

    const firstProd = await prisma.product.findFirst({
      orderBy: { created_at: "asc" },
    });
    if (firstProd) return firstProd.id;

    const seeded = await prisma.product.create({
      data: {
        id: DEFAULT_WALL_ART_PRODUCT.id,
        title: DEFAULT_WALL_ART_PRODUCT.title,
        slug: DEFAULT_WALL_ART_PRODUCT.slug,
        description: DEFAULT_WALL_ART_PRODUCT.description,
        category: DEFAULT_WALL_ART_PRODUCT.category,
        product_type: DEFAULT_WALL_ART_PRODUCT.product_type,
        base_price: DEFAULT_WALL_ART_PRODUCT.base_price,
        status: DEFAULT_WALL_ART_PRODUCT.status,
        stock: DEFAULT_WALL_ART_PRODUCT.stock,
        specifications: DEFAULT_WALL_ART_PRODUCT.specifications as any,
        customization_config: { priceDeltaPen: 0 } as any,
      },
    });
    return seeded.id;
  } catch (e) {
    console.warn("ensureValidProductIdInDatabase warning:", e);
  }
  return targetId;
}

/**
 * Sincroniza una orden completa (cabecera + shipping + invoice + packages + items + payment_transactions)
 * hacia PostgreSQL (Supabase) si aún no existe en la base de datos.
 */
async function syncOrderRecordToDatabase(order: OrderRecord): Promise<void> {
  if (!isDatabaseConfigured()) return;
  try {
    const existing = await prisma.order.findFirst({
      where: {
        OR: [
          { id: order.id },
          { order_code: order.order_code },
          { tracking_id: order.tracking_id },
        ],
      },
    });
    if (existing) return;

    const validBuyerId = order.buyer_id
      ? await ensureValidBuyerIdInDatabase(order.buyer_id, order.shipping)
      : null;
    const validProductId = await ensureValidProductIdInDatabase(
      order.packages?.[0]?.items?.[0]?.product_id,
    );

    await prisma.$transaction(async (tx) => {
      await tx.order.create({
        data: {
          id: order.id,
          order_code: order.order_code,
          tracking_id: order.tracking_id,
          ...(validBuyerId ? { buyer_id: validBuyerId } : {}),
          status: order.status,
          payment_status: order.payment_status,
          payment_method: order.payment_method,
          subtotal: order.subtotal,
          shipping_cost: order.shipping_cost,
          tax_amount: order.tax_amount,
          total_amount: order.total_amount,
          advance_amount: order.advance_amount,
          remaining_amount: order.remaining_amount,
          notes: order.notes,
          manufacturing_started_at: order.manufacturing_started_at
            ? new Date(order.manufacturing_started_at)
            : new Date(order.created_at),
          shipped_at: order.shipped_at ? new Date(order.shipped_at) : null,
          delivered_at: order.delivered_at
            ? new Date(order.delivered_at)
            : null,
          completed_at: order.completed_at
            ? new Date(order.completed_at)
            : null,
          created_at: new Date(order.created_at),
          updated_at: new Date(order.updated_at || order.created_at),
          shipping: order.shipping
            ? {
                create: {
                  id: order.shipping.id,
                  name: order.shipping.name,
                  phone: order.shipping.phone,
                  email: order.shipping.email,
                  address: order.shipping.address,
                  department: order.shipping.department,
                  province: order.shipping.province,
                  district: order.shipping.district,
                  reference: order.shipping.reference,
                  document_type: order.shipping.document_type || "DNI",
                  document_number: order.shipping.document_number,
                  latitude:
                    typeof order.shipping.latitude === "number"
                      ? order.shipping.latitude
                      : null,
                  longitude:
                    typeof order.shipping.longitude === "number"
                      ? order.shipping.longitude
                      : null,
                  map_url: order.shipping.map_url || null,
                },
              }
            : undefined,
          invoice: order.invoice
            ? {
                create: {
                  id: order.invoice.id,
                  type: order.invoice.type,
                  doc_type: order.invoice.doc_type || "DNI",
                  number: order.invoice.number,
                  legal_name: order.invoice.legal_name,
                  tax_address: order.invoice.tax_address,
                  sunat_status: order.invoice.sunat_status || "pending",
                  sunat_pdf_url: order.invoice.sunat_pdf_url,
                },
              }
            : undefined,
          packages: {
            create: (order.packages || []).map((pkg) => ({
              id: pkg.id,
              package_number: pkg.package_number || 1,
              total_packages: pkg.total_packages || 1,
              status: pkg.status || order.status,
              courier: pkg.courier || "Apolena Express Delivery",
              tracking_number: pkg.tracking_number || order.tracking_id,
              tracking_url: pkg.tracking_url || `/track/${order.tracking_id}`,
              carrier_phone: pkg.carrier_phone,
              estimated_delivery: pkg.estimated_delivery
                ? new Date(pkg.estimated_delivery)
                : null,
              destination_address: pkg.destination_address,
              subtotal: pkg.subtotal,
              items: {
                create: (pkg.items || []).map((it) => ({
                  id: it.id,
                  product_id: validProductId,
                  product_type: resolveProductType({
                    productType: it.product_type || it.customizations?.product_type,
                    themeId: it.customizations?.theme_id,
                  }),
                  generation_job_id: null,
                  quantity: it.quantity || 1,
                  unit_price: it.unit_price,
                  subtotal: it.subtotal,
                  status: it.status || order.status,
                  pet_photo_url: it.pet_photo_url,
                  generated_art_url: it.generated_art_url,
                  customizations: (it.customizations || {}) as any,
                })),
              },
            })),
          },
          paymentTransactions: {
            create: (order.paymentTransactions || []).map((pt) => ({
              id: pt.id,
              payment_stage: pt.payment_stage,
              payment_method: pt.payment_method,
              status: pt.status,
              amount: pt.amount,
              currency: pt.currency || "PEN",
              operation_number: pt.operation_number,
              proof_image_url: pt.proof_image_url,
              payer_name: pt.payer_name,
              payer_phone: pt.payer_phone,
              notes: pt.notes,
              raw_metadata: (pt.raw_metadata as any) ?? undefined,
              verified_by: pt.verified_by,
              verified_at: pt.verified_at ? new Date(pt.verified_at) : null,
              created_at: pt.created_at
                ? new Date(pt.created_at)
                : new Date(order.created_at),
            })),
          },
        },
      });
    });
  } catch (e) {
    console.warn(`Failed to sync local order ${order.order_code} to DB:`, e);
  }
}

/**
 * Sincroniza todas las órdenes locales pendientes hacia PostgreSQL y actualiza el espejo local.
 */
export async function syncLocalOrdersToDatabase(): Promise<void> {
  if (!isDatabaseConfigured()) return;
  try {
    const db = await readLocalDb();
    for (const localOrder of db.orders || []) {
      await syncOrderRecordToDatabase(localOrder);
    }
  } catch (e) {
    console.warn("syncLocalOrdersToDatabase warning:", e);
  }
}

export class OrderValidationError extends Error {
  status: number;
  code: string;

  constructor(message: string, code = "ORDER_VALIDATION_ERROR", status = 400) {
    super(message);
    this.name = "OrderValidationError";
    this.code = code;
    this.status = status;
  }
}

export interface CreateOrderItemInput {
  product_id?: string;
  generation_job_id?: string | null;
  pet_photo_url?: string | null;
  generated_art_url: string;
  quantity?: number;
  unit_price: number;
  customizations: OrderItemCustomizations;
}

export interface PreverifiedGatewayPaymentInput {
  provider: string;
  currency: string;
  amount: number;
  charge_id: string;
  authorization_code?: string | null;
  card_brand?: string | null;
  card_last4?: string | null;
  payment_subtype?: string | null;
  raw_metadata?: Record<string, unknown>;
}

export interface ManualPaymentPartInput {
  method: "yape" | "plin" | "bank_transfer";
  amount: number;
  operation_number: string;
  proof_image_url?: string | null;
  notes?: string | null;
}

export interface AdminManualVerifiedPaymentInput {
  verified_by?: string | null;
  verified_by_email?: string | null;
  notes?: string | null;
  channel?: string | null;
  cart_id?: string | null;
}

export interface CreateOrderFullInput {
  buyer_id: string | null;
  product_id?: string;
  generation_job_id?: string | null;
  pet_photo_url?: string | null;
  generated_art_url?: string;
  quantity?: number;
  unit_price?: number;
  items?: CreateOrderItemInput[];
  shipping_cost: number;
  payment_method: PaymentMethod;
  operation_number?: string | null;
  proof_image_url?: string | null;
  manual_payments?: ManualPaymentPartInput[];
  preverified_payment?: PreverifiedGatewayPaymentInput | null;
  admin_manual_verified_payment?: AdminManualVerifiedPaymentInput | null;
  notes?: string | null;
  app_url?: string | null;
  coupon_code?: string | null;
  customizations?: OrderItemCustomizations;
  shipping: {
    name: string;
    phone: string;
    email: string;
    address: string;
    department: string;
    province: string;
    district: string;
    reference?: string;
    document_type?: string;
    document_number?: string;
    latitude?: number | null;
    longitude?: number | null;
    map_url?: string | null;
  };
  invoice: {
    type: "boleta" | "factura";
    doc_type: string;
    number: string;
    legal_name?: string;
    tax_address?: string;
  };
}

export interface PreparedOrderItemSnapshot {
  id: string;
  package_id: string;
  product_id: string;
  product_type: ProductType;
  generation_job_id: string | null;
  generation_job_settings: Record<string, unknown> | null;
  quantity: number;
  unit_price: number;
  subtotal: number;
  pet_photo_url: string | null;
  generated_art_url: string;
  customizations: OrderItemCustomizations;
}

export interface PreparedOrderSnapshot {
  order_id: string;
  package_id: string;
  buyer_id: string | null;
  payment_method: PaymentMethod;
  shipping_cost: number;
  operation_number: string | null;
  proof_image_url: string | null;
  manual_payments?: ManualPaymentPartInput[];
  notes: string | null;
  app_url: string;
  coupon_code: string | null;
  prevalidated_coupon: NonNullable<CouponValidationResult["coupon"]> | null;
  items: PreparedOrderItemSnapshot[];
  shipping: {
    name: string;
    phone: string;
    email: string;
    address: string;
    department: string;
    province: string;
    district: string;
    reference: string;
    document_type: string;
    document_number: string;
    latitude: number | null;
    longitude: number | null;
    map_url: string | null;
  };
  invoice: {
    type: "boleta" | "factura";
    doc_type: string;
    number: string;
    legal_name: string;
    tax_address: string;
  };
  admin_emails: string[];
  whatsapp_support: string;
  payment_config_snapshot: {
    bank_name: string;
    account_number: string;
    cci: string;
    holder_name: string;
    yape_phone: string;
    yape_holder: string;
    plin_phone: string;
    plin_holder: string;
  };
}

export interface MaterializedOrderResult {
  order: OrderRecord;
  queuedEmailIds: string[];
  generationJobsToDismiss: Array<{
    id: string;
    prevSettings: Record<string, unknown> | null;
  }>;
  resolvedItemProductType: ProductType;
  emailPayloads: Array<{
    id: string;
    to_email: string;
    cc: string[];
    subject: string;
    template: string;
    data: Record<string, unknown>;
  }>;
}

/**
 * Ejecuta TODAS las operaciones externas de Storage e I/O ANTES de cobrar o abrir la transacción SQL.
 */
export async function prepareOrderAssetsBeforePayment(
  input: CreateOrderFullInput,
): Promise<PreparedOrderSnapshot> {
  const orderId = crypto.randomUUID();
  const packageId = crypto.randomUUID();

  const rawItems: CreateOrderItemInput[] =
    Array.isArray(input.items) && input.items.length > 0
      ? input.items
      : [
          {
            product_id: input.product_id,
            generation_job_id: input.generation_job_id || null,
            pet_photo_url: input.pet_photo_url || null,
            generated_art_url: input.generated_art_url || "/samples/cat-suit.jpg",
            quantity: input.quantity ?? 1,
            unit_price: input.unit_price ?? 160,
            customizations: (input.customizations || {}) as OrderItemCustomizations,
          },
        ];

  // Validación TEMPRANA y autoritativa del cupón ANTES de subir archivos a Storage (evita latencia y archivos huérfanos)
  let validatedCoupon:
    | Awaited<ReturnType<typeof validateCouponCode>>["coupon"]
    | null = null;
  if (input.coupon_code && input.coupon_code.trim()) {
    const earlyDiscountItems = rawItems.map((it) => ({
      unitPriceWithPromo: Number(it.unit_price || 0),
      quantity: Math.max(1, Number(it.quantity) || 1),
      catalogDiscountUnitPen: Number(
        it.customizations?.catalog_discount_pen || 0,
      ),
      allowCouponStacking: it.customizations?.allow_coupon_stacking !== false,
    }));
    const earlyPreCheck = resolveBestDiscountOrder(earlyDiscountItems, null);
    const earlyCouponCheck = await validateCouponCode(
      input.coupon_code,
      earlyPreCheck.validationSubtotalForCoupon,
    );
    if (!earlyCouponCheck.valid || !earlyCouponCheck.coupon) {
      throw new OrderValidationError(
        earlyCouponCheck.error ||
          "El cupón de descuento aplicado ya no es válido o fue eliminado.",
        "INVALID_COUPON",
        400,
      );
    }
    const earlyResolution = resolveBestDiscountOrder(
      earlyDiscountItems,
      earlyCouponCheck.coupon,
    );
    if (earlyResolution.couponBeatenByPromo) {
      throw new OrderValidationError(
        `Tu descuento promocional actual (-S/ ${earlyResolution.beatenByPromoSavings.toFixed(2)}) ya te ofrece un ahorro mayor o igual al del cupón ${earlyCouponCheck.coupon.code} (-S/ ${earlyResolution.couponCandidateDiscountOnBase.toFixed(2)} sobre precio lista).`,
        "INVALID_COUPON",
        400,
      );
    }
    validatedCoupon = earlyCouponCheck.coupon;
  }

  const rawManualPayments = Array.isArray(input.manual_payments)
    ? input.manual_payments
    : [];

  const [
    settings,
    validBuyerId,
    cleanProofImageUrl,
    resolvedManualPayments,
    resolvedItems,
  ] = await Promise.all([
      getPlatformSettings(),
      input.buyer_id
        ? ensureValidBuyerIdInDatabase(input.buyer_id, input.shipping)
        : Promise.resolve(null),
      isolateOrderAsset(input.proof_image_url, orderId, "proof", {
        maxDimension: 1200,
        quality: 82,
      }),
      Promise.all(
        rawManualPayments.map(async (part, idx): Promise<ManualPaymentPartInput> => {
          const cleanPartProof = part.proof_image_url
            ? await isolateOrderAsset(part.proof_image_url, orderId, "proof", {
                maxDimension: 1200,
                quality: 82,
                filePrefix: `payment-${idx + 1}`,
              })
            : null;
          return {
            method: part.method,
            amount: Number(Math.max(0, Number(part.amount || 0)).toFixed(2)),
            operation_number: part.operation_number.trim(),
            proof_image_url: cleanPartProof || part.proof_image_url || null,
            notes: part.notes?.trim() || null,
          };
        }),
      ),
      Promise.all(
        rawItems.map(async (rawItem, idx): Promise<PreparedOrderItemSnapshot> => {
          const itemIsFotolienzo =
            rawItem.customizations?.product_type === "fotolienzo" ||
            rawItem.customizations?.theme_id === "fotolienzo" ||
            rawItem.product_id === "fotolienzo" ||
            rawItem.product_id === DEFAULT_FOTOLIENZO_PRODUCT.id;
          const itemIsPencil =
            rawItem.customizations?.product_type === "retrato_lapiz" ||
            rawItem.customizations?.theme_id === "retrato-a-lapiz" ||
            rawItem.product_id === "retrato-a-lapiz" ||
            rawItem.product_id === DEFAULT_PENCIL_PORTRAIT_PRODUCT.id;
          const itemIsDuo =
            rawItem.customizations?.product_type === "cuadros_duo" ||
            rawItem.product_id === "cuadros-duo" ||
            rawItem.product_id === DEFAULT_DUO_WALL_ART_PRODUCT.id;
          const itemSlugHint = itemIsFotolienzo
            ? "fotolienzo"
            : itemIsPencil
              ? "retrato-a-lapiz"
              : itemIsDuo
                ? "cuadros-duo"
                : "cuadros-personalizados";
          const filePrefix = idx === 0 ? undefined : `item-${idx + 1}`;

          const [
            validProductId,
            existingJob,
            cleanPetPhotoUrl,
            cleanGeneratedArtUrl,
            cleanMasterArtUrl,
          ] = await Promise.all([
            ensureValidProductIdInDatabase(rawItem.product_id, itemSlugHint),
            rawItem.generation_job_id && isDatabaseConfigured()
              ? prisma.generationJob
                  .findUnique({ where: { id: rawItem.generation_job_id } })
                  .catch(() => null)
              : Promise.resolve(null),
            isolateOrderAsset(rawItem.pet_photo_url, orderId, "pet", {
              maxDimension: itemIsFotolienzo ? 4096 : 1200,
              quality: itemIsFotolienzo ? 92 : 82,
              filePrefix,
            }),
            isolateOrderAsset(rawItem.generated_art_url, orderId, "artwork", {
              maxDimension: itemIsFotolienzo ? 1200 : 900,
              quality: itemIsFotolienzo ? 84 : 80,
              filePrefix,
            }),
            isolateOrderAsset(
              rawItem.customizations?.master_art_url,
              orderId,
              "master",
              {
                maxDimension: itemIsFotolienzo ? 4096 : 2048,
                quality: itemIsFotolienzo ? 94 : 88,
                filePrefix,
              },
            ),
          ]);

          const resolvedProductType = resolveProductType({
            productType: rawItem.customizations?.product_type,
            slug: itemSlugHint,
            themeId: rawItem.customizations?.theme_id,
          });

          const itemCustomizations: OrderItemCustomizations = {
            ...rawItem.customizations,
            product_type: resolvedProductType,
            ...(cleanMasterArtUrl ? { master_art_url: cleanMasterArtUrl } : {}),
          };

          const qty = Math.min(20, Math.max(1, Math.floor(Number(rawItem.quantity) || 1)));
          const unitPrice = Number(Math.max(0, Number(rawItem.unit_price || 0)).toFixed(2));
          const itemSubtotal = Number((unitPrice * qty).toFixed(2));

          return {
            id: crypto.randomUUID(),
            package_id: packageId,
            product_id: validProductId,
            product_type: resolvedProductType,
            generation_job_id: existingJob?.id || null,
            generation_job_settings:
              existingJob?.settings && typeof existingJob.settings === "object"
                ? (existingJob.settings as Record<string, unknown>)
                : null,
            quantity: qty,
            unit_price: unitPrice,
            subtotal: itemSubtotal,
            pet_photo_url: cleanPetPhotoUrl || rawItem.pet_photo_url || null,
            generated_art_url: cleanGeneratedArtUrl || rawItem.generated_art_url,
            customizations: itemCustomizations,
          };
        }),
      ),
    ]);

  const bankCfg = settings.PAYMENT_METHODS_CONFIG.bank_transfer;
  const yapeCfg = settings.PAYMENT_METHODS_CONFIG.yape;
  const plinCfg = settings.PAYMENT_METHODS_CONFIG.plin;

  return {
    order_id: orderId,
    package_id: packageId,
    buyer_id: validBuyerId,
    payment_method: input.payment_method,
    shipping_cost: Number(input.shipping_cost.toFixed(2)),
    operation_number: input.operation_number?.trim() || null,
    proof_image_url: cleanProofImageUrl || input.proof_image_url || null,
    manual_payments:
      resolvedManualPayments.length > 0 ? resolvedManualPayments : undefined,
    notes: input.notes || null,
    app_url: resolveAppUrl(input.app_url),
    coupon_code: input.coupon_code?.trim() || null,
    prevalidated_coupon: validatedCoupon || null,
    items: resolvedItems,
    shipping: {
      name: input.shipping.name.trim(),
      phone: input.shipping.phone.trim(),
      email: input.shipping.email.trim(),
      address: input.shipping.address.trim(),
      department: input.shipping.department.trim(),
      province: input.shipping.province.trim(),
      district: input.shipping.district.trim(),
      reference: input.shipping.reference?.trim() || "",
      document_type: input.shipping.document_type || "DNI",
      document_number: input.shipping.document_number?.trim() || "",
      latitude: typeof input.shipping.latitude === "number" ? input.shipping.latitude : null,
      longitude: typeof input.shipping.longitude === "number" ? input.shipping.longitude : null,
      map_url: input.shipping.map_url || null,
    },
    invoice: {
      type: input.invoice.type === "factura" ? "factura" : "boleta",
      doc_type: input.invoice.doc_type,
      number: input.invoice.number.trim(),
      legal_name: input.invoice.legal_name?.trim() || input.shipping.name.trim(),
      tax_address: input.invoice.tax_address?.trim() || input.shipping.address.trim(),
    },
    admin_emails: settings.ADMIN_NOTIFICATION_EMAILS.emails,
    whatsapp_support:
      settings.ADMIN_NOTIFICATION_EMAILS.whatsapp_support || "993 920 853",
    payment_config_snapshot: {
      bank_name: bankCfg.bank_name || "BCP Soles",
      account_number: bankCfg.account_number || "",
      cci: bankCfg.cci || "",
      holder_name: bankCfg.holder_name || "",
      yape_phone: yapeCfg.phone || "",
      yape_holder: yapeCfg.holder_name || bankCfg.holder_name || "",
      plin_phone: plinCfg.phone || "",
      plin_holder: plinCfg.holder_name || bankCfg.holder_name || "",
    },
  };
}

/**
 * Construye y persiste la orden + envío + comprobante + paquetes + ítems + transacción
 * + Outbox de correos 100% dentro de una transacción PostgreSQL (sin llamadas HTTP externas).
 */
export async function materializeOrderInTransaction(
  tx: Prisma.TransactionClient | null,
  params: {
    snapshot: PreparedOrderSnapshot;
    preverified_payment?: PreverifiedGatewayPaymentInput | null;
    admin_manual_verified_payment?: AdminManualVerifiedPaymentInput | null;
    prevalidated_coupon?: NonNullable<CouponValidationResult["coupon"]> | null;
  },
): Promise<MaterializedOrderResult> {
  const { snapshot } = params;
  const orderId = snapshot.order_id;
  const packageId = snapshot.package_id;

  const resolvedItems: PreparedOrderItemSnapshot[] = snapshot.items.map((it) => ({
    ...it,
    customizations: { ...(it.customizations || {}) },
  }));

  let primaryItem = resolvedItems[0];
  let finalCustomizations = primaryItem.customizations;
  const resolvedItemProductType = primaryItem.product_type;
  const finalProofImageUrl = snapshot.proof_image_url;

  let subtotal = Number(
    resolvedItems.reduce((sum, it) => sum + it.subtotal, 0).toFixed(2),
  );
  const shippingCost = Number(snapshot.shipping_cost.toFixed(2));

  const couponToApply =
    params.prevalidated_coupon || snapshot.prevalidated_coupon || null;
  let appliedDiscountAmount = 0;
  let appliedCouponCode: string | null = null;

  if (couponToApply) {
    const discountItemsInput = resolvedItems.map((it) => ({
      unitPriceWithPromo: Number(it.unit_price || 0),
      quantity: it.quantity,
      catalogDiscountUnitPen: Number(it.customizations?.catalog_discount_pen || 0),
      allowCouponStacking: it.customizations?.allow_coupon_stacking !== false,
    }));

    const finalResolution = resolveBestDiscountOrder(discountItemsInput, couponToApply);
    if (finalResolution.couponBeatenByPromo) {
      throw new OrderValidationError(
        `Tu descuento promocional actual (-S/ ${finalResolution.beatenByPromoSavings.toFixed(2)}) ya te ofrece un ahorro mayor o igual al del cupón ${couponToApply.code} (-S/ ${finalResolution.couponCandidateDiscountOnBase.toFixed(2)} sobre precio lista).`,
        "INVALID_COUPON",
        400,
      );
    }

    if (finalResolution.mode === "coupon_replaced_promo") {
      if (
        finalResolution.appliedScope === "single_unit" &&
        finalResolution.appliedItemIndex !== null &&
        resolvedItems[finalResolution.appliedItemIndex]
      ) {
        const targetIdx = finalResolution.appliedItemIndex;
        const target = resolvedItems[targetIdx];
        const unitPromoDisc = Number(target.customizations?.catalog_discount_pen || 0);
        if (
          unitPromoDisc > 0 &&
          target.customizations?.allow_coupon_stacking === false
        ) {
          const restoredUnitPrice = Number((target.unit_price + unitPromoDisc).toFixed(2));
          if (target.quantity <= 1) {
            target.unit_price = restoredUnitPrice;
            target.subtotal = restoredUnitPrice;
            (target.customizations as Record<string, any>).replaced_catalog_discount_pen =
              unitPromoDisc;
            (target.customizations as Record<string, any>).replaced_catalog_discount_label =
              target.customizations?.catalog_discount_label || null;
            (target.customizations as Record<string, any>).catalog_discount_pen = 0;
            (target.customizations as Record<string, any>).catalog_discount_label = null;
          } else {
            const remainingQty = target.quantity - 1;
            const couponUnitItem: PreparedOrderItemSnapshot = {
              ...target,
              quantity: 1,
              unit_price: restoredUnitPrice,
              subtotal: restoredUnitPrice,
              customizations: {
                ...target.customizations,
                replaced_catalog_discount_pen: unitPromoDisc,
                replaced_catalog_discount_label:
                  target.customizations?.catalog_discount_label || null,
                catalog_discount_pen: 0,
                catalog_discount_label: null,
              },
            };
            const remainingPromoItem: PreparedOrderItemSnapshot = {
              ...target,
              id: crypto.randomUUID(),
              quantity: remainingQty,
              unit_price: target.unit_price,
              subtotal: Number((target.unit_price * remainingQty).toFixed(2)),
              customizations: { ...target.customizations },
            };
            resolvedItems.splice(targetIdx, 1, couponUnitItem, remainingPromoItem);
          }
        }
      } else {
        for (const item of resolvedItems) {
          const unitPromoDisc = Number(item.customizations?.catalog_discount_pen || 0);
          if (
            unitPromoDisc > 0 &&
            item.customizations?.allow_coupon_stacking === false
          ) {
            const restoredUnitPrice = Number((item.unit_price + unitPromoDisc).toFixed(2));
            item.unit_price = restoredUnitPrice;
            item.subtotal = Number((restoredUnitPrice * item.quantity).toFixed(2));
            (item.customizations as Record<string, any>).replaced_catalog_discount_pen =
              unitPromoDisc;
            (item.customizations as Record<string, any>).replaced_catalog_discount_label =
              item.customizations?.catalog_discount_label || null;
            (item.customizations as Record<string, any>).catalog_discount_pen = 0;
            (item.customizations as Record<string, any>).catalog_discount_label = null;
          }
        }
      }
      primaryItem = resolvedItems[0];
      finalCustomizations = primaryItem.customizations;
      subtotal = Number(
        resolvedItems.reduce((sum, it) => sum + it.subtotal, 0).toFixed(2),
      );
    }

    appliedDiscountAmount = finalResolution.effectiveCouponDiscount;
    appliedCouponCode = couponToApply.code;
    (finalCustomizations as Record<string, any>).coupon = {
      code: couponToApply.code,
      type: couponToApply.type,
      value: couponToApply.value,
      discount_amount: appliedDiscountAmount,
      apply_scope: finalResolution.appliedScope,
      applied_units: finalResolution.appliedUnits,
      replaced_catalog_promo: finalResolution.mode === "coupon_replaced_promo",
    };
  }

  const totalAmount = Number(
    Math.max(0, subtotal - appliedDiscountAmount + shippingCost).toFixed(2),
  );
  const isCourtesyOrder = totalAmount <= 0 && appliedDiscountAmount > 0;
  const gatewayPay = params.preverified_payment || null;
  const isGatewayVerified = Boolean(gatewayPay && gatewayPay.charge_id);
  const adminManualPay = params.admin_manual_verified_payment || null;
  const isAdminManualVerified = Boolean(adminManualPay);

  if (
    !isCourtesyOrder &&
    !isGatewayVerified &&
    !isAdminManualVerified &&
    !finalProofImageUrl
  ) {
    throw new Error(
      "Completa el pago en la pasarela o adjunta el comprobante para confirmar el pedido.",
    );
  }

  const advanceAmount = totalAmount;
  const remainingAmount = 0;

  const dbOrderCount = tx
    ? await tx.order.count()
    : await readLocalDb().then((d) => d.orders.length);

  const sequence = dbOrderCount + 1;
  let orderCode = generateOrderCode(sequence);
  if (tx) {
    const collision = await tx.order.findUnique({
      where: { order_code: orderCode },
      select: { id: true },
    });
    if (collision) {
      orderCode = `ORD-${new Date().getFullYear()}-${String(sequence).padStart(4, "0")}-${Math.floor(10 + Math.random() * 89)}`;
    }
  }

  const trackingId = generateTrackingId();
  const now = new Date().toISOString();
  const estimatedDelivery = new Date(
    Date.now() + 4 * 24 * 60 * 60 * 1000,
  ).toISOString();

  const pCfg = snapshot.payment_config_snapshot;
  let advancePaymentNotes = "Pago total del 100% al confirmar pedido";
  if (isCourtesyOrder) {
    advancePaymentNotes = `Cortesía cubierto al 100% con cupón ${appliedCouponCode || ""}`.trim();
  } else if (isGatewayVerified && gatewayPay) {
    const providerLabel = gatewayPay.provider.toUpperCase();
    const cardDescriptor =
      gatewayPay.card_brand && gatewayPay.card_last4
        ? `${gatewayPay.card_brand} terminada en ${gatewayPay.card_last4}`
        : gatewayPay.payment_subtype === "yape"
          ? "Yape Automático"
          : "Tarjeta / Online";
    const authPart = gatewayPay.authorization_code
      ? ` · Aut: ${gatewayPay.authorization_code}`
      : "";
    advancePaymentNotes = `Pago 100% verificado automáticamente vía ${providerLabel} (${cardDescriptor}${authPart})`;
  } else if (snapshot.payment_method === "bank_transfer") {
    advancePaymentNotes = `Pago 100% vía Transferencia (${pCfg.bank_name} · Cta: ${pCfg.account_number} · CCI: ${pCfg.cci} · Titular: ${pCfg.holder_name})`;
  } else if (snapshot.payment_method === "yape") {
    advancePaymentNotes = `Pago 100% vía Yape (Tel: ${pCfg.yape_phone} · Titular: ${pCfg.yape_holder})`;
  } else if (snapshot.payment_method === "plin") {
    advancePaymentNotes = `Pago 100% vía Plin (Tel: ${pCfg.plin_phone} · Titular: ${pCfg.plin_holder})`;
  }

  const finalOperationNumber = isCourtesyOrder
    ? appliedCouponCode
      ? `CUPON-${appliedCouponCode}`
      : "CORTESIA-100"
    : isGatewayVerified && gatewayPay
      ? gatewayPay.charge_id
      : snapshot.operation_number || null;

  const isImmediatelyVerified =
    isCourtesyOrder || isGatewayVerified || isAdminManualVerified;
  const resolvedProofImageUrl = isAdminManualVerified
    ? finalProofImageUrl
    : isImmediatelyVerified
      ? null
      : finalProofImageUrl;
  const resolvedVerifiedBy =
    isAdminManualVerified &&
    adminManualPay?.verified_by &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      adminManualPay.verified_by,
    )
      ? adminManualPay.verified_by
      : null;

  const manualParts =
    isAdminManualVerified &&
    !isCourtesyOrder &&
    Array.isArray(snapshot.manual_payments) &&
    snapshot.manual_payments.length > 0
      ? snapshot.manual_payments
      : null;

  let effectiveAdvanceAmount = advanceAmount;
  let effectiveRemainingAmount = remainingAmount;
  let effectiveOrderPaymentStatus: OrderRecord["payment_status"] =
    isImmediatelyVerified ? "paid_full" : "partial_pending";

  if (manualParts) {
    const sumManualPaid = Number(
      manualParts.reduce((s, p) => s + Number(p.amount || 0), 0).toFixed(2),
    );
    if (sumManualPaid > totalAmount + 1) {
      throw new OrderValidationError(
        `La suma de los pagos registrados (S/ ${sumManualPaid.toFixed(2)}) supera el total de la orden (S/ ${totalAmount.toFixed(2)}).`,
        "PAYMENT_AMOUNT_EXCEEDS_TOTAL",
        400,
      );
    }
    const coversFull = sumManualPaid >= Math.max(0, totalAmount - 0.05);
    effectiveAdvanceAmount = coversFull ? totalAmount : sumManualPaid;
    effectiveRemainingAmount = coversFull
      ? 0
      : Number(Math.max(0, totalAmount - sumManualPaid).toFixed(2));
    effectiveOrderPaymentStatus = coversFull ? "paid_full" : "partial_paid";
  }

  if (isAdminManualVerified && adminManualPay?.notes?.trim()) {
    advancePaymentNotes = `${advancePaymentNotes} · Verificado por admin (${adminManualPay.notes.trim()})`;
  } else if (isAdminManualVerified) {
    advancePaymentNotes = `${advancePaymentNotes} · Registrado y verificado por administración`;
  }
  const txCurrency =
    isGatewayVerified && gatewayPay?.currency
      ? gatewayPay.currency.toUpperCase()
      : "PEN";
  const txAmount =
    isGatewayVerified && typeof gatewayPay?.amount === "number"
      ? Number(gatewayPay.amount.toFixed(2))
      : effectiveAdvanceAmount;
  const txRawMetadata =
    isGatewayVerified && gatewayPay?.raw_metadata
      ? gatewayPay.raw_metadata
      : isAdminManualVerified && adminManualPay
        ? {
            channel: adminManualPay.channel || "whatsapp_admin_assisted",
            recordedByEmail: adminManualPay.verified_by_email || null,
            cartId: adminManualPay.cart_id || null,
            notes: adminManualPay.notes || null,
          }
        : undefined;

  const builtPaymentTransactions: OrderRecord["paymentTransactions"] = manualParts
    ? manualParts.map((part, idx) => {
        const partMethodLabel =
          part.method === "yape"
            ? "Yape"
            : part.method === "plin"
              ? "Plin"
              : "Transferencia BCP";
        const partNote = [
          `Pago ${idx + 1} de ${manualParts.length} vía ${partMethodLabel}`,
          part.notes?.trim() || null,
          "Verificado por administración",
        ]
          .filter(Boolean)
          .join(" · ");
        return {
          id: crypto.randomUUID(),
          order_id: orderId,
          payment_stage: idx === 0 ? "advance_50" : "final_50",
          payment_method: part.method,
          status: "verified",
          amount: Number(part.amount.toFixed(2)),
          currency: "PEN",
          operation_number: part.operation_number,
          proof_image_url: part.proof_image_url || null,
          payer_name: snapshot.shipping.name,
          payer_phone: snapshot.shipping.phone,
          notes: partNote,
          raw_metadata: {
            channel: adminManualPay?.channel || "whatsapp_admin_assisted",
            partIndex: idx + 1,
            totalParts: manualParts.length,
            recordedByEmail: adminManualPay?.verified_by_email || null,
            cartId: adminManualPay?.cart_id || null,
            notes: part.notes || null,
          },
          verified_by: resolvedVerifiedBy,
          verified_at: now,
          created_at: now,
        };
      })
    : [
        {
          id: crypto.randomUUID(),
          order_id: orderId,
          payment_stage: "advance_50",
          payment_method: snapshot.payment_method,
          status: isImmediatelyVerified ? "verified" : "pending_verification",
          amount: txAmount,
          currency: txCurrency,
          operation_number: finalOperationNumber,
          proof_image_url: resolvedProofImageUrl,
          payer_name: snapshot.shipping.name,
          payer_phone: snapshot.shipping.phone,
          notes: advancePaymentNotes,
          raw_metadata: txRawMetadata || null,
          verified_by: resolvedVerifiedBy,
          verified_at: isImmediatelyVerified ? now : null,
          created_at: now,
        },
      ];

  const newOrder: OrderRecord = {
    id: orderId,
    order_code: orderCode,
    tracking_id: trackingId,
    buyer_id: snapshot.buyer_id,
    status: "pending",
    payment_status: effectiveOrderPaymentStatus,
    payment_method: manualParts ? manualParts[0].method : snapshot.payment_method,
    subtotal,
    shipping_cost: shippingCost,
    tax_amount: 0,
    total_amount: totalAmount,
    advance_amount: effectiveAdvanceAmount,
    remaining_amount: effectiveRemainingAmount,
    notes: snapshot.notes || null,
    manufacturing_started_at: null,
    shipped_at: null,
    delivered_at: null,
    completed_at: null,
    created_at: now,
    updated_at: now,
    shipping: {
      id: crypto.randomUUID(),
      order_id: orderId,
      name: snapshot.shipping.name,
      phone: snapshot.shipping.phone,
      email: snapshot.shipping.email,
      address: snapshot.shipping.address,
      department: snapshot.shipping.department,
      province: snapshot.shipping.province,
      district: snapshot.shipping.district,
      reference: snapshot.shipping.reference || null,
      document_type: snapshot.shipping.document_type || "DNI",
      document_number: snapshot.shipping.document_number || null,
      latitude:
        typeof snapshot.shipping.latitude === "number"
          ? snapshot.shipping.latitude
          : typeof finalCustomizations.delivery_location?.lat === "number"
            ? finalCustomizations.delivery_location.lat
            : null,
      longitude:
        typeof snapshot.shipping.longitude === "number"
          ? snapshot.shipping.longitude
          : typeof finalCustomizations.delivery_location?.lng === "number"
            ? finalCustomizations.delivery_location.lng
            : null,
      map_url:
        snapshot.shipping.map_url ||
        finalCustomizations.delivery_location?.google_maps_url ||
        (typeof snapshot.shipping.latitude === "number" &&
        typeof snapshot.shipping.longitude === "number"
          ? `https://www.google.com/maps?q=${snapshot.shipping.latitude.toFixed(6)},${snapshot.shipping.longitude.toFixed(6)}`
          : null),
    },
    invoice: {
      id: crypto.randomUUID(),
      order_id: orderId,
      type: snapshot.invoice.type,
      doc_type: snapshot.invoice.doc_type,
      number: snapshot.invoice.number,
      legal_name: snapshot.invoice.legal_name,
      tax_address: snapshot.invoice.tax_address,
      sunat_status: "pending",
      sunat_pdf_url: null,
    },
    packages: [
      {
        id: packageId,
        order_id: orderId,
        package_number: 1,
        total_packages: 1,
        status: "pending",
        courier: "Apolena Express Delivery",
        tracking_number: trackingId,
        tracking_url: `/track/${trackingId}`,
        carrier_phone: snapshot.whatsapp_support,
        estimated_delivery: estimatedDelivery,
        destination_address: `${snapshot.shipping.address}, ${snapshot.shipping.district}, ${snapshot.shipping.department}`,
        subtotal,
        items: resolvedItems.map((it) => ({
          id: it.id,
          package_id: packageId,
          product_id: it.product_id,
          product_type: it.product_type,
          generation_job_id: it.generation_job_id,
          quantity: it.quantity,
          unit_price: it.unit_price,
          subtotal: it.subtotal,
          status: "pending",
          pet_photo_url: it.pet_photo_url,
          generated_art_url: it.generated_art_url,
          customizations: it.customizations,
        })),
      },
    ],
    paymentTransactions: builtPaymentTransactions,
    reviews: [],
  };

  if (tx) {
    await tx.order.create({
      data: {
        id: newOrder.id,
        order_code: newOrder.order_code,
        tracking_id: newOrder.tracking_id,
        ...(snapshot.buyer_id ? { buyer_id: snapshot.buyer_id } : {}),
        status: newOrder.status,
        payment_status: newOrder.payment_status,
        payment_method: newOrder.payment_method,
        subtotal: newOrder.subtotal,
        shipping_cost: newOrder.shipping_cost,
        tax_amount: newOrder.tax_amount,
        total_amount: newOrder.total_amount,
        advance_amount: newOrder.advance_amount,
        remaining_amount: newOrder.remaining_amount,
        notes: newOrder.notes,
        manufacturing_started_at: null,
        shipping: newOrder.shipping
          ? {
              create: {
                id: newOrder.shipping.id,
                name: newOrder.shipping.name,
                phone: newOrder.shipping.phone,
                email: newOrder.shipping.email,
                address: newOrder.shipping.address,
                department: newOrder.shipping.department,
                province: newOrder.shipping.province,
                district: newOrder.shipping.district,
                reference: newOrder.shipping.reference,
                document_type: newOrder.shipping.document_type,
                document_number: newOrder.shipping.document_number,
                latitude: newOrder.shipping.latitude ?? null,
                longitude: newOrder.shipping.longitude ?? null,
                map_url: newOrder.shipping.map_url ?? null,
              },
            }
          : undefined,
        invoice: newOrder.invoice
          ? {
              create: {
                id: newOrder.invoice.id,
                type: newOrder.invoice.type,
                doc_type: newOrder.invoice.doc_type,
                number: newOrder.invoice.number,
                legal_name: newOrder.invoice.legal_name,
                tax_address: newOrder.invoice.tax_address,
                sunat_status: "pending",
              },
            }
          : undefined,
        packages: {
          create: {
            id: packageId,
            package_number: 1,
            total_packages: 1,
            status: "pending",
            courier: "Apolena Express Delivery",
            tracking_number: trackingId,
            tracking_url: `/track/${trackingId}`,
            carrier_phone: snapshot.whatsapp_support,
            estimated_delivery: new Date(estimatedDelivery),
            destination_address: `${snapshot.shipping.address}, ${snapshot.shipping.district}, ${snapshot.shipping.department}`,
            subtotal,
            items: {
              create: resolvedItems.map((it) => ({
                id: it.id,
                product_id: it.product_id,
                product_type: it.product_type,
                generation_job_id: it.generation_job_id,
                quantity: it.quantity,
                unit_price: it.unit_price,
                subtotal: it.subtotal,
                status: "pending",
                pet_photo_url: it.pet_photo_url,
                generated_art_url: it.generated_art_url,
                customizations: it.customizations as any,
              })),
            },
          },
        },
        paymentTransactions: {
          create: newOrder.paymentTransactions.map((txRow) => ({
            id: txRow.id,
            payment_stage: txRow.payment_stage,
            payment_method: txRow.payment_method,
            status: txRow.status,
            amount: txRow.amount,
            currency: txRow.currency || "PEN",
            operation_number: txRow.operation_number,
            proof_image_url: txRow.proof_image_url,
            payer_name: txRow.payer_name,
            payer_phone: txRow.payer_phone,
            notes: txRow.notes,
            raw_metadata: (txRow.raw_metadata as any) ?? undefined,
            verified_by: txRow.verified_by,
            verified_at: txRow.verified_at ? new Date(txRow.verified_at) : null,
          })),
        },
      },
    });
  }

  const totalItemsQty = resolvedItems.reduce((sum, it) => sum + it.quantity, 0);
  const distinctProductTypes = Array.from(
    new Set(resolvedItems.map((it) => it.product_type)),
  );
  const adminProductTag =
    distinctProductTypes.length > 1
      ? `CARRITO MULTI-PRODUCTO (${totalItemsQty})`
      : totalItemsQty > 1
        ? `${totalItemsQty}x ${resolvedItemProductType === "fotolienzo" ? "FOTOLIENZO" : "CUADRO PERSONALIZADO"}`
        : resolvedItemProductType === "fotolienzo"
          ? "FOTOLIENZO"
          : "CUADRO PERSONALIZADO";

  const emailItemsSummary = resolvedItems.map((it) => ({
    product_type: it.product_type,
    theme_name: it.customizations?.theme_name || null,
    orientation: it.customizations?.orientation || null,
    size_label: it.customizations?.size_label || null,
    frame_name: it.customizations?.frame_name || null,
    quantity: it.quantity,
    unit_price: it.unit_price,
    subtotal: it.subtotal,
    pet_name: it.customizations?.pet_inscription?.enabled
      ? it.customizations.pet_inscription.pet_name || null
      : null,
    dedication_note: it.customizations?.dedication_note || null,
  }));

  const buyerEmailId = crypto.randomUUID();
  const adminEmailId = crypto.randomUUID();
  const emailPayloads = [
    {
      id: buyerEmailId,
      to_email: snapshot.shipping.email,
      cc: [] as string[],
      subject: `¡Recibimos tu orden ${orderCode} en Apolena!`,
      template: "order_created_buyer",
      data: {
        order_code: orderCode,
        tracking_id: trackingId,
        buyer_name: snapshot.shipping.name,
        total_amount: totalAmount,
        advance_amount: effectiveAdvanceAmount,
        remaining_amount: effectiveRemainingAmount,
        payment_method: newOrder.payment_method,
        shipping_address: `${snapshot.shipping.address}, ${snapshot.shipping.district}, ${snapshot.shipping.department}`,
        bank_name: pCfg.bank_name,
        account_number: pCfg.account_number,
        cci: pCfg.cci,
        holder_name: pCfg.holder_name,
        product_type: resolvedItemProductType,
        customizations: stripHeavyFieldsForEmailData(finalCustomizations),
        items: emailItemsSummary,
        app_url: snapshot.app_url,
        tracking_url: `${snapshot.app_url}/track/${trackingId}`,
      },
    },
    {
      id: adminEmailId,
      to_email: snapshot.admin_emails[0] || "apolenaperu@gmail.com",
      cc: snapshot.admin_emails.slice(1),
      subject: `[NUEVA ORDEN · ${adminProductTag}] ${orderCode} · Pago 100%: S/ ${totalAmount.toFixed(2)}`,
      template: "order_created_admin",
      data: {
        order_id: orderId,
        order_code: orderCode,
        tracking_id: trackingId,
        buyer_name: snapshot.shipping.name,
        buyer_phone: snapshot.shipping.phone,
        buyer_email: snapshot.shipping.email,
        shipping_address: `${snapshot.shipping.address}, ${snapshot.shipping.district}, ${snapshot.shipping.department}`,
        payment_method: snapshot.payment_method,
        operation_number: finalOperationNumber,
        advance_amount: advanceAmount,
        remaining_amount: remainingAmount,
        product_type: resolvedItemProductType,
        customizations: stripHeavyFieldsForEmailData(finalCustomizations),
        items: emailItemsSummary,
        app_url: snapshot.app_url,
        admin_url: `${snapshot.app_url}/dashboard`,
      },
    },
  ];

  if (tx) {
    await tx.emailQueue.createMany({
      data: emailPayloads.map((ep) => ({
        id: ep.id,
        to_email: ep.to_email,
        cc: ep.cc,
        subject: ep.subject,
        template: ep.template,
        data: ep.data as any,
        status: "pending",
        attempts: 0,
        max_attempts: 3,
        last_error: null,
      })),
    });
  }

  const generationJobsToDismiss = resolvedItems
    .filter((it) => it.generation_job_id)
    .map((it) => ({
      id: it.generation_job_id!,
      prevSettings: it.generation_job_settings,
    }));

  return {
    order: newOrder,
    queuedEmailIds: [buyerEmailId, adminEmailId],
    generationJobsToDismiss,
    resolvedItemProductType,
    emailPayloads,
  };
}

/**
 * Ejecuta los efectos secundarios posteriores al commit SQL (Outbox emails, ocultar jobs del Estudio, realtime).
 */
export async function runPostOrderSideEffects(
  result: MaterializedOrderResult,
): Promise<void> {
  void readLocalDb().then((db) => {
    db.orders.unshift(result.order);
    writeLocalDb(db);
  });

  if (isDatabaseConfigured()) {
    // Marcar sesión de recuperación de carrito como convertida para detener futuros recordatorios
    const convertedBuyerEmail = (result.order.shipping?.email || "")
      .trim()
      .toLowerCase();
    if (convertedBuyerEmail) {
      prisma.leadRecoveryCart
        .updateMany({
          where: { email: convertedBuyerEmail, converted_at: null },
          data: {
            converted_at: new Date(),
            converted_order_code: result.order.order_code,
          },
        })
        .catch(() =>
          prisma
            .$executeRaw`
              UPDATE lead_recovery_carts
              SET converted_at = NOW(), converted_order_code = ${result.order.order_code}, updated_at = NOW()
              WHERE email = ${convertedBuyerEmail} AND converted_at IS NULL
            `
            .catch(() => {}),
        );
    }

    await Promise.all([
      ...result.queuedEmailIds.map((id) => dispatchQueuedEmailById(id)),
      ...result.generationJobsToDismiss.map(async (jobItem) => {
        try {
          const prevSettings =
            jobItem.prevSettings && typeof jobItem.prevSettings === "object"
              ? jobItem.prevSettings
              : {};
          await prisma.generationJob.update({
            where: { id: jobItem.id },
            data: {
              settings: {
                ...prevSettings,
                dismissed_from_studio: true,
              } as any,
            },
          });
        } catch (dismissErr) {
          console.warn(
            "[runPostOrderSideEffects] dismiss studio job warning:",
            dismissErr,
          );
        }
      }),
    ]);
  } else {
    for (const ep of result.emailPayloads) {
      await enqueueEmail({
        to_email: ep.to_email,
        cc: ep.cc,
        subject: ep.subject,
        template: ep.template,
        data: ep.data,
      }).catch(() => null);
    }
  }

  // Refuerzo positivo en la memoria de aprendizaje IA para los diseños comprados
  const purchasedSlugs: string[] = [];
  for (const pkg of result.order.packages || []) {
    for (const item of pkg.items || []) {
      const tId = (item.customizations as Record<string, any> | undefined)
        ?.theme_id;
      if (typeof tId === "string" && tId.trim()) {
        purchasedSlugs.push(tId.trim());
      }
    }
  }
  if (purchasedSlugs.length > 0) {
    void import("@/lib/design-learning-engine")
      .then((m) => m.recordDesignPurchaseSignals(purchasedSlugs))
      .catch(() => null);
  }

  await broadcastAdminOrderEvent({
    action: "created",
    orderId: result.order.id,
    orderCode: result.order.order_code,
    productType: result.resolvedItemProductType,
  }).catch(() => null);
}

export async function createOrderWithSplitPayment(
  input: CreateOrderFullInput,
): Promise<OrderRecord> {
  const snapshot = await prepareOrderAssetsBeforePayment(input);

  let prevalidatedCoupon: NonNullable<CouponValidationResult["coupon"]> | null = null;
  if (snapshot.coupon_code) {
    const discountItemsInput = snapshot.items.map((it) => ({
      unitPriceWithPromo: Number(it.unit_price || 0),
      quantity: it.quantity,
      catalogDiscountUnitPen: Number(it.customizations?.catalog_discount_pen || 0),
      allowCouponStacking: it.customizations?.allow_coupon_stacking !== false,
    }));
    const preCheck = resolveBestDiscountOrder(discountItemsInput, null);
    const couponCheck = await validateCouponCode(
      snapshot.coupon_code,
      preCheck.validationSubtotalForCoupon,
    );
    if (!couponCheck.valid || !couponCheck.coupon) {
      throw new Error(
        couponCheck.error || "El cupón de descuento ingresado no es válido.",
      );
    }
    prevalidatedCoupon = couponCheck.coupon;
  }

  const materialized = isDatabaseConfigured()
    ? await prisma.$transaction(
        (tx) =>
          materializeOrderInTransaction(tx, {
            snapshot,
            preverified_payment: input.preverified_payment || null,
            prevalidated_coupon: prevalidatedCoupon,
          }),
        { maxWait: 5000, timeout: 15000 },
      )
    : await materializeOrderInTransaction(null, {
        snapshot,
        preverified_payment: input.preverified_payment || null,
        prevalidated_coupon: prevalidatedCoupon,
      });

  if (prevalidatedCoupon) {
    await incrementCouponUsage(prevalidatedCoupon.code);
  }

  await runPostOrderSideEffects(materialized);
  return materialized.order;
}

export async function getOrdersByBuyer(
  buyerId: string,
  _buyerEmail?: string | null,
): Promise<OrderRecord[]> {
  if (isDatabaseConfigured()) {
    try {
      const rows = await prisma.order.findMany({
        relationLoadStrategy: "join",
        where: { buyer_id: buyerId },
        include: {
          shipping: true,
          invoice: true,
          packages: { include: { items: true } },
          paymentTransactions: { orderBy: { created_at: "asc" } },
          reviews: true,
        },
        orderBy: { created_at: "desc" },
      });
      return rows.map(mapPrismaOrderToRecord);
    } catch (e) {
      console.warn("Prisma getOrdersByBuyer fallback:", e);
    }
  }
  const db = await readLocalDb();
  return db.orders.filter((o) => o.buyer_id === buyerId);
}

export async function getAllOrdersForAdmin(): Promise<OrderRecord[]> {
  if (isDatabaseConfigured()) {
    try {
      const rows = await prisma.order.findMany({
        relationLoadStrategy: "join",
        include: {
          shipping: true,
          invoice: true,
          packages: { include: { items: true } },
          paymentTransactions: { orderBy: { created_at: "asc" } },
          reviews: true,
        },
        orderBy: { created_at: "desc" },
      });
      return rows.map(mapPrismaOrderToRecord);
    } catch (e) {
      console.warn("Prisma getAllOrdersForAdmin fallback:", e);
    }
  }
  const db = await readLocalDb();
  return db.orders;
}

export async function findOrderById(
  orderId: string,
): Promise<OrderRecord | null> {
  if (isDatabaseConfigured()) {
    try {
      const row = await prisma.order.findUnique({
        relationLoadStrategy: "join",
        where: { id: orderId },
        include: {
          shipping: true,
          invoice: true,
          packages: { include: { items: true } },
          paymentTransactions: { orderBy: { created_at: "asc" } },
          reviews: true,
        },
      });
      if (row) return mapPrismaOrderToRecord(row);
    } catch (e) {
      console.warn("Prisma findOrderById fallback:", e);
    }
  }
  const db = await readLocalDb();
  return db.orders.find((o) => o.id === orderId) || null;
}

export async function findOrderByTrackingId(
  trackingId: string,
): Promise<OrderRecord | null> {
  const clean = trackingId.trim().replace(/^#/, "").toUpperCase();
  if (!clean) return null;
  if (isDatabaseConfigured()) {
    try {
      const row = await prisma.order.findFirst({
        relationLoadStrategy: "join",
        where: {
          OR: [
            { tracking_id: { equals: clean, mode: "insensitive" } },
            { order_code: { equals: clean, mode: "insensitive" } },
            {
              packages: {
                some: {
                  tracking_number: { equals: clean, mode: "insensitive" },
                },
              },
            },
          ],
        },
        include: {
          shipping: true,
          invoice: true,
          packages: { include: { items: true } },
          paymentTransactions: { orderBy: { created_at: "asc" } },
          reviews: true,
        },
      });
      if (row) return mapPrismaOrderToRecord(row);
    } catch (e) {
      console.warn("Prisma findOrderByTrackingId fallback:", e);
    }
  }
  const db = await readLocalDb();
  return (
    db.orders.find(
      (o) =>
        o.tracking_id.toUpperCase() === clean ||
        o.order_code.toUpperCase() === clean ||
        (o.packages || []).some(
          (p) => (p.tracking_number || "").toUpperCase() === clean,
        ),
    ) || null
  );
}

/**
 * Actualiza el estado de la orden (3 pasos: manufacturing -> in_transit -> delivered)
 * y/o verifica pagos (adelanto 50% o cobro del 50% restante contraentrega que culmina la orden en "completed" / Exitoso)
 * Sincronizado transaccionalmente con PostgreSQL (orders, order_packages, order_items, payment_transactions).
 */
export async function updateOrderAdminLifecycle(input: {
  orderId: string;
  adminId: string;
  action:
    | "verify_advance_50"
    | "set_step_manufacturing"
    | "set_step_in_transit"
    | "set_step_delivered"
    | "complete_final_50_payment"
    | "cancel_order"
    | "edit_order_details"
    | "edit_tracking_courier";
  tracking_id?: string;
  courier?: string;
  tracking_number?: string;
  tracking_url?: string;
  carrierPhone?: string;
  estimated_delivery?: string | null;
  changeStatusToInTransit?: boolean;
  finalPaymentMethod?: PaymentMethod;
  finalOperationNumber?: string;
  notes?: string;
  shipping?: Record<string, any>;
  paymentUpdate?: {
    payment_method?: string;
    operation_number?: string;
    proof_image_url?: string;
  };
  app_url?: string;
}): Promise<OrderRecord | null> {
  const existingOrder = await findOrderById(input.orderId);
  if (!existingOrder) return null;

  const hadExistingFinalTx = existingOrder.paymentTransactions.some(
    (t) => t.payment_stage === "final_50",
  );
  const order: OrderRecord = JSON.parse(JSON.stringify(existingOrder));
  const now = new Date().toISOString();
  const nowDate = new Date(now);

  if (input.action === "verify_advance_50") {
    order.payment_status =
      Number(order.remaining_amount || 0) <= 0 ? "paid_full" : "partial_paid";
    order.paymentTransactions.forEach((tx) => {
      if (tx.payment_stage === "advance_50") {
        tx.status = "verified";
        tx.verified_by = input.adminId;
        tx.verified_at = now;
      }
    });
  } else if (input.action === "set_step_manufacturing") {
    order.status = "manufacturing";
    order.manufacturing_started_at = order.manufacturing_started_at || now;
    order.packages.forEach((pkg) => {
      pkg.status = "manufacturing";
      pkg.items.forEach((it) => (it.status = "manufacturing"));
    });
  } else if (input.action === "set_step_in_transit") {
    order.status = "in_transit";
    order.shipped_at = now;
    order.packages.forEach((pkg) => {
      pkg.status = "in_transit";
      if (input.courier) pkg.courier = input.courier;
      if (input.carrierPhone) pkg.carrier_phone = input.carrierPhone;
      pkg.items.forEach((it) => (it.status = "in_transit"));
    });
  } else if (input.action === "set_step_delivered") {
    order.status = "delivered";
    order.delivered_at = now;
    if (order.payment_status === "paid_full") {
      order.completed_at = order.completed_at || now;
    }
    order.packages.forEach((pkg) => {
      pkg.status = "delivered";
      pkg.items.forEach((it) => (it.status = "delivered"));
    });
  } else if (input.action === "complete_final_50_payment") {
    // Culminación de la orden en estado "completed" (Exitoso) con pago 100% verificado
    order.delivered_at = order.delivered_at || now;
    order.completed_at = now;
    order.status = "completed";
    order.payment_status = "paid_full";

    // Asegurar que el pago esté marcado como verificado
    order.paymentTransactions.forEach((tx) => {
      if (tx.payment_stage === "advance_50") {
        tx.status = "verified";
        tx.verified_at = tx.verified_at || now;
      }
    });

    const existingFinal = order.paymentTransactions.find(
      (t) => t.payment_stage === "final_50",
    );
    if (!existingFinal && Number(order.remaining_amount || 0) > 0) {
      order.paymentTransactions.push({
        id: crypto.randomUUID(),
        order_id: order.id,
        payment_stage: "final_50",
        payment_method: input.finalPaymentMethod || order.payment_method,
        status: "verified",
        amount: order.remaining_amount,
        currency: "PEN",
        operation_number:
          input.finalOperationNumber?.trim() || "PAGO-COMPLETADO",
        proof_image_url: null,
        payer_name: order.shipping?.name || null,
        payer_phone: order.shipping?.phone || null,
        notes:
          input.notes ||
          "Pago verificado. Orden culminada exitosamente.",
        verified_by: input.adminId,
        verified_at: now,
        created_at: now,
      });
    } else if (existingFinal) {
      existingFinal.status = "verified";
      existingFinal.verified_by = input.adminId;
      existingFinal.verified_at = now;
    }

    order.packages.forEach((pkg) => {
      pkg.status = "completed";
      pkg.items.forEach((it) => (it.status = "completed"));
    });
  } else if (input.action === "cancel_order") {
    order.status = "cancelled";
    order.packages.forEach((pkg) => {
      pkg.status = "cancelled";
      pkg.items.forEach((it) => (it.status = "cancelled"));
    });
  } else if (input.action === "edit_order_details") {
    // Regla de negocio: solo editable si la orden está en "pending" o "manufacturing"
    if (
      (order.status as string) !== "pending" &&
      (order.status as string) !== "manufacturing"
    ) {
      throw new Error(
        "La orden ya entró a fase de envío y no puede ser modificada.",
      );
    }

    // 1. Actualizar parcialmente datos de contacto y dirección de entrega
    if (input.shipping) {
      if (order.shipping) {
        order.shipping = {
          ...order.shipping,
          ...input.shipping,
          id: order.shipping.id,
          order_id: order.shipping.order_id,
          name: input.shipping.name ?? order.shipping.name,
          phone: input.shipping.phone ?? order.shipping.phone,
          email: input.shipping.email !== undefined ? input.shipping.email : order.shipping.email,
          address: input.shipping.address ?? order.shipping.address,
          department: input.shipping.department !== undefined ? input.shipping.department : order.shipping.department,
          province: input.shipping.province !== undefined ? input.shipping.province : order.shipping.province,
          district: input.shipping.district !== undefined ? input.shipping.district : order.shipping.district,
          reference: input.shipping.reference !== undefined ? input.shipping.reference : order.shipping.reference,
          document_type: input.shipping.document_type !== undefined ? input.shipping.document_type : order.shipping.document_type,
          document_number: input.shipping.document_number !== undefined ? input.shipping.document_number : order.shipping.document_number,
          latitude:
            input.shipping.latitude !== undefined
              ? input.shipping.latitude
              : order.shipping.latitude,
          longitude:
            input.shipping.longitude !== undefined
              ? input.shipping.longitude
              : order.shipping.longitude,
          map_url:
            input.shipping.map_url !== undefined
              ? input.shipping.map_url
              : order.shipping.map_url,
        };
      } else {
        order.shipping = {
          id: crypto.randomUUID(),
          order_id: order.id,
          name: input.shipping.name || "",
          phone: input.shipping.phone || "",
          email: input.shipping.email ?? null,
          address: input.shipping.address || "",
          department: input.shipping.department ?? null,
          province: input.shipping.province ?? null,
          district: input.shipping.district ?? null,
          reference: input.shipping.reference ?? null,
          document_type: input.shipping.document_type ?? null,
          document_number: input.shipping.document_number ?? null,
          latitude: input.shipping.latitude ?? null,
          longitude: input.shipping.longitude ?? null,
          map_url: input.shipping.map_url ?? null,
        };
      }

      // Sincronizar también customizations.delivery_location del ítem si se actualizó el pin
      if (
        input.shipping.latitude !== undefined ||
        input.shipping.longitude !== undefined
      ) {
        const firstItem = order.packages?.[0]?.items?.[0];
        if (firstItem && firstItem.customizations) {
          if (
            typeof input.shipping.latitude === "number" &&
            typeof input.shipping.longitude === "number"
          ) {
            firstItem.customizations = {
              ...firstItem.customizations,
              delivery_location: {
                lat: input.shipping.latitude,
                lng: input.shipping.longitude,
                label: input.shipping.map_label || firstItem.customizations.delivery_location?.label || null,
                google_maps_url:
                  input.shipping.map_url ||
                  `https://www.google.com/maps?q=${input.shipping.latitude.toFixed(6)},${input.shipping.longitude.toFixed(6)}`,
              },
            };
          } else {
            firstItem.customizations = {
              ...firstItem.customizations,
              delivery_location: null,
            };
          }
        }
      }
    }

    // 2. Historial acumulativo de comprobantes (agrega el nuevo sin borrar los anteriores)
    if (input.paymentUpdate?.proof_image_url) {
      order.paymentTransactions.push({
        id: crypto.randomUUID(),
        order_id: order.id,
        payment_stage: "advance_50",
        payment_method:
          (input.paymentUpdate.payment_method as PaymentMethod) ||
          order.payment_method,
        status: "verified",
        amount: order.advance_amount,
        currency: "PEN",
        operation_number:
          input.paymentUpdate.operation_number?.trim() || "EDIT-ADMIN",
        proof_image_url: input.paymentUpdate.proof_image_url,
        payer_name: order.shipping?.name || null,
        payer_phone: order.shipping?.phone || null,
        notes: "Comprobante adicional adjuntado en edición de expediente.",
        verified_by: input.adminId,
        verified_at: now,
        created_at: now,
      });
    }
  } else if (input.action === "edit_tracking_courier") {
    // Regla de flujo guiado: solo se puede configurar courier/despacho desde En Fabricación en adelante
    if (order.status === "pending" || order.status === "cancelled") {
      throw new Error(
        "Envía primero la orden al proveedor para pasarla a En Fabricación antes de configurar la Empresa Courier y Despacho.",
      );
    }

    // 1. Validar y actualizar Tracking ID si cambió
    if (input.tracking_id && input.tracking_id.trim() !== order.tracking_id) {
      const cleanTracking = input.tracking_id.trim().toUpperCase();
      if (!cleanTracking) {
        throw new Error("El Tracking ID no puede estar vacío.");
      }

      // Validar que no pertenezca a otra orden en base de datos
      if (isDatabaseConfigured()) {
        const dupPrisma = await prisma.order.findFirst({
          where: {
            tracking_id: { equals: cleanTracking, mode: "insensitive" },
            NOT: { id: order.id },
          },
          select: { id: true, order_code: true },
        });
        if (dupPrisma) {
          throw new Error(
            `El Tracking ID "${cleanTracking}" ya está asignado a la orden ${dupPrisma.order_code}. Debe ser único.`,
          );
        }
      }

      // Validar en espejo local
      const localDb = await readLocalDb();
      const dupLocal = localDb.orders.find(
        (o) =>
          o.tracking_id.toUpperCase() === cleanTracking && o.id !== order.id,
      );
      if (dupLocal) {
        throw new Error(
          `El Tracking ID "${cleanTracking}" ya está asignado a la orden ${dupLocal.order_code}. Debe ser único.`,
        );
      }

      order.tracking_id = cleanTracking;
    }

    // 2. Si se solicitó avanzar a "in_transit" (En Camino)
    if (
      input.changeStatusToInTransit &&
      (order.status === "manufacturing" || (order.status as string) === "pending")
    ) {
      order.status = "in_transit";
      order.shipped_at = order.shipped_at || now;
    }

    // 3. Actualizar datos del paquete logístico (courier, guía, url, teléfono chofer, fecha estimada)
    if (!order.packages || order.packages.length === 0) {
      order.packages = [
        {
          id: crypto.randomUUID(),
          order_id: order.id,
          package_number: 1,
          total_packages: 1,
          status: order.status,
          courier: input.courier ?? "Apolena (Transporte Propio)",
          tracking_number: input.tracking_number ?? order.tracking_id,
          tracking_url: input.tracking_url ?? null,
          carrier_phone: input.carrierPhone ?? null,
          estimated_delivery: input.estimated_delivery
            ? new Date(input.estimated_delivery).toISOString()
            : null,
          destination_address: order.shipping?.address || null,
          subtotal: order.subtotal,
          items: [],
        },
      ];
    } else {
      order.packages.forEach((pkg) => {
        if (input.changeStatusToInTransit) {
          pkg.status = "in_transit";
          pkg.items.forEach((it) => (it.status = "in_transit"));
        }
        if (input.courier !== undefined) {
          pkg.courier = input.courier ? input.courier.trim() : null;
        }
        if (input.tracking_number !== undefined) {
          pkg.tracking_number = input.tracking_number
            ? input.tracking_number.trim()
            : null;
        }
        if (input.tracking_url !== undefined) {
          pkg.tracking_url = input.tracking_url ? input.tracking_url.trim() : null;
        }
        if (input.carrierPhone !== undefined) {
          pkg.carrier_phone = input.carrierPhone
            ? input.carrierPhone.trim()
            : null;
        }
        if (input.estimated_delivery !== undefined) {
          pkg.estimated_delivery = input.estimated_delivery
            ? new Date(input.estimated_delivery).toISOString()
            : null;
        }
      });
    }

    if (input.notes !== undefined) {
      order.notes = input.notes ? input.notes.trim() : null;
    }
  }

  order.updated_at = now;

  // 1. Persistir en un solo batch transaccional en PostgreSQL (sin round-trips secuenciales)
  if (isDatabaseConfigured()) {
    try {
      const pkg0 = order.packages?.[0];
      const batchOps: any[] = [
        prisma.order.update({
          where: { id: order.id },
          data: {
            status: order.status,
            payment_status: order.payment_status,
            tracking_id: order.tracking_id,
            notes: order.notes,
            manufacturing_started_at: order.manufacturing_started_at
              ? new Date(order.manufacturing_started_at)
              : null,
            shipped_at: order.shipped_at ? new Date(order.shipped_at) : null,
            delivered_at: order.delivered_at
              ? new Date(order.delivered_at)
              : null,
            completed_at: order.completed_at
              ? new Date(order.completed_at)
              : null,
          },
        }),
        prisma.orderPackage.updateMany({
          where: { order_id: order.id },
          data: {
            status: order.status,
            courier: pkg0?.courier ?? null,
            tracking_number: pkg0?.tracking_number ?? null,
            tracking_url: pkg0?.tracking_url ?? null,
            carrier_phone: pkg0?.carrier_phone ?? null,
            estimated_delivery: pkg0?.estimated_delivery
              ? new Date(pkg0.estimated_delivery)
              : null,
          },
        }),
      ];

      const packageIds = order.packages.map((p) => p.id);
      if (packageIds.length > 0) {
        batchOps.push(
          prisma.orderItem.updateMany({
            where: { package_id: { in: packageIds } },
            data: { status: order.status },
          }),
        );
      }

      if (
        input.action === "verify_advance_50" ||
        input.action === "complete_final_50_payment"
      ) {
        batchOps.push(
          prisma.paymentTransaction.updateMany({
            where: {
              order_id: order.id,
              payment_stage: "advance_50",
            },
            data: {
              status: "verified",
              verified_by: input.adminId,
              verified_at: nowDate,
            },
          }),
        );
      }

      if (input.action === "complete_final_50_payment") {
        const finalTxMemory = order.paymentTransactions.find(
          (t) => t.payment_stage === "final_50",
        );
        if (!hadExistingFinalTx && finalTxMemory) {
          batchOps.push(
            prisma.paymentTransaction.create({
              data: {
                id: finalTxMemory.id,
                order_id: order.id,
                payment_stage: "final_50",
                payment_method: finalTxMemory.payment_method,
                status: "verified",
                amount: finalTxMemory.amount,
                currency: "PEN",
                operation_number: finalTxMemory.operation_number,
                payer_name: finalTxMemory.payer_name,
                payer_phone: finalTxMemory.payer_phone,
                notes: finalTxMemory.notes,
                verified_by: input.adminId,
                verified_at: nowDate,
              },
            }),
          );
        } else if (hadExistingFinalTx) {
          batchOps.push(
            prisma.paymentTransaction.updateMany({
              where: {
                order_id: order.id,
                payment_stage: "final_50",
              },
              data: {
                status: "verified",
                verified_by: input.adminId,
                verified_at: nowDate,
              },
            }),
          );
        }
      }

      if (input.action === "edit_order_details") {
        // Persistir datos de envío editados (actualización parcial de la relación 1:1)
        if (input.shipping && order.shipping) {
          const s = order.shipping;
          batchOps.push(
            prisma.order.update({
              where: { id: order.id },
              data: {
                shipping: {
                  update: {
                    name: s.name,
                    phone: s.phone,
                    email: s.email,
                    address: s.address,
                    department: s.department,
                    province: s.province,
                    district: s.district,
                    reference: s.reference,
                    document_type: s.document_type || "DNI",
                    document_number: s.document_number,
                    latitude: s.latitude ?? null,
                    longitude: s.longitude ?? null,
                    map_url: s.map_url ?? null,
                  },
                },
              },
            }),
          );

          const firstItem = order.packages?.[0]?.items?.[0];
          if (firstItem?.id) {
            batchOps.push(
              prisma.orderItem.update({
                where: { id: firstItem.id },
                data: {
                  customizations: (firstItem.customizations || {}) as any,
                },
              }),
            );
          }
        }

        // Persistir el nuevo comprobante adicional (sin tocar los anteriores)
        if (input.paymentUpdate?.proof_image_url) {
          const newTx =
            order.paymentTransactions[order.paymentTransactions.length - 1];
          batchOps.push(
            prisma.paymentTransaction.create({
              data: {
                id: newTx.id,
                order_id: order.id,
                payment_stage: newTx.payment_stage,
                payment_method: newTx.payment_method,
                status: newTx.status,
                amount: newTx.amount,
                currency: "PEN",
                operation_number: newTx.operation_number,
                proof_image_url: newTx.proof_image_url,
                payer_name: newTx.payer_name,
                payer_phone: newTx.payer_phone,
                notes: newTx.notes,
                verified_by: input.adminId,
                verified_at: nowDate,
              },
            }),
          );
        }
      }

      await prisma.$transaction(batchOps);
    } catch (e) {
      console.error("Prisma updateOrderAdminLifecycle error:", e);
    }
  }

  // 2. Mantener sincronizado el espejo local .apolena-dev-db.json en segundo plano
  void readLocalDb().then((db) => {
    const localIdx = db.orders.findIndex((o) => o.id === order.id);
    if (localIdx !== -1) {
      db.orders[localIdx] = order;
    } else {
      db.orders.unshift(order);
    }
    writeLocalDb(db);
  });

  // 3. Encolar email de notificación de cambio de estado / envío definitivo al comprador
  const trackingIdChanged =
    input.action === "edit_tracking_courier" &&
    Boolean(input.tracking_id) &&
    input.tracking_id!.trim().toUpperCase() !==
      (existingOrder.tracking_id || "").trim().toUpperCase();

  const shouldNotifyCustomer =
    order.shipping?.email &&
    input.action !== "edit_order_details" &&
    (input.action !== "edit_tracking_courier" ||
      input.changeStatusToInTransit ||
      trackingIdChanged);

  if (shouldNotifyCustomer && order.shipping?.email) {
    const stepLabels: Record<OrderStatus, string> = {
      pending: "Pedido Recibido · Pendiente de Validación",
      manufacturing: "En Fabricación (Enviado a Taller)",
      in_transit: "En Camino a tu Domicilio",
      delivered: "Entregado en tu Domicilio · Pedido Completado",
      completed: "Entregado en tu Domicilio · Pedido Completado",
      cancelled: "Orden Cancelada",
    };
    const effectiveAppUrl = resolveAppUrl(input.app_url);
    const firstPkg = order.packages?.[0];
    const firstItem = firstPkg?.items?.[0];
    const orderProductType = resolveProductType({
      productType:
        firstItem?.product_type ||
        (firstItem?.customizations as unknown as Record<string, unknown> | undefined)
          ?.product_type as string | undefined,
      themeId: firstItem?.customizations?.theme_id,
    });
    try {
      await enqueueEmail({
        to_email: order.shipping.email,
        subject: `Actualización de tu orden ${order.order_code}: ${stepLabels[order.status]}`,
        template: "order_status_updated",
        data: {
          order_code: order.order_code,
          tracking_id: order.tracking_id,
          status: order.status,
          status_label: stepLabels[order.status],
          payment_status: order.payment_status,
          product_type: orderProductType,
          courier: firstPkg?.courier || null,
          tracking_number: firstPkg?.tracking_number || null,
          courier_tracking_url: firstPkg?.tracking_url || null,
          carrier_phone: firstPkg?.carrier_phone || null,
          app_url: effectiveAppUrl,
          tracking_url: `${effectiveAppUrl}/track/${order.status === "in_transit" ? order.tracking_id : order.order_code}`,
        },
      });
    } catch (err) {
      console.warn("Async status email error:", err);
    }
  }

  await broadcastAdminOrderEvent({
    action: "updated",
    orderId: order.id,
    orderCode: order.order_code,
  });

  return order;
}

/**
 * Permite al comprador dueño de la orden editar sus datos de contacto/entrega (y Pin GPS)
 * y adjuntar un nuevo comprobante de pago adicional SOLO mientras la orden está en estado `pending`.
 */
export async function updateOrderByBuyer(input: {
  orderId: string;
  buyerId: string;
  buyerEmail: string;
  shipping?: Record<string, any>;
  paymentUpdate?: {
    payment_method?: string;
    operation_number?: string;
    proof_image_url?: string;
  };
}): Promise<OrderRecord> {
  const existingOrder = await findOrderById(input.orderId);
  if (!existingOrder) {
    throw new Error("Orden no encontrada.");
  }

  const isOwner = Boolean(
    existingOrder.buyer_id && existingOrder.buyer_id === input.buyerId,
  );

  if (!isOwner) {
    throw new Error("No tienes permiso para modificar esta orden.");
  }

  // Regla estricta: el cliente solo puede editar mientras la orden esté en Pendiente
  if (existingOrder.status !== "pending") {
    throw new Error(
      "Solo puedes editar los datos de tu orden mientras esté en estado Pendiente (antes de iniciar fabricación).",
    );
  }

  const order: OrderRecord = JSON.parse(JSON.stringify(existingOrder));
  const now = new Date().toISOString();
  const nowDate = new Date(now);

  if (input.shipping && order.shipping) {
    const s = input.shipping;
    if (typeof s.name === "string" && s.name.trim()) {
      order.shipping.name = s.name.trim();
    }
    if (typeof s.document_type === "string" && s.document_type.trim()) {
      order.shipping.document_type = s.document_type.trim();
    }
    if (s.document_number !== undefined) {
      order.shipping.document_number = String(s.document_number || "").trim() || null;
    }
    if (typeof s.email === "string" && s.email.trim()) {
      order.shipping.email = s.email.trim();
    }
    if (typeof s.phone === "string" && s.phone.trim()) {
      order.shipping.phone = s.phone.trim();
    }
    if (typeof s.department === "string" && s.department.trim()) {
      order.shipping.department = s.department.trim();
    }
    if (typeof s.province === "string" && s.province.trim()) {
      order.shipping.province = s.province.trim();
    }
    if (typeof s.district === "string" && s.district.trim()) {
      order.shipping.district = s.district.trim();
    }
    if (typeof s.address === "string" && s.address.trim()) {
      order.shipping.address = s.address.trim();
    }
    if (s.reference !== undefined) {
      order.shipping.reference = String(s.reference || "").trim() || null;
    }
    if (typeof s.latitude === "number" && typeof s.longitude === "number") {
      order.shipping.latitude = s.latitude;
      order.shipping.longitude = s.longitude;
      order.shipping.map_url =
        s.map_url ||
        `https://www.google.com/maps?q=${s.latitude.toFixed(6)},${s.longitude.toFixed(6)}`;
      const firstItem = order.packages?.[0]?.items?.[0];
      if (firstItem) {
        firstItem.customizations = {
          ...(firstItem.customizations || {}),
          delivery_location: {
            lat: s.latitude,
            lng: s.longitude,
            label: s.map_label || null,
            google_maps_url: order.shipping.map_url || undefined,
          },
        };
      }
    }
  }

  let newBuyerTx: OrderRecord["paymentTransactions"][number] | null = null;
  if (
    input.paymentUpdate?.proof_image_url &&
    order.payment_status !== "paid_full"
  ) {
    const cleanProofUrl =
      (await externalizeBase64Image(
        input.paymentUpdate.proof_image_url,
        `orders/${order.id}`,
        { maxDimension: 1200, quality: 82 },
      )) || input.paymentUpdate.proof_image_url;

    const method = (["yape", "plin", "bank_transfer"].includes(
      String(input.paymentUpdate.payment_method || ""),
    )
      ? input.paymentUpdate.payment_method
      : order.payment_method) as PaymentMethod;

    newBuyerTx = {
      id: crypto.randomUUID(),
      order_id: order.id,
      payment_stage: "advance_50",
      payment_method: method,
      status: "pending_verification",
      amount: order.advance_amount,
      currency: "PEN",
      operation_number: input.paymentUpdate.operation_number?.trim() || null,
      proof_image_url: cleanProofUrl,
      payer_name: order.shipping?.name || "Cliente",
      payer_phone: order.shipping?.phone || null,
      notes: "Comprobante adicional subido por el cliente (orden pendiente)",
      verified_by: null,
      verified_at: null,
      created_at: now,
    };
    order.paymentTransactions.push(newBuyerTx);
  }

  order.updated_at = now;

  if (isDatabaseConfigured()) {
    const batchOps: any[] = [];
    if (order.shipping) {
      const s = order.shipping;
      batchOps.push(
        prisma.order.update({
          where: { id: order.id },
          data: {
            updated_at: nowDate,
            shipping: {
              update: {
                name: s.name,
                phone: s.phone,
                email: s.email,
                address: s.address,
                department: s.department,
                province: s.province,
                district: s.district,
                reference: s.reference,
                document_type: s.document_type || "DNI",
                document_number: s.document_number,
                latitude: s.latitude ?? null,
                longitude: s.longitude ?? null,
                map_url: s.map_url ?? null,
              },
            },
          },
        }),
      );
      const firstItem = order.packages?.[0]?.items?.[0];
      if (firstItem?.id) {
        batchOps.push(
          prisma.orderItem.update({
            where: { id: firstItem.id },
            data: {
              customizations: (firstItem.customizations || {}) as any,
            },
          }),
        );
      }
    }

    if (newBuyerTx) {
      batchOps.push(
        prisma.paymentTransaction.create({
          data: {
            id: newBuyerTx.id,
            order_id: order.id,
            payment_stage: newBuyerTx.payment_stage,
            payment_method: newBuyerTx.payment_method,
            status: "pending_verification",
            amount: newBuyerTx.amount,
            currency: "PEN",
            operation_number: newBuyerTx.operation_number,
            proof_image_url: newBuyerTx.proof_image_url,
            payer_name: newBuyerTx.payer_name,
            payer_phone: newBuyerTx.payer_phone,
            notes: newBuyerTx.notes,
            verified_by: null,
            verified_at: null,
          },
        }),
      );
    }

    if (batchOps.length > 0) {
      await prisma.$transaction(batchOps);
    }
  }

  void readLocalDb().then((db) => {
    const localIdx = db.orders.findIndex((o) => o.id === order.id);
    if (localIdx !== -1) {
      db.orders[localIdx] = order;
      writeLocalDb(db);
    }
  });

  await broadcastAdminOrderEvent({
    action: "updated",
    orderId: order.id,
    orderCode: order.order_code,
  });

  return order;
}

export async function createOrderReview(input: {
  order_id: string;
  buyer_id: string;
  rating: number;
  comment: string;
}): Promise<OrderRecord | null> {
  const existingOrder = await findOrderById(input.order_id);
  if (!existingOrder) return null;

  const order: OrderRecord = JSON.parse(JSON.stringify(existingOrder));
  const [validProductId, validBuyerId] = await Promise.all([
    ensureValidProductIdInDatabase(order.packages?.[0]?.items?.[0]?.product_id),
    ensureValidBuyerIdInDatabase(input.buyer_id, order.shipping),
  ]);

  const review = {
    id: crypto.randomUUID(),
    product_id: validProductId,
    buyer_id: validBuyerId,
    order_id: order.id,
    rating: Math.min(5, Math.max(1, Number(input.rating) || 5)),
    comment: input.comment.trim(),
    photo_url: order.packages?.[0]?.items?.[0]?.generated_art_url || null,
    created_at: new Date().toISOString(),
  };

  if (isDatabaseConfigured()) {
    try {
      await prisma.review.upsert({
        where: {
          buyer_id_order_id_product_id: {
            buyer_id: validBuyerId,
            order_id: order.id,
            product_id: validProductId,
          },
        },
        update: {
          rating: review.rating,
          comment: review.comment,
        },
        create: {
          id: review.id,
          product_id: validProductId,
          buyer_id: validBuyerId,
          order_id: order.id,
          rating: review.rating,
          comment: review.comment,
          photo_url: review.photo_url,
        },
      });
    } catch (e) {
      console.warn("Prisma createOrderReview fallback:", e);
    }
  }

  order.reviews = [review];
  void readLocalDb().then((db) => {
    const idx = db.orders.findIndex((o) => o.id === order.id);
    if (idx !== -1) {
      db.orders[idx] = order;
      writeLocalDb(db);
    }
  });

  return order;
}

// ═══════════════════════════════════════════════════════════════════════
// NEWSLETTER SUBSCRIBERS
// ═══════════════════════════════════════════════════════════════════════

export interface NewsletterSubscriberRecord {
  id: string;
  email: string;
  source: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export async function subscribeNewsletter(
  email: string,
  source: string = "footer",
): Promise<{ success: boolean; isNew: boolean; subscriber: NewsletterSubscriberRecord }> {
  const cleanEmail = email.trim().toLowerCase();

  if (isDatabaseConfigured()) {
    const existing = await prisma.newsletterSubscriber.findUnique({
      where: { email: cleanEmail },
    });

    if (existing) {
      if (!existing.is_active) {
        const updated = await prisma.newsletterSubscriber.update({
          where: { email: cleanEmail },
          data: { is_active: true, source },
        });
        return {
          success: true,
          isNew: false,
          subscriber: {
            ...updated,
            created_at: updated.created_at.toISOString(),
            updated_at: updated.updated_at.toISOString(),
          },
        };
      }
      return {
        success: true,
        isNew: false,
        subscriber: {
          ...existing,
          created_at: existing.created_at.toISOString(),
          updated_at: existing.updated_at.toISOString(),
        },
      };
    }

    const created = await prisma.newsletterSubscriber.create({
      data: {
        email: cleanEmail,
        source,
        is_active: true,
      },
    });

    return {
      success: true,
      isNew: true,
      subscriber: {
        ...created,
        created_at: created.created_at.toISOString(),
        updated_at: created.updated_at.toISOString(),
      },
    };
  }

  // Fallback si la base de datos no estuviera configurada
  const subscriber: NewsletterSubscriberRecord = {
    id: `sub_${Date.now()}`,
    email: cleanEmail,
    source,
    is_active: true,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };

  return {
    success: true,
    isNew: true,
    subscriber,
  };
}

export async function getNewsletterSubscribers(): Promise<NewsletterSubscriberRecord[]> {
  if (isDatabaseConfigured()) {
    const rows = await prisma.newsletterSubscriber.findMany({
      orderBy: { created_at: "desc" },
    });
    return rows.map((r) => ({
      ...r,
      created_at: r.created_at.toISOString(),
      updated_at: r.updated_at.toISOString(),
    }));
  }
  return [];
}
