"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  Loader2,
  Share2,
  ShieldCheck,
  Sparkles,
  Users,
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
import { PetInscriptionCard } from "@/components/canvas/PetInscriptionCard";
import { OrderSummaryCard } from "@/components/canvas/OrderSummaryCard";
import {
  PostAddToCartModal,
  type PostAddToCartSummary,
} from "@/components/canvas/PostAddToCartModal";
import { SavedCreationsBar } from "@/components/canvas/SavedCreationsBar";
import { ProposalVariationBar } from "@/components/canvas/ProposalVariationBar";
import { StudioFormatBar } from "@/components/studio/StudioFormatBar";
import { GalleryFrameThumbnail } from "@/components/GalleryPortraitCard";
import { loadSessionStudioPhoto } from "@/lib/studio-photo-cache";
import { ChangePhotoButton, StudioActionButton } from "@/components/canvas/StudioActionButton";
import {
  DuoPetUploadCard,
  type DuoUploadMode,
} from "@/components/canvas/DuoPetUploadCard";
import SocialShareModal from "@/components/SocialShareModal";
import { WhatsappAssistButton } from "@/components/WhatsappAssistButton";
import { LeadEmailGateModal } from "@/components/LeadEmailGateModal";
import { CharacterHoverGalleryOverlay } from "@/components/CharacterHoverGalleryOverlay";
import { HorizontalScrollStrip } from "@/components/ui/HorizontalScrollStrip";
import { resolveHomeCarouselVariantGallery } from "@/lib/character-variants";
import type { FamousCharacter } from "@/data/characters";
import {
  DEFAULT_DUO_CHARACTERS,
  DEFAULT_DUO_WALL_ART_PRODUCT_ID,
  DUO_WALL_ART_PRODUCT_SLUG,
  DUO_WALL_ART_PRODUCT_TYPE,
  buildDuoSpatialDirective,
  isDuoCharacterId,
} from "@/lib/duo-wall-art";
import {
  DEFAULT_PET_INSCRIPTION_COLOR,
  resolvePetInscriptionColor,
  type PetInscriptionColorId,
} from "@/lib/pet-inscription";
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
import {
  getKnownLeadEmail,
  saveKnownLeadEmail,
  syncLeadActivity,
} from "@/lib/lead-capture";
import {
  type SavedStudioCreation,
  loadSavedCreations,
  upsertSavedCreation,
} from "@/lib/studio-drafts";
import { watchGenerationJob } from "@/lib/job-watcher";

interface DuoProposal {
  id: string;
  label: string;
  imageUrl: string;
}

const DUO_STATE_STORAGE_KEY = "apolena_duo_wall_art_state_v1";

function CuadrosDuoStudioContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const {
    addItem: addItemToCart,
    updateItem: updateCartItem,
    itemCount: cartTotalQuantity,
    openDrawer: openCartDrawer,
  } = useCart();

  const stopWatcherRef = useRef<(() => void) | null>(null);
  const generateCtaRef = useRef<HTMLButtonElement>(null);

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [editingCartItemId, setEditingCartItemId] = useState<string | null>(null);

  // Catálogo dinámico del producto `cuadros-duo`
  const [productId, setProductId] = useState<string>(DEFAULT_DUO_WALL_ART_PRODUCT_ID);
  const [duoCharacters, setDuoCharacters] = useState<FamousCharacter[]>(
    DEFAULT_DUO_CHARACTERS,
  );
  const [selectedCategory, setSelectedCategory] = useState<string>("Todos");
  const [hoveredDuoCharId, setHoveredDuoCharId] = useState<string | null>(null);
  const [duoSlideIndexByChar, setDuoSlideIndexByChar] = useState<
    Record<string, number>
  >({});
  const [selectedCharacter, setSelectedCharacter] = useState<FamousCharacter>(
    DEFAULT_DUO_CHARACTERS[0],
  );
  const [catalogSizes, setCatalogSizes] = useState<ResolvedPrintPreset[]>(
    () =>
      PRINT_PRESETS.map((s) => ({
        ...s,
        pricePen: s.pricePen + 30,
      })),
  );
  const [catalogFrames, setCatalogFrames] = useState<FrameOption[]>(FRAME_OPTIONS);
  const [selectedSize, setSelectedSize] = useState<ResolvedPrintPreset>(
    () =>
      PRINT_PRESETS.map((s) => ({ ...s, pricePen: s.pricePen + 30 })).find((s) =>
        s.cmDimensions.includes("40 × 60"),
      ) || { ...PRINT_PRESETS[0], pricePen: PRINT_PRESETS[0].pricePen + 30 },
  );
  const [selectedFrame, setSelectedFrame] = useState<FrameOption>(FRAME_OPTIONS[0]);

  // Subida Dúo (2 fotos separadas o 1 foto grupal)
  const [uploadMode, setUploadMode] = useState<DuoUploadMode>("two-photos");
  const [leftPetImage, setLeftPetImage] = useState<string | null>(null);
  const [rightPetImage, setRightPetImage] = useState<string | null>(null);
  const [groupPetImage, setGroupPetImage] = useState<string | null>(null);
  const [swapGroupSides, setSwapGroupSides] = useState(false);

  // Generación
  const [isGenerating, setIsGenerating] = useState(false);
  const [genProgress, setGenProgress] = useState(0);
  const [genStatusText, setGenStatusText] = useState(
    "Componiendo tu Cuadro Dúo de 2 mascotas...",
  );
  const [genError, setGenError] = useState<string | null>(null);
  const [activeJobId, setActiveJobId] = useState<string | null>(null);
  const [proposals, setProposals] = useState<DuoProposal[]>([]);
  const [selectedProposalIdx, setSelectedProposalIdx] = useState(0);

  // Personalización Paso 3
  const [includePetInscription, setIncludePetInscription] = useState(false);
  const [petInscriptionName, setPetInscriptionName] = useState("");
  const [petInscriptionColor, setPetInscriptionColor] =
    useState<PetInscriptionColorId>(DEFAULT_PET_INSCRIPTION_COLOR);
  const [previewFrameModal, setPreviewFrameModal] = useState<FrameOption | null>(null);
  const [showSocialShareModal, setShowSocialShareModal] = useState(false);
  const [appliedCoupon, setAppliedCoupon] = useState<AppliedCouponClient | null>(null);
  const [postAddModalSummary, setPostAddModalSummary] =
    useState<PostAddToCartSummary | null>(null);

  // Auth & Lead Gate
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [knownLeadEmail, setKnownLeadEmail] = useState<string | null>(null);
  const [isLeadCheckReady, setIsLeadCheckReady] = useState(false);
  const [bypassEmailGateFromRecovery, setBypassEmailGateFromRecovery] = useState(false);

  const activeArtworkUrl =
    proposals[selectedProposalIdx]?.imageUrl || proposals[0]?.imageUrl || "";

  // Cargar catálogo dinámico de `cuadros-duo` + heredar fotos de marcos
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
        const duoProduct = products.find(
          (p: any) =>
            p.slug === DUO_WALL_ART_PRODUCT_SLUG ||
            p.product_type === DUO_WALL_ART_PRODUCT_TYPE,
        );
        const refProduct =
          products.find((p: any) => p.slug === "cuadros-personalizados") ||
          products.find((p: any) => p.slug === "fotolienzo") ||
          null;

        const cfg = duoProduct?.customization_config || {};
        const refCfg = refProduct?.customization_config || {};

        if (duoProduct?.id) {
          setProductId(duoProduct.id);
        }

        if (Array.isArray(cfg.characters) && cfg.characters.length > 0) {
          const activeChars = cfg.characters.filter(
            (c: FamousCharacter) => c.isAvailable !== false,
          );
          if (activeChars.length > 0) {
            setDuoCharacters(activeChars);
            const charParam = searchParams.get("character");
            const matched = charParam
              ? activeChars.find(
                  (c: FamousCharacter) =>
                    c.id.toLowerCase() === charParam.toLowerCase(),
                )
              : null;
            setSelectedCharacter((prev) => matched || activeChars.find((c: FamousCharacter) => c.id === prev.id) || activeChars[0]);
          }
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
                (Array.isArray(frame.images) &&
                  frame.images.filter(Boolean).length > 0) ||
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
              const match = mergedFrames.find((f) => f.id === prev.id);
              return match || mergedFrames[0];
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
      .finally(() => setIsLeadCheckReady(true));
  }, [searchParams]);

  // Restaurar desde ?editCartItem, ?job, ?character o sessionStorage
  useEffect(() => {
    const editId = searchParams.get("editCartItem");
    if (editId) {
      const found = loadStoredCart().items.find(
        (it) =>
          it.id === editId &&
          it.customizations?.product_type === DUO_WALL_ART_PRODUCT_TYPE,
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
        if (found.generation_job_id) setActiveJobId(found.generation_job_id);
        if (c.theme_id) {
          const matchedChar = duoCharacters.find((ch) => ch.id === c.theme_id);
          if (matchedChar) setSelectedCharacter(matchedChar);
        }
        if (c.size_id) {
          const matchedSize = catalogSizes.find((s) => s.id === c.size_id);
          if (matchedSize) setSelectedSize(matchedSize);
        }
        if (c.frame_id) {
          const matchedFrame = catalogFrames.find((f) => f.id === c.frame_id);
          if (matchedFrame) setSelectedFrame(matchedFrame);
        }
        if (c.pet_inscription?.enabled && c.pet_inscription.pet_name) {
          setIncludePetInscription(true);
          setPetInscriptionName(c.pet_inscription.pet_name);
          if (c.pet_inscription.color) {
            setPetInscriptionColor(
              resolvePetInscriptionColor(c.pet_inscription.color).id,
            );
          }
        }
        setStep(3);
        return;
      }
    }

    const jobParam = searchParams.get("job");
    if (jobParam) {
      // Hidratación instantánea (0ms) desde caché local
      const cached = loadSavedCreations().find((c) => c.jobId === jobParam);
      if (cached && isDuoCharacterId(cached.characterId)) {
        const cachedVars: DuoProposal[] =
          Array.isArray(cached.variants) && cached.variants.length > 0
            ? cached.variants
                .filter((v) => Boolean(v?.imageUrl))
                .map((v, idx) => ({
                  id: String(v.id || `proposal-${idx + 1}`),
                  label: `Propuesta ${idx + 1}`,
                  imageUrl: v.imageUrl,
                }))
            : cached.fusedResultUrl
              ? [{ id: "proposal-1", label: "Propuesta 1", imageUrl: cached.fusedResultUrl }]
              : [];
        if (cachedVars.length > 0) {
          setActiveJobId(cached.jobId);
          setProposals(cachedVars);
          setSelectedProposalIdx(0);
          const matchedChar = duoCharacters.find((ch) => ch.id === cached.characterId);
          if (matchedChar) setSelectedCharacter(matchedChar);
          setStep(3);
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
          const variantList: DuoProposal[] = Array.isArray(job.variants)
            ? job.variants
                .filter((v: any) => Boolean(v?.imageUrl))
                .map((v: any, idx: number) => ({
                  id: String(v.id || `proposal-${idx + 1}`),
                  label: `Propuesta ${idx + 1}`,
                  imageUrl: v.imageUrl,
                }))
            : job.outputImageUrl
              ? [{ id: "proposal-1", label: "Propuesta 1", imageUrl: job.outputImageUrl }]
              : [];
          if (variantList.length > 0) {
            setActiveJobId(job.id);
            setProposals(variantList);
            setSelectedProposalIdx(0);
            const matchedChar = duoCharacters.find((ch) => ch.id === job.templateId);
            if (matchedChar) setSelectedCharacter(matchedChar);
            setStep(3);
          }
        })
        .catch(() => {});
      return;
    }

    const charParam = searchParams.get("character");
    if (charParam) {
      const matched = duoCharacters.find(
        (c) => c.id.toLowerCase() === charParam.toLowerCase(),
      );
      if (matched) {
        setSelectedCharacter(matched);
        setStep(2);
      }
    }
  }, [searchParams, router, duoCharacters]);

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

  const pollJobStatus = useCallback(
    (jobId: string, charSnapshot: FamousCharacter) => {
      if (stopWatcherRef.current) stopWatcherRef.current();

      stopWatcherRef.current = watchGenerationJob({
        jobId,
        onProgress: (progress, stepLabel) => {
          setGenProgress((prev) => Math.max(prev, progress));
          if (stepLabel) setGenStatusText(stepLabel);
        },
        onCompleted: (job) => {
          const list: DuoProposal[] = Array.isArray(job.variants)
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
              "No pudimos generar tu Cuadro Dúo esta vez. Intenta con fotos más claras.",
            );
            return;
          }

          setProposals(list);
          setSelectedProposalIdx(0);
          setActiveJobId(job.id);
          setIsGenerating(false);
          setStep(3);
          window.scrollTo({ top: 0, behavior: "smooth" });

          upsertSavedCreation({
            jobId: job.id,
            characterId: charSnapshot.id,
            characterName: charSnapshot.name,
            petImageUrl: job.petImageUrl || "",
            secondPetImageUrl: job.secondPetImageUrl || null,
            petSpecies: "other",
            fusedResultUrl: list[0].imageUrl,
            variants: Array.isArray(job.variants) ? (job.variants as any) : [],
            selectedVariantId: list[0].id,
            selectedPrintPresetId: selectedSize.id,
            selectedFrameId: selectedFrame.id,
            includePetInscription,
            petInscriptionName,
            productSlug: DUO_WALL_ART_PRODUCT_SLUG,
            updatedAt: new Date().toISOString(),
          });

          try {
            const url = new URL(window.location.href);
            url.searchParams.set("job", job.id);
            url.searchParams.set("step", "3");
            window.history.replaceState({}, "", url.toString());
          } catch {}
        },
        onFailed: (msg) => {
          setIsGenerating(false);
          setGenError(msg);
        },
      });
    },
    [includePetInscription, petInscriptionName, selectedFrame.id, selectedSize.id],
  );

  const canGenerate =
    uploadMode === "two-photos"
      ? Boolean(leftPetImage && rightPetImage)
      : Boolean(groupPetImage);

  const handleGenerateDuoPortrait = async () => {
    if (!canGenerate || isGenerating) return;
    setGenError(null);
    setIsGenerating(true);
    setGenProgress(12);
    setGenStatusText(`Preparando tu Cuadro Dúo · ${selectedCharacter.name}...`);
    window.scrollTo({ top: 0, behavior: "smooth" });

    const spatialDirective = buildDuoSpatialDirective({
      mode: uploadMode,
      swapSinglePhotoSides: swapGroupSides,
      leftLabel: selectedCharacter.slotLabels?.left,
      rightLabel: selectedCharacter.slotLabels?.right,
    });

    try {
      const res = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          templateId: selectedCharacter.id,
          characterId: selectedCharacter.id,
          petImageUrl:
            uploadMode === "two-photos" ? leftPetImage : groupPetImage,
          secondPetImageUrl:
            uploadMode === "two-photos" ? rightPetImage : null,
          customPrompt: spatialDirective,
          petName: petInscriptionName.trim() || "Mis Mascotas",
          species: "both",
          guestEmail: knownLeadEmail || undefined,
        }),
      });
      const data = await res.json();
      const createdJobId: string | undefined = data?.jobId || data?.job?.id;
      if (!res.ok || !createdJobId) {
        throw new Error(
          data?.error || "No se pudo iniciar la creación de tu Cuadro Dúo.",
        );
      }

      setActiveJobId(createdJobId);
      pollJobStatus(createdJobId, selectedCharacter);
    } catch (err: any) {
      setIsGenerating(false);
      setGenError(
        err?.message || "Ocurrió un error al iniciar tu Cuadro Dúo.",
      );
    }
  };

  // Precios y descuentos dinámicos (idéntico a Fotolienzo / Retrato a Lápiz)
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

  const showLeadEmailGate =
    isLeadCheckReady &&
    step === 3 &&
    Boolean(activeArtworkUrl) &&
    !isAuthenticated &&
    !knownLeadEmail &&
    !bypassEmailGateFromRecovery;

  const oriented = formatOrientedDimensions(selectedSize, "portrait");
  const hasInscription =
    includePetInscription && Boolean(petInscriptionName.trim());

  const handleAddToCart = () => {
    if (!activeArtworkUrl) return;
    const currentProposal = proposals[selectedProposalIdx] || proposals[0];
    const payload = {
      product_id: productId,
      generation_job_id: activeJobId,
      selected_variant_id: currentProposal?.id || "proposal-1",
      pet_photo_url: leftPetImage || groupPetImage || null,
      generated_art_url: activeArtworkUrl,
      unit_price: baseUnitPrice,
      customizations: {
        product_type: DUO_WALL_ART_PRODUCT_TYPE,
        orientation: "portrait" as const,
        theme_id: selectedCharacter.id,
        theme_name: selectedCharacter.name,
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
        pet_count: 2,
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

    if (editingCartItemId) {
      updateCartItem(editingCartItemId, payload);
      setEditingCartItemId(null);
      router.push("/checkout");
      return;
    }

    addItemToCart(
      { ...payload, quantity: 1 },
      { coupon: effectiveAppliedCoupon || undefined },
    );

    setPostAddModalSummary({
      imageUrl: activeArtworkUrl,
      title: `Cuadro Dúo · ${selectedCharacter.name}`,
      subtitle: `${oriented.cmDimensions} · ${selectedFrame.name}`,
      pricePen: finalUnitPrice,
      petName: hasInscription ? petInscriptionName.trim() : null,
    });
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
      source: "cuadros_duo",
      lastProductType: "cuadros_duo",
      jobIds: activeJobId ? [activeJobId] : [],
      lastJobId: activeJobId,
    });
  };

  const categories = useMemo(() => {
    const set = new Set<string>(["Todos"]);
    for (const c of duoCharacters) {
      if (c.category?.trim()) set.add(c.category.trim());
    }
    return Array.from(set);
  }, [duoCharacters]);

  const visibleCharacters = useMemo(() => {
    if (selectedCategory === "Todos") return duoCharacters;
    return duoCharacters.filter(
      (c) => (c.category || "").toLowerCase() === selectedCategory.toLowerCase(),
    );
  }, [duoCharacters, selectedCategory]);

  const proposalsSwitcherNode = (
    <ProposalVariationBar
      jobId={activeJobId}
      proposals={proposals}
      activeIndex={selectedProposalIdx}
      onSelectProposal={setSelectedProposalIdx}
      onVariationAdded={(_newVar, allVars) => {
        const nextList: DuoProposal[] = allVars.map((v, idx) => ({
          id: v.id || `variant-${idx + 1}`,
          label: `Propuesta ${idx + 1}`,
          imageUrl: v.imageUrl,
        }));
        setProposals(nextList);
        setSelectedProposalIdx(Math.max(0, nextList.length - 1));
        if (activeJobId && nextList.length > 0) {
          const latest = nextList[nextList.length - 1];
          upsertSavedCreation({
            jobId: activeJobId,
            characterId: selectedCharacter.id,
            characterName: `Cuadro Dúo · ${selectedCharacter.name}`,
            petImageUrl:
              uploadMode === "two-photos"
                ? leftPetImage || ""
                : groupPetImage || "",
            secondPetImageUrl:
              uploadMode === "two-photos" ? rightPetImage : null,
            petSpecies: "dog",
            fusedResultUrl: latest.imageUrl,
            variants: allVars,
            selectedVariantId: latest.id,
            selectedPrintPresetId: selectedSize.id,
            selectedFrameId: selectedFrame.id,
            includePetInscription,
            petInscriptionName,
            productSlug: DUO_WALL_ART_PRODUCT_SLUG,
            updatedAt: new Date().toISOString(),
          });
        }
      }}
      onSwitchStyle={() => {
        setStep(1);
        window.scrollTo({ top: 0, behavior: "smooth" });
      }}
    />
  );

  useEffect(() => {
    const cachedPhoto = loadSessionStudioPhoto("primary");
    if (cachedPhoto?.dataUrl) {
      setLeftPetImage((prev) => prev || cachedPhoto.dataUrl);
    }
  }, []);

  return (
    <div className="min-h-screen flex flex-col bg-[#FFFBF2] text-[#141414]">
      <Header />
      {!isGenerating && <StudioFormatBar active="cuadros-duo" />}

      <main className="flex-1 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 sm:py-6 w-full space-y-5">
        {/* Barra Genérica de Creaciones Guardadas */}
        {!isGenerating && (
          <SavedCreationsBar
            currentProduct="cuadros_duo"
            activeJobId={activeJobId}
            isActiveInStage={step === 3}
            refreshKey={activeJobId}
            className="mb-1"
            onSelectCreation={(item: SavedStudioCreation) => {
              const variantList: DuoProposal[] =
                Array.isArray(item.variants) && item.variants.length > 0
                  ? item.variants
                      .filter((v) => Boolean(v?.imageUrl))
                      .map((v, idx) => ({
                        id: String(v.id || `proposal-${idx + 1}`),
                        label: `Propuesta ${idx + 1}`,
                        imageUrl: v.imageUrl,
                      }))
                  : item.fusedResultUrl
                    ? [{ id: "proposal-1", label: "Propuesta 1", imageUrl: item.fusedResultUrl }]
                    : [];
              if (variantList.length === 0) return;
              setActiveJobId(item.jobId);
              setProposals(variantList);
              setSelectedProposalIdx(0);
              const matchedChar = duoCharacters.find(
                (c) => c.id === item.characterId,
              );
              if (matchedChar) setSelectedCharacter(matchedChar);
              setStep(3);
              try {
                const url = new URL(window.location.href);
                url.searchParams.set("job", item.jobId);
                url.searchParams.set("step", "3");
                window.history.replaceState({}, "", url.toString());
              } catch {}
            }}
            onRemoveCreation={(removedId, remaining) => {
              if (activeJobId === removedId) {
                const nextDuo = remaining.find((c) =>
                  isDuoCharacterId(c.characterId),
                );
                if (nextDuo && nextDuo.fusedResultUrl) {
                  const nextVariants: DuoProposal[] =
                    Array.isArray(nextDuo.variants) && nextDuo.variants.length > 0
                      ? nextDuo.variants
                          .filter((v) => Boolean(v?.imageUrl))
                          .map((v, idx) => ({
                            id: String(v.id || `proposal-${idx + 1}`),
                            label: `Propuesta ${idx + 1}`,
                            imageUrl: v.imageUrl,
                          }))
                      : [
                          {
                            id: "proposal-1",
                            label: "Propuesta 1",
                            imageUrl: nextDuo.fusedResultUrl,
                          },
                        ];
                  setActiveJobId(nextDuo.jobId);
                  setProposals(nextVariants);
                  setSelectedProposalIdx(0);
                  const matchedChar = duoCharacters.find(
                    (c) => c.id === nextDuo.characterId,
                  );
                  if (matchedChar) setSelectedCharacter(matchedChar);
                  setStep(3);
                } else {
                  setStep(1);
                  setActiveJobId(null);
                  setProposals([]);
                  try {
                    window.history.replaceState({}, "", window.location.pathname);
                  } catch {}
                }
              }
            }}
            onNewCreation={() => {
              setStep(1);
              setActiveJobId(null);
              setProposals([]);
              try {
                sessionStorage.removeItem(DUO_STATE_STORAGE_KEY);
                window.history.replaceState({}, "", window.location.pathname);
              } catch {}
            }}
            newLabel="Nuevo Dúo"
          />
        )}

        {/* Cabecera limpia por paso */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <h1 className="font-serif text-2xl sm:text-3xl font-bold text-[#174B3D] leading-tight">
              {step === 1
                ? "Cuadros Dúo · 2 Mascotas"
                : step === 2
                  ? `Sube las fotos · ${selectedCharacter.name}`
                  : `Cuadro Dúo · ${selectedCharacter.name}`}
            </h1>
            {step === 1 && (
              <p className="text-xs sm:text-sm text-stone-600">
                Elige un estilo para 2 mascotas y decide qué mascota va a la
                izquierda y cuál a la derecha.
              </p>
            )}
          </div>

          {step === 2 && !isGenerating && (
            <StudioActionButton
              icon={<ArrowLeft className="w-3.5 h-3.5 text-[#94713F]" />}
              label="Cambiar estilo"
              onClick={() => setStep(1)}
            />
          )}

          {step === 3 && (
            <div className="hidden lg:flex items-center gap-2">
              <ChangePhotoButton
                onClick={() => {
                  setStep(2);
                  setGenError(null);
                }}
              />
              <StudioActionButton
                icon={<Sparkles className="w-3.5 h-3.5 text-[#94713F]" />}
                label="Probar otro estilo"
                onClick={() => {
                  setStep(1);
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
              />
            </div>
          )}
        </div>

        {/* ================================================================ */}
        {/* PASO 1: ELEGIR ESTILO DÚO (2 MASCOTAS)                           */}
        {/* ================================================================ */}
        {step === 1 && (
          <div className="space-y-5">
            {leftPetImage && (
              <div className="rounded-2xl bg-[#174B3D]/[0.06] border border-[#174B3D]/25 px-3.5 py-2.5 flex items-center gap-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={leftPetImage}
                  alt="Foto precargada de Mascota 1"
                  className="w-10 h-10 rounded-xl object-cover border border-[#174B3D]/30 shrink-0"
                />
                <div className="min-w-0">
                  <p className="text-xs font-bold text-[#174B3D] leading-tight">
                    Foto de Mascota 1 precargada desde tu sesión
                  </p>
                  <p className="text-[11px] text-stone-600 truncate">
                    Elige un estilo Dúo y solo te faltará subir la foto de tu segunda mascota.
                  </p>
                </div>
              </div>
            )}

            <HorizontalScrollStrip
              ariaLabel="Categorías de Cuadros Dúo"
              wrapOnDesktop
              fadeFromClass="from-[#FFFBF2]"
            >
              {categories.map((cat) => {
                const active = selectedCategory === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCategory(cat)}
                    className={`shrink-0 px-4 py-2 rounded-full text-xs font-bold transition-all cursor-pointer active:scale-95 ${
                      active
                        ? "bg-[#174B3D] text-white shadow-xs"
                        : "bg-white hover:bg-[#FAF0E4] text-stone-700 border border-[#E5D7C0]"
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </HorizontalScrollStrip>

            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-x-4 gap-y-6 sm:gap-x-5 sm:gap-y-7">
              {visibleCharacters.map((char) => {
                const { primaryImage, extraVariantImages } =
                  resolveHomeCarouselVariantGallery(char);
                const extraGalleryCount = extraVariantImages.length;
                const totalSlides = extraGalleryCount + 1;
                const hasHoverGallery = extraGalleryCount > 0;
                const manualSlideIdx =
                  char.id in duoSlideIndexByChar
                    ? duoSlideIndexByChar[char.id]
                    : null;

                const handleChooseCharacter = () => {
                  setSelectedCharacter(char);
                  setStep(2);
                  window.scrollTo({ top: 0, behavior: "smooth" });
                };

                const handleImageClick = () => {
                  if (!hasHoverGallery) {
                    handleChooseCharacter();
                    return;
                  }
                  setDuoSlideIndexByChar((prev) => {
                    const current = prev[char.id] ?? 0;
                    return {
                      ...prev,
                      [char.id]: (current + 1) % totalSlides,
                    };
                  });
                };

                return (
                  <article
                    key={char.id}
                    onMouseEnter={() =>
                      hasHoverGallery && setHoveredDuoCharId(char.id)
                    }
                    onMouseLeave={() =>
                      setHoveredDuoCharId((prev) =>
                        prev === char.id ? null : prev,
                      )
                    }
                    className="group flex flex-col"
                  >
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={handleImageClick}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          handleImageClick();
                        }
                      }}
                      aria-label={
                        hasHoverGallery
                          ? `Ver variantes del estilo ${char.name}`
                          : `Elegir estilo ${char.name}`
                      }
                      className="cursor-pointer focus:outline-none"
                    >
                      <GalleryFrameThumbnail
                        isSelected={manualSlideIdx !== null}
                        topLeftSlot={
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#174B3D] text-[#f4dcab] border border-[#e6c88e]/70 text-[10px] font-extrabold uppercase shadow-sm">
                            <Users className="w-3 h-3" />
                            <span>2 Mascotas</span>
                          </span>
                        }
                        bottomRightSlot={
                          hasHoverGallery ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-black/75 text-white text-[10.5px] font-bold backdrop-blur-xs tabular-nums">
                              <span>
                                {manualSlideIdx !== null
                                  ? `${manualSlideIdx + 1}/${totalSlides}`
                                  : `${totalSlides} fotos`}
                              </span>
                            </span>
                          ) : undefined
                        }
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={primaryImage}
                          alt={char.name}
                          className="w-full h-full object-cover object-top group-hover:scale-[1.03] transition-transform duration-500"
                        />

                        {hasHoverGallery && (
                          <CharacterHoverGalleryOverlay
                            lifestylePreviewUrl={null}
                            variantPreviewUrls={extraVariantImages}
                            showcaseImages={null}
                            altPrefix={char.name}
                            isHovered={hoveredDuoCharId === char.id}
                            forcedSlideIndex={manualSlideIdx}
                            isSelected={manualSlideIdx !== null}
                            includeBaseInHoverCycle={true}
                          />
                        )}
                      </GalleryFrameThumbnail>
                    </div>

                    <div className="mt-2.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 px-0.5">
                      <button
                        type="button"
                        onClick={handleChooseCharacter}
                        className="min-w-0 flex-1 text-left cursor-pointer focus:outline-none"
                      >
                        <h2 className="font-serif text-sm sm:text-base font-bold text-[#174B3D] group-hover:text-[#9B1C24] transition-colors truncate leading-snug">
                          {char.name}
                        </h2>
                        <p className="text-[11px] sm:text-xs text-stone-500 truncate mt-0.5">
                          {char.category || "Colección Dúo"} · 2 Mascotas
                        </p>
                      </button>

                      <button
                        type="button"
                        onClick={handleChooseCharacter}
                        className="w-full sm:w-auto inline-flex items-center justify-center gap-1 px-3 py-2 sm:py-1.5 rounded-full bg-[#174B3D] hover:bg-[#0E2F26] active:scale-[0.98] text-white text-xs font-bold shadow-xs border border-[#e6c88e]/40 shrink-0 transition-all cursor-pointer"
                      >
                        <span>Elegir</span>
                        <ArrowRight className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[#f0d59c] transition-transform group-hover:translate-x-0.5" />
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        )}

        {/* ================================================================ */}
        {/* PASO 2: SUBIR FOTOS Y ASIGNAR IZQUIERDA / DERECHA                */}
        {/* ================================================================ */}
        {step === 2 && (
          <div className={`space-y-5 ${!isGenerating && canGenerate ? "pb-24 lg:pb-0" : ""}`}>
            {isGenerating ? (
              <div className="max-w-lg mx-auto bg-white border border-[#E8DEC8] rounded-3xl p-8 sm:p-12 text-center space-y-4 shadow-soft">
                <div className="w-16 h-16 rounded-full bg-[#174B3D]/10 mx-auto flex items-center justify-center">
                  <Loader2 className="w-8 h-8 animate-spin text-[#174B3D]" />
                </div>
                <div className="space-y-1">
                  <h2 className="font-serif text-xl font-bold text-[#174B3D]">
                    Creando tu Cuadro Dúo...
                  </h2>
                  <p className="text-xs text-stone-500">{genStatusText}</p>
                </div>
                <div className="w-full max-w-xs mx-auto h-2 rounded-full bg-[#EFE7D8] overflow-hidden">
                  <div
                    className="h-full bg-[#174B3D] transition-all duration-500"
                    style={{ width: `${Math.min(96, Math.max(12, genProgress))}%` }}
                  />
                </div>
                <p className="text-[11px] text-stone-400">
                  Preparando tu Cuadro Dúo de galería con ambas mascotas (~15 s). Luego podrás pedir más variaciones en 1 clic.
                </p>
              </div>
            ) : (
              <>
                <DuoPetUploadCard
                  character={selectedCharacter}
                  uploadMode={uploadMode}
                  onChangeUploadMode={setUploadMode}
                  leftPetImage={leftPetImage}
                  rightPetImage={rightPetImage}
                  groupPetImage={groupPetImage}
                  swapGroupSides={swapGroupSides}
                  onChangeLeftPet={setLeftPetImage}
                  onChangeRightPet={setRightPetImage}
                  onChangeGroupPet={setGroupPetImage}
                  onSwapTwoPhotos={() => {
                    setLeftPetImage(rightPetImage);
                    setRightPetImage(leftPetImage);
                  }}
                  onToggleSwapGroupSides={setSwapGroupSides}
                  onReadyToContinue={focusGenerateCta}
                />

                {genError && (
                  <div className="max-w-2xl mx-auto rounded-2xl bg-rose-50 border border-rose-200 p-3.5 flex items-start gap-2.5 text-xs text-rose-800">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{genError}</span>
                  </div>
                )}

                <div className="max-w-xl mx-auto space-y-2.5 pt-1">
                  <button
                    ref={generateCtaRef}
                    type="button"
                    disabled={!canGenerate || isGenerating}
                    onClick={() => void handleGenerateDuoPortrait()}
                    className="w-full py-4 px-6 rounded-full bg-[#174B3D] hover:bg-[#0E2F26] disabled:opacity-50 text-white text-sm font-bold shadow-md flex items-center justify-center gap-2 transition-all cursor-pointer active:scale-[0.99] focus:outline-none focus:ring-4 focus:ring-[#174B3D]/25"
                  >
                    <Sparkles className="w-4 h-4 text-[#f0d59c]" />
                    <span>Ver mi Cuadro Dúo GRATIS</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  <div className="flex items-center justify-center gap-1.5 text-[11px] font-medium text-stone-500">
                    <ShieldCheck className="w-3.5 h-3.5 text-[#174B3D]" />
                    <span>Sin tarjeta · Sin registro · Apruebas el resultado antes de pedir</span>
                  </div>
                </div>

                {/* Barra sticky inferior en mobile cuando ya están listas las fotos */}
                {canGenerate && (
                  <div className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-md border-t border-[#E8DEC8] px-4 py-3 shadow-[0_-10px_28px_rgba(23,75,61,0.12)]">
                    <button
                      type="button"
                      disabled={isGenerating}
                      onClick={() => void handleGenerateDuoPortrait()}
                      className="w-full py-3.5 px-5 rounded-full bg-[#174B3D] active:scale-[0.98] text-white text-sm font-bold shadow-md flex items-center justify-center gap-2"
                    >
                      <Sparkles className="w-4 h-4 text-[#f0d59c]" />
                      <span>Ver mi Cuadro Dúo GRATIS</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* ================================================================ */}
        {/* PASO 3: PERSONALIZAR MEDIDA, MARCO Y NOMBRE (REUTILIZANDO UI/UX) */}
        {/* ================================================================ */}
        {step === 3 && activeArtworkUrl && (
          <div className="space-y-6 animate-in fade-in duration-300">
            <MobileFotolienzoAppShell
              imageUrl={activeArtworkUrl}
              alt={`Vista previa de Cuadro Dúo · ${selectedCharacter.name}`}
              orientation="portrait"
              catalogSizes={catalogSizes}
              selectedSize={selectedSize}
              onSelectSize={setSelectedSize}
              catalogFrames={catalogFrames}
              selectedFrame={selectedFrame}
              onSelectFrame={setSelectedFrame}
              onPreviewFrame={setPreviewFrameModal}
              includePetInscription={includePetInscription}
              onTogglePetInscription={setIncludePetInscription}
              petInscriptionName={petInscriptionName}
              onChangePetInscriptionName={setPetInscriptionName}
              petInscriptionColor={petInscriptionColor}
              onChangePetInscriptionColor={setPetInscriptionColor}
              productType="cuadros_duo"
              productTitle={`Cuadro Dúo · ${selectedCharacter.name}`}
              proposalsSlot={proposalsSwitcherNode}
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
              onApplyCoupon={setAppliedCoupon}
              onRemoveCoupon={() => setAppliedCoupon(null)}
              onChangePhoto={() => {
                setStep(2);
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}
              onOpenShareModal={() => setShowSocialShareModal(true)}
              onContinue={handleAddToCart}
              ctaLabel={
                editingCartItemId ? "Guardar cambios" : "Agregar al carrito"
              }
            />

            <div className="hidden lg:grid lg:grid-cols-12 gap-6 lg:gap-8 items-start">
              <div className="lg:col-span-7 lg:sticky lg:top-24">
                <CanvasStagePreview
                  imageUrl={activeArtworkUrl}
                  alt={`Vista previa de Cuadro Dúo · ${selectedCharacter.name}`}
                  orientation="portrait"
                  selectedSize={selectedSize}
                  allSizes={catalogSizes}
                  onSelectSize={setSelectedSize}
                  selectedFrame={selectedFrame}
                  petInscription={{
                    enabled: includePetInscription,
                    petName: petInscriptionName,
                    color: petInscriptionColor,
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

              <div className="lg:col-span-5 space-y-4">
                <h2 className="font-serif text-2xl font-bold text-stone-900 leading-tight px-0.5">
                  Personaliza tu cuadro dúo
                </h2>

                <SizeSelectorGrid
                  sizes={catalogSizes}
                  selectedSize={selectedSize}
                  frameModifierPen={frameModifierPen}
                  onSelect={setSelectedSize}
                  orientation="portrait"
                />

                <FrameSelectorList
                  frames={catalogFrames}
                  selectedFrame={selectedFrame}
                  onSelect={setSelectedFrame}
                  onPreviewFrame={setPreviewFrameModal}
                />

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
                  productPriceLabel="Precio del cuadro dúo:"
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
                  onApplyCoupon={setAppliedCoupon}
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
                        productType: "cuadros_duo",
                        themeName: selectedCharacter.name,
                        sizeLabel: oriented.cmDimensions,
                        frameName: selectedFrame.name,
                        petName: hasInscription
                          ? petInscriptionName.trim()
                          : undefined,
                        pricePen: finalUnitPrice,
                        jobId: activeJobId || null,
                      }}
                    />
                  }
                />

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
                        Comparte cómo quedaría tu cuadro dúo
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

        {activeArtworkUrl && (
          <SocialShareModal
            isOpen={showSocialShareModal}
            onClose={() => setShowSocialShareModal(false)}
            artworkUrl={activeArtworkUrl}
            petImageUrl={leftPetImage || groupPetImage}
            themeName={`Cuadro Dúo · ${selectedCharacter.name}`}
            characterId={selectedCharacter.id}
            productType="cuadros_personalizados"
            petName={hasInscription ? petInscriptionName.trim() : null}
            petNameColor={petInscriptionColor}
            selectedFrame={selectedFrame}
            canvasAspectRatio={oriented.widthCm / Math.max(1, oriented.heightCm)}
            sizeLabel={oriented.cmDimensions}
          />
        )}

        <FramePreviewModal
          frame={previewFrameModal}
          selectedFrameId={selectedFrame.id}
          onSelect={(f) => {
            setSelectedFrame(f);
            setPreviewFrameModal(null);
          }}
          onClose={() => setPreviewFrameModal(null)}
        />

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

        <LeadEmailGateModal
          isOpen={showLeadEmailGate}
          previewImageUrl={activeArtworkUrl || null}
          badgeText="¡Tu Cuadro Dúo está listo!"
          headingText="¿A qué correo guardamos tu Cuadro Dúo?"
          ctaLabel="Ver mis propuestas ahora"
          onSubmitEmail={handleLeadEmailGateSubmit}
        />
      </main>
    </div>
  );
}

export default function CuadrosDuoPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex flex-col items-center justify-center bg-[#FFFBF2] px-4 text-center space-y-3">
          <h1 className="font-serif text-2xl sm:text-3xl font-bold text-[#174B3D] leading-tight">
            Cuadros Dúo · 2 Mascotas Juntas Personalizados
          </h1>
          <p className="text-xs sm:text-sm text-stone-600 max-w-md">
            Sube 2 fotos separadas o 1 foto grupal, elige el lado de cada mascota y mira tu vista previa gratis en lienzo 300 DPI.
          </p>
          <div className="inline-flex items-center text-xs text-stone-500 pt-1">
            <Loader2 className="w-4 h-4 animate-spin mr-2 text-[#174B3D]" />
            <span>Cargando estudio de Cuadros Dúo...</span>
          </div>
        </div>
      }
    >
      <CuadrosDuoStudioContent />
    </Suspense>
  );
}
