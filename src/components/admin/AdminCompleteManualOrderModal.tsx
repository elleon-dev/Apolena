"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useFieldArray, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  AlertCircle,
  CheckCircle2,
  CreditCard,
  ExternalLink,
  Loader2,
  MapPin,
  MessageCircle,
  Minus,
  Plus,
  Receipt,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import {
  FormInput,
  FormSelect,
  FormTextarea,
} from "@/components/ui/FormFields";
import type {
  LeadJourneyItem,
  LeadRawCartItemSnapshot,
} from "@/app/api/admin/abandoned-carts/route";
import { applyPricingDiscountToSizes } from "@/lib/pricing-discounts";

const PERU_DEPARTMENTS = [
  "Lima",
  "Callao",
  "Arequipa",
  "Cusco",
  "La Libertad",
  "Piura",
  "Lambayeque",
  "Junín",
  "Áncash",
  "Ica",
  "Loreto",
  "Cajamarca",
  "Puno",
  "Tacna",
  "San Martín",
  "Huánuco",
  "Ayacucho",
  "Ucayali",
  "Moquegua",
  "Amazonas",
  "Apurímac",
  "Huancavelica",
  "Madre de Dios",
  "Pasco",
  "Tumbes",
];

const manualPaymentPartSchema = z.object({
  method: z.enum(["yape", "plin", "bank_transfer"]).default("yape"),
  amount: z
    .string()
    .trim()
    .refine((val) => {
      const n = Number(val.replace(",", "."));
      return Number.isFinite(n) && n > 0;
    }, "Ingresa un monto mayor a 0."),
  operationNumber: z
    .string()
    .trim()
    .min(2, "Ingresa el N° de operación o código de verificación.")
    .max(100),
  proofDataUrl: z.string().nullable().optional().default(null),
  proofFileName: z.string().nullable().optional().default(null),
  notes: z.string().trim().max(300).optional().default(""),
});

const manualOrderSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "Ingresa el nombre completo del cliente."),
    phone: z
      .string()
      .trim()
      .min(7, "Ingresa el WhatsApp o celular del cliente."),
    email: z
      .string()
      .trim()
      .email("Ingresa un correo electrónico válido para enviarle su seguimiento."),
    docType: z.enum(["DNI", "CE", "RUC"]).default("DNI"),
    docNumber: z.string().trim().max(30).optional().default(""),
    department: z.string().trim().min(2, "Selecciona el departamento."),
    province: z.string().trim().max(80).optional().default("Lima"),
    district: z
      .string()
      .trim()
      .min(2, "Ingresa el distrito o ciudad de entrega."),
    address: z
      .string()
      .trim()
      .min(4, "Ingresa la dirección exacta de entrega."),
    reference: z.string().trim().max(260).optional().default(""),
    invoiceType: z.enum(["boleta", "factura"]).default("boleta"),
    rucNumber: z.string().trim().max(20).optional().default(""),
    legalName: z.string().trim().max(160).optional().default(""),
    taxAddress: z.string().trim().max(260).optional().default(""),
    couponCode: z.string().trim().max(60).optional().default(""),
    payments: z
      .array(manualPaymentPartSchema)
      .min(1, "Registra al menos un pago recibido.")
      .max(10, "Máximo 10 partes de pago por orden."),
    orderNotes: z.string().trim().max(500).optional().default(""),
  })
  .superRefine((vals, ctx) => {
    if (vals.invoiceType === "factura") {
      if (!/^\d{11}$/.test(vals.rucNumber.trim())) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["rucNumber"],
          message: "Ingresa un RUC válido de 11 dígitos para factura.",
        });
      }
      if (vals.legalName.trim().length < 2) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["legalName"],
          message: "Ingresa la razón social para emitir factura.",
        });
      }
    }
  });

type ManualOrderFormValues = z.infer<typeof manualOrderSchema>;

interface CatalogSizeOption {
  id: string;
  label: string;
  cmDimensions: string;
  pricePen: number;
  originalPricePen?: number;
  promoDiscountPen?: number;
  promoCampaignLabel?: string | null;
  allowCouponStacking?: boolean;
}

interface CatalogFrameOption {
  id: string;
  name: string;
  priceModifierPen: number;
}

interface CatalogProductSnapshot {
  id: string;
  slug: string;
  product_type: string;
  sizes: CatalogSizeOption[];
  frames: CatalogFrameOption[];
}

interface LiveQuotePreview {
  subtotalPen: number;
  couponDiscountPen: number;
  appliedCouponCode: string | null;
  couponWarning: string | null;
  shippingCostPen: number;
  totalPen: number;
  isCourtesyOrder: boolean;
}

export interface AdminCompleteManualOrderModalProps {
  lead: LeadJourneyItem | null;
  onClose: () => void;
  onOrderCreated: (orderCode: string) => void;
  onOpenOrder?: (orderCode: string) => void;
}

async function compressVoucherToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("No se pudo leer el archivo."));
    reader.onload = () => {
      const img = new window.Image();
      img.onerror = () =>
        reject(new Error("El archivo no es una imagen válida."));
      img.onload = () => {
        const maxSide = 1400;
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(String(reader.result || ""));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL("image/jpeg", 0.85));
      };
      img.src = String(reader.result || "");
    };
    reader.readAsDataURL(file);
  });
}

