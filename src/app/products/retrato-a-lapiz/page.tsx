"use client";

import React, { Suspense, useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Crop,
  Info,
  Loader2,
  RefreshCw,
  Share2,
  ShieldCheck,
  Sparkles,
  Upload,
} from "lucide-react";
import { Header } from "@/components/Header";
import { useCart } from "@/components/CartProvider";
import { loadStoredCart } from "@/lib/cart";
import type { AppliedCouponClient } from "@/components/CouponInputBox";
import { CanvasStagePreview } from "@/components/canvas/CanvasStagePreview";
import { MobileFotolienzoAppShell } from "@/components/canvas/MobileFotolienzoAppShell";
import { SizeSelectorGrid } from "@/components/canvas/SizeSelectorGrid";
import { FrameSelectorList } from "@/components/canvas/FrameSelectorList";
import { FramePreviewModal } from "@/components/canvas/FramePreviewModal";
import SocialShareModal from "@/components/SocialShareModal";
import {
  PostAddToCartModal,
  type PostAddToCartSummary,
} from "@/components/canvas/PostAddToCartModal";
import { OrderSummaryCard } from "@/components/canvas/OrderSummaryCard";
import { PencilDedicationCard } from "@/components/canvas/PencilDedicationCard";
import { PetPhotoCropModal } from "@/components/canvas/PetPhotoCropModal";
import { SavedCreationsBar } from "@/components/canvas/SavedCreationsBar";
import { ChangePhotoButton } from "@/components/canvas/StudioActionButton";
import {
  type SavedStudioCreation,
  loadSavedCreations,
  upsertSavedCreation,
} from "@/lib/studio-drafts";
import { watchGenerationJob } from "@/lib/job-watcher";
import { WhatsappAssistButton } from "@/components/WhatsappAssistButton";
import { LeadEmailGateModal } from "@/components/LeadEmailGateModal";
import {
  getKnownLeadEmail,
  saveKnownLeadEmail,
  syncLeadActivity,
} from "@/lib/lead-capture";
import {
  DEFAULT_PENCIL_PORTRAIT_PRODUCT_ID,
  PENCIL_PORTRAIT_PRODUCT_SLUG,
  PENCIL_PORTRAIT_PRODUCT_TYPE,
  PENCIL_PORTRAIT_TEMPLATE_ID,
  isPencilPortraitTemplate,
} from "@/lib/pencil-portrait";
import {
  FRAME_OPTIONS,
  PRINT_PRESETS,
  type FrameOption,
} from "@/lib/print-export";
import {
  applyPricingDiscountToSizes,
  resolveBestDiscountOrder,
  type ResolvedPrintPreset,
} from "@/lib/pricing-discounts";
import { formatOrientedDimensions } from "@/lib/canvas-visuals";

interface PencilProposal {
  id: string;
  label: string;
  imageUrl: string;
}

const PENCIL_STATE_STORAGE_KEY = "apolena_pencil_portrait_state_v1";

function findPreferredBlackFrame(frames: FrameOption[]): FrameOption {
  return (
    frames.find((f) => f.name.toLowerCase().includes("negro")) ||
    frames[0] ||
    FRAME_OPTIONS[0]
  );
}

async function compressFileToDataUrl(file: File, maxDim = 1280): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new window.Image();
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(String(ev.target?.result || ""));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL("image/jpeg", 0.9));
      };
      img.onerror = () => reject(new Error("No se pudo leer la imagen."));
      img.src = String(ev.target?.result || "");
    };
    reader.onerror = () => reject(new Error("No se pudo cargar el archivo."));
    reader.readAsDataURL(file);
  });
}

function RetratoALapizStudioContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const {
    addItem: addItemToCart,
    updateItem: updateCartItem,
    itemCount: cartTotalQuantity,
    openDrawer: openCartDrawer,
  } = useCart();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const stopWatcherRef = useRef<(() => void) | null>(null);
  const generateCtaRef = useRef<HTMLButtonElement>(null);

  const [step, setStep] = useState<1 | 2>(1);
  const [editingCartItemId, setEditingCartItemId] = useState<string | null>(null);

  // Foto de mascota(s) (1 o más mascotas en la misma foto)
  const [rawPetImage, setRawPetImage] = useState<string | null>(null);
  const [petImage, setPetImage] = useState<string | null>(null);
  const [isCropModalOpen, setIsCropModalOpen] = useState(false);
  const [isValidatingPet, setIsValidatingPet] = useState(false);
  const [petValidationError, setPetValidationError] = useState<string | null>(null);

  // Generación
  const [isGenerating, setIsGenerating] = useState(false);
  const [genProgress, setGenProgress] = useState(0);
  const [genStatusText, setGenStatusText] = useState("Preparando tu retrato a lápiz...");
  const [genError, setGenError] = useState<string | null>(null);
  const [activeJobId, setActiveJobId] = useState<string | null>(null);
  const [proposals, setProposals] = useState<PencilProposal[]>([]);
  const [selectedProposalIdx, setSelectedProposalIdx] = useState(0);

  // Catálogo dinámico desde PostgreSQL (`retrato-a-lapiz`)
  const [productId, setProductId] = useState<string>(
    DEFAULT_PENCIL_PORTRAIT_PRODUCT_ID,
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
  const [selectedFrame, setSelectedFrame] = useState<FrameOption>(() =>
    findPreferredBlackFrame(FRAME_OPTIONS),
  );

  // Personalización: Nombre + Dedicatoria + Visor
  const [petName, setPetName] = useState("");
  const [dedicationQuote, setDedicationQuote] = useState("");
  const [previewFrameModal, setPreviewFrameModal] = useState<FrameOption | null>(
    null,
  );
  const [showSocialShareModal, setShowSocialShareModal] = useState(false);

  // Cupón y carrito
  const [appliedCoupon, setAppliedCoupon] = useState<AppliedCouponClient | null>(
    null,
  );
  const [postAddModalSummary, setPostAddModalSummary] =
    useState<PostAddToCartSummary | null>(null);

  // Sesión y puerta de correo única
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [knownLeadEmail, setKnownLeadEmail] = useState<string | null>(null);
  const [isLeadCheckReady, setIsLeadCheckReady] = useState(false);
  const [bypassEmailGateFromRecovery, setBypassEmailGateFromRecovery] =
    useState(false);

  const activeArtworkUrl =
    proposals[selectedProposalIdx]?.imageUrl || proposals[0]?.imageUrl || "";

  // Cargar catálogo dinámico + sesión
  useEffect(() => {
    if (
      searchParams.get("utm_medium") === "abandoned_portrait" ||
      searchParams.get("utm_campaign") === "recovery"
    ) {
      setBypassEmailGateFromRecovery(true);
    }

    fetch("/api/products", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        const products = Array.isArray(data?.products) ? data.products : [];
        const pencilProduct = products.find(
          (p: any) =>
            p.slug === PENCIL_PORTRAIT_PRODUCT_SLUG ||
            p.product_type === PENCIL_PORTRAIT_PRODUCT_TYPE,
        );
        const referenceProduct =
          products.find((p: any) => p.slug === "fotolienzo") ||
          products.find((p: any) => p.slug === "cuadros-personalizados") ||
          null;
        const cfg = pencilProduct?.customization_config || {};
        const refCfg = referenceProduct?.customization_config || {};
        if (pencilProduct?.id) {
          setProductId(pencilProduct.id || DEFAULT_PENCIL_PORTRAIT_PRODUCT_ID);
        }

        const rawSizes =
          Array.isArray(cfg.sizes) && cfg.sizes.length > 0
            ? cfg.sizes
            : Array.isArray(refCfg.sizes) && refCfg.sizes.length > 0
              ? refCfg.sizes
              : [];
        const activePricingDiscount = cfg.pricingDiscount;

        if (rawSizes.length > 0) {
          const avail = rawSizes.filter((s: any) => s.isAvailable !== false);
          const resolved = applyPricingDiscountToSizes(
            avail.length > 0 ? avail : rawSizes,
            activePricingDiscount,
          );
          if (resolved.length > 0) {
            setCatalogSizes(resolved);
            setSelectedSize((prev) => {
              const match = resolved.find((s) => s.id === prev.id);
              return (
                match ||
                resolved.find((s) => s.cmDimensions.includes("40 × 60")) ||
                resolved[0]
              );
            });
          }
        }

        const rawFrames: FrameOption[] =
          Array.isArray(cfg.frames) && cfg.frames.length > 0
            ? cfg.frames
            : Array.isArray(refCfg.frames) && refCfg.frames.length > 0
              ? refCfg.frames
              : [];
        const refFrames: FrameOption[] = Array.isArray(refCfg.frames)
          ? refCfg.frames
          : [];

        if (rawFrames.length > 0) {
          const mergedFrames = rawFrames
            .filter((f) => f.isAvailable !== false)
            .map((frame) => {
              const hasOwnPhotos =
                (Array.isArray(frame.images) && frame.images.filter(Boolean).length > 0) ||
                Boolean(frame.imageUrl);
              if (hasOwnPhotos) return frame;
              const refMatch =
                refFrames.find((rf) => rf.id === frame.id) ||
                refFrames.find(
                  (rf) =>
                    rf.name.trim().toLowerCase() ===
                    frame.name.trim().toLowerCase(),
                );
              if (!refMatch) return frame;
              return {
                ...frame,
                imageUrl: refMatch.imageUrl,
                images: refMatch.images,
                description: frame.description || refMatch.description,
              };
            });

          if (mergedFrames.length > 0) {
            setCatalogFrames(mergedFrames);
            setSelectedFrame((prev) => {
              const matched = mergedFrames.find((f) => f.id === prev.id);
              return matched || findPreferredBlackFrame(mergedFrames);
            });
          }
        }
      })
      .catch(() => {});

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
  }, [searchParams]);

  // Restaurar desde ?editCartItem, ?job o sessionStorage
  useEffect(() => {
    const editId = searchParams.get("editCartItem");
    if (editId) {
      const found = loadStoredCart().items.find(
        (it) =>
          it.id === editId &&
          it.customizations?.product_type === PENCIL_PORTRAIT_PRODUCT_TYPE,
      );
      if (found) {
        const c = found.customizations || {};
        setEditingCartItemId(found.id);
        setProposals([
          {
            id: found.selected_variant_id || "proposal-1",
            label: "Propuesta 1",
            imageUrl: found.generated_art_url,
          },
        ]);
        setSelectedProposalIdx(0);
        if (found.pet_photo_url) setPetImage(found.pet_photo_url);
        if (found.generation_job_id) setActiveJobId(found.generation_job_id);
        if (c.pet_inscription?.pet_name) {
          setPetName(c.pet_inscription.pet_name);
        }
        if (typeof (c as any).dedication_quote === "string") {
          setDedicationQuote((c as any).dedication_quote);
        }
        setStep(2);
        return;
      }
    }

    const jobParam = searchParams.get("job");
    if (jobParam) {
      // Hidratación instantánea (0ms) desde localStorage si ya tenemos la obra en caché (evita flash del Paso 1)
      const cachedMatch = loadSavedCreations().find(
        (c) => c.jobId === jobParam && isPencilPortraitTemplate(c.characterId),
      );
      if (cachedMatch) {
        const cachedVariants: PencilProposal[] =
          Array.isArray(cachedMatch.variants) && cachedMatch.variants.length > 0
            ? cachedMatch.variants
                .filter((v) => Boolean(v?.imageUrl))
                .map((v, idx) => ({
                  id: String(v.id || `proposal-${idx + 1}`),
                  label: `Propuesta ${idx + 1}`,
                  imageUrl: v.imageUrl,
                }))
            : cachedMatch.fusedResultUrl
              ? [
                  {
                    id: "proposal-1",
                    label: "Propuesta 1",
                    imageUrl: cachedMatch.fusedResultUrl,
                  },
                ]
              : [];
        if (cachedVariants.length > 0) {
          setActiveJobId(cachedMatch.jobId);
          setProposals(cachedVariants);
          setSelectedProposalIdx(0);
          if (cachedMatch.petImageUrl) setPetImage(cachedMatch.petImageUrl);
          if (cachedMatch.petInscriptionName) {
            setPetName(cachedMatch.petInscriptionName);
          }
          setStep(2);
        }
      }

      fetch(`/api/jobs/${encodeURIComponent(jobParam)}`, { cache: "no-store" })
        .then(async (res) => {
          if (res.status === 401) {
            const cb = `${window.location.pathname}${window.location.search}`;
            router.replace(`/auth/login?callbackUrl=${encodeURIComponent(cb)}`);
            return null;
          }
          return res.ok ? res.json() : null;
        })
        .then((data) => {
          const job = data?.job;
          if (!job || job.status !== "completed") return;
          if (job.templateId && !isPencilPortraitTemplate(job.templateId)) {
            router.replace(
              `/products/cuadros-personalizados?job=${encodeURIComponent(job.id)}&step=3`,
            );
            return;
          }
          const variantList: PencilProposal[] = Array.isArray(job.variants)
            ? job.variants
                .filter((v: any) => Boolean(v?.imageUrl))
                .map((v: any, idx: number) => ({
                  id: String(v.id || `proposal-${idx + 1}`),
                  label: `Propuesta ${idx + 1}`,
                  imageUrl: v.imageUrl,
                }))
            : job.outputImageUrl
              ? [
                  {
                    id: "proposal-1",
                    label: "Propuesta 1",
                    imageUrl: job.outputImageUrl,
                  },
                ]
              : [];
          if (variantList.length > 0) {
            setActiveJobId(job.id);
            setProposals(variantList);
            setSelectedProposalIdx(0);
            if (job.petImageUrl) setPetImage(job.petImageUrl);
            setStep(2);
          }
        })
        .catch(() => {});
      return;
    }

    try {
      const raw = sessionStorage.getItem(PENCIL_STATE_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed?.proposals) && parsed.proposals.length > 0) {
        setProposals(parsed.proposals);
        setSelectedProposalIdx(Number(parsed.selectedProposalIdx || 0));
        if (parsed.activeJobId) setActiveJobId(parsed.activeJobId);
        if (parsed.petImage) setPetImage(parsed.petImage);
        if (typeof parsed.petName === "string") setPetName(parsed.petName);
        if (typeof parsed.dedicationQuote === "string") {
          setDedicationQuote(parsed.dedicationQuote);
        }
        if (parsed.step === 2) setStep(2);
      }
    } catch {}
  }, [searchParams, router]);

  // Persistir sesión temporal en sessionStorage
  useEffect(() => {
    if (proposals.length === 0) return;
    try {
      sessionStorage.setItem(
        PENCIL_STATE_STORAGE_KEY,
        JSON.stringify({
          step,
          activeJobId,
          proposals,
          selectedProposalIdx,
          petImage: petImage?.startsWith("http") ? petImage : null,
          petName,
          dedicationQuote,
        }),
      );
    } catch {}
  }, [step, activeJobId, proposals, selectedProposalIdx, petImage, petName, dedicationQuote]);

  useEffect(() => {
    return () => {
      if (stopWatcherRef.current) stopWatcherRef.current();
    };
  }, []);

  const focusGenerateCta = useCallback(() => {
    const el = generateCtaRef.current;
    if (!el) return;
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    try {
      el.focus({ preventScroll: true });
    } catch {}
  }, []);

  const handleSelectPetFile = async (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setPetValidationError("Selecciona una imagen válida (JPG, PNG o WEBP).");
      return;
    }
    setPetValidationError(null);
    setGenError(null);
    setIsValidatingPet(true);

    try {
      const dataUrl = await compressFileToDataUrl(file, 1280);

      // Validación visual de mascota (no bloqueante si el endpoint falla por red)
      try {
        const valRes = await fetch("/api/validate-pet", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ imageUrl: dataUrl }),
        });
        if (valRes.ok) {
          const valJson = await valRes.json();
          if (valJson && valJson.valid === false) {
            setPetValidationError(
              valJson.message ||
                "No detectamos una mascota clara en la foto. Sube una foto nítida donde se vea bien su rostro.",
            );
            setIsValidatingPet(false);
            return;
          }
        }
      } catch {}

      setRawPetImage(dataUrl);
      setPetImage(dataUrl);
      setTimeout(() => focusGenerateCta(), 180);
    } catch (err: any) {
      setPetValidationError(
        err?.message || "No se pudo procesar la foto seleccionada.",
      );
    } finally {
      setIsValidatingPet(false);
    }
  };

  const pollJobStatus = useCallback(
    (jobId: string) => {
      if (stopWatcherRef.current) stopWatcherRef.current();

      stopWatcherRef.current = watchGenerationJob({
        jobId,
        onProgress: (progress, stepLabel) => {
          setGenProgress((prev) => Math.max(prev, progress));
          if (stepLabel) setGenStatusText(stepLabel);
        },
        onCompleted: (job) => {
          const list: PencilProposal[] = Array.isArray(job.variants)
            ? job.variants
                .filter((v) => Boolean(v?.imageUrl))
                .map((v, idx) => ({
                  id: String(v.id || `proposal-${idx + 1}`),
                  label: `Propuesta ${idx + 1}`,
                  imageUrl: v.imageUrl,
                }))
            : job.outputImageUrl
              ? [
                  {
                    id: "proposal-1",
                    label: "Propuesta 1",
                    imageUrl: job.outputImageUrl,
                  },
                ]
              : [];

          if (list.length === 0) {
            setIsGenerating(false);
            setGenError(
              "No pudimos generar el dibujo esta vez. Intenta con otra foto con buena luz.",
            );
            return;
          }

          setProposals(list);
          setSelectedProposalIdx(0);
          setActiveJobId(job.id);
          if (job.petImageUrl) setPetImage(job.petImageUrl);
          setIsGenerating(false);
          setStep(2);
          window.scrollTo({ top: 0, behavior: "smooth" });

          upsertSavedCreation({
            jobId: job.id,
            characterId: PENCIL_PORTRAIT_TEMPLATE_ID,
            characterName: "Retrato a Lápiz",
            petImageUrl: job.petImageUrl || "",
            secondPetImageUrl: null,
            petSpecies: "other",
            fusedResultUrl: list[0].imageUrl,
            variants: Array.isArray(job.variants) ? (job.variants as any) : [],
            selectedVariantId: list[0].id,
            selectedPrintPresetId: selectedSize.id,
            selectedFrameId: selectedFrame.id,
            includePetInscription: Boolean(petName.trim()),
            petInscriptionName: petName.trim(),
            productSlug: PENCIL_PORTRAIT_PRODUCT_SLUG,
            updatedAt: new Date().toISOString(),
          });

          try {
            const url = new URL(window.location.href);
            url.searchParams.set("job", job.id);
            url.searchParams.set("step", "2");
            window.history.replaceState({}, "", url.toString());
          } catch {}
        },
        onFailed: (msg) => {
          setIsGenerating(false);
          setGenError(msg);
        },
      });
    },
    [petName, selectedFrame.id, selectedSize.id],
  );

  const handleGeneratePencilPortrait = async () => {
    if (!petImage || isGenerating) return;
    setGenError(null);
    setIsGenerating(true);
    setGenProgress(12);
    setGenStatusText("Trazando líneas base en grafito fino...");
    window.scrollTo({ top: 0, behavior: "smooth" });

    try {
      const res = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          templateId: PENCIL_PORTRAIT_TEMPLATE_ID,
          characterId: PENCIL_PORTRAIT_TEMPLATE_ID,
          petImageUrl: petImage,
          secondPetImageUrl: null,
          petName: petName.trim() || "Mi Mascota",
          species: "dog",
          guestEmail: knownLeadEmail || undefined,
        }),
      });
      const data = await res.json();
      const createdJobId: string | undefined = data?.jobId || data?.job?.id;
      if (!res.ok || !createdJobId) {
        throw new Error(
          data?.error || "No se pudo iniciar la creación del retrato a lápiz.",
        );
      }

      setActiveJobId(createdJobId);
      pollJobStatus(createdJobId);
    } catch (err: any) {
      setIsGenerating(false);
      setGenError(
        err?.message || "Ocurrió un error al iniciar el retrato a lápiz.",
      );
    }
  };

  // Precios y descuentos dinámicos (idéntico a Fotolienzo)
  const frameModifierPen = selectedFrame.priceModifierPen || 0;
  const baseUnitPrice = selectedSize.pricePen + frameModifierPen;
  const discountResolution = resolveBestDiscountOrder(
    [
      {
        unitPriceWithPromo: baseUnitPrice,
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
  const finalUnitPrice = discountResolution.finalProductsTotal;
  const couponReplacedPromo =
    discountResolution.mode === "coupon_replaced_promo";

  // Puerta de correo única (solo la primera vez)
  const showLeadEmailGate =
    isLeadCheckReady &&
    step === 2 &&
    Boolean(activeArtworkUrl) &&
    !isAuthenticated &&
    !knownLeadEmail &&
    !bypassEmailGateFromRecovery;

  const buildPencilCartItemPayload = () => {
    const oriented = formatOrientedDimensions(selectedSize, "portrait");
    const cleanName = petName.trim();
    const cleanQuote = dedicationQuote.trim();
    const currentProposal = proposals[selectedProposalIdx] || proposals[0];

    return {
      product_id: productId,
      generation_job_id: activeJobId,
      selected_variant_id: currentProposal?.id || "proposal-1",
      pet_photo_url: petImage,
      generated_art_url: activeArtworkUrl,
      unit_price: baseUnitPrice,
      customizations: {
        product_type: PENCIL_PORTRAIT_PRODUCT_TYPE,
        orientation: "portrait" as const,
        theme_id: PENCIL_PORTRAIT_TEMPLATE_ID,
        theme_name: "Retrato a Lápiz",
        size_id: selectedSize.id,
        size_label: `${oriented.cmDimensions} (${oriented.inchDimensions})`,
        cm_dimensions: oriented.cmDimensions,
        dpi: selectedSize.dpi || 300,
        finish_mode: "full-bleed",
        finish_label: "Lienzo Completo (Full Bleed)",
        frame_id: selectedFrame.id,
        frame_name: selectedFrame.name,
        frame_label: selectedFrame.name,
        frame_price_pen: frameModifierPen,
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
        pet_count: 1,
        inscription_layout: "bottom-centered",
        dedication_quote: cleanQuote || null,
        pet_inscription: cleanName
          ? {
              enabled: true,
              pet_name: cleanName,
              color: "dark" as const,
              style: "pencil-centered-bottom",
            }
          : null,
      },
    };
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
      source: "retrato_lapiz",
      lastProductType: "retrato_lapiz",
      jobIds: activeJobId ? [activeJobId] : [],
      lastJobId: activeJobId,
    });
  };

  const handleAddToCart = () => {
    if (!activeArtworkUrl) return;
    const payload = buildPencilCartItemPayload();

    if (editingCartItemId) {
      updateCartItem(editingCartItemId, payload);
      setEditingCartItemId(null);
      router.push("/checkout");
      return;
    }

    addItemToCart(
      { ...payload, quantity: 1 },
      { coupon: appliedCoupon || undefined },
    );

    const oriented = formatOrientedDimensions(selectedSize, "portrait");
    setPostAddModalSummary({
      imageUrl: activeArtworkUrl,
      title: "Retrato a Lápiz",
      subtitle: `${oriented.cmDimensions} · ${selectedFrame.name}`,
      pricePen: finalUnitPrice,
      petName: petName.trim() || null,
    });
  };

  const oriented = formatOrientedDimensions(selectedSize, "portrait");
  const cleanPetName = petName.trim();
  const cleanDedication = dedicationQuote.trim();

  const proposalsSwitcherNode =
    proposals.length > 1 ? (
      <div className="flex items-center justify-between gap-2.5 pt-2 border-t border-cream-200/80">
        <span className="text-[11px] font-bold uppercase tracking-wider text-stone-500">
          Propuestas
        </span>
        <div className="flex items-center gap-2">
          {proposals.map((prop, idx) => {
            const active = idx === selectedProposalIdx;
            return (
              <button
                key={prop.id}
                type="button"
                onClick={() => setSelectedProposalIdx(idx)}
                className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                  active
                    ? "bg-[#174B3D]/10 border-[#174B3D] text-[#174B3D]"
                    : "bg-white border-[#E8DEC8] text-stone-600 hover:border-stone-400"
                }`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={prop.imageUrl}
                  alt={prop.label}
                  className="w-6 h-7 rounded-md object-cover border border-[#E8DEC8]"
                />
                <span>{prop.label}</span>
                {active && <Check className="w-3.5 h-3.5" />}
              </button>
            );
          })}
        </div>
      </div>
    ) : null;

  return (
    <div className="min-h-screen flex flex-col bg-[#FFFBF2] text-[#141414]">
      <Header />

      <main className="flex-1 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 sm:py-6 w-full space-y-5">
        {/* Barra Genérica Persistente de Creaciones Guardadas (retoma cualquier obra sin volver a generarla) */}
        {!isGenerating && (
          <SavedCreationsBar
            currentProduct="retrato_lapiz"
            activeJobId={activeJobId}
            isActiveInStage={step === 2}
            refreshKey={activeJobId}
            className="mb-1"
            onSelectCreation={(item: SavedStudioCreation) => {
              const variantList: PencilProposal[] =
                Array.isArray(item.variants) && item.variants.length > 0
                  ? item.variants
                      .filter((v) => Boolean(v?.imageUrl))
                      .map((v, idx) => ({
                        id: String(v.id || `proposal-${idx + 1}`),
                        label: `Propuesta ${idx + 1}`,
                        imageUrl: v.imageUrl,
                      }))
                  : item.fusedResultUrl
                    ? [
                        {
                          id: "proposal-1",
                          label: "Propuesta 1",
                          imageUrl: item.fusedResultUrl,
                        },
                      ]
                    : [];
              if (variantList.length === 0) return;
              setActiveJobId(item.jobId);
              setProposals(variantList);
              setSelectedProposalIdx(0);
              if (item.petImageUrl) setPetImage(item.petImageUrl);
              if (item.petInscriptionName) setPetName(item.petInscriptionName);
              setStep(2);
              try {
                const url = new URL(window.location.href);
                url.searchParams.set("job", item.jobId);
                url.searchParams.set("step", "2");
                window.history.replaceState({}, "", url.toString());
              } catch {}
            }}
            onRemoveCreation={(removedId, remaining) => {
              if (activeJobId === removedId) {
                const nextPencil = remaining.find((c) =>
                  isPencilPortraitTemplate(c.characterId),
                );
                if (nextPencil) {
                  router.replace(
                    `/products/retrato-a-lapiz?job=${encodeURIComponent(nextPencil.jobId)}&step=2`,
                  );
                } else {
                  setActiveJobId(null);
                  setProposals([]);
                  setStep(1);
                }
              }
            }}
            onNewCreation={() => {
              setStep(1);
              setActiveJobId(null);
              setProposals([]);
              setPetImage(null);
              setRawPetImage(null);
              try {
                sessionStorage.removeItem(PENCIL_STATE_STORAGE_KEY);
                window.history.replaceState({}, "", window.location.pathname);
              } catch {}
            }}
            newLabel="Nuevo dibujo"
          />
        )}

        {/* Cabecera compacta de pasos */}
        <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
          <h1 className="font-serif text-2xl sm:text-3xl font-bold text-[#174B3D] leading-tight">
            {step === 1
              ? "Convierte su foto en un dibujo a lápiz"
              : "Retrato a Lápiz"}
          </h1>

          {step === 2 && (
            <ChangePhotoButton
              className="hidden lg:inline-flex"
              onClick={() => {
                setStep(1);
                setGenError(null);
              }}
            />
          )}
        </div>

        {/* ================================================================ */}
        {/* PASO 1: SUBIR FOTO Y GENERAR RETRATO A LÁPIZ                     */}
        {/* ================================================================ */}
        {step === 1 && (
          <div className={`grid grid-cols-1 lg:grid-cols-12 gap-6 items-start ${!isGenerating && petImage ? "pb-24 lg:pb-0" : ""}`}>
            {/* Columna izquierda: Referencia visual real de calidad */}
            <div className="lg:col-span-5 order-2 lg:order-1">
              <div className="bg-white border border-[#E8DEC8] rounded-3xl p-4 sm:p-5 shadow-2xs space-y-3">
                <div className="relative aspect-[3/4] w-full rounded-2xl overflow-hidden bg-[#FAF5EB] border border-[#E8DEC8]">
                  <Image
                    src="/images/services/retrato-a-lapiz.webp"
                    alt="Ejemplo de Retrato a Lápiz Apolena en marco negro"
                    fill
                    priority
                    sizes="(min-width: 1024px) 420px, 92vw"
                    className="object-cover"
                  />
                  <span className="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-[#174B3D]/90 text-[#f4dcab] text-[10px] font-bold uppercase tracking-wider backdrop-blur-xs">
                    Grafito Fine Art 300 DPI
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2 text-center pt-1">
                  <div className="rounded-xl bg-[#FAF5EB] p-2">
                    <p className="text-[11px] font-bold text-[#174B3D]">Fiel 100%</p>
                    <p className="text-[10px] text-stone-500">Misma pose real</p>
                  </div>
                  <div className="rounded-xl bg-[#FAF5EB] p-2">
                    <p className="text-[11px] font-bold text-[#174B3D]">Dedicatoria</p>
                    <p className="text-[10px] text-stone-500">Nombre y frase</p>
                  </div>
                  <div className="rounded-xl bg-[#FAF5EB] p-2">
                    <p className="text-[11px] font-bold text-[#174B3D]">Gratis</p>
                    <p className="text-[10px] text-stone-500">Ves antes de pagar</p>
                  </div>
                </div>
              </div>
            </div>

            {/* Columna derecha: Subida de foto + botón Generar */}
            <div className="lg:col-span-7 order-1 lg:order-2">
              <div className="bg-white border border-[#E8DEC8] rounded-3xl p-5 sm:p-7 shadow-soft space-y-5">
                {isGenerating ? (
                  <div className="py-12 flex flex-col items-center text-center space-y-4">
                    <div className="w-16 h-16 rounded-full bg-[#174B3D]/10 flex items-center justify-center">
                      <Loader2 className="w-8 h-8 animate-spin text-[#174B3D]" />
                    </div>
                    <div className="space-y-1 max-w-sm">
                      <h2 className="font-serif text-xl font-bold text-[#174B3D]">
                        Dibujando tu retrato a lápiz...
                      </h2>
                      <p className="text-xs text-stone-500">{genStatusText}</p>
                    </div>
                    <div className="w-full max-w-xs h-2 rounded-full bg-[#EFE7D8] overflow-hidden">
                      <div
                        className="h-full bg-[#174B3D] transition-all duration-500"
                        style={{ width: `${Math.min(96, Math.max(12, genProgress))}%` }}
                      />
                    </div>
                    <p className="text-[11px] text-stone-400">
                      Estamos preparando 2 propuestas en grafito fino para ti (aprox. 20–35 s).
                    </p>
                  </div>
                ) : (
                  <>
                    <div className="space-y-1">
                      <h2 className="font-serif text-xl font-bold text-stone-900">
                        Sube la foto de tu mascota
                      </h2>
                      <p className="text-xs text-stone-500">
                        Usaremos su pose, mirada y pelaje tal cual aparecen en tu foto, dibujados a lápiz con detalle de galería.
                      </p>
                    </div>

                    {/* Alerta breve: cómo subir la foto */}
                    <div
                      role="note"
                      className="rounded-2xl bg-[#FAF5EB] border border-[#E6D5B8] px-3.5 py-2.5 flex items-start gap-2.5 text-xs text-stone-700"
                    >
                      <Info className="w-4 h-4 text-[#174B3D] shrink-0 mt-0.5" />
                      <p className="leading-snug">
                        <strong className="text-[#174B3D]">Tip:</strong> Sube una foto nítida y con buena luz (1 o más mascotas juntas). Puedes recortarla para enfocarla mejor; nosotros limpiamos el fondo.
                      </p>
                    </div>

                    {/* Zona de carga principal */}
                    {!petImage ? (
                      <div
                        role="button"
                        tabIndex={0}
                        onClick={() => fileInputRef.current?.click()}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            fileInputRef.current?.click();
                          }
                        }}
                        className="border-2 border-dashed border-[#D9C7AE] hover:border-[#174B3D] bg-[#FAF8F4] hover:bg-[#FAF5EB] rounded-2xl p-8 text-center transition-all cursor-pointer space-y-3"
                      >
                        <div className="w-12 h-12 rounded-2xl bg-[#174B3D] text-[#f4dcab] mx-auto flex items-center justify-center shadow-sm">
                          {isValidatingPet ? (
                            <Loader2 className="w-6 h-6 animate-spin" />
                          ) : (
                            <Upload className="w-6 h-6" />
                          )}
                        </div>
                        <div className="space-y-1">
                          <p className="text-sm font-bold text-stone-900">
                            {isValidatingPet
                              ? "Revisando nitidez de la foto..."
                              : "Toca aquí para subir tu foto"}
                          </p>
                          <p className="text-xs text-stone-500">
                            JPG, PNG o WEBP · Puede incluir 1 o más mascotas en la misma foto
                          </p>
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-col sm:flex-row items-center gap-4 p-4 rounded-2xl bg-[#FAF8F4] border border-[#E8DEC8]">
                        <div className="relative w-28 h-28 rounded-2xl overflow-hidden border border-[#E8DEC8] bg-white shrink-0">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={petImage}
                            alt="Foto de tu mascota"
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <div className="flex-1 text-center sm:text-left space-y-2">
                          <div className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700">
                            <CheckCircle2 className="w-4 h-4" />
                            <span>Foto lista para dibujar a lápiz</span>
                          </div>
                          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                            <button
                              type="button"
                              onClick={() => setIsCropModalOpen(true)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#174B3D]/10 border border-[#174B3D]/25 text-xs font-bold text-[#174B3D] hover:bg-[#174B3D]/15 cursor-pointer"
                            >
                              <Crop className="w-3.5 h-3.5" />
                              <span>Recortar / enfocar</span>
                            </button>
                            <ChangePhotoButton
                              onClick={() => fileInputRef.current?.click()}
                            />
                          </div>
                        </div>
                      </div>
                    )}

                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      onChange={(e) => {
                        void handleSelectPetFile(e.target.files?.[0]);
                        e.target.value = "";
                      }}
                      className="hidden"
                    />

                    {(petValidationError || genError) && (
                      <div className="rounded-2xl bg-rose-50 border border-rose-200 p-3.5 flex items-start gap-2.5 text-xs text-rose-800">
                        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                        <span>{petValidationError || genError}</span>
                      </div>
                    )}

                    <button
                      ref={generateCtaRef}
                      type="button"
                      disabled={!petImage || isValidatingPet || isGenerating}
                      onClick={() => void handleGeneratePencilPortrait()}
                      className="w-full py-3.5 px-6 rounded-full bg-[#174B3D] hover:bg-[#0E2F26] disabled:opacity-50 text-white text-sm font-bold shadow-md flex items-center justify-center gap-2 transition-all cursor-pointer active:scale-[0.99] focus:outline-none focus:ring-4 focus:ring-[#174B3D]/25"
                    >
                      <Sparkles className="w-4 h-4 text-[#f0d59c]" />
                      <span>Ver mi Retrato a Lápiz GRATIS</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>

                    <div className="flex items-center justify-center gap-1.5 text-[11px] font-medium text-stone-500">
                      <ShieldCheck className="w-3.5 h-3.5 text-[#174B3D]" />
                      <span>Sin tarjeta · Sin registro · Apruebas el dibujo antes de pedir</span>
                    </div>

                    {/* Barra sticky inferior en mobile cuando ya se subió la foto */}
                    {petImage && !isValidatingPet && (
                      <div className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-md border-t border-[#E8DEC8] px-4 py-3 shadow-[0_-10px_28px_rgba(23,75,61,0.12)]">
                        <button
                          type="button"
                          disabled={isGenerating}
                          onClick={() => void handleGeneratePencilPortrait()}
                          className="w-full py-3.5 px-5 rounded-full bg-[#174B3D] active:scale-[0.98] text-white text-sm font-bold shadow-md flex items-center justify-center gap-2"
                        >
                          <Sparkles className="w-4 h-4 text-[#f0d59c]" />
                          <span>Ver mi Retrato a Lápiz GRATIS</span>
                          <ArrowRight className="w-4 h-4" />
                        </button>
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ================================================================ */}
        {/* PASO 2: PERSONALIZAR MEDIDA, MARCO, NOMBRE Y DEDICATORIA         */}
        {/* (UI y UX idénticos a Fotolienzo en Mobile y Desktop)             */}
        {/* ================================================================ */}
        {step === 2 && activeArtworkUrl && (
          <div className="space-y-6 animate-in fade-in duration-300">
            {/* MOBILE APP-SHELL UX (idéntico a Fotolienzo en < lg) */}
            <MobileFotolienzoAppShell
              imageUrl={activeArtworkUrl}
              alt="Vista previa de tu Retrato a Lápiz"
              orientation="portrait"
              catalogSizes={catalogSizes}
              selectedSize={selectedSize}
              onSelectSize={(preset) => setSelectedSize(preset)}
              catalogFrames={catalogFrames}
              selectedFrame={selectedFrame}
              onSelectFrame={(frame) => setSelectedFrame(frame)}
              onPreviewFrame={(frame) => setPreviewFrameModal(frame)}
              includePetInscription={Boolean(cleanPetName)}
              onTogglePetInscription={(enabled) => {
                if (!enabled) setPetName("");
              }}
              petInscriptionName={petName}
              onChangePetInscriptionName={(val) => setPetName(val)}
              productType="retrato_lapiz"
              productTitle="Retrato a Lápiz"
              inscriptionLayout="bottom-centered"
              dedicationQuote={dedicationQuote}
              onChangeDedicationQuote={setDedicationQuote}
              proposalsSlot={
                proposals.length > 1 ? (
                  <div className="bg-white rounded-2xl border border-cream-200 px-3 py-2 shadow-2xs flex items-center justify-between gap-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-stone-500">
                      Propuestas
                    </span>
                    <div className="flex items-center gap-1.5">
                      {proposals.map((prop, idx) => {
                        const active = idx === selectedProposalIdx;
                        return (
                          <button
                            key={prop.id}
                            type="button"
                            onClick={() => setSelectedProposalIdx(idx)}
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl border text-[11px] font-bold transition-all cursor-pointer ${
                              active
                                ? "bg-[#174B3D]/10 border-[#174B3D] text-[#174B3D]"
                                : "bg-white border-cream-200 text-stone-600"
                            }`}
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={prop.imageUrl}
                              alt={prop.label}
                              className="w-5 h-6 rounded object-cover border border-cream-200"
                            />
                            <span>{prop.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ) : null
              }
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
              onContinue={handleAddToCart}
              ctaLabel={
                editingCartItemId ? "Guardar cambios" : "Agregar al carrito"
              }
            />

            {/* DESKTOP 2-COLUMN LAYOUT (idéntico a Fotolienzo en lg+) */}
            <div className="hidden lg:grid lg:grid-cols-12 gap-6 lg:gap-8 items-start">
              {/* Columna Izquierda: Visor Protagonista Sticky */}
              <div className="lg:col-span-7 lg:sticky lg:top-24">
                <CanvasStagePreview
                  imageUrl={activeArtworkUrl}
                  alt="Vista previa de tu Retrato a Lápiz"
                  orientation="portrait"
                  selectedSize={selectedSize}
                  allSizes={catalogSizes}
                  onSelectSize={(preset) => setSelectedSize(preset)}
                  selectedFrame={selectedFrame}
                  petInscription={{
                    enabled: Boolean(cleanPetName || cleanDedication),
                    petName,
                    color: "dark",
                    dedicationQuote,
                    layout: "bottom-centered",
                  }}
                  belowStageSlot={
                    <div className="space-y-2">
                      {proposalsSwitcherNode}
                      <p className="text-center text-[11px] font-medium text-stone-500">
                        Tu cuadro físico se imprime 100% limpio a 300 DPI, sin
                        marcas de agua.
                      </p>
                    </div>
                  }
                />
              </div>

              {/* Columna Derecha: Configurador por Pasos (1. Medida · 2. Marco · 3. Nombre y dedicatoria · Resumen) */}
              <div className="lg:col-span-5 space-y-4">
                <div className="flex items-center justify-between gap-2 px-0.5">
                  <h2 className="font-serif text-2xl font-bold text-stone-900 leading-tight">
                    Personaliza tu retrato a lápiz
                  </h2>
                </div>

                {/* Card 1: Medida */}
                <SizeSelectorGrid
                  sizes={catalogSizes}
                  selectedSize={selectedSize}
                  frameModifierPen={frameModifierPen}
                  onSelect={(preset) => setSelectedSize(preset)}
                  orientation="portrait"
                />

                {/* Card 2: Marco */}
                <FrameSelectorList
                  frames={catalogFrames}
                  selectedFrame={selectedFrame}
                  onSelect={(frame) => setSelectedFrame(frame)}
                  onPreviewFrame={(frame) => setPreviewFrameModal(frame)}
                />

                {/* Card 3: Nombre y dedicatoria */}
                <PencilDedicationCard
                  stepNumber={3}
                  petName={petName}
                  onChangePetName={setPetName}
                  dedicationQuote={dedicationQuote}
                  onChangeDedicationQuote={setDedicationQuote}
                />

                {/* Card 4: Resumen y Agregar al carrito */}
                <OrderSummaryCard
                  productPriceLabel="Precio del retrato a lápiz:"
                  unitPrice={discountResolution.effectiveSubtotal}
                  compareAtPricePen={selectedSize.compareAtPricePen}
                  frameModifierPen={frameModifierPen}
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
                  onContinue={handleAddToCart}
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
                        productType: "retrato_lapiz",
                        themeName: "Retrato a Lápiz",
                        sizeLabel: oriented.cmDimensions,
                        frameName: selectedFrame.name,
                        petName: cleanPetName || undefined,
                        promoBadge:
                          !couponReplacedPromo && selectedSize.promoBadgeLabel
                            ? `${selectedSize.promoBadgeLabel}${
                                selectedSize.promoCampaignLabel
                                  ? ` · ${selectedSize.promoCampaignLabel}`
                                  : ""
                              }`
                            : null,
                        couponCode: effectiveAppliedCoupon?.code || null,
                        pricePen: finalUnitPrice,
                        jobId: activeJobId || null,
                      }}
                    />
                  }
                />

                {/* Tarjeta secundaria limpia: Compartir */}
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

        {/* Modal de Tarjeta Compartible */}
        {activeArtworkUrl && (
          <SocialShareModal
            isOpen={showSocialShareModal}
            onClose={() => setShowSocialShareModal(false)}
            artworkUrl={activeArtworkUrl}
            petImageUrl={petImage}
            themeName="Retrato a Lápiz"
            characterId={PENCIL_PORTRAIT_TEMPLATE_ID}
            productType="fotolienzo"
            petName={cleanPetName || null}
            petNameColor="dark"
            selectedFrame={selectedFrame}
            canvasAspectRatio={oriented.widthCm / Math.max(1, oriented.heightCm)}
            sizeLabel={oriented.cmDimensions}
          />
        )}

        {/* Modal de recorte y enfoque de mascota */}
        <PetPhotoCropModal
          isOpen={isCropModalOpen}
          imageUrl={rawPetImage || petImage}
          onClose={() => setIsCropModalOpen(false)}
          onApplyCrop={(cropped) => setPetImage(cropped)}
        />

        {/* Modal de vista previa de marco */}
        <FramePreviewModal
          frame={previewFrameModal}
          selectedFrameId={selectedFrame.id}
          onSelect={(f) => {
            setSelectedFrame(f);
            setPreviewFrameModal(null);
          }}
          onClose={() => setPreviewFrameModal(null)}
        />

        {/* Modal Post-Agregar al Carrito */}
        <PostAddToCartModal
          open={Boolean(postAddModalSummary)}
          item={postAddModalSummary}
          cartItemCount={cartTotalQuantity}
          onClose={() => setPostAddModalSummary(null)}
          onGoToCheckout={() => {
            setPostAddModalSummary(null);
            router.push("/checkout");
          }}
          onContinueShopping={() => setPostAddModalSummary(null)}
          onOpenCartDrawer={() => {
            setPostAddModalSummary(null);
            openCartDrawer();
          }}
        />

        {/* Puerta de correo única (solo primera vez) */}
        <LeadEmailGateModal
          isOpen={showLeadEmailGate}
          previewImageUrl={activeArtworkUrl || null}
          badgeText="¡Tu Retrato a Lápiz está listo!"
          headingText="¿A qué correo guardamos tu Retrato a Lápiz?"
          ctaLabel="Ver mis propuestas ahora"
          onSubmitEmail={handleLeadEmailGateSubmit}
        />
      </main>
    </div>
  );
}

export default function RetratoALapizPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex flex-col items-center justify-center bg-[#FFFBF2] px-4 text-center space-y-3">
          <h1 className="font-serif text-2xl sm:text-3xl font-bold text-[#174B3D] leading-tight">
            Retrato a Lápiz de Mascota Hiperrealista con Dedicatoria
          </h1>
          <p className="text-xs sm:text-sm text-stone-600 max-w-md">
            Convierte la foto real de tu perro o gato en un dibujo a grafito 300 DPI con nombre caligráfico y dedicatoria gratis.
          </p>
          <div className="inline-flex items-center text-xs text-stone-500 pt-1">
            <Loader2 className="w-4 h-4 animate-spin mr-2 text-[#174B3D]" />
            <span>Cargando estudio de Retrato a Lápiz...</span>
          </div>
        </div>
      }
    >
      <RetratoALapizStudioContent />
    </Suspense>
  );
}
