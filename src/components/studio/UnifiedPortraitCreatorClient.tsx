"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowRight,
  Check,
  ChevronLeft,
  Clock,
  Pencil,
  RotateCw,
  Sparkles,
  X,
} from "lucide-react";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import { StorefrontPromoBar } from "@/components/StorefrontPromoBar";
import { FramePreviewModal } from "@/components/canvas/FramePreviewModal";
import {
  cachedPhotosToItems,
  MultiPhotoDropTray,
  type UploadedPhotoItem,
} from "@/components/studio/MultiPhotoDropTray";
import { PortraitPaintingLoaderModal } from "@/components/studio/PortraitPaintingLoaderModal";
import { EditMasterpieceModal } from "@/components/studio/EditMasterpieceModal";
import { CustomizeStepView } from "@/components/studio/CustomizeStepView";
import { PhotoTipsBand } from "@/components/studio/PhotoTipsBand";
import { useCart } from "@/components/CartProvider";
import {
  loadSessionPhotoList,
  saveSessionPhotoList,
} from "@/lib/studio-photo-cache";
import {
  loadSavedCreations,
  mapJobToSavedCreation,
  setActiveCreationId,
  upsertSavedCreation,
  type SavedStudioCreation,
} from "@/lib/studio-drafts";
import {
  PortraitGenerationError,
  startAndTrackPortraitGeneration,
} from "@/lib/portrait-generation-client";
import {
  DEFAULT_CROP_POSITION,
  formatOrientedDimensions,
  type CropPosition,
} from "@/lib/canvas-visuals";
import type { FrameOption } from "@/lib/print-export";
import type { ResolvedPrintPreset } from "@/lib/pricing-discounts";
import type { PetInscriptionColorId } from "@/lib/pet-inscription";
import type { GeneratedVariant, GenerationJob } from "@/lib/types";

export interface CreatorDesignOption {
  id: string;
  name: string;
  category: string;
  previewUrl: string;
  productId: string;
  productType: "cuadros_personalizados" | "cuadros_duo" | "retrato_lapiz";
  productSlug: string;
  isFeatured?: boolean;
  isNew?: boolean;
  audienceTags?: string[];
}

export interface UnifiedPortraitCreatorProps {
  design: CreatorDesignOption;
  allDesigns: CreatorDesignOption[];
  sizesByProductType: Record<
    CreatorDesignOption["productType"],
    ResolvedPrintPreset[]
  >;
  framesByProductType: Record<
    CreatorDesignOption["productType"],
    FrameOption[]
  >;
  promoTitle?: string | null;
  promoSubtitle?: string | null;
  discountBadgeText?: string | null;
  headerPromoBannerText?: string | null;
  initialJobId?: string | null;
  initialStep?: 1 | 2;
}

interface VersionGalleryTile {
  key: string;
  jobId: string;
  variantId: string | null;
  characterId: string;
  characterName: string;
  imageUrl: string;
  petImageUrl: string;
  variants: GeneratedVariant[];
}

