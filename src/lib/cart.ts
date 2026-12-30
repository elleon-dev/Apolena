export const CART_STORAGE_KEY = "apolena_cart_v1";
export const CART_UPDATED_EVENT = "apolena:cart-updated";
export const CART_MAX_ITEM_QUANTITY = 10;

export interface CartCouponSnapshot {
  code: string;
  description?: string | null;
  type: "percentage" | "fixed";
  value: number;
  discountAmount: number;
  minOrderAmount?: number;
  applyScope?: "single_unit" | "entire_order";
}

export interface CartItemCustomizations {
  product_type: "cuadros_personalizados" | "fotolienzo" | string;
  theme_id?: string | null;
  theme_name?: string | null;
  orientation?: string | null;
  source_dimensions?: { width: number; height: number } | null;
  crop_position?: { x: number; y: number } | null;
  size_id?: string | null;
  size_label?: string | null;
  cm_dimensions?: string | null;
  dpi?: number | null;
  finish_mode?: string | null;
  finish_label?: string | null;
  frame_id?: string | null;
  frame_name?: string | null;
  frame_price_pen?: number | null;
  catalog_discount_label?: string | null;
  catalog_discount_pen?: number | null;
  original_size_price_pen?: number | null;
  allow_coupon_stacking?: boolean | null;
  pet_count?: number | null;
  selected_variant_id?: string | null;
  master_art_url?: string | null;
  notes?: string | null;
  dedication_note?: string | null;
  pet_inscription?: {
    enabled: boolean;
    pet_name: string;
    color?: string;
    style?: string;
  } | null;
  selected_options?: Array<{
    group_id: string;
    group_name: string;
    value_id: string;
    value_label: string;
    price_modifier_pen: number;
  }>;
  [key: string]: unknown;
}

export interface CartItem {
  id: string;
  signature: string;
  added_at: string;
  quantity: number;
  product_id: string;
  generation_job_id?: string | null;
  selected_variant_id?: string | null;
  pet_photo_url?: string | null;
  generated_art_url: string;
  unit_price: number;
  customizations: CartItemCustomizations;
}

export interface StoredCartState {
  items: CartItem[];
  coupon: CartCouponSnapshot | null;
  updated_at: string;
}

export type AddCartItemInput = Omit<CartItem, "id" | "signature" | "added_at" | "quantity"> & {
  quantity?: number;
};

export function buildCartItemSignature(item: AddCartItemInput): string {
  const c = item.customizations || {};
  const parts = [
    c.product_type || "cuadros_personalizados",
    item.product_id || "",
    item.generation_job_id || "",
    item.selected_variant_id || c.selected_variant_id || "",
    item.generated_art_url || "",
    c.size_id || "",
    c.frame_id || "",
    c.pet_inscription?.enabled ? c.pet_inscription.pet_name.trim().toLowerCase() : "",
    c.pet_inscription?.enabled ? c.pet_inscription.color || "" : "",
    c.crop_position
      ? `${Math.round(c.crop_position.x * 100)},${Math.round(c.crop_position.y * 100)}`
      : "",
    (c.dedication_note || "").trim().toLowerCase(),
    Array.isArray(c.selected_options) && c.selected_options.length > 0
      ? c.selected_options
          .map((o) => `${o.group_id}:${o.value_id}`)
          .sort()
          .join(",")
      : "",
  ];
  return parts.join("|");
}

