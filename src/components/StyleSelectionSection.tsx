"use client";

import React, { useRef, useState, useEffect } from "react";
import Image from "next/image";
import Link from "next/link";
import { Swiper, SwiperSlide } from "swiper/react";
import { Autoplay } from "swiper/modules";
import type { Swiper as SwiperInstance } from "swiper";
import "swiper/css";
import { ChevronLeft, ChevronRight, Sparkles, ArrowRight, Gift } from "lucide-react";
import type { FamousCharacter } from "@/data/characters";
import { inferCharacterCategory } from "@/lib/character-categories";
import { CharacterSocialActions } from "@/components/CharacterSocialActions";
import { useCharacterEngagement } from "@/hooks/useCharacterEngagement";
import { ENABLE_HOLIDAY_THEME } from "@/lib/seasonal-theme";

interface StyleSelectionSectionProps {
  initialCharacters?: FamousCharacter[];
  sectionId?: string;
  filterCategory?: string | null;
  hideIfEmpty?: boolean;
  kickerText?: string;
  titlePrefix?: string;
  titleHighlight?: string;
  subtitleText?: string;
  ctaLabel?: string;
  ctaHref?: string;
  showArtisanFooter?: boolean;
  variant?: "default" | "holiday";
}

const SKELETON_COUNT = 6;

function matchesCategoryFilter(
  char: FamousCharacter,
  filterCategory?: string | null,
): boolean {
  if (!filterCategory) return true;
  const resolved = inferCharacterCategory({
    category: char.category,
    slug: char.id,
    name: char.name,
    universe: char.universe,
  });
  return resolved.toLowerCase() === filterCategory.trim().toLowerCase();
}