function buildConfirmationWhatsappUrl(params: {
  phone: string;
  name: string;
  orderCode: string;
  totalPen: number;
  paidAmountPen: number;
  remainingAmountPen: number;
}): string | null {
  const digits = params.phone.replace(/\D/g, "");
  if (digits.length < 9) return null;
  const full =
    digits.length === 9 && digits.startsWith("9") ? `51${digits}` : digits;
  const firstName = params.name.trim().split(/\s+/)[0] || "";
  const paymentLine =
    params.remainingAmountPen > 0.05
      ? `Registramos tu abono de *S/ ${params.paidAmountPen.toFixed(2)}* (saldo pendiente: S/ ${params.remainingAmountPen.toFixed(2)}) para tu pedido *${params.orderCode}*.`
      : `Tu pedido *${params.orderCode}* por *S/ ${params.totalPen.toFixed(2)}* ya está 100% confirmado en Apolena Studio.`;
  const msg = [
    `¡Pago recibido${firstName ? `, ${firstName}` : ""}! 🎉`,
    paymentLine,
    "",
    `Puedes seguir el avance en vivo aquí:`,
    `https://www.apolena.shop/track/${encodeURIComponent(params.orderCode)}`,
    "",
    `También enviamos la confirmación a tu correo. ¡Gracias por confiar en Apolena! 🐾`,
  ].join("\n");
  return `https://wa.me/${full}?text=${encodeURIComponent(msg)}`;
}

function parsePenInput(raw: string | undefined): number {
  if (!raw) return 0;
  const n = Number(String(raw).replace(",", "."));
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : 0;
}

