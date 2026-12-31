"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState, Suspense } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useForm, type FieldErrors } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Header } from "@/components/Header";
import {
  FormInput,
  FormSelect,
} from "@/components/ui/FormFields";
import { OnlinePaymentSection } from "@/components/checkout/OnlinePaymentSection";
import {
  openCulqiTokenCheckout,
  runCulqi3DSChallenge,
} from "@/lib/payments/culqi-browser";
import { DEFAULT_CURRENCY, formatMoney } from "@/lib/payments/currencies";
import {
  getCheckoutPhaseLabel,
  isCheckoutPhaseBlocking,
  type CheckoutPaymentPhase,
} from "@/lib/payments/checkout-flow-state";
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
  MapPin,
  CreditCard,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  Download,
  Loader2,
  AlertCircle,
  Lock,
  ShieldCheck,
  PenTool,
  Minus,
  Pencil,
  Plus,
  Share2,
  ShoppingBag,
  Trash2,
  Truck,
} from "lucide-react";
import { PaymentBrandBadge } from "@/components/payments/PaymentBrandBadges";
import type { OrderItemCustomizations, OrderRecord } from "@/lib/db-service";
import { DeliveryMapPicker } from "@/components/DeliveryMapPicker";
import { WhatsappAssistButton } from "@/components/WhatsappAssistButton";
import { useCart } from "@/components/CartProvider";
import {
  clearKnownLeadCartId,
  collectKnownStudioJobIds,
  getKnownLeadCartId,
  getKnownLeadEmail,
  getKnownLeadPhone,
  normalizeLeadEmail,
  saveKnownLeadCartId,
  saveKnownLeadEmail,
  saveKnownLeadPhone,
  sendLeadActivityBeacon,
  syncLeadActivity,
  type LeadShippingDraft,
} from "@/lib/lead-capture";
import { upsertSavedCreation } from "@/lib/studio-drafts";
import {
  buildCartItemSignature,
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

    if (data.invoiceType === "factura") {
      const cleanRuc = (data.rucNumber || "").replace(/\s+/g, "");
      if (!/^\d{11}$/.test(cleanRuc)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["rucNumber"],
          message: "Ingresa un RUC válido de 11 dígitos para emitir factura.",
        });
      }
      if (!data.legalName || data.legalName.trim().length < 2) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["legalName"],
          message: "Ingresa la razón social para emitir tu factura.",
        });
      }
    }
  });

