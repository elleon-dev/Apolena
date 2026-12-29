"use client";

import React, { useState, useRef, useCallback, useEffect } from "react";
import { createPortal } from "react-dom";
import { useModalBackNavigation } from "@/lib/useModalBackNavigation";
import NextImage from "next/image";
import { useRouter } from "next/navigation";
import { Header } from "@/components/Header";
import { HorizontalScrollStrip } from "@/components/ui/HorizontalScrollStrip";
import { useCart } from "@/components/CartProvider";
import { loadStoredCart } from "@/lib/cart";
import { ProtectedArtworkCanvas } from "@/components/ProtectedArtworkCanvas";
import { type AppliedCouponClient } from "@/components/CouponInputBox";
import { MobileStep3AppShell } from "@/components/MobileStep3AppShell";
import SocialShareModal from "@/components/SocialShareModal";
import { CharacterSocialActions } from "@/components/CharacterSocialActions";
import { SizeSelectorGrid } from "@/components/canvas/SizeSelectorGrid";
import { FrameSelectorList } from "@/components/canvas/FrameSelectorList";
import { FramePreviewModal } from "@/components/canvas/FramePreviewModal";
import {
  PostAddToCartModal,
  type PostAddToCartSummary,
} from "@/components/canvas/PostAddToCartModal";
import { OrderSummaryCard } from "@/components/canvas/OrderSummaryCard";
import { WhatsappAssistButton } from "@/components/WhatsappAssistButton";
import { PetInscriptionCard } from "@/components/canvas/PetInscriptionCard";
import { SavedCreationsBar } from "@/components/canvas/SavedCreationsBar";
import { ProposalVariationBar } from "@/components/canvas/ProposalVariationBar";
import { StudioFormatBar } from "@/components/studio/StudioFormatBar";
import { SessionPhotoQuickBar } from "@/components/studio/SessionPhotoQuickBar";
import {
  GalleryCardSelectedBadge,
  GalleryFrameThumbnail,
} from "@/components/GalleryPortraitCard";
import {
  AUDIENCE_CATEGORY_CHIPS,
  resolveTemplateMeta,
  type SubjectMode,
} from "@/lib/studio-templates";
import {
  clearSessionStudioPhotos,
  loadSessionStudioPhoto,
  saveSessionStudioPhoto,
} from "@/lib/studio-photo-cache";
import {
  ChangePhotoButton,
  StudioActionButton,
} from "@/components/canvas/StudioActionButton";
import { LeadEmailGateModal } from "@/components/LeadEmailGateModal";
import { CharacterHoverGalleryOverlay } from "@/components/CharacterHoverGalleryOverlay";
import {
  getCharacterPrimaryVariantUrl,
  resolveHomeCarouselVariantGallery,
} from "@/lib/character-variants";
import { isPencilPortraitTemplate } from "@/lib/pencil-portrait";
import { isDuoCharacterId } from "@/lib/duo-wall-art";
import {
  collectKnownStudioJobIds,
  getKnownLeadEmail,
  saveKnownLeadEmail,
  syncLeadActivity,
} from "@/lib/lead-capture";
import {
  DEFAULT_PET_INSCRIPTION_COLOR,
  getPetInscriptionCssStyle,
  resolvePetInscriptionColor,
  type PetInscriptionColorId,
} from "@/lib/pet-inscription";
import {
  type CanvasOrientation,
  type CropPosition,
  ROOM_SCALE_COORDINATES,
  clamp01,
  computeCropOverflowInfo,
  formatCropObjectPosition,
  formatOrientedDimensions,
  getResponsiveInscriptionFontSize,
  getRoomFrameCoordsForSize,
  getVisualFramePresentation,
  normalizeCropPosition,
} from "@/lib/canvas-visuals";

const DEFAULT_PORTRAIT_CROP: CropPosition = { x: 0.5, y: 0.22 };
import { useCharacterEngagement } from "@/hooks/useCharacterEngagement";
import { FAMOUS_CHARACTERS, FamousCharacter } from "@/data/characters";
import {
  CHARACTER_CATEGORIES,
  type CharacterFilterTab,
  buildCharacterFilterTabs,
  inferCharacterCategory,
  resolveCatalogCategories,
} from "@/lib/character-categories";
import {
  AIProviderId,
  GeneratedVariant,
} from "@/lib/types";
import {
  PRINT_PRESETS,
  PrintPreset,
  PrintFinishMode,
  FRAME_OPTIONS,
  FrameOption,
  exportWatermarkedPreviewImage,
} from "@/lib/print-export";
import {
  applyPricingDiscountToSizes,
  resolveBestDiscountOrder,
  type ResolvedPrintPreset,
} from "@/lib/pricing-discounts";
import {
  SavedStudioCreation,
  isFotolienzoCreation,
  loadSavedCreations,
  upsertSavedCreation,
  removeSavedCreation,
  replaceSavedCreations,
  syncStudioStorageOwner,
  getActiveCreationId,
  setActiveCreationId,
  mapJobToSavedCreation,
} from "@/lib/studio-drafts";
import {
  trackPetPhotoUploaded,
  trackPortraitGenerated,
  trackBeginCheckout,
} from "@/lib/analytics";
import type { ProductFinishOption, ProductRecord } from "@/lib/db-service";
import {
  Upload,
  ArrowRight,
  ArrowLeft,
  RefreshCw,
  Check,
  Download,
  Maximize2,
  AlertCircle,
  Plus,
  X,
  Camera,
  Sparkles,
  CheckCircle2,
  Move,
  MoveHorizontal,
  Loader2,
  Frame,
  RotateCcw,
  Ruler,
  ShoppingBag,
  Home,
  Share2,
  ChevronDown,
  Flame,
  Gift,
} from "lucide-react";
import { ENABLE_HOLIDAY_THEME } from "@/lib/seasonal-theme";

