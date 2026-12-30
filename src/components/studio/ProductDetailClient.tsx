"use client";

import React, { useEffect, useState } from "react";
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
import {
  PortraitGenerationError,
  startAndTrackPortraitGeneration,
} from "@/lib/portrait-generation-client";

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
      {/* 7. TAMBIÉN TE PUEDE GUSTAR                                        */}
      {/* ================================================================= */}
      {relatedItems.length > 0 && (
        <section className="w-full bg-[#F6F8F7] border-t border-[#E6ECE9] py-14 sm:py-16">
          <div className="max-w-[1160px] mx-auto px-4 sm:px-6 lg:px-8">
            <h2 className="font-serif italic text-2xl sm:text-[32px] font-bold text-[#111816] text-center">
              También te puede gustar
            </h2>

            <div className="mt-7 mb-4 flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-[0.08em] text-stone-500">
                Los más vendidos
              </span>
              <Link
                href="/productos"
                className="text-xs font-semibold text-[#111816] hover:text-primary underline underline-offset-2"
              >
                Ver todo
              </Link>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
              {relatedItems.slice(0, 4).map((item) => {
                const slug = resolveEngagementSlug(item.id);
                return (
                  <MinimalShelfPortraitCard
                    key={item.id}
                    item={item}
                    priority={false}
                    deferPaint={false}
                    hasSessionPhoto={photos.length > 0}
                    fallbackDiscountText={discountBadgeText}
                    likesCount={getCounts(slug).likes}
                    liked={isLiked(slug)}
                    onToggleLike={() => void toggleLike(slug)}
                  />
                );
              })}
            </div>
          </div>
        </section>
      )}

      <Footer />

      <PortraitPaintingLoaderModal
        open={isGenerating}
        progress={generationProgress}
      />
    </div>
  );
}