type CheckoutFormValues = z.infer<typeof checkoutFormSchema>;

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
  const routeParams = useParams<{ cartId?: string }>();
  const routeCartId =
    typeof routeParams?.cartId === "string" ? routeParams.cartId.trim() : null;
  const searchParams = useSearchParams();
  const [copiedCartLink, setCopiedCartLink] = useState(false);
  const {
    items: cartItems,
    coupon: cartCoupon,
    isHydrated: isCartHydrated,
    updateItem: updateCartItem,
    updateQuantity: updateCartQuantity,
    removeItem: removeCartItem,
    addItem: addCartItem,
    setCoupon: setCartCoupon,
    clearCart,
  } = useCart();
  const hasHydratedCartCouponRef = useRef(false);
  const lastSyncedQuoteKeyRef = useRef<string | null>(null);

  const [draft, setDraft] = useState<CheckoutDraft>(DEFAULT_DRAFT);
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
      notes: "",
      invoiceType: "boleta",
      rucNumber: "",
      legalName: "",
      taxAddress: "",
    },
  });

  const customerNameField = watch("name") || "";
  const department = watch("department") || "";
  const district = watch("district") || "";
  const address = watch("address") || "";
  const emailField = watch("email") || "";
  const phoneField = watch("phone") || "";
  const docType = watch("docType");

  const [deliveryPin, setDeliveryPin] = useState<DeliveryPinLocation | null>(
    null,
  );
  const [isCartItemsOpen, setIsCartItemsOpen] = useState(false);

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
  const [recoveryCartId, setRecoveryCartId] = useState<string | null>(() =>
    getKnownLeadCartId(),
  );

  // Multi-provider & Multi-currency Payment State (PEN default)
  const [activeCurrency] = useState<SupportedCurrency>(DEFAULT_CURRENCY);
  const [availableProviders, setAvailableProviders] = useState<
    PublicPaymentProviderInfo[]
  >([]);
  const [isLoadingProviders, setIsLoadingProviders] = useState(true);
  const [selectedProviderId, setSelectedProviderId] = useState<string>("culqi");
  const [supportWhatsapp, setSupportWhatsapp] = useState<string | null>(null);

  // Submission & Confirmation State
  const [isDraftReady, setIsDraftReady] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [paymentPhase, setPaymentPhase] =
    useState<CheckoutPaymentPhase>("idle");
  const isPaymentBlockingOverlay = isCheckoutPhaseBlocking(paymentPhase);
  const paymentStepLabel = getCheckoutPhaseLabel(paymentPhase);
  const [isMobileSummaryOpen, setIsMobileSummaryOpen] = useState(false);
  const [showReferenceField, setShowReferenceField] = useState(false);
  const isRedirectingToSuccessRef = useRef(false);
  const hasHydratedPendingFormRef = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const [couponRemovedNotice, setCouponRemovedNotice] = useState<string | null>(
    null,
  );
  const [appliedCoupon, setAppliedCoupon] =
    useState<AppliedCouponClient | null>(null);

  // Bloquear scroll y advertir antes de cerrar/recargar pestaña mientras el cobro corre en el servidor
  useEffect(() => {
    if (!isPaymentBlockingOverlay) return;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      if (isRedirectingToSuccessRef.current) return;
      event.preventDefault();
      event.returnValue = "";
    };

    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("beforeunload", handleBeforeUnload);
    };
  }, [isPaymentBlockingOverlay]);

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

      const recoverCartId = routeCartId || searchParams.get("recover");
      if (recoverCartId) {
        fetch(`/api/lead-capture/recover?id=${encodeURIComponent(recoverCartId)}`, {
          cache: "no-store",
        })
          .then((r) => (r.ok ? r.json() : null))
          .then((rec) => {
            if (!rec) {
              setIsDraftReady(true);
              return;
            }
            // Si la orden ya fue confirmada (online o vía WhatsApp/Admin), redirigir directo al seguimiento
            if (rec.convertedOrderCode) {
              clearCart();
              router.replace(
                `/track/${encodeURIComponent(rec.convertedOrderCode)}`,
              );
              return;
            }
            if (rec.id) {
              saveKnownLeadCartId(rec.id);
              setRecoveryCartId(rec.id);
            }
            if (rec.email) {
              saveKnownLeadEmail(rec.email);
              setValue("email", rec.email);
            }
            if (rec.name) {
              setValue("name", rec.name);
            }
            if (rec.phone) {
              saveKnownLeadPhone(rec.phone);
              setValue("phone", rec.phone);
            }
            const sd =
              rec.shippingDraft && typeof rec.shippingDraft === "object"
                ? (rec.shippingDraft as LeadShippingDraft)
                : null;
            if (sd) {
              if (sd.name) setValue("name", sd.name);
              if (sd.phone) {
                saveKnownLeadPhone(sd.phone);
                setValue("phone", sd.phone);
              }
              if (sd.email) {
                saveKnownLeadEmail(sd.email);
                setValue("email", sd.email);
              }
              if (sd.docType === "DNI" || sd.docType === "CE" || sd.docType === "RUC") {
                setValue("docType", sd.docType);
              }
              if (sd.docNumber) setValue("docNumber", sd.docNumber);
              if (sd.department) setValue("department", sd.department);
              if (sd.province) setValue("province", sd.province);
              if (sd.district) setValue("district", sd.district);
              if (sd.address) setValue("address", sd.address);
              if (sd.reference) {
                setValue("reference", sd.reference);
                setShowReferenceField(true);
              }
              if (sd.notes) setValue("notes", sd.notes);
              if (sd.invoiceType === "boleta" || sd.invoiceType === "factura") {
                setValue("invoiceType", sd.invoiceType);
              }
              if (sd.rucNumber) setValue("rucNumber", sd.rucNumber);
              if (sd.legalName) setValue("legalName", sd.legalName);
              if (sd.taxAddress) setValue("taxAddress", sd.taxAddress);
              if (
                typeof sd.latitude === "number" &&
                typeof sd.longitude === "number"
              ) {
                setDeliveryPin({
                  lat: sd.latitude,
                  lng: sd.longitude,
                  google_maps_url:
                    sd.map_url || buildGoogleMapsUrl(sd.latitude, sd.longitude),
                  label: sd.address || null,
                });
              }
            }
            const recoveredItems = Array.isArray(rec.items) ? rec.items : [];
            if (recoveredItems.length > 0) {
              // Evitar duplicar cantidades al recargar `/cart/[cartId]` en el mismo dispositivo
              const existingSignatures = new Set(
                loadStoredCart().items.map((item) => item.signature),
              );
              for (const it of recoveredItems) {
                if (it?.generated_art_url && it?.customizations) {
                  const candidateInput = {
                    product_id: it.product_id || DEFAULT_DRAFT.product_id,
                    generation_job_id: it.generation_job_id ?? null,
                    selected_variant_id: it.selected_variant_id ?? null,
                    pet_photo_url: it.pet_photo_url ?? null,
                    generated_art_url: it.generated_art_url,
                    unit_price: Number(it.unit_price || 0),
                    quantity: Math.max(1, Number(it.quantity || 1)),
                    customizations: it.customizations,
                  };
                  const candidateSig = buildCartItemSignature(candidateInput);
                  if (!existingSignatures.has(candidateSig)) {
                    existingSignatures.add(candidateSig);
                    addCartItem(candidateInput, { openDrawer: false });
                  }
                  // Preservar también las creaciones generadas en "Mis creaciones" para que nunca se pierdan
                  const jobId =
                    typeof it.generation_job_id === "string" &&
                    it.generation_job_id.trim()
                      ? it.generation_job_id.trim()
                      : null;
                  if (jobId) {
                    const pType = it.customizations?.product_type;
                    const pSlug =
                      pType === "cuadros_duo"
                        ? "cuadros-duo"
                        : pType === "retrato_lapiz"
                          ? "retrato-a-lapiz"
                          : pType === "fotolienzo"
                            ? "fotolienzo"
                            : "cuadros-personalizados";
                    upsertSavedCreation({
                      jobId,
                      characterId:
                        String(
                          it.customizations?.theme_id ||
                            it.customizations?.character_id ||
                            pSlug,
                        ),
                      characterName:
                        String(
                          it.customizations?.theme_name ||
                            it.customizations?.character_name ||
                            "Tu diseño",
                        ),
                      petImageUrl: it.pet_photo_url || "",
                      petSpecies: "dog",
                      fusedResultUrl: it.generated_art_url,
                      variants: [
                        {
                          id: String(it.selected_variant_id || "variant-1"),
                          provider: "openai",
                          providerTitle: "Diseño recuperado",
                          modelUsed: "Apolena Studio",
                          imageUrl: it.generated_art_url,
                          executionSeconds: 0,
                        },
                      ],
                      selectedVariantId: it.selected_variant_id || "variant-1",
                      selectedPrintPresetId: it.customizations?.size_id || null,
                      selectedFrameId: it.customizations?.frame_id || null,
                      includePetInscription: Boolean(
                        it.customizations?.pet_inscription?.enabled,
                      ),
                      petInscriptionName:
                        it.customizations?.pet_inscription?.pet_name || "",
                      dedicationNote: it.customizations?.dedication_note || "",
                      productSlug: pSlug,
                      updatedAt: new Date().toISOString(),
                    });
                  }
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
              const targetStudio =
                rec.lastProductType === "fotolienzo"
                  ? "/productos/fotolienzo?step=2"
                  : `/personalizar/${encodeURIComponent(rec.lastJobId)}`;
              router.replace(targetStudio);
            } else {
              setIsDraftReady(true);
            }
          })
          .catch(() => {
            setIsDraftReady(true);
          });
        if (!hasValidDraft) return;
      }

      if (!hasValidDraft) {
        setIsDraftReady(true);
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
        if (p.selectedProviderId) setSelectedProviderId(p.selectedProviderId);
      }

      // Si el visitante dejó su correo o WhatsApp en la puerta de vista previa, prellenarlo sin obligarle a re-escribir
      if (!getValues("email")) {
        const knownEmail = getKnownLeadEmail();
        if (knownEmail) setValue("email", knownEmail);
      }
      if (!getValues("phone")) {
        const knownPhone = getKnownLeadPhone();
        if (knownPhone) setValue("phone", knownPhone);
      }
    } catch {}
    hasHydratedPendingFormRef.current = true;

    const isPending = searchParams.get("pendingOrder") === "true";
    if (isPending) {
      setIsRestoredNotice(true);
    }
    if (searchParams.get("retry") === "1") {
      setIsRetryNotice(true);
    }

    fetch(
      `/api/payments/providers?currency=${encodeURIComponent(DEFAULT_CURRENCY)}`,
      { cache: "no-store" },
    )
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
        selectedProviderId,
      };
      try {
        localStorage.setItem(
          "apolena_pending_checkout",
          JSON.stringify(pendingData),
        );
      } catch {}
    },
    [getValues, deliveryPin, selectedProviderId],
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
  }, [isDraftReady, deliveryPin, selectedProviderId, persistPendingCheckoutForm]);

  const buildCheckoutLeadPayload = useCallback(
    (sourceOverride: "checkout" | "whatsapp_checkout" = "checkout") => {
      const vals = getValues();
      const cleanEmail =
        normalizeLeadEmail(vals.email) || getKnownLeadEmail() || null;
      const itemsToSync: CartItem[] =
        cartItems.length > 0
          ? cartItems
          : [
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
      const firstProductType = itemsToSync[0]?.customizations?.product_type;
      const resolvedLastProductType:
        | "cuadros_personalizados"
        | "cuadros_duo"
        | "fotolienzo"
        | "retrato_lapiz" =
        firstProductType === "fotolienzo" ||
        firstProductType === "cuadros_duo" ||
        firstProductType === "retrato_lapiz"
          ? firstProductType
          : "cuadros_personalizados";

      const shippingDraft: LeadShippingDraft = {
        name: vals.name?.trim() || null,
        phone: vals.phone?.trim() || null,
        email: cleanEmail,
        docType: vals.docType || "DNI",
        docNumber: vals.docNumber?.trim() || null,
        department: vals.department?.trim() || "Lima",
        province: vals.province?.trim() || "Lima",
        district: vals.district?.trim() || null,
        address: vals.address?.trim() || null,
        reference: vals.reference?.trim() || null,
        notes: vals.notes?.trim() || null,
        invoiceType: vals.invoiceType || "boleta",
        rucNumber: vals.rucNumber?.trim() || null,
        legalName: vals.legalName?.trim() || null,
        taxAddress: vals.taxAddress?.trim() || null,
        latitude: deliveryPin?.lat ?? null,
        longitude: deliveryPin?.lng ?? null,
        map_url: deliveryPin?.google_maps_url ?? null,
      };

      return {
        email: cleanEmail,
        cartId: recoveryCartId,
        name: vals.name?.trim() || undefined,
        phone: vals.phone?.trim() || undefined,
        source: sourceOverride,
        jobIds,
        cartItems: itemsToSync,
        shippingDraft,
        couponCode: (cartCoupon?.code || appliedCoupon?.code || null),
        lastProductType: resolvedLastProductType,
        lastJobId: jobIds[0] || null,
      };
    },
    [
      getValues,
      cartItems,
      draft,
      deliveryPin,
      recoveryCartId,
      cartCoupon?.code,
      appliedCoupon?.code,
    ],
  );

  // Captura silenciosa continua del carrito + dirección + GPS + cupón en Checkout (nunca se pierde el carrito)
  useEffect(() => {
    if (!isDraftReady || isRedirectingToSuccessRef.current) return;
    const hasActiveItems =
      cartItems.length > 0 || Boolean(draft.generated_art_url);
    if (!hasActiveItems) return;

    const delayMs = recoveryCartId ? 1100 : 250;
    const timer = window.setTimeout(() => {
      syncLeadActivity(buildCheckoutLeadPayload("checkout")).then((res) => {
        if (res.cartId) {
          setRecoveryCartId(res.cartId);
        }
      });
    }, delayMs);
    return () => window.clearTimeout(timer);
  }, [
    isDraftReady,
    emailField,
    phoneField,
    department,
    district,
    address,
    deliveryPin,
    cartItems,
    draft,
    recoveryCartId,
    buildCheckoutLeadPayload,
  ]);

  // Reflejar automáticamente el ID persistente del carrito en la URL (`/cart/[cartId]`)
  // para que el usuario pueda guardar el enlace o compartirlo en cualquier dispositivo.
  useEffect(() => {
    if (typeof window === "undefined" || !isDraftReady) return;
    const hasActiveItems =
      cartItems.length > 0 || Boolean(draft.generated_art_url);

    if (!hasActiveItems) {
      if (!routeCartId && !searchParams.get("recover")) {
        clearKnownLeadCartId();
        if (recoveryCartId) setRecoveryCartId(null);
        if (window.location.pathname.startsWith("/cart/")) {
          window.history.replaceState({}, "", "/cart");
        }
      }
      return;
    }

    if (!recoveryCartId) return;
    const path = window.location.pathname;
    if (path === "/cart" || path === "/cart/" || path.startsWith("/cart/")) {
      const targetPath = `/cart/${encodeURIComponent(recoveryCartId)}`;
      const currentParams = new URLSearchParams(window.location.search);
      currentParams.delete("recover");
      const qs = currentParams.toString();
      const targetUrl = qs ? `${targetPath}?${qs}` : targetPath;
      if (`${window.location.pathname}${window.location.search}` !== targetUrl) {
        window.history.replaceState({}, "", targetUrl);
      }
    }
  }, [
    isDraftReady,
    recoveryCartId,
    cartItems.length,
    draft.generated_art_url,
    routeCartId,
    searchParams,
  ]);

  const handleCopyShareableCartUrl = useCallback(async () => {
    if (typeof window === "undefined" || !recoveryCartId) return;
    const shareUrl = `${window.location.origin}/cart/${encodeURIComponent(recoveryCartId)}`;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareUrl);
      } else {
        const ta = document.createElement("textarea");
        ta.value = shareUrl;
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        document.body.removeChild(ta);
      }
      setCopiedCartLink(true);
      window.setTimeout(() => setCopiedCartLink(false), 2200);
    } catch {}
  }, [recoveryCartId]);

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

  const [hasLegacyDraft, setHasLegacyDraft] = useState(false);

  useEffect(() => {
    if (!isCartHydrated || !isDraftReady) return;
    try {
      setHasLegacyDraft(Boolean(localStorage.getItem("apolena_checkout_draft")));
    } catch {
      setHasLegacyDraft(false);
    }
  }, [isCartHydrated, isDraftReady, cartItems.length]);

  const isCartEmpty =
    isCartHydrated &&
    isDraftReady &&
    cartItems.length === 0 &&
    !hasLegacyDraft &&
    !isSubmitting &&
    !isRedirectingToSuccessRef.current;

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

  // Revalidación autoritativa en vivo de precios, promociones y tarifas de envío
  // contra POST /api/payments/quote para garantizar paridad 100% entre UI y cobro real
  const applyAuthoritativeQuoteToCart = useCallback(
    (quoteData: any, targetDepartment: string) => {
      if (!quoteData || !Array.isArray(quoteData.itemsSummary)) return false;
      let didUpdateAny = false;

      if (cartItems.length > 0) {
        quoteData.itemsSummary.forEach((srv: any) => {
          const idx = typeof srv?.index === "number" ? srv.index : -1;
          const localItem = idx >= 0 ? cartItems[idx] : undefined;
          if (!localItem) return;

          const srvUnit = Number(srv.unitPricePen);
          const srvOrigSize = Number(srv.originalSizePricePen);
          const srvCatDisc = Number(srv.catalogDiscountPen || 0);
          const srvCatLabel = srv.catalogDiscountLabel || null;
          const srvStack = srv.allowCouponStacking !== false;
          const srvFramePrice = Number(srv.framePricePen || 0);

          if (!Number.isFinite(srvUnit)) return;

          const localUnit = Number(localItem.unit_price || 0);
          const localCatDisc = Number(
            localItem.customizations?.catalog_discount_pen || 0,
          );
          const localStack =
            localItem.customizations?.allow_coupon_stacking !== false;
          const localOrigSize = Number(
            localItem.customizations?.original_size_price_pen || 0,
          );

          const needsUpdate =
            Math.abs(localUnit - srvUnit) > 0.005 ||
            Math.abs(localCatDisc - srvCatDisc) > 0.005 ||
            localStack !== srvStack ||
            (Number.isFinite(srvOrigSize) &&
              srvOrigSize > 0 &&
              Math.abs(localOrigSize - srvOrigSize) > 0.005);

          if (needsUpdate) {
            didUpdateAny = true;
            updateCartItem(
              localItem.id,
              {
                product_id: srv.productId || localItem.product_id,
                generation_job_id: localItem.generation_job_id,
                selected_variant_id: localItem.selected_variant_id,
                pet_photo_url: localItem.pet_photo_url,
                generated_art_url: localItem.generated_art_url,
                unit_price: srvUnit,
                quantity: localItem.quantity,
                customizations: {
                  ...localItem.customizations,
                  frame_price_pen: srvFramePrice,
                  catalog_discount_pen: srvCatDisc,
                  catalog_discount_label: srvCatDisc > 0 ? srvCatLabel : null,
                  allow_coupon_stacking: srvStack,
                  original_size_price_pen:
                    Number.isFinite(srvOrigSize) && srvOrigSize > 0
                      ? srvOrigSize
                      : localItem.customizations?.original_size_price_pen,
                },
              },
              { openDrawer: false },
            );
          }
        });
      } else if (quoteData.itemsSummary[0]) {
        const srv = quoteData.itemsSummary[0];
        const srvUnit = Number(srv.unitPricePen);
        const srvCatDisc = Number(srv.catalogDiscountPen || 0);
        const srvStack = srv.allowCouponStacking !== false;
        if (
          Number.isFinite(srvUnit) &&
          (Math.abs(Number(draft.unit_price || 0) - srvUnit) > 0.005 ||
            Math.abs(
              Number((draft.customizations as any)?.catalog_discount_pen || 0) -
                srvCatDisc,
            ) > 0.005)
        ) {
          didUpdateAny = true;
          setDraft((prev) => ({
            ...prev,
            unit_price: srvUnit,
            customizations: {
              ...prev.customizations,
              catalog_discount_pen: srvCatDisc,
              catalog_discount_label:
                srvCatDisc > 0 ? srv.catalogDiscountLabel || null : null,
              allow_coupon_stacking: srvStack,
              original_size_price_pen: Number(srv.originalSizePricePen || 0),
            } as any,
          }));
        }
      }

      if (typeof quoteData.shippingCostPen === "number") {
        const isLimaDept = targetDepartment.trim().toLowerCase() === "lima";
        const srvShip = Number(quoteData.shippingCostPen);
        setShippingRates((prev) => {
          if (isLimaDept && Math.abs(prev.lima_metropolitana_pen - srvShip) > 0.005) {
            didUpdateAny = true;
            return { ...prev, lima_metropolitana_pen: srvShip };
          }
          if (!isLimaDept && Math.abs(prev.provincias_pen - srvShip) > 0.005) {
            didUpdateAny = true;
            return { ...prev, provincias_pen: srvShip };
          }
          return prev;
        });
      }

      return didUpdateAny;
    },
    [cartItems, draft, updateCartItem],
  );

  const quoteSyncSignature = useMemo(() => {
    const dept = (department || "Lima").trim().toLowerCase();
    const itemsKey = effectiveItems
      .map((it) =>
        [
          it.id,
          Math.max(1, it.quantity || 1),
          it.customizations?.product_type || "",
          it.customizations?.size_id || "",
          it.customizations?.frame_id || "",
          it.customizations?.finish_mode || "",
        ].join(":"),
      )
      .join("|");
    return `${dept}__${itemsKey}`;
  }, [department, effectiveItems]);

  useEffect(() => {
    if (!isDraftReady || !isCartHydrated || effectiveItems.length === 0) return;
    if (lastSyncedQuoteKeyRef.current === quoteSyncSignature) return;

    let cancelled = false;
    const deptToQuote = (department || "Lima").trim() || "Lima";

    fetch("/api/payments/quote", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        currency: "PEN",
        coupon_code: null,
        shipping: { department: deptToQuote },
        items: effectiveItems.map((it) => ({
          product_id: it.product_id,
          quantity: Math.max(1, it.quantity || 1),
          customizations: it.customizations,
        })),
      }),
    })
      .then((res) => (res.ok ? res.json().catch(() => null) : null))
      .then((quoteData) => {
        if (cancelled || !quoteData) return;
        lastSyncedQuoteKeyRef.current = quoteSyncSignature;
        applyAuthoritativeQuoteToCart(quoteData, deptToQuote);
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [
    isDraftReady,
    isCartHydrated,
    quoteSyncSignature,
    department,
    effectiveItems,
    applyAuthoritativeQuoteToCart,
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

  const persistSuccessAndRedirect = (params: {
    order: OrderRecord;
    isGuestOrder?: boolean;
    metaEventId?: string | null;
    paidAmount: number;
    paymentMethodUsed: string;
    currencyUsed?: string;
  }) => {
    const primaryItem = effectiveItems[0];
    const orderCode =
      params.order?.order_code || params.order?.id || "order";
    isRedirectingToSuccessRef.current = true;
    try {
      sessionStorage.setItem(
        "apolena_checkout_success",
        JSON.stringify({
          order: params.order,
          isGuestOrder: Boolean(params.isGuestOrder ?? !currentUser),
          savedAt: Date.now(),
          purchaseTrack: {
            transactionId: orderCode,
            value: params.paidAmount,
            currency: params.currencyUsed || activeCurrency,
            shipping: shippingCost,
            paymentMethod: params.paymentMethodUsed,
            itemName: isMultiItemCart
              ? `Pedido Apolena (${totalItemCount} productos)`
              : primaryItem.customizations?.product_type === "fotolienzo"
                ? "Fotolienzo Personalizado"
                : primaryItem.customizations?.theme_name
                  ? `Cuadro Personalizado - ${primaryItem.customizations.theme_name}`
                  : "Cuadro Personalizado",
            itemVariant: primaryItem.customizations?.size_label || undefined,
            metaEventId: params.metaEventId || null,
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
  };

  const redirectToFailedPage = (params: {
    provider: string;
    code?: string | null;
    reason: string;
    amount: number;
    currency: string;
  }) => {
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

    router.push("/checkout/failed");
  };

  const onInvalidOrderSubmit = (invalidErrors: FieldErrors<CheckoutFormValues>) => {
    setError(
      "Revisa los campos marcados en rojo antes de continuar con el pago.",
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
    setCouponRemovedNotice(null);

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

    persistPendingCheckoutForm(values);
    setIsSubmitting(true);
    setPaymentPhase(isCourtesyOrder ? "creating_courtesy" : "validating_quote");

    const scrollToError = () => {
      setTimeout(() => {
        document
          .getElementById("checkout-submit-error")
          ?.scrollIntoView({ behavior: "smooth", block: "center" });
      }, 60);
    };

    const handleInvalidCouponFromServer = (serverMessage?: string) => {
      const invalidCode = effectiveAppliedCoupon?.code || "";
      clearCouponFromStoredDraft(invalidCode);
      setAppliedCoupon(null);
      setCartCoupon(null);
      setCouponRemovedNotice(
        `El cupón${invalidCode ? ` "${invalidCode}"` : ""} ya no es válido y fue retirado. Verifica el nuevo total y vuelve a confirmar tu pedido.`,
      );
      setError(
        serverMessage ||
          "El cupón aplicado ya no es válido y fue retirado automáticamente. Revisa el monto actualizado y vuelve a intentar.",
      );
      scrollToError();
    };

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
        name: values.name.trim(),
        phone: values.phone.trim(),
        email: values.email.trim(),
        address: values.address.trim(),
        department: values.department.trim(),
        province: (values.province || values.department).trim(),
        district: values.district.trim(),
        reference: formatReferenceWithPin(values.reference || "", deliveryPin),
        document_type: values.docType,
        document_number: values.docNumber.trim(),
        latitude: deliveryPin ? deliveryPin.lat : null,
        longitude: deliveryPin ? deliveryPin.lng : null,
        map_url: deliveryPin
          ? deliveryPin.google_maps_url ||
            buildGoogleMapsUrl(deliveryPin.lat, deliveryPin.lng)
          : null,
      };

      const invoicePayload = {
        type: values.invoiceType,
        doc_type: values.invoiceType === "factura" ? "RUC" : values.docType,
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
      };

      const executeCourtesyOrder = async (couponCodeOverride?: string | null) => {
        setPaymentPhase("creating_courtesy");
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
            notes: values.notes || "",
            customizations: payloadItems[0].customizations,
            shipping: shippingPayload,
            invoice: invoicePayload,
          }),
        });

        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          if (data?.code === "INVALID_COUPON") {
            handleInvalidCouponFromServer(data.error);
            return;
          }
          setError(data.error || "No se pudo procesar tu orden de cortesía.");
          scrollToError();
          return;
        }

        persistSuccessAndRedirect({
          order: data.order,
          isGuestOrder: Boolean(data.isGuestOrder ?? !currentUser),
          metaEventId: data.metaEventId || null,
          paidAmount: 0,
          paymentMethodUsed: "courtesy",
          currencyUsed: activeCurrency,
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
          shipping: { department: values.department.trim() },
          items: payloadItems.map((it) => ({
            product_id: it.product_id,
            quantity: it.quantity,
            customizations: it.customizations,
          })),
        }),
      });
      const quoteData = await quoteRes.json().catch(() => ({}));
      if (!quoteRes.ok) {
        if (quoteData?.code === "INVALID_COUPON") {
          handleInvalidCouponFromServer(quoteData.error);
          return;
        }
        setError(
          quoteData.error ||
            "No pudimos verificar el importe de tu carrito. Intenta nuevamente.",
        );
        scrollToError();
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
        // Auto-sincronizar carrito y resumen al importe oficial vigente en vivo (sin atrapar al cliente)
        applyAuthoritativeQuoteToCart(quoteData, values.department.trim());
        setError(
          `Actualizamos tu resumen al importe vigente de ${formatMoney(
            Number(quoteData.totalInCurrency ?? quoteData.totalPen),
            quoteData.currency || activeCurrency,
          )} por vigencia de promoción o tarifa de envío. Revisa el total actualizado y vuelve a pulsar Pagar.`,
        );
        scrollToError();
        return;
      }

      const idempotencyKey = crypto.randomUUID();

      if (activeProvider!.id === "culqi") {
        const publicKey = String(activeProvider!.publicConfig?.publicKey || "");
        if (!publicKey) {
          setError("Falta la llave pública de Culqi en configuración.");
          scrollToError();
          return;
        }

        // Liberar el overlay propio antes de abrir el modal de Culqi Checkout v4
        setPaymentPhase("culqi_modal_open");
        const tokenizeOutcome = await openCulqiTokenCheckout({
          publicKey,
          amountMinor: Number(quoteData.amountMinor),
          currency: quoteData.currency || activeCurrency,
          email: values.email.trim(),
          enableCard: activeProvider!.publicConfig?.enableCard !== false,
          enableYape: activeProvider!.publicConfig?.enableYape !== false,
          enableInstallments:
            activeProvider!.publicConfig?.enableInstallments === true,
        });

        if (tokenizeOutcome.status === "cancelled") {
          setPaymentPhase("idle");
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
              notes: values.notes || null,
              items: payloadItems,
              shipping: shippingPayload,
              invoice: invoicePayload,
            }),
          });
          const chargeJson = await chargeRes.json().catch(() => ({}));
          return {
            ok: chargeRes.ok,
            statusCode: chargeRes.status,
            data: chargeJson,
          };
        };

        setPaymentPhase("charging_card");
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
          // Liberar el overlay propio para que el banco muestre su desafío 3D Secure sin obstrucción
          setPaymentPhase("culqi_3ds_open");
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
            setPaymentPhase("confirming_3ds");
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

        if (
          attempt.ok &&
          attempt.data?.status === "succeeded" &&
          attempt.data?.order
        ) {
          persistSuccessAndRedirect({
            order: attempt.data.order,
            isGuestOrder: Boolean(attempt.data.isGuestOrder ?? !currentUser),
            metaEventId: attempt.data.metaEventId || null,
            paidAmount: Number(
              attempt.data.payment?.amount ??
                quoteData.totalInCurrency ??
                totalAmount,
            ),
            paymentMethodUsed: "culqi",
            currencyUsed:
              attempt.data.payment?.currency ||
              quoteData.currency ||
              activeCurrency,
          });
          return;
        }

        if (attempt.data?.code === "INVALID_COUPON") {
          handleInvalidCouponFromServer(
            attempt.data?.userMessage || attempt.data?.error,
          );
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
      scrollToError();
    } catch (err: any) {
      isRedirectingToSuccessRef.current = false;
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
      if (!isRedirectingToSuccessRef.current) {
        setPaymentPhase("idle");
        setIsSubmitting(false);
      }
    }
  };

  const renderCartItemsList = () => (
    <div className="space-y-3">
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
        const itemDiscountPct =
          showItemStrikethrough && itemGrossListTotal > 0
            ? Math.round(
                ((itemGrossListTotal - itemLineTotal) / itemGrossListTotal) *
                  100,
              )
            : 0;
        const canManageCartItem = cartItems.length > 0;
        const frameNameLower = String(
          item.customizations?.frame_name || "",
        ).toLowerCase();
        const miniFrameBorderClass = frameNameLower.includes("negro")
          ? "border-[4px] border-[#18181B]"
          : frameNameLower.includes("blanco")
            ? "border-[4px] border-white ring-1 ring-stone-300"
            : frameNameLower.includes("gold") ||
                frameNameLower.includes("dorado")
              ? "border-[4px] border-[#C99A3B]"
              : frameNameLower.includes("natural") ||
                  frameNameLower.includes("madera")
                ? "border-[4px] border-[#B68D5B]"
                : "";
        return (
          <div
            key={item.id}
            className="bg-white rounded-xl border border-stone-200/80 overflow-hidden flex items-stretch shadow-[0_1px_4px_-2px_rgba(17,24,22,0.06)]"
          >
            {/* Miniatura amplia sobre recuadro gris claro estilo Frame & Tail */}
            <div className="relative w-[92px] sm:w-[142px] min-h-[116px] sm:min-h-[132px] bg-[#F4F5F4] p-1.5 sm:p-2 flex items-center justify-center shrink-0">
              <img
                src={item.generated_art_url}
                alt={getCartItemDisplayTitle(item)}
                className={`w-[76px] h-[94px] sm:w-[118px] sm:h-[128px] object-cover rounded-[2px] shadow-[0_4px_12px_rgba(17,24,22,0.16)] ${miniFrameBorderClass}`}
              />
              {itemDiscountPct > 0 && (
                <span className="absolute top-2 left-0 bg-primary-600 text-white text-[9px] sm:text-[10px] font-semibold px-1.5 sm:px-2 py-0.5 rounded-r-md leading-tight shadow-xs">
                  -{itemDiscountPct}%<span className="hidden sm:inline"> de descuento</span>
                </span>
              )}
            </div>

            <div className="min-w-0 flex-1 px-3 py-2.5 sm:px-4 sm:py-3 flex flex-col justify-between gap-2">
              <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-1 sm:gap-3">
                <div className="min-w-0 space-y-0.5">
                  <h3 className="text-[13px] sm:text-sm font-bold text-[#111816] leading-snug truncate">
                    {isItemFotolienzo
                      ? "Fotolienzo Personalizado"
                      : `Lienzo · ${item.customizations?.theme_name || "Retrato Personalizado"}`}
                  </h3>
                  <p className="text-[11px] sm:text-xs text-stone-600 truncate">
                    {item.customizations?.cm_dimensions ||
                      item.customizations?.size_label}{" "}
                    ·{" "}
                    {item.customizations?.frame_name ||
                      "Sin marco"}
                  </p>
                  <p className="inline-flex items-center gap-1.5 text-[10.5px] sm:text-[11px] text-stone-500">
                    <Download className="w-3 h-3 text-primary shrink-0" />
                    <span className="truncate">Descarga digital HD incluida</span>
                  </p>
                </div>

                <div className="flex items-baseline gap-1.5 shrink-0 tabular-nums pt-0.5 sm:pt-0">
                  <span className="text-[13px] sm:text-sm font-bold text-[#111816]">
                    S/ {itemLineTotal.toFixed(2)}
                  </span>
                  {showItemStrikethrough && (
                    <span className="text-[11px] sm:text-xs text-stone-400 line-through">
                      S/ {itemGrossListTotal.toFixed(2)}
                    </span>
                  )}
                </div>
              </div>

              {(item.customizations?.pet_inscription?.enabled &&
                item.customizations.pet_inscription.pet_name) ||
              item.customizations?.dedication_note ? (
                <div className="flex flex-wrap items-center gap-1.5">
                  {item.customizations?.pet_inscription?.enabled &&
                    item.customizations.pet_inscription.pet_name && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#F6F8F7] text-[#111816] border border-stone-200 text-[11px] font-medium">
                        <PenTool className="w-2.5 h-2.5 text-[#D99B26]" />
                        <span>
                          Nombre:{" "}
                          <strong className="font-semibold">
                            &ldquo;{item.customizations.pet_inscription.pet_name}&rdquo;
                          </strong>
                        </span>
                      </span>
                    )}
                  {item.customizations?.dedication_note && (
                    <span className="text-[11px] text-stone-500 italic truncate max-w-full">
                      &ldquo;{item.customizations.dedication_note}&rdquo;
                    </span>
                  )}
                </div>
              ) : null}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-stone-100">
                <div className="flex items-center gap-3 text-xs">
                  {canManageCartItem && (
                    <button
                      type="button"
                      onClick={() => removeCartItem(item.id)}
                      className="inline-flex items-center gap-1 text-stone-500 hover:text-rose-600 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Eliminar</span>
                    </button>
                  )}
                  {canManageCartItem && (
                    <button
                      type="button"
                      onClick={() => {
                        if (!isItemFotolienzo && item.generation_job_id) {
                          router.push(
                            `/personalizar/${encodeURIComponent(item.generation_job_id)}`,
                          );
                        } else {
                          router.push(getCartItemEditHref(item));
                        }
                      }}
                      className="inline-flex items-center gap-1 text-stone-500 hover:text-[#111816] transition-colors cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      <span>Editar</span>
                    </button>
                  )}
                </div>

                {canManageCartItem ? (
                  <div className="inline-flex items-center gap-1 rounded-full border border-stone-200 bg-[#F6F8F7] px-1 py-0.5">
                    <button
                      type="button"
                      disabled={item.quantity <= 1}
                      onClick={() =>
                        updateCartQuantity(item.id, item.quantity - 1)
                      }
                      aria-label="Disminuir cantidad"
                      className="w-5 h-5 rounded-full hover:bg-white text-stone-700 disabled:opacity-40 flex items-center justify-center cursor-pointer transition-colors"
                    >
                      <Minus className="w-3 h-3" />
                    </button>
                    <span className="w-5 text-center text-xs font-bold text-[#111816] tabular-nums">
                      {item.quantity}
                    </span>
                    <button
                      type="button"
                      disabled={item.quantity >= CART_MAX_ITEM_QUANTITY}
                      onClick={() =>
                        updateCartQuantity(item.id, item.quantity + 1)
                      }
                      aria-label="Aumentar cantidad"
                      className="w-5 h-5 rounded-full hover:bg-white text-stone-700 disabled:opacity-40 flex items-center justify-center cursor-pointer transition-colors"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                  </div>
                ) : (
                  <span className="text-xs text-stone-500">
                    Cantidad: {item.quantity}
                  </span>
                )}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );

  const totalCombinedSavings = Number(
    (activeCatalogPromoSavings + discountAmount).toFixed(2),
  );
  const isLimaShipping = department.trim().toLowerCase() === "lima";

  const handleBackToPreviewFromCheckout = () => {
    const primary = effectiveItems[0];
    const prodType = primary?.customizations?.product_type;
    if (prodType === "fotolienzo") {
      router.push("/productos/fotolienzo?step=2");
      return;
    }
    if (primary?.generation_job_id) {
      router.push(`/preview/${encodeURIComponent(primary.generation_job_id)}`);
      return;
    }
    router.push("/productos");
  };

  const handleBackFromCheckout = () => {
    const primary = effectiveItems[0];
    const prodType = primary?.customizations?.product_type;
    if (prodType === "fotolienzo") {
      router.push("/productos/fotolienzo?step=2");
      return;
    }
    if (primary?.generation_job_id) {
      router.push(
        `/personalizar/${encodeURIComponent(primary.generation_job_id)}`,
      );
      return;
    }
    const themeSlug = primary?.customizations?.theme_id;
    if (themeSlug && themeSlug !== "custom") {
      router.push(`/producto/${encodeURIComponent(themeSlug)}`);
      return;
    }
    router.push("/productos");
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F2F4F3] text-[#111816]">
      <Header />

      {/* Barra superior blanca con Stepper unificado: ✓ Crear — ✓ Personalizar — ③ Pedido */}
      <div className="w-full bg-white border-b border-stone-200/80">
        <div className="max-w-[1140px] mx-auto px-4 sm:px-6 lg:px-8 py-2.5 sm:py-3">
          <div className="relative flex items-center justify-between gap-3 min-h-[38px]">
            <button
              type="button"
              onClick={handleBackFromCheckout}
              aria-label="Volver al paso anterior"
              className="w-9 h-9 sm:w-10 sm:h-10 rounded-full border border-stone-200 bg-white hover:bg-stone-50 text-stone-700 flex items-center justify-center transition-colors cursor-pointer shrink-0"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <nav
              aria-label="Progreso del pedido"
              className="flex items-center gap-2 sm:gap-4 text-xs sm:text-sm"
            >
              <button
                type="button"
                onClick={handleBackToPreviewFromCheckout}
                className="inline-flex items-center gap-1.5 font-semibold text-primary hover:text-primary-600 transition-colors cursor-pointer"
              >
                <span className="w-5 h-5 sm:w-6 sm:h-6 rounded-full bg-primary text-white flex items-center justify-center">
                  <Check className="w-3 h-3 sm:w-3.5 sm:h-3.5 stroke-[3]" />
                </span>
                <span>Crear</span>
              </button>

              <span className="w-5 sm:w-12 h-px bg-stone-200" aria-hidden="true" />

              <button
                type="button"
                onClick={handleBackFromCheckout}
                className="inline-flex items-center gap-1.5 font-semibold text-primary hover:text-primary-600 transition-colors cursor-pointer"
              >
                <span className="w-5 h-5 sm:w-6 sm:h-6 rounded-full bg-primary text-white flex items-center justify-center">
                  <Check className="w-3 h-3 sm:w-3.5 sm:h-3.5 stroke-[3]" />
                </span>
                <span>Personalizar</span>
              </button>

              <span className="w-5 sm:w-12 h-px bg-stone-200" aria-hidden="true" />

              <span className="inline-flex items-center gap-1.5 font-bold text-[#111816]">
                <span className="w-5 h-5 sm:w-6 sm:h-6 rounded-full bg-[#111816] text-white text-[11px] sm:text-xs font-bold flex items-center justify-center">
                  3
                </span>
                <span>Pedido</span>
              </span>
            </nav>

            <div className="hidden md:flex items-center justify-end shrink-0 min-w-[140px]">
              {currentUser ? (
                <div className="flex items-center gap-2 text-xs text-stone-600 min-w-0">
                  <span className="truncate max-w-[130px] font-medium text-[#111816]">
                    {currentUser.name || currentUser.email}
                  </span>
                  <button
                    type="button"
                    onClick={handleSwitchAccount}
                    className="text-stone-500 hover:text-[#111816] underline shrink-0 cursor-pointer"
                  >
                    Cambiar
                  </button>
                </div>
              ) : !isLoadingUser ? (
                <button
                  type="button"
                  onClick={handleOptionalSignIn}
                  className="text-xs text-primary hover:underline font-semibold cursor-pointer whitespace-nowrap"
                >
                  Iniciar sesión
                </button>
              ) : null}
            </div>
          </div>
        </div>
      </div>

      <main className="flex-1 max-w-[1140px] mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-7 w-full">
        {!isDraftReady ? (
          <div className="min-h-[50vh] flex items-center justify-center text-xs text-stone-500">
            <Loader2 className="w-4 h-4 animate-spin mr-2 text-primary" />
            <span>Cargando tu pedido...</span>
          </div>
        ) : isCartEmpty ? (
          <div className="max-w-md mx-auto my-12 bg-white border border-stone-200/80 rounded-2xl p-8 text-center shadow-[0_2px_12px_-6px_rgba(17,24,22,0.08)] space-y-5">
            <span className="w-14 h-14 rounded-full bg-[#F2F4F3] text-[#111816] flex items-center justify-center mx-auto">
              <ShoppingBag className="w-6 h-6" />
            </span>
            <div className="space-y-1.5">
              <h1 className="font-serif text-2xl font-bold text-[#111816]">
                Tu carrito está vacío
              </h1>
              <p className="text-sm text-stone-500 leading-relaxed">
                Sube una foto de tu mascota o explora nuestros estilos para crear tu vista previa gratuita.
              </p>
            </div>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 pt-1">
              <Link
                href="/productos"
                className="w-full sm:w-auto px-6 py-3 rounded-full bg-[#111816] hover:bg-primary text-white text-sm font-semibold transition-colors"
              >
                Explorar cuadros
              </Link>
              <Link
                href="/"
                className="w-full sm:w-auto px-6 py-3 rounded-full border border-stone-300 bg-white hover:bg-stone-50 text-[#111816] text-sm font-semibold transition-colors"
              >
                Subir foto en inicio
              </Link>
            </div>
          </div>
        ) : (
          /* ===================================================================== */
          /* CHECKOUT LIMPIO EN 2 COLUMNAS (60/40): CARRITO + DELIVERY + CULQI     */
          /* ===================================================================== */
          <form
            noValidate
            onSubmit={handleSubmit(onValidOrderSubmit, onInvalidOrderSubmit)}
            className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.42fr)_minmax(0,1fr)] gap-6 lg:gap-8 items-start"
          >
            {/* Columna Izquierda (~60%): Tu Carrito + Datos de entrega + Pago */}
            <div className="space-y-4 sm:space-y-5 min-w-0">
              {/* Acceso rápido de cuenta en móvil */}
              {!isLoadingUser && !currentUser && (
                <div className="md:hidden flex items-center justify-between gap-2 bg-white border border-stone-200/80 rounded-2xl px-4 py-2.5 text-xs">
                  <span className="text-stone-600">Compra rápida como invitado</span>
                  <button
                    type="button"
                    onClick={handleOptionalSignIn}
                    className="text-primary font-semibold underline underline-offset-2 cursor-pointer"
                  >
                    Iniciar sesión
                  </button>
                </div>
              )}

              {error && (
                <div className="p-3.5 rounded-2xl bg-red-50 border border-red-200 text-red-800 text-xs flex items-center gap-2.5">
                  <AlertCircle className="w-4 h-4 flex-shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              {/* RETRY NOTICE BANNER */}
              {isRetryNotice && (
                <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-amber-950 text-xs flex items-center gap-2.5">
                  <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                  <div>
                    <p className="font-bold text-[#111816]">
                      Tus datos siguen intactos para reintentar el pago
                    </p>
                    <p className="text-stone-700 mt-0.5">
                      Verifica tu información o elige otra tarjeta / Yape al pulsar el botón de pago.
                    </p>
                  </div>
                </div>
              )}

              {/* RESTORED NOTICE BANNER */}
              {isRestoredNotice && currentUser && (
                <div className="p-3.5 rounded-2xl bg-[#ECF7F2] border border-primary/25 text-primary-600 text-xs flex items-center gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-primary shrink-0" />
                  <span>
                    <strong>Sesión iniciada.</strong> Tus datos fueron restaurados para finalizar tu pedido.
                  </span>
                </div>
              )}

              {/* BLOQUE A: TU CARRITO COLAPSABLE (MOBILE-FIRST SIN SOLAPAMIENTOS NI SCROLL EXCESIVO) */}
              <div className="bg-white border border-stone-200/80 rounded-xl shadow-[0_1px_6px_-3px_rgba(17,24,22,0.06)] overflow-hidden">
                <div className="px-4 py-3.5 sm:px-5 sm:py-4 space-y-3">
                  {/* Fila 1: Título + badge + botón expandir/contraer siempre alineados */}
                  <button
                    type="button"
                    onClick={() => setIsCartItemsOpen((prev) => !prev)}
                    aria-expanded={isCartItemsOpen}
                    className="w-full flex items-center justify-between gap-2 text-left cursor-pointer group"
                  >
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 min-w-0">
                      <h1 className="font-sans text-[15px] sm:text-[17px] font-bold text-[#111816] whitespace-nowrap">
                        Tu carrito ({totalItemCount})
                      </h1>
                      {isMultiItemCart && (
                        <span className="px-2 py-0.5 rounded-full text-[10.5px] sm:text-[11px] font-semibold bg-primary/10 text-primary whitespace-nowrap">
                          Envío único
                          <span className="hidden sm:inline"> consolidado</span>
                        </span>
                      )}
                    </div>

                    <span className="inline-flex items-center gap-1 rounded-full bg-stone-100 group-hover:bg-stone-200/80 px-2.5 py-1 text-[11px] font-semibold text-stone-700 transition-colors shrink-0">
                      <span>{isCartItemsOpen ? "Ocultar" : "Ver detalle"}</span>
                      <ChevronDown
                        className={`w-3.5 h-3.5 transition-transform duration-200 ${
                          isCartItemsOpen ? "rotate-180" : ""
                        }`}
                      />
                    </span>
                  </button>

                  {/* Fila 2: Miniaturas limpias a la izquierda + Compartir carrito a la derecha */}
                  <div className="flex items-center justify-between gap-3 pt-0.5">
                    <button
                      type="button"
                      onClick={() => setIsCartItemsOpen((prev) => !prev)}
                      className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer"
                    >
                      <div className="flex items-center -space-x-2 shrink-0">
                        {effectiveItems.slice(0, 4).map((item, i) => (
                          <img
                            key={item.id || i}
                            src={item.generated_art_url}
                            alt={getCartItemDisplayTitle(item)}
                            className="w-9 h-10 rounded-md object-cover border-2 border-white shadow-xs bg-[#F4F5F4]"
                          />
                        ))}
                        {effectiveItems.length > 4 && (
                          <span className="w-9 h-10 rounded-md bg-[#F4F5F4] border-2 border-white shadow-xs flex items-center justify-center text-[11px] font-bold text-[#111816]">
                            +{effectiveItems.length - 4}
                          </span>
                        )}
                      </div>
                      <span className="hidden sm:inline text-xs text-stone-500 truncate">
                        {isCartItemsOpen
                          ? "Edita medidas, marcos o cantidades"
                          : "Toca para ver, editar o ajustar cantidades"}
                      </span>
                    </button>

                    {recoveryCartId && (
                      <button
                        type="button"
                        onClick={() => void handleCopyShareableCartUrl()}
                        className="inline-flex items-center gap-1.5 rounded-full border border-stone-200/90 bg-white hover:bg-stone-50 px-3 py-1.5 text-[11.5px] sm:text-xs font-semibold text-[#111816] transition-colors cursor-pointer shrink-0 whitespace-nowrap"
                      >
                        {copiedCartLink ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-primary" />
                            <span className="text-primary">Enlace copiado</span>
                          </>
                        ) : (
                          <>
                            <Share2 className="w-3.5 h-3.5 text-stone-500" />
                            <span>Compartir carrito</span>
                          </>
                        )}
                      </button>
                    )}
                  </div>
                </div>

                {isCartItemsOpen && (
                  <div className="px-3 pb-3 sm:px-4 sm:pb-4 pt-3 border-t border-stone-100 bg-[#FAFBF9]">
                    {renderCartItemsList()}
                  </div>
                )}
              </div>

              {/* BLOQUE B: DATOS DE CONTACTO Y ENTREGA */}
              <div className="bg-white border border-stone-200/80 rounded-xl p-4 sm:p-5 shadow-[0_1px_6px_-3px_rgba(17,24,22,0.06)] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-stone-100">
                  <div className="flex items-center gap-2">
                    <MapPin className="w-4 h-4 text-primary" />
                    <h2 className="font-sans text-[15px] font-bold text-[#111816]">
                      Datos de entrega
                    </h2>
                  </div>
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#F2F8F5] text-primary text-[11px] font-semibold">
                    <Truck className="w-3.5 h-3.5" />
                    <span>
                      {isLimaShipping
                        ? "Lima · Delivery Gratis (3–5 días)"
                        : `Provincias · S/ ${shippingCost.toFixed(2)} (5–7 días)`}
                    </span>
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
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
                  <div className="sm:col-span-2 pt-2 border-t border-stone-100">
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
                        className="text-xs font-semibold text-primary hover:underline cursor-pointer"
                      >
                        + Agregar referencia de entrega (opcional)
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* BLOQUE C: MÉTODO DE PAGO (CULQI / CORTESÍA) */}
              <div className="bg-white border border-stone-200/80 rounded-xl p-4 sm:p-5 shadow-[0_1px_6px_-3px_rgba(17,24,22,0.06)] space-y-3">
                <div className="flex items-center justify-between pb-2.5 border-b border-stone-100">
                  <div className="flex items-center gap-2">
                    <CreditCard className="w-4 h-4 text-primary" />
                    <h2 className="font-sans text-[15px] font-bold text-[#111816]">
                      {isCourtesyOrder ? "Pedido sin costo" : "Método de pago"}
                    </h2>
                  </div>
                  <span className="text-xs font-bold text-primary tabular-nums">
                    S/ {totalAmount.toFixed(2)}
                  </span>
                </div>

                {isCourtesyOrder ? (
                  <div className="p-4 rounded-2xl bg-[#ECF7F2] border border-primary/25 flex items-start gap-3 text-xs">
                    <CheckCircle2 className="w-5 h-5 text-primary shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <p className="font-bold text-primary-600 text-sm">
                        Tu cupón {effectiveAppliedCoupon?.code} cubre el 100% de esta
                        orden
                      </p>
                      <p className="text-primary-600/90 leading-relaxed">
                        El total a pagar es <strong>S/ 0.00</strong>. No
                        necesitas realizar ningún cobro en línea; tu orden se
                        verificará automáticamente al confirmar.
                      </p>
                    </div>
                  </div>
                ) : (
                  <OnlinePaymentSection
                    providers={availableProviders}
                    selectedProviderId={selectedProviderId}
                    onSelectProvider={setSelectedProviderId}
                    isLoading={isLoadingProviders}
                    totalAmount={totalAmount}
                    currency={activeCurrency}
                  />
                )}
              </div>
            </div>

            {/* Columna Derecha (~40%): Resumen del pedido estilo Frame & Tail */}
            <div className="space-y-3 lg:sticky lg:top-20 min-w-0">
              <div className="space-y-2.5">
                <h2 className="font-sans text-[15px] sm:text-base font-bold text-[#111816]">
                  Resumen del pedido
                </h2>

                <div className="bg-white border border-stone-200/80 rounded-xl p-4 sm:p-5 shadow-[0_1px_8px_-3px_rgba(17,24,22,0.08)] space-y-3.5">
                  {/* Franja de ahorro estilo Frame & Tail */}
                  {totalCombinedSavings > 0 && (
                    <div className="rounded-xl bg-[#ECF7F2] border border-primary/20 px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="px-2 py-0.5 rounded bg-primary-600 text-white text-[10px] font-bold uppercase tracking-wider shrink-0">
                          Ahorro
                        </span>
                        <span className="font-semibold text-primary-600 truncate">
                          Estás ahorrando S/ {totalCombinedSavings.toFixed(2)}
                        </span>
                      </div>
                      <span className="font-bold text-primary shrink-0">
                        {effectiveAppliedCoupon?.code || "PROMO"} ✓
                      </span>
                    </div>
                  )}

                  {/* Desglose financiero limpio */}
                  <div className="space-y-2.5 text-sm">
                    <div className="flex justify-between text-stone-600">
                      <span>
                        {activeCatalogPromoSavings > 0
                          ? isMultiItemCart
                            ? `Subtotal (${totalItemCount})`
                            : "Subtotal"
                          : isMultiItemCart
                            ? `Subtotal (${totalItemCount})`
                            : "Subtotal"}
                      </span>
                      <span className="font-medium text-[#111816] tabular-nums">
                        S/ {grossListSubtotal.toFixed(2)}
                      </span>
                    </div>

                    {activeCatalogPromoSavings > 0 && (
                      <div className="flex justify-between text-[13px] font-semibold text-primary">
                        <span className="truncate pr-2">
                          {activePromoSummaryLabel}
                        </span>
                        <span className="shrink-0 tabular-nums">
                          - S/ {activeCatalogPromoSavings.toFixed(2)}
                        </span>
                      </div>
                    )}

                    {effectiveAppliedCoupon && discountAmount > 0 && (
                      <div className="flex justify-between text-[13px] font-semibold text-primary">
                        <span>
                          Cupón{" "}
                          <span className="font-mono">
                            {effectiveAppliedCoupon.code}
                          </span>
                        </span>
                        <span className="tabular-nums">
                          - S/ {discountAmount.toFixed(2)}
                        </span>
                      </div>
                    )}

                    <div className="flex justify-between items-baseline text-stone-600">
                      <span className="text-[13px]">
                        Entrega ({department || "Lima"})
                      </span>
                      <span
                        className={`text-[13px] font-semibold shrink-0 ml-2 tabular-nums ${
                          shippingCost === 0 ? "text-primary" : "text-[#111816]"
                        }`}
                      >
                        {shippingCost === 0
                          ? "Gratis"
                          : `S/ ${shippingCost.toFixed(2)}`}
                      </span>
                    </div>

                    <div className="pt-1.5">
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

                    {/* Total destacado */}
                    <div className="flex items-baseline justify-between pt-3.5 mt-1 border-t border-stone-200/80">
                      <div>
                        <span className="text-base font-bold text-[#111816] block">
                          Total
                        </span>
                        <span className="text-[11px] text-stone-500">
                          {isCourtesyOrder
                            ? "Cubierto 100% por cupón"
                            : "Pago único · sin cobros contraentrega"}
                        </span>
                      </div>
                      <span className="text-2xl font-extrabold text-[#111816] tabular-nums">
                        S/ {totalAmount.toFixed(2)}
                      </span>
                    </div>
                  </div>

                  {couponRemovedNotice && (
                    <div
                      role="status"
                      className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-start gap-2"
                    >
                      <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                      <span>{couponRemovedNotice}</span>
                    </div>
                  )}

                  {error && (
                    <div
                      id="checkout-submit-error"
                      role="alert"
                      className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs flex items-start gap-2"
                    >
                      <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                      <span>{error}</span>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={
                      isSubmitting ||
                      (!isCourtesyOrder &&
                        !isLoadingProviders &&
                        availableProviders.length === 0)
                    }
                    className="w-full h-[54px] px-6 rounded-full bg-[#111816] hover:bg-primary disabled:opacity-60 text-white text-[15px] font-semibold flex items-center justify-center gap-2.5 shadow-[0_10px_24px_-10px_rgba(17,24,22,0.45)] transition-all active:scale-[0.98] cursor-pointer tabular-nums"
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
                            ? "Confirmar pedido (S/ 0.00)"
                            : `Continuar con el pago · ${formatMoney(totalAmount, activeCurrency)}`}
                        </span>
                        <Lock className="w-4 h-4 opacity-85" />
                      </>
                    )}
                  </button>

                  <div className="space-y-2.5 pt-0.5">
                    <div className="flex items-center justify-center gap-1.5 text-[11px] text-stone-500 text-center">
                      <ShieldCheck className="w-3.5 h-3.5 text-primary flex-shrink-0" />
                      <span>
                        Pago seguro vía Culqi · Seguimiento en vivo por correo
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center justify-center gap-1.5">
                      <PaymentBrandBadge brand="visa" size="sm" />
                      <PaymentBrandBadge brand="mastercard" size="sm" />
                      <PaymentBrandBadge brand="amex" size="sm" />
                      <PaymentBrandBadge brand="diners" size="sm" />
                      <PaymentBrandBadge brand="yape" size="sm" />
                    </div>
                  </div>

                  <WhatsappAssistButton
                  variant="compact"
                  className="w-full justify-center"
                  whatsappPhone={supportWhatsapp}
                  onAssistClick={() => {
                    // Respaldar inmediatamente el carrito completo + dirección + GPS como "Pidió por WhatsApp" sin borrar el carrito local
                    sendLeadActivityBeacon(
                      buildCheckoutLeadPayload("whatsapp_checkout"),
                    );
                  }}
                  context={{
                    stage: "checkout",
                    productType:
                      effectiveItems[0]?.customizations?.product_type ===
                        "fotolienzo" ||
                      effectiveItems[0]?.customizations?.product_type ===
                        "cuadros_duo" ||
                      effectiveItems[0]?.customizations?.product_type ===
                        "retrato_lapiz"
                        ? effectiveItems[0].customizations.product_type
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
                    itemsSummary: effectiveItems.map((it) => ({
                      title: getCartItemDisplayTitle(it),
                      sizeLabel:
                        it.customizations?.cm_dimensions ||
                        it.customizations?.size_label ||
                        null,
                      frameName:
                        it.customizations?.frame_name || "Bastidor 3D",
                      quantity: it.quantity,
                      petName:
                        it.customizations?.pet_inscription?.enabled &&
                        it.customizations?.pet_inscription?.pet_name
                          ? it.customizations.pet_inscription.pet_name
                          : null,
                    })),
                    promoBadge: catalogDiscountLabel || null,
                    couponCode: effectiveAppliedCoupon?.code || null,
                    paymentMethod: isCourtesyOrder
                      ? "courtesy"
                      : "whatsapp_direct",
                    customerName: customerNameField.trim() || null,
                    shippingLocation: [
                      address.trim(),
                      district.trim(),
                      department.trim(),
                    ]
                      .filter(Boolean)
                      .join(", "),
                    pricePen: totalAmount,
                    cartRecoveryId: recoveryCartId,
                    jobId: effectiveItems[0]?.generation_job_id || null,
                    previewUrl:
                      !effectiveItems[0]?.generation_job_id
                        ? effectiveItems[0]?.generated_art_url || null
                        : null,
                  }}
                />
                </div>
              </div>
            </div>
          </form>
        )}
      </main>

      {/* Overlay bloqueante a pantalla completa durante el cobro en servidor */}
      {isPaymentBlockingOverlay &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-busy="true"
            aria-live="assertive"
            className="fixed inset-0 z-[9999] bg-stone-950/60 backdrop-blur-xs flex items-center justify-center p-4"
          >
            <div className="w-full max-w-sm rounded-3xl bg-white border border-cream-200 shadow-2xl p-6 sm:p-7 text-center space-y-4">
              <div className="w-14 h-14 rounded-2xl bg-primary/10 text-primary flex items-center justify-center mx-auto relative">
                <Loader2 className="w-7 h-7 animate-spin" />
              </div>

              <div className="space-y-1.5">
                <h2 className="font-serif text-xl font-semibold text-stone-900">
                  {paymentStepLabel || "Procesando tu pago seguro..."}
                </h2>
                <p className="text-xs sm:text-sm text-stone-600 leading-relaxed">
                  Por favor <strong>no cierres ni recargues</strong> esta
                  ventana. Esto tomará solo unos segundos.
                </p>
              </div>

              <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-cream-50 border border-cream-200 text-[11px] font-medium text-stone-700">
                <Lock className="w-3.5 h-3.5 text-primary" />
                <span>
                  {isCourtesyOrder
                    ? "Validando pedido de cortesía"
                    : `Pago protegido · ${formatMoney(totalAmount, activeCurrency)}`}
                </span>
              </div>
            </div>
          </div>,
          document.body,
        )}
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