export function UnifiedPortraitCreatorClient({
  design,
  allDesigns,
  sizesByProductType,
  framesByProductType,
  promoTitle = null,
  promoSubtitle = null,
  discountBadgeText = null,
  headerPromoBannerText = null,
  initialJobId = null,
  initialStep = 1,
}: UnifiedPortraitCreatorProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { addItem } = useCart();

  const urlJobId = initialJobId || searchParams.get("job");

  // Paso activo: 1 = Crear (/preview/[jobId]), 2 = Personalizar (/personalizar/[jobId]), 3 = Pedido (/checkout)
  const [step, setStep] = useState<1 | 2>(initialStep);

  // Diseño activo (permite cambiar de estilo desde "Editar")
  const [activeDesign, setActiveDesign] = useState<CreatorDesignOption>(design);

  // Fotos subidas (1 a 4)
  const [photos, setPhotos] = useState<UploadedPhotoItem[]>([]);

  // Estado de generación activa
  const [isGenerating, setIsGenerating] = useState(false);
  const [loaderTitle, setLoaderTitle] = useState("Pintando tu retrato");
  const [generationProgress, setGenerationProgress] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [needsAuthRedirect, setNeedsAuthRedirect] = useState(false);

  // Resultado activo en vista previa
  const [activeJobId, setActiveJobId] = useState<string | null>(urlJobId);
  const [activeVariants, setActiveVariants] = useState<GeneratedVariant[]>([]);
  const [activeVariantId, setActiveVariantId] = useState<string | null>(null);
  const [activeImageUrl, setActiveImageUrl] = useState<string | null>(null);
  const [activePetPhotoUrl, setActivePetPhotoUrl] = useState<string | null>(null);
  const [isHydratingJob, setIsHydratingJob] = useState(Boolean(urlJobId));

  // Historial de versiones locales
  const [savedCreations, setSavedCreations] = useState<SavedStudioCreation[]>([]);
  const skipNextUrlHydrationJobIdRef = useRef<string | null>(null);

  // Modales auxiliares
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isAllVersionsOpen, setIsAllVersionsOpen] = useState(false);
  const [previewFrameModal, setPreviewFrameModal] = useState<FrameOption | null>(
    null,
  );

  // Estado de Paso 2 (Personalizar) sincronizado al productType del diseño activo
  const sizes =
    sizesByProductType[activeDesign.productType] ||
    sizesByProductType.cuadros_personalizados;
  const frames =
    framesByProductType[activeDesign.productType] ||
    framesByProductType.cuadros_personalizados;
  const availableSizes = useMemo(
    () => sizes.filter((s) => s.isAvailable !== false),
    [sizes],
  );
  const availableFrames = useMemo(
    () => frames.filter((f) => f.isAvailable !== false),
    [frames],
  );
  const [selectedSize, setSelectedSize] = useState<ResolvedPrintPreset>(
    availableSizes[1] || availableSizes[0] || sizes[0],
  );
  const [selectedFrame, setSelectedFrame] = useState<FrameOption>(
    availableFrames[0] || frames[0],
  );

  // Mantener medida y marco sincronizados con la tabla vigente si cambia el productType del diseño
  useEffect(() => {
    setSelectedSize((prev) => {
      const sameId = availableSizes.find((s) => s.id === prev?.id);
      return sameId || availableSizes[1] || availableSizes[0] || prev;
    });
  }, [availableSizes]);

  useEffect(() => {
    setSelectedFrame((prev) => {
      const sameId = availableFrames.find((f) => f.id === prev?.id);
      return sameId || availableFrames[0] || prev;
    });
  }, [availableFrames]);
  const [includePetInscription, setIncludePetInscription] = useState(false);
  const [petInscriptionName, setPetInscriptionName] = useState("");
  const [petInscriptionColor, setPetInscriptionColor] =
    useState<PetInscriptionColorId>("white");
  const [dedicationNote, setDedicationNote] = useState("");
  const [cropPosition] = useState<CropPosition>(DEFAULT_CROP_POSITION);

  const resolveDesignById = useCallback(
    (id: string): CreatorDesignOption => {
      return (
        allDesigns.find((d) => d.id === id) ||
        (design.id === id ? design : activeDesign)
      );
    },
    [allDesigns, design, activeDesign],
  );

  // Sincronizar cuando cambia el slug en la URL
  useEffect(() => {
    setActiveDesign(design);
  }, [design]);

  // Hidratar fotos de sesión + creaciones guardadas
  useEffect(() => {
    const cachedPhotos = loadSessionPhotoList();
    if (cachedPhotos.length > 0) {
      setPhotos(cachedPhotosToItems(cachedPhotos));
    }
    setSavedCreations(loadSavedCreations());
  }, []);

  // Aplicar un GenerationJob completado al estado
  const applyCompletedJob = useCallback(
    (
      job: GenerationJob,
      targetDesign?: CreatorDesignOption,
      options?: { moveToTop?: boolean },
    ) => {
      const variants = Array.isArray(job.variants) ? job.variants : [];
      const chosenVariantId =
        job.settings?.selectedVariantId || variants[0]?.id || null;
      const chosenVariant =
        variants.find((v) => v.id === chosenVariantId) || variants[0];
      const outputUrl = chosenVariant?.imageUrl || job.outputImageUrl || null;
      if (!outputUrl) return;

      const matchedDesign =
        targetDesign || resolveDesignById(job.templateId || activeDesign.id);
      setActiveDesign(matchedDesign);
      setActiveJobId(job.id);
      setActiveVariants(variants);
      setActiveVariantId(chosenVariantId);
      setActiveImageUrl(outputUrl);
      setActivePetPhotoUrl(job.petImageUrl || null);

      const saved = mapJobToSavedCreation(job, () => matchedDesign.name);
      if (saved) {
        const entry: SavedStudioCreation = {
          ...saved,
          productSlug: matchedDesign.productSlug,
        };
        const moveToTop = options?.moveToTop !== false;
        if (moveToTop) {
          const nextList = upsertSavedCreation(entry);
          setSavedCreations(nextList);
        } else {
          setSavedCreations((prev) => {
            const idx = prev.findIndex((c) => c.jobId === entry.jobId);
            if (idx === -1) {
              return upsertSavedCreation(entry);
            }
            const next = [...prev];
            next[idx] = entry;
            return next;
          });
        }
        setActiveCreationId(saved.jobId);
      }
    },
    [activeDesign.id, resolveDesignById],
  );

  // Hidratar `?job=<id>` desde localStorage o `/api/jobs/[id]`
  useEffect(() => {
    if (!urlJobId) {
      setIsHydratingJob(false);
      return;
    }

    // Si el cambio de ?job= vino de un clic en "Tus versiones", no re-hidratar ni alterar el orden
    if (skipNextUrlHydrationJobIdRef.current === urlJobId) {
      skipNextUrlHydrationJobIdRef.current = null;
      setIsHydratingJob(false);
      return;
    }

    let cancelled = false;
    setIsHydratingJob(true);

    // 1. Pintado inmediato desde caché local si ya existe
    const localList = loadSavedCreations();
    const localMatch = localList.find((c) => c.jobId === urlJobId);
    if (localMatch && localMatch.fusedResultUrl) {
      setActiveJobId(localMatch.jobId);
      setActiveVariants(localMatch.variants || []);
      setActiveVariantId(localMatch.selectedVariantId || null);
      setActiveImageUrl(localMatch.fusedResultUrl);
      setActivePetPhotoUrl(localMatch.petImageUrl || null);
      const matchedDesign = resolveDesignById(localMatch.characterId);
      setActiveDesign(matchedDesign);
    }

    // 2. Sincronizar estado fresco desde el servidor sin reordenar la lista existente
    fetch(`/api/jobs/${encodeURIComponent(urlJobId)}`, { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (cancelled) return;
        const job = json?.job as GenerationJob | undefined;
        if (job && job.status === "completed") {
          applyCompletedJob(job, undefined, { moveToTop: false });
        }
      })
      .catch(() => {
        // Mantener caché local si falla la red
      })
      .finally(() => {
        if (!cancelled) setIsHydratingJob(false);
      });

    return () => {
      cancelled = true;
    };
  }, [urlJobId, applyCompletedJob, resolveDesignById]);

  // Construir lista deduplicada en orden estable (sin reordenar al seleccionar otra versión)
  const versionTiles = useMemo<VersionGalleryTile[]>(() => {
    const seen = new Set<string>();
    const list: VersionGalleryTile[] = [];

    // 1. Mantener el orden cronológico guardado en `savedCreations`
    for (const creation of savedCreations) {
      if (creation.productSlug === "fotolienzo") continue;
      const vars =
        Array.isArray(creation.variants) && creation.variants.length > 0
          ? creation.variants
          : [
              {
                id: creation.selectedVariantId || "variant-1",
                provider: "gemini" as const,
                providerTitle: "Propuesta 1",
                modelUsed: "",
                imageUrl: creation.fusedResultUrl,
                executionSeconds: 0,
              },
            ];
      for (const v of vars) {
        if (!v.imageUrl || seen.has(v.imageUrl)) continue;
        seen.add(v.imageUrl);
        list.push({
          key: `${creation.jobId}:${v.id}`,
          jobId: creation.jobId,
          variantId: v.id,
          characterId: creation.characterId,
          characterName: creation.characterName,
          imageUrl: v.imageUrl,
          petImageUrl: creation.petImageUrl,
          variants: vars,
        });
      }
    }

    // 2. Respaldo solo si el trabajo activo todavía no figura en `savedCreations`
    if (activeJobId && activeVariants.length > 0) {
      for (const variant of activeVariants) {
        if (!variant.imageUrl || seen.has(variant.imageUrl)) continue;
        seen.add(variant.imageUrl);
        list.unshift({
          key: `${activeJobId}:${variant.id}`,
          jobId: activeJobId,
          variantId: variant.id,
          characterId: activeDesign.id,
          characterName: activeDesign.name,
          imageUrl: variant.imageUrl,
          petImageUrl: activePetPhotoUrl || photos[0]?.dataUrl || "",
          variants: activeVariants,
        });
      }
    } else if (activeJobId && activeImageUrl && !seen.has(activeImageUrl)) {
      seen.add(activeImageUrl);
      list.unshift({
        key: `${activeJobId}:main`,
        jobId: activeJobId,
        variantId: activeVariantId,
        characterId: activeDesign.id,
        characterName: activeDesign.name,
        imageUrl: activeImageUrl,
        petImageUrl: activePetPhotoUrl || photos[0]?.dataUrl || "",
        variants: activeVariants,
      });
    }

    return list;
  }, [
    activeJobId,
    activeVariants,
    activeImageUrl,
    activeVariantId,
    activeDesign.id,
    activeDesign.name,
    activePetPhotoUrl,
    photos,
    savedCreations,
  ]);

  const handlePhotosChange = (next: UploadedPhotoItem[]) => {
    setPhotos(next);
    setErrorMessage(null);
    setNeedsAuthRedirect(false);
    saveSessionPhotoList(
      next.map((p) => ({ dataUrl: p.dataUrl, fileName: p.fileName })),
    );
  };

  // Lanzar nueva generación (desde pantalla inicial o desde modal "Edita tu obra maestra")
  const runNewGeneration = async (
    targetDesign: CreatorDesignOption,
    sourcePhotos: UploadedPhotoItem[],
    customPrompt?: string,
  ) => {
    if (sourcePhotos.length === 0 || isGenerating) return;

    setIsEditModalOpen(false);
    setErrorMessage(null);
    setNeedsAuthRedirect(false);
    setLoaderTitle("Pintando tu retrato");
    setIsGenerating(true);
    setGenerationProgress(8);

    saveSessionPhotoList(
      sourcePhotos.map((p) => ({ dataUrl: p.dataUrl, fileName: p.fileName })),
    );

    try {
      const completedJob = await startAndTrackPortraitGeneration({
        characterId: targetDesign.id,
        photos: sourcePhotos.map((p) => p.dataUrl),
        customPrompt: customPrompt?.trim() || null,
        onProgress: (pct) => setGenerationProgress(pct),
      });

      applyCompletedJob(completedJob, targetDesign);
      setStep(1);

      const nextUrl = `/preview/${encodeURIComponent(completedJob.id)}`;
      window.history.replaceState({}, "", nextUrl);
    } catch (err: unknown) {
      if (
        err instanceof PortraitGenerationError &&
        err.code === "GUEST_GENERATION_LIMIT_REACHED"
      ) {
        setNeedsAuthRedirect(true);
        setErrorMessage(err.message);
      } else {
        setErrorMessage(
          err instanceof Error
            ? err.message
            : "No pudimos generar tu retrato en este momento. Intenta nuevamente.",
        );
      }
    } finally {
      setIsGenerating(false);
      setGenerationProgress(0);
    }
  };

  // Reintentar: pide una nueva variación en `/api/jobs/[id]/variation`; si alcanzó el límite de 3 variaciones, crea una nueva generación fresca
  const handleRetryVariation = async () => {
    if (!activeJobId || isGenerating) return;

    setErrorMessage(null);
    setNeedsAuthRedirect(false);
    setLoaderTitle("Pintando una nueva versión");
    setIsGenerating(true);
    setGenerationProgress(18);

    try {
      const res = await fetch(
        `/api/jobs/${encodeURIComponent(activeJobId)}/variation`,
        {
          method: "POST",
        },
      );
      const json = await res.json().catch(() => ({}));

      if (res.status === 409 || json.code === "MAX_VARIATIONS_REACHED") {
        // Si ya tiene 3 variaciones y disponemos de foto(s), iniciar una nueva generación limpia
        const fallbackPhotos =
          photos.length > 0
            ? photos
            : activePetPhotoUrl
              ? [{ id: "existing", dataUrl: activePetPhotoUrl }]
              : [];
        if (fallbackPhotos.length > 0) {
          setIsGenerating(false);
          await runNewGeneration(activeDesign, fallbackPhotos);
          return;
        }
        throw new Error(
          json.error ||
            "Alcanzaste el límite de reintentos para esta imagen. Usa Editar para subir otra foto o probar otro estilo.",
        );
      }

      if (!res.ok || !json.job) {
        throw new Error(
          json.error || "No se pudo generar otra versión en este momento.",
        );
      }

      setGenerationProgress(100);
      applyCompletedJob(json.job as GenerationJob, activeDesign, {
        moveToTop: false,
      });
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : "No se pudo generar otra versión. Intenta nuevamente.",
      );
    } finally {
      setIsGenerating(false);
      setGenerationProgress(0);
    }
  };

  const handleSelectVersion = (tile: VersionGalleryTile) => {
    const matchedDesign = resolveDesignById(tile.characterId);
    skipNextUrlHydrationJobIdRef.current = tile.jobId;
    setActiveDesign(matchedDesign);
    setActiveJobId(tile.jobId);
    setActiveVariants(tile.variants);
    setActiveVariantId(tile.variantId);
    setActiveImageUrl(tile.imageUrl);
    if (tile.petImageUrl) {
      setActivePetPhotoUrl(tile.petImageUrl);
    }
    // Guardar la variante seleccionada en el lugar sin alterar el orden de `savedCreations`
    setSavedCreations((prev) => {
      const idx = prev.findIndex((c) => c.jobId === tile.jobId);
      if (idx === -1) return prev;
      const next = [...prev];
      next[idx] = {
        ...next[idx],
        selectedVariantId: tile.variantId,
        fusedResultUrl: tile.imageUrl,
      };
      try {
        window.localStorage.setItem(
          "apolena_saved_creations_v1",
          JSON.stringify(next),
        );
      } catch {
        // ignore
      }
      return next;
    });
    setIsAllVersionsOpen(false);
    const nextUrl = `/preview/${encodeURIComponent(tile.jobId)}`;
    window.history.replaceState({}, "", nextUrl);
  };

  const goToPreviewStep = () => {
    if (activeJobId && step === 2) {
      router.push(`/preview/${encodeURIComponent(activeJobId)}`);
      return;
    }
    setStep(1);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const goToCustomizeStep = () => {
    if (!hasGeneratedResult) return;
    if (activeJobId) {
      router.push(`/personalizar/${encodeURIComponent(activeJobId)}`);
      return;
    }
    setStep(2);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  // Precio total en Paso 2
  const unitPricePen =
    (selectedSize?.pricePen || 0) + (selectedFrame?.priceModifierPen || 0);
  const originalUnitPricePen =
    selectedSize?.isPromoApplied &&
    selectedSize.originalPricePen &&
    selectedSize.originalPricePen > selectedSize.pricePen
      ? selectedSize.originalPricePen + (selectedFrame?.priceModifierPen || 0)
      : null;

  const isPencilStyle = activeDesign.productType === "retrato_lapiz";

  const handleAddToCart = (goToCheckout: boolean) => {
    if (!activeImageUrl || !selectedSize || !selectedFrame) return;

    const orientedPrint = formatOrientedDimensions(selectedSize, "portrait");
    const hasInscription =
      includePetInscription && Boolean(petInscriptionName.trim());

    addItem(
      {
        product_id: activeDesign.productId,
        generation_job_id: activeJobId,
        selected_variant_id: activeVariantId || "variant-1",
        pet_photo_url: activePetPhotoUrl || photos[0]?.dataUrl || null,
        generated_art_url: activeImageUrl,
        unit_price: unitPricePen,
        customizations: {
          product_type: activeDesign.productType,
          orientation: "portrait",
          crop_position: {
            x: Number(cropPosition.x.toFixed(4)),
            y: Number(cropPosition.y.toFixed(4)),
          },
          theme_id: activeDesign.id,
          theme_name: activeDesign.name,
          size_id: selectedSize.id,
          size_label: `${orientedPrint.cmDimensions} (${orientedPrint.inchDimensions})`,
          cm_dimensions: orientedPrint.cmDimensions,
          dpi: selectedSize.dpi,
          finish_mode: "full-bleed",
          finish_label: "Lienzo Completo (Full Screen)",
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
          pet_count: Math.max(1, photos.length || 1),
          selected_variant_id: activeVariantId || "variant-1",
          dedication_note: dedicationNote.trim() || null,
          pet_inscription: hasInscription
            ? {
                enabled: true,
                pet_name: petInscriptionName.trim(),
                color: isPencilStyle ? "dark" : petInscriptionColor,
                style: isPencilStyle
                  ? "pencil-calligraphy-bottom"
                  : `brush-${petInscriptionColor}-diagonal`,
              }
            : null,
        },
      },
      { openDrawer: !goToCheckout },
    );

    if (goToCheckout) {
      router.push("/cart");
    }
  };

  const handleBackNavigation = () => {
    if (step === 2) {
      goToPreviewStep();
      return;
    }
    if (typeof window !== "undefined" && window.history.length > 1) {
      router.back();
    } else {
      router.push("/productos");
    }
  };

  const visibleVersionThumbnails = versionTiles.slice(0, 4);
  const overflowVersionCount = Math.max(0, versionTiles.length - 4);
  const hasGeneratedResult = Boolean(activeImageUrl);

  return (
    <div className="min-h-screen flex flex-col bg-white text-[#111816]">
      <Header promoBannerText={headerPromoBannerText} />

      {/* Franja promocional compartida con nieve suave (solo en Paso 1 para mantener Paso 2 ultralimpio) */}
      {step === 1 && promoTitle && (
        <StorefrontPromoBar
          title={promoTitle}
          subtitle={promoSubtitle}
          href={null}
        />
      )}

      {/* Barra superior compacta: botón atrás + Stepper 1 Crear — 2 Personalizar — 3 Pedido */}
      <div className="w-full max-w-6xl mx-auto px-4 sm:px-6 pt-3 pb-2.5">
        <div className="relative flex items-center justify-center min-h-[38px]">
          <button
            type="button"
            onClick={handleBackNavigation}
            aria-label={step === 2 ? "Volver al paso Crear" : "Volver atrás"}
            className="absolute left-0 w-10 h-10 rounded-full border border-stone-200 bg-white hover:bg-stone-50 text-stone-700 flex items-center justify-center transition-colors cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <nav
            aria-label="Progreso de creación"
            className="flex items-center gap-2.5 sm:gap-4 text-[13px] sm:text-sm"
          >
            {/* Paso 1: Crear */}
            <button
              type="button"
              onClick={goToPreviewStep}
              className={`inline-flex items-center gap-2 font-semibold transition-colors cursor-pointer ${
                step === 1
                  ? "text-[#111816]"
                  : "text-primary hover:text-primary-600"
              }`}
            >
              <span
                className={`w-6 h-6 rounded-full text-xs font-bold flex items-center justify-center ${
                  step === 1
                    ? "bg-[#111816] text-white"
                    : "bg-primary text-white"
                }`}
              >
                {step > 1 ? <Check className="w-3.5 h-3.5 stroke-[3]" /> : "1"}
              </span>
              <span>Crear</span>
            </button>

            <span className="w-7 sm:w-14 h-px bg-stone-200" aria-hidden="true" />

            {/* Paso 2: Personalizar */}
            <button
              type="button"
              disabled={!hasGeneratedResult}
              onClick={goToCustomizeStep}
              className={`inline-flex items-center gap-2 font-semibold transition-colors ${
                step === 2
                  ? "text-[#111816] cursor-pointer"
                  : hasGeneratedResult
                    ? "text-stone-500 hover:text-[#111816] cursor-pointer"
                    : "text-stone-400 cursor-not-allowed"
              }`}
            >
              <span
                className={`w-6 h-6 rounded-full text-xs font-bold flex items-center justify-center ${
                  step === 2
                    ? "bg-[#111816] text-white"
                    : "border border-stone-300 text-stone-400"
                }`}
              >
                2
              </span>
              <span>Personalizar</span>
            </button>

            <span className="w-7 sm:w-14 h-px bg-stone-200" aria-hidden="true" />

            {/* Paso 3: Pedido */}
            <span className="inline-flex items-center gap-2 font-medium text-stone-400">
              <span className="w-6 h-6 rounded-full border border-stone-300 text-xs font-bold flex items-center justify-center">
                3
              </span>
              <span>Pedido</span>
            </span>
          </nav>
        </div>
      </div>

      {/* ================================================================= */}
      {/* CONTENIDO PRINCIPAL: PASO 1 (CREAR) O PASO 2 (PERSONALIZAR)       */}
      {/* ================================================================= */}
      <main className="flex-1 w-full">
        {step === 1 ? (
          <>
            <section className="w-full max-w-[540px] mx-auto px-4 sm:px-6 pt-1 pb-12 sm:pb-14 space-y-4">
              {errorMessage && (
                <div
                  role="alert"
                  className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-xs text-red-800 space-y-1.5"
                >
                  <p className="font-medium leading-relaxed">{errorMessage}</p>
                  {needsAuthRedirect && (
                    <Link
                      href={`/login?next=${encodeURIComponent(`/crear/${activeDesign.id}`)}`}
                      className="inline-flex items-center font-bold text-primary underline underline-offset-2"
                    >
                      Iniciar sesión gratis →
                    </Link>
                  )}
                </div>
              )}

              {isHydratingJob && !hasGeneratedResult ? (
                <div className="w-full max-w-[380px] mx-auto aspect-[2/3] rounded-2xl bg-stone-100 animate-pulse border border-stone-200/70" />
              ) : hasGeneratedResult && activeImageUrl ? (
                <>
                  {/* TARJETA PROTAGONISTA CON RESULTADO COMPLETO SIN RECORTES (PROPORCIÓN NATURAL REAL) */}
                  <div className="relative w-fit max-w-full mx-auto rounded-2xl overflow-hidden bg-white border border-stone-200/80 shadow-[0_14px_40px_-16px_rgba(17,24,22,0.22)] select-none">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={activeImageUrl}
                      alt={`Vista previa de retrato personalizado ${activeDesign.name}`}
                      draggable={false}
                      onContextMenu={(e) => e.preventDefault()}
                      style={{
                        maxHeight: "max(360px, calc(100svh - 210px))",
                      }}
                      className="block w-auto max-w-full h-auto object-contain"
                    />

                    {/* Insignia de descuento arriba a la derecha */}
                    {discountBadgeText && (
                      <div className="absolute top-4 right-4 bg-primary-600/95 text-white text-sm sm:text-[15px] font-semibold px-4 py-2 rounded-lg shadow-sm">
                        {discountBadgeText}
                      </div>
                    )}

                    {/* Botones flotantes Reintentar / Editar abajo al centro */}
                    <div className="absolute bottom-5 inset-x-0 flex items-center justify-center gap-3 px-4">
                      <button
                        type="button"
                        disabled={isGenerating}
                        onClick={handleRetryVariation}
                        className="inline-flex items-center justify-center gap-2 rounded-full bg-white/95 hover:bg-white text-[#111816] text-sm sm:text-[15px] font-semibold px-6 sm:px-7 py-3 shadow-lg border border-stone-200/80 transition-all active:scale-[0.97] cursor-pointer disabled:opacity-60"
                      >
                        <RotateCw className="w-4 h-4" />
                        <span>Reintentar</span>
                      </button>

                      <button
                        type="button"
                        disabled={isGenerating}
                        onClick={() => setIsEditModalOpen(true)}
                        className="inline-flex items-center justify-center gap-2 rounded-full bg-white/95 hover:bg-white text-[#111816] text-sm sm:text-[15px] font-semibold px-6 sm:px-7 py-3 shadow-lg border border-stone-200/80 transition-all active:scale-[0.97] cursor-pointer disabled:opacity-60"
                      >
                        <Pencil className="w-4 h-4" />
                        <span>Editar</span>
                      </button>
                    </div>
                  </div>

                  {/* TUS VERSIONES + VER TODOS */}
                  {versionTiles.length > 0 && (
                    <div className="pt-1 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="inline-flex items-center gap-2 text-[13px] sm:text-sm font-semibold text-[#111816]">
                          <Clock className="w-4 h-4 text-stone-500" />
                          <span>Tus versiones</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setIsAllVersionsOpen(true)}
                          className="text-[13px] sm:text-sm font-medium text-stone-600 hover:text-[#111816] underline underline-offset-2 cursor-pointer"
                        >
                          Ver todos ({versionTiles.length})
                        </button>
                      </div>

                      <div className="flex items-center gap-2.5 sm:gap-3 overflow-x-auto pb-1">
                        {visibleVersionThumbnails.map((tile) => {
                          const isCurrent = tile.imageUrl === activeImageUrl;
                          return (
                            <button
                              key={tile.key}
                              type="button"
                              onClick={() => handleSelectVersion(tile)}
                              aria-label={`Ver versión ${tile.characterName}`}
                              className={`relative w-[64px] h-[64px] sm:w-[76px] sm:h-[76px] rounded-2xl overflow-hidden shrink-0 border-2 transition-all cursor-pointer ${
                                isCurrent
                                  ? "border-[#111816] ring-2 ring-[#111816]/15"
                                  : "border-stone-200 hover:border-stone-400 opacity-85 hover:opacity-100"
                              }`}
                            >
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={tile.imageUrl}
                                alt={tile.characterName}
                                className="w-full h-full object-cover"
                              />
                            </button>
                          );
                        })}

                        {overflowVersionCount > 0 && (
                          <button
                            type="button"
                            onClick={() => setIsAllVersionsOpen(true)}
                            className="w-[64px] h-[64px] sm:w-[76px] sm:h-[76px] rounded-2xl bg-stone-100 hover:bg-stone-200/80 border border-stone-200 text-sm font-semibold text-stone-700 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                          >
                            +{overflowVersionCount}
                          </button>
                        )}
                      </div>
                    </div>
                  )}

                  {/* CTA PRINCIPAL HACIA PASO 2 (PERSONALIZAR) */}
                  <button
                    type="button"
                    onClick={goToCustomizeStep}
                    className="w-full h-[56px] inline-flex items-center justify-center gap-2.5 rounded-full bg-[#111816] hover:bg-primary text-white font-semibold text-[15.5px] sm:text-base shadow-[0_10px_24px_-10px_rgba(17,24,22,0.45)] transition-all active:scale-[0.98] cursor-pointer"
                  >
                    <span>Personalizar tu cuadro</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </>
              ) : (
                <>
                  {/* VISTA PREVIA DEL ESTILO SELECCIONADO + CARGA MULTI-FOTO */}
                  <div
                    style={{
                      maxWidth: "max(300px, calc((100svh - 240px) * 0.8))",
                    }}
                    className="relative w-full mx-auto aspect-[4/5] rounded-2xl overflow-hidden bg-stone-100 border border-stone-200/80 shadow-[0_10px_30px_-14px_rgba(17,24,22,0.16)]"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={activeDesign.previewUrl}
                      alt={activeDesign.name}
                      className="w-full h-full object-cover object-top"
                    />

                    {discountBadgeText && (
                      <div className="absolute top-4 right-4 bg-primary-600/95 text-white text-sm sm:text-[15px] font-semibold px-4 py-2 rounded-lg shadow-sm">
                        {discountBadgeText}
                      </div>
                    )}

                    <div className="absolute bottom-3.5 left-3.5 right-3.5 flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-white/95 backdrop-blur-xs text-[#111816] text-xs font-semibold px-3.5 py-1.5 shadow-sm border border-stone-200/80">
                        <Sparkles className="w-3.5 h-3.5 text-[#D99B26]" />
                        <span>{activeDesign.name}</span>
                      </span>

                      <button
                        type="button"
                        onClick={() => setIsEditModalOpen(true)}
                        className="inline-flex items-center gap-1 rounded-full bg-white/95 hover:bg-white text-stone-700 text-xs font-semibold px-3 py-1.5 shadow-sm border border-stone-200/80 cursor-pointer"
                      >
                        <Pencil className="w-3 h-3" />
                        <span>Cambiar estilo</span>
                      </button>
                    </div>
                  </div>

                  <MultiPhotoDropTray
                    alwaysShowTray
                    photos={photos}
                    onChangePhotos={handlePhotosChange}
                    onSubmit={() => runNewGeneration(activeDesign, photos)}
                    isSubmitting={isGenerating}
                    submitLabel="Crea tu obra maestra"
                  />

                  {versionTiles.length > 0 && (
                    <div className="pt-2 space-y-2.5 border-t border-stone-100">
                      <div className="flex items-center justify-between gap-2">
                        <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#111816]">
                          <Clock className="w-3.5 h-3.5 text-stone-500" />
                          <span>Tus versiones anteriores</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setIsAllVersionsOpen(true)}
                          className="text-xs font-medium text-stone-600 hover:text-[#111816] underline underline-offset-2 cursor-pointer"
                        >
                          Ver todos ({versionTiles.length})
                        </button>
                      </div>
                      <div className="flex items-center gap-2.5 sm:gap-3 overflow-x-auto pb-1">
                        {visibleVersionThumbnails.map((tile) => (
                          <button
                            key={tile.key}
                            type="button"
                            onClick={() => handleSelectVersion(tile)}
                            className="w-[64px] h-[64px] sm:w-[76px] sm:h-[76px] rounded-2xl overflow-hidden shrink-0 border border-stone-200 hover:border-[#111816] transition-all cursor-pointer"
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={tile.imageUrl}
                              alt={tile.characterName}
                              className="w-full h-full object-cover"
                            />
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}
            </section>

            {/* BANDA "TODO COMIENZA CON TU FOTO." */}
            <PhotoTipsBand />
          </>
        ) : (
          /* =============================================================== */
          /* PASO 2: PERSONALIZAR CUADRO (LIMPIO ESTILO FRAME & TAIL)         */
          /* =============================================================== */
          activeImageUrl &&
          selectedSize &&
          selectedFrame && (
            <CustomizeStepView
              imageUrl={activeImageUrl}
              designName={activeDesign.name}
              isPencilStyle={isPencilStyle}
              sizes={availableSizes}
              selectedSize={selectedSize}
              onSelectSize={setSelectedSize}
              frames={availableFrames}
              selectedFrame={selectedFrame}
              onSelectFrame={setSelectedFrame}
              onPreviewFrame={setPreviewFrameModal}
              includePetInscription={includePetInscription}
              onTogglePetInscription={setIncludePetInscription}
              petInscriptionName={petInscriptionName}
              onChangePetInscriptionName={setPetInscriptionName}
              petInscriptionColor={petInscriptionColor}
              onChangePetInscriptionColor={setPetInscriptionColor}
              dedicationNote={dedicationNote}
              onChangeDedicationNote={setDedicationNote}
              cropPosition={cropPosition}
              unitPricePen={unitPricePen}
              originalUnitPricePen={originalUnitPricePen}
              onAddToCart={handleAddToCart}
            />
          )
        )}
      </main>

      {step === 1 && <Footer />}

      {/* ================================================================= */}
      {/* OVERLAY LOADER "PINTANDO TU RETRATO"                              */}
      {/* ================================================================= */}
      <PortraitPaintingLoaderModal
        open={isGenerating}
        progress={generationProgress}
        title={loaderTitle}
      />

      {/* ================================================================= */}
      {/* MODAL "EDITA TU OBRA MAESTRA" (ESTILOS + CAMBIOS + FOTOS)          */}
      {/* ================================================================= */}
      <EditMasterpieceModal
        open={isEditModalOpen}
        onClose={() => setIsEditModalOpen(false)}
        currentDesign={activeDesign}
        allDesigns={allDesigns}
        photos={
          photos.length > 0
            ? photos
            : activePetPhotoUrl
              ? [{ id: "active-pet", dataUrl: activePetPhotoUrl }]
              : []
        }
        onChangePhotos={handlePhotosChange}
        isSubmitting={isGenerating}
        onSubmitEdit={({
          design: chosenDesign,
          photos: chosenPhotos,
          customPrompt,
        }) => {
          void runNewGeneration(chosenDesign, chosenPhotos, customPrompt);
        }}
      />

      {/* ================================================================= */}
      {/* MODAL VER TODAS LAS VERSIONES                                     */}
      {/* ================================================================= */}
      {isAllVersionsOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Todas tus versiones"
          className="fixed inset-0 z-[130] flex items-center justify-center p-4 bg-black/45 backdrop-blur-xs animate-in fade-in duration-150"
          onClick={() => setIsAllVersionsOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl max-h-[85vh] overflow-y-auto rounded-3xl bg-white border border-stone-200 shadow-2xl p-5 sm:p-6 space-y-4"
          >
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-serif text-xl font-bold text-[#111816]">
                Tus versiones ({versionTiles.length})
              </h2>
              <button
                type="button"
                onClick={() => setIsAllVersionsOpen(false)}
                aria-label="Cerrar"
                className="w-8 h-8 rounded-full bg-stone-100 hover:bg-stone-200 text-stone-700 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {versionTiles.map((tile) => {
                const isCurrent = tile.imageUrl === activeImageUrl;
                return (
                  <button
                    key={tile.key}
                    type="button"
                    onClick={() => handleSelectVersion(tile)}
                    className={`group rounded-2xl overflow-hidden border-2 text-left transition-all cursor-pointer ${
                      isCurrent
                        ? "border-[#111816] ring-2 ring-[#111816]/15"
                        : "border-stone-200 hover:border-stone-400"
                    }`}
                  >
                    <div className="aspect-[4/5] w-full bg-stone-100 overflow-hidden">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={tile.imageUrl}
                        alt={tile.characterName}
                        className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                      />
                    </div>
                    <div className="px-2.5 py-2 bg-white">
                      <p className="text-xs font-semibold text-[#111816] truncate">
                        {tile.characterName}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Modal de vista previa de marco */}
      <FramePreviewModal
        frame={previewFrameModal}
        selectedFrameId={selectedFrame?.id || ""}
        onSelect={(frame) => {
          setSelectedFrame(frame);
          setPreviewFrameModal(null);
        }}
        onClose={() => setPreviewFrameModal(null)}
      />
    </div>
  );
}
