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
