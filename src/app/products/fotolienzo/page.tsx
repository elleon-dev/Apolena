"use client";

import React, { Suspense, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Camera,
  CheckCircle2,
  Loader2,
  PenTool,
  Printer,
  RefreshCw,
  Share2,
  ShoppingBag,
  Sparkles,
  Upload,
  X,
} from "lucide-react";
import { Header } from "@/components/Header";
import { StudioFormatBar } from "@/components/studio/StudioFormatBar";
import { useCart } from "@/components/CartProvider";
import { loadStoredCart } from "@/lib/cart";
import type { AppliedCouponClient } from "@/components/CouponInputBox";
import { SizeSelectorGrid } from "@/components/canvas/SizeSelectorGrid";
import { FrameSelectorList } from "@/components/canvas/FrameSelectorList";
import { FramePreviewModal } from "@/components/canvas/FramePreviewModal";
import {
  PostAddToCartModal,
  type PostAddToCartSummary,
} from "@/components/canvas/PostAddToCartModal";
import { OrderSummaryCard } from "@/components/canvas/OrderSummaryCard";
import { WhatsappAssistButton } from "@/components/WhatsappAssistButton";
import { CanvasStagePreview } from "@/components/canvas/CanvasStagePreview";
import { MobileFotolienzoAppShell } from "@/components/canvas/MobileFotolienzoAppShell";
import SocialShareModal from "@/components/SocialShareModal";
import { PetInscriptionCard } from "@/components/canvas/PetInscriptionCard";
import { SavedCreationsBar } from "@/components/canvas/SavedCreationsBar";
import { ChangePhotoButton } from "@/components/canvas/StudioActionButton";
import { LeadEmailGateModal } from "@/components/LeadEmailGateModal";
import {
  type SavedStudioCreation,
  isFotolienzoCreation,
  loadSavedCreations,
  upsertSavedCreation,
} from "@/lib/studio-drafts";
import {
  getKnownLeadEmail,
  saveKnownLeadEmail,
  syncLeadActivity,
} from "@/lib/lead-capture";
import {
  DEFAULT_PET_INSCRIPTION_COLOR,
  resolvePetInscriptionColor,
  type PetInscriptionColorId,
} from "@/lib/pet-inscription";
import {
  type CanvasOrientation,
  type CropPosition,
  DEFAULT_CROP_POSITION,
  formatOrientedDimensions,
  normalizeCropPosition,
} from "@/lib/canvas-visuals";
import {
  FRAME_OPTIONS,
  type FrameOption,
  PRINT_PRESETS,
} from "@/lib/print-export";
import {
  applyPricingDiscountToSizes,
  resolveBestDiscountOrder,
  type ResolvedPrintPreset,
} from "@/lib/pricing-discounts";
import type { ProductRecord } from "@/lib/db-service";
import { trackBeginCheckout } from "@/lib/analytics";

const FOTOLIENZO_STATE_STORAGE_KEY = "apolena_fotolienzo_state";
const DEFAULT_FOTOLIENZO_PRODUCT_ID = "00000000-0000-4000-8000-000000000102";
const ALLOWED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
]);
const MAX_UPLOAD_BYTES = 50 * 1024 * 1024; // 50 MB (cámaras profesionales, iPhone 48 MP, etc.)
const DIRECT_UPLOAD_SAFE_BYTES = 3.8 * 1024 * 1024; // Seguro bajo límite serverless (4.5 MB)
const HD_TARGET_MAX_PX = 4800; // Máxima nitidez para 60 x 90 cm en lienzo canvas
const MIN_SHORT_SIDE_PX = 600;
const MIN_LONG_SIDE_PX = 800;

interface UploadedFotolienzoPhoto {
  hdUrl: string;
  previewUrl: string;
  width: number;
  height: number;
  orientation: CanvasOrientation;
}

function getOrientationLabel(orientation: CanvasOrientation): string {
  if (orientation === "landscape") return "Horizontal (Apaisado)";
  if (orientation === "square") return "Cuadrada";
  return "Vertical (Retrato)";
}

/**
 * Si una imagen pesa más de 3.8 MB o excede 4800 px, genera una copia optimizada
 * en navegador (hasta 4800 px en JPEG 92%, con ajuste adaptativo si supera 3.8 MB)
 * para aceptar originales de hasta 50 MB sin romper el límite serverless ni perder nitidez.
 */
async function prepareHighResUploadBlob(
  file: File,
  naturalWidth: number,
  naturalHeight: number,
): Promise<File | Blob> {
  const maxDim = Math.max(naturalWidth, naturalHeight);
  if (file.size <= DIRECT_UPLOAD_SAFE_BYTES && maxDim <= HD_TARGET_MAX_PX) {
    return file;
  }

  const renderAt = (
    img: HTMLImageElement,
    cap: number,
    quality: number,
  ): Promise<Blob> =>
    new Promise((resolve, reject) => {
      let targetW = img.naturalWidth;
      let targetH = img.naturalHeight;
      if (targetW > cap || targetH > cap) {
        if (targetW >= targetH) {
          targetH = Math.round((targetH * cap) / targetW);
          targetW = cap;
        } else {
          targetW = Math.round((targetW * cap) / targetH);
          targetH = cap;
        }
      }
      const canvas = document.createElement("canvas");
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        reject(new Error("No se pudo preparar la imagen en alta calidad."));
        return;
      }
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(img, 0, 0, targetW, targetH);

      canvas.toBlob(
        (blob) => {
          if (!blob) {
            reject(new Error("No se pudo exportar la fotografía."));
            return;
          }
          resolve(blob);
        },
        "image/jpeg",
        quality,
      );
    });

  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = async () => {
      try {
        let blob = await renderAt(img, HD_TARGET_MAX_PX, 0.92);
        if (blob.size > DIRECT_UPLOAD_SAFE_BYTES) {
          blob = await renderAt(img, HD_TARGET_MAX_PX, 0.86);
        }
        if (blob.size > DIRECT_UPLOAD_SAFE_BYTES) {
          blob = await renderAt(img, 4096, 0.86);
        }
        URL.revokeObjectURL(objectUrl);
        resolve(blob);
      } catch (err) {
        URL.revokeObjectURL(objectUrl);
        reject(err);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("No se pudo leer el archivo seleccionado."));
    };
    img.src = objectUrl;
  });
}

function readLocalImageDimensions(
  file: File,
): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const w = img.naturalWidth || img.width || 0;
      const h = img.naturalHeight || img.height || 0;
      URL.revokeObjectURL(objectUrl);
      resolve({ width: w, height: h });
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(
        new Error(
          "No se pudo abrir la fotografía. Prueba con otra imagen JPG, PNG o WEBP.",
        ),
      );
    };
    img.src = objectUrl;
  });
}

