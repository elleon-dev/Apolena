"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { getImageProps } from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight, Star } from "lucide-react";
import { saveSessionPhotoList } from "@/lib/studio-photo-cache";
import {
  loadSavedCreations,
  mapJobToSavedCreation,
  setActiveCreationId,
  upsertSavedCreation,
} from "@/lib/studio-drafts";
import {
  PortraitGenerationError,
  startAndTrackPortraitGeneration,
} from "@/lib/portrait-generation-client";
import { StorefrontPromoBar } from "@/components/StorefrontPromoBar";
import {
  MultiPhotoDropTray,
  type UploadedPhotoItem,
} from "@/components/studio/MultiPhotoDropTray";
import { PortraitPaintingLoaderModal } from "@/components/studio/PortraitPaintingLoaderModal";

interface HeroSlide {
  desktopSrc: string;
  mobileSrc: string;
  alt: string;
  mobilePosition: string;
  desktopPosition: string;
}

const HERO_SLIDES: HeroSlide[] = [
  {
    desktopSrc: "/banners/hero-real-1.webp",
    mobileSrc: "/banners/hero-real-1-mobile.webp",
    alt: "Cliente real con su cuadro personalizado de mascota Apolena en lienzo 300 DPI",
    mobilePosition: "object-[50%_54%]",
    desktopPosition: "lg:object-right",
  },
  {
    desktopSrc: "/banners/hero-real-2-v2.webp",
    mobileSrc: "/banners/hero-real-2-v2-mobile.webp",
    alt: "Cuadro personalizado de mascota Apolena entregado a cliente real en Perú",
    mobilePosition: "object-[50%_26%]",
    desktopPosition: "lg:object-right",
  },
  {
    desktopSrc: "/banners/hero-real-3.webp",
    mobileSrc: "/banners/hero-real-3-mobile.webp",
    alt: "Cliente feliz sosteniendo su retrato personalizado de mascota Apolena",
    mobilePosition: "object-[50%_30%]",
    desktopPosition: "lg:object-right",
  },
  {
    desktopSrc: "/banners/hero-real-4.webp",
    mobileSrc: "/banners/hero-real-4-mobile.webp",
    alt: "Resultado físico real de cuadro canvas Apolena junto a su dueño y mascota",
    mobilePosition: "object-[50%_26%]",
    desktopPosition: "lg:object-right",
  },
];

const HERO_REVIEW_AVATARS = [
  "/gallery/entregas/entrega-2.webp",
  "/gallery/entregas/entrega-4.webp",
  "/gallery/entregas/entrega-6.webp",
  "/gallery/entregas/entrega-10.webp",
];

const HERO_AUTOPLAY_MS = 5600;

export interface HeroPromoPricing {
  fromPricePen: number;
  originalFromPricePen: number;
  badgeLabel: string;
  campaignLabel?: string | null;
  endsAt?: string | null;
}

interface BannerCarouselProps {
  heroPromo?: HeroPromoPricing | null;
  baseFromPricePen?: number;
  lowestFromPricePen?: number;
  lowestOriginalFromPricePen?: number | null;
  defaultCharacterSlug?: string;
  defaultCharacterName?: string;
}

function ResponsiveHeroPicture({
  slide,
  isFirst,
  zoomClassName,
}: {
  slide: HeroSlide;
  isFirst: boolean;
  zoomClassName: string;
}) {
  const {
    props: { srcSet: desktopSrcSet },
  } = getImageProps({
    src: slide.desktopSrc,
    alt: slide.alt,
    width: 1964,
    height: 801,
    quality: 82,
    sizes: "100vw",
  });

  const { props: mobileProps } = getImageProps({
    src: slide.mobileSrc,
    alt: slide.alt,
    width: 900,
    height: 1300,
    quality: 84,
    sizes: "100vw",
  });

  return (
    <picture className="block w-full h-full">
      <source
        media="(min-width: 1024px)"
        srcSet={desktopSrcSet}
        sizes="100vw"
      />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        {...mobileProps}
        alt={slide.alt}
        loading={isFirst ? "eager" : "lazy"}
        decoding={isFirst ? "sync" : "async"}
        fetchPriority={isFirst ? "high" : "auto"}
        className={`w-full h-full object-cover ${slide.mobilePosition} lg:object-center ${slide.desktopPosition} origin-center lg:origin-[68%_45%] ${zoomClassName}`}
      />
    </picture>
  );
}

