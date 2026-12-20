"use client";

import React, { useEffect, useRef, useState, Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useForm, type FieldErrors } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Header } from "@/components/Header";
import {
  FormFieldError,
  FormInput,
  FormSelect,
} from "@/components/ui/FormFields";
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
  ChevronDown,
} from "lucide-react";
import type { OrderItemCustomizations, OrderRecord } from "@/lib/db-service";
import { DeliveryMapPicker } from "@/components/DeliveryMapPicker";
import { WhatsappAssistButton } from "@/components/WhatsappAssistButton";
import { useCart } from "@/components/CartProvider";
import {
  collectKnownStudioJobIds,
  getKnownLeadEmail,
  normalizeLeadEmail,
  saveKnownLeadEmail,
  syncLeadActivity,
} from "@/lib/lead-capture";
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

const checkoutFormSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "Ingresa tu nombre completo (Nombre y apellidos)."),
    phone: z
      .string()
      .trim()
      .refine(
        (val) => val.replace(/\D/g, "").length >= 9,
        "Ingresa un número de teléfono / WhatsApp válido (mínimo 9 dígitos).",
      ),
    email: z
      .string()
      .trim()
      .min(1, "Ingresa tu correo electrónico.")
      .email("Ingresa un correo electrónico válido."),
    docType: z.enum(["DNI", "CE", "RUC"]),
    docNumber: z.string().trim().min(1, "Ingresa tu número de documento."),
    department: z.string().trim().min(2, "Ingresa tu departamento."),
    province: z.string().trim().optional(),
    district: z.string().trim().min(2, "Ingresa tu distrito."),
    address: z
      .string()
      .trim()
      .min(
        5,
        "Ingresa tu dirección exacta de entrega (calle, número o interior).",
      ),
    reference: z.string().trim().optional(),
    operationNumber: z.string().trim().optional(),
    notes: z.string().trim().optional(),
    invoiceType: z.enum(["boleta", "factura"]),
    rucNumber: z.string().trim().optional(),
    legalName: z.string().trim().optional(),
    taxAddress: z.string().trim().optional(),
  })
  .superRefine((data, ctx) => {
    const cleanDoc = data.docNumber.replace(/\s+/g, "");
    if (data.docType === "DNI" && !/^\d{8}$/.test(cleanDoc)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["docNumber"],
        message: "El DNI debe tener exactamente 8 dígitos.",
      });
    } else if (data.docType === "RUC" && !/^\d{11}$/.test(cleanDoc)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["docNumber"],
        message: "El RUC debe tener exactamente 11 dígitos.",
      });
    } else if (data.docType === "CE" && cleanDoc.length < 6) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["docNumber"],
        message: "Ingresa un Carné de Extranjería válido (mínimo 6 caracteres).",
      });
    }
  });

type CheckoutFormValues = z.infer<typeof checkoutFormSchema>;

/**
 * Comprime la captura/foto del voucher en el navegador (máx. 1400 px, JPEG 82%)
 * para evitar superar el límite de 4.5 MB de Vercel Serverless y acelerar el envío móvil.
 */
async function compressVoucherFile(file: File): Promise<string> {
  const readRawDataUrl = () =>
    new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ""));
      reader.onerror = () => reject(new Error("No se pudo leer el archivo."));
      reader.readAsDataURL(file);
    });

  if (typeof window === "undefined" || !file.type.startsWith("image/")) {
    return readRawDataUrl();
  }

  try {
    const rawUrl = await readRawDataUrl();
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Imagen no decodificable"));
      el.src = rawUrl;
    });

    const maxDim = 1400;
    const natW = img.naturalWidth || img.width;
    const natH = img.naturalHeight || img.height;
    if (!natW || !natH) return rawUrl;

    const scale = Math.min(1, maxDim / Math.max(natW, natH));
    const targetW = Math.max(1, Math.round(natW * scale));
    const targetH = Math.max(1, Math.round(natH * scale));

    const canvas = document.createElement("canvas");
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext("2d");
    if (!ctx) return rawUrl;

    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, targetW, targetH);
    ctx.drawImage(img, 0, 0, targetW, targetH);

    const compressed = canvas.toDataURL("image/jpeg", 0.82);
    return compressed && compressed.length < rawUrl.length ? compressed : rawUrl;
  } catch {
    return readRawDataUrl();
  }
}

function clearCouponFromStoredDraft(codeToClear?: string) {
  try {
    const rawDraft = localStorage.getItem("apolena_checkout_draft");
    if (!rawDraft) return;
    const parsed = JSON.parse(rawDraft);
    if (
      parsed?.coupon &&
      (!codeToClear || parsed.coupon.code === codeToClear)
    ) {
      delete parsed.coupon;
      localStorage.setItem("apolena_checkout_draft", JSON.stringify(parsed));
    }
  } catch {}
}

function CheckoutContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const {
    items: cartItems,
    coupon: cartCoupon,
    isHydrated: isCartHydrated,
    updateQuantity: updateCartQuantity,
    removeItem: removeCartItem,
    addItem: addCartItem,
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

  // Formulario validado con react-hook-form + zod
  const {
    register,
    handleSubmit,
    watch,
    setValue,
    getValues,
    formState: { errors },
  } = useForm<CheckoutFormValues>({
    resolver: zodResolver(checkoutFormSchema),
    mode: "onTouched",
    defaultValues: {
      name: "",
      phone: "",
      email: "",
      docType: "DNI",
      docNumber: "",
      department: "Lima",
      province: "Lima",
      district: "",
      address: "",
      reference: "",
      operationNumber: "",
      notes: "",
      invoiceType: "boleta",
      rucNumber: "",
      legalName: "",
      taxAddress: "",
    },
  });

  const department = watch("department") || "";
  const district = watch("district") || "";
  const address = watch("address") || "";
  const emailField = watch("email") || "";
  const docType = watch("docType");

  const [deliveryPin, setDeliveryPin] = useState<DeliveryPinLocation | null>(
    null,
  );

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

  // Payment State
  const [paymentMethod, setPaymentMethod] = useState<
    "yape" | "plin" | "bank_transfer"
  >("yape");
  const [proofImageUrl, setProofImageUrl] = useState<string | null>(null);
  const [proofError, setProofError] = useState<string | null>(null);
  const [copiedText, setCopiedText] = useState<string | null>(null);
  const [supportWhatsapp, setSupportWhatsapp] = useState<string | null>(null);

  // Submission & Confirmation State
  const [isDraftReady, setIsDraftReady] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isMobileSummaryOpen, setIsMobileSummaryOpen] = useState(false);
  const [showReferenceField, setShowReferenceField] = useState(false);
  const [showOperationNumberField, setShowOperationNumberField] = useState(false);
  const isRedirectingToSuccessRef = useRef(false);
  const hasHydratedPendingFormRef = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const [couponRemovedNotice, setCouponRemovedNotice] = useState<string | null>(
    null,
  );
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

      const recoverCartId = searchParams.get("recover");
      if (!hasValidDraft && recoverCartId) {
        fetch(`/api/lead-capture/recover?id=${encodeURIComponent(recoverCartId)}`, {
          cache: "no-store",
        })
          .then((r) => (r.ok ? r.json() : null))
          .then((rec) => {
            if (!rec) {
              router.replace("/");
              return;
            }
            if (rec.email) {
              saveKnownLeadEmail(rec.email);
              setValue("email", rec.email);
            }
            if (rec.name) {
              setValue("name", rec.name);
            }
            const recoveredItems = Array.isArray(rec.items) ? rec.items : [];
            if (recoveredItems.length > 0) {
              for (const it of recoveredItems) {
                if (it?.generated_art_url && it?.customizations) {
                  addCartItem(
                    {
                      product_id: it.product_id || DEFAULT_DRAFT.product_id,
                      generation_job_id: it.generation_job_id ?? null,
                      selected_variant_id: it.selected_variant_id ?? null,
                      pet_photo_url: it.pet_photo_url ?? null,
                      generated_art_url: it.generated_art_url,
                      unit_price: Number(it.unit_price || 0),
                      quantity: Math.max(1, Number(it.quantity || 1)),
                      customizations: it.customizations,
                    },
                    { openDrawer: false },
                  );
                }
              }
              const first = recoveredItems[0];
              setDraft({
                product_id: first.product_id || DEFAULT_DRAFT.product_id,
                generation_job_id: first.generation_job_id ?? null,
                selected_variant_id: first.selected_variant_id ?? null,
                pet_photo_url: first.pet_photo_url ?? null,
                generated_art_url: first.generated_art_url,
                unit_price: Number(first.unit_price || 0),
                customizations: first.customizations as OrderItemCustomizations,
              });
              setIsDraftReady(true);
              setIsRestoredNotice(true);
            } else if (rec.lastJobId) {
              router.replace(
                `/products/cuadros-personalizados?job=${encodeURIComponent(rec.lastJobId)}&step=3`,
              );
            } else {
              router.replace("/");
            }
          })
          .catch(() => router.replace("/"));
        return;
      }

      if (!hasValidDraft) {
        router.replace("/");
        return;
      }

      setIsDraftReady(true);

      const savedForm = localStorage.getItem("apolena_pending_checkout");
      if (savedForm) {
        const p = JSON.parse(savedForm);
        if (p.name) setValue("name", p.name);
        if (p.phone) setValue("phone", p.phone);
        if (p.email) setValue("email", p.email);
        if (p.docType === "DNI" || p.docType === "CE" || p.docType === "RUC") {
          setValue("docType", p.docType);
        }
        if (p.docNumber) setValue("docNumber", p.docNumber);
        if (p.department) setValue("department", p.department);
        if (p.province) setValue("province", p.province);
        if (p.district) setValue("district", p.district);
        if (p.address) setValue("address", p.address);
        if (p.reference) {
          setValue("reference", p.reference);
          setShowReferenceField(true);
        }
        if (p.deliveryPin) setDeliveryPin(p.deliveryPin);
        if (p.notes) setValue("notes", p.notes);
        if (p.invoiceType === "boleta" || p.invoiceType === "factura") {
          setValue("invoiceType", p.invoiceType);
        }
        if (p.rucNumber) setValue("rucNumber", p.rucNumber);
        if (p.legalName) setValue("legalName", p.legalName);
        if (p.taxAddress) setValue("taxAddress", p.taxAddress);
        if (p.paymentMethod) setPaymentMethod(p.paymentMethod);
        if (p.operationNumber) {
          setValue("operationNumber", p.operationNumber);
          setShowOperationNumberField(true);
        }
        if (p.proofImageUrl) setProofImageUrl(p.proofImageUrl);
      }
    } catch {}
    hasHydratedPendingFormRef.current = true;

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
          if (!getValues("name") && data.user.name) {
            setValue("name", data.user.name);
          }
          if (!getValues("email") && data.user.email) {
            setValue("email", data.user.email);
          }
          if (!getValues("phone") && data.user.phone) {
            setValue("phone", data.user.phone);
          }
          if (!getValues("address") && data.user.address) {
            setValue("address", data.user.address);
          }
          if (!getValues("district") && data.user.district) {
            setValue("district", data.user.district);
          }
          if (data.user.department && (!getValues("department") || getValues("department") === "Lima")) {
            setValue("department", data.user.department);
          }
        } else {
          setCurrentUser(null);
        }
      })
      .catch(() => {
        setCurrentUser(null);
      })
      .finally(() => setIsLoadingUser(false));
  }, [searchParams, getValues, setValue, router]);

  const persistPendingCheckoutForm = React.useCallback(
    (overrideValues?: Partial<CheckoutFormValues>) => {
      if (
        !hasHydratedPendingFormRef.current ||
        isRedirectingToSuccessRef.current
      ) {
        return;
      }
      const values = { ...getValues(), ...(overrideValues || {}) };
      const pendingData = {
        ...values,
        deliveryPin,
        paymentMethod,
        proofImageUrl,
      };
      try {
        localStorage.setItem(
          "apolena_pending_checkout",
          JSON.stringify(pendingData),
        );
      } catch {
        // Si el voucher base64 excede la cuota de localStorage, guardar al menos los datos del formulario
        try {
          const { proofImageUrl: _omit, ...withoutProof } = pendingData;
          localStorage.setItem(
            "apolena_pending_checkout",
            JSON.stringify(withoutProof),
          );
        } catch {}
      }
    },
    [getValues, deliveryPin, paymentMethod, proofImageUrl],
  );

  // Auto-guardar datos del formulario de checkout en tiempo real para no perderlos al editar un producto o volver atrás
  useEffect(() => {
    const subscription = watch((values) => {
      persistPendingCheckoutForm(values as Partial<CheckoutFormValues>);
    });
    return () => subscription.unsubscribe();
  }, [watch, persistPendingCheckoutForm]);

  useEffect(() => {
    if (!isDraftReady) return;
    persistPendingCheckoutForm();
  }, [isDraftReady, deliveryPin, paymentMethod, proofImageUrl, persistPendingCheckoutForm]);

  // Captura silenciosa del correo ingresado (o ya conocido del Estudio) en Checkout para distinguir etapa "En checkout"
  useEffect(() => {
    if (!isDraftReady || isRedirectingToSuccessRef.current) return;
    const cleanEmail = normalizeLeadEmail(emailField) || getKnownLeadEmail();
    if (!cleanEmail) return;
    const timer = window.setTimeout(() => {
      const itemsToSync = cartItems.length > 0 ? cartItems : [
        {
          id: "checkout-draft",
          signature: "checkout-draft",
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
      const jobIds = collectKnownStudioJobIds(
        itemsToSync.map((i) => i.generation_job_id),
      );
      const hasFotolienzo = itemsToSync.some(
        (i) => i.customizations?.product_type === "fotolienzo",
      );
      syncLeadActivity({
        email: cleanEmail,
        name: getValues("name") || undefined,
        source: "checkout",
        jobIds,
        cartItems: itemsToSync,
        lastProductType: hasFotolienzo ? "fotolienzo" : "cuadros_personalizados",
        lastJobId: jobIds[0] || null,
      });
    }, 1400);
    return () => window.clearTimeout(timer);
  }, [isDraftReady, emailField, cartItems, draft, getValues]);

  const handleOptionalSignIn = () => {
    const values = getValues();
    persistPendingCheckoutForm(values);
    const q = new URLSearchParams({
      callbackUrl: "/checkout?pendingOrder=true",
      ...(values.email ? { email: values.email } : {}),
      ...(values.name ? { name: values.name } : {}),
      ...(values.phone ? { phone: values.phone } : {}),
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
      clearCouponFromStoredDraft(appliedCoupon.code);
      setAppliedCoupon(null);
      setCartCoupon(null);
    }
  }, [
    discountResolution.couponBeatenByPromo,
    discountResolution.couponBelowMinOrder,
    appliedCoupon,
    setCartCoupon,
  ]);

  // Revalidación en vivo del cupón cargado en checkout contra el servidor
  // (detecta cupones eliminados, desactivados, vencidos o agotados antes de que el usuario pague)
  const appliedCouponCode = appliedCoupon?.code || null;
  const validationSubtotalForCoupon =
    discountResolution.validationSubtotalForCoupon;
  useEffect(() => {
    if (!isDraftReady || !appliedCouponCode) return;
    let cancelled = false;

    fetch("/api/coupons/validate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        code: appliedCouponCode,
        subtotal: validationSubtotalForCoupon,
      }),
    })
      .then((r) => r.json().catch(() => null))
      .then((data) => {
        if (cancelled || !data) return;
        if (!data.valid || !data.coupon) {
          clearCouponFromStoredDraft(appliedCouponCode);
          setAppliedCoupon(null);
          setCartCoupon(null);
          setCouponRemovedNotice(
            `El cupón "${appliedCouponCode}" ya no está disponible (${data.error || "eliminado o vencido"}) y fue retirado automáticamente. Revisa el monto actualizado antes de pagar.`,
          );
          return;
        }
        // Sincronizar cambios si el admin actualizó valor/alcance del cupón
        const live = data.coupon;
        setAppliedCoupon((prev) => {
          if (!prev || prev.code !== live.code) return prev;
          if (
            prev.value === live.value &&
            prev.type === live.type &&
            prev.applyScope === live.applyScope &&
            prev.minOrderAmount === live.minOrderAmount
          ) {
            return prev;
          }
          const refreshed: AppliedCouponClient = {
            ...prev,
            type: live.type,
            value: live.value,
            minOrderAmount: live.minOrderAmount,
            applyScope: live.applyScope,
            discountAmount: Number(data.discountAmount || prev.discountAmount),
          };
          setCartCoupon(refreshed);
          return refreshed;
        });
      })
      .catch(() => {
        // Error de red puntual: el servidor volverá a validar al enviar la orden
      });

    return () => {
      cancelled = true;
    };
  }, [
    isDraftReady,
    appliedCouponCode,
    validationSubtotalForCoupon,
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

  const onInvalidOrderSubmit = (invalidErrors: FieldErrors<CheckoutFormValues>) => {
    if (!isCourtesyOrder && !proofImageUrl) {
      setProofError(
        "Adjunta la captura o voucher de tu pago para confirmar el pedido.",
      );
    } else {
      setProofError(null);
    }
    setError(
      "Revisa los campos marcados en rojo antes de confirmar tu orden.",
    );
    const firstField = Object.keys(invalidErrors)[0];
    if (firstField) {
      const el = document.querySelector<HTMLElement>(`[name="${firstField}"]`);
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "center" });
        el.focus({ preventScroll: true });
        return;
      }
    }
    window.scrollTo({ top: 200, behavior: "smooth" });
  };

  const onValidOrderSubmit = async (values: CheckoutFormValues) => {
    setError(null);
    setProofError(null);
    setCouponRemovedNotice(null);

    if (!isCourtesyOrder && !proofImageUrl) {
      setProofError(
        "Adjunta la captura o voucher de tu pago para confirmar el pedido.",
      );
      setError(
        "Por favor adjunta la captura o voucher de tu pago para confirmar el pedido.",
      );
      const proofEl = document.getElementById("checkout-proof-upload");
      proofEl?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }

    setIsSubmitting(true);

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 45_000);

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
        signal: controller.signal,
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
            : values.operationNumber || "",
          proof_image_url: isCourtesyOrder ? null : proofImageUrl,
          notes: values.notes || "",
          customizations: payloadItems[0].customizations,
          shipping: {
            name: values.name,
            phone: values.phone,
            email: values.email,
            address: values.address,
            department: values.department,
            province: values.province || values.department,
            district: values.district,
            reference: formatReferenceWithPin(values.reference || "", deliveryPin),
            document_type: values.docType,
            document_number: values.docNumber,
            latitude: deliveryPin ? deliveryPin.lat : null,
            longitude: deliveryPin ? deliveryPin.lng : null,
            map_url: deliveryPin
              ? deliveryPin.google_maps_url ||
                buildGoogleMapsUrl(deliveryPin.lat, deliveryPin.lng)
              : null,
          },
          invoice: {
            type: values.invoiceType,
            doc_type:
              values.invoiceType === "factura" ? "RUC" : values.docType,
            number:
              values.invoiceType === "factura"
                ? values.rucNumber || ""
                : values.docNumber,
            legal_name:
              values.invoiceType === "factura"
                ? values.legalName || values.name
                : values.name,
            tax_address:
              values.invoiceType === "factura"
                ? values.taxAddress || values.address
                : values.address,
          },
        }),
      });

      const rawText = await res.text();
      let data: any = {};
      try {
        data = rawText ? JSON.parse(rawText) : {};
      } catch {
        data = {};
      }

      if (!res.ok) {
        if (res.status === 413) {
          setError(
            "La imagen del voucher es demasiado pesada. Intenta adjuntar una captura de pantalla más liviana.",
          );
        } else if (data?.code === "INVALID_COUPON") {
          const invalidCode = effectiveAppliedCoupon?.code || "";
          clearCouponFromStoredDraft(invalidCode);
          setAppliedCoupon(null);
          setCartCoupon(null);
          setCouponRemovedNotice(
            `El cupón${invalidCode ? ` "${invalidCode}"` : ""} ya no es válido y fue retirado. Verifica el nuevo total y vuelve a confirmar tu pedido.`,
          );
          setError(
            data.error ||
              "El cupón aplicado ya no es válido y fue retirado automáticamente. Revisa el monto actualizado y vuelve a intentar.",
          );
        } else {
          setError(
            data.error ||
              "No se pudo procesar tu orden en este momento. Intenta nuevamente.",
          );
        }
        setTimeout(() => {
          document
            .getElementById("checkout-submit-error")
            ?.scrollIntoView({ behavior: "smooth", block: "center" });
        }, 60);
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
    } catch (err: any) {
      isRedirectingToSuccessRef.current = false;
      if (err?.name === "AbortError") {
        setError(
          "La solicitud tardó demasiado en responder. Verifica tu conexión a internet e intenta nuevamente.",
        );
      } else {
        setError("Error de conexión al generar la orden. Intenta nuevamente.");
      }
      setTimeout(() => {
        document
          .getElementById("checkout-submit-error")
          ?.scrollIntoView({ behavior: "smooth", block: "center" });
      }, 60);
    } finally {
      clearTimeout(timeoutId);
      if (!isRedirectingToSuccessRef.current) {
        setIsSubmitting(false);
      }
    }
  };

  const renderCartItemsList = () => (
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
          Math.max(0, itemPreCouponTotal - itemCouponDisc).toFixed(2),
        );
        const showItemStrikethrough =
          itemGrossListTotal > itemLineTotal + 0.005;
        const canManageCartItem = cartItems.length > 0;
        return (
          <div
            key={item.id}
            className="flex items-start gap-3 p-3 rounded-2xl bg-cream-50 border border-cream-200"
          >
            <img
              src={item.generated_art_url}
              alt={getCartItemDisplayTitle(item)}
              className="w-16 h-20 rounded-xl object-cover border border-cream-200 flex-shrink-0"
            />
            <div className="text-xs space-y-1 min-w-0 flex-1">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-terracotta-600 block truncate">
                    {isItemFotolienzo
                      ? "Fotolienzo"
                      : item.customizations?.theme_name || "Estilo Personalizado"}
                  </span>
                  <p className="text-[11px] font-semibold text-stone-900 leading-snug truncate">
                    {item.customizations?.size_label}
                  </p>
                </div>
                {canManageCartItem && (
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => router.push(getCartItemEditHref(item))}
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

              <p className="text-[11px] text-stone-600 truncate">
                {item.customizations?.frame_name ||
                  "Lienzo de tela canvas en bastidor"}
              </p>

              {item.customizations?.pet_inscription?.enabled &&
                item.customizations.pet_inscription.pet_name && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-amber-50 text-amber-900 border border-amber-200 text-[10px] font-medium">
                    <PenTool className="w-2.5 h-2.5 text-[#c6a26c]" />
                    <span>
                      Nombre:{" "}
                      <strong className="font-brush text-stone-950 font-bold text-xs tracking-wide">
                        &ldquo;{item.customizations.pet_inscription.pet_name}&rdquo;
                      </strong>
                    </span>
                  </span>
                )}

              {item.customizations?.dedication_note && (
                <p className="text-[10px] text-stone-600 italic truncate">
                  Dedicatoria: &ldquo;{item.customizations.dedication_note}&rdquo;
                </p>
              )}

              <div className="flex items-center justify-between gap-2 pt-1.5 mt-1 border-t border-cream-200/80">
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
  );

  return (
    <div className="min-h-screen flex flex-col bg-cream-50 text-stone-900">
      <Header />

      <main className="flex-1 max-w-6xl mx-auto px-4 sm:px-8 py-5 sm:py-10 w-full">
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
            noValidate
            onSubmit={handleSubmit(onValidOrderSubmit, onInvalidOrderSubmit)}
            className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-8 items-start"
          >
            {/* Left 7 Columns: Contact, Delivery Location & Payment Method */}
            <div className="lg:col-span-7 space-y-4 sm:space-y-5">
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() =>
                    router.push(
                      draft.customizations?.product_type === "fotolienzo"
                        ? "/products/fotolienzo?step=2"
                        : "/products/cuadros-personalizados?step=3",
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white border border-cream-200 text-stone-700 hover:text-stone-900 text-xs font-medium transition-colors shadow-2xs cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Volver</span>
                </button>

                {currentUser ? (
                  <div className="flex items-center gap-2 text-[11px] text-stone-600 min-w-0">
                    <span className="truncate font-medium text-stone-800">
                      {currentUser.name || currentUser.email}
                    </span>
                    <button
                      type="button"
                      onClick={handleSwitchAccount}
                      className="text-stone-500 hover:text-stone-900 underline shrink-0 cursor-pointer"
                    >
                      Cambiar
                    </button>
                  </div>
                ) : !isLoadingUser ? (
                  <button
                    type="button"
                    onClick={handleOptionalSignIn}
                    className="text-xs text-[#174B3D] hover:underline font-semibold cursor-pointer"
                  >
                    ¿Ya tienes cuenta? Iniciar sesión
                  </button>
                ) : null}
              </div>

              <h1 className="font-serif text-2xl sm:text-3xl font-semibold text-stone-900">
                Finalizar compra
              </h1>

              {/* Acordeón de Resumen compacto en Mobile (patrón Shopify: visibilidad instantánea del pedido y total) */}
              <div className="lg:hidden bg-white border border-cream-200 rounded-2xl shadow-soft overflow-hidden">
                <button
                  type="button"
                  onClick={() => setIsMobileSummaryOpen((prev) => !prev)}
                  aria-expanded={isMobileSummaryOpen}
                  className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <img
                      src={effectiveItems[0]?.generated_art_url}
                      alt={getCartItemDisplayTitle(effectiveItems[0])}
                      className="w-10 h-12 rounded-lg object-cover border border-cream-200 shrink-0"
                    />
                    <div className="min-w-0">
                      <span className="text-xs font-bold text-stone-900 flex items-center gap-1">
                        <span>
                          {isMobileSummaryOpen
                            ? "Ocultar resumen"
                            : `Ver resumen (${totalItemCount})`}
                        </span>
                        <ChevronDown
                          className={`w-3.5 h-3.5 text-stone-500 transition-transform ${
                            isMobileSummaryOpen ? "rotate-180" : ""
                          }`}
                        />
                      </span>
                      <span className="text-[11px] text-stone-500 block truncate">
                        {isMultiItemCart
                          ? `${totalItemCount} productos · Envío único`
                          : effectiveItems[0]?.customizations?.size_label ||
                            getCartItemDisplayTitle(effectiveItems[0])}
                      </span>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    {grossListSubtotal > totalAmount + 0.005 && (
                      <span className="block text-[10px] text-stone-400 line-through leading-none">
                        S/ {(grossListSubtotal + shippingCost).toFixed(2)}
                      </span>
                    )}
                    <span className="text-base font-extrabold text-[#174B3D]">
                      S/ {totalAmount.toFixed(2)}
                    </span>
                  </div>
                </button>
                {isMobileSummaryOpen && (
                  <div className="px-3.5 pb-3.5 pt-2 border-t border-cream-200 space-y-2.5">
                    {renderCartItemsList()}
                  </div>
                )}
              </div>

              {error && (
                <div className="p-3.5 rounded-2xl bg-terracotta-50 border border-terracotta-100 text-terracotta-700 text-xs flex items-center gap-2.5">
                  <AlertCircle className="w-4 h-4 flex-shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              {/* RESTORED NOTICE BANNER */}
              {isRestoredNotice && currentUser && (
                <div className="p-3.5 rounded-2xl bg-sage-50 border border-sage-200 text-sage-900 text-xs flex items-center gap-2.5 shadow-2xs">
                  <CheckCircle2 className="w-4 h-4 text-sage-600 shrink-0" />
                  <span>
                    <strong>Sesión iniciada.</strong> Tus datos fueron restaurados para finalizar tu pedido.
                  </span>
                </div>
              )}

              {/* STEP 1: DATOS DE CONTACTO Y DELIVERY */}
              <div className="bg-white border border-cream-200 rounded-3xl p-4 sm:p-6 shadow-soft space-y-3.5">
                <div className="flex items-center gap-2 pb-2.5 border-b border-cream-200">
                  <MapPin className="w-4 h-4 text-terracotta-500" />
                  <h2 className="font-serif text-base sm:text-lg font-semibold text-stone-900">
                    1. Datos de entrega
                  </h2>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
                  <FormInput
                    label="Nombre completo"
                    required
                    type="text"
                    placeholder="Ej. Valeria Mendoza"
                    autoComplete="name"
                    error={errors.name?.message}
                    {...register("name")}
                  />

                  <FormInput
                    label="Teléfono / WhatsApp"
                    required
                    type="tel"
                    placeholder="999 888 777"
                    autoComplete="tel"
                    error={errors.phone?.message}
                    {...register("phone")}
                  />

                  <FormInput
                    label="Correo electrónico"
                    required
                    type="email"
                    placeholder="tu@correo.com"
                    autoComplete="email"
                    error={errors.email?.message}
                    {...register("email")}
                  />

                  <div className="grid grid-cols-3 gap-2 items-start">
                    <FormSelect
                      label="Doc."
                      className="px-2.5"
                      error={errors.docType?.message}
                      {...register("docType")}
                    >
                      <option value="DNI">DNI</option>
                      <option value="CE">CE</option>
                      <option value="RUC">RUC</option>
                    </FormSelect>
                    <FormInput
                      label="N° Documento"
                      required
                      type="text"
                      inputMode={docType === "CE" ? "text" : "numeric"}
                      placeholder={
                        docType === "RUC"
                          ? "20601234567"
                          : docType === "CE"
                            ? "001234567"
                            : "72849102"
                      }
                      containerClassName="col-span-2"
                      error={errors.docNumber?.message}
                      {...register("docNumber")}
                    />
                  </div>

                  {/* GEOLOCALIZACIÓN / MAPA COLAPSABLE EN MOBILE */}
                  <div className="sm:col-span-2 pt-2 border-t border-cream-200">
                    <DeliveryMapPicker
                      address={address}
                      district={district}
                      department={department}
                      value={deliveryPin}
                      onChange={setDeliveryPin}
                      collapsibleOnMobile
                      onAutoFillLocation={(detected) => {
                        const curDepartment = (getValues("department") || "").trim();
                        const curProvince = (getValues("province") || "").trim();
                        const curDistrict = (getValues("district") || "").trim();
                        const curAddress = (getValues("address") || "").trim();
                        const isLocationUnfilled = !curDistrict && !curAddress;
                        const opts = { shouldDirty: true, shouldValidate: true };

                        if (detected.source === "gps" || isLocationUnfilled) {
                          if (detected.department) {
                            setValue("department", detected.department, opts);
                          }
                          if (detected.province) {
                            setValue("province", detected.province, opts);
                          }
                          if (detected.district) {
                            setValue("district", detected.district, opts);
                          }
                          if (detected.address) {
                            setValue("address", detected.address, opts);
                          }
                        } else {
                          if (!curDepartment && detected.department) {
                            setValue("department", detected.department, opts);
                          }
                          if (!curProvince && detected.province) {
                            setValue("province", detected.province, opts);
                          }
                          if (!curDistrict && detected.district) {
                            setValue("district", detected.district, opts);
                          }
                          if (!curAddress && detected.address) {
                            setValue("address", detected.address, opts);
                          }
                        }
                      }}
                    />
                  </div>

                  <div className="sm:col-span-2 grid grid-cols-2 gap-3">
                    <FormInput
                      label="Departamento"
                      required
                      type="text"
                      placeholder="Lima"
                      error={errors.department?.message}
                      {...register("department")}
                    />

                    <FormInput
                      label="Distrito"
                      required
                      type="text"
                      placeholder="Ej. Surco, Miraflores"
                      error={errors.district?.message}
                      {...register("district")}
                    />
                  </div>

                  <FormInput
                    label="Dirección exacta"
                    required
                    type="text"
                    placeholder="Av. / Calle, número, interior o dpto."
                    containerClassName="sm:col-span-2"
                    error={errors.address?.message}
                    {...register("address")}
                  />

                  <div className="sm:col-span-2">
                    {showReferenceField ? (
                      <FormInput
                        label="Referencia (Opcional)"
                        type="text"
                        placeholder="Ej. Frente al parque, portón de madera..."
                        error={errors.reference?.message}
                        {...register("reference")}
                      />
                    ) : (
                      <button
                        type="button"
                        onClick={() => setShowReferenceField(true)}
                        className="text-[11px] font-semibold text-[#174B3D] hover:underline cursor-pointer"
                      >
                        + Agregar referencia de entrega (opcional)
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* STEP 2: PAGO */}
              <div className="bg-white border border-cream-200 rounded-3xl p-4 sm:p-6 shadow-soft space-y-4">
                <div className="flex items-center justify-between pb-2.5 border-b border-cream-200">
                  <div className="flex items-center gap-2">
                    <CreditCard className="w-4 h-4 text-terracotta-500" />
                    <h2 className="font-serif text-base sm:text-lg font-semibold text-stone-900">
                      {isCourtesyOrder ? "2. Pedido sin costo" : "2. Pago"}
                    </h2>
                  </div>
                  <span className="text-xs font-bold text-[#174B3D]">
                    S/ {totalAmount.toFixed(2)}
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
                      setCouponRemovedNotice(null);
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
                  <div id="checkout-proof-upload" className="space-y-1.5">
                    <label
                      htmlFor="checkout-voucher-input"
                      className="font-bold text-[#174B3D] text-xs flex items-center gap-1"
                    >
                      <span>Captura del Voucher</span>
                      <span className="text-red-600">*</span>
                    </label>
                    <input
                      id="checkout-voucher-input"
                      type="file"
                      accept="image/*"
                      aria-invalid={Boolean(proofError)}
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        try {
                          const compressedUrl = await compressVoucherFile(file);
                          setProofImageUrl(compressedUrl);
                          setProofError(null);
                        } catch {
                          setProofError(
                            "No se pudo leer la imagen del voucher. Intenta con otra captura.",
                          );
                        }
                      }}
                      className={`w-full px-3 py-2 rounded-xl border text-stone-700 text-[11px] file:mr-3 file:py-1 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-bold file:bg-[#174B3D] file:text-white hover:file:bg-[#0f3229] file:cursor-pointer transition-all ${
                        proofError
                          ? "border-red-400 bg-red-50/30"
                          : "bg-white border-[#174B3D]/30"
                      }`}
                    />
                    <FormFieldError message={proofError || undefined} />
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

                  {/* Campo 2: Número de Operación (Opcional colapsable) */}
                  <div className="sm:self-start">
                    {showOperationNumberField ? (
                      <FormInput
                        label="N° de Operación (Opcional)"
                        type="text"
                        placeholder="Ej. 0492819"
                        className="font-mono"
                        error={errors.operationNumber?.message}
                        {...register("operationNumber")}
                      />
                    ) : (
                      <button
                        type="button"
                        onClick={() => setShowOperationNumberField(true)}
                        className="text-[11px] font-semibold text-[#174B3D] hover:underline sm:mt-7 cursor-pointer"
                      >
                        + Agregar N° de operación (opcional)
                      </button>
                    )}
                  </div>
                </div>
                  </>
                )}
              </div>
            </div>

            {/* Right 5 Columns (Desktop: Resumen + Total + CTA | Mobile: Total + CTA sin repetir tarjetas) */}
            <div className="lg:col-span-5 space-y-4 lg:sticky lg:top-28">
              <div className="bg-white border border-cream-200 rounded-3xl p-4 sm:p-6 shadow-soft space-y-4">
                <div className="hidden lg:flex items-center justify-between gap-2">
                  <h3 className="font-serif text-xl font-semibold text-stone-900">
                    {isMultiItemCart
                      ? `Resumen (${totalItemCount})`
                      : "Resumen de tu pedido"}
                  </h3>
                  {isMultiItemCart && (
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#174B3D]/10 text-[#174B3D] border border-[#174B3D]/20">
                      Envío único
                    </span>
                  )}
                </div>

                <div className="hidden lg:block">{renderCartItemsList()}</div>

                {/* Financial Breakdown */}
                <div className="space-y-2 text-xs lg:pt-2 lg:border-t lg:border-cream-200">
                  <div className="flex justify-between text-stone-600">
                    <span>
                      {activeCatalogPromoSavings > 0
                        ? isMultiItemCart
                          ? `Precio lista (${totalItemCount})`
                          : "Precio lista"
                        : isMultiItemCart
                          ? `Subtotal (${totalItemCount})`
                          : "Subtotal"}
                    </span>
                    <span className="font-medium text-stone-900">
                      S/ {grossListSubtotal.toFixed(2)}
                    </span>
                  </div>
                  {activeCatalogPromoSavings > 0 && (
                    <div className="flex justify-between text-xs font-semibold text-emerald-700">
                      <span>{activePromoSummaryLabel}</span>
                      <span>- S/ {activeCatalogPromoSavings.toFixed(2)}</span>
                    </div>
                  )}
                  {effectiveAppliedCoupon && discountAmount > 0 && (
                    <div className="flex justify-between text-xs font-semibold text-emerald-700">
                      <span>
                        Cupón{" "}
                        <span className="font-mono">
                          {effectiveAppliedCoupon.code}
                        </span>
                      </span>
                      <span>- S/ {discountAmount.toFixed(2)}</span>
                    </div>
                  )}
                  <div className="flex justify-between items-baseline text-stone-600">
                    <span>
                      Delivery ({department || "Lima"}) ·{" "}
                      <span className="text-[10px] text-stone-500">
                        {department.trim().toLowerCase() === "lima"
                          ? "3 a 5 días hábiles"
                          : "5 a 7 días hábiles"}
                      </span>
                    </span>
                    <span className="font-medium text-stone-900 shrink-0 ml-2">
                      {shippingCost === 0
                        ? "Gratis"
                        : `S/ ${shippingCost.toFixed(2)}`}
                    </span>
                  </div>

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
                        setCouponRemovedNotice(null);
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

                  {/* Único Total Destacado (cero duplicación) */}
                  <div className="flex items-baseline justify-between pt-3 mt-1 border-t border-cream-200">
                    <div>
                      <span className="text-sm font-bold text-stone-900 block">
                        Total a pagar
                      </span>
                      <span className="text-[10px] text-stone-500">
                        {isCourtesyOrder
                          ? "Cubierto 100% por cupón"
                          : "Pago único · sin cobros contraentrega"}
                      </span>
                    </div>
                    <span className="text-xl font-extrabold text-[#174B3D]">
                      S/ {totalAmount.toFixed(2)}
                    </span>
                  </div>
                </div>

                {couponRemovedNotice && (
                  <div
                    role="status"
                    className="p-3 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-start gap-2"
                  >
                    <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <span>{couponRemovedNotice}</span>
                  </div>
                )}

                {error && (
                  <div
                    id="checkout-submit-error"
                    role="alert"
                    className="p-3 rounded-2xl bg-red-50 border border-red-200 text-red-800 text-xs flex items-start gap-2"
                  >
                    <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                    <span>{error}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full py-3.5 sm:py-4 px-6 rounded-full bg-[#174B3D] hover:bg-[#134034] disabled:opacity-60 text-white text-sm font-bold flex items-center justify-center gap-2 shadow-soft transition-all cursor-pointer"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Procesando pedido...</span>
                    </>
                  ) : (
                    <>
                      <span>
                        {isCourtesyOrder
                          ? "Confirmar pedido (S/ 0.00)"
                          : `Confirmar y pagar · S/ ${totalAmount.toFixed(2)}`}
                      </span>
                      <ArrowRight className="w-4 h-4 text-[#c6a26c]" />
                    </>
                  )}
                </button>

                <div className="flex items-center justify-center gap-1.5 text-[11px] text-stone-500 text-center">
                  <ShieldCheck className="w-3.5 h-3.5 text-sage-600 flex-shrink-0" />
                  <span>
                    Recibirás tu <strong>Order ID</strong> y seguimiento por correo.
                  </span>
                </div>

                <WhatsappAssistButton
                  variant="compact"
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