export function AdminCompleteManualOrderModal({
  lead,
  onClose,
  onOrderCreated,
  onOpenOrder,
}: AdminCompleteManualOrderModalProps) {
  const [items, setItems] = useState<LeadRawCartItemSnapshot[]>([]);
  const [catalogProducts, setCatalogProducts] = useState<
    CatalogProductSnapshot[]
  >([]);
  const [selectedPreviewSizeId, setSelectedPreviewSizeId] =
    useState<string>("");
  const [selectedPreviewFrameId, setSelectedPreviewFrameId] =
    useState<string>("");
  const [previewPetName, setPreviewPetName] = useState<string>("");
  const [quote, setQuote] = useState<LiveQuotePreview | null>(null);
  const [isQuoting, setIsQuoting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [createdOrderResult, setCreatedOrderResult] = useState<{
    orderCode: string;
    trackingId: string;
    totalAmount: number;
    paidAmount: number;
    remainingAmount: number;
    paymentsCount: number;
    phone: string;
    name: string;
  } | null>(null);

  const hasAutoFilledAmountRef = useRef(false);
  const shippingDraft = lead?.shippingDraft || null;

  const {
    control,
    register,
    handleSubmit,
    watch,
    setValue,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ManualOrderFormValues>({
    resolver: zodResolver(manualOrderSchema) as any,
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
      invoiceType: "boleta",
      rucNumber: "",
      legalName: "",
      taxAddress: "",
      couponCode: "",
      payments: [
        {
          method: "yape",
          amount: "",
          operationNumber: "",
          proofDataUrl: null,
          proofFileName: null,
          notes: "",
        },
      ],
      orderNotes: "",
    },
  });

  const {
    fields: paymentFields,
    append: appendPayment,
    remove: removePayment,
  } = useFieldArray({
    control,
    name: "payments",
  });

  const watchedDepartment = watch("department");
  const watchedInvoiceType = watch("invoiceType");
  const watchedCouponCode = watch("couponCode");
  const watchedPayments = watch("payments") || [];

  const totalEnteredPaymentsPen = useMemo(() => {
    const sum = watchedPayments.reduce(
      (acc, p) => acc + parsePenInput(p?.amount),
      0,
    );
    return Math.round(sum * 100) / 100;
  }, [watchedPayments]);

  const remainingBalancePen = useMemo(() => {
    if (!quote) return 0;
    return Math.round((quote.totalPen - totalEnteredPaymentsPen) * 100) / 100;
  }, [quote, totalEnteredPaymentsPen]);

  // Cargar catálogo real de productos (necesario si el lead solo generó vista previa)
  useEffect(() => {
    if (!lead) return;
    let active = true;
    fetch("/api/products", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (!active || !Array.isArray(json?.products)) return;
        const parsed: CatalogProductSnapshot[] = json.products.map((p: any) => {
          const cfg = p.customization_config || {};
          const rawSizes = Array.isArray(cfg.sizes)
            ? cfg.sizes.filter((s: any) => s.isAvailable !== false)
            : [];
          const resolvedSizes = applyPricingDiscountToSizes(
            rawSizes,
            cfg.pricingDiscount,
          ).map((s: any) => ({
            id: String(s.id),
            label: String(s.label || s.cmDimensions),
            cmDimensions: String(s.cmDimensions || s.label),
            pricePen: Number(s.pricePen || 0),
            originalPricePen: Number(s.originalPricePen || s.pricePen || 0),
            promoDiscountPen: Number(s.promoDiscountPen || 0),
            promoCampaignLabel: s.promoCampaignLabel || null,
            allowCouponStacking: s.allowCouponStacking !== false,
          }));
          const rawFrames = Array.isArray(cfg.frames)
            ? cfg.frames.filter((f: any) => f.isAvailable !== false)
            : [];
          const frames: CatalogFrameOption[] = rawFrames.map((f: any) => ({
            id: String(f.id),
            name: String(f.name || f.label || f.id),
            priceModifierPen: Number(
              f.priceModifierPen ?? f.extraPricePen ?? f.extraPrice ?? 0,
            ),
          }));
          return {
            id: String(p.id),
            slug: String(p.slug),
            product_type: String(p.product_type || "cuadros_personalizados"),
            sizes: resolvedSizes,
            frames,
          };
        });
        setCatalogProducts(parsed);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [lead]);

  // Inicializar formulario e ítems cuando cambia el lead seleccionado
  useEffect(() => {
    if (!lead) return;
    hasAutoFilledAmountRef.current = false;
    setCreatedOrderResult(null);
    setSubmitError(null);
    setPreviewPetName(lead.petName || "");

    const sd = (lead.shippingDraft || {}) as Record<string, any>;
    const initialEmail = lead.isPlaceholderEmail
      ? typeof sd.email === "string" &&
        !sd.email.endsWith("@pendiente.apolena.shop")
        ? sd.email
        : ""
      : lead.email;

    reset({
      name: String(sd.name || lead.name || ""),
      phone: String(sd.phone || lead.phone || ""),
      email: initialEmail,
      docType:
        sd.docType === "CE" || sd.docType === "RUC" ? sd.docType : "DNI",
      docNumber: String(sd.docNumber || ""),
      department: String(sd.department || "Lima"),
      province: String(sd.province || sd.department || "Lima"),
      district: String(sd.district || ""),
      address: String(sd.address || ""),
      reference: String(sd.reference || ""),
      invoiceType: sd.invoiceType === "factura" ? "factura" : "boleta",
      rucNumber: String(sd.rucNumber || ""),
      legalName: String(sd.legalName || ""),
      taxAddress: String(sd.taxAddress || ""),
      couponCode: String(lead.couponCode || ""),
      payments: [
        {
          method: "yape",
          amount:
            lead.estimatedTotalPen > 0
              ? lead.estimatedTotalPen.toFixed(2)
              : "",
          operationNumber: "",
          proofDataUrl: null,
          proofFileName: null,
          notes: "",
        },
      ],
      orderNotes: String(sd.notes || ""),
    });

    setItems(Array.isArray(lead.cartItems) ? lead.cartItems : []);
  }, [lead, reset]);

  const targetCatalogProduct = useMemo(() => {
    if (!lead || catalogProducts.length === 0) return null;
    const wantedType =
      lead.productType === "mixto" ? "cuadros_personalizados" : lead.productType;
    return (
      catalogProducts.find((p) => p.product_type === wantedType) ||
      catalogProducts.find((p) => p.slug === "cuadros-personalizados") ||
      catalogProducts[0] ||
      null
    );
  }, [lead, catalogProducts]);

  useEffect(() => {
    if (!lead || items.length > 0 || !targetCatalogProduct) return;
    if (!selectedPreviewSizeId && targetCatalogProduct.sizes[0]) {
      setSelectedPreviewSizeId(targetCatalogProduct.sizes[0].id);
    }
    if (!selectedPreviewFrameId && targetCatalogProduct.frames[0]) {
      setSelectedPreviewFrameId(targetCatalogProduct.frames[0].id);
    }
  }, [
    lead,
    items.length,
    targetCatalogProduct,
    selectedPreviewSizeId,
    selectedPreviewFrameId,
  ]);

  const handleBuildItemFromPreview = () => {
    if (!lead || !targetCatalogProduct) return;
    const chosenSize =
      targetCatalogProduct.sizes.find((s) => s.id === selectedPreviewSizeId) ||
      targetCatalogProduct.sizes[0];
    const chosenFrame =
      targetCatalogProduct.frames.find((f) => f.id === selectedPreviewFrameId) ||
      targetCatalogProduct.frames[0];
    if (!chosenSize) return;

    const artUrl = lead.latestJob?.outputImageUrl || lead.previewImageUrl || "";
    if (!artUrl) return;

    const unitPrice = Number(
      (chosenSize.pricePen + (chosenFrame?.priceModifierPen || 0)).toFixed(2),
    );
    const cleanPet = previewPetName.trim();

    const newItem: LeadRawCartItemSnapshot = {
      id: `admin-built-${Date.now()}`,
      product_id: targetCatalogProduct.id,
      generation_job_id: lead.latestJob?.id || null,
      selected_variant_id: lead.latestJob?.selectedVariantId || "variant-1",
      pet_photo_url: lead.latestJob?.petImageUrl || null,
      generated_art_url: artUrl,
      quantity: 1,
      unit_price: unitPrice,
      customizations: {
        product_type: targetCatalogProduct.product_type,
        theme_id: lead.latestJob?.templateId || null,
        theme_name: lead.styleName,
        size_id: chosenSize.id,
        size_label: chosenSize.label,
        cm_dimensions: chosenSize.cmDimensions,
        frame_id: chosenFrame?.id || "canvas-bastidor",
        frame_name: chosenFrame?.name || "Lienzo en bastidor 3D",
        frame_price_pen: chosenFrame?.priceModifierPen || 0,
        original_size_price_pen: chosenSize.originalPricePen || chosenSize.pricePen,
        catalog_discount_pen: chosenSize.promoDiscountPen || 0,
        catalog_discount_label: chosenSize.promoCampaignLabel || null,
        allow_coupon_stacking: chosenSize.allowCouponStacking !== false,
        ...(cleanPet
          ? {
              pet_inscription: {
                enabled: true,
                pet_name: cleanPet,
                color:
                  targetCatalogProduct.product_type === "retrato_lapiz"
                    ? "dark"
                    : "white",
              },
            }
          : {}),
      },
    };
    hasAutoFilledAmountRef.current = false;
    setItems([newItem]);
  };

  // Cotización autoritativa en vivo contra /api/payments/quote
  useEffect(() => {
    if (!lead || items.length === 0) {
      setQuote(null);
      return;
    }
    let cancelled = false;
    setIsQuoting(true);
    const timer = window.setTimeout(() => {
      fetch("/api/payments/quote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          currency: "PEN",
          coupon_code: watchedCouponCode?.trim() || null,
          shipping: {
            department: watchedDepartment || "Lima",
          },
          items: items.map((it) => ({
            product_id: it.product_id || null,
            quantity: it.quantity,
            customizations: it.customizations,
          })),
        }),
      })
        .then(async (r) => {
          const json = await r.json().catch(() => null);
          return { ok: r.ok, json };
        })
        .then(({ ok, json }) => {
          if (cancelled || !json) return;
          if (!ok) {
            setQuote((prev) =>
              prev
                ? {
                    ...prev,
                    appliedCouponCode: null,
                    couponDiscountPen: 0,
                    couponWarning:
                      json?.error ||
                      "El cupón no pudo aplicarse con los ítems actuales.",
                  }
                : null,
            );
            return;
          }
          const nextTotal = Number(json.totalPen || 0);
          setQuote({
            subtotalPen: Number(json.subtotalPen || 0),
            couponDiscountPen: Number(json.discountAmountPen || 0),
            appliedCouponCode: json.appliedCouponCode || null,
            couponWarning: null,
            shippingCostPen: Number(json.shippingCostPen || 0),
            totalPen: nextTotal,
            isCourtesyOrder: Boolean(json.isCourtesyOrder),
          });
          // Sincronizar automáticamente el monto de Pago #1 si solo existe 1 fila y el admin aún no la editó manualmente
          if (!hasAutoFilledAmountRef.current && nextTotal > 0) {
            hasAutoFilledAmountRef.current = true;
            setValue("payments.0.amount", nextTotal.toFixed(2));
          }
        })
        .catch(() => {})
        .finally(() => {
          if (!cancelled) setIsQuoting(false);
        });
    }, 350);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [lead, items, watchedDepartment, watchedCouponCode, setValue]);

  if (!lead) return null;

  const gpsLat =
    typeof shippingDraft?.latitude === "number" ? shippingDraft.latitude : null;
  const gpsLng =
    typeof shippingDraft?.longitude === "number"
      ? shippingDraft.longitude
      : null;
  const gpsMapUrl =
    typeof shippingDraft?.map_url === "string" && shippingDraft.map_url
      ? shippingDraft.map_url
      : gpsLat !== null && gpsLng !== null
        ? `https://www.google.com/maps?q=${gpsLat.toFixed(6)},${gpsLng.toFixed(6)}`
        : null;

  const handleVoucherFileChange = async (
    idx: number,
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSubmitError(null);
    try {
      const dataUrl = await compressVoucherToDataUrl(file);
      setValue(`payments.${idx}.proofDataUrl`, dataUrl);
      setValue(`payments.${idx}.proofFileName`, file.name);
    } catch (err: any) {
      setSubmitError(
        err?.message || "No se pudo cargar la captura del voucher.",
      );
    }
  };

  const handleAddPaymentPart = () => {
    const suggested =
      remainingBalancePen > 0.01 ? remainingBalancePen.toFixed(2) : "";
    appendPayment({
      method: "yape",
      amount: suggested,
      operationNumber: "",
      proofDataUrl: null,
      proofFileName: null,
      notes: "",
    });
  };

  const onValidSubmit = async (values: ManualOrderFormValues) => {
    if (items.length === 0) {
      setSubmitError("Agrega primero el producto del cliente antes de confirmar.");
      return;
    }
    if (quote && totalEnteredPaymentsPen > quote.totalPen + 1) {
      setSubmitError(
        `La suma de los pagos (S/ ${totalEnteredPaymentsPen.toFixed(2)}) supera el total oficial de la orden (S/ ${quote.totalPen.toFixed(2)}).`,
      );
      return;
    }
    setSubmitError(null);
    try {
      const res = await fetch("/api/admin/abandoned-carts/complete-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cartId: lead.cartId,
          coupon_code: values.couponCode?.trim() || null,
          notes: values.orderNotes?.trim() || null,
          items,
          shipping: {
            name: values.name,
            phone: values.phone,
            email: values.email,
            address: values.address,
            department: values.department,
            province: values.province || values.department,
            district: values.district,
            reference: values.reference || "",
            document_type: values.docType,
            document_number: values.docNumber || "",
            latitude: gpsLat,
            longitude: gpsLng,
            map_url: gpsMapUrl,
          },
          invoice: {
            type: values.invoiceType,
            number:
              values.invoiceType === "factura"
                ? values.rucNumber
                : values.docNumber || "",
            legal_name:
              values.invoiceType === "factura"
                ? values.legalName
                : values.name,
            tax_address:
              values.invoiceType === "factura"
                ? values.taxAddress || values.address
                : values.address,
          },
          payments: values.payments.map((p) => ({
            method: p.method,
            amount: parsePenInput(p.amount),
            operation_number: p.operationNumber.trim(),
            proof_image_url: p.proofDataUrl || null,
            notes: p.notes?.trim() || null,
          })),
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(
          json?.error || "No se pudo registrar los pagos ni crear la orden.",
        );
      }
      setCreatedOrderResult({
        orderCode: json.orderCode,
        trackingId: json.trackingId,
        totalAmount: Number(json.totalAmount ?? quote?.totalPen ?? 0),
        paidAmount: Number(json.paidAmount ?? totalEnteredPaymentsPen),
        remainingAmount: Number(json.remainingAmount ?? 0),
        paymentsCount: Number(json.paymentsCount ?? values.payments.length),
        phone: values.phone,
        name: values.name,
      });
      onOrderCreated(json.orderCode);
    } catch (err: any) {
      setSubmitError(err?.message || "Error al crear la orden.");
    }
  };

  const isOverpaid = Boolean(quote && totalEnteredPaymentsPen > quote.totalPen + 1);
  const isFullyPaid = Boolean(
    quote && !isOverpaid && remainingBalancePen <= 0.05 && totalEnteredPaymentsPen > 0,
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="manual-order-modal-title"
      className="fixed inset-0 z-[100] bg-stone-950/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
    >
      <div className="w-full max-w-3xl bg-[#FFFBF2] border border-[#E8DEC8] rounded-3xl shadow-2xl overflow-hidden my-auto max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="px-5 sm:px-6 py-4 bg-[#174B3D] text-white flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[#f4dcab]">
              <CreditCard className="w-3.5 h-3.5" />
              <span>Cierre Asistido por WhatsApp · 1 o Varios Pagos</span>
            </span>
            <h2
              id="manual-order-modal-title"
              className="font-serif text-lg sm:text-xl font-bold truncate"
            >
              Registrar pagos manuales y completar orden
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar modal"
            className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 sm:p-6 overflow-y-auto space-y-5 flex-1">
          {createdOrderResult ? (
            <div className="py-6 text-center space-y-5">
              <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto border border-emerald-200">
                <CheckCircle2 className="w-9 h-9" />
              </div>
              <div className="space-y-1.5">
                <h3 className="font-serif text-2xl font-bold text-[#174B3D]">
                  ¡Orden {createdOrderResult.orderCode} registrada!
                </h3>
                <p className="text-xs sm:text-sm text-stone-600 max-w-md mx-auto">
                  Se registraron{" "}
                  <strong>
                    {createdOrderResult.paymentsCount}{" "}
                    {createdOrderResult.paymentsCount === 1 ? "pago" : "pagos"}
                  </strong>{" "}
                  por{" "}
                  <strong className="text-[#174B3D]">
                    S/ {createdOrderResult.paidAmount.toFixed(2)}
                  </strong>
                  {createdOrderResult.remainingAmount > 0.05 ? (
                    <>
                      {" "}
                      (saldo pendiente:{" "}
                      <strong className="text-amber-700">
                        S/ {createdOrderResult.remainingAmount.toFixed(2)}
                      </strong>
                      ; podrás registrar los siguientes abonos desde Gestión de
                      Órdenes).
                    </>
                  ) : (
                    <>
                      {" "}
                      (100% cubierto y verificado). Los archivos maestros HD
                      están listos para imprenta y el correo ya salió al
                      cliente.
                    </>
                  )}
                </p>
                <p className="text-xs font-mono text-stone-500">
                  Tracking ID: {createdOrderResult.trackingId}
                </p>
              </div>

              <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 pt-2">
                {(() => {
                  const waConfirmUrl = buildConfirmationWhatsappUrl({
                    phone: createdOrderResult.phone,
                    name: createdOrderResult.name,
                    orderCode: createdOrderResult.orderCode,
                    totalPen: createdOrderResult.totalAmount,
                    paidAmountPen: createdOrderResult.paidAmount,
                    remainingAmountPen: createdOrderResult.remainingAmount,
                  });
                  if (!waConfirmUrl) return null;
                  return (
                    <a
                      href={waConfirmUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3 rounded-full bg-[#25D366] hover:bg-[#1EBE5D] text-white text-xs font-bold shadow-sm transition-colors"
                    >
                      <MessageCircle className="w-4 h-4" />
                      <span>Enviar confirmación por WhatsApp</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  );
                })()}

                {onOpenOrder && (
                  <button
                    type="button"
                    onClick={() => {
                      const code = createdOrderResult.orderCode;
                      onClose();
                      onOpenOrder(code);
                    }}
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3 rounded-full bg-[#174B3D] hover:bg-[#0E2F26] text-white text-xs font-bold shadow-sm transition-colors cursor-pointer"
                  >
                    <span>Abrir en Gestión de Órdenes</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </button>
                )}

                <button
                  type="button"
                  onClick={onClose}
                  className="w-full sm:w-auto px-4 py-3 rounded-full bg-white border border-[#E8DEC8] text-stone-700 hover:bg-stone-50 text-xs font-bold cursor-pointer"
                >
                  Cerrar
                </button>
              </div>
            </div>
          ) : (
            <form
              onSubmit={handleSubmit(onValidSubmit)}
              noValidate
              className="space-y-5"
            >
              {/* 1. Productos del carrito / armar desde vista previa */}
              <div className="bg-white border border-[#E8DEC8] rounded-2xl p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#174B3D]">
                    1. Productos del pedido (
                    {items.reduce((s, it) => s + it.quantity, 0)})
                  </h3>
                  {lead.cartId && (
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-[#FAF5EB] border border-[#E8DEC8] text-stone-600">
                      Ref. #{lead.cartId.slice(0, 8).toUpperCase()}
                    </span>
                  )}
                </div>

                {items.length > 0 ? (
                  <div className="divide-y divide-[#F2E9DA]">
                    {items.map((it, idx) => (
                      <div
                        key={`${it.id}-${idx}`}
                        className="py-2.5 flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-12 h-14 rounded-xl overflow-hidden bg-[#FAF5EB] border border-[#E8DEC8] shrink-0">
                            {it.generated_art_url ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={it.generated_art_url}
                                alt={String(
                                  it.customizations?.theme_name || "Diseño",
                                )}
                                className="w-full h-full object-cover"
                              />
                            ) : null}
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-stone-900 truncate">
                              {String(
                                it.customizations?.theme_name ||
                                  it.customizations?.character_name ||
                                  lead.styleName,
                              )}
                            </p>
                            <p className="text-[11px] text-stone-600 truncate">
                              {String(
                                it.customizations?.cm_dimensions ||
                                  it.customizations?.size_label ||
                                  "Medida estándar",
                              )}{" "}
                              ·{" "}
                              {String(
                                it.customizations?.frame_name ||
                                  "Lienzo en bastidor 3D",
                              )}
                            </p>
                            {it.customizations?.pet_inscription?.enabled &&
                              it.customizations?.pet_inscription?.pet_name && (
                                <p className="text-[10px] font-semibold text-[#94713F]">
                                  Nombre grabado:{" "}
                                  {String(
                                    it.customizations.pet_inscription.pet_name,
                                  )}
                                </p>
                              )}
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <div className="inline-flex items-center rounded-full border border-[#E8DEC8] bg-[#FAF5EB]">
                            <button
                              type="button"
                              onClick={() =>
                                setItems((prev) =>
                                  prev.map((row, i) =>
                                    i === idx
                                      ? {
                                          ...row,
                                          quantity: Math.max(1, row.quantity - 1),
                                        }
                                      : row,
                                  ),
                                )
                              }
                              className="w-6 h-6 flex items-center justify-center text-stone-600 hover:text-stone-900 cursor-pointer"
                            >
                              <Minus className="w-3 h-3" />
                            </button>
                            <span className="px-2 text-xs font-bold tabular-nums">
                              {it.quantity}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setItems((prev) =>
                                  prev.map((row, i) =>
                                    i === idx
                                      ? {
                                          ...row,
                                          quantity: Math.min(
                                            10,
                                            row.quantity + 1,
                                          ),
                                        }
                                      : row,
                                  ),
                                )
                              }
                              className="w-6 h-6 flex items-center justify-center text-stone-600 hover:text-stone-900 cursor-pointer"
                            >
                              <Plus className="w-3 h-3" />
                            </button>
                          </div>

                          {items.length > 1 && (
                            <button
                              type="button"
                              onClick={() =>
                                setItems((prev) =>
                                  prev.filter((_, i) => i !== idx),
                                )
                              }
                              title="Quitar ítem"
                              className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-full cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="p-3.5 rounded-2xl bg-[#FAF5EB] border border-[#E8DEC8] space-y-3">
                    <div className="flex items-center gap-3">
                      {lead.previewImageUrl && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={lead.previewImageUrl}
                          alt={lead.styleName}
                          className="w-14 h-16 rounded-xl object-cover border border-[#E8DEC8]"
                        />
                      )}
                      <div>
                        <p className="text-xs font-bold text-[#174B3D]">
                          Este cliente solo generó vista previa ({lead.styleName})
                        </p>
                        <p className="text-[11px] text-stone-600">
                          Selecciona la medida y marco que acordaron por WhatsApp
                          para armar el pedido con su archivo maestro 300 DPI.
                        </p>
                      </div>
                    </div>

                    {targetCatalogProduct ? (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        <div>
                          <label className="block text-[11px] font-bold text-stone-700 mb-1">
                            Medida
                          </label>
                          <select
                            value={selectedPreviewSizeId}
                            onChange={(e) =>
                              setSelectedPreviewSizeId(e.target.value)
                            }
                            className="w-full px-3 py-2 rounded-xl bg-white border border-[#E8DEC8] text-xs"
                          >
                            {targetCatalogProduct.sizes.map((s) => (
                              <option key={s.id} value={s.id}>
                                {s.cmDimensions} — S/ {s.pricePen.toFixed(2)}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="block text-[11px] font-bold text-stone-700 mb-1">
                            Marco / Acabado
                          </label>
                          <select
                            value={selectedPreviewFrameId}
                            onChange={(e) =>
                              setSelectedPreviewFrameId(e.target.value)
                            }
                            className="w-full px-3 py-2 rounded-xl bg-white border border-[#E8DEC8] text-xs"
                          >
                            {targetCatalogProduct.frames.map((f) => (
                              <option key={f.id} value={f.id}>
                                {f.name}{" "}
                                {f.priceModifierPen > 0
                                  ? `(+S/ ${f.priceModifierPen})`
                                  : "(Incluido)"}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="block text-[11px] font-bold text-stone-700 mb-1">
                            Nombre en lienzo (opc.)
                          </label>
                          <input
                            type="text"
                            value={previewPetName}
                            onChange={(e) => setPreviewPetName(e.target.value)}
                            placeholder="Ej. Luna"
                            className="w-full px-3 py-2 rounded-xl bg-white border border-[#E8DEC8] text-xs"
                          />
                        </div>
                      </div>
                    ) : (
                      <p className="text-xs text-stone-500">
                        Cargando catálogo de medidas y marcos...
                      </p>
                    )}

                    <button
                      type="button"
                      onClick={handleBuildItemFromPreview}
                      disabled={!targetCatalogProduct}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#174B3D] hover:bg-[#0E2F26] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Agregar diseño a esta orden</span>
                    </button>
                  </div>
                )}

                {items.length > 0 && (
                  <div className="pt-2.5 border-t border-[#F2E9DA] flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex flex-wrap items-center gap-3 text-stone-600">
                      <span>
                        Subtotal:{" "}
                        <strong className="text-stone-900">
                          S/ {(quote?.subtotalPen ?? 0).toFixed(2)}
                        </strong>
                      </span>
                      {quote && quote.couponDiscountPen > 0 && (
                        <span className="text-emerald-700 font-semibold">
                          Cupón ({quote.appliedCouponCode}): -S/{" "}
                          {quote.couponDiscountPen.toFixed(2)}
                        </span>
                      )}
                      <span>
                        Delivery:{" "}
                        <strong className="text-stone-900">
                          {quote && quote.shippingCostPen > 0
                            ? `S/ ${quote.shippingCostPen.toFixed(2)}`
                            : "Incluido (S/ 0.00)"}
                        </strong>
                      </span>
                    </div>
                    <div className="inline-flex items-center gap-1.5 text-sm font-extrabold text-[#174B3D]">
                      {isQuoting && (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      )}
                      <span>
                        Total oficial: S/ {(quote?.totalPen ?? 0).toFixed(2)}
                      </span>
                    </div>
                  </div>
                )}
                {quote?.couponWarning && (
                  <p className="text-[11px] text-amber-700 font-medium">
                    {quote.couponWarning}
                  </p>
                )}
              </div>

              {/* 2. Datos de contacto, entrega y comprobante */}
              <div className="bg-white border border-[#E8DEC8] rounded-2xl p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#174B3D]">
                    2. Datos del cliente y delivery
                  </h3>
                  {gpsMapUrl && (
                    <a
                      href={gpsMapUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[10px] font-bold hover:bg-emerald-100"
                    >
                      <MapPin className="w-3 h-3" />
                      <span>Pin GPS capturado</span>
                      <ExternalLink className="w-2.5 h-2.5" />
                    </a>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <FormInput
                    label="Nombre completo"
                    required
                    placeholder="Ej. Valeria Quispe"
                    error={errors.name?.message}
                    {...register("name")}
                  />
                  <FormInput
                    label="WhatsApp / Celular"
                    required
                    placeholder="Ej. 999 888 777"
                    error={errors.phone?.message}
                    {...register("phone")}
                  />
                  <FormInput
                    label="Correo electrónico"
                    required
                    type="email"
                    placeholder="cliente@correo.com"
                    error={errors.email?.message}
                    {...register("email")}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <FormSelect
                    label="Departamento"
                    required
                    error={errors.department?.message}
                    {...register("department")}
                  >
                    {PERU_DEPARTMENTS.map((dep) => (
                      <option key={dep} value={dep}>
                        {dep}
                      </option>
                    ))}
                  </FormSelect>
                  <FormInput
                    label="Distrito / Ciudad"
                    required
                    placeholder="Ej. Chorrillos / Miraflores"
                    error={errors.district?.message}
                    {...register("district")}
                  />
                  <FormInput
                    label="DNI / CE / RUC (opc.)"
                    placeholder="N° documento"
                    error={errors.docNumber?.message}
                    {...register("docNumber")}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <FormInput
                    label="Dirección exacta"
                    required
                    placeholder="Ej. Calle Santa Teresa 264"
                    error={errors.address?.message}
                    {...register("address")}
                  />
                  <FormInput
                    label="Referencia (opc.)"
                    placeholder="Ej. Dpto 402, frente al parque"
                    error={errors.reference?.message}
                    {...register("reference")}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <FormSelect
                    label="Comprobante"
                    error={errors.invoiceType?.message}
                    {...register("invoiceType")}
                  >
                    <option value="boleta">Boleta de Venta</option>
                    <option value="factura">Factura (RUC)</option>
                  </FormSelect>
                  <FormInput
                    label="Cupón de descuento (opc.)"
                    placeholder="Ej. APOLENA10"
                    error={errors.couponCode?.message}
                    {...register("couponCode")}
                  />
                </div>

                {watchedInvoiceType === "factura" && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                    <FormInput
                      label="RUC (11 dígitos)"
                      required
                      error={errors.rucNumber?.message}
                      {...register("rucNumber")}
                    />
                    <FormInput
                      label="Razón Social"
                      required
                      error={errors.legalName?.message}
                      {...register("legalName")}
                    />
                    <FormInput
                      label="Dirección fiscal"
                      error={errors.taxAddress?.message}
                      {...register("taxAddress")}
                    />
                  </div>
                )}
              </div>

              {/* 3. Registro de 1 o varios pagos manuales (Yape, Plin, Transferencia) */}
              <div className="bg-white border border-emerald-200 rounded-2xl p-4 space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#174B3D]">
                    <Receipt className="w-4 h-4 text-emerald-700" />
                    <span>
                      3. Pagos manuales recibidos ({paymentFields.length})
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleAddPaymentPart}
                    disabled={paymentFields.length >= 10}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-[#174B3D] text-[11px] font-bold transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Agregar otro pago</span>
                  </button>
                </div>

                <p className="text-[11px] text-stone-500">
                  Ideal si el cliente paga en varias partes (ej. tope diario de
                  Yape S/ 500 + saldo por Plin o BCP, o abono inicial ahora y
                  saldo luego).
                </p>

                <div className="space-y-3">
                  {paymentFields.map((field, idx) => {
                    const currentRow = watchedPayments[idx];
                    const rowErrors = errors.payments?.[idx];
                    const currentMethod = currentRow?.method || "yape";

                    return (
                      <div
                        key={field.id}
                        className="rounded-2xl border border-[#E8DEC8] bg-[#FFFBF2]/70 p-3.5 space-y-3"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#174B3D]">
                            Pago #{idx + 1}
                          </span>
                          {paymentFields.length > 1 && (
                            <button
                              type="button"
                              onClick={() => removePayment(idx)}
                              className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-600 hover:underline cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>Quitar pago</span>
                            </button>
                          )}
                        </div>

                        <div className="grid grid-cols-3 gap-2">
                          {(
                            [
                              { id: "yape", label: "Yape" },
                              { id: "plin", label: "Plin" },
                              { id: "bank_transfer", label: "Transferencia BCP" },
                            ] as const
                          ).map((opt) => {
                            const active = currentMethod === opt.id;
                            return (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() =>
                                  setValue(`payments.${idx}.method`, opt.id)
                                }
                                className={`py-2 px-2.5 rounded-xl border text-[11px] font-bold transition-all cursor-pointer ${
                                  active
                                    ? "bg-[#174B3D] text-white border-[#174B3D] shadow-xs"
                                    : "bg-white text-stone-700 border-[#E8DEC8] hover:border-[#174B3D]/50"
                                }`}
                              >
                                {opt.label}
                              </button>
                            );
                          })}
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <FormInput
                            label="Monto recibido (S/)"
                            required
                            type="number"
                            step="0.01"
                            min="0.01"
                            placeholder="Ej. 500.00"
                            error={rowErrors?.amount?.message}
                            {...register(`payments.${idx}.amount`)}
                          />
                          <FormInput
                            label="N° de operación / código"
                            required
                            placeholder="Ej. 08452193"
                            error={rowErrors?.operationNumber?.message}
                            {...register(`payments.${idx}.operationNumber`)}
                          />
                          <div className="space-y-1">
                            <label className="font-bold text-stone-800 text-xs block">
                              Voucher (opcional)
                            </label>
                            <label className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl bg-white border border-dashed border-[#c6a26c] hover:bg-[#FAF5EB] text-xs text-stone-700 cursor-pointer transition-colors">
                              <span className="inline-flex items-center gap-1.5 truncate">
                                <Upload className="w-3.5 h-3.5 text-[#174B3D] shrink-0" />
                                <span className="truncate">
                                  {currentRow?.proofFileName || "Subir captura"}
                                </span>
                              </span>
                              <input
                                type="file"
                                accept="image/*"
                                onChange={(e) => handleVoucherFileChange(idx, e)}
                                className="hidden"
                              />
                            </label>
                            {currentRow?.proofDataUrl && (
                              <div className="flex items-center gap-2 pt-1">
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                  src={currentRow.proofDataUrl}
                                  alt={`Voucher pago ${idx + 1}`}
                                  className="w-9 h-9 rounded-lg object-cover border border-[#E8DEC8]"
                                />
                                <button
                                  type="button"
                                  onClick={() => {
                                    setValue(
                                      `payments.${idx}.proofDataUrl`,
                                      null,
                                    );
                                    setValue(
                                      `payments.${idx}.proofFileName`,
                                      null,
                                    );
                                  }}
                                  className="text-[11px] text-rose-600 font-semibold hover:underline cursor-pointer"
                                >
                                  Quitar
                                </button>
                              </div>
                            )}
                          </div>
                        </div>

                        <FormInput
                          label="Nota interna de este pago (opc.)"
                          placeholder="Ej. Yape 1 de 2 (tope S/ 500), confirmado en app."
                          error={rowErrors?.notes?.message}
                          {...register(`payments.${idx}.notes`)}
                        />
                      </div>
                    );
                  })}
                </div>

                {/* Resumen vivo de balance entre Total Orden y Suma de Pagos */}
                {quote && (
                  <div
                    className={`rounded-2xl border px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs ${
                      isOverpaid
                        ? "bg-rose-50 border-rose-200 text-rose-800"
                        : isFullyPaid
                          ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                          : "bg-amber-50 border-amber-200 text-amber-900"
                    }`}
                  >
                    <div className="flex flex-wrap items-center gap-3">
                      <span>
                        Total orden:{" "}
                        <strong className="tabular-nums">
                          S/ {quote.totalPen.toFixed(2)}
                        </strong>
                      </span>
                      <span>
                        Total registrado ({paymentFields.length}):{" "}
                        <strong className="tabular-nums">
                          S/ {totalEnteredPaymentsPen.toFixed(2)}
                        </strong>
                      </span>
                    </div>

                    {isOverpaid ? (
                      <div className="flex items-center gap-2">
                        <span className="font-bold">
                          Excede por S/{" "}
                          {(totalEnteredPaymentsPen - quote.totalPen).toFixed(2)}
                        </span>
                        {paymentFields.length === 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              setValue("payments.0.amount", quote.totalPen.toFixed(2))
                            }
                            className="px-2.5 py-1 rounded-full bg-white border border-rose-300 text-rose-800 text-[10px] font-bold hover:bg-rose-100 cursor-pointer"
                          >
                            Ajustar a S/ {quote.totalPen.toFixed(2)}
                          </button>
                        )}
                      </div>
                    ) : isFullyPaid ? (
                      <span className="inline-flex items-center gap-1 font-extrabold text-emerald-800">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>100% cubierto (lista para taller)</span>
                      </span>
                    ) : (
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold">
                          Saldo pendiente: S/ {remainingBalancePen.toFixed(2)}
                        </span>
                        {paymentFields.length === 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              setValue("payments.0.amount", quote.totalPen.toFixed(2))
                            }
                            className="px-2.5 py-1 rounded-full bg-white border border-amber-300 text-amber-900 text-[10px] font-bold hover:bg-amber-100 cursor-pointer"
                          >
                            Igualar al total
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )}

                <FormTextarea
                  label="Notas / dedicatoria de entrega (opc.)"
                  rows={2}
                  placeholder="Ej. Envolver para regalo, tocar timbre 2."
                  error={errors.orderNotes?.message}
                  {...register("orderNotes")}
                />
              </div>

              {submitError && (
                <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-800 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{submitError}</span>
                </div>
              )}

              {/* Footer CTA */}
              <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-1">
                <div className="flex items-center gap-1.5 text-[11px] text-stone-600">
                  <ShieldCheck className="w-4 h-4 text-[#174B3D] shrink-0" />
                  <span>
                    {isFullyPaid
                      ? "Quedará pagada al 100%, lista para imprenta y con correo al cliente."
                      : "Se registrarán los abonos y podrás agregar los pagos restantes desde Gestión de Órdenes."}
                  </span>
                </div>

                <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
                  <button
                    type="button"
                    onClick={onClose}
                    disabled={isSubmitting}
                    className="px-4 py-2.5 rounded-full bg-white border border-[#E8DEC8] text-xs font-bold text-stone-700 hover:bg-stone-50 cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmitting || items.length === 0 || isOverpaid}
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-[#174B3D] hover:bg-[#0E2F26] disabled:opacity-60 text-white text-xs font-bold shadow-md cursor-pointer"
                  >
                    {isSubmitting ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Registrando...</span>
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="w-4 h-4 text-[#f4dcab]" />
                        <span>
                          Confirmar{" "}
                          {paymentFields.length === 1
                            ? "pago"
                            : `${paymentFields.length} pagos`}{" "}
                          · S/ {totalEnteredPaymentsPen.toFixed(2)}
                        </span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
