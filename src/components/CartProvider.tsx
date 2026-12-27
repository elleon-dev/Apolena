"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import dynamic from "next/dynamic";
import {
  buildCartItemSignature,
  CART_MAX_ITEM_QUANTITY,
  CART_UPDATED_EVENT,
  createCartItem,
  getCartCatalogSavings,
  getCartSubtotal,
  getCartTotalQuantity,
  loadStoredCart,
  saveStoredCart,
  type AddCartItemInput,
  type CartCouponSnapshot,
  type CartItem,
} from "@/lib/cart";
import {
  getKnownLeadEmail,
  saveKnownLeadCartId,
  syncLeadActivity,
} from "@/lib/lead-capture";
import { hasAuthSessionHint } from "@/lib/client-session";

const CartDrawer = dynamic(
  () => import("@/components/CartDrawer").then((mod) => mod.CartDrawer),
  { ssr: false },
);

interface CartContextValue {
  items: CartItem[];
  coupon: CartCouponSnapshot | null;
  itemCount: number;
  subtotal: number;
  catalogSavings: number;
  isHydrated: boolean;
  isDrawerOpen: boolean;
  openDrawer: () => void;
  closeDrawer: () => void;
  addItem: (
    item: AddCartItemInput,
    options?: { openDrawer?: boolean; coupon?: CartCouponSnapshot | null },
  ) => CartItem;
  updateItem: (
    itemId: string,
    item: AddCartItemInput,
    options?: { openDrawer?: boolean; coupon?: CartCouponSnapshot | null },
  ) => CartItem | null;
  updateQuantity: (itemId: string, quantity: number) => void;
  removeItem: (itemId: string) => void;
  setCoupon: (coupon: CartCouponSnapshot | null) => void;
  clearCart: () => void;
}

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [coupon, setCouponState] = useState<CartCouponSnapshot | null>(null);
  const [isHydrated, setIsHydrated] = useState(false);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [hasOpenedDrawer, setHasOpenedDrawer] = useState(false);

  const hydrateFromStorage = useCallback(() => {
    const stored = loadStoredCart();
    setItems(stored.items);
    setCouponState(stored.coupon);
    setIsHydrated(true);
  }, []);

  useEffect(() => {
    hydrateFromStorage();

    const handleSync = () => {
      const stored = loadStoredCart();
      setItems(stored.items);
      setCouponState(stored.coupon);
    };

    window.addEventListener("storage", handleSync);
    window.addEventListener(CART_UPDATED_EVENT, handleSync);
    return () => {
      window.removeEventListener("storage", handleSync);
      window.removeEventListener(CART_UPDATED_EVENT, handleSync);
    };
  }, [hydrateFromStorage]);

  // Restauración silenciosa de carrito en la nube si el usuario inicia sesión en otro dispositivo con carrito vacío
  useEffect(() => {
    if (!isHydrated || items.length > 0 || !hasAuthSessionHint()) return;
    if (typeof window === "undefined") return;
    const guardKey = "apolena_cloud_cart_restored_v1";
    try {
      if (window.sessionStorage.getItem(guardKey) === "1") return;
      window.sessionStorage.setItem(guardKey, "1");
    } catch {}

    let cancelled = false;
    fetch("/api/lead-capture/recover?mine=1", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((rec) => {
        if (cancelled || !rec?.found || !Array.isArray(rec.items) || rec.items.length === 0) {
          return;
        }
        const currentStored = loadStoredCart();
        if (currentStored.items.length > 0) return;

        const restoredItems: CartItem[] = [];
        for (const it of rec.items) {
          if (it?.generated_art_url && it?.customizations) {
            restoredItems.push(
              createCartItem({
                product_id: String(it.product_id || ""),
                generation_job_id: it.generation_job_id ?? null,
                selected_variant_id: it.selected_variant_id ?? null,
                pet_photo_url: it.pet_photo_url ?? null,
                generated_art_url: String(it.generated_art_url),
                unit_price: Number(it.unit_price || 0),
                quantity: Math.max(1, Number(it.quantity || 1)),
                customizations: it.customizations,
              }),
            );
          }
        }
        if (restoredItems.length === 0) return;
        if (typeof rec.id === "string") {
          saveKnownLeadCartId(rec.id);
        }
        setItems(restoredItems);
        saveStoredCart({
          items: restoredItems,
          coupon: currentStored.coupon,
          updated_at: new Date().toISOString(),
        });
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [isHydrated, items.length]);

  // Sincronización silenciosa del carrito con lead_recovery_carts si ya existe un correo conocido
  useEffect(() => {
    if (!isHydrated || items.length === 0) return;
    const email = getKnownLeadEmail();
    if (!email) return;

    const timer = window.setTimeout(() => {
      const jobIds = items
        .map((it) => it.generation_job_id)
        .filter((id): id is string => Boolean(id));
      const firstType = items[0]?.customizations?.product_type;
      const resolvedLastProductType:
        | "cuadros_personalizados"
        | "cuadros_duo"
        | "fotolienzo"
        | "retrato_lapiz" =
        firstType === "fotolienzo" ||
        firstType === "cuadros_duo" ||
        firstType === "retrato_lapiz"
          ? firstType
          : "cuadros_personalizados";
      const resolvedSource =
        resolvedLastProductType === "fotolienzo"
          ? "fotolienzo"
          : resolvedLastProductType === "cuadros_duo"
            ? "cuadros_duo"
            : resolvedLastProductType === "retrato_lapiz"
              ? "retrato_lapiz"
              : "studio_auto";
      syncLeadActivity({
        email,
        source: resolvedSource,
        jobIds,
        cartItems: items,
        couponCode: coupon?.code || null,
        lastProductType: resolvedLastProductType,
        lastJobId: jobIds[0] || null,
      });
    }, 1200);

    return () => window.clearTimeout(timer);
  }, [isHydrated, items, coupon?.code]);

  // Revalidación automática contra servidor de cupones cacheados en localStorage
  // (evita mantener cupones eliminados, desactivados o vencidos en el carrito)
  useEffect(() => {
    if (!isHydrated || !coupon?.code || items.length === 0) return;
    let cancelled = false;

    const rawSubtotal = items.reduce(
      (sum, it) =>
        sum +
        (Number(it.unit_price || 0) +
          (it.customizations?.allow_coupon_stacking === false
            ? Math.max(0, Number(it.customizations?.catalog_discount_pen || 0))
            : 0)) *
          Math.max(1, it.quantity || 1),
      0,
    );

    fetch("/api/coupons/validate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        code: coupon.code,
        subtotal: Number(rawSubtotal.toFixed(2)),
      }),
    })
      .then((r) => r.json().catch(() => null))
      .then((data) => {
        if (cancelled || !data) return;
        if (!data.valid || !data.coupon) {
          const latest = loadStoredCart();
          if (latest.coupon?.code === coupon.code) {
            setCouponState(null);
            saveStoredCart({
              items: latest.items,
              coupon: null,
              updated_at: new Date().toISOString(),
            });
          }
          try {
            const rawDraft = localStorage.getItem("apolena_checkout_draft");
            if (rawDraft) {
              const parsed = JSON.parse(rawDraft);
              if (parsed?.coupon?.code === coupon.code) {
                delete parsed.coupon;
                localStorage.setItem(
                  "apolena_checkout_draft",
                  JSON.stringify(parsed),
                );
              }
            }
          } catch {}
        }
      })
      .catch(() => {
        // Error de red puntual: no borrar el cupón silenciosamente
      });

    return () => {
      cancelled = true;
    };
  }, [isHydrated, coupon?.code, items.length, isDrawerOpen]);

  const persist = useCallback(
    (nextItems: CartItem[], nextCoupon: CartCouponSnapshot | null) => {
      setItems(nextItems);
      setCouponState(nextCoupon);
      saveStoredCart({
        items: nextItems,
        coupon: nextCoupon,
        updated_at: new Date().toISOString(),
      });
    },
    [],
  );

  const openDrawer = useCallback(() => {
    setHasOpenedDrawer(true);
    setIsDrawerOpen(true);
  }, []);
  const closeDrawer = useCallback(() => setIsDrawerOpen(false), []);

  const addItem = useCallback(
    (
      input: AddCartItemInput,
      options?: { openDrawer?: boolean; coupon?: CartCouponSnapshot | null },
    ): CartItem => {
      const stored = loadStoredCart();
      const signature = buildCartItemSignature(input);
      const existingIndex = stored.items.findIndex(
        (it) => it.signature === signature,
      );

      let targetItem: CartItem;
      let nextItems: CartItem[];

      if (existingIndex >= 0) {
        const existing = stored.items[existingIndex];
        const nextQty = Math.min(
          CART_MAX_ITEM_QUANTITY,
          existing.quantity + Math.max(1, Math.floor(Number(input.quantity) || 1)),
        );
        targetItem = {
          ...existing,
          unit_price: input.unit_price,
          customizations: input.customizations,
          quantity: nextQty,
        };
        nextItems = [...stored.items];
        nextItems[existingIndex] = targetItem;
      } else {
        targetItem = createCartItem(input);
        nextItems = [...stored.items, targetItem];
      }

      const nextCoupon = options?.coupon ? options.coupon : stored.coupon;
      persist(nextItems, nextCoupon);

      if (options?.openDrawer !== false) {
        setHasOpenedDrawer(true);
        setIsDrawerOpen(true);
      }

      return targetItem;
    },
    [persist],
  );

  const updateItem = useCallback(
    (
      itemId: string,
      input: AddCartItemInput,
      options?: { openDrawer?: boolean; coupon?: CartCouponSnapshot | null },
    ): CartItem | null => {
      const stored = loadStoredCart();
      const idx = stored.items.findIndex((it) => it.id === itemId);
      if (idx === -1) {
        return addItem(input, options);
      }

      const existing = stored.items[idx];
      const updatedItem: CartItem = {
        ...existing,
        product_id: input.product_id,
        generation_job_id: input.generation_job_id ?? null,
        selected_variant_id: input.selected_variant_id ?? null,
        pet_photo_url: input.pet_photo_url ?? null,
        generated_art_url: input.generated_art_url,
        unit_price: input.unit_price,
        customizations: input.customizations,
        signature: buildCartItemSignature(input),
        quantity: input.quantity
          ? Math.min(CART_MAX_ITEM_QUANTITY, Math.max(1, Math.floor(input.quantity)))
          : existing.quantity,
      };

      const nextItems = [...stored.items];
      nextItems[idx] = updatedItem;

      const nextCoupon = options?.coupon ? options.coupon : stored.coupon;
      persist(nextItems, nextCoupon);

      if (options?.openDrawer !== false) {
        setHasOpenedDrawer(true);
        setIsDrawerOpen(true);
      }

      return updatedItem;
    },
    [addItem, persist],
  );

  const updateQuantity = useCallback(
    (itemId: string, quantity: number) => {
      const stored = loadStoredCart();
      const clamped = Math.min(
        CART_MAX_ITEM_QUANTITY,
        Math.max(1, Math.floor(quantity)),
      );
      const nextItems = stored.items.map((it) =>
        it.id === itemId ? { ...it, quantity: clamped } : it,
      );
      persist(nextItems, stored.coupon);
    },
    [persist],
  );

  const removeItem = useCallback(
    (itemId: string) => {
      const stored = loadStoredCart();
      const nextItems = stored.items.filter((it) => it.id !== itemId);
      const nextCoupon = nextItems.length === 0 ? null : stored.coupon;
      persist(nextItems, nextCoupon);
    },
    [persist],
  );

  const setCoupon = useCallback(
    (nextCoupon: CartCouponSnapshot | null) => {
      const stored = loadStoredCart();
      persist(stored.items, nextCoupon);
    },
    [persist],
  );

  const clearCart = useCallback(() => {
    persist([], null);
  }, [persist]);

  const itemCount = useMemo(() => getCartTotalQuantity(items), [items]);
  const subtotal = useMemo(() => getCartSubtotal(items), [items]);
  const catalogSavings = useMemo(() => getCartCatalogSavings(items), [items]);

  const value = useMemo<CartContextValue>(
    () => ({
      items,
      coupon,
      itemCount,
      subtotal,
      catalogSavings,
      isHydrated,
      isDrawerOpen,
      openDrawer,
      closeDrawer,
      addItem,
      updateItem,
      updateQuantity,
      removeItem,
      setCoupon,
      clearCart,
    }),
    [
      items,
      coupon,
      itemCount,
      subtotal,
      catalogSavings,
      isHydrated,
      isDrawerOpen,
      openDrawer,
      closeDrawer,
      addItem,
      updateItem,
      updateQuantity,
      removeItem,
      setCoupon,
      clearCart,
    ],
  );

  return (
    <CartContext.Provider value={value}>
      {children}
      {hasOpenedDrawer ? <CartDrawer /> : null}
    </CartContext.Provider>
  );
}

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext);
  if (!ctx) {
    throw new Error("useCart debe utilizarse dentro de CartProvider");
  }
  return ctx;
}