export default function StyleSelectionSection({
  initialCharacters,
  sectionId = "estilos",
  filterCategory = null,
  hideIfEmpty = false,
  kickerText,
  titlePrefix,
  titleHighlight,
  subtitleText,
  ctaLabel = "Ver todos los atuendos y personajes en el Estudio",
  ctaHref = "/products/cuadros-personalizados",
  showArtisanFooter = true,
  variant = "default",
}: StyleSelectionSectionProps) {
  const swiperRef = useRef<SwiperInstance | null>(null);
  const { getCounts, isLiked, copiedSlug, toggleLike, shareCharacter } =
    useCharacterEngagement();

  const initialFiltered =
    initialCharacters && initialCharacters.length > 0
      ? initialCharacters.filter((c) => matchesCategoryFilter(c, filterCategory))
      : [];

  // Solo mostrar personajes provenientes de la base de datos (jamás fallbacks locales)
  const [characters, setCharacters] =
    useState<FamousCharacter[]>(initialFiltered);

  // Sincronización dinámica del cliente con la base de datos (vía /api/templates)
  useEffect(() => {
    fetch("/api/templates", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (
          data?.fromDatabase &&
          Array.isArray(data.templates) &&
          data.templates.length > 0
        ) {
          const active = data.templates.filter(
            (c: FamousCharacter) =>
              c.isAvailable !== false &&
              matchesCategoryFilter(c, filterCategory),
          );
          setCharacters(active);
        }
      })
      .catch(() => {
        // Sin internet o sin acceso a la BD: mantener skeleton si no hay datos de BD
      });
  }, [filterCategory]);

  if (hideIfEmpty && characters.length === 0) {
    return null;
  }

  const isHolidayVariant = variant === "holiday";
  const showSkeleton = characters.length === 0;
  // Duplicar si hubiera pocos elementos para garantizar loop infinito continuo en desktop y mobile
  const carouselCharacters =
    characters.length > 0 && characters.length < 8
      ? [...characters, ...characters]
      : characters;

  return (
    <section
      id={sectionId}
      className={`relative py-14 sm:py-20 text-[#141414] overflow-hidden scroll-mt-24 ${
        isHolidayVariant
          ? "bg-gradient-to-b from-[#FAF3E6] via-[#FFFBF2] to-[#FFFBF2] border-y border-[#E8DEC8]/70"
          : "bg-[#FFFBF2]"
      }`}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Cabecera de Sección */}
        <div className="text-center max-w-2xl mx-auto mb-8 sm:mb-10">
          <div
            className={`inline-flex items-center gap-2 px-3.5 py-1 rounded-full text-xs font-bold tracking-wider uppercase mb-3 ${
              isHolidayVariant
                ? "bg-[#9B1C24] text-[#FFFBF2] border border-[#e2c287]/70 shadow-xs"
                : ENABLE_HOLIDAY_THEME
                  ? "bg-gradient-to-r from-[#174B3D]/10 via-[#c6a26c]/20 to-[#174B3D]/10 border border-[#c6a26c]/55 text-[#174B3D] shadow-xs"
                  : "bg-[#174B3D]/8 text-[#174B3D]"
            }`}
          >
            {isHolidayVariant ? (
              <Gift className="w-3.5 h-3.5 text-[#f0d59c]" />
            ) : (
              <Sparkles className="w-3.5 h-3.5 text-[#c6a26c]" />
            )}
            <span>
              {kickerText ||
                (ENABLE_HOLIDAY_THEME
                  ? "Edición Navidad & Año Nuevo · Colecciones Exclusivas"
                  : "Colecciones Exclusivas")}
            </span>
          </div>

          <h2 className="font-serif text-3xl sm:text-4xl lg:text-5xl font-bold text-[#174B3D] tracking-tight">
            {titlePrefix || titleHighlight ? (
              <>
                {titlePrefix}{" "}
                {titleHighlight && (
                  <span className="text-[#9B1C24]">{titleHighlight}</span>
                )}
              </>
            ) : ENABLE_HOLIDAY_THEME ? (
              <>
                Regala su{" "}
                <span className="text-[#9B1C24]">estilo favorito</span>
              </>
            ) : (
              "Encuentra su estilo"
            )}
          </h2>

          <p className="mt-3 text-stone-600 text-sm sm:text-base font-normal">
            {subtitleText ||
              "Elige la personalidad de tu engreído: desde soberanos de nuestra historia hasta íconos del cine y la nobleza."}
          </p>
        </div>

        {/* Controles de Navegación del Carrusel Infinito en Desktop */}
        <div className="hidden sm:flex items-center justify-end gap-2 mb-4">
          <button
            type="button"
            onClick={() => swiperRef.current?.slidePrev()}
            disabled={showSkeleton}
            aria-label="Ver estilos anteriores"
            className="w-10 h-10 rounded-full border border-[#D9C7AE] bg-white text-[#174B3D] hover:bg-[#FAF0E4] disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center transition-all shadow-xs cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => swiperRef.current?.slideNext()}
            disabled={showSkeleton}
            aria-label="Ver siguientes estilos"
            className="w-10 h-10 rounded-full border border-[#D9C7AE] bg-white text-[#174B3D] hover:bg-[#FAF0E4] disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center transition-all shadow-xs cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        {/* Carrusel Infinito de Retratos Protagonistas (aspect-[2/3]) o Skeleton */}
        {showSkeleton ? (
          <div className="flex gap-4 overflow-hidden pb-4 pt-1">
            {Array.from({ length: SKELETON_COUNT }).map((_, idx) => (
              <div
                key={`style-skeleton-${idx}`}
                aria-hidden="true"
                className="relative flex-none w-[228px] sm:w-[244px] md:w-[260px] lg:w-[276px] rounded-2xl overflow-hidden bg-white border border-[#E8DEC8]/80 shadow-sm"
              >
                <div className="relative aspect-[2/3] w-full bg-[#EFE6D5] animate-pulse">
                  <div className="absolute bottom-3 inset-x-4 flex justify-center">
                    <div className="h-8 w-28 rounded-full bg-white/80 border border-[#E8DEC8]/60" />
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <Swiper
            modules={[Autoplay]}
            onSwiper={(swiper) => {
              swiperRef.current = swiper;
            }}
            loop
            grabCursor
            speed={650}
            slidesPerView="auto"
            spaceBetween={14}
            autoplay={{
              delay: 3200,
              disableOnInteraction: false,
              pauseOnMouseEnter: true,
            }}
            breakpoints={{
              640: { spaceBetween: 18 },
              1024: { spaceBetween: 20 },
            }}
            className="w-full !pb-4 !pt-1"
          >
            {carouselCharacters.map((char, idx) => {
              const displayImage =
                char.fusionSampleUrl || char.characterImageUrl;
              const displayName = char.name;

              return (
                <SwiperSlide
                  key={`${char.id}-${idx}`}
                  className="!w-[228px] sm:!w-[244px] md:!w-[260px] lg:!w-[276px]"
                >
                  <Link
                    href={`/products/cuadros-personalizados?character=${char.id}&step=2`}
                    className="group relative block w-full rounded-2xl sm:rounded-3xl overflow-hidden bg-white border border-[#E8DEC8]/90 shadow-md hover:shadow-xl transition-all duration-300 focus:outline-none focus:ring-2 focus:ring-[#174B3D] focus:ring-offset-2"
                  >
                    {/* Contenedor Vertical Protagonista 2:3 */}
                    <div className="relative aspect-[2/3] w-full overflow-hidden bg-[#FAF0E4]">
                      <Image
                        src={displayImage}
                        alt={`Retrato personalizado de mascota en estilo ${displayName}`}
                        fill
                        unoptimized
                        sizes="(min-width: 1024px) 276px, (min-width: 640px) 244px, 228px"
                        className="object-cover object-top group-hover:scale-105 transition-transform duration-500 ease-out"
                      />

                      {/* Sombra degradada inferior para legibilidad de la píldora */}
                      <div className="absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-black/70 via-black/20 to-transparent pointer-events-none opacity-85 group-hover:opacity-65 transition-opacity" />

                      {/* Barra vertical flotante estilo TikTok (Likes + Compartir) */}
                      <CharacterSocialActions
                        characterId={char.id}
                        characterName={displayName}
                        likes={getCounts(char.id).likes}
                        shares={getCounts(char.id).shares}
                        liked={isLiked(char.id)}
                        copied={copiedSlug === char.id.toLowerCase()}
                        onToggleLike={() => void toggleLike(char.id)}
                        onShare={() =>
                          void shareCharacter({ id: char.id, name: displayName })
                        }
                        size="md"
                        className="absolute right-2.5 bottom-16"
                      />

                      {/* Badge / Píldora de Nombre de Estilo */}
                      <div className="absolute bottom-3.5 inset-x-3 z-10 flex justify-center">
                        <div className="max-w-full bg-white/95 backdrop-blur-xs text-[#174B3D] group-hover:bg-[#174B3D] group-hover:text-white font-extrabold text-xs sm:text-sm px-4 py-2 rounded-full shadow-md border border-stone-200/60 transition-all duration-300 flex items-center gap-1.5">
                          <span className="truncate">{displayName}</span>
                          <ArrowRight className="w-3.5 h-3.5 shrink-0 opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all duration-300" />
                        </div>
                      </div>
                    </div>
                  </Link>
                </SwiperSlide>
              );
            })}
          </Swiper>
        )}

        {/* Footer de la Sección con Enlace al Estudio Completo */}
        <div className="text-center mt-8">
          <Link
            href={ctaHref}
            className="inline-flex items-center gap-2 text-sm font-bold text-[#174B3D] hover:text-[#0E2F26] border-b-2 border-[#c6a26c] pb-0.5 transition-all group"
          >
            <span>{ctaLabel}</span>
            <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1 text-[#c6a26c]" />
          </Link>
        </div>

        {/* Mensaje Editorial: Manos artesanas detrás de cada retrato */}
        {showArtisanFooter && (
          <div className="mt-8 sm:mt-10 flex items-center justify-center gap-3 sm:gap-6 text-center">
            <div className="hidden sm:block h-px w-12 lg:w-20 bg-gradient-to-r from-transparent to-[#c6a26c]/60" />
            <div className="inline-flex items-center gap-2.5 px-6 py-2.5 rounded-full bg-white/95 border border-[#E8DEC8] shadow-xs">
              <Sparkles className="w-4 h-4 text-[#c6a26c] shrink-0" />
              <span className="font-serif text-sm sm:text-base lg:text-lg font-bold text-[#174B3D] tracking-tight">
                Manos artesanas detrás de cada retrato
              </span>
            </div>
            <div className="hidden sm:block h-px w-12 lg:w-20 bg-gradient-to-l from-transparent to-[#c6a26c]/60" />
          </div>
        )}
      </div>
    </section>
  );
}