function generateCartItemId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `cart_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

export function loadStoredCart(): StoredCartState {
  if (typeof window === "undefined") {
    return { items: [], coupon: null, updated_at: "" };
  }
  try {
    const raw = localStorage.getItem(CART_STORAGE_KEY);
    if (!raw) return { items: [], coupon: null, updated_at: "" };
    const parsed = JSON.parse(raw) as Partial<StoredCartState>;
    const items = Array.isArray(parsed.items)
      ? parsed.items.filter(
          (it): it is CartItem =>
            Boolean(it) &&
            typeof it.id === "string" &&
            typeof it.generated_art_url === "string" &&
            typeof it.unit_price === "number" &&
            Number.isFinite(it.unit_price) &&
            it.quantity > 0,
        )
      : [];
    return {
      items,
      coupon: parsed.coupon || null,
      updated_at: typeof parsed.updated_at === "string" ? parsed.updated_at : "",
    };
  } catch {
    return { items: [], coupon: null, updated_at: "" };
  }
}

export function saveStoredCart(state: StoredCartState): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(state));
    // Mantener retrocompatibilidad con apolena_checkout_draft usando el primer item
    if (state.items.length > 0) {
      const primary = state.items[0];
      localStorage.setItem(
        "apolena_checkout_draft",
        JSON.stringify({
          product_id: primary.product_id,
          generation_job_id: primary.generation_job_id ?? null,
          selected_variant_id: primary.selected_variant_id ?? null,
          pet_photo_url: primary.pet_photo_url ?? null,
          generated_art_url: primary.generated_art_url,
          unit_price: primary.unit_price,
          customizations: primary.customizations,
          coupon: state.coupon,
        }),
      );
    } else {
      localStorage.removeItem("apolena_checkout_draft");
    }
    window.dispatchEvent(new CustomEvent(CART_UPDATED_EVENT));
  } catch {
    // Ignore storage quota errors
  }
}

export function createCartItem(input: AddCartItemInput): CartItem {
  const qty = Math.min(
    CART_MAX_ITEM_QUANTITY,
    Math.max(1, Math.floor(Number(input.quantity) || 1)),
  );
  return {
    ...input,
    id: generateCartItemId(),
    signature: buildCartItemSignature(input),
    added_at: new Date().toISOString(),
    quantity: qty,
  };
}

export function getCartTotalQuantity(items: CartItem[]): number {
  return items.reduce((sum, it) => sum + Math.max(1, it.quantity || 1), 0);
}

export function getCartSubtotal(items: CartItem[]): number {
  return (
    Math.round(
      items.reduce(
        (sum, it) => sum + Number(it.unit_price || 0) * Math.max(1, it.quantity || 1),
        0,
      ) * 100,
    ) / 100
  );
}

export function getCartCatalogSavings(items: CartItem[]): number {
  return (
    Math.round(
      items.reduce(
        (sum, it) =>
          sum +
          Number(it.customizations?.catalog_discount_pen || 0) *
            Math.max(1, it.quantity || 1),
        0,
      ) * 100,
    ) / 100
  );
}

export function getCartItemDisplayTitle(item: CartItem): string {
  const c = item.customizations;
  if (c?.product_type === "fotolienzo") {
    return "Fotolienzo Personalizado";
  }
  if (c?.product_type === "retrato_lapiz") {
    return "Retrato a Lápiz";
  }
  if (c?.product_type === "cuadros_duo") {
    return c?.theme_name
      ? `Cuadro Dúo · ${c.theme_name}`
      : "Cuadro Dúo (2 Mascotas)";
  }
  return c?.theme_name
    ? `Estilo Personalizado · ${c.theme_name}`
    : "Estilo Personalizado";
}

const CART_EDIT_ROUTE_BY_PRODUCT_TYPE: Record<string, string> = {
  fotolienzo: "/productos/fotolienzo",
  retrato_lapiz: "/products/retrato-a-lapiz",
  cuadros_duo: "/products/cuadros-duo",
  cuadros_personalizados: "/products/cuadros-personalizados",
};

/**
 * Construye la ruta de edición escalable por product_type para cualquier ítem del carrito.
 * Al agregar nuevos productos, basta registrar su ruta en CART_EDIT_ROUTE_BY_PRODUCT_TYPE.
 */
export function getCartItemEditHref(item: CartItem): string {
  const productType = item.customizations?.product_type || "cuadros_personalizados";
  const params = new URLSearchParams();
  params.set("editCartItem", item.id);

  // Flujo v2 unificado: los retratos IA editan directamente en `/personalizar/[jobId]`
  if (
    (productType === "cuadros_personalizados" ||
      productType === "cuadros_duo" ||
      productType === "retrato_lapiz") &&
    item.generation_job_id
  ) {
    return `/personalizar/${encodeURIComponent(item.generation_job_id)}?${params.toString()}`;
  }

  const baseRoute =
    CART_EDIT_ROUTE_BY_PRODUCT_TYPE[productType] ||
    "/products/cuadros-personalizados";
  return `${baseRoute}?${params.toString()}`;
}