export default function personalizedWallArt() {
  const router = useRouter();
  const {
    addItem: addItemToCart,
    updateItem: updateCartItem,
    itemCount: cartItemCount,
    openDrawer: openCartDrawer,
  } = useCart();
  const [editingCartItemId, setEditingCartItemId] = useState<string | null>(
    null,
  );
  // 3-step state: 1 = Choose Character/Theme, 2 = Upload Pet Photo, 3 = Result Portrait
  const [step, setStep] = useState<1 | 2 | 3>(1);

  // Pet Images (1 mandatory, up to 2 optional extra angles of the SAME pet, or 2nd pet for duo portrait)
  const [petImage, setPetImage] = useState<string | null>(null);
  const [extraPetImages, setExtraPetImages] = useState<string[]>([]);
  const [showExtraPetPhotos, setShowExtraPetPhotos] = useState<boolean>(false);
  const [secondPetImage, setSecondPetImage] = useState<string | null>(null);
  const extraPetInputRef = useRef<HTMLInputElement>(null);
  const [isValidatingPetPhoto, setIsValidatingPetPhoto] = useState(false);
  const [petSpecies, setPetSpecies] = useState<"dog" | "cat" | "other">("dog");
  const [includePetInscription, setIncludePetInscription] =
    useState<boolean>(false);
  const [petInscriptionName, setPetInscriptionName] = useState<string>("");
  const [petInscriptionColor, setPetInscriptionColor] =
    useState<PetInscriptionColorId>(DEFAULT_PET_INSCRIPTION_COLOR);
  const [dedicationNote, setDedicationNote] = useState<string>("");
  const [isSimulationJob, setIsSimulationJob] = useState<boolean>(false);
  const [simulationNotice, setSimulationNotice] = useState<string | null>(null);
  const [isSendingQuotaAlert, setIsSendingQuotaAlert] = useState(false);
  const [quotaAlertSent, setQuotaAlertSent] = useState(false);

  // Dynamic Catalog from Supabase (products.customization_config)
  const [wallArtProductId, setWallArtProductId] = useState<string>(
    "00000000-0000-4000-8000-000000000101",
  );
  const [catalogCharacters, setCatalogCharacters] = useState<FamousCharacter[]>(
    [],
  );
  const [catalogCategories, setCatalogCategories] = useState<string[]>([
    ...CHARACTER_CATEGORIES,
  ]);
  const [selectedCategory, setSelectedCategory] =
    useState<CharacterFilterTab>("Todos");
  const [catalogSizes, setCatalogSizes] =
    useState<ResolvedPrintPreset[]>(PRINT_PRESETS);
  const [catalogFrames, setCatalogFrames] =
    useState<FrameOption[]>(FRAME_OPTIONS);
  const [previewFrame, setPreviewFrame] = useState<FrameOption | null>(null);
  const [catalogFinishes, setCatalogFinishes] = useState<ProductFinishOption[]>(
    [
      {
        id: "full-bleed",
        name: "Lienzo completo",
        description: "Arte impreso hasta el borde",
        priceModifierPen: 0,
        isAvailable: true,
      },
      {
        id: "museum-matte",
        name: "Con paspartú",
        description: "Margen blanco de museo",
        priceModifierPen: 0,
        isAvailable: true,
      },
    ],
  );

  // Theme selection (Catalog or Custom uploaded reference image)
  const [selectedCharacter, setSelectedCharacter] = useState<FamousCharacter>(
    FAMOUS_CHARACTERS[0],
  );
  const [hasSelectedCharacter, setHasSelectedCharacter] = useState(false);
  const [customThemeImage, setCustomThemeImage] = useState<string | null>(null);
  const [useCustomTheme, setUseCustomTheme] = useState(false);
  const [customPrompt, setCustomPrompt] = useState("");

  // Multi-Model Provider selection (credenciales gestionadas exclusivamente en el servidor .env)
  const [selectedProvider, setSelectedProvider] =
    useState<AIProviderId>("openai");

  const handleSendQuotaAlert = useCallback(async () => {
    if (isSendingQuotaAlert || quotaAlertSent) return;
    setIsSendingQuotaAlert(true);
    try {
      const res = await fetch("/api/ai-quota-alert", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider: selectedProvider,
          reason:
            simulationNotice ||
            "Límite de cuota o saldo alcanzado en la generación de retratos.",
        }),
      });
      if (res.ok) {
        setQuotaAlertSent(true);
      }
    } catch {
      // ignore network error
    } finally {
      setIsSendingQuotaAlert(false);
    }
  }, [isSendingQuotaAlert, quotaAlertSent, selectedProvider, simulationNotice]);
  const [envStatus, setEnvStatus] = useState<{
    openai: boolean;
    gemini: boolean;
    fal: boolean;
  }>({
    openai: false,
    gemini: false,
    fal: false,
  });

  // Generation / Loading state
  const [isGenerating, setIsGenerating] = useState(false);
  const [generationProgress, setGenerationProgress] = useState(0);
  const [generationStepMessage, setGenerationStepMessage] = useState("");
  const [fusedResultUrl, setFusedResultUrl] = useState<string>("");
  const [generatedVariants, setGeneratedVariants] = useState<
    GeneratedVariant[]
  >([]);
  const [selectedVariantId, setSelectedVariantId] =
    useState<string>("variant-1");
  const [activeGenerationJobId, setActiveGenerationJobId] = useState<
    string | null
  >(null);
  const [modelUsedLabel, setModelUsedLabel] = useState<string>(
    "Propuesta 1 · Óleo Fine Art",
  );
  const [executionSeconds, setExecutionSeconds] = useState(12.4);
  const [fusionError, setFusionError] = useState<string | null>(null);
  const [errorNotification, setErrorNotification] = useState<{
    title: string;
    description: string;
  } | null>(null);
  const [knownLeadEmail, setKnownLeadEmail] = useState<string | null>(null);
  const [isLeadCheckReady, setIsLeadCheckReady] = useState(false);
  const [bypassEmailGateFromRecovery, setBypassEmailGateFromRecovery] =
    useState(false);
  const [hoveredStep1CharId, setHoveredStep1CharId] = useState<string | null>(
    null,
  );
  const [step1SlideIndexByChar, setStep1SlideIndexByChar] = useState<
    Record<string, number>
  >({});

  // Result Viewer state
  const [viewMode, setViewMode] = useState<"fusion" | "compare" | "room">("fusion");
  const [isDesktopLightboxOpen, setIsDesktopLightboxOpen] = useState(false);

  useModalBackNavigation(isDesktopLightboxOpen, () =>
    setIsDesktopLightboxOpen(false),
  );
  const [sliderPos, setSliderPos] = useState(50);
  const [isDraggingSlider, setIsDraggingSlider] = useState(false);
  const imageContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isDesktopLightboxOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsDesktopLightboxOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [isDesktopLightboxOpen]);

  // Notificar al toast de prueba social si estamos en Paso 1 (galería de personajes)
  useEffect(() => {
    if (typeof document === "undefined") return;
    const allowSocialProof = step === 1 && !isGenerating;
    document.documentElement.dataset.apolenaStudioStep = isGenerating
      ? "generating"
      : String(step);
    window.dispatchEvent(
      new CustomEvent("apolena:studio-step-change", {
        detail: { allowSocialProof },
      }),
    );
    return () => {
      delete document.documentElement.dataset.apolenaStudioStep;
    };
  }, [step, isGenerating]);

  // Print Size, Finish & Extensible Frame state (Guía de tamaños oficial Apolena a 300 DPI)
  const [selectedPrintPreset, setSelectedPrintPreset] =
    useState<ResolvedPrintPreset>(
    () =>
      PRINT_PRESETS.find(
        (p) => p.isAvailable !== false && p.cmDimensions.includes("40 × 60"),
      ) ||
      PRINT_PRESETS.find((p) => p.isAvailable !== false) ||
      PRINT_PRESETS[0],
  );

  const [artworkDimensions, setArtworkDimensions] = useState<{
    width: number;
    height: number;
  } | null>(null);
  const [cropPosition, setCropPosition] = useState<CropPosition>(
    DEFAULT_PORTRAIT_CROP,
  );
  const [isDraggingDesktopCrop, setIsDraggingDesktopCrop] = useState(false);
  const desktopFaceRef = useRef<HTMLDivElement | null>(null);
  const desktopDragRef = useRef<{
    pointerId: number;
    startClientX: number;
    startClientY: number;
    startX: number;
    startY: number;
    didDrag: boolean;
  } | null>(null);

  const artworkOrientation: CanvasOrientation = (() => {
    if (
      artworkDimensions &&
      artworkDimensions.width > 0 &&
      artworkDimensions.height > 0
    ) {
      const ratio = artworkDimensions.width / artworkDimensions.height;
      if (ratio > 1.08) return "landscape";
      if (ratio < 0.92) return "portrait";
      return "square";
    }
    return secondPetImage ? "landscape" : "portrait";
  })();

  const orientedPrint = formatOrientedDimensions(
    selectedPrintPreset,
    artworkOrientation,
  );
  const cropObjectPosition = formatCropObjectPosition(cropPosition);
  const artworkOverflow = computeCropOverflowInfo(
    artworkDimensions,
    orientedPrint.widthCm,
    orientedPrint.heightCm,
  );
  const canDesktopPan = artworkOverflow.canPan;
  const isCropMovedFromDefault =
    Math.abs(cropPosition.x - DEFAULT_PORTRAIT_CROP.x) > 0.015 ||
    Math.abs(cropPosition.y - DEFAULT_PORTRAIT_CROP.y) > 0.015;

  const currentRoomCoords =
    getRoomFrameCoordsForSize(selectedPrintPreset, artworkOrientation) ||
    ROOM_SCALE_COORDINATES["size-40x60"];
  const [printFinishMode, setPrintFinishMode] =
    useState<PrintFinishMode>("full-bleed");
  const [selectedFrame, setSelectedFrame] = useState<FrameOption>(
    FRAME_OPTIONS[0],
  );
  const [isExportingPrint, setIsExportingPrint] = useState(false);

  const fileInput1Ref = useRef<HTMLInputElement>(null);
  const continueToUploadBtnRef = useRef<HTMLButtonElement>(null);
  const createPortraitBtnRef = useRef<HTMLButtonElement>(null);
  const customizationsSectionRef = useRef<HTMLDivElement>(null);
  const [previewCharacterModal, setPreviewCharacterModal] =
    useState<FamousCharacter | null>(null);
  const {
    getCounts: getCharCounts,
    isLiked: isCharLiked,
    copiedSlug: copiedCharSlug,
    toggleLike: toggleCharLike,
    shareCharacter,
  } = useCharacterEngagement();
  const [postAddModalItem, setPostAddModalItem] =
    useState<PostAddToCartSummary | null>(null);
  const [showPhotoGuideModal, setShowPhotoGuideModal] =
    useState<boolean>(false);
  const [showSocialShareModal, setShowSocialShareModal] =
    useState<boolean>(false);
  const [savedCreations, setSavedCreations] = useState<SavedStudioCreation[]>(
    [],
  );
  const [isSavedCreationsOpenMobile, setIsSavedCreationsOpenMobile] =
    useState(false);
  const [isAuthenticated, setIsAuthenticated] = useState<boolean | null>(null);
  const [showAuthGateModal, setShowAuthGateModal] = useState<boolean>(false);
  const [authGateReason, setAuthGateReason] = useState<
    "generation" | "checkout"
  >("generation");
  const [pendingAutoGenerate, setPendingAutoGenerate] =
    useState<boolean>(false);
  const [showFeedbackOptions, setShowFeedbackOptions] =
    useState<boolean>(false);
  const [feedbackComment, setFeedbackComment] = useState<string>("");
  const [feedbackSentJobId, setFeedbackSentJobId] = useState<string | null>(
    null,
  );
  const [appliedCoupon, setAppliedCoupon] =
    useState<AppliedCouponClient | null>(null);

  const handleSubmitPortraitFeedback = async () => {
    const cleanComment = feedbackComment.trim();
    if (!activeGenerationJobId || !cleanComment) return;
    setFeedbackSentJobId(activeGenerationJobId);
    setShowFeedbackOptions(false);
    setFeedbackComment("");
    try {
      await fetch(`/api/jobs/${encodeURIComponent(activeGenerationJobId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          feedback: {
            reason: "custom",
            comment: cleanComment.slice(0, 300),
            variantId: selectedVariantId || null,
          },
        }),
      });
    } catch {
      // Silencioso: no interrumpir la experiencia del cliente
    }
  };

  const savePendingGenerationForAuth = useCallback(() => {
    try {
      sessionStorage.setItem(
        "apolena_pending_generation_v1",
        JSON.stringify({
          petImage,
          secondPetImage,
          petSpecies,
          selectedCharacter,
          useCustomTheme,
          customThemeImage,
          customPrompt,
          includePetInscription,
          petInscriptionName,
        }),
      );
    } catch {}
  }, [
    petImage,
    secondPetImage,
    petSpecies,
    selectedCharacter,
    useCustomTheme,
    customThemeImage,
    customPrompt,
    includePetInscription,
    petInscriptionName,
  ]);

  const catalogCharactersRef = useRef(catalogCharacters);
  catalogCharactersRef.current = catalogCharacters;
  const catalogSizesRef = useRef(catalogSizes);
  catalogSizesRef.current = catalogSizes;
  const catalogFramesRef = useRef(catalogFrames);
  catalogFramesRef.current = catalogFrames;
  const pendingCharacterIdRef = useRef<string | null>(null);
  const sessionPhotoValidatedRef = useRef<boolean>(false);
  const autoGenerateFromUrlRef = useRef<boolean>(false);
  const [autoGenerateReadyTick, setAutoGenerateReadyTick] = useState(0);

  const applySavedCreationToStudio = useCallback(
    (creation: SavedStudioCreation, goToStep3: boolean = true) => {
      if (isFotolienzoCreation(creation)) {
        router.push(
          `/products/fotolienzo?draft=${encodeURIComponent(creation.jobId)}&step=2`,
        );
        return;
      }
      if (isPencilPortraitTemplate(creation.characterId)) {
        router.push(
          `/products/retrato-a-lapiz?job=${encodeURIComponent(creation.jobId)}&step=2`,
        );
        return;
      }
      if (isDuoCharacterId(creation.characterId)) {
        router.push(
          `/products/cuadros-duo?job=${encodeURIComponent(creation.jobId)}&step=3`,
        );
        return;
      }
      setActiveGenerationJobId(creation.jobId);
      if (creation.petImageUrl) setPetImage(creation.petImageUrl);
      setSecondPetImage(creation.secondPetImageUrl || null);
      setPetSpecies(creation.petSpecies || "dog");
      setFusedResultUrl(creation.fusedResultUrl);
      if (Array.isArray(creation.variants) && creation.variants.length > 0) {
        setGeneratedVariants(creation.variants);
        const activeVar =
          creation.variants.find((v) => v.id === creation.selectedVariantId) ||
          creation.variants[0];
        setSelectedVariantId(activeVar.id);
        setFusedResultUrl(activeVar.imageUrl);
        if (activeVar.modelUsed) setModelUsedLabel(activeVar.modelUsed);
      }
      setIncludePetInscription(Boolean(creation.includePetInscription));
      setPetInscriptionName(creation.petInscriptionName || "");
      setDedicationNote(creation.dedicationNote || "");
      setIsSimulationJob(false);
      setSimulationNotice(null);

      // Restaurar personaje desde catálogo activo o preservar su ID/nombre mientras carga la BD
      const allChars =
        catalogCharactersRef.current.length > 0
          ? catalogCharactersRef.current
          : FAMOUS_CHARACTERS;
      const matchedChar = allChars.find(
        (c) =>
          c.id === creation.characterId ||
          c.id.toLowerCase() === creation.characterId.toLowerCase(),
      );
      if (matchedChar) {
        pendingCharacterIdRef.current = null;
        setSelectedCharacter(matchedChar);
        setHasSelectedCharacter(true);
        setUseCustomTheme(false);
      } else if (creation.characterId) {
        pendingCharacterIdRef.current = creation.characterId;
        setSelectedCharacter((prev) => ({
          ...prev,
          id: creation.characterId,
          name: creation.characterName || prev.name,
        }));
        setHasSelectedCharacter(true);
        setUseCustomTheme(creation.characterId === "custom-reference");
      }

      // Restaurar tamaño de impresión elegido
      if (creation.selectedPrintPresetId) {
        const matchedSize = catalogSizesRef.current.find(
          (s) => s.id === creation.selectedPrintPresetId,
        );
        if (matchedSize) setSelectedPrintPreset(matchedSize);
      }

      // Restaurar marco elegido
      if (creation.selectedFrameId) {
        const matchedFrame = catalogFramesRef.current.find(
          (f) => f.id === creation.selectedFrameId,
        );
        if (matchedFrame) setSelectedFrame(matchedFrame);
      }

      setActiveCreationId(creation.jobId);
      if (typeof window !== "undefined") {
        const nextUrl = `${window.location.pathname}?job=${encodeURIComponent(creation.jobId)}`;
        window.history.replaceState({}, "", nextUrl);
      }

      if (goToStep3) {
        setStep(3);
      }
    },
    [],
  );

  const triggerErrorNotification = useCallback(
    (title: string, description: string) => {
      setFusionError(description);
      setErrorNotification({ title, description });
    },
    [],
  );

  useEffect(() => {
    if (!errorNotification) return;
    const timer = setTimeout(() => {
      setErrorNotification(null);
    }, 6000);
    return () => clearTimeout(timer);
  }, [errorNotification]);

  const scrollToContinueUpload = () => {
    setTimeout(() => {
      if (continueToUploadBtnRef.current) {
        continueToUploadBtnRef.current.scrollIntoView({
          behavior: "smooth",
          block: "center",
        });
        continueToUploadBtnRef.current.focus({ preventScroll: true });
      }
    }, 100);
  };

  const scrollToCreatePortrait = () => {
    setTimeout(() => {
      if (createPortraitBtnRef.current) {
        createPortraitBtnRef.current.scrollIntoView({
          behavior: "smooth",
          block: "center",
        });
        createPortraitBtnRef.current.focus({ preventScroll: true });
      }
    }, 250);
  };

  // Vincular automáticamente cada nuevo retrato generado si ya conocemos el correo del cliente
  useEffect(() => {
    if (
      !knownLeadEmail ||
      step !== 3 ||
      !activeGenerationJobId ||
      isSimulationJob
    ) {
      return;
    }
    syncLeadActivity({
      email: knownLeadEmail,
      source: "studio_auto",
      jobIds: collectKnownStudioJobIds([activeGenerationJobId]),
      lastProductType: "cuadros_personalizados",
      lastJobId: activeGenerationJobId,
    });
  }, [knownLeadEmail, step, activeGenerationJobId, isSimulationJob]);

  // Restauración inteligente: ?resumeGenerate=1, ?job=<id>, ?character=<slug>, ?step=3 o borrador persistente
  useEffect(() => {
    if (typeof window === "undefined") return;

    const params = new URLSearchParams(window.location.search);
    const resumeGenerateParam = params.get("resumeGenerate");
    const jobParam = params.get("job");
    const charParam = params.get("character");
    const stepParam = params.get("step");
    if (
      params.get("utm_medium") === "abandoned_portrait" ||
      params.get("utm_campaign") === "recovery"
    ) {
      setBypassEmailGateFromRecovery(true);
    }

    // Verificar estado de sesión actual y aislar creaciones por usuario
    fetch("/api/auth/me", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        const uid = data?.user?.id || null;
        setIsAuthenticated(Boolean(uid));
        setKnownLeadEmail(getKnownLeadEmail(data?.user?.email || null));
        const wipedForeignCache = syncStudioStorageOwner(uid);
        if (wipedForeignCache) {
          setSavedCreations([]);
        }
      })
      .catch(() => {
        setIsAuthenticated(false);
        setKnownLeadEmail(getKnownLeadEmail(null));
      })
      .finally(() => {
        setIsLeadCheckReady(true);
      });

    const localCreations = loadSavedCreations();
    setSavedCreations(localCreations);

    const resolveCharName = (id: string) => {
      if (isPencilPortraitTemplate(id)) return "Retrato a Lápiz";
      const match =
        catalogCharactersRef.current.find((c) => c.id === id) ||
        FAMOUS_CHARACTERS.find((c) => c.id === id);
      return match?.name || id;
    };

    const hydrateFromCartItemId = (cartItemId: string) => {
      const found = loadStoredCart().items.find(
        (it) =>
          it.id === cartItemId &&
          (it.customizations?.product_type || "cuadros_personalizados") ===
            "cuadros_personalizados",
      );
      if (!found) return false;
      const c = found.customizations || {};
      setEditingCartItemId(found.id);
      setFusedResultUrl(found.generated_art_url);
      if (found.pet_photo_url) setPetImage(found.pet_photo_url);
      if (found.generation_job_id) setActiveGenerationJobId(found.generation_job_id);
      if (found.selected_variant_id) setSelectedVariantId(found.selected_variant_id);
      if (c.theme_id) {
        const charMatch =
          catalogCharactersRef.current.find((ch) => ch.id === c.theme_id) ||
          FAMOUS_CHARACTERS.find((ch) => ch.id === c.theme_id);
        if (charMatch) {
          setSelectedCharacter(charMatch);
          setHasSelectedCharacter(true);
          setUseCustomTheme(false);
        }
      }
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
      setDedicationNote(typeof c.dedication_note === "string" ? c.dedication_note : "");
      setCropPosition(
        normalizeCropPosition(c.crop_position, DEFAULT_PORTRAIT_CROP),
      );
      setStep(3);
      return true;
    };

    const editCartItemParam = params.get("editCartItem");
    if (editCartItemParam) {
      hydrateFromCartItemId(editCartItemParam);
      return;
    }

    // Caso 0: Usuario acaba de iniciar sesión para continuar su 2da+ generación
    if (resumeGenerateParam === "1") {
      try {
        const rawPending = sessionStorage.getItem(
          "apolena_pending_generation_v1",
        );
        if (rawPending) {
          const pending = JSON.parse(rawPending);
          sessionStorage.removeItem("apolena_pending_generation_v1");
          if (pending.petImage) setPetImage(pending.petImage);
          if (pending.secondPetImage !== undefined)
            setSecondPetImage(pending.secondPetImage);
          if (pending.petSpecies) setPetSpecies(pending.petSpecies);
          if (pending.selectedCharacter) {
            pendingCharacterIdRef.current = pending.selectedCharacter.id;
            setSelectedCharacter(pending.selectedCharacter);
            setHasSelectedCharacter(true);
          }
          if (pending.useCustomTheme !== undefined)
            setUseCustomTheme(pending.useCustomTheme);
          if (pending.customThemeImage !== undefined)
            setCustomThemeImage(pending.customThemeImage);
          if (typeof pending.customPrompt === "string")
            setCustomPrompt(pending.customPrompt);
          if (pending.includePetInscription !== undefined)
            setIncludePetInscription(pending.includePetInscription);
          if (typeof pending.petInscriptionName === "string")
            setPetInscriptionName(pending.petInscriptionName);
          setStep(2);
          setPendingAutoGenerate(true);
          window.history.replaceState({}, "", window.location.pathname);
          // Sincronizar en segundo plano sus creaciones previas de BD sin pisar la nueva generación
          fetch("/api/jobs", { cache: "no-store" })
            .then((res) => (res.ok ? res.json() : null))
            .then((data) => {
              if (!Array.isArray(data?.jobs) || data.jobs.length === 0) return;
              const dbCreations = data.jobs
                .map((j: any) => mapJobToSavedCreation(j, resolveCharName))
                .filter(
                  (item: SavedStudioCreation | null): item is SavedStudioCreation =>
                    Boolean(item),
                );
              if (dbCreations.length > 0) {
                setSavedCreations((prev) => {
                  const map = new Map<string, SavedStudioCreation>();
                  for (const item of [...prev, ...dbCreations]) {
                    if (!map.has(item.jobId)) map.set(item.jobId, item);
                  }
                  return Array.from(map.values()).slice(0, 8);
                });
              }
            })
            .catch(() => {});
          return;
        }
      } catch {}
    }

    // Sincronizar historial de creaciones desde PostgreSQL (fuente de verdad exclusiva del usuario autenticado)
    fetch("/api/jobs", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!Array.isArray(data?.jobs)) return;
        const dbCreations = data.jobs
          .map((j: any) => mapJobToSavedCreation(j, resolveCharName))
          .filter((item: SavedStudioCreation | null): item is SavedStudioCreation =>
            Boolean(item),
          );

        if (data.authenticated === true) {
          const authoritative = replaceSavedCreations(dbCreations);
          setSavedCreations(authoritative);
        } else if (dbCreations.length > 0) {
          const authoritative = replaceSavedCreations(dbCreations);
          setSavedCreations(authoritative);
        }

        // Si no había nada en localStorage y el usuario entró sin parámetros, restaurar su última creación de Estilos Personalizados
        const firstStyleCreation = dbCreations.find(
          (c: SavedStudioCreation) =>
            !isPencilPortraitTemplate(c.characterId) &&
            !isDuoCharacterId(c.characterId),
        );
        if (
          !jobParam &&
          !charParam &&
          !stepParam &&
          localCreations.length === 0 &&
          firstStyleCreation
        ) {
          applySavedCreationToStudio(firstStyleCreation, true);
        }
      })
      .catch(() => {});

    // Caso 1: Deep-link o recarga directa con ?job=<id> (hidratación instantánea desde caché + validación en backend)
    if (jobParam) {
      const cachedStyleMatch = localCreations.find(
        (c) =>
          c.jobId === jobParam &&
          !isPencilPortraitTemplate(c.characterId) &&
          !isDuoCharacterId(c.characterId) &&
          !isFotolienzoCreation(c),
      );
      if (cachedStyleMatch) {
        applySavedCreationToStudio(cachedStyleMatch, true);
      }

      fetch(`/api/jobs/${encodeURIComponent(jobParam)}`, { cache: "no-store" })
        .then(async (res) => {
          if (res.status === 401) {
            // El retrato pertenece a una cuenta registrada y el usuario borró cookies o abrió desde otro dispositivo:
            // redirigir al login con callbackUrl para volver directo al Paso 3 con su retrato.
            const callbackPath = `${window.location.pathname}${window.location.search}`;
            router.replace(
              `/auth/login?callbackUrl=${encodeURIComponent(callbackPath)}`,
            );
            return null;
          }
          if (res.status === 403) {
            removeSavedCreation(jobParam);
            setSavedCreations((prev) => prev.filter((c) => c.jobId !== jobParam));
            try {
              const cleanUrl = new URL(window.location.href);
              cleanUrl.searchParams.delete("job");
              window.history.replaceState({}, "", cleanUrl.toString());
            } catch {}
            return null;
          }
          return res.ok ? res.json() : null;
        })
        .then((data) => {
          if (!data?.job) return;
          const mapped = mapJobToSavedCreation(data.job, resolveCharName);
          if (mapped) {
            upsertSavedCreation(mapped);
            setSavedCreations((prev) => {
              const filtered = prev.filter((c) => c.jobId !== mapped.jobId);
              return [mapped, ...filtered].slice(0, 8);
            });
            applySavedCreationToStudio(mapped, true);
          }
        })
        .catch(() => {});
      return;
    }

    // Caso 2: Navegación explícita con ?character=<slug> desde la página principal, mega-menú o /products
    if (charParam) {
      const pool =
        catalogCharactersRef.current.length > 0
          ? catalogCharactersRef.current
          : FAMOUS_CHARACTERS;
      const found = pool.find(
        (c) =>
          c.id === charParam ||
          c.id.toLowerCase() === charParam.toLowerCase() ||
          c.id.toLowerCase().includes(charParam.toLowerCase()) ||
          charParam.toLowerCase().includes(c.id.toLowerCase()),
      );
      if (found) {
        pendingCharacterIdRef.current = null;
        setSelectedCharacter(found);
        setHasSelectedCharacter(true);
        setUseCustomTheme(false);
        if (stepParam !== "3") {
          setStep(2);
        }
      } else {
        // Personaje creado en BD aún cargando: marcarlo como pendiente para seleccionarlo apenas llegue /api/products
        pendingCharacterIdRef.current = charParam;
        setHasSelectedCharacter(true);
        setUseCustomTheme(false);
        if (stepParam !== "3") {
          setStep(2);
        }
      }
    }

    // Caso 3: Volver desde /checkout (?step=3)
    if (stepParam === "3") {
      try {
        const raw = sessionStorage.getItem("apolena_studio_state");
        if (raw) {
          const saved = JSON.parse(raw);
          if (saved.petImage !== undefined) setPetImage(saved.petImage);
          if (saved.secondPetImage !== undefined)
            setSecondPetImage(saved.secondPetImage);
          if (saved.petSpecies) setPetSpecies(saved.petSpecies);
          if (saved.selectedCharacter) {
            setSelectedCharacter(saved.selectedCharacter);
            setHasSelectedCharacter(true);
          }
          if (saved.useCustomTheme !== undefined)
            setUseCustomTheme(saved.useCustomTheme);
          if (saved.customThemeImage !== undefined)
            setCustomThemeImage(saved.customThemeImage);
          if (typeof saved.fusedResultUrl === "string")
            setFusedResultUrl(saved.fusedResultUrl);
          if (Array.isArray(saved.generatedVariants))
            setGeneratedVariants(saved.generatedVariants);
          if (saved.selectedVariantId)
            setSelectedVariantId(saved.selectedVariantId);
          if (saved.activeGenerationJobId !== undefined)
            setActiveGenerationJobId(saved.activeGenerationJobId);
          if (saved.modelUsedLabel) setModelUsedLabel(saved.modelUsedLabel);
          if (saved.isSimulationJob !== undefined)
            setIsSimulationJob(saved.isSimulationJob);
          if (saved.simulationNotice !== undefined)
            setSimulationNotice(saved.simulationNotice);
          if (saved.selectedPrintPreset)
            setSelectedPrintPreset(saved.selectedPrintPreset);
          if (saved.selectedFrame) setSelectedFrame(saved.selectedFrame);
          if (saved.includePetInscription !== undefined)
            setIncludePetInscription(saved.includePetInscription);
          if (typeof saved.petInscriptionName === "string")
            setPetInscriptionName(saved.petInscriptionName);
          if (typeof saved.petInscriptionColor === "string")
            setPetInscriptionColor(
              resolvePetInscriptionColor(saved.petInscriptionColor).id,
            );
          if (typeof saved.dedicationNote === "string")
            setDedicationNote(saved.dedicationNote);
          if (saved.cropPosition) {
            setCropPosition(
              normalizeCropPosition(saved.cropPosition, DEFAULT_PORTRAIT_CROP),
            );
          }
          setStep(3);
          return;
        }
      } catch {}
    }

    // Hidratar foto de sesión si el usuario llegó desde el Hero ("Sube tu foto ahora"), `/products` o desde otro formato
    const cachedSessionPhoto = loadSessionStudioPhoto("primary");
    if (cachedSessionPhoto?.dataUrl) {
      setPetImage((prev) => prev || cachedSessionPhoto.dataUrl);
      if (cachedSessionPhoto.species) {
        setPetSpecies(cachedSessionPhoto.species);
      }
      if (cachedSessionPhoto.validated) {
        sessionPhotoValidatedRef.current = true;
      }
    }

    if (params.get("autoGenerate") === "1" && cachedSessionPhoto?.dataUrl) {
      autoGenerateFromUrlRef.current = true;
      setAutoGenerateReadyTick((t) => t + 1);
      try {
        const cleanUrl = new URL(window.location.href);
        cleanUrl.searchParams.delete("autoGenerate");
        window.history.replaceState({}, "", cleanUrl.toString());
      } catch {}
    }

    // Caso 4: Recarga normal o regreso sin parámetros -> restaurar última creación activa de Estilos Personalizados (nunca redirigir automáticamente a otro producto)
    if (!charParam && stepParam !== "1" && stepParam !== "2") {
      const styleCreations = localCreations.filter(
        (c) =>
          !isPencilPortraitTemplate(c.characterId) &&
          !isDuoCharacterId(c.characterId) &&
          !isFotolienzoCreation(c),
      );
      const activeId = getActiveCreationId();
      const targetCreation =
        (activeId
          ? styleCreations.find((c) => c.jobId === activeId)
          : null) || styleCreations[0];
      if (targetCreation) {
        applySavedCreationToStudio(targetCreation, true);
      }
    }
  }, [applySavedCreationToStudio]);

  // Escuchar evento de edición de carrito si el usuario ya estaba en esta página
  useEffect(() => {
    const onEditCartEvent = (ev: Event) => {
      const itemId = (ev as CustomEvent<{ itemId?: string }>).detail?.itemId;
      if (!itemId) return;
      const found = loadStoredCart().items.find(
        (it) =>
          it.id === itemId &&
          (it.customizations?.product_type || "cuadros_personalizados") ===
            "cuadros_personalizados",
      );
      if (!found) return;
      const c = found.customizations || {};
      setEditingCartItemId(found.id);
      setFusedResultUrl(found.generated_art_url);
      if (found.pet_photo_url) setPetImage(found.pet_photo_url);
      if (found.generation_job_id) setActiveGenerationJobId(found.generation_job_id);
      if (found.selected_variant_id) setSelectedVariantId(found.selected_variant_id);
      if (c.theme_id) {
        const charMatch =
          catalogCharactersRef.current.find((ch) => ch.id === c.theme_id) ||
          FAMOUS_CHARACTERS.find((ch) => ch.id === c.theme_id);
        if (charMatch) {
          setSelectedCharacter(charMatch);
          setHasSelectedCharacter(true);
          setUseCustomTheme(false);
        }
      }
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
      setDedicationNote(typeof c.dedication_note === "string" ? c.dedication_note : "");
      setCropPosition(
        normalizeCropPosition(c.crop_position, DEFAULT_PORTRAIT_CROP),
      );
      setStep(3);
    };
    window.addEventListener("apolena:edit-cart-item", onEditCartEvent);
    return () =>
      window.removeEventListener("apolena:edit-cart-item", onEditCartEvent);
  }, []);

  // Sincronizar medida y marco exactos del ítem editado cuando cargue el catálogo
  useEffect(() => {
    if (!editingCartItemId) return;
    const found = loadStoredCart().items.find((it) => it.id === editingCartItemId);
    if (!found) return;
    const c = found.customizations || {};
    if (c.size_id) {
      const sizeMatch = catalogSizes.find((s) => s.id === c.size_id);
      if (sizeMatch) setSelectedPrintPreset(sizeMatch);
    }
    if (c.frame_id) {
      const frameMatch = catalogFrames.find((f) => f.id === c.frame_id);
      if (frameMatch) setSelectedFrame(frameMatch);
    }
  }, [editingCartItemId, catalogSizes, catalogFrames]);

  // Auto-guardado en tiempo real de selecciones del Paso 3 (localStorage + PostgreSQL)
  useEffect(() => {
    if (step !== 3 || !activeGenerationJobId || !fusedResultUrl) return;

    const resolvedThemeName = useCustomTheme
      ? "Diseño Propio"
      : selectedCharacter.name;

    const currentSnapshot: SavedStudioCreation = {
      jobId: activeGenerationJobId,
      characterId: selectedCharacter.id,
      characterName: resolvedThemeName,
      petImageUrl: petImage || "",
      secondPetImageUrl: secondPetImage,
      petSpecies,
      fusedResultUrl,
      variants: generatedVariants,
      selectedVariantId,
      selectedPrintPresetId: selectedPrintPreset?.id || null,
      selectedFrameId: selectedFrame?.id || null,
      includePetInscription,
      petInscriptionName,
      dedicationNote,
      productSlug: "cuadros-personalizados",
      updatedAt: new Date().toISOString(),
    };

    upsertSavedCreation(currentSnapshot);
    setSavedCreations((prev) => {
      const exists = prev.some((c) => c.jobId === currentSnapshot.jobId);
      if (!exists) return [currentSnapshot, ...prev].slice(0, 8);
      return prev.map((c) =>
        c.jobId === currentSnapshot.jobId ? currentSnapshot : c,
      );
    });
    setActiveCreationId(activeGenerationJobId);

    const timer = setTimeout(() => {
      fetch(`/api/jobs/${encodeURIComponent(activeGenerationJobId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productSlug: "cuadros-personalizados",
          selectedVariantId,
          selectedPrintPresetId: selectedPrintPreset?.id || null,
          selectedFrameId: selectedFrame?.id || null,
          includePetInscription,
          petInscriptionName,
          petInscriptionColor,
          dedicationNote,
          cropPosition,
        }),
      }).catch(() => {});
    }, 600);

    return () => clearTimeout(timer);
  }, [
    step,
    activeGenerationJobId,
    fusedResultUrl,
    useCustomTheme,
    selectedCharacter.id,
    selectedCharacter.name,
    petImage,
    secondPetImage,
    petSpecies,
    generatedVariants,
    selectedVariantId,
    selectedPrintPreset?.id,
    selectedFrame?.id,
    includePetInscription,
    petInscriptionName,
    dedicationNote,
  ]);

  // Cerrar lightbox de vista previa con tecla Escape
  useEffect(() => {
    if (!previewCharacterModal) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setPreviewCharacterModal(null);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [previewCharacterModal]);

  // Cerrar modal de guía de foto con tecla Escape
  useEffect(() => {
    if (!showPhotoGuideModal) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setShowPhotoGuideModal(false);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [showPhotoGuideModal]);

  // Load saved provider preference & check server .env status
  useEffect(() => {
    try {
      localStorage.removeItem("apolena_api_keys");
      const savedProvider = localStorage.getItem(
        "apolena_provider",
      ) as AIProviderId | null;
      if (
        savedProvider &&
        ["openai", "gemini", "fal"].includes(savedProvider)
      ) {
        setSelectedProvider(savedProvider);
      }
    } catch (e) {}

    fetch("/api/providers")
      .then((r) => r.json())
      .then((data) => {
        if (data?.envConfigured) {
          setEnvStatus(data.envConfigured);
        }
      })
      .catch(() => {});

    const applyDbCharacters = (chars: FamousCharacter[]) => {
      const activeChars = chars.filter((c) => c.isAvailable !== false);
      if (activeChars.length > 0) {
        setCatalogCharacters(activeChars);
        setSelectedCharacter((prev) => {
          if (typeof window !== "undefined") {
            const params = new URLSearchParams(window.location.search);
            const charParam = params.get("character");
            const stepParam = params.get("step");
            if (charParam) {
              const match = activeChars.find(
                (c) =>
                  c.id === charParam ||
                  c.id.toLowerCase() === charParam.toLowerCase() ||
                  c.id.toLowerCase().includes(charParam.toLowerCase()) ||
                  charParam.toLowerCase().includes(c.id.toLowerCase()),
              );
              if (match) {
                pendingCharacterIdRef.current = null;
                setHasSelectedCharacter(true);
                setUseCustomTheme(false);
                if (stepParam !== "3") {
                  setStep(2);
                }
                setAutoGenerateReadyTick((t) => t + 1);
                return match;
              }
            }
          }
          const targetId = pendingCharacterIdRef.current || prev.id;
          const found = activeChars.find(
            (c) =>
              c.id === targetId ||
              c.id.toLowerCase() === targetId.toLowerCase(),
          );
          if (found) {
            pendingCharacterIdRef.current = null;
            return found;
          }
          return activeChars[0];
        });
      }
    };

    // Cargar personajes directamente desde la BD (vía /api/templates)
    fetch("/api/templates", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.fromDatabase && Array.isArray(data.templates)) {
          applyDbCharacters(data.templates);
        }
      })
      .catch(() => {});

    // Load dynamic characters, frames, sizes, and finishes for cuadros-personalizados
    fetch("/api/products", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        const productsList: ProductRecord[] = data?.products || [];
        const wallArt =
          productsList.find(
            (p) =>
              p.slug === "cuadros-personalizados" ||
              p.slug === "personalized-wall-art" ||
              p.category === "wall_art",
          ) || productsList[0];
        if (!wallArt) return;

        setWallArtProductId(wallArt.id);
        const cfg = wallArt.customization_config;

        if (Array.isArray(cfg?.characters) && cfg.characters.length > 0) {
          applyDbCharacters(cfg.characters);
        }

        if (Array.isArray(cfg?.categories) && cfg.categories.length > 0) {
          setCatalogCategories(
            resolveCatalogCategories(cfg.categories, cfg.characters),
          );
        }

        if (Array.isArray(cfg?.sizes)) {
          const activeSizes = cfg.sizes.filter((s) => s.isAvailable !== false);
          if (activeSizes.length > 0) {
            const resolvedSizes = applyPricingDiscountToSizes(
              activeSizes,
              cfg.pricingDiscount,
            );
            setCatalogSizes(resolvedSizes);
            setSelectedPrintPreset((prev) => {
              const found = resolvedSizes.find((s) => s.id === prev.id);
              return found || resolvedSizes[1] || resolvedSizes[0];
            });
          }
        }

        if (Array.isArray(cfg?.frames)) {
          const activeFrames = cfg.frames.filter(
            (f) => f.isAvailable !== false,
          );
          if (activeFrames.length > 0) {
            setCatalogFrames(activeFrames);
            setSelectedFrame((prev) => {
              const found = activeFrames.find((f) => f.id === prev.id);
              return found || activeFrames[0];
            });
          }
        }

        if (Array.isArray(cfg?.finishes)) {
          const activeFinishes = cfg.finishes.filter(
            (fin) => fin.isAvailable !== false,
          );
          if (activeFinishes.length > 0) {
            setCatalogFinishes(activeFinishes);
          }
        }
      })
      .catch(() => {});
  }, []);

  const handleSelectProvider = (provider: AIProviderId) => {
    setSelectedProvider(provider);
    setFusionError(null);
    try {
      localStorage.setItem("apolena_provider", provider);
    } catch (e) {}
  };

  const isProviderConfigured = (provider: AIProviderId): boolean => {
    if (provider === "openai") return Boolean(envStatus.openai);
    if (provider === "gemini") return Boolean(envStatus.gemini);
    if (provider === "fal") return Boolean(envStatus.fal);
    return false;
  };

  // Comprime y valida que la fotografía cargada sea apta para el retrato antes de aceptarla
  const readAndCompressImage = useCallback(
    (file: File, onDone: (dataUrl: string) => void) => {
      const isImage =
        !file.type ||
        file.type.startsWith("image/") ||
        /\.(jpe?g|png|webp|heic|heif|bmp|gif)$/i.test(file.name);

      if (!isImage) {
        triggerErrorNotification(
          "Formato de archivo no válido",
          "Por favor selecciona una imagen válida en formato JPG, PNG o WEBP.",
        );
        return;
      }

      setFusionError(null);
      setErrorNotification(null);
      setIsValidatingPetPhoto(true);

      const reader = new FileReader();
      reader.onload = async (e) => {
        const img = new Image();
        img.onload = async () => {
          try {
            // 1. Canvas principal de compresión para alta resolución (máx 1024px)
            const canvas = document.createElement("canvas");
            let width = img.width;
            let height = img.height;
            const maxDim = 1024;

            if (width > maxDim || height > maxDim) {
              if (width > height) {
                height = Math.round((height * maxDim) / width);
                width = maxDim;
              } else {
                width = Math.round((width * maxDim) / height);
                height = maxDim;
              }
            }

            canvas.width = width;
            canvas.height = height;
            const ctx = canvas.getContext("2d");
            if (!ctx) throw new Error("No se pudo procesar la fotografía.");

            ctx.drawImage(img, 0, 0, width, height);
            const dataUrl = canvas.toDataURL("image/jpeg", 0.85);

            // 2. Canvas ligero optimizado para validación (máx 512px, ~35KB)
            const detectCanvas = document.createElement("canvas");
            const detectDim = 512;
            let dWidth = img.width;
            let dHeight = img.height;
            if (dWidth > detectDim || dHeight > detectDim) {
              if (dWidth > dHeight) {
                dHeight = Math.round((dHeight * detectDim) / dWidth);
                dWidth = detectDim;
              } else {
                dWidth = Math.round((dWidth * detectDim) / dHeight);
                dHeight = detectDim;
              }
            }
            detectCanvas.width = dWidth;
            detectCanvas.height = dHeight;
            const dCtx = detectCanvas.getContext("2d");
            if (dCtx) {
              dCtx.drawImage(img, 0, 0, dWidth, dHeight);
            }
            const detectDataUrl = detectCanvas.toDataURL("image/jpeg", 0.75);

            // 3. Validación visual adaptada al tipo de sujeto (admite humano+mascota en diseños owner_pet/couple_pet)
            const currentSubjectMode = resolveTemplateMeta(selectedCharacter).subjectMode;
            let detectedSpecies: string = petSpecies;
            try {
              const res = await fetch("/api/validate-pet", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  image: detectDataUrl,
                  subjectMode: currentSubjectMode,
                }),
              });

              const result = await res.json().catch(() => null);

              if (!res.ok || !result || result.isPet !== true) {
                triggerErrorNotification(
                  "Fotografía no válida",
                  result?.reason ||
                    "La fotografía debe mostrar claramente el rostro y las facciones de tu mascota. Prueba con una foto nítida y bien iluminada.",
                );
                return;
              }

              if (result.species === "dog") {
                setPetSpecies("dog");
                detectedSpecies = "dog";
              } else if (result.species === "cat") {
                setPetSpecies("cat");
                detectedSpecies = "cat";
              } else if (result.species === "other") {
                setPetSpecies("other");
                detectedSpecies = "other";
              }
            } catch (validateErr) {
              console.warn("Fallo en verificación /api/validate-pet:", validateErr);
              triggerErrorNotification(
                "No pudimos validar la fotografía",
                "Verifica tu conexión e intenta subir nuevamente una foto clara del rostro de tu mascota.",
              );
              return;
            }

            setFusionError(null);
            setErrorNotification(null);
            onDone(dataUrl);
            sessionPhotoValidatedRef.current = true;
            saveSessionStudioPhoto({
              dataUrl,
              species:
                detectedSpecies === "cat" || detectedSpecies === "other"
                  ? detectedSpecies
                  : "dog",
              validated: true,
            });
            trackPetPhotoUploaded(detectedSpecies);
            scrollToCreatePortrait();
          } catch (processErr) {
            console.error("Error al procesar la fotografía:", processErr);
            triggerErrorNotification(
              "Error al procesar la imagen",
              "No se pudo procesar la fotografía seleccionada. Prueba con otra imagen.",
            );
          } finally {
            setIsValidatingPetPhoto(false);
          }
        };
        img.onerror = () => {
          setIsValidatingPetPhoto(false);
          triggerErrorNotification(
            "No se pudo abrir la imagen",
            "La fotografía no pudo abrirse o está dañada. Prueba con otra imagen JPG, PNG o WEBP.",
          );
        };
        img.src = e.target?.result as string;
      };
      reader.onerror = () => {
        setIsValidatingPetPhoto(false);
        triggerErrorNotification(
          "Error al leer el archivo",
          "No pudimos leer la fotografía seleccionada. Intenta subirla nuevamente.",
        );
      };
      reader.readAsDataURL(file);
    },
    [triggerErrorNotification],
  );

  // Quick Demo Presets
  const loadDemoIncaTwoCats = () => {
    setPetImage("/samples/cat-sample.jpg");
    setSecondPetImage("/samples/cat-suit.jpg");
    setSelectedCharacter(FAMOUS_CHARACTERS[0]);
    setHasSelectedCharacter(true);
    setUseCustomTheme(false);
    setPetSpecies("cat");
    scrollToCreatePortrait();
  };

  const loadDemoDog = () => {
    setPetImage("/samples/dog-sample.jpg");
    setSecondPetImage(null);
    setPetSpecies("dog");
    scrollToCreatePortrait();
  };

  const loadDemoCat = () => {
    setPetImage("/samples/cat-sample.jpg");
    setSecondPetImage(null);
    setPetSpecies("cat");
    scrollToCreatePortrait();
  };

  const validateCachedDataUrlForSubject = async (
    sourceDataUrl: string,
    subjectMode: SubjectMode,
  ): Promise<{
    ok: boolean;
    species?: "dog" | "cat" | "other";
    reason?: string;
  }> => {
    try {
      const detectDataUrl = await new Promise<string>((resolve) => {
        const img = new window.Image();
        img.onload = () => {
          try {
            const detectDim = 512;
            let dWidth = img.width;
            let dHeight = img.height;
            if (dWidth > detectDim || dHeight > detectDim) {
              if (dWidth > dHeight) {
                dHeight = Math.max(1, Math.round((dHeight * detectDim) / dWidth));
                dWidth = detectDim;
              } else {
                dWidth = Math.max(1, Math.round((dWidth * detectDim) / dHeight));
                dHeight = detectDim;
              }
            }
            const c = document.createElement("canvas");
            c.width = dWidth;
            c.height = dHeight;
            const ctx = c.getContext("2d");
            if (ctx) {
              ctx.drawImage(img, 0, 0, dWidth, dHeight);
              resolve(c.toDataURL("image/jpeg", 0.75));
              return;
            }
          } catch {
            // fallback below
          }
          resolve(sourceDataUrl);
        };
        img.onerror = () => resolve(sourceDataUrl);
        img.src = sourceDataUrl;
      });

      const res = await fetch("/api/validate-pet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          image: detectDataUrl,
          subjectMode,
        }),
      });
      const result = await res.json().catch(() => null);
      if (!res.ok || !result || result.isPet !== true) {
        return {
          ok: false,
          reason:
            result?.reason ||
            "La fotografía debe mostrar claramente el rostro y las facciones de tu mascota. Prueba con una foto nítida y bien iluminada.",
        };
      }
      const detectedSpecies: "dog" | "cat" | "other" =
        result.species === "cat" || result.species === "other"
          ? result.species
          : "dog";
      return { ok: true, species: detectedSpecies };
    } catch {
      return {
        ok: false,
        reason:
          "No pudimos validar la fotografía en este momento. Verifica tu conexión e intenta nuevamente.",
      };
    }
  };

  // Start Portrait Generation (admite characterOverride para flujo "sube una vez y genera en 1 clic")
  const handleStartFusion = async (characterOverride?: FamousCharacter) => {
    if (!petImage) return;
    const targetChar = characterOverride || selectedCharacter;
    const isUsingCustom = !characterOverride && useCustomTheme && Boolean(customThemeImage);

    if (characterOverride) {
      setSelectedCharacter(characterOverride);
      setHasSelectedCharacter(true);
      setUseCustomTheme(false);
    } else if (!hasSelectedCharacter && !useCustomTheme) {
      setStep(1);
      return;
    }

    const targetThemeName = isUsingCustom
      ? "Referencia Personalizada"
      : targetChar.name;

    // Invitados pueden generar hasta 5 creaciones gratuitas cada 24h (tope anti-abuso validado en servidor)
    setIsGenerating(true);
    setFusionError(null);
    setErrorNotification(null);
    setGenerationProgress(8);
    window.scrollTo({ top: 0, behavior: "smooth" });

    let resolvedSpecies: "dog" | "cat" | "other" = petSpecies;
    if (!sessionPhotoValidatedRef.current && petImage.startsWith("data:image/")) {
      setGenerationStepMessage(
        "Verificando nitidez y rostro de tu mascota...",
      );
      const subjectMode = resolveTemplateMeta(targetChar).subjectMode;
      const validation = await validateCachedDataUrlForSubject(
        petImage,
        subjectMode,
      );
      if (!validation.ok) {
        setIsGenerating(false);
        setStep(2);
        triggerErrorNotification(
          "Fotografía no válida",
          validation.reason ||
            "Sube una foto clara del rostro de tu mascota para generar el retrato.",
        );
        return;
      }
      resolvedSpecies = validation.species || petSpecies;
      setPetSpecies(resolvedSpecies);
      sessionPhotoValidatedRef.current = true;
      saveSessionStudioPhoto({
        dataUrl: petImage,
        species: resolvedSpecies,
        validated: true,
      });
      trackPetPhotoUploaded(resolvedSpecies);
    }

    setGenerationProgress(15);
    setGenerationStepMessage(
      "Preparando fotografías y referencias de estudio...",
    );

    try {
      const response = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          characterId: isUsingCustom ? "custom-reference" : targetChar.id,
          guestEmail: knownLeadEmail || getKnownLeadEmail() || undefined,
          petImageUrl: petImage,
          extraPetImageUrls: secondPetImage ? [] : extraPetImages,
          secondPetImageUrl: secondPetImage,
          customThemeImageUrl: isUsingCustom ? customThemeImage : null,
          customPrompt: customPrompt.trim() || null,
          provider: selectedProvider,
          petName:
            petInscriptionName.trim() ||
            (secondPetImage ? "Dúo de Mascotas" : "Mascota"),
          species: resolvedSpecies,
        }),
      });

      const data = await response.json();
      if (
        response.status === 429 ||
        response.status === 401 ||
        data.code === "GUEST_GENERATION_LIMIT_REACHED" ||
        data.code === "AUTH_REQUIRED_FOR_NEXT_GENERATION"
      ) {
        savePendingGenerationForAuth();
        setIsGenerating(false);
        setAuthGateReason("generation");
        setShowAuthGateModal(true);
        return;
      }

      if (!response.ok || !data.jobId) {
        throw new Error(
          data.error || "No se pudo iniciar el revelado del retrato",
        );
      }

      const jobId = data.jobId;
      setActiveGenerationJobId(jobId);

      const handleJobCompletion = (job: any) => {
        setIsSimulationJob(Boolean(job.isSimulation));
        setSimulationNotice(job.simulationReason || null);
        let finalSelectedVariantId: string | null = null;
        let finalUrl =
          job.hdOutputImageUrl ||
          job.outputImageUrl ||
          targetChar.fusionSampleUrl;

        if (Array.isArray(job.variants) && job.variants.length > 0) {
          setGeneratedVariants(job.variants);
          const firstVarId: string = String(job.variants[0].id);
          finalSelectedVariantId = firstVarId;
          finalUrl = job.variants[0].imageUrl;
          setSelectedVariantId(firstVarId);
          setFusedResultUrl(finalUrl);
          setModelUsedLabel(job.variants[0].modelUsed);
        } else {
          setFusedResultUrl(finalUrl);
          if (job.modelUsed) setModelUsedLabel(job.modelUsed);
        }
        if (job.executionSeconds) setExecutionSeconds(job.executionSeconds);

        // Guardar inmediatamente el resultado en el carrito de creaciones y fijar ?job=<id> en URL
        if (finalUrl && !job.isSimulation) {
          const snapshot: SavedStudioCreation = {
            jobId,
            characterId: targetChar.id,
            characterName: targetThemeName,
            petImageUrl: job.petImageUrl || petImage || "",
            secondPetImageUrl: job.secondPetImageUrl || secondPetImage,
            petSpecies: resolvedSpecies,
            fusedResultUrl: finalUrl,
            variants: Array.isArray(job.variants) ? job.variants : [],
            selectedVariantId: finalSelectedVariantId,
            selectedPrintPresetId: selectedPrintPreset?.id || null,
            selectedFrameId: selectedFrame?.id || null,
            includePetInscription,
            petInscriptionName,
            dedicationNote,
            productSlug: "cuadros-personalizados",
            updatedAt: new Date().toISOString(),
          };
          upsertSavedCreation(snapshot);
          setSavedCreations((prev) => {
            const filtered = prev.filter((c) => c.jobId !== snapshot.jobId);
            return [snapshot, ...filtered].slice(0, 8);
          });
          setActiveCreationId(jobId);
          trackPortraitGenerated({
            characterId: targetChar.id,
            characterName: targetThemeName,
            species: resolvedSpecies,
            jobId,
          });
          if (typeof window !== "undefined") {
            window.history.replaceState(
              {},
              "",
              `${window.location.pathname}?job=${encodeURIComponent(jobId)}`,
            );
          }
        }

        setIsGenerating(false);
        setStep(3);
        window.scrollTo({ top: 0, behavior: "smooth" });
      };

      const runPollingFallback = () => {
        const interval = setInterval(async () => {
          try {
            const res = await fetch(`/api/jobs/${jobId}`);
            const resData = await res.json();
            if (resData.job) {
              setGenerationProgress(resData.job.progress);
              setGenerationStepMessage(resData.job.currentStep);
              if (resData.job.status === "completed") {
                clearInterval(interval);
                handleJobCompletion(resData.job);
              } else if (resData.job.status === "failed") {
                clearInterval(interval);
                setIsGenerating(false);
                triggerErrorNotification(
                  "Error al generar el retrato",
                  resData.job.errorMessage ||
                    "Error en el servicio de generación",
                );
              }
            }
          } catch (err) {
            clearInterval(interval);
            setIsGenerating(false);
            triggerErrorNotification(
              "Error de conexión",
              "Error de conexión verificando el estado del retrato.",
            );
          }
        }, 1000);
      };

      try {
        const eventSource = new EventSource(`/api/jobs/${jobId}/events`);
        eventSource.onmessage = (event) => {
          const job = JSON.parse(event.data);
          setGenerationProgress(job.progress);
          setGenerationStepMessage(job.currentStep);

          if (job.status === "completed") {
            eventSource.close();
            handleJobCompletion(job);
          } else if (job.status === "failed") {
            eventSource.close();
            setIsGenerating(false);
            triggerErrorNotification(
              "Error al generar el retrato",
              job.errorMessage || "Error en el servicio de generación",
            );
          }
        };

        eventSource.onerror = () => {
          eventSource.close();
          runPollingFallback();
        };
      } catch (e) {
        runPollingFallback();
      }
    } catch (err: any) {
      console.error("Error starting fusion:", err);
      setIsGenerating(false);
      triggerErrorNotification(
        "Error al iniciar la composición",
        err?.message || "Error al iniciar la composición",
      );
    }
  };

  // Reanudar automáticamente la generación pendiente al volver del inicio de sesión
  useEffect(() => {
    if (
      pendingAutoGenerate &&
      isAuthenticated === true &&
      petImage &&
      !isGenerating
    ) {
      setPendingAutoGenerate(false);
      void handleStartFusion();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingAutoGenerate, isAuthenticated, petImage, isGenerating]);

  // Generación automática en 1 clic al llegar desde `/products` con foto de sesión + `?autoGenerate=1`
  useEffect(() => {
    if (
      !autoGenerateFromUrlRef.current ||
      !petImage ||
      !hasSelectedCharacter ||
      pendingCharacterIdRef.current !== null ||
      isGenerating
    ) {
      return;
    }
    autoGenerateFromUrlRef.current = false;
    void handleStartFusion(selectedCharacter);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoGenerateReadyTick, petImage, hasSelectedCharacter, selectedCharacter, isGenerating]);

  const handleDownload = async (_presetOverride?: PrintPreset) => {
    const sourceUrl = fusedResultUrl || selectedCharacter.fusionSampleUrl;
    if (!sourceUrl) return;

    setIsExportingPrint(true);
    try {
      const exported = await exportWatermarkedPreviewImage(
        sourceUrl,
        activeThemeName,
        includePetInscription ? petInscriptionName.trim() : null,
        petInscriptionColor,
      );
      const link = document.createElement("a");
      link.href = exported.dataUrl;
      link.download = `Apolena-Muestra-Protegida-${selectedCharacter.id}.jpg`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch (err) {
      console.warn("No se pudo exportar la muestra con marca de agua:", err);
    } finally {
      setIsExportingPrint(false);
    }
  };

  const handleReset = useCallback(() => {
    setStep(1);
    setEditingCartItemId(null);
    setHasSelectedCharacter(false);
    setPetImage(null);
    sessionPhotoValidatedRef.current = false;
    clearSessionStudioPhotos();
    setExtraPetImages([]);
    setSecondPetImage(null);
    setFusedResultUrl("");
    setActiveGenerationJobId(null);
    setFusionError(null);
    setErrorNotification(null);
    setIsGenerating(false);
    setIsSimulationJob(false);
    setSimulationNotice(null);
    setIncludePetInscription(false);
    setPetInscriptionName("");
    setPetInscriptionColor(DEFAULT_PET_INSCRIPTION_COLOR);
    setDedicationNote("");
    setCropPosition(DEFAULT_PORTRAIT_CROP);
    setArtworkDimensions(null);
    setGeneratedVariants([]);
    setActiveCreationId(null);
    try {
      sessionStorage.removeItem("apolena_studio_state");
      if (
        typeof window !== "undefined" &&
        (window.location.search.includes("step=") ||
          window.location.search.includes("job=") ||
          window.location.search.includes("editCartItem="))
      ) {
        window.history.replaceState({}, "", window.location.pathname);
      }
    } catch {}
  }, []);

  useEffect(() => {
    const onNewProductEvent = (ev: Event) => {
      const product = (ev as CustomEvent<{ product?: string }>).detail?.product;
      if (product === "cuadros-personalizados") {
        handleReset();
      }
    };
    window.addEventListener("apolena:new-product", onNewProductEvent);
    return () =>
      window.removeEventListener("apolena:new-product", onNewProductEvent);
  }, [handleReset]);

  const activeThemeImageUrl =
    useCustomTheme && customThemeImage
      ? customThemeImage
      : getCharacterPrimaryVariantUrl(selectedCharacter);
  const activeThemeName =
    useCustomTheme && customThemeImage
      ? "Referencia Personalizada"
      : selectedCharacter.name;

  const currentUnitPrice =
    selectedPrintPreset.pricePen + (selectedFrame?.priceModifierPen || 0);
  const discountResolution = resolveBestDiscountOrder(
    [
      {
        unitPriceWithPromo: currentUnitPrice,
        quantity: 1,
        catalogDiscountUnitPen: selectedPrintPreset?.isPromoApplied
          ? selectedPrintPreset.promoDiscountPen || 0
          : 0,
        allowCouponStacking: selectedPrintPreset?.isPromoApplied
          ? Boolean(selectedPrintPreset.allowCouponStacking)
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

  const handleProceedToCheckout = () => {
    const finalArtUrl = fusedResultUrl || selectedCharacter.fusionSampleUrl;
    const hasInscription =
      includePetInscription && Boolean(petInscriptionName.trim());
    const draft = {
      product_id: wallArtProductId,
      generation_job_id: activeGenerationJobId,
      selected_variant_id: selectedVariantId || "variant-1",
      pet_photo_url: petImage,
      generated_art_url: finalArtUrl,
      unit_price: currentUnitPrice,
      customizations: {
        product_type: "cuadros_personalizados",
        orientation: artworkOrientation,
        source_dimensions: artworkDimensions,
        crop_position: {
          x: Number(cropPosition.x.toFixed(4)),
          y: Number(cropPosition.y.toFixed(4)),
        },
        theme_id: useCustomTheme ? "custom" : selectedCharacter.id,
        theme_name: activeThemeName,
        size_id: selectedPrintPreset.id,
        size_label: `${orientedPrint.cmDimensions} (${orientedPrint.inchDimensions})`,
        cm_dimensions: orientedPrint.cmDimensions,
        dpi: selectedPrintPreset.dpi,
        finish_mode: "full-bleed",
        finish_label: "Lienzo Completo (Full Screen)",
        frame_id: selectedFrame?.id || "canvas-bastidor",
        frame_name:
          selectedFrame?.name || "Foto Lienzo - Estilo 3D (Bastidor)",
        frame_price_pen: selectedFrame?.priceModifierPen || 0,
        catalog_discount_label: selectedPrintPreset.isPromoApplied
          ? selectedPrintPreset.promoCampaignLabel ||
            selectedPrintPreset.promoBadgeLabel ||
            null
          : null,
        catalog_discount_pen: selectedPrintPreset.isPromoApplied
          ? selectedPrintPreset.promoDiscountPen || 0
          : 0,
        original_size_price_pen:
          selectedPrintPreset.originalPricePen ?? selectedPrintPreset.pricePen,
        allow_coupon_stacking: selectedPrintPreset.isPromoApplied
          ? Boolean(selectedPrintPreset.allowCouponStacking)
          : true,
        pet_count: secondPetImage ? 2 : 1,
        selected_variant_id: selectedVariantId || "variant-1",
        notes: customPrompt.trim() || null,
        dedication_note: dedicationNote.trim() || null,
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
    try {
      sessionStorage.setItem(
        "apolena_studio_state",
        JSON.stringify({
          petImage,
          secondPetImage,
          petSpecies,
          selectedCharacter,
          useCustomTheme,
          customThemeImage,
          fusedResultUrl: finalArtUrl,
          generatedVariants,
          selectedVariantId,
          activeGenerationJobId,
          modelUsedLabel,
          isSimulationJob,
          simulationNotice,
          selectedPrintPreset,
          selectedFrame,
          includePetInscription,
          petInscriptionName,
          petInscriptionColor,
          dedicationNote,
          cropPosition,
        }),
      );
    } catch {}

    trackBeginCheckout({
      value: currentUnitPrice,
      characterId: selectedCharacter.id,
      characterName: activeThemeName,
      sizeLabel: selectedPrintPreset.cmDimensions,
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
        imageUrl: finalArtUrl,
        title: `Retrato · ${activeThemeName}`,
        subtitle: `${selectedPrintPreset.cmDimensions} · ${selectedFrame?.name || "Canvas 3D"}`,
        pricePen: finalPriceWithCoupon,
        petName: hasInscription ? petInscriptionName.trim() : null,
      });
    }
  };

  const handleOrderButtonClick = () => {
    handleProceedToCheckout();
  };

  return (
    <div className="min-h-screen flex flex-col bg-cream-50 text-stone-900">
      {/* Notificación flotante de error cuando se sube una imagen incorrecta (#90) */}
      {errorNotification && (
        <div
          role="alert"
          aria-live="assertive"
          className="fixed top-20 right-4 sm:top-24 sm:right-6 z-50 w-[calc(100vw-2rem)] max-w-sm rounded-2xl bg-white border border-red-200 shadow-2xl p-4 sm:p-5 flex items-start gap-3.5 animate-in fade-in slide-in-from-top-3 duration-200"
        >
          <div className="w-7 h-7 rounded-full bg-red-500 text-white flex items-center justify-center shrink-0 mt-0.5 shadow-xs">
            <X className="w-4 h-4 stroke-[2.75]" />
          </div>
          <div className="flex-1 min-w-0 pr-1">
            <h4 className="text-sm font-bold text-stone-900 leading-snug">
              {errorNotification.title}
            </h4>
            <p className="text-xs text-stone-600 mt-1 leading-relaxed">
              {errorNotification.description}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setErrorNotification(null)}
            aria-label="Cerrar notificación"
            className="p-1 rounded-lg text-stone-400 hover:text-stone-700 hover:bg-stone-100 transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* App Header (oculto en mobile durante Paso 3 para maximizar visibilidad del resultado) */}
      <div className={step === 3 && !isGenerating ? "hidden lg:block" : ""}>
        <Header
          currentStep={step}
          onReset={handleReset}
          selectedProvider={selectedProvider}
          hasActiveKey={isProviderConfigured(selectedProvider)}
        />
        {!isGenerating && <StudioFormatBar active="cuadros-personalizados" />}
      </div>

      {/* Barra mínima móvil en Paso 3: solo botón Volver */}
      {step === 3 && !isGenerating && (
        <div className="lg:hidden px-3 pt-2.5 pb-1 flex items-center">
          <button
            type="button"
            onClick={() => {
              if (editingCartItemId) {
                router.back();
              } else {
                setStep(1);
                window.scrollTo({ top: 0, behavior: "smooth" });
              }
            }}
            aria-label="Volver"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white hover:bg-cream-100 border border-[#E8DEC8] text-xs font-bold text-[#174B3D] shadow-2xs active:scale-95 transition-all cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-[#94713F]" />
            <span>Volver</span>
          </button>
        </div>
      )}

      {/* Main Container */}
      <main
        className={`flex-1 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 w-full ${
          step === 3 ? "pt-1.5 pb-3 lg:py-8" : "py-8 sm:py-12"
        }`}
      >
        {/* Barra Genérica Persistente de Creaciones Guardadas (navega entre productos sin regenerar) */}
        {!isGenerating && (
          <SavedCreationsBar
            currentProduct="cuadros_personalizados"
            activeJobId={activeGenerationJobId}
            isActiveInStage={step === 3}
            creations={savedCreations}
            onSelectCreation={(item) => applySavedCreationToStudio(item, true)}
            onRemoveCreation={(removedId, remaining) => {
              setSavedCreations(remaining);
              if (activeGenerationJobId === removedId) {
                const nextStyle = remaining.find(
                  (c) =>
                    !isPencilPortraitTemplate(c.characterId) &&
                    !isDuoCharacterId(c.characterId) &&
                    !isFotolienzoCreation(c),
                );
                if (nextStyle) {
                  applySavedCreationToStudio(nextStyle, true);
                } else {
                  handleReset();
                }
              }
            }}
            onNewCreation={handleReset}
            newLabel="Nuevo retrato"
          />
        )}
        {/* ========================================================================= */}
        {/* PANTALLA DE REVELADO / CARGA (MINIMALIST STUDIO LIGHT VIEW) */}
        {/* ========================================================================= */}
        {isGenerating && (
          <div className="py-16 text-center space-y-8 max-w-xl mx-auto animate-in fade-in duration-300">
            <div className="flex items-center justify-center gap-4">
              {petImage && (
                <div className="w-24 h-24 sm:w-32 sm:h-32 rounded-2xl overflow-hidden border border-cream-200 bg-white p-1.5 shadow-soft">
                  <img
                    src={petImage}
                    alt="Mascota 1"
                    className="w-full h-full object-cover rounded-xl"
                  />
                </div>
              )}
              {secondPetImage && (
                <>
                  <Plus className="w-4 h-4 text-stone-400" />
                  <div className="w-24 h-24 sm:w-32 sm:h-32 rounded-2xl overflow-hidden border border-cream-200 bg-white p-1.5 shadow-soft">
                    <img
                      src={secondPetImage}
                      alt="Mascota 2"
                      className="w-full h-full object-cover rounded-xl"
                    />
                  </div>
                </>
              )}
              <Plus className="w-4 h-4 text-stone-400" />
              <div className="w-24 h-24 sm:w-32 sm:h-32 rounded-2xl overflow-hidden border border-cream-200 bg-white p-1.5 shadow-soft">
                <img
                  src={activeThemeImageUrl}
                  alt={activeThemeName}
                  className="w-full h-full object-cover rounded-xl"
                />
              </div>
            </div>

            <div className="bg-white border border-cream-200 rounded-3xl p-8 shadow-soft space-y-4">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-cream-100 text-stone-700 text-xs font-medium">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-terracotta-500" />
                <span>
                  Apolena Studio · Revelando tu vista previa (~15 seg)
                </span>
              </div>
              <h2 className="font-serif text-2xl font-semibold text-stone-900">
                Revelando tu Retrato Personalizado
              </h2>
              <p className="text-xs sm:text-sm text-stone-500">
                {generationStepMessage ||
                  "Integrando fisonomía, pelaje, vestuario e iluminación de estudio..."}
              </p>

              {/* Minimalist Progress Bar */}
              <div className="w-full h-2 rounded-full bg-cream-100 overflow-hidden">
                <div
                  className="h-full rounded-full bg-terracotta-500 transition-all duration-300"
                  style={{ width: `${Math.max(generationProgress, 10)}%` }}
                />
              </div>
              <p className="font-mono text-stone-500 text-xs">
                {generationProgress}%
              </p>
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* PASO 1: ELEGIR PERSONAJE / VESTUARIO Y ESCENARIO (#73) */}
        {/* ========================================================================= */}
        {!isGenerating && step === 1 && (
          <div className="space-y-4 pb-28 animate-in fade-in duration-300">
            {/* SECTION A: SELECT COLLECTION THEME (Encabezado compacto above-the-fold) */}
            <div className="space-y-3.5">
              <div className="text-center space-y-1 max-w-2xl mx-auto">
                <div className="inline-flex flex-wrap items-center justify-center gap-2">
                  <h1 className="font-serif text-2xl sm:text-3xl font-bold text-stone-900 leading-tight">
                    Cuadros personalizados de mascotas
                  </h1>
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-cream-100 border border-cream-200 text-stone-600 text-[11px] font-semibold">
                    <Sparkles className="w-3 h-3 text-terracotta-500" />
                    <span>Paso 1 de 3</span>
                  </span>
                </div>
                <p className="text-xs text-stone-500">
                  {petImage
                    ? "Tu foto ya está lista: toca «Generar» en cualquier obra para ver tu vista previa en ~15 seg."
                    : "Sube tu foto una sola vez arriba o elige tu estilo favorito para comenzar gratis."}
                </p>
              </div>

              <div className="max-w-3xl mx-auto">
                <SessionPhotoQuickBar
                  photoDataUrl={petImage}
                  onPhotoUploaded={(dataUrl) => {
                    setPetImage(dataUrl);
                    sessionPhotoValidatedRef.current = false;
                    setErrorNotification(null);
                    setFusionError(null);
                  }}
                  onPhotoCleared={() => {
                    setPetImage(null);
                    sessionPhotoValidatedRef.current = false;
                  }}
                  primaryActionLabel={
                    hasSelectedCharacter
                      ? `Generar ${selectedCharacter.name}`
                      : undefined
                  }
                  onPrimaryAction={
                    hasSelectedCharacter
                      ? () => {
                          void handleStartFusion(selectedCharacter);
                        }
                      : undefined
                  }
                  readyTitle="¡Tu foto ya está cargada!"
                  readySubtitle="Toca «Generar» en cualquier estilo para revelar tu retrato al instante sin volver a subirla."
                />
              </div>

              {/* Barra de Filtros por Categoría (Todos | Tendencias | Navidad | Culturas | Personajes | Realeza | Profesiones) */}
              {catalogCharacters.length > 0 && (() => {
                const getCharCat = (c: FamousCharacter) =>
                  inferCharacterCategory({
                    category: c.category,
                    slug: c.id,
                    name: c.name,
                    universe: c.universe,
                  });

                const trendingIds = new Set<string>();
                const trendingList: FamousCharacter[] = [];
                for (const c of catalogCharacters) {
                  if (getCharCat(c) === "Tendencias" && !trendingIds.has(c.id)) {
                    trendingIds.add(c.id);
                    trendingList.push(c);
                  }
                }
                for (const c of catalogCharacters) {
                  if (trendingList.length >= 8) break;
                  if (!trendingIds.has(c.id)) {
                    trendingIds.add(c.id);
                    trendingList.push(c);
                  }
                }

                const categoryCounts: Record<string, number> = {
                  Todos: catalogCharacters.length,
                  Tendencias: trendingList.length,
                };
                for (const c of catalogCharacters) {
                  const cat = getCharCat(c);
                  categoryCounts[cat] = (categoryCounts[cat] || 0) + 1;
                }

                const allFilterTabs = buildCharacterFilterTabs(
                  resolveCatalogCategories(
                    catalogCategories,
                    catalogCharacters,
                  ),
                );
                const visibleTabs = allFilterTabs.filter(
                  (tab) =>
                    tab === "Todos" ||
                    tab === "Tendencias" ||
                    (categoryCounts[tab] || 0) > 0,
                );
                if (ENABLE_HOLIDAY_THEME) {
                  const holidayIdx = visibleTabs.findIndex(
                    (t) => t.toLowerCase() === "navidad",
                  );
                  if (holidayIdx > 1) {
                    const [holidayTab] = visibleTabs.splice(holidayIdx, 1);
                    visibleTabs.splice(1, 0, holidayTab);
                  }
                }

                return (
                  <HorizontalScrollStrip
                    role="tablist"
                    ariaLabel="Categorías de estilos personalizados"
                    wrapOnDesktop
                    fadeFromClass="from-[#FFFBF2]"
                  >
                    {visibleTabs.map((tab) => {
                      const isActive = selectedCategory === tab;
                      const isHolidayTab =
                        ENABLE_HOLIDAY_THEME &&
                        tab.toLowerCase() === "navidad";
                      const count = categoryCounts[tab] || 0;
                      return (
                        <button
                          key={tab}
                          type="button"
                          role="tab"
                          aria-selected={isActive}
                          onClick={() => setSelectedCategory(tab)}
                          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs sm:text-[13px] font-bold whitespace-nowrap shrink-0 transition-all cursor-pointer border active:scale-95 ${
                            isActive
                              ? isHolidayTab
                                ? "bg-[#9B1C24] text-white border-[#9B1C24] shadow-sm"
                                : "bg-[#174B3D] text-white border-[#174B3D] shadow-sm"
                              : isHolidayTab
                                ? "bg-[#9B1C24]/8 text-[#9B1C24] border-[#9B1C24]/30 hover:bg-[#9B1C24]/15"
                                : "bg-white text-stone-700 border-[#E8DEC8] hover:border-[#174B3D]/45 hover:text-[#174B3D]"
                          }`}
                        >
                          {isHolidayTab && (
                            <Gift
                              className={`w-3.5 h-3.5 shrink-0 ${
                                isActive ? "text-[#f0d59c]" : "text-[#9B1C24]"
                              }`}
                            />
                          )}
                          <span>{tab}</span>
                          <span
                            className={`px-1.5 py-0.5 rounded-full text-[10px] font-extrabold leading-none ${
                              isActive
                                ? "bg-white/20 text-white"
                                : isHolidayTab
                                  ? "bg-[#9B1C24]/15 text-[#9B1C24]"
                                  : "bg-[#FAF0E4] text-stone-600"
                            }`}
                          >
                            {count}
                          </span>
                        </button>
                      );
                    })}
                  </HorizontalScrollStrip>
                );
              })()}

              {/* Colección de Estilos en formato cuadrado 1:1 (4 cols desktop · 3 tablet · 2 mobile) */}
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-x-4 gap-y-6 sm:gap-x-5 sm:gap-y-7 pt-2">
                {catalogCharacters.length === 0
                  ? Array.from({ length: 8 }).map((_, idx) => (
                      <div
                        key={`studio-char-skeleton-${idx}`}
                        aria-hidden="true"
                        className="space-y-2.5"
                      >
                        <div className="relative aspect-square w-full bg-[#EFE6D5] rounded-2xl animate-pulse" />
                        <div className="space-y-1.5 px-0.5">
                          <div className="h-4 w-3/4 rounded-full bg-[#EFE6D5]" />
                          <div className="h-3 w-1/2 rounded-full bg-[#EFE6D5]/70" />
                        </div>
                      </div>
                    ))
                  : (() => {
                      const getCharCat = (c: FamousCharacter) =>
                        inferCharacterCategory({
                          category: c.category,
                          slug: c.id,
                          name: c.name,
                          universe: c.universe,
                        });
                      if (selectedCategory === "Todos") {
                        return catalogCharacters;
                      }
                      if (selectedCategory === "Tendencias") {
                        const seen = new Set<string>();
                        const list: FamousCharacter[] = [];
                        for (const c of catalogCharacters) {
                          if (getCharCat(c) === "Tendencias" && !seen.has(c.id)) {
                            seen.add(c.id);
                            list.push(c);
                          }
                        }
                        for (const c of catalogCharacters) {
                          if (list.length >= 8) break;
                          if (!seen.has(c.id)) {
                            seen.add(c.id);
                            list.push(c);
                          }
                        }
                        return list;
                      }
                      return catalogCharacters.filter(
                        (c) => getCharCat(c) === selectedCategory,
                      );
                    })().map((char, idx) => {
                      const isSelected =
                        hasSelectedCharacter &&
                        !useCustomTheme &&
                        selectedCharacter.id === char.id;
                      const isTopPopular =
                        idx < 3 && selectedCategory === "Todos";
                      const {
                        primaryImage: cardPrimaryImage,
                        extraVariantImages,
                      } = resolveHomeCarouselVariantGallery(char);
                      const extraGalleryCount = extraVariantImages.length;
                      const manualSlideIdx =
                        char.id in step1SlideIndexByChar
                          ? step1SlideIndexByChar[char.id]
                          : null;

                      const handleSelectAndCycleCard = () => {
                        setSelectedCharacter(char);
                        setHasSelectedCharacter(true);
                        setUseCustomTheme(false);
                        setErrorNotification(null);
                        setFusionError(null);
                        if (extraGalleryCount > 0) {
                          const totalSlides = extraGalleryCount + 1;
                          setStep1SlideIndexByChar((prev) => {
                            const current = prev[char.id] ?? 0;
                            return {
                              ...prev,
                              [char.id]: (current + 1) % totalSlides,
                            };
                          });
                        }
                      };

                      return (
                        <div
                          key={char.id}
                          role="button"
                          tabIndex={0}
                          onClick={handleSelectAndCycleCard}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              handleSelectAndCycleCard();
                            }
                          }}
                          aria-label={`Elegir estilo ${char.name}`}
                          onMouseEnter={() => {
                            if (extraGalleryCount > 0) {
                              setHoveredStep1CharId(char.id);
                            }
                          }}
                          onMouseLeave={() => {
                            setHoveredStep1CharId((prev) =>
                              prev === char.id ? null : prev,
                            );
                          }}
                          className="group relative block w-full cursor-pointer focus:outline-none"
                        >
                          {/* Miniatura Enmarcada de Galería 4:5 */}
                          <GalleryFrameThumbnail
                            isSelected={isSelected}
                            topLeftSlot={
                              isTopPopular ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#174B3D] text-[#f4dcab] border border-[#e6c88e]/70 text-[10px] font-bold tracking-wide shadow-sm">
                                  <Flame className="w-3 h-3 text-[#f0d59c] shrink-0" />
                                  <span>Más pedido</span>
                                </span>
                              ) : undefined
                            }
                            topRightSlot={
                              isSelected ? <GalleryCardSelectedBadge /> : undefined
                            }
                            bottomRightSlot={
                              extraGalleryCount > 0 ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-black/75 text-white text-[10.5px] font-bold backdrop-blur-xs tabular-nums">
                                  <span>
                                    {manualSlideIdx !== null
                                      ? `${manualSlideIdx + 1}/${extraGalleryCount + 1}`
                                      : `${extraGalleryCount + 1} fotos`}
                                  </span>
                                </span>
                              ) : undefined
                            }
                          >
                            <NextImage
                              src={cardPrimaryImage}
                              alt={`Cuadro canvas personalizado estilo ${char.name}`}
                              fill
                              quality={84}
                              priority={idx < 8}
                              loading={idx < 8 ? "eager" : "lazy"}
                              unoptimized={cardPrimaryImage.startsWith(
                                "data:",
                              )}
                              sizes="(min-width: 1024px) 300px, (min-width: 768px) 32vw, 46vw"
                              className="object-cover object-top transition-transform duration-500 ease-out group-hover:scale-[1.03]"
                            />

                            {extraGalleryCount > 0 && (
                              <CharacterHoverGalleryOverlay
                                lifestylePreviewUrl={null}
                                variantPreviewUrls={extraVariantImages}
                                showcaseImages={null}
                                altPrefix={char.name}
                                isHovered={hoveredStep1CharId === char.id}
                                forcedSlideIndex={manualSlideIdx}
                                isSelected={isSelected}
                                includeBaseInHoverCycle={true}
                              />
                            )}
                          </GalleryFrameThumbnail>

                          {/* Pie limpio: Título + Categoría + Acción Directa (1-clic cuando ya hay foto) */}
                          <div className="mt-2.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 px-0.5">
                            <div className="min-w-0 flex-1 text-left">
                              <p className="font-serif font-bold text-sm sm:text-base text-[#174B3D] group-hover:text-[#9B1C24] transition-colors truncate leading-snug">
                                {char.name}
                              </p>
                              <p className="text-[11px] sm:text-xs text-stone-500 truncate mt-0.5">
                                {inferCharacterCategory({
                                  category: char.category,
                                  slug: char.id,
                                  name: char.name,
                                  universe: char.universe,
                                })}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedCharacter(char);
                                setHasSelectedCharacter(true);
                                setUseCustomTheme(false);
                                setErrorNotification(null);
                                setFusionError(null);
                                if (petImage) {
                                  void handleStartFusion(char);
                                } else {
                                  setStep(2);
                                  window.scrollTo({ top: 0, behavior: "smooth" });
                                }
                              }}
                              className={`w-full sm:w-auto inline-flex items-center justify-center gap-1 px-3 py-2 sm:py-1.5 rounded-full text-xs font-bold shrink-0 border transition-all cursor-pointer active:scale-95 ${
                                isSelected || petImage
                                  ? "bg-[#174B3D] hover:bg-[#0E2F26] text-white border-[#174B3D]"
                                  : "bg-white group-hover:bg-[#174B3D] text-[#174B3D] group-hover:text-white border-[#D9C7AE] group-hover:border-[#174B3D]"
                              }`}
                            >
                              {petImage ? (
                                <>
                                  <Sparkles className="w-3 h-3 text-[#f0d59c] shrink-0" />
                                  <span>Generar</span>
                                </>
                              ) : (
                                <>
                                  <span>{isSelected ? "Elegido" : "Elegir"}</span>
                                  <ArrowRight
                                    className={`w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0 ${
                                      isSelected
                                        ? "text-[#f0d59c]"
                                        : "text-[#c6a26c] group-hover:text-[#f0d59c]"
                                    }`}
                                  />
                                </>
                              )}
                            </button>
                          </div>
                        </div>
                      );
                    })}
              </div>
            </div>

            {/* Barra Inferior Fija Superpuesta: Personaje Elegido + Continuar a Subir Foto */}
            <div className="fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-md border-t border-cream-200 px-4 pt-3 pb-[max(0.85rem,env(safe-area-inset-bottom))] shadow-[0_-10px_30px_rgba(0,0,0,0.08)]">
              <div className="max-w-4xl mx-auto flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  {hasSelectedCharacter || useCustomTheme ? (
                    <>
                      <img
                        src={activeThemeImageUrl}
                        alt={activeThemeName}
                        className="w-11 h-11 rounded-xl object-cover object-top border border-[#174B3D]/30 shadow-xs shrink-0"
                      />
                      <div className="min-w-0">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-stone-500 block leading-tight">
                          Estilo elegido
                        </span>
                        <span className="font-serif text-sm sm:text-base font-bold text-[#174B3D] block truncate leading-tight">
                          {activeThemeName}
                        </span>
                      </div>
                    </>
                  ) : (
                    <div className="min-w-0">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-stone-500 block leading-tight">
                        Paso 1 de 3
                      </span>
                      <span className="text-xs sm:text-sm font-semibold text-stone-700 block truncate leading-tight">
                        Elige un personaje
                      </span>
                    </div>
                  )}
                </div>

                <button
                  ref={continueToUploadBtnRef}
                  type="button"
                  onClick={() => {
                    if (!hasSelectedCharacter && !useCustomTheme) {
                      triggerErrorNotification(
                        "Selecciona un personaje",
                        "Es necesario elegir un personaje del catálogo para continuar al siguiente paso.",
                      );
                      return;
                    }
                    setErrorNotification(null);
                    if (petImage) {
                      void handleStartFusion();
                    } else {
                      setStep(2);
                      window.scrollTo({ top: 0, behavior: "smooth" });
                    }
                  }}
                  disabled={!useCustomTheme && catalogCharacters.length === 0}
                  className="shrink-0 py-3 sm:py-3.5 px-5 sm:px-7 rounded-full bg-[#174B3D] hover:bg-[#134034] disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 shadow-card transition-all focus:outline-none focus:ring-4 focus:ring-emerald-700/30 cursor-pointer"
                >
                  {petImage ? (
                    <>
                      <Sparkles className="w-4 h-4 text-[#f0d59c] shrink-0" />
                      <span>Generar vista previa ahora</span>
                    </>
                  ) : (
                    <>
                      <span>Continuar a subir foto</span>
                      <ArrowRight className="w-4 h-4 text-[#c6a26c] shrink-0" />
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* PASO 2: SUBIR FOTO DE TU MASCOTA Y GENERAR RETRATO */}
        {/* ========================================================================= */}
        {!isGenerating && step === 2 && (
          <div className="space-y-4 sm:space-y-6 max-w-5xl mx-auto animate-in fade-in duration-300">
            {/* Barra superior limpia */}
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white border border-cream-200 text-stone-700 hover:text-stone-900 text-xs font-semibold hover:border-stone-300 transition-colors shadow-2xs cursor-pointer shrink-0"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Volver</span>
              </button>

              <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-cream-100 border border-cream-200 text-stone-700 text-xs font-semibold min-w-0">
                <Camera className="w-3.5 h-3.5 text-[#94713F] shrink-0" />
                <span className="truncate">
                  Paso 2 de 3 · {activeThemeName}
                </span>
              </div>
            </div>

            {/* Título directo + pills de cero fricción (estilo Frame & Tail) */}
            <div className="text-center space-y-2 max-w-xl mx-auto">
              <h2 className="font-serif text-2xl sm:text-4xl font-bold text-[#174B3D] tracking-tight">
                {(() => {
                  const sMode = resolveTemplateMeta(selectedCharacter).subjectMode;
                  if (sMode === "adaptive") return "Sube tu foto favorita";
                  if (sMode === "owner_pet") return "Sube una foto contigo y tu mascota";
                  if (sMode === "couple_pet") return "Sube la foto de pareja con tu mascota";
                  return "Sube la foto de tu mascota";
                })()}
              </h2>
              <p className="text-stone-600 text-xs sm:text-sm">
                {resolveTemplateMeta(selectedCharacter).subjectMode === "adaptive"
                  ? "Funciona con 1 mascota, varias mascotas o tú junto a tu mascota. Usa una foto nítida."
                  : "Usa una foto nítida donde se vean bien las facciones."}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2 pt-0.5 text-[11px] font-semibold text-[#174B3D]">
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200/80">
                  <Check className="w-3 h-3 text-emerald-700" />
                  Vista previa gratis
                </span>
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-cream-100 border border-cream-200">
                  <Check className="w-3 h-3 text-[#94713F]" />
                  Sin registro
                </span>
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-cream-100 border border-cream-200">
                  <Sparkles className="w-3 h-3 text-[#94713F]" />
                  Listo en ~15 seg
                </span>
              </div>
            </div>

            {/* Grid 2 Columnas: Izquierda (Foto) · Derecha (Estilo elegido + CTA directo) */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 items-start">
              {/* Columna Izquierda: Dropzone / Vista previa limpia */}
              <div className="lg:col-span-6 bg-white border border-cream-200 rounded-3xl p-4 sm:p-5 shadow-soft flex flex-col gap-3">
                <input
                  ref={fileInput1Ref}
                  type="file"
                  accept="image/*"
                  disabled={isValidatingPetPhoto}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = "";
                    if (file) readAndCompressImage(file, setPetImage);
                  }}
                  className="hidden"
                />

                {!petImage || isValidatingPetPhoto ? (
                  <div
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      if (!isValidatingPetPhoto && e.dataTransfer.files?.[0]) {
                        readAndCompressImage(
                          e.dataTransfer.files[0],
                          setPetImage,
                        );
                      }
                    }}
                    onClick={() => {
                      if (!isValidatingPetPhoto) fileInput1Ref.current?.click();
                    }}
                    className={`relative w-full min-h-[240px] sm:min-h-[290px] max-h-[350px] rounded-2xl border-2 border-dashed border-cream-300 bg-cream-50/70 flex flex-col items-center justify-center p-6 text-center transition-all group ${
                      isValidatingPetPhoto
                        ? "cursor-wait"
                        : "hover:border-[#174B3D] hover:bg-[#174B3D]/[0.03] cursor-pointer"
                    }`}
                  >
                    {isValidatingPetPhoto ? (
                      <>
                        <div className="w-16 h-16 rounded-2xl bg-[#174B3D]/10 text-[#174B3D] flex items-center justify-center mb-3">
                          <Loader2 className="w-8 h-8 animate-spin" />
                        </div>
                        <p className="font-serif text-lg sm:text-xl font-bold text-[#174B3D] mb-1">
                          Subiendo y validando fotografía...
                        </p>
                        <p className="text-xs text-stone-500 max-w-xs">
                          Verificando nitidez y rostro de tu mascota para lograr
                          el mejor resultado.
                        </p>
                      </>
                    ) : (
                      <>
                        <div className="w-12 h-12 rounded-full bg-white border border-cream-200 flex items-center justify-center text-[#174B3D] mb-3 shadow-soft transition-transform group-hover:scale-105">
                          <Upload className="w-5 h-5" />
                        </div>
                        <p className="text-sm sm:text-base font-bold text-stone-900 mb-1">
                          Elegir foto desde tu galería
                        </p>
                        <p className="text-xs text-stone-500">
                          JPG, PNG o WEBP
                        </p>
                        <button
                          type="button"
                          onClick={async (e) => {
                            e.stopPropagation();
                            if (isValidatingPetPhoto) return;
                            try {
                              const res = await fetch("/samples/dog-sample.jpg");
                              const blob = await res.blob();
                              const sampleFile = new File(
                                [blob],
                                "mascota-ejemplo.jpg",
                                { type: blob.type || "image/jpeg" },
                              );
                              readAndCompressImage(sampleFile, setPetImage);
                            } catch {}
                          }}
                          className="mt-3 text-xs font-semibold text-[#174B3D] hover:underline underline-offset-4 cursor-pointer"
                        >
                          ¿Sin foto a la mano? Probar con foto de ejemplo
                        </button>
                        {fusionError && (
                          <div className="mt-3 max-w-sm rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium leading-relaxed text-red-700">
                            {fusionError}
                          </div>
                        )}
                      </>
                    )}
                  </div>
                ) : (
                  <div className="relative w-full min-h-[240px] sm:min-h-[290px] max-h-[350px] rounded-2xl overflow-hidden border border-cream-200 bg-[#f8f6f0] flex items-center justify-center">
                    <img
                      src={petImage}
                      alt="Tu Mascota"
                      className="w-full h-full object-contain object-center"
                    />
                    <span className="absolute top-3 left-3 inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#174B3D]/90 text-white text-[10.5px] font-bold shadow-xs backdrop-blur-xs">
                      <CheckCircle2 className="w-3 h-3 text-[#f0d59c]" />
                      <span>Foto lista</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        if (!isValidatingPetPhoto) fileInput1Ref.current?.click();
                      }}
                      disabled={isValidatingPetPhoto}
                      className="absolute bottom-3 right-3 px-3.5 py-2 rounded-full bg-white/95 backdrop-blur-xs border border-cream-200 text-stone-800 hover:text-[#174B3D] text-xs font-bold flex items-center gap-1.5 shadow-card transition-colors z-10 cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5 text-[#94713F]" />
                      <span>Cambiar foto</span>
                    </button>
                  </div>
                )}

                {/* Fotos adicionales opcionales (colapsadas por defecto) */}
                {!secondPetImage && (
                  <div className="space-y-2">
                    {!showExtraPetPhotos && extraPetImages.length === 0 ? (
                      <button
                        type="button"
                        onClick={() => setShowExtraPetPhotos(true)}
                        className="w-full py-2.5 px-3.5 rounded-xl border border-dashed border-cream-300 hover:border-[#174B3D] bg-cream-50/70 hover:bg-[#174B3D]/5 text-[#174B3D] text-xs font-semibold flex items-center justify-between gap-2 transition-colors cursor-pointer"
                      >
                        <span className="inline-flex items-center gap-1.5">
                          <Plus className="w-3.5 h-3.5 shrink-0" />
                          <span>Agregar más ángulos (opcional)</span>
                        </span>
                        <ChevronDown className="w-4 h-4 shrink-0 text-stone-400" />
                      </button>
                    ) : (
                      <>
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="font-bold text-[#174B3D]">
                            Ángulos extra (opcional ·{" "}
                            {(petImage ? 1 : 0) + extraPetImages.length}/3)
                          </span>
                          {extraPetImages.length === 0 && (
                            <button
                              type="button"
                              onClick={() => setShowExtraPetPhotos(false)}
                              className="text-stone-500 hover:text-stone-800 font-semibold cursor-pointer"
                            >
                              Ocultar
                            </button>
                          )}
                        </div>

                        <div className="grid grid-cols-2 gap-2.5">
                          {[0, 1].map((slotIdx) => {
                            const imgUrl = extraPetImages[slotIdx];
                            if (imgUrl) {
                              return (
                                <div
                                  key={`extra-pet-${slotIdx}`}
                                  className="relative h-24 rounded-xl overflow-hidden border border-emerald-200 bg-cream-50 group"
                                >
                                  <img
                                    src={imgUrl}
                                    alt={`Ángulo adicional ${slotIdx + 2} de tu mascota`}
                                    className="w-full h-full object-cover"
                                  />
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setExtraPetImages((prev) =>
                                        prev.filter((_, i) => i !== slotIdx),
                                      )
                                    }
                                    aria-label={`Quitar foto adicional ${slotIdx + 2}`}
                                    className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-stone-900/80 hover:bg-red-600 text-white flex items-center justify-center transition-colors cursor-pointer"
                                  >
                                    <X className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              );
                            }

                            return (
                              <button
                                key={`extra-pet-empty-${slotIdx}`}
                                type="button"
                                disabled={isValidatingPetPhoto}
                                onClick={() =>
                                  !petImage
                                    ? fileInput1Ref.current?.click()
                                    : extraPetInputRef.current?.click()
                                }
                                className="h-24 rounded-xl border-2 border-dashed border-cream-300 hover:border-[#174B3D] bg-cream-50/70 hover:bg-[#174B3D]/5 disabled:opacity-50 flex flex-col items-center justify-center gap-1 text-center px-2 transition-colors cursor-pointer"
                              >
                                <Plus className="w-4 h-4 text-[#174B3D]" />
                                <span className="text-[11px] font-semibold text-stone-700">
                                  + Otro ángulo
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </>
                    )}

                    <input
                      ref={extraPetInputRef}
                      type="file"
                      accept="image/*"
                      disabled={isValidatingPetPhoto}
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        e.target.value = "";
                        if (file) {
                          readAndCompressImage(file, (compressedUrl) => {
                            if (!petImage) {
                              setPetImage(compressedUrl);
                            } else {
                              setExtraPetImages((prev) =>
                                [...prev, compressedUrl].slice(0, 2),
                              );
                            }
                          });
                        }
                      }}
                      className="hidden"
                    />
                  </div>
                )}
              </div>

              {/* Columna Derecha: Resumen del estilo + CTA principal directo + Guía contextual */}
              <div className="lg:col-span-6 bg-white border border-cream-200 rounded-3xl p-4 sm:p-6 shadow-soft flex flex-col gap-4">
                {/* Tarjeta compacta del estilo seleccionado */}
                <div className="flex items-center justify-between gap-3 p-2.5 rounded-2xl bg-[#FAF6EE] border border-cream-200">
                  <div className="flex items-center gap-3 min-w-0">
                    {getCharacterPrimaryVariantUrl(selectedCharacter) && (
                      <img
                        src={getCharacterPrimaryVariantUrl(selectedCharacter)}
                        alt={activeThemeName}
                        className="w-12 h-14 rounded-xl object-cover object-top border border-cream-200 shrink-0"
                      />
                    )}
                    <div className="min-w-0 leading-tight">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-[#94713F] block">
                        Estilo elegido
                      </span>
                      <p className="font-serif text-sm sm:text-base font-bold text-[#174B3D] truncate mt-0.5">
                        {activeThemeName}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setStep(1)}
                    className="px-3 py-1.5 rounded-full bg-white border border-cream-200 text-[11px] font-bold text-[#174B3D] hover:bg-cream-50 transition-colors shrink-0 cursor-pointer"
                  >
                    Cambiar
                  </button>
                </div>

                {/* Botón Principal Crear Retrato */}
                <div className="space-y-2">
                  <button
                    ref={createPortraitBtnRef}
                    type="button"
                    onClick={() => void handleStartFusion()}
                    disabled={!petImage || isValidatingPetPhoto}
                    className={`w-full py-4 px-6 rounded-full text-sm font-bold flex items-center justify-center gap-2.5 shadow-soft transition-all focus:outline-none focus:ring-4 focus:ring-[#174B3D]/30 ${
                      petImage && !isValidatingPetPhoto
                        ? "bg-[#174B3D] hover:bg-[#134034] text-white cursor-pointer shadow-md hover:shadow-lg active:scale-[0.99]"
                        : "bg-cream-200 text-stone-400 cursor-not-allowed"
                    }`}
                  >
                    <Sparkles className="w-4 h-4 text-[#f0d59c] shrink-0" />
                    <span>
                      {petImage
                        ? "Ver Vista Previa GRATIS"
                        : "Sube una foto para continuar"}
                    </span>
                    <ArrowRight className="w-4 h-4 text-[#c6a26c] shrink-0" />
                  </button>
                  <p className="text-[11px] text-stone-500 text-center">
                    Vista previa gratis en ~15 seg · Sin tarjeta ni registro. En
                    el siguiente paso podrás agregar su nombre, elegir marco o
                    pedir más variaciones.
                  </p>
                </div>

                {/* Pills "Funciona con" (estilo Frame & Tail) */}
                {(() => {
                  const meta = resolveTemplateMeta(selectedCharacter);
                  const matchingChips = AUDIENCE_CATEGORY_CHIPS.filter((chip) =>
                    meta.audienceTags.includes(chip.id),
                  );
                  if (matchingChips.length === 0) return null;
                  return (
                    <div className="pt-2 border-t border-cream-200 space-y-1.5">
                      <span className="text-[10px] font-extrabold uppercase tracking-[0.12em] text-stone-500 block">
                        Funciona con
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {matchingChips.map((chip) => (
                          <span
                            key={chip.id}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#FAF6EE] border border-[#E5D7C0] text-[11px] font-semibold text-stone-700"
                          >
                            <Check className="w-3 h-3 text-[#174B3D] shrink-0" />
                            <span>{chip.label}</span>
                          </span>
                        ))}
                      </div>
                    </div>
                  );
                })()}

                {/* Guía de foto ideal: visible completa antes de subir; compacta como enlace cuando la foto ya está lista */}
                {!petImage ? (
                  <div className="pt-3 border-t border-cream-200 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-stone-700">
                        Ejemplo de foto ideal
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowPhotoGuideModal(true)}
                        className="text-[11px] font-semibold text-[#174B3D] underline underline-offset-2 cursor-pointer"
                      >
                        Ampliar guía
                      </button>
                    </div>
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() => setShowPhotoGuideModal(true)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          setShowPhotoGuideModal(true);
                        }
                      }}
                      className="w-full rounded-2xl overflow-hidden border border-cream-200 hover:border-[#c6a26c] bg-cream-50 shadow-xs cursor-pointer transition-colors"
                    >
                      <img
                        src="/images/ejemplo.jpg"
                        alt="Ejemplo de foto correcta de mascota"
                        className="w-full h-auto max-h-[200px] object-contain mx-auto block"
                      />
                    </div>
                  </div>
                ) : (
                  <div className="pt-2 border-t border-cream-200 text-center">
                    <button
                      type="button"
                      onClick={() => setShowPhotoGuideModal(true)}
                      className="text-[11px] font-semibold text-stone-500 hover:text-[#174B3D] underline underline-offset-2 cursor-pointer"
                    >
                      ¿Quieres revisar tips de fotografía? Ver guía
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Tira "Mira ejemplos de este estilo" (estilo Frame & Tail · cuando existen variantes) */}
            {(() => {
              const { primaryImage, extraVariantImages } =
                resolveHomeCarouselVariantGallery(selectedCharacter);
              const galleryExamples = [primaryImage, ...extraVariantImages].filter(
                Boolean,
              );
              if (galleryExamples.length <= 1) return null;
              return (
                <div className="pt-2 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-serif text-lg sm:text-xl font-bold text-[#174B3D]">
                      Mira ejemplos reales de {activeThemeName}
                    </h3>
                    <span className="text-[11px] font-semibold text-stone-500">
                      {galleryExamples.length} resultados
                    </span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {galleryExamples.slice(0, 4).map((imgUrl, idx) => (
                      <div
                        key={`step2-example-${idx}`}
                        className="relative aspect-square rounded-2xl overflow-hidden bg-[#EFE6D5] border border-cream-200 shadow-2xs"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={imgUrl}
                          alt={`Ejemplo ${idx + 1} de ${activeThemeName}`}
                          loading="lazy"
                          className="w-full h-full object-cover object-top"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              );
            })()}
          </div>
        )}

        {/* Modal informativo: guía de la foto correcta a subir */}
        {showPhotoGuideModal && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Guía para tomar la foto correcta de tu mascota"
            className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-stone-950/80 backdrop-blur-md animate-in fade-in duration-200"
            onClick={() => setShowPhotoGuideModal(false)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="relative max-w-3xl w-full bg-white border border-cream-200 rounded-3xl overflow-hidden shadow-2xl flex flex-col max-h-[92vh] animate-in zoom-in-95 duration-150"
            >
              <div className="flex items-center justify-between px-5 py-3.5 border-b border-cream-200 bg-cream-50">
                <div>
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-[#c6a26c] block">
                    Guía y consejos
                  </span>
                  <h3 className="font-serif text-base sm:text-lg font-bold text-stone-900">
                    Cómo tomar la foto correcta de tu mascota
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setShowPhotoGuideModal(false)}
                  aria-label="Cerrar guía"
                  className="p-2 rounded-full bg-cream-100 hover:bg-cream-200 text-stone-600 hover:text-stone-900 transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-5 p-5">
                <div className="rounded-2xl overflow-hidden border border-cream-200 bg-cream-100 flex items-center justify-center">
                  <img
                    src="/images/ejemplo.jpg"
                    alt="Ejemplo de foto correcta de mascota"
                    className="w-full h-full max-h-[60vh] object-contain"
                  />
                </div>

                <div className="flex flex-col justify-between gap-5">
                  <ul className="space-y-3 text-sm text-stone-700">
                    {[
                      {
                        title: "Luz natural",
                        text: "Toma la foto cerca de una ventana o al aire libre, evita el flash y las sombras duras.",
                      },
                      {
                        title: "Rostro de frente",
                        text: "Ubica la cámara a la altura de sus ojos y que mire hacia el lente, con el rostro completo visible.",
                      },
                      {
                        title: "Sin accesorios",
                        text: "Quita collares, gorros, lentes o ropa que tapen sus rasgos; así conservamos sus facciones exactas.",
                      },
                      {
                        title: "Foto nítida",
                        text: "Mantén el celular firme y enfoca bien los ojos; evita fotos borrosas o muy lejanas.",
                      },
                    ].map((tip) => (
                      <li key={tip.title} className="flex items-start gap-2.5">
                        <span className="mt-0.5 w-5 h-5 rounded-full bg-[#174B3D] text-[#c6a26c] flex items-center justify-center flex-shrink-0">
                          <Check className="w-3 h-3 stroke-[3]" />
                        </span>
                        <span className="leading-snug">
                          <strong className="text-stone-900 font-semibold">
                            {tip.title}:
                          </strong>{" "}
                          {tip.text}
                        </span>
                      </li>
                    ))}
                  </ul>

                  <button
                    type="button"
                    onClick={() => {
                      setShowPhotoGuideModal(false);
                      fileInput1Ref.current?.click();
                    }}
                    className="w-full py-3 px-5 rounded-full bg-[#174B3D] hover:bg-[#134034] text-white text-sm font-bold flex items-center justify-center gap-2 shadow-soft transition-all focus:outline-none focus:ring-4 focus:ring-emerald-700/30"
                  >
                    <Upload className="w-4 h-4 text-[#c6a26c]" />
                    <span>Subir foto de mi mascota ahora</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Modal Lightbox para previsualizar imagen de personaje en tamaño completo */}
        {previewCharacterModal && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Previsualización de ${previewCharacterModal.name}`}
            className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-stone-950/80 backdrop-blur-md animate-in fade-in duration-200"
            onClick={() => setPreviewCharacterModal(null)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="relative max-w-2xl w-full bg-stone-900 border border-stone-800 rounded-3xl overflow-hidden shadow-2xl flex flex-col max-h-[92vh] animate-in zoom-in-95 duration-150"
            >
              {/* Barra superior con título y botón de cierre */}
              <div className="flex items-center justify-between px-5 py-3.5 border-b border-stone-800/80 bg-stone-900/90">
                <div>
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-terracotta-400 block">
                    {previewCharacterModal.universe} · {previewCharacterModal.characterTitle}
                  </span>
                  <h3 className="font-serif text-base sm:text-lg font-bold text-white">
                    {previewCharacterModal.name}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setPreviewCharacterModal(null)}
                  aria-label="Cerrar vista previa"
                  className="p-2 rounded-full bg-stone-800 hover:bg-stone-700 text-stone-300 hover:text-white transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Imagen completa en alta fidelidad sin recortes + Barra TikTok (Likes y Compartir) */}
              <div className="relative flex-1 min-h-0 bg-stone-950/80 flex items-center justify-center p-3 sm:p-5 overflow-auto">
                <img
                  src={getCharacterPrimaryVariantUrl(previewCharacterModal)}
                  alt={previewCharacterModal.name}
                  className="max-h-[62vh] sm:max-h-[68vh] w-auto max-w-full object-contain rounded-xl shadow-lg border border-stone-800"
                />
                <CharacterSocialActions
                  characterId={previewCharacterModal.id}
                  characterName={previewCharacterModal.name}
                  likes={getCharCounts(previewCharacterModal.id).likes}
                  shares={getCharCounts(previewCharacterModal.id).shares}
                  liked={isCharLiked(previewCharacterModal.id)}
                  copied={
                    copiedCharSlug === previewCharacterModal.id.toLowerCase()
                  }
                  onToggleLike={() =>
                    void toggleCharLike(previewCharacterModal.id)
                  }
                  onShare={() =>
                    void shareCharacter({
                      id: previewCharacterModal.id,
                      name: previewCharacterModal.name,
                    })
                  }
                  size="lg"
                  className="absolute bottom-4 right-4"
                />
              </div>

              {/* Barra inferior con descripción y botón para seleccionar estilo */}
              <div className="p-4 sm:p-5 border-t border-stone-800/80 bg-stone-900 flex flex-col sm:flex-row items-center justify-between gap-3">
                <p className="text-xs text-stone-300 leading-relaxed max-w-md text-center sm:text-left">
                  {previewCharacterModal.description}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCharacter(previewCharacterModal);
                    setHasSelectedCharacter(true);
                    setUseCustomTheme(false);
                    setPreviewCharacterModal(null);
                    setStep(2);
                    window.scrollTo({ top: 0, behavior: "smooth" });
                  }}
                  className="w-full sm:w-auto px-5 py-2.5 rounded-full bg-[#174B3D] hover:bg-[#134034] text-white text-xs font-semibold flex items-center justify-center gap-2 shadow-soft transition-all"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Elegir este estilo</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* PASO 3: VER EL RETRATO FINAL (MOBILE APP SHELL + DESKTOP STICKY STUDIO)   */}
        {/* ========================================================================= */}
        {!isGenerating && step === 3 && (
          <>
            {editingCartItemId && (
              <div className="max-w-5xl mx-auto mb-3 px-4 py-2.5 rounded-2xl bg-[#174B3D]/10 border border-[#174B3D]/25 flex items-center justify-between gap-3 text-xs text-[#174B3D]">
                <span className="font-semibold">
                  Editando un producto de tu carrito · Ajusta medida, marco o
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
            {/* EXPERIENCIA MOBILE-FIRST TIPO APP NATIVA (SIN SCROLL LARGO) */}
            <MobileStep3AppShell
              activeThemeName={activeThemeName}
              isDoublePet={Boolean(secondPetImage)}
              artworkUrl={fusedResultUrl || selectedCharacter.fusionSampleUrl}
              petImage={petImage}
              generatedVariants={generatedVariants}
              selectedVariantId={selectedVariantId}
              onSelectVariant={(variant) => {
                setSelectedVariantId(variant.id);
                setFusedResultUrl(variant.imageUrl);
                if (variant.providerTitle) {
                  setModelUsedLabel(variant.providerTitle);
                }
              }}
              proposalsSlot={
                <ProposalVariationBar
                  compact
                  jobId={activeGenerationJobId}
                  proposals={generatedVariants.map((v, idx) => ({
                    id: v.id || `variant-${idx + 1}`,
                    label: v.providerTitle || `Propuesta ${idx + 1}`,
                    imageUrl: v.imageUrl,
                  }))}
                  activeIndex={Math.max(
                    0,
                    generatedVariants.findIndex(
                      (v) => v.id === selectedVariantId,
                    ),
                  )}
                  onSelectProposal={(idx) => {
                    const chosen = generatedVariants[idx];
                    if (!chosen) return;
                    setSelectedVariantId(chosen.id);
                    setFusedResultUrl(chosen.imageUrl);
                    if (chosen.providerTitle) {
                      setModelUsedLabel(chosen.providerTitle);
                    }
                  }}
                  onVariationAdded={(newVar, allVars) => {
                    setGeneratedVariants(allVars);
                    setSelectedVariantId(newVar.id);
                    setFusedResultUrl(newVar.imageUrl);
                    if (newVar.providerTitle) {
                      setModelUsedLabel(newVar.providerTitle);
                    }
                    if (activeGenerationJobId) {
                      const updated = upsertSavedCreation({
                        jobId: activeGenerationJobId,
                        characterId: selectedCharacter.id,
                        characterName: selectedCharacter.name,
                        petImageUrl: petImage || "",
                        secondPetImageUrl: secondPetImage || null,
                        petSpecies: petSpecies === "cat" || petSpecies === "other" ? petSpecies : "dog",
                        fusedResultUrl: newVar.imageUrl,
                        variants: allVars,
                        selectedVariantId: newVar.id,
                        selectedPrintPresetId: selectedPrintPreset.id,
                        selectedFrameId: selectedFrame.id,
                        includePetInscription,
                        petInscriptionName,
                        dedicationNote,
                        productSlug: "cuadros-personalizados",
                        updatedAt: new Date().toISOString(),
                      });
                      setSavedCreations(updated);
                    }
                  }}
                  onSwitchStyle={() => {
                    setStep(1);
                    window.scrollTo({ top: 0, behavior: "smooth" });
                  }}
                />
              }
              viewMode={viewMode}
              onChangeViewMode={setViewMode}
              artworkDimensions={artworkDimensions}
              orientation={artworkOrientation}
              cropPosition={cropPosition}
              onChangeCropPosition={setCropPosition}
              onArtworkDimensionsChange={setArtworkDimensions}
              sliderPos={sliderPos}
              onChangeSliderPos={setSliderPos}
              currentRoomCoords={currentRoomCoords}
              catalogSizes={catalogSizes}
              selectedPrintPreset={selectedPrintPreset}
              onSelectPrintPreset={setSelectedPrintPreset}
              catalogFrames={catalogFrames}
              selectedFrame={selectedFrame}
              onSelectFrame={setSelectedFrame}
              visualFrame={getVisualFramePresentation(selectedFrame)}
              currentUnitPrice={discountResolution.effectiveSubtotal}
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
              includePetInscription={includePetInscription}
              onTogglePetInscription={setIncludePetInscription}
              petInscriptionName={petInscriptionName}
              onChangePetInscriptionName={setPetInscriptionName}
              petInscriptionColor={petInscriptionColor}
              onChangePetInscriptionColor={setPetInscriptionColor}
              dedicationNote={dedicationNote}
              onChangeDedicationNote={setDedicationNote}
              isExportingPrint={isExportingPrint}
              onDownloadSample={() => handleDownload()}
              onOpenShareModal={() => setShowSocialShareModal(true)}
              onOrderClick={handleOrderButtonClick}
              ctaLabel={
                editingCartItemId
                  ? "Guardar cambios"
                  : "Agregar al carrito"
              }
              onUploadNewPhotos={handleReset}
              onTryAnotherStyle={() => {
                setStep(1);
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}
              isSimulationJob={isSimulationJob}
              simulationNotice={simulationNotice}
              isSendingQuotaAlert={isSendingQuotaAlert}
              quotaAlertSent={quotaAlertSent}
              onSendQuotaAlert={handleSendQuotaAlert}
            />

            {/* EXPERIENCIA DESKTOP STUDIO (2 COLUMNAS LIMPIAS CON RETRATO SIEMPRE VISIBLE) */}
            <div className="hidden lg:block space-y-5 animate-in fade-in duration-300">
            {/* Cabecera compacta de 1 sola línea */}
            <div className="pb-4 border-b border-cream-200 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                <h2 className="font-serif text-3xl font-bold text-[#174B3D] truncate">
                  {secondPetImage ? "Retrato Doble" : "Retrato"} ·{" "}
                  <span className="text-[#94713F]">{activeThemeName}</span>
                </h2>
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-semibold shrink-0">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Impresión limpia 300 DPI sin marca</span>
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <ChangePhotoButton onClick={handleReset} />
                <StudioActionButton
                  icon={<Sparkles className="w-3.5 h-3.5 text-[#94713F]" />}
                  label="Probar otro estilo"
                  onClick={() => {
                    setStep(1);
                    window.scrollTo({ top: 0, behavior: "smooth" });
                  }}
                />
              </div>
            </div>

            {/* Simulation Warning Banner when APIs exceed quota (429) */}
            {isSimulationJob && (
              <div className="p-4 sm:p-5 rounded-2xl bg-red-50/95 border-2 border-red-300 text-red-900 text-xs flex items-start gap-3.5 shadow-soft animate-in fade-in duration-200">
                <div className="w-8 h-8 rounded-xl bg-red-100 border border-red-200 text-red-600 flex items-center justify-center shrink-0">
                  <AlertCircle className="w-5 h-5" />
                </div>
                <div className="space-y-1 flex-1">
                  <p className="font-bold text-red-950 text-sm">
                    Muestra de Ilustración de Estudio (Modo Demostración)
                  </p>
                  <p className="text-red-800 leading-relaxed text-xs">
                    {simulationNotice ||
                      "Nuestro estudio alcanzó temporalmente su límite de generación en vivo. Por ello, se muestra una referencia ilustrativa en lugar de la transformación directa de tu foto. Por favor avisa al equipo de Apolena para restablecerlo de inmediato."}
                  </p>
                  <div className="pt-2">
                    <button
                      type="button"
                      disabled={isSendingQuotaAlert || quotaAlertSent}
                      onClick={handleSendQuotaAlert}
                      className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-bold transition-colors cursor-pointer ${
                        quotaAlertSent
                          ? "bg-emerald-700 text-white"
                          : "bg-red-700 hover:bg-red-800 text-white disabled:opacity-60"
                      }`}
                    >
                      {isSendingQuotaAlert ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          <span>Enviando aviso...</span>
                        </>
                      ) : quotaAlertSent ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          <span>Aviso enviado al equipo Apolena</span>
                        </>
                      ) : (
                        <span>Avisar al equipo de Apolena para recargar</span>
                      )}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Main Stage: Gallery Frame & Print Formats Sidebar */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-8 items-stretch">
              {/* Left 7 Columns: Visor del Cuadro + Propuestas debajo (Sticky) */}
              <div className="lg:col-span-7 xl:col-span-7 space-y-3.5">
                {/* Sticky Stage: El visor, sus controles y las propuestas acompañan al configurar */}
                <div className="lg:sticky lg:top-24 space-y-3.5">
                {/* Viewer Controls Bar (Segmented Control en Mobile · Pill en Desktop) */}
                <div className="flex items-center justify-between gap-2 p-1 sm:p-1.5 rounded-2xl sm:rounded-full bg-white border border-cream-200 shadow-soft">
                  <div className="grid grid-cols-2 sm:flex sm:items-center gap-1 w-full sm:w-auto">
                    <button
                      type="button"
                      onClick={() => setViewMode("fusion")}
                      className={`flex items-center justify-center gap-1.5 px-2 sm:px-4 py-2 rounded-xl sm:rounded-full text-[11px] sm:text-xs font-semibold sm:font-medium transition-all whitespace-nowrap cursor-pointer ${
                        viewMode === "fusion"
                          ? "bg-stone-900 text-white shadow-xs"
                          : "text-stone-600 hover:text-stone-900 hover:bg-cream-100"
                      }`}
                    >
                      <Frame className="w-3.5 h-3.5 shrink-0" />
                      <span className="sm:hidden">Obra</span>
                      <span className="hidden sm:inline">Obra Completa</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setViewMode("room")}
                      className={`flex items-center justify-center gap-1.5 px-2 sm:px-4 py-2 rounded-xl sm:rounded-full text-[11px] sm:text-xs font-semibold sm:font-medium transition-all whitespace-nowrap cursor-pointer ${
                        viewMode === "room"
                          ? "bg-stone-900 text-white shadow-xs"
                          : "text-stone-600 hover:text-stone-900 hover:bg-cream-100"
                      }`}
                    >
                      <Home className="w-3.5 h-3.5 text-[#c6a26c] shrink-0" />
                      <span className="sm:hidden">En Sala</span>
                      <span className="hidden sm:inline">Ver en Sala (Escala)</span>
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => setIsDesktopLightboxOpen(true)}
                    className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-cream-50 hover:bg-cream-100 border border-cream-200 text-xs font-semibold text-stone-700 transition-colors cursor-pointer shrink-0"
                  >
                    <Maximize2 className="w-3.5 h-3.5 text-[#174B3D]" />
                    <span>Ampliar</span>
                  </button>
                </div>

                {/* Gallery Matte Viewport (Protected against right-click, drag & direct save) */}
                <div
                  ref={imageContainerRef}
                  onContextMenu={(e) => e.preventDefault()}
                  onDragStart={(e) => e.preventDefault()}
                  onMouseMove={(e) => {
                    if (!isDraggingSlider || !imageContainerRef.current) return;
                    const rect =
                      imageContainerRef.current.getBoundingClientRect();
                    const x = Math.max(
                      0,
                      Math.min(
                        100,
                        ((e.clientX - rect.left) / rect.width) * 100,
                      ),
                    );
                    setSliderPos(x);
                  }}
                  className={`relative rounded-2xl sm:rounded-3xl overflow-hidden border border-cream-200 min-h-[340px] sm:min-h-[480px] flex flex-col items-center justify-center p-3 sm:p-6 select-none shadow-soft transition-colors ${
                    viewMode === "room" ? "bg-[#ece9e2]/50" : "bg-cream-100"
                  }`}
                >
                  {/* MODE 1: FULL PORTRAIT - CON PROPORCIÓN REAL POR MEDIDA Y ENCUADRE INTERACTIVO */}
                  {viewMode === "fusion" && (() => {
                    const visualFrame = getVisualFramePresentation(selectedFrame);
                    const aspectRatioValue =
                      orientedPrint.widthCm /
                      Math.max(1, orientedPrint.heightCm);
                    const framePadPx = visualFrame.isFramed ? 22 : 0;
                    const trimmedPetName = petInscriptionName.trim();

                    const handleDesktopPointerDown = (
                      e: React.PointerEvent<HTMLDivElement>,
                    ) => {
                      if (!canDesktopPan) return;
                      if (e.button !== 0 && e.pointerType === "mouse") return;
                      e.preventDefault();
                      try {
                        e.currentTarget.setPointerCapture(e.pointerId);
                      } catch {}
                      desktopDragRef.current = {
                        pointerId: e.pointerId,
                        startClientX: e.clientX,
                        startClientY: e.clientY,
                        startX: cropPosition.x,
                        startY: cropPosition.y,
                        didDrag: false,
                      };
                      setIsDraggingDesktopCrop(true);
                    };

                    const handleDesktopPointerMove = (
                      e: React.PointerEvent<HTMLDivElement>,
                    ) => {
                      const drag = desktopDragRef.current;
                      if (
                        !drag ||
                        drag.pointerId !== e.pointerId ||
                        !desktopFaceRef.current
                      ) {
                        return;
                      }
                      const dx = e.clientX - drag.startClientX;
                      const dy = e.clientY - drag.startClientY;
                      if (!drag.didDrag && Math.hypot(dx, dy) > 4) {
                        drag.didDrag = true;
                      }
                      const rect =
                        desktopFaceRef.current.getBoundingClientRect();
                      const boxW = Math.max(1, rect.width);
                      const boxH = Math.max(1, rect.height);
                      const renderedW = artworkOverflow.canPanX
                        ? boxH * artworkOverflow.photoAspect
                        : boxW;
                      const renderedH = artworkOverflow.canPanY
                        ? boxW / artworkOverflow.photoAspect
                        : boxH;
                      const overflowX = Math.max(0, renderedW - boxW);
                      const overflowY = Math.max(0, renderedH - boxH);

                      const nextX =
                        overflowX > 1
                          ? clamp01(drag.startX - dx / overflowX)
                          : cropPosition.x;
                      const nextY =
                        overflowY > 1
                          ? clamp01(drag.startY - dy / overflowY)
                          : cropPosition.y;

                      setCropPosition({
                        x: Number(nextX.toFixed(4)),
                        y: Number(nextY.toFixed(4)),
                      });
                    };

                    const finishDesktopPointerDrag = (
                      e: React.PointerEvent<HTMLDivElement>,
                      allowOpenLightbox: boolean,
                    ) => {
                      const drag = desktopDragRef.current;
                      if (!drag || drag.pointerId !== e.pointerId) return;
                      try {
                        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                          e.currentTarget.releasePointerCapture(e.pointerId);
                        }
                      } catch {}
                      const wasDrag = drag.didDrag;
                      desktopDragRef.current = null;
                      setIsDraggingDesktopCrop(false);
                      if (allowOpenLightbox && !wasDrag) {
                        setIsDesktopLightboxOpen(true);
                      }
                    };

                    return (
                      <div
                        onContextMenu={(e) => e.preventDefault()}
                        className="relative transition-[width,padding,box-shadow] duration-300 select-none"
                        style={{
                          ...visualFrame.outerStyle,
                          width: `min(100%, calc(460px * ${aspectRatioValue.toFixed(6)} + ${framePadPx}px))`,
                          WebkitTouchCallout: "none",
                        }}
                      >
                        {/* Uniones de inglete (45°) exactas al grosor de la moldura (11px) */}
                        {visualFrame.isFramed && (
                          <>
                            <span
                              aria-hidden="true"
                              className="pointer-events-none absolute top-0 left-0 w-[11px] h-[11px] z-20"
                              style={{
                                background: `linear-gradient(45deg, transparent 47%, ${visualFrame.cornerColor} 49%, ${visualFrame.cornerColor} 51%, transparent 53%)`,
                              }}
                            />
                            <span
                              aria-hidden="true"
                              className="pointer-events-none absolute top-0 right-0 w-[11px] h-[11px] z-20"
                              style={{
                                background: `linear-gradient(135deg, transparent 47%, ${visualFrame.cornerColor} 49%, ${visualFrame.cornerColor} 51%, transparent 53%)`,
                              }}
                            />
                            <span
                              aria-hidden="true"
                              className="pointer-events-none absolute bottom-0 left-0 w-[11px] h-[11px] z-20"
                              style={{
                                background: `linear-gradient(135deg, transparent 47%, ${visualFrame.cornerColor} 49%, ${visualFrame.cornerColor} 51%, transparent 53%)`,
                              }}
                            />
                            <span
                              aria-hidden="true"
                              className="pointer-events-none absolute bottom-0 right-0 w-[11px] h-[11px] z-20"
                              style={{
                                background: `linear-gradient(45deg, transparent 47%, ${visualFrame.cornerColor} 49%, ${visualFrame.cornerColor} 51%, transparent 53%)`,
                              }}
                            />
                          </>
                        )}

                        <div
                          ref={desktopFaceRef}
                          onPointerDown={handleDesktopPointerDown}
                          onPointerMove={handleDesktopPointerMove}
                          onPointerUp={(e) => finishDesktopPointerDrag(e, true)}
                          onPointerCancel={(e) =>
                            finishDesktopPointerDrag(e, false)
                          }
                          onClick={() => {
                            if (!canDesktopPan) setIsDesktopLightboxOpen(true);
                          }}
                          className={`relative w-full overflow-hidden bg-stone-900 transition-[aspect-ratio] duration-300 ${
                            canDesktopPan
                              ? isDraggingDesktopCrop
                                ? "cursor-grabbing touch-none"
                                : "cursor-grab touch-none"
                              : "cursor-zoom-in"
                          }`}
                          style={{
                            ...visualFrame.innerStyle,
                            aspectRatio: `${orientedPrint.widthCm} / ${orientedPrint.heightCm}`,
                            containerType: "inline-size",
                          }}
                          title={
                            canDesktopPan
                              ? "Arrastra para ajustar el encuadre o haz clic para ampliar"
                              : "Clic para ampliar"
                          }
                        >
                          <ProtectedArtworkCanvas
                            src={
                              fusedResultUrl || selectedCharacter.fusionSampleUrl
                            }
                            alt="Retrato finalizado"
                            cover
                            objectPosition={cropObjectPosition}
                            onDimensionsChange={setArtworkDimensions}
                            className="rounded-none block"
                          />

                          {/* Guías de tercios sutiles mientras se encuadra */}
                          {isDraggingDesktopCrop && (
                            <div
                              aria-hidden="true"
                              className="pointer-events-none absolute inset-0 z-30"
                            >
                              <div className="absolute inset-x-0 top-1/3 border-t border-white/45" />
                              <div className="absolute inset-x-0 top-2/3 border-t border-white/45" />
                              <div className="absolute inset-y-0 left-1/3 border-l border-white/45" />
                              <div className="absolute inset-y-0 left-2/3 border-l border-white/45" />
                            </div>
                          )}

                          {/* Nombre de la mascota proporcional al ancho real del cuadro (cqw = imprenta) */}
                          {includePetInscription && trimmedPetName && (
                            <div
                              style={{ bottom: "8%", right: "8%" }}
                              className="absolute z-20 pointer-events-none select-none max-w-[78%] text-right transform -rotate-[6deg] origin-bottom-right"
                            >
                              <span
                                style={getPetInscriptionCssStyle(
                                  petInscriptionColor,
                                  {
                                    fontSize: getResponsiveInscriptionFontSize(
                                      trimmedPetName,
                                      { minPx: 14, maxPx: 48 },
                                    ),
                                  },
                                )}
                                className="font-brush tracking-wide font-normal leading-none select-none whitespace-nowrap block"
                              >
                                {trimmedPetName}
                              </span>
                            </div>
                          )}

                          {/* Escudo invisible interactivo anti-descarga y anti-arrastre */}
                          <div
                            onContextMenu={(e) => e.preventDefault()}
                            className="absolute inset-0 z-10 pointer-events-none select-none"
                          />
                        </div>
                      </div>
                    );
                  })()}

                  {/* MODE 2: BEFORE / AFTER SLIDER (Also Protected & 100% Responsive Mobile) */}
                  {viewMode === "compare" && petImage && (
                    <div
                      onContextMenu={(e) => e.preventDefault()}
                      className="relative max-h-[560px] aspect-[3/4] sm:aspect-[4/3] w-full max-w-[660px] rounded-2xl overflow-hidden border border-cream-200 bg-white shadow-card cursor-ew-resize select-none touch-none"
                      onMouseDown={() => setIsDraggingSlider(true)}
                      onMouseUp={() => setIsDraggingSlider(false)}
                      onMouseLeave={() => setIsDraggingSlider(false)}
                      onTouchMove={(e) => {
                        const rect = e.currentTarget.getBoundingClientRect();
                        const touchX = e.touches[0].clientX;
                        const x = Math.max(
                          0,
                          Math.min(
                            100,
                            ((touchX - rect.left) / rect.width) * 100,
                          ),
                        );
                        setSliderPos(x);
                      }}
                    >
                      {/* After Fused Image (already contains server watermark) */}
                      <img
                        src={
                          fusedResultUrl || selectedCharacter.fusionSampleUrl
                        }
                        alt="Retrato"
                        draggable={false}
                        className="absolute inset-0 w-full h-full object-cover pointer-events-none select-none"
                      />

                      {/* Before Pet Image (Clipped with responsive clip-path so it works on all screen sizes) */}
                      <div
                        className="absolute inset-0 overflow-hidden"
                        style={{
                          clipPath: `inset(0 ${100 - sliderPos}% 0 0)`,
                        }}
                      >
                        <img
                          src={petImage}
                          alt="Fotografía Original"
                          draggable={false}
                          className="absolute inset-0 w-full h-full object-cover pointer-events-none select-none"
                        />
                        <div className="absolute top-3 left-3 sm:top-4 sm:left-4 bg-white/90 backdrop-blur-xs px-2.5 py-1 rounded-full text-[10px] sm:text-[11px] font-medium text-stone-800 border border-cream-200 shadow-soft">
                          Original
                        </div>
                      </div>

                      <div className="absolute top-3 right-3 sm:top-4 sm:right-4 bg-white/90 backdrop-blur-xs px-2.5 py-1 rounded-full text-[10px] sm:text-[11px] font-medium text-stone-900 border border-cream-200 shadow-soft max-w-[45%] truncate">
                        {activeThemeName}
                      </div>

                      {/* Divider Line */}
                      <div
                        className="absolute top-0 bottom-0 w-0.5 bg-white shadow-soft pointer-events-none"
                        style={{ left: `${sliderPos}%` }}
                      >
                        <div className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-9 h-9 rounded-full bg-white text-stone-800 border border-cream-200 flex items-center justify-center shadow-card">
                          <MoveHorizontal className="w-4 h-4" />
                        </div>
                      </div>
                    </div>
                  )}

                  {/* MODE 3: ROOM SCALE VIEWPORT (Ver en Sala a Escala Real) */}
                  {viewMode === "room" && (
                    <div
                      onContextMenu={(e) => e.preventDefault()}
                      onClick={() => setIsDesktopLightboxOpen(true)}
                      className="relative w-fit max-w-full rounded-2xl overflow-hidden border border-cream-200 bg-[#EFEFEF] shadow-card select-none animate-in fade-in duration-200 mx-auto cursor-zoom-in"
                    >
                      {/* Imagen de fondo de la sala con marcas guía de medidas (en proporción 819x1024 nativa sin recorte) */}
                      <img
                        src="/images/room-sizes-reference-2.png"
                        alt="Escala de tamaños de cuadros en sala"
                        draggable={false}
                        className="block w-auto max-w-full max-h-[60vh] sm:max-h-[66vh] object-contain pointer-events-none select-none mx-auto"
                      />

                      {/* Cuadro dinámico posicionado y dimensionado sobre la pared */}
                      <div
                        style={{
                          left: "50%",
                          transform: "translateX(-50%)",
                          bottom: `${currentRoomCoords.bottom}%`,
                          width: `${currentRoomCoords.width}%`,
                          height: `${currentRoomCoords.height}%`,
                        }}
                        className="absolute transition-all duration-500 ease-out z-10 pointer-events-auto group cursor-zoom-in"
                        title={`${orientedPrint.cmDimensions} - ${selectedPrintPreset.tier}`}
                      >
                        {/* Etiqueta de Medida centrada arriba del marco para no tapar la obra ni cortarse */}
                        <div className="pointer-events-none absolute -top-5 sm:-top-6 left-1/2 -translate-x-1/2 bg-stone-900/85 backdrop-blur-xs text-white text-[9px] sm:text-[10px] font-semibold px-2 py-0.5 rounded-full shadow-xs border border-white/15 whitespace-nowrap">
                          {orientedPrint.cmDimensions}
                        </div>

                        {/* Efecto bastidor de lienzo 3D o Marco seleccionado sobre la pared */}
                        {(() => {
                          const roomVisual =
                            getVisualFramePresentation(selectedFrame);
                          const roomFramePadPx = roomVisual.isFramed
                            ? Math.max(
                                1.5,
                                Math.min(
                                  4.5,
                                  Number(
                                    (currentRoomCoords.width * 0.11).toFixed(1),
                                  ),
                                ),
                              )
                            : 0;
                          const trimmedPetName = petInscriptionName.trim();
                          return (
                            <div
                              style={{
                                ...roomVisual.roomOuterStyle,
                                padding: roomVisual.isFramed
                                  ? `${roomFramePadPx}px`
                                  : 0,
                              }}
                              className="relative w-full h-full rounded-xs shadow-[0_14px_36px_rgba(0,0,0,0.5),0_4px_12px_rgba(0,0,0,0.35)] ring-1 ring-black/20 overflow-hidden bg-stone-900 transition-all duration-300"
                            >
                              <div
                                style={{ containerType: "inline-size" }}
                                className="relative w-full h-full overflow-hidden"
                              >
                                <img
                                  src={
                                    fusedResultUrl ||
                                    selectedCharacter.fusionSampleUrl
                                  }
                                  alt="Vista previa a escala en sala"
                                  draggable={false}
                                  style={{ objectPosition: cropObjectPosition }}
                                  className="w-full h-full object-cover pointer-events-none select-none"
                                />

                                {/* Nombre de la mascota proporcional al ancho del cuadro en sala */}
                                {includePetInscription && trimmedPetName && (
                                  <div
                                    style={{ bottom: "8%", right: "8%" }}
                                    className="absolute z-20 pointer-events-none select-none max-w-[82%] text-right transform -rotate-[6deg] origin-bottom-right"
                                  >
                                    <span
                                      style={getPetInscriptionCssStyle(
                                        petInscriptionColor,
                                        {
                                          fontSize:
                                            getResponsiveInscriptionFontSize(
                                              trimmedPetName,
                                              { minPx: 3, maxPx: 22 },
                                            ),
                                          WebkitTextStroke: `0.3px ${resolvePetInscriptionColor(petInscriptionColor).strokeRgba}`,
                                        },
                                      )}
                                      className="font-brush tracking-wide font-normal leading-none select-none whitespace-nowrap block"
                                    >
                                      {trimmedPetName}
                                    </span>
                                  </div>
                                )}

                                {/* Marca de agua de protección ligera escalada al cuadro en sala */}
                                <div className="absolute inset-0 pointer-events-none select-none flex items-center justify-center opacity-20">
                                  <img
                                    src="/logo-light.png"
                                    alt=""
                                    className="w-[42%] max-w-[80px] object-contain -rotate-12"
                                  />
                                </div>
                              </div>
                            </div>
                          );
                        })()}
                      </div>

                      {/* Barra flotante superior indicadora del tamaño actual */}
                      <div className="absolute top-3 right-3 z-20 flex items-center gap-1.5 bg-white/95 backdrop-blur-md px-3 py-1.5 rounded-full border border-cream-200 shadow-soft text-xs text-stone-800">
                        <span className="w-2 h-2 rounded-full bg-emerald-600 animate-pulse" />
                        <span className="font-semibold text-stone-900">
                          {orientedPrint.cmDimensions}
                        </span>
                        <span className="text-stone-400">·</span>
                        <span className="text-stone-600 font-medium">
                          {selectedPrintPreset.tier}
                        </span>
                      </div>

                      {/* Selector Rápido de Tamaños en la parte inferior de la sala */}
                      <div
                        onClick={(e) => e.stopPropagation()}
                        className="absolute bottom-3 left-3 right-3 z-20 bg-stone-900/90 backdrop-blur-md p-2 rounded-2xl border border-stone-800 shadow-xl flex items-center gap-1.5 overflow-x-auto sm:overflow-visible sm:flex-wrap sm:justify-center scrollbar-none cursor-default"
                      >
                        <span className="text-[10px] font-semibold uppercase tracking-wider text-amber-400 px-1.5 shrink-0">
                          Escala:
                        </span>
                        {catalogSizes.map((preset) => {
                          const isCurrent =
                            selectedPrintPreset.id === preset.id;
                          return (
                            <button
                              key={preset.id}
                              type="button"
                              onClick={() => setSelectedPrintPreset(preset)}
                              className={`px-2.5 py-1 rounded-xl text-[11px] font-semibold whitespace-nowrap transition-all shrink-0 cursor-pointer ${
                                isCurrent
                                  ? "bg-[#174B3D] text-white ring-1 ring-[#c6a26c]"
                                  : "bg-stone-800 text-stone-300 hover:bg-stone-700 hover:text-white"
                              }`}
                            >
                              {preset.cmDimensions}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>

                {/* Barra de Proporción Real y Control de Encuadre (idéntico a Fotolienzo) */}
                {viewMode === "fusion" && (
                  <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs">
                    <div className="inline-flex items-center gap-1.5 text-stone-600 font-medium">
                      <Ruler className="w-3.5 h-3.5 text-[#174B3D]" />
                      <span>
                        Proporción real:{" "}
                        <strong className="text-stone-900">
                          {orientedPrint.cmDimensions}
                        </strong>
                      </span>
                    </div>

                    {canDesktopPan ? (
                      <div className="flex items-center gap-2">
                        <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#174B3D] bg-[#174B3D]/8 border border-[#174B3D]/15 px-2.5 py-1 rounded-full">
                          <Move className="w-3 h-3 text-[#94713F]" />
                          <span>
                            {artworkOverflow.canPanY
                              ? "Arrastra arriba o abajo para encuadrar"
                              : "Arrastra a los lados para encuadrar"}
                          </span>
                        </span>
                        {isCropMovedFromDefault && (
                          <button
                            type="button"
                            onClick={() =>
                              setCropPosition({ ...DEFAULT_PORTRAIT_CROP })
                            }
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-stone-600 hover:text-[#174B3D] px-2.5 py-1 rounded-full bg-cream-100 hover:bg-cream-200 border border-cream-200 transition-colors cursor-pointer"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>Centrar</span>
                          </button>
                        )}
                      </div>
                    ) : artworkDimensions ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700">
                        <Check className="w-3.5 h-3.5" />
                        <span>Encaje exacto sin recorte</span>
                      </span>
                    ) : null}
                  </div>
                )}

                {/* Selector de Propuestas + Botón "Probar otra variación" bajo demanda */}
                {generatedVariants.length >= 1 && (
                  <div className="space-y-2">
                    <ProposalVariationBar
                      jobId={activeGenerationJobId}
                      proposals={generatedVariants.map((v, idx) => ({
                        id: v.id || `variant-${idx + 1}`,
                        label: v.providerTitle || `Propuesta ${idx + 1}`,
                        imageUrl: v.imageUrl,
                      }))}
                      activeIndex={Math.max(
                        0,
                        generatedVariants.findIndex(
                          (v) => v.id === selectedVariantId,
                        ),
                      )}
                      onSelectProposal={(idx) => {
                        const chosen = generatedVariants[idx];
                        if (!chosen) return;
                        setSelectedVariantId(chosen.id);
                        setFusedResultUrl(chosen.imageUrl);
                        setModelUsedLabel(
                          chosen.providerTitle || `Propuesta ${idx + 1}`,
                        );
                      }}
                      onVariationAdded={(newVar, allVars) => {
                        setGeneratedVariants(allVars);
                        setSelectedVariantId(newVar.id);
                        setFusedResultUrl(newVar.imageUrl);
                        setModelUsedLabel(
                          newVar.providerTitle || `Propuesta ${allVars.length}`,
                        );
                        if (activeGenerationJobId) {
                          const updated = upsertSavedCreation({
                            jobId: activeGenerationJobId,
                            characterId: selectedCharacter.id,
                            characterName: selectedCharacter.name,
                            petImageUrl: petImage || "",
                            secondPetImageUrl: secondPetImage || null,
                            petSpecies:
                              petSpecies === "cat" || petSpecies === "other"
                                ? petSpecies
                                : "dog",
                            fusedResultUrl: newVar.imageUrl,
                            variants: allVars,
                            selectedVariantId: newVar.id,
                            selectedPrintPresetId: selectedPrintPreset.id,
                            selectedFrameId: selectedFrame.id,
                            includePetInscription,
                            petInscriptionName,
                            dedicationNote,
                            productSlug: "cuadros-personalizados",
                            updatedAt: new Date().toISOString(),
                          });
                          setSavedCreations(updated);
                        }
                      }}
                      onSwitchStyle={() => {
                        setStep(1);
                        window.scrollTo({ top: 0, behavior: "smooth" });
                      }}
                    />

                    {activeGenerationJobId &&
                      !isSimulationJob &&
                      feedbackSentJobId !== activeGenerationJobId &&
                      !showFeedbackOptions && (
                        <div className="flex justify-end px-1">
                          <button
                            type="button"
                            onClick={() => setShowFeedbackOptions(true)}
                            className="text-[11px] text-stone-400 hover:text-[#174B3D] underline underline-offset-2 cursor-pointer"
                          >
                            ¿Algo a mejorar en el resultado?
                          </button>
                        </div>
                      )}

                    {activeGenerationJobId &&
                      !isSimulationJob &&
                      (feedbackSentJobId === activeGenerationJobId ||
                        showFeedbackOptions) && (
                        <div className="bg-white border border-cream-200 rounded-2xl px-4 py-3 flex flex-col gap-1.5">
                          {feedbackSentJobId === activeGenerationJobId ? (
                            <p className="text-[11px] text-emerald-700 font-semibold flex items-center gap-1.5">
                              <Check className="w-3.5 h-3.5 shrink-0" />
                              <span>
                                Gracias por tu aporte. Lo usaremos para
                                perfeccionar futuros retratos.
                              </span>
                            </p>
                          ) : (
                            <div className="space-y-2">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[11px] font-semibold text-stone-700">
                                  ¿Qué deberíamos mejorar?
                                </span>
                                <button
                                  type="button"
                                  onClick={() => setShowFeedbackOptions(false)}
                                  className="text-[10px] text-stone-400 hover:text-stone-700 cursor-pointer"
                                >
                                  Cerrar
                                </button>
                              </div>
                              <div className="flex items-end gap-2">
                                <textarea
                                  rows={2}
                                  maxLength={300}
                                  value={feedbackComment}
                                  onChange={(e) =>
                                    setFeedbackComment(e.target.value)
                                  }
                                  placeholder="Cuéntanos brevemente qué mejorarías..."
                                  className="flex-1 px-3 py-2 rounded-xl bg-cream-50 border border-cream-300 text-xs text-stone-800 placeholder:text-stone-400 focus:outline-none focus:border-[#174B3D] resize-none"
                                />
                                <button
                                  type="button"
                                  disabled={!feedbackComment.trim()}
                                  onClick={() =>
                                    void handleSubmitPortraitFeedback()
                                  }
                                  className="px-3.5 py-2 rounded-xl bg-[#174B3D] hover:bg-[#11392E] disabled:opacity-45 text-white text-[11px] font-bold transition-colors shrink-0 cursor-pointer"
                                >
                                  Enviar
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      )}

                    <p className="text-center text-[11px] font-medium text-stone-500">
                      Tu cuadro físico se imprime 100% limpio a 300 DPI, sin
                      marcas de agua.
                    </p>
                  </div>
                )}
                </div>
              </div>

              {/* Right 5 Columns: Configurador por Pasos (1. Medida · 2. Marco · 3. Nombre · Resumen) */}
              <div className="lg:col-span-5 xl:col-span-5 space-y-4">
                <div className="flex items-center justify-between gap-2 px-0.5">
                  <h2 className="font-serif text-2xl font-bold text-stone-900 leading-tight">
                    Personaliza tu cuadro
                  </h2>
                </div>

                {/* Card 1: Medida */}
                <SizeSelectorGrid
                  sizes={catalogSizes}
                  selectedSize={selectedPrintPreset}
                  orientation={artworkOrientation}
                  frameModifierPen={selectedFrame?.priceModifierPen || 0}
                  onSelect={(preset) => setSelectedPrintPreset(preset)}
                  actionLabel={viewMode === "room" ? "Ver obra" : "Ver en sala"}
                  onActionClick={() => {
                    setViewMode(viewMode === "room" ? "fusion" : "room");
                  }}
                />

                {/* Card 2: Marco */}
                <FrameSelectorList
                  frames={catalogFrames}
                  selectedFrame={selectedFrame}
                  onSelect={(frame) => setSelectedFrame(frame)}
                  onPreviewFrame={(frame) => setPreviewFrame(frame)}
                />

                {/* Card 3: Nombre en el lienzo (Opcional · Componente genérico compartido) */}
                <div ref={customizationsSectionRef}>
                  <PetInscriptionCard
                    enabled={includePetInscription}
                    name={petInscriptionName}
                    color={petInscriptionColor}
                    onToggle={setIncludePetInscription}
                    onChangeName={setPetInscriptionName}
                    onChangeColor={setPetInscriptionColor}
                    maxLength={35}
                  />
                </div>

                {/* Card 2: Detalles de la orden Genérico */}
                <OrderSummaryCard
                  productPriceLabel="Precio del cuadro personalizado:"
                  unitPrice={discountResolution.effectiveSubtotal}
                  compareAtPricePen={selectedPrintPreset.compareAtPricePen}
                  frameModifierPen={selectedFrame?.priceModifierPen || 0}
                  basePricePen={selectedPrintPreset.pricePen}
                  promoBadgeLabel={selectedPrintPreset.promoBadgeLabel}
                  promoCampaignLabel={selectedPrintPreset.promoCampaignLabel}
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
                  onContinue={handleOrderButtonClick}
                  continueLabel={
                    editingCartItemId
                      ? "Guardar cambios en el carrito"
                      : "Agregar al carrito"
                  }
                  extraActions={
                    <>
                      <WhatsappAssistButton
                        variant="compact"
                        context={{
                          stage: "studio",
                          productType: "cuadros_personalizados",
                          themeName: activeThemeName,
                          sizeLabel: selectedPrintPreset.cmDimensions,
                          frameName:
                            selectedFrame?.name || "Canvas - Estilo 3D",
                          petName:
                            includePetInscription && petInscriptionName.trim()
                              ? petInscriptionName.trim()
                              : null,
                          promoBadge:
                            !couponReplacedPromo &&
                            selectedPrintPreset.promoBadgeLabel
                              ? `${selectedPrintPreset.promoBadgeLabel}${
                                  selectedPrintPreset.promoCampaignLabel
                                    ? ` · ${selectedPrintPreset.promoCampaignLabel}`
                                    : ""
                                }`
                              : null,
                          couponCode: effectiveAppliedCoupon?.code || null,
                          pricePen: finalPriceWithCoupon,
                          jobId: activeGenerationJobId || null,
                        }}
                      />

                      {/* Secondary Export Watermarked Preview File CTA */}
                      <button
                        onClick={() => handleDownload(selectedPrintPreset)}
                        disabled={isExportingPrint}
                        className="w-full py-3 px-5 rounded-full bg-white hover:bg-cream-100 border border-cream-200 disabled:opacity-60 text-stone-800 text-xs font-medium flex items-center justify-center gap-2 transition-all"
                      >
                        {isExportingPrint ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin" />
                            <span>Generando muestra con marca de agua...</span>
                          </>
                        ) : (
                          <>
                            <Download className="w-4 h-4" />
                            <span>Descargar Muestra con Marca de Agua</span>
                          </>
                        )}
                      </button>
                      <p className="text-[11px] text-stone-500 text-center leading-relaxed">
                        La muestra descargable incluye marca de agua protectora
                        en resolución web. Tu cuadro físico se imprime sin
                        marcas a 300 DPI y al completarse la entrega se
                        desbloquea tu{" "}
                        <strong>Recuerdo Digital HD sin marca</strong> en{" "}
                        <em>Mis Órdenes</em>.
                      </p>
                    </>
                  }
                />

                {/* Tarjeta secundaria limpia: Compartir creación */}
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
                        Comparte el Antes y Después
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

            {/* Bottom Reset Actions */}
            <div className="flex flex-wrap items-center justify-center gap-4 pt-4">
              <button
                onClick={handleReset}
                className="px-6 py-3 rounded-full bg-white hover:bg-cream-100 text-stone-700 border border-cream-200 text-xs font-medium transition-all shadow-soft"
              >
                Subir nuevas fotografías
              </button>

              <button
                onClick={() => {
                  setStep(1);
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
                className="px-6 py-3 rounded-full bg-[#c6a26c] hover:bg-[#b58f56] text-[#174B3D] text-xs font-bold shadow-soft transition-all"
              >
                Probar otro escenario
              </button>
            </div>
          </div>
          </>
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

        {/* Lightbox Protegido Fullscreen (portaled a document.body, idéntico a Fotolienzo) */}
        {isDesktopLightboxOpen &&
          typeof document !== "undefined" &&
          (() => {
            const visualFrame = getVisualFramePresentation(selectedFrame);
            const aspectRatioValue =
              orientedPrint.widthCm / Math.max(1, orientedPrint.heightCm);
            const framePadPx = visualFrame.isFramed ? 22 : 0;
            const trimmedPetName = petInscriptionName.trim();
            return createPortal(
              <div
                role="dialog"
                aria-modal="true"
                aria-label="Vista ampliada de tu cuadro personalizado"
                onContextMenu={(e) => e.preventDefault()}
                className="fixed inset-0 z-[120] flex items-center justify-center p-4 sm:p-8 bg-stone-950/90 backdrop-blur-sm animate-in fade-in duration-150 select-none"
                onClick={() => setIsDesktopLightboxOpen(false)}
              >
                <button
                  type="button"
                  onClick={() => setIsDesktopLightboxOpen(false)}
                  aria-label="Cerrar zoom"
                  className="fixed top-4 right-4 sm:top-6 sm:right-6 z-30 w-10 h-10 rounded-full bg-white hover:bg-cream-100 text-stone-900 shadow-xl flex items-center justify-center transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>

                <div
                  onClick={(e) => e.stopPropagation()}
                  style={{
                    ...visualFrame.outerStyle,
                    width: `min(88vw, calc(82vh * ${aspectRatioValue.toFixed(6)} + ${framePadPx}px))`,
                    WebkitTouchCallout: "none",
                  }}
                  className="relative"
                >
                  {visualFrame.isFramed && (
                    <>
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute top-0 left-0 w-[11px] h-[11px] z-20"
                        style={{
                          background: `linear-gradient(45deg, transparent 47%, ${visualFrame.cornerColor} 49%, ${visualFrame.cornerColor} 51%, transparent 53%)`,
                        }}
                      />
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute top-0 right-0 w-[11px] h-[11px] z-20"
                        style={{
                          background: `linear-gradient(135deg, transparent 47%, ${visualFrame.cornerColor} 49%, ${visualFrame.cornerColor} 51%, transparent 53%)`,
                        }}
                      />
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute bottom-0 left-0 w-[11px] h-[11px] z-20"
                        style={{
                          background: `linear-gradient(135deg, transparent 47%, ${visualFrame.cornerColor} 49%, ${visualFrame.cornerColor} 51%, transparent 53%)`,
                        }}
                      />
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute bottom-0 right-0 w-[11px] h-[11px] z-20"
                        style={{
                          background: `linear-gradient(45deg, transparent 47%, ${visualFrame.cornerColor} 49%, ${visualFrame.cornerColor} 51%, transparent 53%)`,
                        }}
                      />
                    </>
                  )}

                  <div
                    style={{
                      ...visualFrame.innerStyle,
                      aspectRatio: `${orientedPrint.widthCm} / ${orientedPrint.heightCm}`,
                      containerType: "inline-size",
                    }}
                    className="relative w-full overflow-hidden bg-stone-900"
                  >
                    <ProtectedArtworkCanvas
                      src={fusedResultUrl || selectedCharacter.fusionSampleUrl}
                      alt="Vista ampliada del retrato personalizado"
                      cover
                      objectPosition={cropObjectPosition}
                      className="rounded-none block"
                    />
                    {includePetInscription && trimmedPetName && (
                      <div
                        style={{ bottom: "8%", right: "8%" }}
                        className="pointer-events-none select-none absolute z-20 max-w-[78%] text-right transform -rotate-[6deg] origin-bottom-right"
                      >
                        <span
                          style={getPetInscriptionCssStyle(
                            petInscriptionColor,
                            {
                              fontSize: getResponsiveInscriptionFontSize(
                                trimmedPetName,
                                { minPx: 18, maxPx: 56 },
                              ),
                            },
                          )}
                          className="font-brush tracking-wide font-normal leading-none whitespace-nowrap block"
                        >
                          {trimmedPetName}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              </div>,
              document.body,
            );
          })()}

        {/* Modal de Vista Previa Ampliada de Imágenes del Marco */}
        <FramePreviewModal
          frame={previewFrame}
          selectedFrameId={selectedFrame.id}
          onSelect={(frame) => setSelectedFrame(frame)}
          onClose={() => setPreviewFrame(null)}
        />

        {/* Modal de Tarjeta Editorial Compartible para Redes Sociales */}
        <SocialShareModal
          isOpen={showSocialShareModal}
          onClose={() => setShowSocialShareModal(false)}
          artworkUrl={fusedResultUrl || selectedCharacter.fusionSampleUrl}
          petImageUrl={petImage}
          themeName={activeThemeName}
          characterId={selectedCharacter.id}
          selectedFrame={selectedFrame}
          petName={
            includePetInscription && petInscriptionName.trim()
              ? petInscriptionName.trim()
              : null
          }
          petNameColor={petInscriptionColor}
          cropPosition={cropPosition}
          canvasAspectRatio={
            orientedPrint.widthCm / Math.max(1, orientedPrint.heightCm)
          }
          sizeLabel={orientedPrint.cmDimensions}
        />

        {/* Modal Modelo Híbrido: Solicitud de inicio de sesión para la 2da+ creación */}
        {showAuthGateModal && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4 animate-in fade-in duration-200"
            onClick={() => setShowAuthGateModal(false)}
            role="dialog"
            aria-modal="true"
            aria-labelledby="auth-gate-modal-title"
          >
            <div
              className="relative w-full max-w-md rounded-3xl bg-[#FFFBF2] border border-[#E8DEC8] shadow-2xl p-6 sm:p-7 space-y-5"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                onClick={() => setShowAuthGateModal(false)}
                aria-label="Cerrar"
                className="absolute top-4 right-4 p-2 rounded-full bg-white border border-[#E8DEC8] text-stone-500 hover:text-stone-900 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>

              <div className="space-y-2 text-center pt-1">
                <div className="w-12 h-12 rounded-2xl bg-[#174B3D]/10 border border-[#c6a26c]/40 text-[#174B3D] flex items-center justify-center mx-auto">
                  {authGateReason === "checkout" ? (
                    <ShoppingBag className="w-5 h-5 text-[#94713F]" />
                  ) : (
                    <Sparkles className="w-5 h-5 text-[#94713F]" />
                  )}
                </div>
                <h3
                  id="auth-gate-modal-title"
                  className="font-serif text-xl sm:text-2xl font-semibold text-[#174B3D]"
                >
                  {authGateReason === "checkout"
                    ? "Inicia sesión para ordenar tu cuadro"
                    : "Inicia sesión para seguir creando"}
                </h3>
                <p className="text-xs sm:text-sm text-stone-600 leading-relaxed">
                  {authGateReason === "checkout"
                    ? "Para completar tu pedido, hacer seguimiento en vivo y desbloquear tu Recuerdo Digital HD sin marca al recibirlo, inicia sesión con tu cuenta."
                    : "Alcanzaste tus 5 creaciones gratuitas de hoy como invitado. Inicia sesión gratis para seguir probando estilos sin límites y guardar todas tus obras en tu cuenta."}
                </p>
              </div>

              <div className="rounded-2xl bg-white border border-[#E8DEC8] p-3.5 space-y-2 text-xs text-stone-700">
                {authGateReason === "checkout" ? (
                  <>
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-[#174B3D] shrink-0" />
                      <span>
                        Tu retrato, tamaño y marco elegidos ya están guardados
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-[#174B3D] shrink-0" />
                      <span>
                        Al iniciar sesión pasarás directo a finalizar tu orden
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-[#174B3D] shrink-0" />
                      <span>
                        Recibirás tu Tracking ID y seguimiento paso a paso
                      </span>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-[#174B3D] shrink-0" />
                      <span>Tu foto y personaje elegidos quedan guardados</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-[#174B3D] shrink-0" />
                      <span>
                        Al iniciar sesión tu retrato comenzará automáticamente
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-[#174B3D] shrink-0" />
                      <span>Tu creación anterior se vinculará a tu cuenta</span>
                    </div>
                  </>
                )}
              </div>

              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={() => {
                    if (authGateReason === "generation") {
                      savePendingGenerationForAuth();
                    }
                    const callbackUrl =
                      authGateReason === "checkout"
                        ? "/checkout"
                        : "/products/cuadros-personalizados?resumeGenerate=1";
                    router.push(
                      `/auth/login?callbackUrl=${encodeURIComponent(callbackUrl)}`,
                    );
                  }}
                  className="w-full py-3.5 px-5 rounded-full bg-[#174B3D] hover:bg-[#134034] text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 shadow-soft transition-all cursor-pointer"
                >
                  <span>Iniciar sesión o continuar con Google</span>
                  <ArrowRight className="w-4 h-4 text-[#c6a26c]" />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (authGateReason === "generation") {
                      savePendingGenerationForAuth();
                    }
                    const callbackUrl =
                      authGateReason === "checkout"
                        ? "/checkout"
                        : "/products/cuadros-personalizados?resumeGenerate=1";
                    router.push(
                      `/auth/register?callbackUrl=${encodeURIComponent(callbackUrl)}`,
                    );
                  }}
                  className="w-full py-3 px-5 rounded-full bg-white hover:bg-cream-100 border border-[#E8DEC8] text-[#174B3D] text-xs font-bold transition-colors cursor-pointer"
                >
                  Crear cuenta nueva gratis
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Desbloqueo de primera vez (Opción A): solo requerido si aún no existe correo conocido */}
        <LeadEmailGateModal
          isOpen={
            step === 3 &&
            !isGenerating &&
            Boolean(fusedResultUrl) &&
            isLeadCheckReady &&
            !knownLeadEmail &&
            !bypassEmailGateFromRecovery
          }
          previewImageUrl={fusedResultUrl}
          themeName={activeThemeName}
          variantCount={Math.max(1, generatedVariants.length)}
          onSubmitEmail={async (email, phone) => {
            const clean = saveKnownLeadEmail(email) || email;
            setKnownLeadEmail(clean);
            await syncLeadActivity({
              email: clean,
              phone: phone || undefined,
              source: "studio_gate",
              jobIds: collectKnownStudioJobIds([activeGenerationJobId]),
              lastProductType: "cuadros_personalizados",
              lastJobId: activeGenerationJobId,
            });
          }}
        />
      </main>
    </div>
  );
}