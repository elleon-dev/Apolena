"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  PawPrint,
  Star,
  Users,
} from "lucide-react";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import { StorefrontPromoBar } from "@/components/StorefrontPromoBar";
import {
  MultiPhotoDropTray,
  type UploadedPhotoItem,
} from "@/components/studio/MultiPhotoDropTray";
import { PortraitPaintingLoaderModal } from "@/components/studio/PortraitPaintingLoaderModal";
import { CommunityCreationsSection } from "@/components/studio/CommunityCreationsSection";
import { ProductTrustSections } from "@/components/studio/ProductTrustSections";
import type { CommunityCreationItem } from "@/lib/community-creations";
import {
  MinimalShelfPortraitCard,
  resolveEngagementSlug,
} from "@/components/HomeEditorialShelves";
import { useCharacterEngagement } from "@/hooks/useCharacterEngagement";
import type { HomeUnifiedCatalogItem } from "@/lib/home-catalog-mix";
import { saveSessionPhotoList } from "@/lib/studio-photo-cache";
import {
  mapJobToSavedCreation,
  setActiveCreationId,
  upsertSavedCreation,
} from "@/lib/studio-drafts";
import { useInfiniteHorizontalTrack } from "@/lib/useInfiniteHorizontalTrack";
import {
  PortraitGenerationError,
  startAndTrackPortraitGeneration,
} from "@/lib/portrait-generation-client";

const RELATED_AUTOPLAY_MS = 4200;

