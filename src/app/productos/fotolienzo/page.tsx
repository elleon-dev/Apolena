"use client";

import React, { Suspense, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Camera,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Heart,
  ImageIcon,
  Loader2,
  PawPrint,
  RefreshCw,
  Star,
  Users,
} from "lucide-react";
import { Header } from "@/components/Header";
import { StorefrontPromoBar } from "@/components/StorefrontPromoBar";
import { useCart } from "@/components/CartProvider";
import { loadStoredCart } from "@/lib/cart";
import { FramePreviewModal } from "@/components/canvas/FramePreviewModal";
import { CustomizeStepView } from "@/components/studio/CustomizeStepView";
import { CommunityCreationsSection } from "@/components/studio/CommunityCreationsSection";
import { ProductTrustSections } from "@/components/studio/ProductTrustSections";
import {
  isFotolienzoCreation,
  loadSavedCreations,
  upsertSavedCreation,
} from "@/lib/studio-drafts";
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
const MAX_UPLOAD_BYTES = 50 * 1024 * 1024; // 50 MB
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

interface PromoMetaState {
  promoTitle: string | null;
  promoSubtitle: string | null;
  discountBadgeText: string | null;
  headerPromoBannerText: string | null;
}

const FOTOLIENZO_SHOWCASE_IMAGES = [
  {
    url: "/images/fotolienzo/fotolienzo-home.webp",
    label: "Fotolienzo Personalizado en sala",
  },
  {
    url: "/images/fotolienzo/bastidor-3d.jpg",
    label: "Acabado Bastidor 3D sin marco",
  },
  {
    url: "/images/fotolienzo/marco-negro.jpg",
    label: "Fotolienzo con marco negro",
  },
  {
    url: "/images/fotolienzo/marco-natural.jpg",
    label: "Fotolienzo con marco madera natural",
  },
  {
    url: "/images/fotolienzo/marco-blanco.jpg",
    label: "Fotolienzo con marco blanco",
  },
  {
    url: "/images/fotolienzo/marco-gold.jpg",
    label: "Fotolienzo con marco dorado",
  },
] as const;

const FOTOLIENZO_WORKS_WITH = [
  { id: "pets", label: "Mascotas", icon: PawPrint },
  { id: "family", label: "Dueños y familia", icon: Users },
  { id: "couples", label: "Parejas", icon: Heart },
  { id: "moments", label: "Viajes y momentos", icon: ImageIcon },
] as const;

