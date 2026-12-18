"use client";

import React, { useEffect, useRef, useState, Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Header } from "@/components/Header";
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
  Copy,
  Check,
  ShieldCheck,
  FileText,
  Smartphone,
  Building2,
  Mail,
  PackageSearch,
  Lock,
  User,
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
  parseDeliveryPinFromOrder,
} from "@/lib/delivery-location";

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
  const [paymentSettings, setPaymentSettings] = useState<any>(null);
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
  const [district, setDistrict] = useState("");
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

  // 50% Advance Payment State
  const [paymentMethod, setPaymentMethod] = useState<
    "yape" | "plin" | "bank_transfer"
  >("yape");
  const [operationNumber, setOperationNumber] = useState("");
  const [proofImageUrl, setProofImageUrl] = useState<string | null>(null);
  const [copiedText, setCopiedText] = useState<string | null>(null);
  const [supportWhatsapp, setSupportWhatsapp] = useState<string | null>(null);

  // Submission & Confirmation State
  const [isDraftReady, setIsDraftReady] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const isRedirectingToSuccessRef = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const [createdOrder, setCreatedOrder] = useState<OrderRecord | null>(null);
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
        if (p.paymentMethod) setPaymentMethod(p.paymentMethod);
        if (p.operationNumber) setOperationNumber(p.operationNumber);
        if (p.proofImageUrl) setProofImageUrl(p.proofImageUrl);
      }
    } catch {}

    const isPending = searchParams.get("pendingOrder") === "true";
    if (isPending) {
      setIsRestoredNotice(true);
    }

    fetch("/api/settings")
      .then((r) => r.json())
      .then((data) => {
        if (data?.paymentMethods) setPaymentSettings(data.paymentMethods);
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
          setCurrentUser(null);
        }
      })
      .catch(() => {
        setCurrentUser(null);
      })
      .finally(() => setIsLoadingUser(false));
  }, [searchParams]);

  const handleOptionalSignIn = () => {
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
        paymentMethod,
        operationNumber,
        proofImageUrl,
      };
      localStorage.setItem(
        "apolena_pending_checkout",
        JSON.stringify(pendingData),
      );
    } catch {}
    const q = new URLSearchParams({
      callbackUrl: "/checkout?pendingOrder=true",
      ...(email ? { email } : {}),
      ...(name ? { name } : {}),
      ...(phone ? { phone } : {}),
    });
    router.push(`/auth/login?${q.toString()}`);
  };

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
    if (
      !isCartHydrated ||
      !isDraftReady ||
      createdOrder ||
      isSubmitting ||
      isRedirectingToSuccessRef.current
    ) {
      return;
    }
    if (cartItems.length === 0) {
      try {
        if (!localStorage.getItem("apolena_checkout_draft")) {
          router.replace("/");
        }
      } catch {}
    }
  }, [isCartHydrated, isDraftReady, cartItems.length, createdOrder, isSubmitting, router]);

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

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedText(text);
    setTimeout(() => setCopiedText(null), 2000);
  };

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!name.trim() || !phone.trim() || !email.trim() || !address.trim() || !district.trim() || !department.trim()) {
      setError("Por favor completa todos los campos obligatorios (*) de datos de entrega.");
      window.scrollTo({ top: 250, behavior: "smooth" });
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError("Por favor ingresa un correo electrónico válido para enviarte tu Order ID y seguimiento.");
      window.scrollTo({ top: 250, behavior: "smooth" });
      return;
    }

    if (!isCourtesyOrder && !proofImageUrl) {
      setError("Por favor adjunta la captura o voucher de tu pago para confirmar el pedido.");
      return;
    }

    setIsSubmitting(true);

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

      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          product_id: primaryItem.product_id,
          generation_job_id: primaryItem.generation_job_id || null,
          coupon_code: effectiveAppliedCoupon?.code || null,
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
          payment_method: paymentMethod,
          operation_number: isCourtesyOrder
            ? effectiveAppliedCoupon?.code
              ? `CUPON-${effectiveAppliedCoupon.code}`
              : "CORTESIA-100"
            : operationNumber,
          proof_image_url: isCourtesyOrder ? null : proofImageUrl,
          notes,
          customizations: payloadItems[0].customizations,
          shipping: {
            name,
            phone,
            email,
            address,
            department,
            province,
            district,
            reference: formatReferenceWithPin(reference, deliveryPin),
            document_type: docType,
            document_number: docNumber,
            latitude: deliveryPin ? deliveryPin.lat : null,
            longitude: deliveryPin ? deliveryPin.lng : null,
            map_url: deliveryPin
              ? deliveryPin.google_maps_url ||
                buildGoogleMapsUrl(deliveryPin.lat, deliveryPin.lng)
              : null,
          },
          invoice: {
            type: invoiceType,
            doc_type: invoiceType === "factura" ? "RUC" : docType,
            number: invoiceType === "factura" ? rucNumber : docNumber,
            legal_name: invoiceType === "factura" ? legalName : name,
            tax_address: invoiceType === "factura" ? taxAddress : address,
          },
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "No se pudo procesar tu orden.");
        return;
      }

      const orderCode = data.order?.order_code || data.order?.id || "order";
      isRedirectingToSuccessRef.current = true;
      try {
        sessionStorage.setItem(
          "apolena_checkout_success",
          JSON.stringify({
            order: data.order,
            isGuestOrder: Boolean(data.isGuestOrder ?? !currentUser),
            savedAt: Date.now(),
            purchaseTrack: {
              transactionId: orderCode,
              value: totalAmount,
              shipping: shippingCost,
              paymentMethod,
              itemName: isMultiItemCart
                ? `Pedido Apolena (${totalItemCount} productos)`
                : primaryItem.customizations?.product_type === "fotolienzo"
                  ? "Fotolienzo Personalizado"
                  : primaryItem.customizations?.theme_name
                    ? `Cuadro Personalizado - ${primaryItem.customizations.theme_name}`
                    : "Cuadro Personalizado",
              itemVariant: primaryItem.customizations?.size_label || undefined,
              metaEventId: data.metaEventId || null,
              contentId: primaryItem.product_id || "cuadros-personalizados",
            },
          }),
        );
        clearCart();
        localStorage.removeItem("apolena_checkout_draft");
        localStorage.removeItem("apolena_pending_checkout");
        sessionStorage.removeItem("apolena_studio_state");
        for (const it of effectiveItems) {
          if (it.generation_job_id) {
            removeSavedCreation(it.generation_job_id);
          }
        }
      } catch {}

      router.replace(`/checkout/success?order=${encodeURIComponent(orderCode)}`);
      return;
    } catch {
      isRedirectingToSuccessRef.current = false;
      setError("Error de conexión al generar la orden.");
    } finally {
      if (!isRedirectingToSuccessRef.current) {
        setIsSubmitting(false);
      }
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-cream-50 text-stone-900">
      <Header />

      <main className="flex-1 max-w-6xl mx-auto px-4 sm:px-8 py-10 w-full">
        {!createdOrder && !isDraftReady ? (
          <div className="min-h-[50vh] flex items-center justify-center text-xs text-stone-500">
            <Loader2 className="w-4 h-4 animate-spin mr-2 text-[#174B3D]" />
            <span>Redirigiendo...</span>
          </div>
        ) : createdOrder ? (
          <div className="max-w-2xl mx-auto bg-white border border-cream-200 rounded-3xl p-8 sm:p-10 shadow-card space-y-6 animate-in fade-in duration-300">
            <div className="text-center space-y-3">
              <div className="w-16 h-16 rounded-full bg-sage-50 border border-sage-200 text-sage-600 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-8 h-8" />
              </div>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-sage-50 text-sage-700 border border-sage-100 text-xs font-medium">
                {createdOrder.payment_status === "paid_full"
                  ? "Orden Generada · Verificada"
                  : "Orden Generada · Paso 1: Pendiente"}
              </span>
              <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-stone-900">
                ¡Gracias por tu compra, {createdOrder.shipping?.name}!
              </h1>
              <p className="text-xs sm:text-sm text-stone-600 max-w-lg mx-auto">
                Hemos enviado un correo de confirmación a{" "}
                <strong className="text-stone-900">
                  {createdOrder.shipping?.email}
                </strong>{" "}
                y notificado a nuestro equipo para preparar tu cuadro personalizado.
              </p>
            </div>

            {/* Order ID Card (Principal al crear la orden; el Tracking ID definitivo se envía por email al despachar) */}
            <div className="p-6 rounded-2xl bg-cream-50 border border-cream-200 flex flex-col sm:flex-row items-center justify-between gap-4">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">
                  Tu Código de Orden (Order ID)
                </p>
                <p className="font-mono text-2xl font-bold text-terracotta-600 mt-1">
                  {createdOrder.order_code}
                </p>
                <p className="text-xs text-stone-500 mt-1">
                  Usa este código para rastrear tu pedido en vivo. Al despachar tu cuadro, recibirás el Tracking ID definitivo y los datos del courier por correo.
                </p>
              </div>
              <button
                type="button"
                onClick={() => copyToClipboard(createdOrder.order_code)}
                className="px-4 py-2.5 rounded-full bg-white border border-cream-200 hover:border-stone-300 text-xs font-medium text-stone-800 flex items-center gap-2 shadow-soft shrink-0 cursor-pointer"
              >
                {copiedText === createdOrder.order_code ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-sage-600" />
                    <span>Copiado</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copiar Order ID</span>
                  </>
                )}
              </button>
            </div>

            {/* Payment Summary (100%) */}
            <div className="p-4 rounded-2xl bg-sage-50/60 border border-sage-100 space-y-1 text-xs text-center">
              <span className="text-sage-700 font-semibold block">
                Pago Total Registrado (100%)
              </span>
              <p className="text-2xl font-bold text-stone-900">
                S/ {createdOrder.total_amount.toFixed(2)}
              </p>
              <p className="text-stone-500">
                Método: {createdOrder.payment_method.toUpperCase()} · Op:{" "}
                {createdOrder.paymentTransactions[0]?.operation_number} · Sin
                saldos pendientes al recibir tu cuadro.
              </p>
            </div>

            {/* Dirección y Pin GPS Guardados */}
            {createdOrder.shipping && (() => {
              const savedLoc = parseDeliveryPinFromOrder(
                createdOrder.shipping?.reference,
                createdOrder.packages?.[0]?.items?.[0]?.customizations
                  ?.delivery_location,
                createdOrder.shipping,
              );
              return (
                <div className="p-4 rounded-2xl bg-cream-50 border border-cream-200 space-y-2 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-0.5">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-stone-500 flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-terracotta-500" />
                        <span>Dirección de Entrega Registrada</span>
                      </span>
                      <p className="font-semibold text-stone-900">
                        {createdOrder.shipping.address},{" "}
                        {createdOrder.shipping.district} (
                        {createdOrder.shipping.department})
                      </p>
                      {savedLoc.cleanReference && (
                        <p className="text-stone-600 text-[11px]">
                          Referencia: {savedLoc.cleanReference}
                        </p>
                      )}
                    </div>
                    {savedLoc.pin && (
                      <a
                        href={savedLoc.pin.googleMapsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3 py-1.5 rounded-xl bg-[#174B3D] hover:bg-[#123B30] text-white text-[11px] font-semibold inline-flex items-center gap-1.5 shrink-0 transition-colors"
                      >
                        <MapPin className="w-3 h-3 text-[#c6a26c]" />
                        <span>Ver Pin GPS en Mapa</span>
                      </a>
                    )}
                  </div>
                </div>
              );
            })()}

            <div className="p-4 rounded-2xl bg-cream-50 border border-cream-200 flex items-center gap-3 text-xs text-stone-600">
              <Mail className="w-4 h-4 text-terracotta-500 flex-shrink-0" />
              <span>
                Notificaciones registradas en{" "}
                <code className="font-mono text-stone-800">email_queue</code>{" "}
                para el comprador y los administradores de Apolena.
              </span>
            </div>

            <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
              <Link
                href={`/track/${createdOrder.order_code}`}
                className="w-full sm:w-auto px-6 py-3.5 rounded-full bg-terracotta-500 hover:bg-terracotta-600 text-white text-xs font-semibold flex items-center justify-center gap-2 shadow-soft transition-all"
              >
                <PackageSearch className="w-4 h-4" />
                <span>Rastrear Orden en Vivo</span>
              </Link>
              <Link
                href="/orders"
                className="w-full sm:w-auto px-6 py-3.5 rounded-full bg-stone-900 hover:bg-stone-800 text-white text-xs font-semibold flex items-center justify-center gap-2 shadow-soft transition-all"
              >
                <span>Ver Mis Órdenes y Steps</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>
        ) : (
          /* ===================================================================== */
          /* FORMULARIO DE CHECKOUT: DELIVERY + PAGO 100% (YAPE/PLIN/BANCO)        */
          /* ===================================================================== */
          <form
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

              {/* CUENTA ACTIVA (SI ESTÁ LOGUEADO) O MODO INVITADO */}
              {currentUser ? (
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
                    className="text-xs text-stone-500 hover:text-stone-800 underline font-medium cursor-pointer"
                  >
                    Cambiar cuenta
                  </button>
                </div>
              ) : !isLoadingUser ? (
                <div className="bg-white border border-cream-200 rounded-2xl p-4 shadow-soft flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-stone-900 text-xs sm:text-sm">
                        Compra rápida como invitado
                      </span>
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-[#174B3D] bg-[#174B3D]/10 px-2 py-0.5 rounded-full">
                        Sin registro
                      </span>
                    </div>
                    <p className="text-[11px] text-stone-500">
                      Recibirás tu Order ID y actualizaciones en el correo que ingreses abajo.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleOptionalSignIn}
                    className="text-xs text-[#174B3D] hover:underline font-semibold self-start sm:self-center shrink-0 cursor-pointer"
                  >
                    ¿Ya tienes cuenta? Iniciar sesión
                  </button>
                </div>
              ) : null}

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
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Ej. Valeria Mendoza"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-cream-50 border border-cream-200 text-stone-900 focus:border-terracotta-500 focus:bg-white focus:outline-none"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="font-semibold text-stone-800 block">
                      Teléfono / WhatsApp *
                    </label>
                    <input
                      type="tel"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="999 888 777"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-cream-50 border border-cream-200 text-stone-900 focus:border-terracotta-500 focus:bg-white focus:outline-none"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="font-semibold text-stone-800 block">
                      Correo electrónico (para recibir tu Tracking ID) *
                    </label>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="tu@correo.com"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-cream-50 border border-cream-200 text-stone-900 focus:border-terracotta-500 focus:bg-white focus:outline-none"
                    />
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
                        required
                        value={docNumber}
                        onChange={(e) => setDocNumber(e.target.value)}
                        placeholder="72849102"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-cream-50 border border-cream-200 text-stone-900 focus:border-terracotta-500 focus:bg-white focus:outline-none"
                      />
                    </div>
                  </div>

                  {/* MAPA INTERACTIVO Y GEOLOCALIZACIÓN PRIMERO (AUTOCOMPLETA LOS CAMPOS DE ABAJO) */}
                  <div className="sm:col-span-2 pt-2 border-t border-cream-200">
                    <DeliveryMapPicker
                      address={address}
                      district={district}
                      department={department}
                      value={deliveryPin}
                      onChange={setDeliveryPin}
                      onAutoFillLocation={(detected) => {
                        const isLocationUnfilled =
                          !district.trim() && !address.trim();
                        if (detected.source === "gps" || isLocationUnfilled) {
                          if (detected.department) setDepartment(detected.department);
                          if (detected.province) setProvince(detected.province);
                          if (detected.district) setDistrict(detected.district);
                          if (detected.address) setAddress(detected.address);
                        } else {
                          if (!department.trim() && detected.department) {
                            setDepartment(detected.department);
                          }
                          if (!province.trim() && detected.province) {
                            setProvince(detected.province);
                          }
                          if (!district.trim() && detected.district) {
                            setDistrict(detected.district);
                          }
                          if (!address.trim() && detected.address) {
                            setAddress(detected.address);
                          }
                        }
                      }}
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="font-semibold text-stone-800 block">
                      Departamento *
                    </label>
                    <input
                      type="text"
                      required
                      value={department}
                      onChange={(e) => setDepartment(e.target.value)}
                      placeholder="Lima"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-cream-50 border border-cream-200 text-stone-900 focus:border-terracotta-500 focus:bg-white focus:outline-none"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="font-semibold text-stone-800 block">
                      Distrito *
                    </label>
                    <input
                      type="text"
                      required
                      value={district}
                      onChange={(e) => setDistrict(e.target.value)}
                      placeholder="Ej. Miraflores, Surco, San Isidro"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-cream-50 border border-cream-200 text-stone-900 focus:border-terracotta-500 focus:bg-white focus:outline-none"
                    />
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
                      required
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      placeholder="Av. / Calle, número, interior o departamento"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-cream-50 border border-cream-200 text-stone-900 focus:border-terracotta-500 focus:bg-white focus:outline-none"
                    />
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
                {/* Selector de Método: Yape, Plin, Transferencia */}
                <div className="grid grid-cols-3 gap-3 text-xs">
                  <button
                    type="button"
                    onClick={() => setPaymentMethod("yape")}
                    className={`p-3.5 rounded-2xl border font-semibold flex flex-col items-center gap-1.5 transition-all ${
                      paymentMethod === "yape"
                        ? "border-terracotta-500 bg-terracotta-50/40 text-stone-900 ring-1 ring-terracotta-500/20"
                        : "border-cream-200 bg-cream-50/60 text-stone-600 hover:bg-white"
                    }`}
                  >
                    <Smartphone className="w-4 h-4 text-terracotta-600" />
                    <span>Yape</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setPaymentMethod("plin")}
                    className={`p-3.5 rounded-2xl border font-semibold flex flex-col items-center gap-1.5 transition-all ${
                      paymentMethod === "plin"
                        ? "border-terracotta-500 bg-terracotta-50/40 text-stone-900 ring-1 ring-terracotta-500/20"
                        : "border-cream-200 bg-cream-50/60 text-stone-600 hover:bg-white"
                    }`}
                  >
                    <Smartphone className="w-4 h-4 text-terracotta-600" />
                    <span>Plin</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setPaymentMethod("bank_transfer")}
                    className={`p-3.5 rounded-2xl border font-semibold flex flex-col items-center gap-1.5 transition-all ${
                      paymentMethod === "bank_transfer"
                        ? "border-terracotta-500 bg-terracotta-50/40 text-stone-900 ring-1 ring-terracotta-500/20"
                        : "border-cream-200 bg-cream-50/60 text-stone-600 hover:bg-white"
                    }`}
                  >
                    <Building2 className="w-4 h-4 text-terracotta-600" />
                    <span>Transferencia</span>
                  </button>
                </div>

                {/* Instrucciones dinámicas desde platform_settings */}
                <div className="p-4 sm:p-5 rounded-2xl bg-cream-50/70 border border-cream-200 space-y-3 text-xs">
                  {paymentMethod === "yape" && (
                    <div className="space-y-2.5">
                      <p className="font-semibold text-stone-900">
                        Yapea <strong className="text-terracotta-600 font-bold">S/ {totalAmount.toFixed(2)}</strong> al número oficial de Apolena:
                      </p>
                      <div className="flex items-center justify-between bg-white px-3.5 py-2.5 rounded-xl border border-cream-200 shadow-xs">
                        <div>
                          <span className="text-[10px] uppercase font-semibold text-stone-400 block tracking-wider">
                            Número Yape
                          </span>
                          <span className="font-mono text-base font-bold text-terracotta-600">
                            {paymentSettings?.yape?.phone || "978 323 984"}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            copyToClipboard(
                              paymentSettings?.yape?.phone || "978 323 984",
                            )
                          }
                          className="px-3 py-1.5 rounded-lg bg-cream-50 hover:bg-cream-100 text-stone-700 font-medium text-[11px] flex items-center gap-1.5 border border-cream-200 transition-colors"
                        >
                          {copiedText ===
                          (paymentSettings?.yape?.phone || "978 323 984") ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-sage-600" />
                              <span>Copiado</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5 text-stone-500" />
                              <span>Copiar</span>
                            </>
                          )}
                        </button>
                      </div>
                      <div className="flex items-center justify-between text-stone-600 px-1">
                        <span>Titular de la Cuenta:</span>
                        <strong className="text-stone-900 font-semibold">
                          {paymentSettings?.yape?.holder_name ||
                            paymentSettings?.bank_transfer?.holder_name ||
                            "APOLENA STUDIO SAC"}
                        </strong>
                      </div>
                    </div>
                  )}

                  {paymentMethod === "plin" && (
                    <div className="space-y-2.5">
                      <p className="font-semibold text-stone-900">
                        Envía por Plin{" "}
                        <strong className="text-terracotta-600 font-bold">
                          S/ {totalAmount.toFixed(2)}
                        </strong>{" "}
                        al número oficial de Apolena:
                      </p>
                      <div className="flex items-center justify-between bg-white px-3.5 py-2.5 rounded-xl border border-cream-200 shadow-xs">
                        <div>
                          <span className="text-[10px] uppercase font-semibold text-stone-400 block tracking-wider">
                            Número Plin
                          </span>
                          <span className="font-mono text-base font-bold text-terracotta-600">
                            {paymentSettings?.plin?.phone || "978 323 984"}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            copyToClipboard(
                              paymentSettings?.plin?.phone || "978 323 984",
                            )
                          }
                          className="px-3 py-1.5 rounded-lg bg-cream-50 hover:bg-cream-100 text-stone-700 font-medium text-[11px] flex items-center gap-1.5 border border-cream-200 transition-colors"
                        >
                          {copiedText ===
                          (paymentSettings?.plin?.phone || "978 323 984") ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-sage-600" />
                              <span>Copiado</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5 text-stone-500" />
                              <span>Copiar</span>
                            </>
                          )}
                        </button>
                      </div>
                      <div className="flex items-center justify-between text-stone-600 px-1">
                        <span>Titular de la Cuenta:</span>
                        <strong className="text-stone-900 font-semibold">
                          {paymentSettings?.plin?.holder_name ||
                            paymentSettings?.bank_transfer?.holder_name ||
                            "APOLENA STUDIO SAC"}
                        </strong>
                      </div>
                    </div>
                  )}

                  {paymentMethod === "bank_transfer" && (
                    <div className="space-y-2.5">
                      <p className="font-semibold text-stone-900">
                        Transfiere{" "}
                        <strong className="text-terracotta-600 font-bold">
                          S/ {totalAmount.toFixed(2)}
                        </strong>{" "}
                        a nuestra cuenta{" "}
                        {paymentSettings?.bank_transfer?.bank_name ||
                          "BCP Soles"}
                        :
                      </p>

                      {/* Cuenta Bancaria */}
                      <div className="flex items-center justify-between bg-white px-3.5 py-2 rounded-xl border border-cream-200 shadow-xs">
                        <div className="min-w-0 pr-2">
                          <span className="text-[10px] uppercase font-semibold text-stone-400 block tracking-wider">
                            Número de Cuenta (
                            {paymentSettings?.bank_transfer?.bank_name ||
                              "BCP Soles"}
                            )
                          </span>
                          <span className="font-mono text-xs sm:text-sm font-bold text-stone-900 truncate block">
                            {paymentSettings?.bank_transfer?.account_number ||
                              "191-98451234-0-42"}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            copyToClipboard(
                              paymentSettings?.bank_transfer?.account_number ||
                                "191-98451234-0-42",
                            )
                          }
                          className="px-2.5 py-1.5 rounded-lg bg-cream-50 hover:bg-cream-100 text-stone-700 font-medium text-[11px] flex items-center gap-1.5 border border-cream-200 flex-shrink-0 transition-colors"
                        >
                          {copiedText ===
                          (paymentSettings?.bank_transfer?.account_number ||
                            "191-98451234-0-42") ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-sage-600" />
                              <span>Copiado</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5 text-stone-500" />
                              <span>Copiar</span>
                            </>
                          )}
                        </button>
                      </div>

                      {/* Cuenta Interbancaria (CCI) */}
                      <div className="flex items-center justify-between bg-white px-3.5 py-2 rounded-xl border border-cream-200 shadow-xs">
                        <div className="min-w-0 pr-2">
                          <span className="text-[10px] uppercase font-semibold text-stone-400 block tracking-wider">
                            Cuenta Interbancaria (CCI)
                          </span>
                          <span className="font-mono text-xs sm:text-sm font-bold text-stone-900 truncate block">
                            {paymentSettings?.bank_transfer?.cci ||
                              "002-191009845123404251"}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            copyToClipboard(
                              paymentSettings?.bank_transfer?.cci ||
                                "002-191009845123404251",
                            )
                          }
                          className="px-2.5 py-1.5 rounded-lg bg-cream-50 hover:bg-cream-100 text-stone-700 font-medium text-[11px] flex items-center gap-1.5 border border-cream-200 flex-shrink-0 transition-colors"
                        >
                          {copiedText ===
                          (paymentSettings?.bank_transfer?.cci ||
                            "002-191009845123404251") ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-sage-600" />
                              <span>Copiado</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5 text-stone-500" />
                              <span>Copiar</span>
                            </>
                          )}
                        </button>
                      </div>

                      {/* Titular de la Cuenta */}
                      <div className="flex items-center justify-between bg-white px-3.5 py-2 rounded-xl border border-cream-200 shadow-xs">
                        <div className="min-w-0 pr-2">
                          <span className="text-[10px] uppercase font-semibold text-stone-400 block tracking-wider">
                            Nombre del Titular
                          </span>
                          <span className="font-semibold text-xs sm:text-sm text-stone-900 truncate block">
                            {paymentSettings?.bank_transfer?.holder_name ||
                              "APOLENA STUDIO SAC"}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            copyToClipboard(
                              paymentSettings?.bank_transfer?.holder_name ||
                                "APOLENA STUDIO SAC",
                            )
                          }
                          className="px-2.5 py-1.5 rounded-lg bg-cream-50 hover:bg-cream-100 text-stone-700 font-medium text-[11px] flex items-center gap-1.5 border border-cream-200 flex-shrink-0 transition-colors"
                        >
                          {copiedText ===
                          (paymentSettings?.bank_transfer?.holder_name ||
                            "APOLENA STUDIO SAC") ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-sage-600" />
                              <span>Copiado</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5 text-stone-500" />
                              <span>Copiar</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                  {/* Campo 1: Captura del Voucher (Requerido) */}
                  <div className="space-y-1.5">
                    <label className="font-extrabold text-[#174B3D] block">
                      Captura del Voucher *
                    </label>
                    <input
                      type="file"
                      required={!proofImageUrl}
                      accept="image/*"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        const reader = new FileReader();
                        reader.onload = (ev) =>
                          setProofImageUrl(ev.target?.result as string);
                        reader.readAsDataURL(file);
                      }}
                      className="w-full px-3 py-2 rounded-xl bg-white border border-[#174B3D]/30 text-stone-700 text-[11px] file:mr-3 file:py-1 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-bold file:bg-[#174B3D] file:text-white hover:file:bg-[#0f3229] file:cursor-pointer transition-all"
                    />
                    {proofImageUrl && (
                      <div className="flex items-center gap-2.5 p-2 rounded-xl bg-emerald-50/80 border border-emerald-200 mt-1.5">
                        <img
                          src={proofImageUrl}
                          alt="Vista previa del voucher"
                          className="w-10 h-10 rounded-lg object-cover border border-emerald-300 shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="text-[11px] font-bold text-emerald-900 truncate">
                            Voucher adjuntado correctamente
                          </p>
                          <p className="text-[10px] text-emerald-700">
                            Visible para verificación del equipo Apolena
                          </p>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Campo 2: Número de Operación (Opcional) */}
                  <div className="space-y-1.5">
                    <label className="font-semibold text-stone-800 block">
                      Número de Operación (Opcional)
                    </label>
                    <input
                      type="text"
                      value={operationNumber}
                      onChange={(e) => setOperationNumber(e.target.value)}
                      placeholder="Ej. 0492819 (opcional)"
                      className="w-full px-3.5 py-3 rounded-xl bg-cream-50 border border-cream-200 text-stone-900 font-mono focus:border-terracotta-500 focus:bg-white focus:outline-none"
                    />
                  </div>
                </div>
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
                  disabled={isSubmitting}
                  className="w-full py-4 px-6 rounded-full bg-[#174B3D] hover:bg-[#134034] disabled:opacity-60 text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 shadow-soft transition-all cursor-pointer"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Generando Orden y Tracking ID...</span>
                    </>
                  ) : (
                    <>
                      <span>
                        {isCourtesyOrder
                          ? "Confirmar Orden de Cortesía (S/ 0.00)"
                          : `Confirmar Orden y Pago (S/ ${totalAmount.toFixed(2)})`}
                      </span>
                      <ArrowRight className="w-4 h-4 text-[#c6a26c]" />
                    </>
                  )}
                </button>

                {!currentUser && (
                  <p className="text-[11px] text-stone-500 text-center leading-relaxed">
                    No necesitas crear cuenta. Al confirmar recibirás tu <strong>Order ID</strong> por correo para rastrear tu pedido en vivo.
                  </p>
                )}

                <div className="flex items-center justify-center gap-2 text-[11px] text-stone-500 text-center">
                  <ShieldCheck className="w-4 h-4 text-sage-600 flex-shrink-0" />
                  <span>
                    Recibirás tu <strong>Order ID y Tracking ID</strong> por correo
                    {currentUser ? " y en tu panel" : ""} para seguir los 3 pasos
                    (Fabricación → En camino → Entregado).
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
                    paymentMethod,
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