function RelatedDesignsCarousel({
  items,
  hasSessionPhoto,
  discountBadgeText,
  getCounts,
  isLiked,
  onToggleLike,
}: {
  items: HomeUnifiedCatalogItem[];
  hasSessionPhoto: boolean;
  discountBadgeText?: string | null;
  getCounts: (slug: string) => { likes: number };
  isLiked: (slug: string) => boolean;
  onToggleLike: (slug: string) => void;
}) {
  const visibleItems = items.slice(0, 10);
  const itemCount = visibleItems.length;
  const {
    trackRef,
    shouldLoop,
    copies,
    handleInfiniteScroll,
    scrollByDirection,
  } = useInfiniteHorizontalTrack({
    itemCount,
    resetKey: visibleItems.map((i) => i.id).join("|"),
  });

  const cardRefs = useRef<Array<HTMLDivElement | null>>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const isPausedRef = useRef(false);
  const resumeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (resumeTimerRef.current) clearTimeout(resumeTimerRef.current);
    };
  }, []);

  const pauseTemporarily = useCallback((ms = 6000) => {
    isPausedRef.current = true;
    if (resumeTimerRef.current) clearTimeout(resumeTimerRef.current);
    resumeTimerRef.current = setTimeout(() => {
      isPausedRef.current = false;
    }, ms);
  }, []);

  useEffect(() => {
    if (!shouldLoop) return;
    if (
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }

    const interval = window.setInterval(() => {
      if (isPausedRef.current || document.hidden) return;
      const isMobile = window.innerWidth < 640;
      scrollByDirection(1, isMobile ? 0.72 : 0.45, isMobile ? 220 : 260);
    }, RELATED_AUTOPLAY_MS);

    return () => window.clearInterval(interval);
  }, [shouldLoop, scrollByDirection]);

  const handleTrackScroll = () => {
    handleInfiniteScroll();
    const el = trackRef.current;
    if (!el || itemCount === 0) return;

    const isMobile = typeof window !== "undefined" && window.innerWidth < 640;
    const focusPoint = el.scrollLeft + el.clientWidth * (isMobile ? 0.5 : 0.25);
    let closestIdx = 0;
    let minDistance = Number.POSITIVE_INFINITY;

    cardRefs.current.forEach((card, flatIdx) => {
      if (!card) return;
      const cardCenter = card.offsetLeft + card.offsetWidth / 2;
      const dist = Math.abs(focusPoint - cardCenter);
      if (dist < minDistance) {
        minDistance = dist;
        closestIdx = flatIdx;
      }
    });

    setActiveIndex(closestIdx % itemCount);
  };

  const scrollToItem = (idx: number) => {
    pauseTemporarily();
    setActiveIndex(idx);
    const targetFlatIdx = shouldLoop ? itemCount + idx : idx;
    const card = cardRefs.current[targetFlatIdx];
    if (card) {
      const isMobile = typeof window !== "undefined" && window.innerWidth < 640;
      card.scrollIntoView({
        behavior: "smooth",
        block: "nearest",
        inline: isMobile ? "center" : "start",
      });
    }
  };

  const handleArrowClick = (direction: -1 | 1) => {
    pauseTemporarily();
    scrollByDirection(direction, 0.7, 260);
  };

  if (itemCount === 0) return null;

  return (
    <section
      aria-label="También te puede gustar"
      className="w-full bg-[#F6F8F7] border-t border-[#E6ECE9] py-12 sm:py-16 overflow-hidden"
      onMouseEnter={() => {
        isPausedRef.current = true;
      }}
      onMouseLeave={() => {
        isPausedRef.current = false;
      }}
    >
      <div className="max-w-[1160px] mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-5 sm:mb-7">
          <div className="space-y-1">
            <h2 className="font-serif italic text-2xl sm:text-[32px] font-bold text-[#111816] text-left leading-tight">
              También te puede gustar
            </h2>
            <span className="block text-[11px] font-bold uppercase tracking-[0.08em] text-stone-500">
              Los más vendidos
            </span>
          </div>

          <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
            <Link
              href="/productos"
              className="text-xs font-semibold text-[#111816] hover:text-primary underline underline-offset-2"
            >
              Ver todo
            </Link>

            {shouldLoop && (
              <div className="hidden sm:flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleArrowClick(-1)}
                  aria-label="Ver diseños anteriores"
                  className="w-9 h-9 rounded-full bg-white border border-[#D8E2DD] text-[#111816] hover:bg-[#111816] hover:text-white hover:border-[#111816] flex items-center justify-center transition-colors cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => handleArrowClick(1)}
                  aria-label="Ver siguientes diseños"
                  className="w-9 h-9 rounded-full bg-white border border-[#D8E2DD] text-[#111816] hover:bg-[#111816] hover:text-white hover:border-[#111816] flex items-center justify-center transition-colors cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        </div>

        <div className="relative">
          <div
            ref={trackRef}
            onScroll={handleTrackScroll}
            onTouchStart={() => pauseTemporarily(6500)}
            onPointerDown={() => pauseTemporarily(6500)}
            className="flex items-stretch gap-3.5 sm:gap-5 overflow-x-auto snap-x snap-mandatory sm:snap-proximity no-scrollbar -mx-4 px-4 sm:mx-0 sm:px-0 pb-2 touch-manipulation"
          >
            {copies.flatMap((copyIdx) =>
              visibleItems.map((item, idx) => {
                const flatIdx = copyIdx * itemCount + idx;
                const slug = resolveEngagementSlug(item.id);
                return (
                  <div
                    key={`${copyIdx}-${item.id}`}
                    ref={(el) => {
                      cardRefs.current[flatIdx] = el;
                    }}
                    className="flex-none snap-center sm:snap-start w-[66vw] max-w-[248px] sm:w-[232px] sm:max-w-none lg:w-[258px]"
                  >
                    <MinimalShelfPortraitCard
                      item={item}
                      priority={false}
                      deferPaint={false}
                      hasSessionPhoto={hasSessionPhoto}
                      fallbackDiscountText={discountBadgeText}
                      likesCount={getCounts(slug).likes}
                      liked={isLiked(slug)}
                      onToggleLike={() => onToggleLike(slug)}
                    />
                  </div>
                );
              }),
            )}
          </div>
        </div>

        {/* Indicadores táctiles en móvil */}
        {shouldLoop && (
          <div
            className="flex sm:hidden items-center justify-center gap-1.5 mt-4"
            aria-label="Indicadores de diseños recomendados"
          >
            {visibleItems.map((item, idx) => {
              const isCurrent = idx === activeIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => scrollToItem(idx)}
                  aria-label={`Ir al diseño ${idx + 1}`}
                  aria-current={isCurrent ? "true" : undefined}
                  className={`h-1.5 rounded-full transition-all cursor-pointer ${
                    isCurrent
                      ? "w-6 bg-primary"
                      : "w-1.5 bg-[#D3DDD8] hover:bg-[#9FB0A8]"
                  }`}
                />
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}

export interface ProductDetailData {
  id: string;
  name: string;
  category: string;
  description: string;
  primaryImage: string;
  variantImages: string[];
  worksWithTags: Array<{ id: string; label: string; isHuman?: boolean }>;
  productSlug: string;
}

export interface ProductDetailClientProps {
  design: ProductDetailData;
  communityCreations?: CommunityCreationItem[];
  relatedItems: HomeUnifiedCatalogItem[];
  promoTitle?: string | null;
  promoSubtitle?: string | null;
  discountBadgeText?: string | null;
  headerPromoBannerText?: string | null;
}

export function ProductDetailClient({
  design,
  communityCreations = [],
  relatedItems,
  promoTitle = null,
  promoSubtitle = null,
  discountBadgeText = null,
  headerPromoBannerText = null,
}: ProductDetailClientProps) {
  const router = useRouter();
  const [activeHeroImage, setActiveHeroImage] = useState(design.primaryImage);
  const [isHeroHovered, setIsHeroHovered] = useState(false);
  const [autoplayTick, setAutoplayTick] = useState(0);
  const [photos, setPhotos] = useState<UploadedPhotoItem[]>([]);
  const [isGenerating, setIsGenerating] = useState(false);
  const [generationProgress, setGenerationProgress] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [needsAuthRedirect, setNeedsAuthRedirect] = useState(false);

  const { getCounts, isLiked, toggleLike } = useCharacterEngagement();

  useEffect(() => {
    setActiveHeroImage(design.primaryImage);
  }, [design.primaryImage]);

  // Autoplay infinito suave entre las variantes del diseño (se pausa en hover)
  useEffect(() => {
    if (design.variantImages.length <= 1 || isHeroHovered) return;
    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (prefersReduced) return;

    const timer = window.setInterval(() => {
      setActiveHeroImage((current) => {
        const idx = design.variantImages.indexOf(current);
        const nextIdx =
          idx === -1 ? 0 : (idx + 1) % design.variantImages.length;
        return design.variantImages[nextIdx];
      });
    }, 3800);

    return () => window.clearInterval(timer);
  }, [design.variantImages, isHeroHovered, autoplayTick]);

  // Resetear el upload limpio cada vez que se abre o cambia de diseño (estilo Frame & Tail)
  useEffect(() => {
    setPhotos([]);
    setErrorMessage(null);
    setNeedsAuthRedirect(false);
  }, [design.id]);

  const handlePhotosChange = (next: UploadedPhotoItem[]) => {
    setPhotos(next);
    setErrorMessage(null);
    setNeedsAuthRedirect(false);
  };

  const handleCreateMasterpiece = async () => {
    if (photos.length === 0 || isGenerating) return;
    setErrorMessage(null);
    setNeedsAuthRedirect(false);
    setIsGenerating(true);
    setGenerationProgress(6);

    saveSessionPhotoList(
      photos.map((p) => ({ dataUrl: p.dataUrl, fileName: p.fileName })),
    );

    try {
      const completedJob = await startAndTrackPortraitGeneration({
        characterId: design.id,
        photos: photos.map((p) => p.dataUrl),
        onJobCreated: (newJobId) => {
          router.prefetch(`/preview/${encodeURIComponent(newJobId)}`);
        },
        onProgress: (pct) => setGenerationProgress(pct),
      });

      const saved = mapJobToSavedCreation(completedJob, () => design.name);
      if (saved) {
        upsertSavedCreation({
          ...saved,
          productSlug: design.productSlug,
        });
        setActiveCreationId(saved.jobId);
      }

      router.push(`/preview/${encodeURIComponent(completedJob.id)}`);
    } catch (err: unknown) {
      setIsGenerating(false);
      setGenerationProgress(0);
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
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-white text-[#111816]">
      <Header promoBannerText={headerPromoBannerText} />

      {promoTitle && (
        <StorefrontPromoBar
          title={promoTitle}
          subtitle={promoSubtitle}
          href={null}
        />
      )}

      {/* ================================================================= */}
      {/* 1. HERO DE PRODUCTO 2 COLUMNAS (ESTILO FRAME & TAIL)              */}
      {/* ================================================================= */}
      <section className="w-full bg-[#F2F4F3] border-b border-stone-200/70">
        <div className="max-w-[1160px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-9">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 lg:gap-12 items-start">
            {/* Izquierda: Imagen protagonista del estilo + variantes interactivas con autoplay infinito */}
            <div
              className="lg:col-span-6 space-y-3"
              onMouseEnter={() => setIsHeroHovered(true)}
              onMouseLeave={() => setIsHeroHovered(false)}
            >
              <div className="group relative w-full aspect-[4/5] sm:aspect-square rounded-2xl overflow-hidden bg-white border border-stone-200/70 shadow-[0_12px_36px_-18px_rgba(17,24,22,0.18)]">
                {design.variantImages.length > 1 ? (
                  design.variantImages.map((imgUrl, idx) => {
                    const isActive = activeHeroImage === imgUrl;
                    return (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        key={`${imgUrl}-${idx}`}
                        src={imgUrl}
                        alt={`Cuadro personalizado ${design.name} variante ${idx + 1} en Apolena`}
                        aria-hidden={!isActive}
                        className={`absolute inset-0 w-full h-full object-cover object-top transition-opacity duration-500 ease-in-out ${
                          isActive
                            ? "opacity-100 z-[1]"
                            : "opacity-0 z-0 pointer-events-none"
                        }`}
                      />
                    );
                  })
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={activeHeroImage}
                    alt={`Cuadro personalizado ${design.name} en Apolena`}
                    className="w-full h-full object-cover object-top"
                  />
                )}

                {discountBadgeText && (
                  <div className="absolute top-4 right-4 z-10 bg-primary-600/95 text-white text-sm font-semibold px-3.5 py-1.5 rounded-md shadow-sm">
                    {discountBadgeText}
                  </div>
                )}

                {design.variantImages.length > 1 && (() => {
                  const activeIdx = Math.max(
                    0,
                    design.variantImages.indexOf(activeHeroImage),
                  );
                  const totalVars = design.variantImages.length;
                  const handlePrev = () => {
                    const prevIdx = (activeIdx - 1 + totalVars) % totalVars;
                    setActiveHeroImage(design.variantImages[prevIdx]);
                    setAutoplayTick((t) => t + 1);
                  };
                  const handleNext = () => {
                    const nextIdx = (activeIdx + 1) % totalVars;
                    setActiveHeroImage(design.variantImages[nextIdx]);
                    setAutoplayTick((t) => t + 1);
                  };

                  return (
                    <>
                      <button
                        type="button"
                        onClick={handlePrev}
                        aria-label="Variante anterior"
                        className="absolute left-3 top-1/2 -translate-y-1/2 z-10 w-9 h-9 rounded-full bg-white/90 hover:bg-white text-[#111816] shadow-md border border-stone-200/70 flex items-center justify-center opacity-90 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity cursor-pointer"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>

                      <button
                        type="button"
                        onClick={handleNext}
                        aria-label="Siguiente variante"
                        className="absolute right-3 top-1/2 -translate-y-1/2 z-10 w-9 h-9 rounded-full bg-white/90 hover:bg-white text-[#111816] shadow-md border border-stone-200/70 flex items-center justify-center opacity-90 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity cursor-pointer"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>

                      <div className="absolute bottom-3.5 right-3.5 z-10 rounded-full bg-black/65 backdrop-blur-xs text-white text-[11px] font-semibold px-2.5 py-1 tabular-nums">
                        {activeIdx + 1} / {totalVars}
                      </div>
                    </>
                  );
                })()}
              </div>

              {/* Tira de miniaturas de variantes del diseño */}
              {design.variantImages.length > 1 && (
                <div className="flex items-center gap-2.5 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                  {design.variantImages.map((imgUrl, idx) => {
                    const isSelected = activeHeroImage === imgUrl;
                    return (
                      <button
                        key={`${imgUrl}-${idx}`}
                        type="button"
                        onClick={() => {
                          setActiveHeroImage(imgUrl);
                          setAutoplayTick((t) => t + 1);
                        }}
                        aria-label={`Ver variante ${idx + 1} de ${design.name}`}
                        className={`relative w-16 h-16 sm:w-[74px] sm:h-[74px] rounded-xl overflow-hidden bg-white shrink-0 border-2 transition-all cursor-pointer ${
                          isSelected
                            ? "border-[#111816] ring-2 ring-[#111816]/15"
                            : "border-stone-200 hover:border-stone-400 opacity-85 hover:opacity-100"
                        }`}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={imgUrl}
                          alt={`${design.name} variante ${idx + 1}`}
                          className="w-full h-full object-cover object-top"
                        />
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Derecha: Rating + Título + Bandeja Multi-Foto + Historia + Funciona con */}
            <div className="lg:col-span-6 space-y-5 lg:pt-1">
              <div className="space-y-2">
                <a
                  href="#resenas-producto"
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
                  {design.name}
                </h1>
              </div>

              {/* Bandeja multi-foto idéntica a Frame & Tail */}
              <MultiPhotoDropTray
                emptyVariant="dropzone"
                photos={photos}
                onChangePhotos={handlePhotosChange}
                onSubmit={handleCreateMasterpiece}
                isSubmitting={isGenerating}
                emptyCtaLabel="Subir foto"
                emptyHelperText="Sube una o varias fotos de tus mascotas o personas (hasta 4)"
                submitLabel="Crea tu obra maestra"
              />

              {errorMessage && (
                <div
                  role="alert"
                  className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs text-red-800 space-y-1"
                >
                  <p className="font-medium leading-relaxed">{errorMessage}</p>
                  {needsAuthRedirect && (
                    <Link
                      href={`/auth/login?callbackUrl=${encodeURIComponent(`/producto/${design.id}`)}`}
                      className="inline-flex items-center font-bold text-primary underline underline-offset-2"
                    >
                      Iniciar sesión gratis →
                    </Link>
                  )}
                </div>
              )}

              {/* Garantías inline */}
              <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs font-medium text-stone-700">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#111816]" />
                  Vista previa gratuita
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#111816]" />
                  No se requiere registro
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#111816]" />
                  Privado y seguro
                </span>
              </div>

              {/* LA HISTORIA */}
              <div className="pt-2 border-t border-stone-200/80 space-y-1.5">
                <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-stone-500">
                  La historia
                </p>
                <p className="text-sm text-stone-700 leading-relaxed">
                  {design.description}
                </p>
              </div>

              {/* FUNCIONA CON */}
              {design.worksWithTags.length > 0 && (
                <div className="space-y-2">
                  <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-stone-500">
                    Funciona con
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    {design.worksWithTags.map((tag) => (
                      <span
                        key={tag.id}
                        className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white border border-stone-200/90 text-xs font-medium text-[#111816] shadow-2xs"
                      >
                        {tag.isHuman ? (
                          <Users className="w-3.5 h-3.5 text-primary" />
                        ) : (
                          <PawPrint className="w-3.5 h-3.5 text-primary" />
                        )}
                        <span>{tag.label}</span>
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* ================================================================= */}
      {/* 2. MIRA LO QUE HICIERON OTROS (GENÉRICO: SOLO SI HAY > 3 REALES)  */}
      {/* ================================================================= */}
      <CommunityCreationsSection
        items={communityCreations}
        productLabel={design.name}
      />

      {/* ================================================================= */}
      {/* 3–6. RESEÑAS GOOGLE · CÓMO FUNCIONA · GARANTÍAS · FAQ (SYNC HOME) */}
      {/* ================================================================= */}
      <ProductTrustSections
        variant="portrait"
        reviewsSectionId="resenas-producto"
      />

      {/* ================================================================= */}
      {/* 7. TAMBIÉN TE PUEDE GUSTAR (CARRUSEL INFINITO HASTA 10 DISEÑOS)   */}
      {/* ================================================================= */}
      {relatedItems.length > 0 && (
        <RelatedDesignsCarousel
          items={relatedItems}
          hasSessionPhoto={photos.length > 0}
          discountBadgeText={discountBadgeText}
          getCounts={getCounts}
          isLiked={isLiked}
          onToggleLike={(slug) => void toggleLike(slug)}
        />
      )}

      <Footer />

      <PortraitPaintingLoaderModal
        open={isGenerating}
        progress={generationProgress}
      />
    </div>
  );
}