export default function BannerCarousel({
  heroPromo = null,
  defaultCharacterSlug = "retrato-a-lapiz",
  defaultCharacterName = "Retrato Personalizado",
}: BannerCarouselProps) {
  const cleanPromoPercent = heroPromo?.badgeLabel
    ? heroPromo.badgeLabel.replace(/^-/, "").trim()
    : "30%";
  const promoTitle = heroPromo?.campaignLabel?.trim() || "Promo de Lanzamiento";
  const showPromoStrip = Boolean(heroPromo);

  const router = useRouter();
  const [uploadedPhotos, setUploadedPhotos] = useState<UploadedPhotoItem[]>([]);
  const [isGenerating, setIsGenerating] = useState(false);
  const [generationProgress, setGenerationProgress] = useState(0);
  const [loaderTitle, setLoaderTitle] = useState("Pintando tu retrato");
  const [generationError, setGenerationError] = useState<string | null>(null);
  const [needsAuthRedirect, setNeedsAuthRedirect] = useState(false);

  const [activeSlide, setActiveSlide] = useState(0);
  const [loadedSlides, setLoadedSlides] = useState<number[]>([0]);
  const [autoplayResetKey, setAutoplayResetKey] = useState(0);
  const touchStartXRef = useRef<number | null>(null);

  const handlePhotosChange = (next: UploadedPhotoItem[]) => {
    setUploadedPhotos(next);
    setGenerationError(null);
    setNeedsAuthRedirect(false);
  };

  const handleCreateMasterpiece = async () => {
    if (uploadedPhotos.length === 0 || isGenerating) return;
    setGenerationError(null);
    setNeedsAuthRedirect(false);
    setIsGenerating(true);
    setGenerationProgress(8);
    setLoaderTitle("Eligiendo el estilo ideal para tu foto");

    saveSessionPhotoList(
      uploadedPhotos.map((p) => ({ dataUrl: p.dataUrl, fileName: p.fileName })),
    );

    const targetSlug = defaultCharacterSlug || "retrato-a-lapiz";
    const recentTemplateIds = Array.from(
      new Set(
        loadSavedCreations()
          .map((c) => c.characterId)
          .filter((id) => Boolean(id && id !== "fotolienzo")),
      ),
    ).slice(0, 3);

    try {
      const completedJob = await startAndTrackPortraitGeneration({
        characterId: "auto",
        fallbackCharacterId: targetSlug,
        excludeTemplateIds: recentTemplateIds,
        photos: uploadedPhotos.map((p) => p.dataUrl),
        onJobCreated: (newJobId) => {
          router.prefetch(`/preview/${encodeURIComponent(newJobId)}`);
        },
        onProgress: (pct) => {
          setGenerationProgress(pct);
          if (pct >= 14) {
            setLoaderTitle("Pintando tu retrato");
          }
        },
      });

      const autoSelectedName = (
        completedJob.settings as
          | { auto_selected_design?: { templateName?: string } }
          | undefined
      )?.auto_selected_design?.templateName;

      const saved = mapJobToSavedCreation(
        completedJob,
        (resolvedId) =>
          autoSelectedName ||
          (resolvedId === targetSlug ? defaultCharacterName : resolvedId) ||
          defaultCharacterName ||
          targetSlug,
      );
      if (saved) {
        upsertSavedCreation(saved);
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
        setGenerationError(err.message);
      } else {
        setGenerationError(
          err instanceof Error
            ? err.message
            : "No pudimos generar tu retrato en este momento. Intenta nuevamente.",
        );
      }
    }
  };

  const ensureSlideLoaded = useCallback((idx: number) => {
    setLoadedSlides((prev) => (prev.includes(idx) ? prev : [...prev, idx]));
  }, []);

  const goToSlide = useCallback(
    (idx: number) => {
      ensureSlideLoaded(idx);
      setActiveSlide(idx);
      setAutoplayResetKey((k) => k + 1);
    },
    [ensureSlideLoaded],
  );

  const advanceNextAuto = useCallback(() => {
    setActiveSlide((prev) => {
      const next = (prev + 1) % HERO_SLIDES.length;
      ensureSlideLoaded(next);
      return next;
    });
  }, [ensureSlideLoaded]);

  const goToNext = useCallback(() => {
    advanceNextAuto();
    setAutoplayResetKey((k) => k + 1);
  }, [advanceNextAuto]);

  const goToPrev = useCallback(() => {
    setActiveSlide((prev) => {
      const next = (prev - 1 + HERO_SLIDES.length) % HERO_SLIDES.length;
      ensureSlideLoaded(next);
      return next;
    });
    setAutoplayResetKey((k) => k + 1);
  }, [ensureSlideLoaded]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const prefersReducedMotion = window.matchMedia?.(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    if (prefersReducedMotion) return;

    const timer = window.setInterval(advanceNextAuto, HERO_AUTOPLAY_MS);
    return () => window.clearInterval(timer);
  }, [advanceNextAuto, autoplayResetKey]);

  useEffect(() => {
    const nextIdx = (activeSlide + 1) % HERO_SLIDES.length;
    if (loadedSlides.includes(nextIdx)) return;
    const preloadTimer = window.setTimeout(() => {
      ensureSlideLoaded(nextIdx);
    }, 2400);
    return () => window.clearTimeout(preloadTimer);
  }, [activeSlide, loadedSlides, ensureSlideLoaded]);

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartXRef.current = e.touches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartXRef.current === null) return;
    const endX = e.changedTouches[0]?.clientX ?? touchStartXRef.current;
    const delta = endX - touchStartXRef.current;
    touchStartXRef.current = null;
    if (Math.abs(delta) < 35) return;
    if (delta < 0) {
      goToNext();
    } else {
      goToPrev();
    }
  };

  return (
    <section
      aria-label="Presentación Principal de Apolena"
      className="relative w-full overflow-hidden bg-[#F3F5F4] text-[#111816]"
    >
      {/* ================================================================= */}
      {/* 1. FRANJA PROMOCIONAL COMPACTA COMPARTIDA (StorefrontPromoBar)    */}
      {/* ================================================================= */}
      {showPromoStrip && (
        <StorefrontPromoBar
          title={promoTitle}
          subtitle={`${cleanPromoPercent} de descuento + delivery incluido en Lima`}
          href="/productos"
        />
      )}

      {/* ================================================================= */}
      {/* 2. HERO FULL-BLEED INMERSIVO EN MÓVIL + EDITORIAL EN DESKTOP      */}
      {/* ================================================================= */}
      <div
        className={`relative w-full overflow-hidden flex items-end lg:h-auto lg:max-h-none lg:min-h-[500px] xl:min-h-[560px] lg:items-center touch-pan-y ${
          uploadedPhotos.length > 0
            ? "min-h-[610px] bg-white lg:bg-[#F3F5F4]"
            : "min-h-[530px] h-[74svh] max-h-[680px] bg-[#111816] lg:bg-[#F3F5F4]"
        }`}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        {/* Fondo fotográfico full-bleed (cuando hay fotos subidas en móvil, termina a mitad de la bandeja blanca para que el CTA descanse sobre fondo blanco limpio) */}
        <div
          className={`absolute inset-x-0 top-0 z-0 bg-[#111816] lg:inset-0 lg:bg-[#F3F5F4] ${
            uploadedPhotos.length > 0 ? "bottom-[116px]" : "bottom-0"
          }`}
        >
          {HERO_SLIDES.map((slide, idx) => {
            const isActive = idx === activeSlide;
            if (!loadedSlides.includes(idx)) return null;
            const zoomClassName =
              idx % 2 === 0 ? "ap-hero-zoom-in" : "ap-hero-zoom-out";
            return (
              <div
                key={slide.desktopSrc}
                aria-hidden={!isActive}
                className={`absolute inset-0 overflow-hidden transition-opacity duration-1000 ease-in-out ${
                  isActive ? "opacity-100" : "opacity-0 pointer-events-none"
                }`}
              >
                <ResponsiveHeroPicture
                  slide={slide}
                  isFirst={idx === 0}
                  zoomClassName={zoomClassName}
                />
              </div>
            );
          })}

          {/* Degradado inferior inmersivo en móvil (< lg) para contraste nítido sobre la foto */}
          <div
            aria-hidden="true"
            className="lg:hidden absolute inset-0 bg-gradient-to-t from-black/85 via-black/35 via-45% to-black/10 pointer-events-none"
          />

          {/* Fusión suave original con el fondo claro a la izquierda en desktop (>= lg) */}
          <div
            aria-hidden="true"
            className="hidden lg:block absolute inset-y-0 left-0 w-[46%] bg-gradient-to-r from-[#F3F5F4] via-[#F3F5F4]/92 to-transparent pointer-events-none"
          />
        </div>

        {/* Controles discretos de carrusel (arriba derecha en móvil, abajo derecha en desktop) */}
        <div className="absolute top-3.5 right-3.5 lg:top-auto lg:bottom-5 lg:right-8 z-20 flex items-center gap-1.5 bg-black/35 lg:bg-white/90 backdrop-blur-xs border border-white/15 lg:border-[#E2EAE6] rounded-full px-2.5 py-1 shadow-2xs">
          <button
            type="button"
            onClick={goToPrev}
            aria-label="Imagen anterior"
            className="hidden lg:flex w-6 h-6 rounded-full items-center justify-center text-primary hover:bg-[#F3F5F4] transition-colors cursor-pointer"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
          <div className="flex items-center gap-1.5 lg:px-0.5">
            {HERO_SLIDES.map((slide, idx) => (
              <button
                key={slide.desktopSrc}
                type="button"
                onClick={() => goToSlide(idx)}
                aria-label={`Ver imagen ${idx + 1} de ${HERO_SLIDES.length}`}
                aria-current={idx === activeSlide ? "true" : undefined}
                className={`h-1.5 rounded-full transition-all cursor-pointer ${
                  idx === activeSlide
                    ? "w-5 bg-white lg:bg-primary"
                    : "w-1.5 bg-white/45 hover:bg-white/75 lg:bg-primary/30 lg:hover:bg-primary/55"
                }`}
              />
            ))}
          </div>
          <button
            type="button"
            onClick={goToNext}
            aria-label="Siguiente imagen"
            className="hidden lg:flex w-6 h-6 rounded-full items-center justify-center text-primary hover:bg-[#F3F5F4] transition-colors cursor-pointer"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Contenido editorial superpuesto (abajo en móvil, izquierda en desktop) */}
        <div className="relative z-10 w-full max-w-lg lg:max-w-7xl mx-auto px-4 sm:px-6 lg:px-10 pb-6 pt-16 sm:pb-8 lg:py-14">
          <div className="flex flex-col items-start lg:max-w-[460px]">
            {/* Único H1 semántico */}
            <div className="text-left">
              <h1 className="font-serif tracking-[-0.025em] drop-shadow-[0_2px_12px_rgba(0,0,0,0.35)] lg:drop-shadow-none">
                <span className="block font-medium text-[36px] sm:text-[46px] lg:text-[52px] leading-[1.04] text-white lg:text-[#111816]">
                  De tu foto
                </span>
                <span className="block italic font-bold text-[42px] sm:text-[52px] lg:text-[60px] leading-[1.03] text-white lg:text-primary mt-0.5 whitespace-nowrap">
                  a obra de arte
                </span>
                <span className="sr-only">
                  {" "}
                  — Cuadros personalizados para mascotas en Apolena Perú
                </span>
              </h1>
              <div
                aria-hidden="true"
                className="hidden lg:block mt-4 h-[2px] w-12 rounded-full bg-[#D99B26]/80"
              />
            </div>

            {/* BANDEJA MULTI-FOTO ESTILO FRAME & TAIL + CTA CREA TU OBRA MAESTRA */}
            <div className="w-full sm:w-[390px] mt-4 lg:mt-0 lg:pt-7 flex flex-col items-center lg:items-start gap-2.5">
              <MultiPhotoDropTray
                photos={uploadedPhotos}
                onChangePhotos={handlePhotosChange}
                onSubmit={handleCreateMasterpiece}
                isSubmitting={isGenerating}
                emptyCtaLabel="Sube tu foto"
                emptyHelperText="Vista previa gratuita · Sin registro"
                submitLabel="Crea tu obra maestra"
                pillTone="overlay-mobile"
              />

              {generationError && (
                <div
                  role="alert"
                  className="w-full rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs text-red-800 space-y-1.5"
                >
                  <p className="font-medium leading-relaxed">
                    {generationError}
                  </p>
                  {needsAuthRedirect && (
                    <Link
                      href={`/auth/login?callbackUrl=${encodeURIComponent("/")}`}
                      className="inline-flex items-center font-bold text-primary underline underline-offset-2"
                    >
                      Iniciar sesión gratis →
                    </Link>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      <PortraitPaintingLoaderModal
        open={isGenerating}
        progress={generationProgress}
        title={loaderTitle}
      />

      {/* ================================================================= */}
      {/* 3. LÍNEA DE RESEÑAS COMPACTA CON AVATARES (ESTILO FRAME & TAIL)   */}
      {/* ================================================================= */}
      <div className="w-full bg-white border-y border-[#E6ECE9] py-2.5 sm:py-3 px-3 sm:px-4">
        <a
          href="#resenas-google"
          className="max-w-7xl mx-auto flex items-center justify-center gap-2 text-[11.5px] sm:text-xs font-semibold text-stone-700 hover:text-primary transition-colors whitespace-nowrap overflow-hidden"
        >
          <span className="inline-flex items-center -space-x-1.5 shrink-0">
            {HERO_REVIEW_AVATARS.map((src, idx) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                key={src}
                src={src}
                alt=""
                loading="lazy"
                className="w-5 h-5 sm:w-6 sm:h-6 rounded-full object-cover ring-2 ring-white bg-[#F6F8F7]"
              />
            ))}
          </span>
          <span
            className="inline-flex items-center gap-0.5 text-[#D99B26] shrink-0"
            aria-label="5 de 5 estrellas"
          >
            {Array.from({ length: 5 }).map((_, i) => (
              <Star
                key={i}
                className="w-3 h-3 sm:w-3.5 sm:h-3.5 fill-[#D99B26] text-[#D99B26]"
              />
            ))}
          </span>
          <span className="font-bold text-[#111816] tabular-nums shrink-0">
            5.0
          </span>
          <span className="text-stone-300 shrink-0">|</span>
          <span className="truncate">
            <strong className="text-[#111816]">+100</strong> clientes felices en
            Perú
          </span>
          <span className="hidden sm:inline text-stone-300">|</span>
          <span className="hidden sm:inline text-stone-600">
            Delivery incluido en Lima
          </span>
        </a>
      </div>
    </section>
  );
}