function FotolienzoStudioContent() {
  const router = useRouter();
  const {
    addItem: addItemToCart,
    updateItem: updateCartItem,
    itemCount: cartItemCount,
    openDrawer: openCartDrawer,
  } = useCart();
  const searchParams = useSearchParams();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [editingCartItemId, setEditingCartItemId] = useState<string | null>(
    null,
  );

  const [step, setStep] = useState<1 | 2>(1);
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadedPhoto, setUploadedPhoto] =
    useState<UploadedFotolienzoPhoto | null>(null);
  const [activeDraftId, setActiveDraftId] = useState<string | null>(null);
  const [knownLeadEmail, setKnownLeadEmail] = useState<string | null>(null);
  const [isLeadCheckReady, setIsLeadCheckReady] = useState(false);
  const [bypassEmailGateFromRecovery, setBypassEmailGateFromRecovery] =
    useState(false);

  // Catálogo dinámico desde PostgreSQL (`fotolienzo`)
  const [productId, setProductId] = useState<string>(
    DEFAULT_FOTOLIENZO_PRODUCT_ID,
  );
  const [catalogSizes, setCatalogSizes] =
    useState<ResolvedPrintPreset[]>(PRINT_PRESETS);
  const [catalogFrames, setCatalogFrames] =
    useState<FrameOption[]>(FRAME_OPTIONS);

  const [selectedSize, setSelectedSize] = useState<ResolvedPrintPreset>(
    () =>
      PRINT_PRESETS.find(
        (p) => p.isAvailable !== false && p.cmDimensions.includes("40 × 60"),
      ) ||
      PRINT_PRESETS.find((p) => p.isAvailable !== false) ||
      PRINT_PRESETS[0],
  );
  const [selectedFrame, setSelectedFrame] = useState<FrameOption>(
    FRAME_OPTIONS[0],
  );
  const [previewFrame, setPreviewFrame] = useState<FrameOption | null>(null);
  const [showSocialShareModal, setShowSocialShareModal] = useState(false);
  const [postAddModalItem, setPostAddModalItem] =
    useState<PostAddToCartSummary | null>(null);

  // Personalización opcional de nombre en el lienzo (desactivado por defecto)
  const [includePetInscription, setIncludePetInscription] = useState(false);
  const [petInscriptionName, setPetInscriptionName] = useState("");
  const [petInscriptionColor, setPetInscriptionColor] =
    useState<PetInscriptionColorId>(DEFAULT_PET_INSCRIPTION_COLOR);
  const [cropPosition, setCropPosition] = useState<CropPosition>(
    DEFAULT_CROP_POSITION,
  );

  // Cupón & Auth
  const [appliedCoupon, setAppliedCoupon] =
    useState<AppliedCouponClient | null>(null);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [showAuthGateModal, setShowAuthGateModal] = useState(false);

  // Hidratación de modo edición desde el carrito (?editCartItem=<id>)
  const hydrateFromCartItem = React.useCallback((cartItemId: string) => {
    const found = loadStoredCart().items.find(
      (it) =>
        it.id === cartItemId &&
        it.customizations?.product_type === "fotolienzo",
    );
    if (!found) return;
    const c = found.customizations || {};
    const rawOrient = c.orientation;
    const orientation: CanvasOrientation =
      rawOrient === "landscape" || rawOrient === "square"
        ? rawOrient
        : "portrait";
    const dims = c.source_dimensions;
    setEditingCartItemId(found.id);
    setUploadedPhoto({
      hdUrl:
        (typeof c.master_art_url === "string" && c.master_art_url) ||
        found.pet_photo_url ||
        found.generated_art_url,
      previewUrl: found.generated_art_url,
      width: typeof dims?.width === "number" ? dims.width : 2400,
      height: typeof dims?.height === "number" ? dims.height : 3600,
      orientation,
    });
    if (c.pet_inscription?.enabled && c.pet_inscription.pet_name) {
      setIncludePetInscription(true);
      setPetInscriptionName(c.pet_inscription.pet_name);
      if (c.pet_inscription.color) {
        setPetInscriptionColor(
          resolvePetInscriptionColor(c.pet_inscription.color).id,
        );
      }
    } else {
      setIncludePetInscription(false);
      setPetInscriptionName("");
    }
    setCropPosition(normalizeCropPosition(c.crop_position));
    setStep(2);
  }, []);

  const handleStartFresh = React.useCallback(() => {
    setStep(1);
    setEditingCartItemId(null);
    setUploadedPhoto(null);
    setUploadError(null);
    setIncludePetInscription(false);
    setPetInscriptionName("");
    setPetInscriptionColor(DEFAULT_PET_INSCRIPTION_COLOR);
    setCropPosition(DEFAULT_CROP_POSITION);
    try {
      sessionStorage.removeItem(FOTOLIENZO_STATE_STORAGE_KEY);
      if (
        typeof window !== "undefined" &&
        (window.location.search.includes("step=") ||
          window.location.search.includes("editCartItem="))
      ) {
        window.history.replaceState({}, "", window.location.pathname);
      }
    } catch {}
  }, []);

  useEffect(() => {
    const editId = searchParams.get("editCartItem");
    const draftIdParam = searchParams.get("draft");
    if (editId) {
      hydrateFromCartItem(editId);
    } else if (draftIdParam) {
      const savedDraft = loadSavedCreations().find(
        (c) => c.jobId === draftIdParam && isFotolienzoCreation(c),
      );
      if (savedDraft) {
        setActiveDraftId(savedDraft.jobId);
        setUploadedPhoto({
          hdUrl: savedDraft.petImageUrl || savedDraft.fusedResultUrl,
          previewUrl: savedDraft.fusedResultUrl,
          width: savedDraft.fotolienzoMeta?.width || 2400,
          height: savedDraft.fotolienzoMeta?.height || 3600,
          orientation: savedDraft.fotolienzoMeta?.orientation || "portrait",
        });
        setIncludePetInscription(Boolean(savedDraft.includePetInscription));
        setPetInscriptionName(savedDraft.petInscriptionName || "");
        if (savedDraft.selectedPrintPresetId) {
          const matchedSize = catalogSizes.find(
            (s) => s.id === savedDraft.selectedPrintPresetId,
          );
          if (matchedSize) setSelectedSize(matchedSize);
        }
        if (savedDraft.selectedFrameId) {
          const matchedFrame = catalogFrames.find(
            (f) => f.id === savedDraft.selectedFrameId,
          );
          if (matchedFrame) setSelectedFrame(matchedFrame);
        }
        setStep(2);
      }
    } else if (searchParams.get("step") === "1") {
      handleStartFresh();
    }
    const onEditEvent = (ev: Event) => {
      const itemId = (ev as CustomEvent<{ itemId?: string }>).detail?.itemId;
      if (itemId) hydrateFromCartItem(itemId);
    };
    const onNewProductEvent = (ev: Event) => {
      const product = (ev as CustomEvent<{ product?: string }>).detail?.product;
      if (product === "fotolienzo") {
        handleStartFresh();
      }
    };
    window.addEventListener("apolena:edit-cart-item", onEditEvent);
    window.addEventListener("apolena:new-product", onNewProductEvent);
    return () => {
      window.removeEventListener("apolena:edit-cart-item", onEditEvent);
      window.removeEventListener("apolena:new-product", onNewProductEvent);
    };
  }, [searchParams, hydrateFromCartItem, handleStartFresh]);

  useEffect(() => {
    if (!editingCartItemId) return;
    const found = loadStoredCart().items.find((it) => it.id === editingCartItemId);
    if (!found) return;
    const c = found.customizations || {};
    if (c.size_id) {
      const sizeMatch = catalogSizes.find((s) => s.id === c.size_id);
      if (sizeMatch) setSelectedSize(sizeMatch);
    }
    if (c.frame_id) {
      const frameMatch = catalogFrames.find((f) => f.id === c.frame_id);
      if (frameMatch) setSelectedFrame(frameMatch);
    }
  }, [editingCartItemId, catalogSizes, catalogFrames]);

  // Cargar catálogo oficial y estado de sesión
  useEffect(() => {
    fetch("/api/products", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        const list = (data?.products || []) as ProductRecord[];
        const fotoProduct =
          list.find((p) => p.slug === "fotolienzo") ||
          list.find((p) => p.slug === "cuadros-personalizados") ||
          list[0];

        if (fotoProduct) {
          setProductId(fotoProduct.id);
          const cfg = fotoProduct.customization_config;
          if (Array.isArray(cfg?.sizes) && cfg.sizes.length > 0) {
            const avail = cfg.sizes.filter((s) => s.isAvailable !== false);
            const resolvedAll = applyPricingDiscountToSizes(
              avail.length > 0 ? avail : cfg.sizes,
              cfg.pricingDiscount,
            );
            setCatalogSizes(resolvedAll);
            setSelectedSize((prev) => {
              const matched = resolvedAll.find((s) => s.id === prev.id);
              return (
                matched ||
                resolvedAll.find((s) => s.cmDimensions.includes("40 × 60")) ||
                resolvedAll[0] ||
                prev
              );
            });
          }
          if (Array.isArray(cfg?.frames) && cfg.frames.length > 0) {
            const availFrames = cfg.frames.filter(
              (f) => f.isAvailable !== false,
            );
            setCatalogFrames(
              availFrames.length > 0 ? availFrames : cfg.frames,
            );
            setSelectedFrame((prev) => {
              const matched = cfg.frames.find((f) => f.id === prev.id);
              return matched || availFrames[0] || prev;
            });
          }
        }
      })
      .catch(() => {});

    if (
      searchParams.get("utm_medium") === "abandoned_portrait" ||
      searchParams.get("utm_campaign") === "recovery"
    ) {
      setBypassEmailGateFromRecovery(true);
    }

    fetch("/api/auth/me", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        setIsAuthenticated(Boolean(data?.user?.id));
        setKnownLeadEmail(getKnownLeadEmail(data?.user?.email || null));
      })
      .catch(() => {
        setKnownLeadEmail(getKnownLeadEmail(null));
      })
      .finally(() => {
        setIsLeadCheckReady(true);
      });
  }, []);

  // Restaurar estado si el usuario vuelve desde /checkout o recarga en Paso 2
  useEffect(() => {
    if (searchParams.get("step") === "1" || searchParams.get("editCartItem")) {
      return;
    }
    try {
      const raw = sessionStorage.getItem(FOTOLIENZO_STATE_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (parsed?.photo?.hdUrl && parsed?.photo?.previewUrl) {
        setUploadedPhoto(parsed.photo);
        if (parsed.sizeId) {
          const foundSize = catalogSizes.find((s) => s.id === parsed.sizeId);
          if (foundSize) setSelectedSize(foundSize);
        }
        if (parsed.frameId) {
          const foundFrame = catalogFrames.find((f) => f.id === parsed.frameId);
          if (foundFrame) setSelectedFrame(foundFrame);
        }
        if (typeof parsed.includePetInscription === "boolean") {
          setIncludePetInscription(parsed.includePetInscription);
        }
        if (typeof parsed.petInscriptionName === "string") {
          setPetInscriptionName(parsed.petInscriptionName);
        }
        if (typeof parsed.petInscriptionColor === "string") {
          setPetInscriptionColor(
            resolvePetInscriptionColor(parsed.petInscriptionColor).id,
          );
        }
        if (parsed.cropPosition) {
          setCropPosition(normalizeCropPosition(parsed.cropPosition));
        }
        if (searchParams.get("step") === "2" || parsed.step === 2) {
          setStep(2);
        }
      }
    } catch {
      // Ignorar errores de sessionStorage
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Guardar progreso liviano en sessionStorage (solo URLs de Storage, cero Base64)
  useEffect(() => {
    if (!uploadedPhoto) return;
    try {
      sessionStorage.setItem(
        FOTOLIENZO_STATE_STORAGE_KEY,
        JSON.stringify({
          step,
          photo: uploadedPhoto,
          sizeId: selectedSize.id,
          frameId: selectedFrame.id,
          includePetInscription,
          petInscriptionName,
          petInscriptionColor,
          cropPosition,
        }),
      );
    } catch {
      // Ignorar
    }
  }, [
    step,
    uploadedPhoto,
    selectedSize.id,
    selectedFrame.id,
    includePetInscription,
    petInscriptionName,
    petInscriptionColor,
    cropPosition,
  ]);

  const handleFileSelected = async (file?: File | null) => {
    if (!file) return;
    setUploadError(null);

    const mime = (file.type || "").toLowerCase();
    if (mime && !ALLOWED_MIME_TYPES.has(mime)) {
      setUploadError(
        "Formato no compatible. Sube tu fotografía en JPG, PNG o WEBP.",
      );
      return;
    }

    if (file.size > MAX_UPLOAD_BYTES) {
      setUploadError(
        "El archivo supera los 50 MB permitidos. Intenta con una fotografía más ligera.",
      );
      return;
    }

    setIsUploading(true);
    try {
      const dims = await readLocalImageDimensions(file);
      const shortSide = Math.min(dims.width, dims.height);
      const longSide = Math.max(dims.width, dims.height);

      if (shortSide < MIN_SHORT_SIDE_PX || longSide < MIN_LONG_SIDE_PX) {
        setUploadError(
          `Esta fotografía mide ${dims.width} × ${dims.height} px y se vería pixelada en el cuadro. Sube la foto original en alta resolución (mínimo ${MIN_SHORT_SIDE_PX} × ${MIN_LONG_SIDE_PX} px).`,
        );
        return;
      }

      const uploadPayload = await prepareHighResUploadBlob(
        file,
        dims.width,
        dims.height,
      );

      const formData = new FormData();
      formData.append(
        "file",
        uploadPayload,
        file.name || "fotolienzo-mascota.jpg",
      );

      const res = await fetch("/api/fotolienzo/upload", {
        method: "POST",
        body: formData,
      });
      const data = await res.json().catch(() => null);

      if (!res.ok || !data?.hdUrl || !data?.previewUrl) {
        setUploadError(
          data?.error ||
            "No pudimos procesar la fotografía. Intenta nuevamente con otro archivo.",
        );
        return;
      }

      const nextPhoto: UploadedFotolienzoPhoto = {
        hdUrl: data.hdUrl,
        previewUrl: data.previewUrl,
        width: Number(data.width) || dims.width,
        height: Number(data.height) || dims.height,
        orientation: (data.orientation || "portrait") as CanvasOrientation,
      };
      const newDraftId = `fotolienzo-${Date.now()}`;
      setActiveDraftId(newDraftId);
      setUploadedPhoto(nextPhoto);
      setCropPosition(DEFAULT_CROP_POSITION);
      upsertSavedCreation({
        jobId: newDraftId,
        characterId: "fotolienzo",
        characterName: "Fotolienzo",
        petImageUrl: nextPhoto.hdUrl,
        petSpecies: "other",
        fusedResultUrl: nextPhoto.previewUrl,
        variants: [],
        selectedVariantId: "fotolienzo-direct",
        selectedPrintPresetId: selectedSize.id,
        selectedFrameId: selectedFrame.id,
        includePetInscription,
        petInscriptionName,
        productSlug: "fotolienzo",
        updatedAt: new Date().toISOString(),
        fotolienzoMeta: {
          width: nextPhoto.width,
          height: nextPhoto.height,
          orientation: nextPhoto.orientation,
        },
      });
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : "Ocurrió un error al validar la fotografía.";
      setUploadError(msg);
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  };

  const currentUnitPrice =
    (selectedSize?.pricePen || 160) + (selectedFrame?.priceModifierPen || 0);
  const discountResolution = resolveBestDiscountOrder(
    [
      {
        unitPriceWithPromo: currentUnitPrice,
        quantity: 1,
        catalogDiscountUnitPen: selectedSize?.isPromoApplied
          ? selectedSize.promoDiscountPen || 0
          : 0,
        allowCouponStacking: selectedSize?.isPromoApplied
          ? Boolean(selectedSize.allowCouponStacking)
          : true,
      },
    ],
    appliedCoupon,
  );

  useEffect(() => {
    if (
      (discountResolution.couponBeatenByPromo ||
        discountResolution.couponBelowMinOrder) &&
      appliedCoupon
    ) {
      setAppliedCoupon(null);
    }
  }, [
    discountResolution.couponBeatenByPromo,
    discountResolution.couponBelowMinOrder,
    appliedCoupon,
  ]);

  const effectiveAppliedCoupon =
    discountResolution.effectiveCouponDiscount > 0 ? appliedCoupon : null;
  const couponDiscountPen = discountResolution.effectiveCouponDiscount;
  const finalPriceWithCoupon = discountResolution.finalProductsTotal;
  const couponReplacedPromo =
    discountResolution.mode === "coupon_replaced_promo";

  const showLeadEmailGate =
    isLeadCheckReady &&
    step === 2 &&
    Boolean(uploadedPhoto) &&
    !isAuthenticated &&
    !knownLeadEmail &&
    !bypassEmailGateFromRecovery;

  const buildFotolienzoLeadItems = () => {
    if (!uploadedPhoto) return [];
    const oriented = formatOrientedDimensions(
      selectedSize,
      uploadedPhoto.orientation,
    );
    const hasInscription =
      includePetInscription && Boolean(petInscriptionName.trim());
    const draftItem = {
      id: `fotolienzo-lead-${uploadedPhoto.width}x${uploadedPhoto.height}`,
      signature: `fotolienzo:${uploadedPhoto.previewUrl}:${selectedSize.id}:${selectedFrame.id}`,
      added_at: new Date().toISOString(),
      product_id: productId,
      generation_job_id: null,
      selected_variant_id: "fotolienzo-direct",
      pet_photo_url: uploadedPhoto.hdUrl,
      generated_art_url: uploadedPhoto.previewUrl,
      quantity: 1,
      unit_price: currentUnitPrice,
      customizations: {
        product_type: "fotolienzo" as const,
        orientation: uploadedPhoto.orientation,
        source_dimensions: {
          width: uploadedPhoto.width,
          height: uploadedPhoto.height,
        },
        crop_position: {
          x: Number(cropPosition.x.toFixed(4)),
          y: Number(cropPosition.y.toFixed(4)),
        },
        theme_id: "fotolienzo",
        theme_name: "Fotolienzo Personalizado",
        size_id: selectedSize.id,
        size_label: `${oriented.cmDimensions} (${oriented.inchDimensions})`,
        frame_id: selectedFrame.id,
        frame_label: selectedFrame.name,
        frame_name: selectedFrame.name,
        master_art_url: uploadedPhoto.hdUrl,
        pet_name: hasInscription ? petInscriptionName.trim() : undefined,
      },
    };
    const existingCart = loadStoredCart().items;
    if (existingCart.length > 0) {
      const alreadyInCart = existingCart.some(
        (it) => it.generated_art_url === uploadedPhoto.previewUrl,
      );
      return alreadyInCart ? existingCart : [draftItem, ...existingCart];
    }
    return [draftItem];
  };

  const handleLeadEmailGateSubmit = async (
    email: string,
    phone?: string | null,
  ) => {
    saveKnownLeadEmail(email);
    setKnownLeadEmail(email);
    await syncLeadActivity({
      email,
      phone: phone || undefined,
      source: "fotolienzo",
      lastProductType: "fotolienzo",
      cartItems: buildFotolienzoLeadItems(),
    });
  };

  // Mantener sincronizado el borrador actual de Fotolienzo en "Mis creaciones"
  useEffect(() => {
    if (!uploadedPhoto) return;
    const draftId =
      activeDraftId || `fotolienzo-${uploadedPhoto.width}x${uploadedPhoto.height}`;
    if (!activeDraftId) {
      setActiveDraftId(draftId);
    }
    upsertSavedCreation({
      jobId: draftId,
      characterId: "fotolienzo",
      characterName: "Fotolienzo",
      petImageUrl: uploadedPhoto.hdUrl,
      petSpecies: "other",
      fusedResultUrl: uploadedPhoto.previewUrl,
      variants: [],
      selectedVariantId: "fotolienzo-direct",
      selectedPrintPresetId: selectedSize.id,
      selectedFrameId: selectedFrame.id,
      includePetInscription,
      petInscriptionName,
      productSlug: "fotolienzo",
      updatedAt: new Date().toISOString(),
      fotolienzoMeta: {
        width: uploadedPhoto.width,
        height: uploadedPhoto.height,
        orientation: uploadedPhoto.orientation,
      },
    });
  }, [
    uploadedPhoto,
    activeDraftId,
    selectedSize.id,
    selectedFrame.id,
    includePetInscription,
    petInscriptionName,
  ]);

  // Sincronización silenciosa de avance en Fotolienzo Paso 2 si ya conocemos el correo del usuario
  useEffect(() => {
    if (step !== 2 || !uploadedPhoto || !knownLeadEmail) return;
    const timer = window.setTimeout(() => {
      void syncLeadActivity({
        email: knownLeadEmail,
        source: "fotolienzo",
        lastProductType: "fotolienzo",
        cartItems: buildFotolienzoLeadItems(),
      });
    }, 1500);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    step,
    uploadedPhoto,
    knownLeadEmail,
    selectedSize,
    selectedFrame,
    includePetInscription,
    petInscriptionName,
    cropPosition,
    currentUnitPrice,
  ]);

  const handleProceedToCheckout = () => {
    if (!uploadedPhoto) return;

    const oriented = formatOrientedDimensions(
      selectedSize,
      uploadedPhoto.orientation,
    );
    const hasInscription =
      includePetInscription && Boolean(petInscriptionName.trim());

    const draft = {
      product_id: productId,
      generation_job_id: null,
      selected_variant_id: "fotolienzo-direct",
      pet_photo_url: uploadedPhoto.hdUrl,
      generated_art_url: uploadedPhoto.previewUrl,
      unit_price: currentUnitPrice,
      customizations: {
        product_type: "fotolienzo",
        orientation: uploadedPhoto.orientation,
        source_dimensions: {
          width: uploadedPhoto.width,
          height: uploadedPhoto.height,
        },
        crop_position: {
          x: Number(cropPosition.x.toFixed(4)),
          y: Number(cropPosition.y.toFixed(4)),
        },
        theme_id: "fotolienzo",
        theme_name: "Fotolienzo Personalizado",
        size_id: selectedSize.id,
        size_label: `${oriented.cmDimensions} (${oriented.inchDimensions})`,
        cm_dimensions: oriented.cmDimensions,
        dpi: selectedSize.dpi || 300,
        finish_mode: "full-bleed",
        finish_label: "Lienzo Completo (Full Bleed)",
        frame_id: selectedFrame.id,
        frame_name: selectedFrame.name,
        frame_price_pen: selectedFrame.priceModifierPen || 0,
        catalog_discount_label: selectedSize.isPromoApplied
          ? selectedSize.promoCampaignLabel || selectedSize.promoBadgeLabel || null
          : null,
        catalog_discount_pen: selectedSize.isPromoApplied
          ? selectedSize.promoDiscountPen || 0
          : 0,
        original_size_price_pen:
          selectedSize.originalPricePen ?? selectedSize.pricePen,
        allow_coupon_stacking: selectedSize.isPromoApplied
          ? Boolean(selectedSize.allowCouponStacking)
          : true,
        pet_count: 1,
        master_art_url: uploadedPhoto.hdUrl,
        pet_inscription: hasInscription
          ? {
              enabled: true,
              pet_name: petInscriptionName.trim(),
              color: petInscriptionColor,
              style: `brush-${petInscriptionColor}-diagonal`,
            }
          : null,
      },
      coupon: effectiveAppliedCoupon
        ? {
            ...effectiveAppliedCoupon,
            discountAmount: couponDiscountPen,
          }
        : null,
    };

    trackBeginCheckout({
      value: currentUnitPrice,
      characterId: "fotolienzo",
      characterName: "Fotolienzo Personalizado",
      sizeLabel: oriented.cmDimensions,
      frameName: selectedFrame.name,
    });

    const cartPayload = {
      product_id: draft.product_id,
      generation_job_id: draft.generation_job_id,
      selected_variant_id: draft.selected_variant_id,
      pet_photo_url: draft.pet_photo_url,
      generated_art_url: draft.generated_art_url,
      unit_price: draft.unit_price,
      customizations: draft.customizations,
    };

    if (editingCartItemId) {
      updateCartItem(editingCartItemId, cartPayload, {
        openDrawer: true,
        coupon: draft.coupon,
      });
      setEditingCartItemId(null);
      try {
        const cleanUrl = new URL(window.location.href);
        cleanUrl.searchParams.delete("editCartItem");
        window.history.replaceState({}, "", cleanUrl.toString());
      } catch {}
    } else {
      addItemToCart(cartPayload, {
        openDrawer: false,
        coupon: draft.coupon,
      });
      setPostAddModalItem({
        imageUrl: uploadedPhoto.previewUrl,
        title: "Fotolienzo Personalizado",
        subtitle: `${oriented.cmDimensions} · ${selectedFrame.name}`,
        pricePen: finalPriceWithCoupon,
        petName: hasInscription ? petInscriptionName.trim() : null,
      });
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#FFFBF2] text-[#141414]">
      <Header />
      <StudioFormatBar active="fotolienzo" />

      <main className="flex-1 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 sm:py-6 w-full space-y-5">
        {/* Barra Genérica Persistente de Creaciones Guardadas (navega entre los 3 productos sin perder avance) */}
        <SavedCreationsBar
          currentProduct="fotolienzo"
          activeJobId={activeDraftId}
          isActiveInStage={step === 2 && Boolean(uploadedPhoto)}
          refreshKey={activeDraftId}
          className="mb-1"
          onSelectCreation={(item: SavedStudioCreation) => {
            setActiveDraftId(item.jobId);
            setUploadedPhoto({
              hdUrl: item.petImageUrl || item.fusedResultUrl,
              previewUrl: item.fusedResultUrl,
              width: item.fotolienzoMeta?.width || 2400,
              height: item.fotolienzoMeta?.height || 3600,
              orientation: item.fotolienzoMeta?.orientation || "portrait",
            });
            setIncludePetInscription(Boolean(item.includePetInscription));
            setPetInscriptionName(item.petInscriptionName || "");
            if (item.selectedPrintPresetId) {
              const matchedSize = catalogSizes.find(
                (s) => s.id === item.selectedPrintPresetId,
              );
              if (matchedSize) setSelectedSize(matchedSize);
            }
            if (item.selectedFrameId) {
              const matchedFrame = catalogFrames.find(
                (f) => f.id === item.selectedFrameId,
              );
              if (matchedFrame) setSelectedFrame(matchedFrame);
            }
            setStep(2);
          }}
          onRemoveCreation={(removedId) => {
            if (activeDraftId === removedId) {
              setActiveDraftId(null);
              handleStartFresh();
            }
          }}
          onNewCreation={() => {
            setActiveDraftId(null);
            handleStartFresh();
          }}
          newLabel="Nueva foto"
        />

        {/* Encabezado Compacto */}
        {step === 1 ? (
          <div className="max-w-2xl mx-auto space-y-2.5 text-center">
            <h1 className="font-serif text-2xl sm:text-3xl font-bold text-[#174B3D] tracking-tight">
              Fotolienzo Personalizado
            </h1>
            <p className="text-xs sm:text-sm text-stone-600">
              Sube tu foto favorita y la imprimimos en lienzo canvas a 300 DPI.
            </p>
            <div className="flex items-center justify-center gap-2 pt-1">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold bg-[#174B3D] text-white">
                <span className="w-4 h-4 rounded-full bg-[#c6a26c] text-[#174B3D] flex items-center justify-center text-[10px] font-extrabold">
                  1
                </span>
                <span>Sube tu foto</span>
              </span>
              <span className="w-4 h-px bg-[#D9C7AE]" />
              <button
                type="button"
                disabled={!uploadedPhoto}
                onClick={() => uploadedPhoto && setStep(2)}
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold transition-all ${
                  uploadedPhoto
                    ? "bg-white border border-[#D9C7AE] text-[#174B3D] hover:bg-[#FAF0E4] cursor-pointer"
                    : "bg-cream-100 border border-cream-200 text-stone-400 cursor-not-allowed"
                }`}
              >
                <span className="w-4 h-4 rounded-full bg-stone-200 text-stone-600 flex items-center justify-center text-[10px] font-extrabold">
                  2
                </span>
                <span>Personaliza</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h1 className="font-serif text-2xl sm:text-3xl font-bold text-[#174B3D] tracking-tight leading-tight">
              Fotolienzo Personalizado
            </h1>

            <div className="flex items-center gap-2">
              <ChangePhotoButton
                className="hidden lg:inline-flex"
                onClick={() => {
                  setStep(1);
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
              />

              <span className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-bold bg-[#174B3D] text-white">
                <span className="w-4 h-4 rounded-full bg-[#c6a26c] text-[#174B3D] flex items-center justify-center text-[10px] font-extrabold">
                  2
                </span>
                <span>Personaliza y ordena</span>
              </span>
            </div>
          </div>
        )}

        {/* ================================================================= */}
        {/* PASO 1: SUBIR FOTOGRAFÍA EN ALTA CALIDAD + VALIDAR RESOLUCIÓN    */}
        {/* ================================================================= */}
        {step === 1 && (
          <div className="max-w-3xl mx-auto space-y-6">
            <div className="bg-white border border-[#E8DEC8] rounded-3xl p-6 sm:p-8 shadow-soft space-y-6">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => handleFileSelected(e.target.files?.[0])}
                className="hidden"
              />

              {uploadError && (
                <div
                  role="alert"
                  className="p-4 rounded-2xl bg-red-50 border border-red-200 flex items-start gap-3 text-xs sm:text-sm text-red-800"
                >
                  <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
                  <div className="space-y-1 flex-1">
                    <p className="font-bold">Revisa la fotografía elegida</p>
                    <p className="text-xs leading-relaxed">{uploadError}</p>
                  </div>
                </div>
              )}

              {!uploadedPhoto || isUploading ? (
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => !isUploading && fileInputRef.current?.click()}
                  onKeyDown={(e) => {
                    if (
                      (e.key === "Enter" || e.key === " ") &&
                      !isUploading
                    ) {
                      e.preventDefault();
                      fileInputRef.current?.click();
                    }
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDragging(true);
                  }}
                  onDragLeave={() => setIsDragging(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setIsDragging(false);
                    if (!isUploading) {
                      handleFileSelected(e.dataTransfer.files?.[0]);
                    }
                  }}
                  className={`relative rounded-3xl border-2 border-dashed p-8 sm:p-14 text-center transition-all cursor-pointer flex flex-col items-center justify-center gap-4 ${
                    isDragging
                      ? "border-[#174B3D] bg-[#174B3D]/5 scale-[1.01]"
                      : "border-[#D9C7AE] bg-[#FFFBF2]/70 hover:border-[#174B3D] hover:bg-[#FAF0E4]/40"
                  }`}
                >
                  {isUploading ? (
                    <>
                      <div className="w-16 h-16 rounded-2xl bg-[#174B3D]/10 text-[#174B3D] flex items-center justify-center">
                        <Loader2 className="w-8 h-8 animate-spin" />
                      </div>
                      <div className="space-y-1">
                        <p className="font-serif text-xl font-bold text-[#174B3D]">
                          Subiendo y verificando calidad de impresión...
                        </p>
                        <p className="text-xs text-stone-500">
                          Conservando la resolución original para tu lienzo
                          canvas a 300 DPI.
                        </p>
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="w-16 h-16 rounded-2xl bg-[#174B3D] text-[#f0d59c] flex items-center justify-center shadow-md">
                        <Upload className="w-7 h-7" />
                      </div>
                      <div className="space-y-1.5">
                        <p className="font-serif text-xl sm:text-2xl font-bold text-[#174B3D]">
                          Haz clic o arrastra tu fotografía aquí
                        </p>
                        <p className="text-xs sm:text-sm text-stone-600 max-w-md mx-auto">
                          Sube la foto original en alta calidad (JPG, PNG o WEBP
                          hasta 50 MB). Puedes subir a tu mascota sola o contigo.
                        </p>
                      </div>
                      <span className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-[#174B3D] text-white text-xs sm:text-sm font-bold shadow-sm">
                        <Camera className="w-4 h-4 text-[#f0d59c]" />
                        <span>Seleccionar fotografía</span>
                      </span>
                      <button
                        type="button"
                        onClick={async (e) => {
                          e.stopPropagation();
                          if (isUploading) return;
                          try {
                            const res = await fetch("/samples/dog-sample.jpg");
                            const blob = await res.blob();
                            const sampleFile = new File(
                              [blob],
                              "mascota-ejemplo.jpg",
                              { type: blob.type || "image/jpeg" },
                            );
                            await handleFileSelected(sampleFile);
                          } catch {
                            setUploadError(
                              "No se pudo cargar la foto de ejemplo. Sube una imagen desde tu dispositivo.",
                            );
                          }
                        }}
                        className="text-xs font-semibold text-[#174B3D] hover:underline underline-offset-4 cursor-pointer pt-1"
                      >
                        ¿Sin foto a la mano? Probar con foto de ejemplo
                      </button>
                    </>
                  )}
                </div>
              ) : (
                <div className="space-y-6 animate-in fade-in duration-200">
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
                    <div className="md:col-span-6">
                      <div className="relative rounded-2xl overflow-hidden border border-[#E8DEC8] bg-stone-100 shadow-sm aspect-[4/3] flex items-center justify-center">
                        <img
                          src={uploadedPhoto.previewUrl}
                          alt="Fotografía cargada para tu Fotolienzo"
                          className="w-full h-full object-contain bg-[#F5EFE6]"
                        />
                      </div>
                    </div>

                    <div className="md:col-span-6 space-y-4">
                      <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                        <span>Fotografía verificada para imprenta</span>
                      </div>

                      <div className="space-y-2">
                        <h2 className="font-serif text-2xl font-bold text-[#174B3D]">
                          ¡Lista para convertirse en cuadro!
                        </h2>
                        <p className="text-xs sm:text-sm text-stone-600 leading-relaxed">
                          Hemos validado la nitidez de tu archivo y adaptado
                          automáticamente el lienzo a la orientación de tu
                          fotografía.
                        </p>
                      </div>

                      <div className="p-3.5 rounded-2xl bg-[#FFFBF2] border border-[#E8DEC8] space-y-2 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="text-stone-500">
                            Resolución detectada:
                          </span>
                          <span className="font-bold text-stone-900">
                            {uploadedPhoto.width} × {uploadedPhoto.height} px
                          </span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-stone-500">
                            Orientación automática:
                          </span>
                          <span className="font-bold text-[#174B3D]">
                            {getOrientationLabel(uploadedPhoto.orientation)}
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            setStep(2);
                            window.scrollTo({ top: 0, behavior: "smooth" });
                          }}
                          className="flex-1 py-3.5 px-6 rounded-full bg-[#174B3D] hover:bg-[#134034] text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 shadow-soft transition-all cursor-pointer"
                        >
                          <span>Continuar</span>
                          <ArrowRight className="w-4 h-4 text-[#c6a26c]" />
                        </button>

                        <button
                          type="button"
                          disabled={isUploading}
                          onClick={() => fileInputRef.current?.click()}
                          className="py-3.5 px-5 rounded-full bg-white hover:bg-[#FAF0E4] border border-[#D9C7AE] text-[#174B3D] text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                          <span>Cambiar foto</span>
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Consejos de Calidad para Fotolienzo */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-4 border-t border-cream-200 text-xs">
                <div className="p-3.5 rounded-2xl bg-[#FFFBF2] border border-[#E8DEC8] space-y-1">
                  <p className="font-bold text-[#174B3D]">
                    1. Foto original sin recortes
                  </p>
                  <p className="text-[11px] text-stone-600 leading-relaxed">
                    Evita capturas de pantalla para mantener cada detalle nítido
                    al imprimir en gran formato.
                  </p>
                </div>
                <div className="p-3.5 rounded-2xl bg-[#FFFBF2] border border-[#E8DEC8] space-y-1">
                  <p className="font-bold text-[#174B3D]">
                    2. Buena luz y enfoque
                  </p>
                  <p className="text-[11px] text-stone-600 leading-relaxed">
                    Las fotos con luz natural lucen espectaculares sobre la
                    textura mate del lienzo canvas.
                  </p>
                </div>
                <div className="p-3.5 rounded-2xl bg-[#FFFBF2] border border-[#E8DEC8] space-y-1">
                  <p className="font-bold text-[#174B3D]">
                    3. Orientación automática
                  </p>
                  <p className="text-[11px] text-stone-600 leading-relaxed">
                    Si tu foto es horizontal o vertical, el cuadro y sus
                    medidas se ajustan automáticamente.
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ================================================================= */}
        {/* PASO 2: PERSONALIZAR MEDIDAS, MARCO Y DETALLES DE LA ORDEN         */}
        {/* ================================================================= */}
        {step === 2 && uploadedPhoto && (
          <div className="space-y-6 animate-in fade-in duration-300">
            {editingCartItemId && (
              <div className="px-4 py-2.5 rounded-2xl bg-[#174B3D]/10 border border-[#174B3D]/25 flex items-center justify-between gap-3 text-xs text-[#174B3D]">
                <span className="font-semibold">
                  Editando un Fotolienzo de tu carrito · Ajusta medida, marco o
                  nombre y guarda los cambios.
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setEditingCartItemId(null);
                    try {
                      const cleanUrl = new URL(window.location.href);
                      cleanUrl.searchParams.delete("editCartItem");
                      window.history.replaceState({}, "", cleanUrl.toString());
                    } catch {}
                  }}
                  className="font-bold underline shrink-0 cursor-pointer"
                >
                  Cancelar edición
                </button>
              </div>
            )}

            {/* MOBILE APP-SHELL UX (idéntico a Estilos Personalizados en < lg) */}
            <MobileFotolienzoAppShell
              imageUrl={uploadedPhoto.previewUrl}
              alt="Vista previa de tu Fotolienzo personalizado"
              orientation={uploadedPhoto.orientation}
              photoDimensions={{
                width: uploadedPhoto.width,
                height: uploadedPhoto.height,
              }}
              cropPosition={cropPosition}
              onChangeCropPosition={setCropPosition}
              catalogSizes={catalogSizes}
              selectedSize={selectedSize}
              onSelectSize={(preset) => setSelectedSize(preset)}
              catalogFrames={catalogFrames}
              selectedFrame={selectedFrame}
              onSelectFrame={(frame) => setSelectedFrame(frame)}
              onPreviewFrame={(frame) => setPreviewFrame(frame)}
              includePetInscription={includePetInscription}
              onTogglePetInscription={(enabled) =>
                setIncludePetInscription(enabled)
              }
              petInscriptionName={petInscriptionName}
              onChangePetInscriptionName={(val) => setPetInscriptionName(val)}
              petInscriptionColor={petInscriptionColor}
              onChangePetInscriptionColor={(c) => setPetInscriptionColor(c)}
              unitPrice={discountResolution.effectiveSubtotal}
              basePricePen={selectedSize.pricePen}
              compareAtPricePen={selectedSize.compareAtPricePen}
              appliedCoupon={effectiveAppliedCoupon}
              couponDiscountPen={couponDiscountPen}
              nonStackablePromoSavings={
                discountResolution.nonStackablePromoSavings
              }
              couponValidationSubtotal={
                discountResolution.validationSubtotalForCoupon
              }
              couponReplacedPromo={couponReplacedPromo}
              extraSavingsOverPromo={discountResolution.extraSavingsOverPromo}
              onApplyCoupon={(coupon) => setAppliedCoupon(coupon)}
              onRemoveCoupon={() => setAppliedCoupon(null)}
              onChangePhoto={() => {
                setStep(1);
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}
              onOpenShareModal={() => setShowSocialShareModal(true)}
              onContinue={handleProceedToCheckout}
              ctaLabel={
                editingCartItemId
                  ? "Guardar cambios"
                  : "Agregar al carrito"
              }
            />

            {/* DESKTOP 2-COLUMN LAYOUT (lg+) */}
            <div className="hidden lg:grid lg:grid-cols-12 gap-6 lg:gap-8 items-start">
              {/* Columna Izquierda: Visor Protagonista (Sticky en Desktop) */}
              <div className="lg:col-span-7 lg:sticky lg:top-24">
                <CanvasStagePreview
                  imageUrl={uploadedPhoto.previewUrl}
                  alt="Vista previa de tu Fotolienzo personalizado"
                  orientation={uploadedPhoto.orientation}
                  photoDimensions={{
                    width: uploadedPhoto.width,
                    height: uploadedPhoto.height,
                  }}
                  cropPosition={cropPosition}
                  onChangeCropPosition={setCropPosition}
                  selectedSize={selectedSize}
                  allSizes={catalogSizes}
                  onSelectSize={(preset) => setSelectedSize(preset)}
                  selectedFrame={selectedFrame}
                  petInscription={{
                    enabled: includePetInscription,
                    petName: petInscriptionName,
                    color: petInscriptionColor,
                  }}
                />
              </div>

              {/* Columna Derecha: Configurador por Pasos (1. Medida · 2. Marco · 3. Nombre · Resumen) */}
              <div className="lg:col-span-5 space-y-4">
                <div className="flex items-center justify-between gap-2 px-0.5">
                  <h2 className="font-serif text-2xl font-bold text-stone-900 leading-tight">
                    Personaliza tu fotolienzo
                  </h2>
                </div>

                {/* Card 1: Medida */}
                <SizeSelectorGrid
                  sizes={catalogSizes}
                  selectedSize={selectedSize}
                  frameModifierPen={selectedFrame?.priceModifierPen || 0}
                  onSelect={(preset) => setSelectedSize(preset)}
                  orientation={uploadedPhoto.orientation}
                />

                {/* Card 2: Marco */}
                <FrameSelectorList
                  frames={catalogFrames}
                  selectedFrame={selectedFrame}
                  onSelect={(frame) => setSelectedFrame(frame)}
                  onPreviewFrame={(frame) => setPreviewFrame(frame)}
                />

                {/* Card 3: Nombre en el lienzo (Opcional · Componente genérico compartido) */}
                <PetInscriptionCard
                  enabled={includePetInscription}
                  name={petInscriptionName}
                  color={petInscriptionColor}
                  onToggle={setIncludePetInscription}
                  onChangeName={setPetInscriptionName}
                  onChangeColor={setPetInscriptionColor}
                  maxLength={24}
                />

                <OrderSummaryCard
                  productPriceLabel="Precio del fotolienzo:"
                  unitPrice={discountResolution.effectiveSubtotal}
                  compareAtPricePen={selectedSize.compareAtPricePen}
                  frameModifierPen={selectedFrame?.priceModifierPen || 0}
                  basePricePen={selectedSize.pricePen}
                  promoBadgeLabel={selectedSize.promoBadgeLabel}
                  promoCampaignLabel={selectedSize.promoCampaignLabel}
                  nonStackablePromoSavings={
                    discountResolution.nonStackablePromoSavings
                  }
                  couponValidationSubtotal={
                    discountResolution.validationSubtotalForCoupon
                  }
                  couponReplacedPromo={couponReplacedPromo}
                  extraSavingsOverPromo={
                    discountResolution.extraSavingsOverPromo
                  }
                  appliedCoupon={
                    effectiveAppliedCoupon
                      ? {
                          ...effectiveAppliedCoupon,
                          discountAmount: couponDiscountPen,
                        }
                      : null
                  }
                  couponDiscountPen={couponDiscountPen}
                  onApplyCoupon={(coupon) => setAppliedCoupon(coupon)}
                  onRemoveCoupon={() => setAppliedCoupon(null)}
                  onContinue={handleProceedToCheckout}
                  continueLabel={
                    editingCartItemId
                      ? "Guardar cambios en el carrito"
                      : "Agregar al carrito"
                  }
                  extraActions={
                    <WhatsappAssistButton
                      variant="compact"
                      context={{
                        stage: "studio",
                        productType: "fotolienzo",
                        orientation: uploadedPhoto.orientation,
                        sizeLabel: formatOrientedDimensions(
                          selectedSize,
                          uploadedPhoto.orientation,
                        ).cmDimensions,
                        frameName: selectedFrame?.name || "Canvas - Estilo 3D",
                        petName:
                          includePetInscription && petInscriptionName.trim()
                            ? petInscriptionName.trim()
                            : null,
                        promoBadge:
                          !couponReplacedPromo && selectedSize.promoBadgeLabel
                            ? `${selectedSize.promoBadgeLabel}${
                                selectedSize.promoCampaignLabel
                                  ? ` · ${selectedSize.promoCampaignLabel}`
                                  : ""
                              }`
                            : null,
                        couponCode: effectiveAppliedCoupon?.code || null,
                        pricePen: finalPriceWithCoupon,
                      }}
                    />
                  }
                />

                {/* Tarjeta secundaria limpia: Compartir fotolienzo */}
                <div className="bg-white border border-cream-200 rounded-2xl px-4 py-3 shadow-2xs flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-8 h-8 rounded-xl bg-[#FAF5EB] border border-[#E8DEC8] flex items-center justify-center shrink-0">
                      <Share2 className="w-3.5 h-3.5 text-[#94713F]" />
                    </div>
                    <div className="min-w-0 leading-tight">
                      <h4 className="text-xs font-bold text-stone-900 truncate">
                        ¿Quieres mostrarlo antes?
                      </h4>
                      <p className="text-[11px] text-stone-500 truncate mt-0.5">
                        Comparte cómo quedaría tu cuadro
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowSocialShareModal(true)}
                    className="shrink-0 py-1.5 px-3.5 rounded-full bg-[#FAF5EB] hover:bg-[#F2E7D3] border border-[#D9C7AE] text-[#174B3D] text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Share2 className="w-3.5 h-3.5 text-[#94713F]" />
                    <span>Compartir</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Modal Genérico de Vista Previa Ampliada del Marco */}
        <FramePreviewModal
          frame={previewFrame}
          selectedFrameId={selectedFrame.id}
          onSelect={(frame) => setSelectedFrame(frame)}
          onClose={() => setPreviewFrame(null)}
        />

        {/* Modal de Tarjeta Editorial Compartible para Redes Sociales */}
        {uploadedPhoto && (
          <SocialShareModal
            isOpen={showSocialShareModal}
            onClose={() => setShowSocialShareModal(false)}
            artworkUrl={uploadedPhoto.previewUrl}
            petImageUrl={null}
            themeName="Fotolienzo Personalizado"
            characterId="fotolienzo"
            productType="fotolienzo"
            petName={
              includePetInscription && petInscriptionName.trim()
                ? petInscriptionName.trim()
                : null
            }
            petNameColor={petInscriptionColor}
            selectedFrame={selectedFrame}
            cropPosition={cropPosition}
            canvasAspectRatio={(() => {
              const o = formatOrientedDimensions(
                selectedSize,
                uploadedPhoto.orientation,
              );
              return o.widthCm / Math.max(1, o.heightCm);
            })()}
            sizeLabel={
              formatOrientedDimensions(selectedSize, uploadedPhoto.orientation)
                .cmDimensions
            }
          />
        )}

        {/* Modal de Decisión Rápida tras continuar: Ir a pagar ahora o seguir agregando */}
        <PostAddToCartModal
          open={Boolean(postAddModalItem)}
          item={postAddModalItem}
          cartItemCount={cartItemCount}
          onClose={() => setPostAddModalItem(null)}
          onGoToCheckout={() => {
            setPostAddModalItem(null);
            router.push("/checkout");
          }}
          onContinueShopping={() => {
            setPostAddModalItem(null);
            setStep(1);
            window.scrollTo({ top: 0, behavior: "smooth" });
          }}
          onOpenCartDrawer={() => {
            setPostAddModalItem(null);
            openCartDrawer();
          }}
        />

        {/* Modal de Inicio de Sesión Requerido antes de Checkout */}
        {showAuthGateModal && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4 animate-in fade-in duration-200"
            onClick={() => setShowAuthGateModal(false)}
            role="dialog"
            aria-modal="true"
            aria-labelledby="fotolienzo-auth-modal-title"
          >
            <div
              className="relative w-full max-w-md rounded-3xl bg-[#FFFBF2] border border-[#E8DEC8] shadow-2xl p-6 sm:p-7 space-y-5"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                onClick={() => setShowAuthGateModal(false)}
                aria-label="Cerrar"
                className="absolute top-4 right-4 p-2 rounded-full bg-white border border-[#E8DEC8] text-stone-500 hover:text-stone-900 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>

              <div className="space-y-2 text-center pt-1">
                <div className="w-12 h-12 rounded-2xl bg-[#174B3D]/10 border border-[#c6a26c]/40 text-[#174B3D] flex items-center justify-center mx-auto">
                  <ShoppingBag className="w-5 h-5 text-[#94713F]" />
                </div>
                <h3
                  id="fotolienzo-auth-modal-title"
                  className="font-serif text-xl sm:text-2xl font-semibold text-[#174B3D]"
                >
                  Inicia sesión para ordenar tu cuadro
                </h3>
                <p className="text-xs sm:text-sm text-stone-600 leading-relaxed">
                  Para completar tu pedido y hacer seguimiento en vivo paso a
                  paso, inicia sesión o crea tu cuenta en segundos.
                </p>
              </div>

              <div className="rounded-2xl bg-white border border-[#E8DEC8] p-3.5 space-y-2 text-xs text-stone-700">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#174B3D] shrink-0" />
                  <span>
                    Tu fotografía, medida y marco elegidos ya están guardados
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#174B3D] shrink-0" />
                  <span>
                    Al iniciar sesión pasarás directo a finalizar tu orden
                  </span>
                </div>
              </div>

              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={() =>
                    router.push(
                      `/auth/login?callbackUrl=${encodeURIComponent("/checkout")}`,
                    )
                  }
                  className="w-full py-3.5 px-5 rounded-full bg-[#174B3D] hover:bg-[#134034] text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 shadow-soft transition-all cursor-pointer"
                >
                  <span>Iniciar sesión o continuar con Google</span>
                  <ArrowRight className="w-4 h-4 text-[#c6a26c]" />
                </button>

                <button
                  type="button"
                  onClick={() =>
                    router.push(
                      `/auth/register?callbackUrl=${encodeURIComponent("/checkout")}`,
                    )
                  }
                  className="w-full py-3 px-5 rounded-full bg-white hover:bg-cream-100 border border-[#E8DEC8] text-[#174B3D] text-xs font-bold transition-colors cursor-pointer"
                >
                  Crear cuenta nueva gratis
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Puerta de correo de primera vez para Fotolienzo (solo si no existe correo conocido ni sesión) */}
        <LeadEmailGateModal
          isOpen={showLeadEmailGate}
          previewImageUrl={uploadedPhoto?.previewUrl || null}
          badgeText="¡Tu Fotolienzo está listo!"
          headingText="¿A qué correo guardamos tu Fotolienzo?"
          ctaLabel="Ver mi Fotolienzo ahora"
          onSubmitEmail={handleLeadEmailGateSubmit}
        />
      </main>
    </div>
  );
}

export default function FotolienzoPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex flex-col items-center justify-center bg-[#FFFBF2] px-4 text-center space-y-3">
          <h1 className="font-serif text-2xl sm:text-3xl font-bold text-[#174B3D] tracking-tight leading-tight">
            Fotolienzo Personalizado de Mascotas 300 DPI
          </h1>
          <p className="text-xs sm:text-sm text-stone-600 max-w-md">
            Sube tu foto favorita y la imprimimos en lienzo canvas 100% algodón a 300 DPI en bastidor 3D o marco de galería.
          </p>
          <div className="inline-flex items-center text-xs text-stone-500 pt-1">
            <Loader2 className="w-4 h-4 animate-spin mr-2 text-[#174B3D]" />
            <span>Cargando estudio de Fotolienzo...</span>
          </div>
        </div>
      }
    >
      <FotolienzoStudioContent />
    </Suspense>
  );
}