function resolvePromoMetaFromProduct(product?: ProductRecord): PromoMetaState {
  const cfg = product?.customization_config;
  const rawSizes =
    Array.isArray(cfg?.sizes) && cfg.sizes.length > 0
      ? cfg.sizes
      : PRINT_PRESETS;
  const resolved = applyPricingDiscountToSizes(rawSizes, cfg?.pricingDiscount);
  const discounted = resolved.find((s) => s.isPromoApplied);

  if (!discounted) {
    return {
      promoTitle: null,
      promoSubtitle: null,
      discountBadgeText: null,
      headerPromoBannerText: null,
    };
  }

  const rawBadge = (discounted.promoBadgeLabel || "30%")
    .replace(/^-/, "")
    .replace(/\s*OFF$/i, "")
    .trim();
  const title =
    cfg?.pricingDiscount?.label?.trim() ||
    discounted.promoCampaignLabel?.trim() ||
    "Promo de Lanzamiento";

  return {
    promoTitle: title,
    promoSubtitle: `${rawBadge} de descuento + delivery incluido en Lima`,
    discountBadgeText: `${rawBadge} de descuento`,
    headerPromoBannerText: `${title} (${discounted.promoBadgeLabel || rawBadge}) · Delivery incluido Lima`,
  };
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
  const { addItem: addItemToCart, updateItem: updateCartItem } = useCart();
  const searchParams = useSearchParams();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [step, setStep] = useState<1 | 2>(1);
  const [editingCartItemId, setEditingCartItemId] = useState<string | null>(
    null,
  );
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadedPhoto, setUploadedPhoto] =
    useState<UploadedFotolienzoPhoto | null>(null);
  const [activeDraftId, setActiveDraftId] = useState<string | null>(null);

  // Galería Hero con autoplay infinito (idéntica a /producto/[slug])
  const [activeHeroIdx, setActiveHeroIdx] = useState(0);
  const [isHeroHovered, setIsHeroHovered] = useState(false);
  const [autoplayTick, setAutoplayTick] = useState(0);

  // Catálogo dinámico desde PostgreSQL (`fotolienzo`)
  const [productId, setProductId] = useState<string>(
    DEFAULT_FOTOLIENZO_PRODUCT_ID,
  );
  const [catalogSizes, setCatalogSizes] =
    useState<ResolvedPrintPreset[]>(PRINT_PRESETS);
  const [catalogFrames, setCatalogFrames] =
    useState<FrameOption[]>(FRAME_OPTIONS);
  const [promoMeta, setPromoMeta] = useState<PromoMetaState>({
    promoTitle: null,
    promoSubtitle: null,
    discountBadgeText: null,
    headerPromoBannerText: null,
  });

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

  // Personalización opcional de nombre en el lienzo (desactivado por defecto)
  const [includePetInscription, setIncludePetInscription] = useState(false);
  const [petInscriptionName, setPetInscriptionName] = useState("");
  const [petInscriptionColor, setPetInscriptionColor] =
    useState<PetInscriptionColorId>(DEFAULT_PET_INSCRIPTION_COLOR);
  const [cropPosition, setCropPosition] = useState<CropPosition>(
    DEFAULT_CROP_POSITION,
  );

  // Autoplay infinito suave entre las vistas del Fotolienzo (se pausa en hover)
  useEffect(() => {
    if (step !== 1 || isHeroHovered) return;
    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (prefersReduced) return;

    const timer = window.setInterval(() => {
      setActiveHeroIdx(
        (prev) => (prev + 1) % FOTOLIENZO_SHOWCASE_IMAGES.length,
      );
    }, 3800);

    return () => window.clearInterval(timer);
  }, [step, isHeroHovered, autoplayTick]);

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

  // Responder a parámetros explícitos (?editCartItem=, ?draft=, ?step=1, ?step=2)
  useEffect(() => {
    const editId = searchParams.get("editCartItem");
    const draftIdParam = searchParams.get("draft");
    const stepParam = searchParams.get("step");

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
    } else if (stepParam === "2") {
      try {
        const raw = sessionStorage.getItem(FOTOLIENZO_STATE_STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed?.photo?.hdUrl && parsed?.photo?.previewUrl) {
            setUploadedPhoto(parsed.photo);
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
            setStep(2);
          }
        }
      } catch {}
    } else if (stepParam === "1") {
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams, hydrateFromCartItem, handleStartFresh]);

  useEffect(() => {
    if (!editingCartItemId) return;
    const found = loadStoredCart().items.find(
      (it) => it.id === editingCartItemId,
    );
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

  // Cargar catálogo oficial y campaña promocional vigente de `fotolienzo`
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
          setPromoMeta(resolvePromoMetaFromProduct(fotoProduct));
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
    } catch {}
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

  // Mantener sincronizado el borrador actual de Fotolienzo
  useEffect(() => {
    if (!uploadedPhoto) return;
    const draftId =
      activeDraftId ||
      `fotolienzo-${uploadedPhoto.width}x${uploadedPhoto.height}`;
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
          `Esta fotografía mide ${dims.width} × ${dims.height} px y se vería pixelada al imprimirla. Sube la foto original en alta resolución (mínimo ${MIN_SHORT_SIDE_PX} × ${MIN_LONG_SIDE_PX} px).`,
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

      // Avanzar directamente a Personalizar sin generar preview IA
      setStep(2);
      if (typeof window !== "undefined") {
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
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
  const originalUnitPricePen =
    selectedSize?.isPromoApplied &&
    selectedSize.originalPricePen &&
    selectedSize.originalPricePen > selectedSize.pricePen
      ? selectedSize.originalPricePen + (selectedFrame?.priceModifierPen || 0)
      : null;

  const handleProceedToCheckout = () => {
    if (!uploadedPhoto) return;

    const oriented = formatOrientedDimensions(
      selectedSize,
      uploadedPhoto.orientation,
    );
    const hasInscription =
      includePetInscription && Boolean(petInscriptionName.trim());

    const cartPayload = {
      product_id: productId,
      generation_job_id: null,
      selected_variant_id: "fotolienzo-direct",
      pet_photo_url: uploadedPhoto.hdUrl,
      generated_art_url: uploadedPhoto.previewUrl,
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
        cm_dimensions: oriented.cmDimensions,
        dpi: selectedSize.dpi || 300,
        finish_mode: "full-bleed",
        finish_label: "Lienzo Completo (Full Bleed)",
        frame_id: selectedFrame.id,
        frame_name: selectedFrame.name,
        frame_price_pen: selectedFrame.priceModifierPen || 0,
        catalog_discount_label: selectedSize.isPromoApplied
          ? selectedSize.promoCampaignLabel ||
            selectedSize.promoBadgeLabel ||
            null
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
    };

    trackBeginCheckout({
      value: currentUnitPrice,
      characterId: "fotolienzo",
      characterName: "Fotolienzo Personalizado",
      sizeLabel: oriented.cmDimensions,
      frameName: selectedFrame.name,
    });

    if (editingCartItemId) {
      updateCartItem(editingCartItemId, cartPayload, { openDrawer: false });
      setEditingCartItemId(null);
    } else {
      addItemToCart(cartPayload, { openDrawer: false });
    }

    router.push("/cart");
  };

  const hiddenFileInput = (
    <input
      ref={fileInputRef}
      type="file"
      accept="image/jpeg,image/png,image/webp"
      onChange={(e) => void handleFileSelected(e.target.files?.[0] || null)}
      className="hidden"
    />
  );

  // =========================================================================
  // PASO 2: PERSONALIZAR FOTOLIENZO (EXACTA ESTÉTICA DE /personalizar/[jobId])
  // =========================================================================
  if (step === 2 && uploadedPhoto) {
    return (
      <div className="min-h-screen flex flex-col bg-white text-[#111816]">
        {hiddenFileInput}
        <Header promoBannerText={promoMeta.headerPromoBannerText} />

        {promoMeta.promoTitle && (
          <StorefrontPromoBar
            title={promoMeta.promoTitle}
            subtitle={promoMeta.promoSubtitle}
            href={null}
          />
        )}

        {/* Barra superior de progreso 3 pasos limpia */}
        <div className="w-full bg-white border-b border-stone-200/80">
          <div className="max-w-[1160px] mx-auto px-4 sm:px-6 lg:px-8 py-3 flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => {
                setStep(1);
                if (typeof window !== "undefined") {
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }
              }}
              aria-label="Volver a subir foto"
              className="w-9 h-9 rounded-full border border-stone-200/90 bg-white hover:bg-stone-50 text-[#111816] flex items-center justify-center transition-colors cursor-pointer shrink-0"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <nav
              aria-label="Progreso de personalización"
              className="flex items-center gap-2 sm:gap-4 text-xs sm:text-[13px] font-medium overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            >
              <button
                type="button"
                onClick={() => setStep(1)}
                className="inline-flex items-center gap-1.5 text-stone-600 hover:text-[#111816] whitespace-nowrap cursor-pointer"
              >
                <span className="w-5 h-5 rounded-full bg-[#111816] text-white flex items-center justify-center">
                  <Check className="w-3 h-3 stroke-[3]" />
                </span>
                <span>Subir foto</span>
              </button>

              <span className="w-5 sm:w-9 h-px bg-stone-200 shrink-0" />

              <span className="inline-flex items-center gap-1.5 text-[#111816] font-bold whitespace-nowrap">
                <span className="w-5 h-5 rounded-full bg-[#111816] text-white text-[11px] font-bold flex items-center justify-center">
                  2
                </span>
                <span>Personalizar</span>
              </span>

              <span className="w-5 sm:w-9 h-px bg-stone-200 shrink-0" />

              <span className="inline-flex items-center gap-1.5 text-stone-400 whitespace-nowrap">
                <span className="w-5 h-5 rounded-full border border-stone-300 text-stone-400 text-[11px] font-semibold flex items-center justify-center">
                  3
                </span>
                <span>Pedido</span>
              </span>
            </nav>

            <button
              type="button"
              disabled={isUploading}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-full border border-stone-200/90 bg-white hover:bg-stone-50 px-3 py-1.5 text-xs font-semibold text-[#111816] transition-colors cursor-pointer shrink-0 disabled:opacity-60"
            >
              {isUploading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <RefreshCw className="w-3.5 h-3.5" />
              )}
              <span className="hidden sm:inline">Cambiar foto</span>
            </button>
          </div>
        </div>

        {uploadError && (
          <div className="max-w-[1160px] mx-auto px-4 sm:px-6 lg:px-8 pt-4 w-full">
            <div
              role="alert"
              className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs text-red-800 font-medium"
            >
              {uploadError}
            </div>
          </div>
        )}

        <CustomizeStepView
          imageUrl={uploadedPhoto.previewUrl}
          designName="Fotolienzo Personalizado"
          isPencilStyle={false}
          orientation={uploadedPhoto.orientation}
          photoDimensions={{
            width: uploadedPhoto.width,
            height: uploadedPhoto.height,
          }}
          sizes={catalogSizes}
          selectedSize={selectedSize}
          onSelectSize={setSelectedSize}
          frames={catalogFrames}
          selectedFrame={selectedFrame}
          onSelectFrame={setSelectedFrame}
          onPreviewFrame={setPreviewFrame}
          includePetInscription={includePetInscription}
          onTogglePetInscription={setIncludePetInscription}
          petInscriptionName={petInscriptionName}
          onChangePetInscriptionName={setPetInscriptionName}
          petInscriptionColor={petInscriptionColor}
          onChangePetInscriptionColor={setPetInscriptionColor}
          dedicationNote=""
          onChangeDedicationNote={() => {}}
          cropPosition={cropPosition}
          onChangeCropPosition={setCropPosition}
          showDigitalDownloadCard={false}
          allowContextMenu={true}
          ctaLabel={
            editingCartItemId ? "Guardar cambios" : "Añadir al carrito"
          }
          unitPricePen={currentUnitPrice}
          originalUnitPricePen={originalUnitPricePen}
          onAddToCart={handleProceedToCheckout}
        />

        <FramePreviewModal
          frame={previewFrame}
          selectedFrameId={selectedFrame.id}
          onSelect={(frame) => {
            setSelectedFrame(frame);
            setPreviewFrame(null);
          }}
          onClose={() => setPreviewFrame(null)}
        />
      </div>
    );
  }

  // =========================================================================
  // PASO 1: PÁGINA DE PRODUCTO FOTOLIENZO (EXACTA ESTÉTICA DE /producto/[slug])
  // =========================================================================
  const totalShowcase = FOTOLIENZO_SHOWCASE_IMAGES.length;

  return (
    <div className="min-h-screen flex flex-col bg-white text-[#111816]">
      {hiddenFileInput}
      <Header promoBannerText={promoMeta.headerPromoBannerText} />

      {promoMeta.promoTitle && (
        <StorefrontPromoBar
          title={promoMeta.promoTitle}
          subtitle={promoMeta.promoSubtitle}
          href={null}
        />
      )}

      {/* ================================================================= */}
      {/* 1. HERO DE PRODUCTO 2 COLUMNAS (ESTILO /producto/[slug])          */}
      {/* ================================================================= */}
      <section className="w-full bg-[#F2F4F3] border-b border-stone-200/70">
        <div className="max-w-[1160px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-9">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 lg:gap-12 items-start">
            {/* Izquierda: Galería de acabados con autoplay infinito */}
            <div
              className="lg:col-span-6 space-y-3"
              onMouseEnter={() => setIsHeroHovered(true)}
              onMouseLeave={() => setIsHeroHovered(false)}
            >
              <div className="group relative w-full aspect-[4/5] sm:aspect-square rounded-2xl overflow-hidden bg-white border border-stone-200/70 shadow-[0_12px_36px_-18px_rgba(17,24,22,0.18)]">
                {FOTOLIENZO_SHOWCASE_IMAGES.map((slide, idx) => {
                  const isActive = activeHeroIdx === idx;
                  return (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      key={slide.url}
                      src={slide.url}
                      alt={slide.label}
                      aria-hidden={!isActive}
                      className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-500 ease-in-out ${
                        isActive
                          ? "opacity-100 z-[1]"
                          : "opacity-0 z-0 pointer-events-none"
                      }`}
                    />
                  );
                })}

                {promoMeta.discountBadgeText && (
                  <div className="absolute top-4 right-4 z-10 bg-primary-600/95 text-white text-sm font-semibold px-3.5 py-1.5 rounded-md shadow-sm">
                    {promoMeta.discountBadgeText}
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setActiveHeroIdx(
                      (prev) => (prev - 1 + totalShowcase) % totalShowcase,
                    );
                    setAutoplayTick((t) => t + 1);
                  }}
                  aria-label="Imagen anterior"
                  className="absolute left-3 top-1/2 -translate-y-1/2 z-10 w-9 h-9 rounded-full bg-white/90 hover:bg-white text-[#111816] shadow-md border border-stone-200/70 flex items-center justify-center opacity-90 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setActiveHeroIdx((prev) => (prev + 1) % totalShowcase);
                    setAutoplayTick((t) => t + 1);
                  }}
                  aria-label="Siguiente imagen"
                  className="absolute right-3 top-1/2 -translate-y-1/2 z-10 w-9 h-9 rounded-full bg-white/90 hover:bg-white text-[#111816] shadow-md border border-stone-200/70 flex items-center justify-center opacity-90 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>

                <div className="absolute bottom-3.5 right-3.5 z-10 rounded-full bg-black/65 backdrop-blur-xs text-white text-[11px] font-semibold px-2.5 py-1 tabular-nums">
                  {activeHeroIdx + 1} / {totalShowcase}
                </div>
              </div>

              {/* Tira de miniaturas */}
              <div className="flex items-center gap-2.5 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                {FOTOLIENZO_SHOWCASE_IMAGES.map((slide, idx) => {
                  const isSelected = activeHeroIdx === idx;
                  return (
                    <button
                      key={slide.url}
                      type="button"
                      onClick={() => {
                        setActiveHeroIdx(idx);
                        setAutoplayTick((t) => t + 1);
                      }}
                      aria-label={slide.label}
                      className={`relative w-16 h-16 sm:w-[74px] sm:h-[74px] rounded-xl overflow-hidden bg-white shrink-0 border-2 transition-all cursor-pointer ${
                        isSelected
                          ? "border-[#111816] ring-2 ring-[#111816]/15"
                          : "border-stone-200 hover:border-stone-400 opacity-85 hover:opacity-100"
                      }`}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={slide.url}
                        alt={slide.label}
                        className="w-full h-full object-cover"
                      />
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Derecha: Rating + Título + Zona de Carga Directa HD + Historia + Funciona con */}
            <div className="lg:col-span-6 space-y-5 lg:pt-1">
              <div className="space-y-2">
                <a
                  href="#resenas-fotolienzo"
                  className="inline-flex items-center gap-2 text-xs font-semibold text-stone-700 hover:text-primary transition-colors"
                >
                  <span
                    className="inline-flex items-center gap-0.5 text-[#D99B26]"
                    aria-label="5 de 5 estrellas"
                  >
                    {Array.from({ length: 5 }).map((_, i) => (
                      <Star
                        key={i}
                        className="w-3.5 h-3.5 fill-[#D99B26] text-[#D99B26]"
                      />
                    ))}
                  </span>
                  <span className="underline underline-offset-2">
                    5.0 · Reseñas en Google
                  </span>
                </a>

                <h1 className="font-serif italic text-3xl sm:text-[42px] leading-[1.08] font-bold text-[#111816] tracking-tight">
                  Fotolienzo Personalizado
                </h1>
              </div>

              {/* Zona de carga directa HD (idéntica al dropzone de /producto/[slug], sin generación IA) */}
              <div
                role="button"
                tabIndex={0}
                onClick={() => !isUploading && fileInputRef.current?.click()}
                onKeyDown={(e) => {
                  if ((e.key === "Enter" || e.key === " ") && !isUploading) {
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
                    void handleFileSelected(e.dataTransfer.files?.[0] || null);
                  }
                }}
                className={`group w-full rounded-2xl border border-dashed bg-white px-5 py-9 sm:py-10 flex flex-col items-center justify-center text-center transition-all cursor-pointer ${
                  isDragging
                    ? "border-primary bg-[#F2F8F5]"
                    : "border-stone-300 hover:border-primary"
                } ${isUploading ? "pointer-events-none opacity-85" : ""}`}
              >
                {isUploading ? (
                  <>
                    <Loader2 className="w-7 h-7 text-primary animate-spin mb-2.5" />
                    <span className="text-sm font-bold text-[#111816]">
                      Cargando tu fotografía en alta calidad...
                    </span>
                    <span className="text-xs text-stone-500 mt-1">
                      Verificando resolución para impresión 300 DPI
                    </span>
                  </>
                ) : (
                  <>
                    <span className="w-10 h-10 rounded-full bg-stone-100 group-hover:bg-[#EBF4F0] text-[#111816] group-hover:text-primary flex items-center justify-center transition-colors mb-2.5">
                      <Camera className="w-5 h-5" />
                    </span>
                    <span className="text-sm font-bold text-[#111816]">
                      Subir fotografía
                    </span>
                    <span className="text-xs text-stone-500 mt-1">
                      Elige o arrastra tu foto original (JPG, PNG o WEBP hasta
                      50 MB)
                    </span>
                  </>
                )}
              </div>

              {uploadError && (
                <div
                  role="alert"
                  className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs text-red-800 font-medium leading-relaxed"
                >
                  {uploadError}
                </div>
              )}

              {/* Garantías inline */}
              <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs font-medium text-stone-700">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#111816]" />
                  Impresión Fine Art 300 DPI
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#111816]" />
                  No se requiere registro
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#111816]" />
                  Vertical, horizontal o cuadrada
                </span>
              </div>

              {/* LA HISTORIA */}
              <div className="pt-2 border-t border-stone-200/80 space-y-1.5">
                <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-stone-500">
                  La historia
                </p>
                <p className="text-sm text-stone-700 leading-relaxed">
                  Tu fotografía real favorita impresa directamente en lienzo
                  canvas de algodón Fine Art a 300 DPI, tensada a mano sobre
                  bastidor 3D de madera o enmarcada a medida. Conservamos cada
                  color, nitidez y orientación original sin alterar tu imagen.
                </p>
              </div>

              {/* FUNCIONA CON */}
              <div className="space-y-2">
                <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-stone-500">
                  Funciona con
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  {FOTOLIENZO_WORKS_WITH.map((tag) => {
                    const Icon = tag.icon;
                    return (
                      <span
                        key={tag.id}
                        className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white border border-stone-200/90 text-xs font-medium text-[#111816] shadow-2xs"
                      >
                        <Icon className="w-3.5 h-3.5 text-primary" />
                        <span>{tag.label}</span>
                      </span>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ================================================================= */}
      {/* 2. MIRA LO QUE HICIERON OTROS (GENÉRICO: SOLO SI HAY > 3 REALES)  */}
      {/* ================================================================= */}
      <CommunityCreationsSection
        productType="fotolienzo"
        productLabel="Fotolienzo Personalizado"
      />

      {/* ================================================================= */}
      {/* 3–6. RESEÑAS GOOGLE · CÓMO FUNCIONA · GARANTÍAS · FAQ (SYNC HOME) */}
      {/* ================================================================= */}
      <ProductTrustSections
        variant="fotolienzo"
        reviewsSectionId="resenas-fotolienzo"
      />
    </div>
  );
}

export default function FotolienzoPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#F2F4F3] flex items-center justify-center">
          <Loader2 className="w-7 h-7 text-primary animate-spin" />
        </div>
      }
    >
      <FotolienzoStudioContent />
    </Suspense>
  );
}
