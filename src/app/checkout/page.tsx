"use client";

import React, { useEffect, useRef, useState, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { z } from "zod";
import { Header } from "@/components/Header";
import { FormFieldError } from "@/components/ui/FormFields";
import { OnlinePaymentSection } from "@/components/checkout/OnlinePaymentSection";
import {
  openCulqiTokenCheckout,
  runCulqi3DSChallenge,
} from "@/lib/payments/culqi-browser";
import { DEFAULT_CURRENCY, formatMoney } from "@/lib/payments/currencies";
import type {
  PublicPaymentProviderInfo,
  SupportedCurrency,
} from "@/lib/payments/types";
import {
  AppliedCouponClient,
  CouponInputBox,
} from "@/components/CouponInputBox";
import {
  computeCouponDiscountAmount,
  resolveBestDiscountOrder,
} from "@/lib/pricing-discounts";
import { removeSavedCreation } from "@/lib/studio-drafts";
import {
  ArrowLeft,
  MapPin,
  CreditCard,
  CheckCircle2,
  ArrowRight,
  Loader2,
  AlertCircle,
  Check,
  ShieldCheck,
  PenTool,
  Gift,
  Truck,
  Minus,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";
import type { OrderItemCustomizations, OrderRecord } from "@/lib/db-service";
import { DeliveryMapPicker } from "@/components/DeliveryMapPicker";
import { WhatsappAssistButton } from "@/components/WhatsappAssistButton";
import { useCart } from "@/components/CartProvider";
import {
  CART_MAX_ITEM_QUANTITY,
  getCartItemDisplayTitle,
  getCartItemEditHref,
  loadStoredCart,
  type CartItem,
} from "@/lib/cart";
import {
  buildGoogleMapsUrl,
  DeliveryPinLocation,
  formatReferenceWithPin,
} from "@/lib/delivery-location";

const checkoutContactSchema = z.object({
  name: z.string().trim().min(2, "Ingresa tu nombre completo."),
  phone: z
    .string()
    .trim()
    .min(7, "Ingresa un teléfono / WhatsApp válido."),
  email: z.string().trim().email("Ingresa un correo electrónico válido."),
  docNumber: z.string().trim().min(6, "Ingresa tu número de documento."),
  department: z.string().trim().min(2, "Ingresa tu departamento."),
  district: z.string().trim().min(2, "Ingresa tu distrito o ciudad."),
  address: z.string().trim().min(4, "Ingresa tu dirección exacta de entrega."),
});

interface CheckoutDraft {
  product_id: string;
  generation_job_id?: string | null;
  selected_variant_id?: string | null;
  pet_photo_url: string | null;
  generated_art_url: string;
  unit_price: number;
  customizations: OrderItemCustomizations;
}

const DEFAULT_DRAFT: CheckoutDraft = {
  product_id: "00000000-0000-4000-8000-000000000101",
  pet_photo_url: "/samples/cat-sample.jpg",
  generated_art_url: "/samples/cat-suit.jpg",
  unit_price: 160,
  customizations: {
    theme_id: "inca-emperor",
    theme_name: "Sapa Inca del Tahuantinsuyo",
    size_id: "size-20x30",
    size_label: "Pequeño (S) · 20 × 30 cm",
    cm_dimensions: "20 × 30 cm",
    dpi: 300,
    finish_mode: "full-bleed",
    finish_label: "Lienzo Completo (Full Bleed)",
    frame_id: "canvas-bastidor",
    frame_name: "Foto Lienzo - Estilo 3D (Bastidor incluido)",
    frame_price_pen: 0,
    pet_count: 1,
    notes: null,
  },
};

function CheckoutContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const {
    items: cartItems,
    coupon: cartCoupon,
    isHydrated: isCartHydrated,
    updateQuantity: updateCartQuantity,
    removeItem: removeCartItem,
    setCoupon: setCartCoupon,
    clearCart,
  } = useCart();
  const hasHydratedCartCouponRef = useRef(false);

  const [draft, setDraft] = useState<CheckoutDraft>(DEFAULT_DRAFT);
  const [shippingRates, setShippingRates] = useState<{
    lima_metropolitana_pen: number;
    provincias_pen: number;
  }>({
    lima_metropolitana_pen: 0,
    provincias_pen: 20,
  });

  // Contact & Delivery Location State
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [docType, setDocType] = useState<"DNI" | "CE" | "RUC">("DNI");
  const [docNumber, setDocNumber] = useState("");
  const [department, setDepartment] = useState("Lima");
  const [province, setProvince] = useState("Lima");
  const [district, setDistrict] = useState("Miraflores");
  const [address, setAddress] = useState("");
  const [reference, setReference] = useState("");
  const [deliveryPin, setDeliveryPin] = useState<DeliveryPinLocation | null>(
    null,
  );
  const [notes, setNotes] = useState("");

  // Invoice State
  const [invoiceType, setInvoiceType] = useState<"boleta" | "factura">(
    "boleta",
  );
  const [rucNumber, setRucNumber] = useState("");
  const [legalName, setLegalName] = useState("");
  const [taxAddress, setTaxAddress] = useState("");

  // User Session State
  const [currentUser, setCurrentUser] = useState<{
    id: string;
    email: string;
    name: string | null;
    phone: string | null;
    role: string;
  } | null>(null);
  const [isLoadingUser, setIsLoadingUser] = useState(true);
  const [isRestoredNotice, setIsRestoredNotice] = useState(false);
  const [isRetryNotice, setIsRetryNotice] = useState(false);

  // Multi-provider & Multi-currency Payment State (PEN default)
  const [activeCurrency] = useState<SupportedCurrency>(DEFAULT_CURRENCY);
  const [availableProviders, setAvailableProviders] = useState<
    PublicPaymentProviderInfo[]
  >([]);
  const [isLoadingProviders, setIsLoadingProviders] = useState(true);
  const [selectedProviderId, setSelectedProviderId] = useState<string>("culqi");
  const [supportWhatsapp, setSupportWhatsapp] = useState<string | null>(null);

  // Submission & Validation State
  const [isDraftReady, setIsDraftReady] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [paymentStepLabel, setPaymentStepLabel] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [appliedCoupon, setAppliedCoupon] =
    useState<AppliedCouponClient | null>(null);

  useEffect(() => {
    let hasValidDraft = false;
    try {
      const saved = localStorage.getItem("apolena_checkout_draft");
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed?.generated_art_url && parsed?.customizations) {
          setDraft(parsed);
          hasValidDraft = true;
          if (parsed?.coupon?.code) {
            setAppliedCoupon(parsed.coupon);
          }
        }
      }

      if (!hasValidDraft) {
        const storedCart = loadStoredCart();
        if (storedCart.items.length > 0) {
          const first = storedCart.items[0];
          setDraft({
            product_id: first.product_id,
            generation_job_id: first.generation_job_id ?? null,
            selected_variant_id: first.selected_variant_id ?? null,
            pet_photo_url: first.pet_photo_url ?? null,
            generated_art_url: first.generated_art_url,
            unit_price: first.unit_price,
            customizations: first.customizations as OrderItemCustomizations,
          });
          if (storedCart.coupon) {
            setAppliedCoupon(storedCart.coupon);
          }
          hasValidDraft = true;
        }
      }

      if (!hasValidDraft) {
        router.replace("/");
        return;
      }

      setIsDraftReady(true);

      const savedForm = localStorage.getItem("apolena_pending_checkout");
      if (savedForm) {
        const p = JSON.parse(savedForm);
        if (p.name) setName(p.name);
        if (p.phone) setPhone(p.phone);
        if (p.email) setEmail(p.email);
        if (p.docType) setDocType(p.docType);
        if (p.docNumber) setDocNumber(p.docNumber);
        if (p.department) setDepartment(p.department);
        if (p.province) setProvince(p.province);
        if (p.district) setDistrict(p.district);
        if (p.address) setAddress(p.address);
        if (p.reference) setReference(p.reference);
        if (p.deliveryPin) setDeliveryPin(p.deliveryPin);
        if (p.notes) setNotes(p.notes);
        if (p.invoiceType) setInvoiceType(p.invoiceType);
        if (p.rucNumber) setRucNumber(p.rucNumber);
        if (p.legalName) setLegalName(p.legalName);
        if (p.taxAddress) setTaxAddress(p.taxAddress);
        if (p.selectedProviderId) setSelectedProviderId(p.selectedProviderId);
      }
    } catch {}

    const isPending = searchParams.get("pendingOrder") === "true";
    if (isPending) {
      setIsRestoredNotice(true);
    }
    if (searchParams.get("retry") === "1") {
      setIsRetryNotice(true);
    }

    fetch(`/api/payments/providers?currency=${encodeURIComponent(DEFAULT_CURRENCY)}`, {
      cache: "no-store",
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        const list = Array.isArray(data?.providers)
          ? (data.providers as PublicPaymentProviderInfo[])
          : [];
        setAvailableProviders(list);
        if (list.length > 0) {
          setSelectedProviderId((prev) =>
            list.some((p) => p.id === prev) ? prev : list[0].id,
          );
        }
      })
      .catch(() => {})
      .finally(() => setIsLoadingProviders(false));

    fetch("/api/settings")
      .then((r) => r.json())
      .then((data) => {
        if (data?.shippingRates) setShippingRates(data.shippingRates);
        if (data?.supportWhatsapp) setSupportWhatsapp(data.supportWhatsapp);
      })
      .catch(() => {});

    fetch("/api/auth/me", { cache: "no-store" })
      .then((r) => r.json())
      .then((data) => {
        if (data?.user) {
          setCurrentUser(data.user);
          setName((prev) => prev || data.user.name || "");
          setEmail((prev) => prev || data.user.email || "");
          setPhone((prev) => prev || data.user.phone || "");
          if (data.user.address) setAddress((prev) => prev || data.user.address);
          if (data.user.district) setDistrict((prev) => prev || data.user.district);
          if (data.user.department) setDepartment((prev) => prev || data.user.department);
        } else {
          router.replace(`/auth/login?callbackUrl=${encodeURIComponent("/checkout")}`);
        }
      })
      .catch(() => {
        router.replace(`/auth/login?callbackUrl=${encodeURIComponent("/checkout")}`);
      })
      .finally(() => setIsLoadingUser(false));
  }, [searchParams, router]);

  const handleSwitchAccount = async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } catch {}
    setCurrentUser(null);
  };

  const effectiveItems: CartItem[] =
    cartItems.length > 0
      ? cartItems
      : [
          {
            id: "legacy-draft",
            signature: "legacy-draft",
            added_at: "",
            quantity: 1,
            product_id: draft.product_id,
            generation_job_id: draft.generation_job_id ?? null,
            selected_variant_id: draft.selected_variant_id ?? null,
            pet_photo_url: draft.pet_photo_url ?? null,
            generated_art_url: draft.generated_art_url,
            unit_price: draft.unit_price,
            customizations: draft.customizations as any,
          },
        ];

  const totalItemCount = effectiveItems.reduce(
    (sum, it) => sum + Math.max(1, it.quantity || 1),
    0,
  );
  const isMultiItemCart = totalItemCount > 1 || effectiveItems.length > 1;

  useEffect(() => {
    if (!isCartHydrated || hasHydratedCartCouponRef.current) return;
    hasHydratedCartCouponRef.current = true;
    if (cartCoupon && !appliedCoupon) {
      setAppliedCoupon(cartCoupon);
    }
  }, [isCartHydrated, cartCoupon, appliedCoupon]);

  useEffect(() => {
    if (!isCartHydrated || !isDraftReady || isSubmitting) return;
    if (cartItems.length === 0) {
      try {
        if (!localStorage.getItem("apolena_checkout_draft")) {
          router.replace("/");
        }
      } catch {}
    }
  }, [isCartHydrated, isDraftReady, cartItems.length, isSubmitting, router]);

  const shippingCost =
    department.trim().toLowerCase() === "lima"
      ? shippingRates.lima_metropolitana_pen
      : shippingRates.provincias_pen;

  const catalogDiscountPen = Number(
    effectiveItems
      .reduce(
        (sum, it) =>
          sum +
          Number(it.customizations?.catalog_discount_pen || 0) *
            Math.max(1, it.quantity || 1),
        0,
      )
      .toFixed(2),
  );
  const nonStackableItem = effectiveItems.find(
    (it) =>
      Number(it.customizations?.catalog_discount_pen || 0) > 0 &&
      it.customizations?.allow_coupon_stacking === false,
  );
  const catalogDiscountLabel =
    nonStackableItem?.customizations?.catalog_discount_label ||
    effectiveItems.find((it) => it.customizations?.catalog_discount_label)
      ?.customizations?.catalog_discount_label ||
    null;

  const discountItemsInput = effectiveItems.map((it) => ({
    unitPriceWithPromo: Number(it.unit_price || 0),
    quantity: Math.max(1, it.quantity || 1),
    catalogDiscountUnitPen: Number(
      it.customizations?.catalog_discount_pen || 0,
    ),
    allowCouponStacking: it.customizations?.allow_coupon_stacking !== false,
  }));

  const discountResolution = resolveBestDiscountOrder(
    discountItemsInput,
    appliedCoupon,
  );

  useEffect(() => {
    if (
      (discountResolution.couponBeatenByPromo ||
        discountResolution.couponBelowMinOrder) &&
      appliedCoupon
    ) {
      setAppliedCoupon(null);
      setCartCoupon(null);
    }
  }, [
    discountResolution.couponBeatenByPromo,
    discountResolution.couponBelowMinOrder,
    appliedCoupon,
    setCartCoupon,
  ]);

  const couponReplacedPromo =
    discountResolution.mode === "coupon_replaced_promo";
  const effectiveAppliedCoupon =
    discountResolution.effectiveCouponDiscount > 0 ? appliedCoupon : null;
  const subtotal = discountResolution.effectiveSubtotal;
  const activeCatalogPromoSavings = couponReplacedPromo
    ? Math.max(
        0,
        Number(
          (
            catalogDiscountPen - discountResolution.replacedPromoSavings
          ).toFixed(2),
        ),
      )
    : catalogDiscountPen;
  const activePromoSummaryLabel = (() => {
    let units = 0;
    const labels = new Set<string>();
    const pcts = new Set<number>();
    effectiveItems.forEach((it, idx) => {
      const unitDisc = Math.max(
        0,
        Number(it.customizations?.catalog_discount_pen || 0),
      );
      if (unitDisc <= 0) return;
      const isNonStackable = it.customizations?.allow_coupon_stacking === false;
      const isTarget =
        Boolean(effectiveAppliedCoupon) &&
        couponReplacedPromo &&
        isNonStackable &&
        (discountResolution.appliedScope === "entire_order" ||
          discountResolution.appliedItemIndex === idx);
      const qty = Math.max(1, it.quantity || 1);
      const replaced = isTarget
        ? discountResolution.appliedScope === "entire_order"
          ? qty
          : 1
        : 0;
      const remaining = Math.max(0, qty - replaced);
      if (remaining > 0) {
        units += remaining;
        if (it.customizations?.catalog_discount_label) {
          labels.add(String(it.customizations.catalog_discount_label));
        }
        const origSizePrice = Number(
          it.customizations?.original_size_price_pen || 0,
        );
        if (origSizePrice > 0) {
          pcts.add(Math.round((unitDisc / origSizePrice) * 100));
        }
      }
    });
    const label =
      labels.size === 1
        ? Array.from(labels)[0]
        : catalogDiscountLabel || "Descuento promocional";
    const pctLabel =
      pcts.size === 1 && !label.includes("%") && !label.includes("S/")
        ? `-${Array.from(pcts)[0]}%`
        : null;
    const detailParts = [
      pctLabel,
      units > 0 && totalItemCount > 1 ? `${units} und.` : null,
    ].filter(Boolean);
    return detailParts.length > 0
      ? `${label} (${detailParts.join(" · ")})`
      : label;
  })();
  const grossListSubtotal = Number(
    (subtotal + activeCatalogPromoSavings).toFixed(2),
  );
  const discountAmount = discountResolution.effectiveCouponDiscount;
  const totalAmount = Number(
    Math.max(
      0,
      discountResolution.finalProductsTotal + shippingCost,
    ).toFixed(2),
  );
  const isCourtesyOrder = totalAmount <= 0 && discountAmount > 0;

  const persistPendingCheckoutForm = () => {
    try {
      const pendingData = {
        name,
        phone,
        email,
        docType,
        docNumber,
        department,
        province,
        district,
        address,
        reference,
        deliveryPin,
        notes,
        invoiceType,
        rucNumber,
        legalName,
        taxAddress,
        selectedProviderId,
      };
      localStorage.setItem(
        "apolena_pending_checkout",
        JSON.stringify(pendingData),
      );
    } catch {}
  };

  const persistSuccessAndRedirect = (params: {
    order: OrderRecord;
    metaEventId?: string | null;
    paidAmount: number;
    paymentMethodUsed: string;
  }) => {
    const orderCode =
      params.order?.order_code || params.order?.id || "order";
    try {
      sessionStorage.setItem(
        "apolena_checkout_success",
        JSON.stringify({
          order: params.order,
          savedAt: Date.now(),
          purchaseTrack: {
            transactionId: orderCode,
            value: params.paidAmount,
            shipping: shippingCost,
            paymentMethod: params.paymentMethodUsed,
            itemName: draft.customizations?.theme_name
              ? `Cuadro Personalizado - ${draft.customizations.theme_name}`
              : "Cuadro Personalizado",
            itemVariant: draft.customizations?.size_label || undefined,
            metaEventId: params.metaEventId || null,
            contentId: draft.product_id || "cuadros-personalizados",
          },
        }),
      );
      clearCart();
      localStorage.removeItem("apolena_checkout_draft");
      localStorage.removeItem("apolena_pending_checkout");
      sessionStorage.removeItem("apolena_studio_state");
      sessionStorage.removeItem("apolena_checkout_failed");
      for (const it of effectiveItems) {
        if (it.generation_job_id) {
          removeSavedCreation(it.generation_job_id);
        }
      }
    } catch {}

    router.replace(
      `/checkout/success?order=${encodeURIComponent(orderCode)}&provider=${encodeURIComponent(params.paymentMethodUsed)}`,
    );
  };

  const redirectToFailedPage = (params: {
    provider: string;
    code?: string | null;
    reason: string;
    amount: number;
    currency: string;
  }) => {
    persistPendingCheckoutForm();
    try {
      sessionStorage.setItem(
        "apolena_checkout_failed",
        JSON.stringify({
          provider: params.provider,
          code: params.code || null,
          reason: params.reason,
          amount: params.amount,
          currency: params.currency,
          timestamp: new Date().toISOString(),
        }),
      );
    } catch {}

    const q = new URLSearchParams({
      provider: params.provider,
      reason: params.reason,
    });
    if (params.code) q.set("code", params.code);
    router.push(`/checkout/failed?${q.toString()}`);
  };

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFieldErrors({});

    const contactCheck = checkoutContactSchema.safeParse({
      name,
      phone,
      email,
      docNumber,
      department,
      district,
      address,
    });
    if (!contactCheck.success) {
      const nextErrs: Record<string, string> = {};
      for (const issue of contactCheck.error.issues) {
        const key = String(issue.path[0] || "");
        if (key && !nextErrs[key]) {
          nextErrs[key] = issue.message;
        }
      }
      setFieldErrors(nextErrs);
      setError(
        contactCheck.error.issues[0]?.message ||
          "Por favor completa todos los campos obligatorios de entrega.",
      );
      window.scrollTo({ top: 220, behavior: "smooth" });
      return;
    }

    // Si el usuario no está autenticado, guardamos el borrador en localStorage y lo enviamos a login/register
    if (!currentUser) {
      persistPendingCheckoutForm();
      const callbackUrl = "/checkout?pendingOrder=true";
      const q = new URLSearchParams({
        callbackUrl,
        email,
        name,
        phone,
      });
      router.push(`/auth/login?${q.toString()}`);
      return;
    }

    const activeProvider =
      availableProviders.find((p) => p.id === selectedProviderId) ||
      availableProviders[0] ||
      null;

    if (!isCourtesyOrder && !activeProvider) {
      setError(
        "No hay una pasarela de pago online activa en este momento. Contáctanos por WhatsApp para completar tu pedido.",
      );
      return;
    }

    persistPendingCheckoutForm();
    setIsSubmitting(true);
    setPaymentStepLabel(
      isCourtesyOrder
        ? "Confirmando orden de cortesía..."
        : "Validando total oficial...",
    );

    try {
      const primaryItem = effectiveItems[0];
      const payloadItems = effectiveItems.map((it, idx) => ({
        product_id: it.product_id,
        generation_job_id: it.generation_job_id || null,
        selected_variant_id:
          it.selected_variant_id ||
          it.customizations?.selected_variant_id ||
          "variant-1",
        pet_photo_url: it.pet_photo_url || null,
        generated_art_url: it.generated_art_url,
        quantity: Math.max(1, it.quantity || 1),
        unit_price: it.unit_price,
        customizations: {
          ...it.customizations,
          ...(idx === 0 && deliveryPin ? { delivery_location: deliveryPin } : {}),
        },
      }));

      const shippingPayload = {
        name: name.trim(),
        phone: phone.trim(),
        email: email.trim(),
        address: address.trim(),
        department: department.trim(),
        province: province.trim() || department.trim(),
        district: district.trim(),
        reference: formatReferenceWithPin(reference, deliveryPin),
        document_type: docType,
        document_number: docNumber.trim(),
        latitude: deliveryPin ? deliveryPin.lat : null,
        longitude: deliveryPin ? deliveryPin.lng : null,
        map_url: deliveryPin
          ? deliveryPin.google_maps_url ||
            buildGoogleMapsUrl(deliveryPin.lat, deliveryPin.lng)
          : null,
      };

      const invoicePayload = {
        type: invoiceType,
        doc_type: invoiceType === "factura" ? "RUC" : docType,
        number: invoiceType === "factura" ? rucNumber : docNumber,
        legal_name: invoiceType === "factura" ? legalName : name,
        tax_address: invoiceType === "factura" ? taxAddress : address,
      };

      const executeCourtesyOrder = async (couponCodeOverride?: string | null) => {
        setPaymentStepLabel("Confirmando orden de cortesía...");
        const res = await fetch("/api/orders", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            product_id: primaryItem.product_id,
            generation_job_id: primaryItem.generation_job_id || null,
            coupon_code:
              couponCodeOverride || effectiveAppliedCoupon?.code || null,
            selected_variant_id:
              primaryItem.selected_variant_id ||
              primaryItem.customizations?.selected_variant_id ||
              "variant-1",
            pet_photo_url: primaryItem.pet_photo_url,
            generated_art_url: primaryItem.generated_art_url,
            quantity: primaryItem.quantity,
            unit_price: primaryItem.unit_price,
            items: payloadItems,
            shipping_cost: shippingCost,
            payment_method: "courtesy",
            notes,
            customizations: payloadItems[0].customizations,
            shipping: shippingPayload,
            invoice: invoicePayload,
          }),
        });

        const data = await res.json();
        if (!res.ok) {
          setError(data.error || "No se pudo procesar tu orden de cortesía.");
          return;
        }

        persistSuccessAndRedirect({
          order: data.order,
          metaEventId: data.metaEventId || null,
          paidAmount: 0,
          paymentMethodUsed: "courtesy",
        });
      };

      // Rama A: Orden de cortesía cubierta al 100% por cupón (S/ 0.00)
      if (isCourtesyOrder) {
        await executeCourtesyOrder(effectiveAppliedCoupon?.code || null);
        return;
      }

      // Rama B: Cobro online multiproveedor (Culqi v4 + 3DS) con cotización autoritativa
      const quoteRes = await fetch("/api/payments/quote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          currency: activeCurrency,
          coupon_code: effectiveAppliedCoupon?.code || null,
          shipping: { department: department.trim() },
          items: payloadItems.map((it) => ({
            product_id: it.product_id,
            quantity: it.quantity,
            customizations: it.customizations,
          })),
        }),
      });
      const quoteData = await quoteRes.json().catch(() => ({}));
      if (!quoteRes.ok) {
        if (quoteRes.status === 401) {
          persistPendingCheckoutForm();
          router.push("/auth/login?callbackUrl=%2Fcheckout%3FpendingOrder%3Dtrue");
          return;
        }
        setError(
          quoteData.error ||
            "No pudimos verificar el importe de tu carrito. Intenta nuevamente.",
        );
        return;
      }

      if (quoteData.isCourtesyOrder || Number(quoteData.totalPen) <= 0) {
        await executeCourtesyOrder(
          quoteData.appliedCouponCode || effectiveAppliedCoupon?.code || null,
        );
        return;
      }

      if (
        typeof quoteData.totalPen === "number" &&
        Math.abs(quoteData.totalPen - totalAmount) > 0.01
      ) {
        setError(
          `El importe oficial de tu pedido se actualizó en el servidor a ${formatMoney(
            Number(quoteData.totalInCurrency ?? quoteData.totalPen),
            quoteData.currency || activeCurrency,
          )} por vigencia de promoción o tarifa de envío. Recarga la página para revisar el total actualizado antes de pagar.`,
        );
        return;
      }

      const idempotencyKey = crypto.randomUUID();

      if (activeProvider!.id === "culqi") {
        const publicKey = String(activeProvider!.publicConfig?.publicKey || "");
        if (!publicKey) {
          setError("Falta la llave pública de Culqi en configuración.");
          return;
        }

        setPaymentStepLabel("Abriendo pasarela segura Culqi...");
        const tokenizeOutcome = await openCulqiTokenCheckout({
          publicKey,
          amountMinor: Number(quoteData.amountMinor),
          currency: quoteData.currency || activeCurrency,
          email: email.trim(),
          enableCard: activeProvider!.publicConfig?.enableCard !== false,
          enableYape: activeProvider!.publicConfig?.enableYape !== false,
          enableInstallments:
            activeProvider!.publicConfig?.enableInstallments === true,
        });

        if (tokenizeOutcome.status === "cancelled") {
          setPaymentStepLabel(null);
          return;
        }

        if (tokenizeOutcome.status === "error") {
          redirectToFailedPage({
            provider: "culqi",
            code: "tokenization_error",
            reason: tokenizeOutcome.message,
            amount: Number(quoteData.totalInCurrency ?? totalAmount),
            currency: quoteData.currency || activeCurrency,
          });
          return;
        }

        const sendCharge = async (authentication3DS: any = null) => {
          const chargeRes = await fetch("/api/payments/charge", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              provider: "culqi",
              currency: quoteData.currency || activeCurrency,
              idempotencyKey,
              tokenId: tokenizeOutcome.tokenId,
              deviceFingerprintId: tokenizeOutcome.deviceFingerprintId,
              authentication3DS,
              coupon_code: effectiveAppliedCoupon?.code || null,
              notes: notes || null,
              items: payloadItems,
              shipping: shippingPayload,
              invoice: invoicePayload,
            }),
          });
          const chargeJson = await chargeRes.json().catch(() => ({}));
          return { ok: chargeRes.ok, statusCode: chargeRes.status, data: chargeJson };
        };

        setPaymentStepLabel("Procesando cobro seguro...");
        let attempt = await sendCharge(null);

        const releaseCancelled3DSIntent = async (
          key: string,
          reason: string,
        ) => {
          await fetch("/api/payments/cancel", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ idempotencyKey: key, reason }),
            keepalive: true,
          }).catch(() => null);
        };

        if (attempt.data?.status === "requires_3ds") {
          setPaymentStepLabel(
            "Esperando verificación de seguridad 3D Secure...",
          );
          try {
            const threeDS = await runCulqi3DSChallenge({
              publicKey,
              tokenId: tokenizeOutcome.tokenId,
              email: tokenizeOutcome.email,
              amountMinor: Number(quoteData.amountMinor),
              currency: quoteData.currency || activeCurrency,
            });
            if (!threeDS) {
              await releaseCancelled3DSIntent(idempotencyKey, "3ds_cancelled");
              redirectToFailedPage({
                provider: "culqi",
                code: "3ds_cancelled",
                reason:
                  "No se completó la verificación 3D Secure de tu banco.",
                amount: Number(quoteData.totalInCurrency ?? totalAmount),
                currency: quoteData.currency || activeCurrency,
              });
              return;
            }
            setPaymentStepLabel("Confirmando autorización 3DS...");
            attempt = await sendCharge(threeDS);
          } catch (threeDsErr: any) {
            await releaseCancelled3DSIntent(
              idempotencyKey,
              threeDsErr?.message || "3ds_failed",
            );
            redirectToFailedPage({
              provider: "culqi",
              code: "3ds_failed",
              reason:
                threeDsErr?.message ||
                "La validación 3D Secure fue rechazada o cancelada.",
              amount: Number(quoteData.totalInCurrency ?? totalAmount),
              currency: quoteData.currency || activeCurrency,
            });
            return;
          }
        }

        if (attempt.ok && attempt.data?.status === "succeeded" && attempt.data?.order) {
          persistSuccessAndRedirect({
            order: attempt.data.order,
            metaEventId: attempt.data.metaEventId || null,
            paidAmount: Number(
              attempt.data.payment?.amount ??
                quoteData.totalInCurrency ??
                totalAmount,
            ),
            paymentMethodUsed: "culqi",
          });
          return;
        }

        redirectToFailedPage({
          provider: attempt.data?.provider || "culqi",
          code: attempt.data?.code || "payment_declined",
          reason:
            attempt.data?.userMessage ||
            attempt.data?.error ||
            "No se pudo completar el cobro con tu tarjeta o cuenta.",
          amount: Number(quoteData.totalInCurrency ?? totalAmount),
          currency: quoteData.currency || activeCurrency,
        });
        return;
      }

      setError("Proveedor seleccionado en desarrollo. Elige Culqi para continuar.");
    } catch (err: any) {
      redirectToFailedPage({
        provider: selectedProviderId || "culqi",
        code: "gateway_error",
        reason:
          err?.message ||
          "Error de conexión con la pasarela de pagos. Intenta nuevamente.",
        amount: totalAmount,
        currency: activeCurrency,
      });
    } finally {
      setIsSubmitting(false);
      setPaymentStepLabel(null);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-cream-50 text-stone-900">
      <Header />

      <main className="flex-1 max-w-6xl mx-auto px-4 sm:px-8 py-10 w-full">
        {!isDraftReady ? (
          <div className="min-h-[50vh] flex items-center justify-center text-xs text-stone-500">
            <Loader2 className="w-4 h-4 animate-spin mr-2 text-[#174B3D]" />
            <span>Cargando checkout...</span>
          </div>
        ) : (
          /* ===================================================================== */
          /* FORMULARIO DE CHECKOUT: DELIVERY + PAGO 100% ONLINE MULTIPROVEEDOR    */
          /* ===================================================================== */
          <form
            noValidate
            onSubmit={handleSubmitOrder}
            className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start"
          >
            {/* Left 7 Columns: Contact, Delivery Location & Payment Method */}
            <div className="lg:col-span-7 space-y-6">
              <div className="mb-4">
                <button
                  type="button"
                  onClick={() =>
                    router.push(
                      draft.customizations?.product_type === "fotolienzo"
                        ? "/products/fotolienzo?step=2"
                        : "/products/cuadros-personalizados?step=3",
                    )
                  }
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white border border-cream-200 text-stone-700 hover:text-stone-900 hover:border-stone-300 text-xs font-medium transition-colors shadow-soft cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>
                    {draft.customizations?.product_type === "fotolienzo"
                      ? "Volver a personalizar mi fotolienzo"
                      : "Volver al resultado del retrato"}
                  </span>
                </button>
              </div>

              <div>
                <h1 className="font-serif text-3xl font-semibold text-stone-900">
                  Finalizar Orden de Compra
                </h1>
                <p className="text-xs sm:text-sm text-stone-600 mt-1">
                  Completa tus datos de entrega y realiza el{" "}
                  <strong className="text-stone-900">pago total (100%)</strong>{" "}
                  para iniciar de inmediato la fabricación de tu cuadro.
                </p>
              </div>

              {error && (
                <div className="p-4 rounded-2xl bg-terracotta-50 border border-terracotta-100 text-terracotta-700 text-xs flex items-center gap-2.5">
                  <AlertCircle className="w-4 h-4 flex-shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              {/* RETRY NOTICE BANNER */}
              {isRetryNotice && (
                <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-950 text-xs flex items-center gap-3 shadow-xs">
                  <AlertCircle className="w-5 h-5 text-amber-600 shrink-0" />
                  <div>
                    <p className="font-bold text-stone-900">
                      Tus datos siguen intactos para reintentar el pago
                    </p>
                    <p className="text-stone-700 mt-0.5">
                      Verifica tu información o selecciona otra tarjeta / Yape al pulsar el botón de pago.
                    </p>
                  </div>
                </div>
              )}

              {/* RESTORED NOTICE BANNER */}
              {isRestoredNotice && currentUser && (
                <div className="p-4 rounded-2xl bg-sage-50 border border-sage-200 text-sage-900 text-xs flex items-center gap-3 shadow-xs">
                  <CheckCircle2 className="w-5 h-5 text-sage-600 shrink-0" />
                  <div>
                    <p className="font-bold text-stone-900">
                      ¡Sesión iniciada con éxito!
                    </p>
                    <p className="text-stone-600 mt-0.5">
                      Tus datos de entrega y pago fueron restaurados. Revisa el resumen y haz clic en <strong>Confirmar Orden</strong> para completar tu pedido.
                    </p>
                  </div>
                </div>
              )}

              {/* CUENTA ACTIVA (SI ESTÁ LOGUEADO) */}
              {currentUser && (
                <div className="bg-white border border-cream-200 rounded-2xl p-4 sm:p-5 shadow-soft flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-2xl bg-[#174B3D] text-[#c6a26c] flex items-center justify-center font-bold text-sm shadow-soft">
                      {currentUser.name?.charAt(0)?.toUpperCase() || "U"}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-stone-900 text-xs sm:text-sm">
                          {currentUser.name}
                        </span>
                        <span className="text-[10px] font-semibold uppercase tracking-wider text-sage-700 bg-sage-50 px-2 py-0.5 rounded-full border border-sage-200 flex items-center gap-1">
                          <Check className="w-3 h-3 text-sage-600" />
                          <span>Cuenta Activa</span>
                        </span>
                      </div>
                      <p className="text-[11px] text-stone-500 mt-0.5">
                        {currentUser.email}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleSwitchAccount}
                    className="text-xs text-stone-500 hover:text-stone-800 underline font-medium"
                  >
                    Cambiar cuenta
                  </button>
                </div>
              )}

              {/* STEP 1: DATOS DE CONTACTO Y DELIVERY */}
              <div className="bg-white border border-cream-200 rounded-3xl p-6 shadow-soft space-y-4">
                <div className="flex items-center gap-2.5 pb-3 border-b border-cream-200">
                  <MapPin className="w-4 h-4 text-terracotta-500" />
                  <h2 className="font-serif text-lg font-semibold text-stone-900">
                    1. Datos de Contacto y Ubicación de Delivery
                  </h2>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                  <div className="space-y-1">
                    <label className="font-semibold text-stone-800 block">
                      Nombre completo *
                    </label>
                    <input
                      type="text"
                      value={name}
                      onChange={(e) => {
                        setName(e.target.value);
                        if (fieldErrors.name) setFieldErrors((p) => ({ ...p, name: "" }));
                      }}
                      placeholder="Ej. Valeria Mendoza"
                      className={`w-full px-3.5 py-2.5 rounded-xl bg-cream-50 border ${
                        fieldErrors.name ? "border-rose-400" : "border-cream-200"
                      } text-stone-900 focus:border-terracotta-500 focus:bg-white focus:outline-none`}
                    />
                    <FormFieldError message={fieldErrors.name} />
                  </div>

                  <div className="space-y-1">
                    <label className="font-semibold text-stone-800 block">
                      Teléfono / WhatsApp *
                    </label>
                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) => {
                        setPhone(e.target.value);
                        if (fieldErrors.phone) setFieldErrors((p) => ({ ...p, phone: "" }));
                      }}
                      placeholder="999 888 777"
                      className={`w-full px-3.5 py-2.5 rounded-xl bg-cream-50 border ${
                        fieldErrors.phone ? "border-rose-400" : "border-cream-200"
                      } text-stone-900 focus:border-terracotta-500 focus:bg-white focus:outline-none`}
                    />
                    <FormFieldError message={fieldErrors.phone} />
                  </div>

                  <div className="space-y-1">
                    <label className="font-semibold text-stone-800 block">
                      Correo electrónico (para recibir tu Tracking ID) *
                    </label>
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        if (fieldErrors.email) setFieldErrors((p) => ({ ...p, email: "" }));
                      }}
                      placeholder="tu@correo.com"
                      className={`w-full px-3.5 py-2.5 rounded-xl bg-cream-50 border ${
                        fieldErrors.email ? "border-rose-400" : "border-cream-200"
                      } text-stone-900 focus:border-terracotta-500 focus:bg-white focus:outline-none`}
                    />
                    <FormFieldError message={fieldErrors.email} />
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <div className="space-y-1">
                      <label className="font-semibold text-stone-800 block">
                        Doc.
                      </label>
                      <select
                        value={docType}
                        onChange={(e) =>
                          setDocType(e.target.value as "DNI" | "CE" | "RUC")
                        }
                        className="w-full px-2.5 py-2.5 rounded-xl bg-cream-50 border border-cream-200 text-stone-900 focus:border-terracotta-500 focus:outline-none"
                      >
                        <option value="DNI">DNI</option>
                        <option value="CE">CE</option>
                        <option value="RUC">RUC</option>
                      </select>
                    </div>
                    <div className="col-span-2 space-y-1">
                      <label className="font-semibold text-stone-800 block">
                        N° Documento *
                      </label>
                      <input
                        type="text"
                        value={docNumber}
                        onChange={(e) => {
                          setDocNumber(e.target.value);
                          if (fieldErrors.docNumber) setFieldErrors((p) => ({ ...p, docNumber: "" }));
                        }}
                        placeholder="72849102"
                        className={`w-full px-3.5 py-2.5 rounded-xl bg-cream-50 border ${
                          fieldErrors.docNumber ? "border-rose-400" : "border-cream-200"
                        } text-stone-900 focus:border-terracotta-500 focus:bg-white focus:outline-none`}
                      />
                      <FormFieldError message={fieldErrors.docNumber} />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="font-semibold text-stone-800 block">
                      Departamento *
                    </label>
                    <input
                      type="text"
                      value={department}
                      onChange={(e) => {
                        setDepartment(e.target.value);
                        if (fieldErrors.department) setFieldErrors((p) => ({ ...p, department: "" }));
                      }}
                      placeholder="Lima"
                      className={`w-full px-3.5 py-2.5 rounded-xl bg-cream-50 border ${
                        fieldErrors.department ? "border-rose-400" : "border-cream-200"
                      } text-stone-900 focus:border-terracotta-500 focus:bg-white focus:outline-none`}
                    />
                    <FormFieldError message={fieldErrors.department} />
                  </div>

                  <div className="space-y-1">
                    <label className="font-semibold text-stone-800 block">
                      Distrito / Ciudad *
                    </label>
                    <input
                      type="text"
                      value={district}
                      onChange={(e) => {
                        setDistrict(e.target.value);
                        if (fieldErrors.district) setFieldErrors((p) => ({ ...p, district: "" }));
                      }}
                      placeholder="Ej. Miraflores, Surco, San Isidro"
                      className={`w-full px-3.5 py-2.5 rounded-xl bg-cream-50 border ${
                        fieldErrors.district ? "border-rose-400" : "border-cream-200"
                      } text-stone-900 focus:border-terracotta-500 focus:bg-white focus:outline-none`}
                    />
                    <FormFieldError message={fieldErrors.district} />
                  </div>

                  <div className="sm:col-span-2 p-3 rounded-2xl bg-[#FFFBF2] border border-[#c6a26c]/35 text-xs flex items-center gap-2.5">
                    <Truck className="w-4 h-4 text-[#c6a26c] shrink-0" />
                    <p className="text-[11px] text-stone-700 leading-snug">
                      {department.trim().toLowerCase() === "lima" ? (
                        <span>
                          <strong>Envíos a Lima Metropolitana:</strong> Tu pedido llegará en <strong>3 a 5 días hábiles</strong> luego de realizada la compra.
                        </span>
                      ) : (
                        <span>
                          <strong>Envíos a provincia y otros distritos:</strong> Tu pedido llegará en <strong>5 a 7 días hábiles</strong> luego de realizada la compra.
                        </span>
                      )}
                    </p>
                  </div>

                  <div className="sm:col-span-2 space-y-1">
                    <label className="font-semibold text-stone-800 block">
                      Dirección exacta de entrega *
                    </label>
                    <input
                      type="text"
                      value={address}
                      onChange={(e) => {
                        setAddress(e.target.value);
                        if (fieldErrors.address) setFieldErrors((p) => ({ ...p, address: "" }));
                      }}
                      placeholder="Av. / Calle, número, interior o departamento"
                      className={`w-full px-3.5 py-2.5 rounded-xl bg-cream-50 border ${
                        fieldErrors.address ? "border-rose-400" : "border-cream-200"
                      } text-stone-900 focus:border-terracotta-500 focus:bg-white focus:outline-none`}
                    />
                    <FormFieldError message={fieldErrors.address} />
                  </div>

                  <div className="sm:col-span-2 space-y-1">
                    <label className="font-semibold text-stone-800 block">
                      Referencia de ubicación (Opcional)
                    </label>
                    <input
                      type="text"
                      value={reference}
                      onChange={(e) => setReference(e.target.value)}
                      placeholder="Ej. Frente al parque, portón de madera..."
                      className="w-full px-3.5 py-2.5 rounded-xl bg-cream-50 border border-cream-200 text-stone-900 focus:border-terracotta-500 focus:bg-white focus:outline-none"
                    />
                  </div>

                  {/* MAPA INTERACTIVO CON PIN EXACTO */}
                  <DeliveryMapPicker
                    address={address}
                    district={district}
                    department={department}
                    value={deliveryPin}
                    onChange={setDeliveryPin}
                    onSelectSuggestedAddress={(suggestedAddr) => {
                      if (!address.trim()) {
                        setAddress(suggestedAddr);
                      }
                    }}
                  />
                </div>
              </div>

              {/* STEP 2: PAGO TOTAL 100% (YAPE, PLIN O TRANSFERENCIA) O CORTESÍA 100% */}
              <div className="bg-white border border-cream-200 rounded-3xl p-6 shadow-soft space-y-5">
                <div className="flex items-center justify-between pb-3 border-b border-cream-200">
                  <div className="flex items-center gap-2.5">
                    <CreditCard className="w-4 h-4 text-terracotta-500" />
                    <h2 className="font-serif text-lg font-semibold text-stone-900">
                      {isCourtesyOrder
                        ? "2. Pedido Cubierto al 100% (S/ 0.00)"
                        : `2. Pago Total del Pedido (S/ ${totalAmount.toFixed(2)})`}
                    </h2>
                  </div>
                  <span
                    className={`text-[11px] font-semibold px-2.5 py-1 rounded-full border ${
                      isCourtesyOrder
                        ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                        : "bg-[#174B3D]/10 text-[#174B3D] border-[#174B3D]/20"
                    }`}
                  >
                    {isCourtesyOrder
                      ? "Cortesía · 100% Cubierto"
                      : "Pago Único 100%"}
                  </span>
                </div>

                {/* Cupón visible antes de los métodos de pago en Mobile para ocultar el voucher al instante al aplicar 100% */}
                <div className="lg:hidden">
                  <CouponInputBox
                    subtotal={discountResolution.validationSubtotalForCoupon}
                    discountItems={discountItemsInput}
                    totalUnits={totalItemCount}
                    appliedCoupon={
                      effectiveAppliedCoupon
                        ? { ...effectiveAppliedCoupon, discountAmount }
                        : null
                    }
                    onApply={(coupon) => {
                      setAppliedCoupon(coupon);
                      setCartCoupon(coupon);
                    }}
                    onRemove={() => {
                      setAppliedCoupon(null);
                      setCartCoupon(null);
                    }}
                    compact
                    nonStackablePromoSavings={
                      discountResolution.nonStackablePromoSavings
                    }
                    nonStackablePromoLabel={catalogDiscountLabel}
                    replacedPromoExtraSavings={
                      couponReplacedPromo
                        ? discountResolution.extraSavingsOverPromo
                        : 0
                    }
                  />
                </div>

                {isCourtesyOrder ? (
                  <div className="p-5 rounded-2xl bg-emerald-50/80 border border-emerald-200 flex items-start gap-3.5 text-xs">
                    <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <p className="font-bold text-emerald-950 text-sm">
                        Tu cupón {effectiveAppliedCoupon?.code} cubre el 100% de esta
                        orden
                      </p>
                      <p className="text-emerald-900/90 leading-relaxed">
                        El total a pagar es <strong>S/ 0.00</strong>. No
                        necesitas realizar ninguna transferencia ni adjuntar
                        comprobante; tu orden se verificará automáticamente al
                        confirmar.
                      </p>
                    </div>
                  </div>
                ) : (
                  <>
                  <OnlinePaymentSection
                    providers={availableProviders}
                    selectedProviderId={selectedProviderId}
                    onSelectProvider={setSelectedProviderId}
                    isLoading={isLoadingProviders}
                    totalAmount={totalAmount}
                    currency={activeCurrency}
                  />
                  </>
                )}
              </div>
            </div>

            {/* Right 5 Columns: Order Summary & Payment Breakdown */}
            <div className="lg:col-span-5 space-y-5 lg:sticky lg:top-28">
              <div className="bg-white border border-cream-200 rounded-3xl p-6 shadow-soft space-y-5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-serif text-xl font-semibold text-stone-900">
                    {isMultiItemCart
                      ? `Resumen de tu Carrito (${totalItemCount})`
                      : "Resumen de tu Cuadro Personalizado"}
                  </h3>
                  {isMultiItemCart && (
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#174B3D]/10 text-[#174B3D] border border-[#174B3D]/20">
                      Envío único
                    </span>
                  )}
                </div>

                {isMultiItemCart && (
                  <div className="p-3 rounded-2xl bg-emerald-50/80 border border-emerald-200 flex items-start gap-2.5 text-[11px] text-emerald-900 leading-relaxed">
                    <Truck className="w-4 h-4 text-[#174B3D] shrink-0 mt-0.5" />
                    <span>
                      Cada producto pasa por su propio taller y luego los
                      consolidamos en nuestra oficina para entregártelos juntos
                      en un solo envío.
                    </span>
                  </div>
                )}

                <div className="space-y-3 max-h-[380px] overflow-y-auto pr-0.5">
                  {effectiveItems.map((item, idx) => {
                    const isItemFotolienzo =
                      item.customizations?.product_type === "fotolienzo";
                    const itemCatalogDiscAny = Math.max(
                      0,
                      Number(item.customizations?.catalog_discount_pen || 0),
                    );
                    const itemNonStackableDisc =
                      itemCatalogDiscAny > 0 &&
                      item.customizations?.allow_coupon_stacking === false
                        ? itemCatalogDiscAny
                        : 0;
                    const isCouponTargetItem =
                      Boolean(effectiveAppliedCoupon) &&
                      (discountResolution.appliedScope === "entire_order" ||
                        discountResolution.appliedItemIndex === idx);
                    const replacedUnitsOnItem =
                      couponReplacedPromo &&
                      itemNonStackableDisc > 0 &&
                      isCouponTargetItem
                        ? discountResolution.appliedScope === "entire_order"
                          ? item.quantity
                          : 1
                        : 0;
                    const itemPreCouponTotal = Number(
                      (
                        Number(item.unit_price || 0) * item.quantity +
                        itemNonStackableDisc * replacedUnitsOnItem
                      ).toFixed(2),
                    );
                    const itemGrossListTotal = Number(
                      (
                        (Number(item.unit_price || 0) + itemCatalogDiscAny) *
                        item.quantity
                      ).toFixed(2),
                    );
                    const itemCouponDisc =
                      effectiveAppliedCoupon && discountAmount > 0
                        ? discountResolution.appliedScope === "single_unit"
                          ? discountResolution.appliedItemIndex === idx
                            ? discountAmount
                            : 0
                          : effectiveItems.length === 1
                            ? discountAmount
                            : effectiveAppliedCoupon.type === "percentage"
                              ? computeCouponDiscountAmount(
                                  itemPreCouponTotal,
                                  effectiveAppliedCoupon,
                                )
                              : 0
                        : 0;
                    const itemLineTotal = Number(
                      Math.max(0, itemPreCouponTotal - itemCouponDisc).toFixed(
                        2,
                      ),
                    );
                    const showItemStrikethrough =
                      itemGrossListTotal > itemLineTotal + 0.005;
                    const canManageCartItem = cartItems.length > 0;
                    return (
                      <div
                        key={item.id}
                        className="flex items-start gap-3.5 p-3.5 rounded-2xl bg-cream-50 border border-cream-200"
                      >
                        <img
                          src={item.generated_art_url}
                          alt={getCartItemDisplayTitle(item)}
                          className="w-20 h-24 rounded-xl object-cover border border-cream-200 flex-shrink-0"
                        />
                        <div className="text-xs space-y-1 min-w-0 flex-1">
                          <div className="flex items-start justify-between gap-2">
                            <span className="text-[10px] font-semibold uppercase tracking-wider text-terracotta-600 truncate">
                              {isItemFotolienzo
                                ? "Fotolienzo Personalizado"
                                : item.customizations?.theme_name ||
                                  "Estilo Personalizado"}
                            </span>
                            {canManageCartItem && (
                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() =>
                                    router.push(getCartItemEditHref(item))
                                  }
                                  aria-label="Editar producto"
                                  title="Editar medida, marco o nombre"
                                  className="p-1 rounded-lg text-stone-400 hover:text-[#174B3D] hover:bg-[#174B3D]/10 transition-colors cursor-pointer"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                {effectiveItems.length > 1 && (
                                  <button
                                    type="button"
                                    onClick={() => removeCartItem(item.id)}
                                    aria-label="Quitar producto"
                                    title="Eliminar del carrito"
                                    className="p-1 rounded-lg text-stone-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                          <h4 className="font-semibold text-stone-900 leading-snug">
                            {isItemFotolienzo
                              ? "Fotolienzo Personalizado"
                              : "Cuadro Artístico Personalizado"}
                          </h4>
                          <p className="text-stone-600">
                            Medida:{" "}
                            <strong>{item.customizations?.size_label}</strong>
                          </p>
                          <p className="text-stone-600">
                            Presentación:{" "}
                            <strong>
                              {item.customizations?.frame_name ||
                                "Lienzo de tela canvas en bastidor"}
                            </strong>
                          </p>
                          {item.customizations?.pet_inscription?.enabled &&
                            item.customizations.pet_inscription.pet_name && (
                              <div className="pt-1">
                                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-amber-50 text-amber-900 border border-amber-200 text-[11px] font-medium">
                                  <PenTool className="w-3 h-3 text-[#c6a26c]" />
                                  <span>
                                    Nombre:{" "}
                                    <strong className="font-brush text-stone-950 font-bold text-sm tracking-wide">
                                      &ldquo;
                                      {item.customizations.pet_inscription.pet_name}
                                      &rdquo;
                                    </strong>
                                  </span>
                                </span>
                              </div>
                            )}
                          {item.customizations?.dedication_note && (
                            <div className="pt-1">
                              <span className="inline-flex items-start gap-1.5 px-2.5 py-1.5 rounded-xl bg-terracotta-50/70 text-stone-800 border border-terracotta-200/80 text-[11px] font-medium w-full">
                                <Gift className="w-3.5 h-3.5 text-[#c6a26c] shrink-0 mt-0.5" />
                                <span className="leading-relaxed">
                                  Dedicatoria:{" "}
                                  <strong className="text-stone-900 font-semibold italic">
                                    &ldquo;{item.customizations.dedication_note}&rdquo;
                                  </strong>
                                </span>
                              </span>
                            </div>
                          )}

                          <div className="flex items-center justify-between gap-2 pt-2 mt-1 border-t border-cream-200/80">
                            {canManageCartItem ? (
                              <div className="inline-flex items-center gap-1 rounded-full border border-cream-200 bg-white px-1 py-0.5">
                                <button
                                  type="button"
                                  disabled={item.quantity <= 1}
                                  onClick={() =>
                                    updateCartQuantity(item.id, item.quantity - 1)
                                  }
                                  aria-label="Disminuir cantidad"
                                  className="w-5 h-5 rounded-full hover:bg-cream-50 text-stone-700 disabled:opacity-40 flex items-center justify-center cursor-pointer"
                                >
                                  <Minus className="w-3 h-3" />
                                </button>
                                <span className="w-5 text-center text-[11px] font-bold text-stone-900">
                                  {item.quantity}
                                </span>
                                <button
                                  type="button"
                                  disabled={item.quantity >= CART_MAX_ITEM_QUANTITY}
                                  onClick={() =>
                                    updateCartQuantity(item.id, item.quantity + 1)
                                  }
                                  aria-label="Aumentar cantidad"
                                  className="w-5 h-5 rounded-full hover:bg-cream-50 text-stone-700 disabled:opacity-40 flex items-center justify-center cursor-pointer"
                                >
                                  <Plus className="w-3 h-3" />
                                </button>
                              </div>
                            ) : (
                              <span className="text-[11px] text-stone-500">
                                Cantidad: {item.quantity}
                              </span>
                            )}
                            <div className="text-right">
                              {showItemStrikethrough && (
                                <span className="block text-[10px] text-stone-400 line-through leading-none mb-0.5">
                                  S/ {itemGrossListTotal.toFixed(2)}
                                </span>
                              )}
                              <span className="font-bold text-[#174B3D] text-xs">
                                S/ {itemLineTotal.toFixed(2)}
                              </span>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Financial Breakdown */}
                <div className="space-y-2.5 text-xs pt-2 border-t border-cream-200">
                  <div className="flex justify-between text-stone-600">
                    <span>
                      {activeCatalogPromoSavings > 0
                        ? isMultiItemCart
                          ? `Precio lista (${totalItemCount} productos)`
                          : "Precio lista"
                        : isMultiItemCart
                          ? `Subtotal (${totalItemCount} productos)`
                          : "Subtotal Cuadro"}
                    </span>
                    <span className="font-medium text-stone-900">
                      S/ {grossListSubtotal.toFixed(2)}
                    </span>
                  </div>
                  <div className="flex justify-between text-stone-600">
                    <span>Delivery ({department})</span>
                    <span className="font-medium text-stone-900">
                      S/ {shippingCost.toFixed(2)}
                    </span>
                  </div>
                  <p className="text-[10px] text-stone-500 italic">
                    {department.trim().toLowerCase() === "lima"
                      ? "Lima Metropolitana: Llega en 3 a 5 días hábiles luego de tu compra."
                      : "Provincia / otros distritos: Llega en 5 a 7 días hábiles luego de tu compra."}
                  </p>
                  {deliveryPin && (
                    <div className="p-2.5 rounded-xl bg-sage-50 border border-sage-200 flex items-center justify-between gap-2 text-[11px] text-sage-900">
                      <span className="flex items-center gap-1.5 font-semibold truncate">
                        <MapPin className="w-3.5 h-3.5 text-[#174B3D] shrink-0" />
                        <span className="truncate">
                          Pin GPS fijado ({deliveryPin.lat.toFixed(4)},{" "}
                          {deliveryPin.lng.toFixed(4)})
                        </span>
                      </span>
                      <CheckCircle2 className="w-3.5 h-3.5 text-sage-600 shrink-0" />
                    </div>
                  )}
                  <div className="hidden lg:block pt-2">
                    <CouponInputBox
                      subtotal={discountResolution.validationSubtotalForCoupon}
                      discountItems={discountItemsInput}
                      totalUnits={totalItemCount}
                      appliedCoupon={
                        effectiveAppliedCoupon
                          ? { ...effectiveAppliedCoupon, discountAmount }
                          : null
                      }
                      onApply={(coupon) => {
                        setAppliedCoupon(coupon);
                        setCartCoupon(coupon);
                      }}
                      onRemove={() => {
                        setAppliedCoupon(null);
                        setCartCoupon(null);
                      }}
                      compact
                      nonStackablePromoSavings={
                        discountResolution.nonStackablePromoSavings
                      }
                      nonStackablePromoLabel={catalogDiscountLabel}
                      replacedPromoExtraSavings={
                        couponReplacedPromo
                          ? discountResolution.extraSavingsOverPromo
                          : 0
                      }
                    />
                  </div>
                  {activeCatalogPromoSavings > 0 && (
                    <div className="flex justify-between text-xs font-semibold text-emerald-700 pt-1">
                      <span>{activePromoSummaryLabel}</span>
                      <span>- S/ {activeCatalogPromoSavings.toFixed(2)}</span>
                    </div>
                  )}
                  {effectiveAppliedCoupon && discountAmount > 0 && (
                    <div className="flex justify-between text-xs font-semibold text-emerald-700 pt-1">
                      <span>
                        Cupón{" "}
                        <span className="font-mono">
                          {effectiveAppliedCoupon.code}
                        </span>{" "}
                        (
                        {effectiveAppliedCoupon.type === "percentage"
                          ? `-${effectiveAppliedCoupon.value}%`
                          : `-S/ ${effectiveAppliedCoupon.value.toFixed(2)}`}
                        {discountResolution.appliedScope === "single_unit" &&
                        totalItemCount > 1
                          ? " · 1 und."
                          : ""}
                        )
                      </span>
                      <span>- S/ {discountAmount.toFixed(2)}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-sm font-bold text-stone-900 pt-2 border-t border-cream-200">
                    <span>Total de la Orden</span>
                    <span>S/ {totalAmount.toFixed(2)}</span>
                  </div>
                </div>

                {/* Total 100% Payment Highlight Box */}
                <div className="p-4 rounded-2xl bg-[#174B3D]/5 border border-[#174B3D]/20 space-y-1.5 text-xs">
                  <div className="flex items-center justify-between font-bold text-[#174B3D] text-sm">
                    <span>
                      {isCourtesyOrder
                        ? "Total a pagar (Cortesía):"
                        : "Total a pagar ahora (100%):"}
                    </span>
                    <span>S/ {totalAmount.toFixed(2)}</span>
                  </div>
                  <p className="text-[11px] text-stone-600">
                    {isCourtesyOrder
                      ? "Cubierto al 100% por cupón. Sin cobros ni comprobantes requeridos."
                      : "Pago único al ordenar. No tendrás saldos pendientes al recibir tu cuadro."}
                  </p>
                </div>

                <button
                  type="submit"
                  disabled={
                    isSubmitting ||
                    (!isCourtesyOrder &&
                      !isLoadingProviders &&
                      availableProviders.length === 0)
                  }
                  className="w-full py-4 px-6 rounded-full bg-[#174B3D] hover:bg-[#134034] disabled:opacity-60 text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 shadow-soft transition-all cursor-pointer"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>
                        {paymentStepLabel || "Procesando pago seguro..."}
                      </span>
                    </>
                  ) : (
                    <>
                      <span>
                        {isCourtesyOrder
                          ? "Confirmar Orden de Cortesía (S/ 0.00)"
                          : `Pagar ${formatMoney(totalAmount, activeCurrency)} ahora`}
                      </span>
                      <ArrowRight className="w-4 h-4 text-[#c6a26c]" />
                    </>
                  )}
                </button>

                {!currentUser && (
                  <p className="text-[11px] text-stone-500 text-center leading-relaxed">
                    Al confirmar, podrás iniciar sesión o crear tu contraseña para recibir tu <strong>Tracking ID</strong> y seguir tu pedido en vivo.
                  </p>
                )}

                <div className="flex items-center justify-center gap-2 text-[11px] text-stone-500 text-center">
                  <ShieldCheck className="w-4 h-4 text-sage-600 flex-shrink-0" />
                  <span>
                    Recibirás tu <strong>Tracking ID</strong> por correo y en tu
                    panel para seguir los 3 pasos (Fabricación → En camino →
                    Entregado).
                  </span>
                </div>

                <WhatsappAssistButton
                  variant="card"
                  whatsappPhone={supportWhatsapp}
                  context={{
                    stage: "checkout",
                    productType:
                      effectiveItems[0]?.customizations?.product_type ===
                      "fotolienzo"
                        ? "fotolienzo"
                        : "cuadros_personalizados",
                    themeName: isMultiItemCart
                      ? `Carrito (${totalItemCount} productos)`
                      : effectiveItems[0]?.customizations?.theme_name || null,
                    orientation:
                      !isMultiItemCart
                        ? effectiveItems[0]?.customizations?.orientation || null
                        : null,
                    sizeLabel: isMultiItemCart
                      ? effectiveItems
                          .map(
                            (it) =>
                              `${it.quantity}x ${it.customizations?.cm_dimensions || it.customizations?.size_label || "Cuadro"}`,
                          )
                          .join(", ")
                      : effectiveItems[0]?.customizations?.size_label || null,
                    frameName: isMultiItemCart
                      ? "Consolidado en 1 envío"
                      : effectiveItems[0]?.customizations?.frame_name ||
                        "Lienzo en bastidor 3D",
                    petName:
                      !isMultiItemCart &&
                      effectiveItems[0]?.customizations?.pet_inscription?.enabled &&
                      effectiveItems[0]?.customizations?.pet_inscription?.pet_name
                        ? effectiveItems[0].customizations.pet_inscription.pet_name
                        : null,
                    promoBadge: catalogDiscountLabel || null,
                    couponCode: effectiveAppliedCoupon?.code || null,
                    paymentMethod: isCourtesyOrder
                      ? "courtesy"
                      : selectedProviderId,
                    shippingLocation: [district.trim(), department.trim()]
                      .filter(Boolean)
                      .join(", "),
                    pricePen: totalAmount,
                  }}
                />
              </div>
            </div>
          </form>
        )}
      </main>
    </div>
  );
}

export default function CheckoutPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-cream-50 flex items-center justify-center text-xs text-stone-500">
          Cargando checkout...
        </div>
      }
    >
      <CheckoutContent />
    </Suspense>
  );
}