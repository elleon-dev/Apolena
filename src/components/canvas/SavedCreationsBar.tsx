"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Swiper, SwiperSlide } from "swiper/react";
import { FreeMode } from "swiper/modules";
import "swiper/css";
import "swiper/css/free-mode";
import { ChevronDown, Plus, ShoppingBag, X } from "lucide-react";
import { FAMOUS_CHARACTERS } from "@/data/characters";
import { isPencilPortraitTemplate } from "@/lib/pencil-portrait";
import {
  type SavedStudioCreation,
  loadSavedCreations,
  mapJobToSavedCreation,
  removeSavedCreation,
  replaceSavedCreations,
} from "@/lib/studio-drafts";

export type CreationProductKey = "cuadros_personalizados" | "retrato_lapiz";

interface SavedCreationsBarProps {
  currentProduct: CreationProductKey;
  activeJobId?: string | null;
  isActiveInStage?: boolean;
  /** Si se pasa, opera en modo controlado; si se omite, carga automáticamente desde /api/jobs y localStorage */
  creations?: SavedStudioCreation[];
  /** Cambiar este valor refresca la lista en modo autónomo (ej. al terminar de generar una obra) */
  refreshKey?: string | number | null;
  /** Callback para abrir en el mismo estudio una obra que pertenece al producto actual */
  onSelectCreation?: (item: SavedStudioCreation) => void;
  /** Callback opcional tras eliminar una obra */
  onRemoveCreation?: (
    removedJobId: string,
    remaining: SavedStudioCreation[],
  ) => void;
  /** Callback opcional para el botón "+ Nuevo retrato" */
  onNewCreation?: () => void;
  newLabel?: string;
  className?: string;
}

function getCreationProductKey(
  item: SavedStudioCreation,
): CreationProductKey {
  return isPencilPortraitTemplate(item.characterId)
    ? "retrato_lapiz"
    : "cuadros_personalizados";
}

function getCreationDisplayName(item: SavedStudioCreation): string {
  if (isPencilPortraitTemplate(item.characterId)) {
    return "Retrato a Lápiz";
  }
  const known = FAMOUS_CHARACTERS.find(
    (c) => c.id.toLowerCase() === item.characterId.toLowerCase(),
  );
  return item.characterName || known?.name || item.characterId;
}

function getCreationRouteUrl(item: SavedStudioCreation): string {
  if (isPencilPortraitTemplate(item.characterId)) {
    return `/products/retrato-a-lapiz?job=${encodeURIComponent(item.jobId)}&step=2`;
  }
  return `/products/cuadros-personalizados?job=${encodeURIComponent(item.jobId)}&step=3`;
}

export function SavedCreationsBar({
  currentProduct,
  activeJobId = null,
  isActiveInStage = true,
  creations: controlledCreations,
  refreshKey,
  onSelectCreation,
  onRemoveCreation,
  onNewCreation,
  newLabel = "Nuevo retrato",
  className = "mb-3 sm:mb-6",
}: SavedCreationsBarProps) {
  const router = useRouter();
  const [internalCreations, setInternalCreations] = useState<
    SavedStudioCreation[]
  >([]);
  const [isOpenMobile, setIsOpenMobile] = useState(false);

  const isControlled = Array.isArray(controlledCreations);
  const items = isControlled ? controlledCreations : internalCreations;

  // Modo autónomo: cargar desde localStorage + sincronizar desde /api/jobs
  useEffect(() => {
    if (isControlled) return;
    setInternalCreations(loadSavedCreations());

    const resolveName = (id: string) => {
      if (isPencilPortraitTemplate(id)) return "Retrato a Lápiz";
      const match = FAMOUS_CHARACTERS.find((c) => c.id === id);
      return match?.name || id;
    };

    fetch("/api/jobs", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!Array.isArray(data?.jobs)) return;
        const dbCreations = data.jobs
          .map((j: any) => mapJobToSavedCreation(j, resolveName))
          .filter(
            (c: SavedStudioCreation | null): c is SavedStudioCreation =>
              Boolean(c),
          );
        if (data.authenticated === true || dbCreations.length > 0) {
          const synced = replaceSavedCreations(dbCreations);
          setInternalCreations(synced);
        }
      })
      .catch(() => {});
  }, [isControlled, refreshKey]);

  if (items.length === 0) return null;

  const activeSavedItem =
    items.find((c) => c.jobId === activeJobId) || items[0];
  const activeDisplayName = activeSavedItem
    ? getCreationDisplayName(activeSavedItem)
    : "";

  const handleClickItem = (item: SavedStudioCreation) => {
    setIsOpenMobile(false);
    const targetProduct = getCreationProductKey(item);
    if (targetProduct !== currentProduct) {
      router.push(getCreationRouteUrl(item));
      return;
    }
    if (onSelectCreation) {
      onSelectCreation(item);
    } else {
      router.push(getCreationRouteUrl(item));
    }
  };

  const handleDeleteItem = (
    e: React.MouseEvent,
    item: SavedStudioCreation,
  ) => {
    e.stopPropagation();
    removeSavedCreation(item.jobId);
    const remaining = items.filter((c) => c.jobId !== item.jobId);
    if (!isControlled) {
      setInternalCreations(remaining);
    }
    fetch(`/api/jobs/${encodeURIComponent(item.jobId)}`, {
      method: "DELETE",
    }).catch(() => {});
    onRemoveCreation?.(item.jobId, remaining);
  };

  return (
    <div
      className={`${className} bg-white/95 border border-cream-200 rounded-2xl px-3 py-2 sm:px-4 sm:py-3 shadow-soft flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3`}
    >
      {/* Cabecera táctil compacta en móvil (1 sola línea) · Estática en sm+ */}
      <button
        type="button"
        onClick={() => setIsOpenMobile((prev) => !prev)}
        aria-expanded={isOpenMobile}
        className="sm:pointer-events-none flex items-center justify-between gap-2.5 shrink-0 w-full sm:w-auto text-left cursor-pointer sm:cursor-default"
      >
        <div className="flex items-center gap-2 min-w-0">
          {activeSavedItem?.fusedResultUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={activeSavedItem.fusedResultUrl}
              alt={activeDisplayName}
              className="sm:hidden w-7 h-7 rounded-full object-cover border border-[#174B3D]/30 shrink-0"
            />
          ) : null}
          <div className="hidden sm:flex w-7 h-7 rounded-xl bg-[#174B3D]/10 text-[#174B3D] items-center justify-center shrink-0">
            <ShoppingBag className="w-3.5 h-3.5" />
          </div>
          <div className="leading-tight min-w-0">
            <span className="text-xs font-bold text-stone-900 flex items-center gap-1.5 truncate">
              <span>Mis creaciones ({items.length})</span>
              {activeDisplayName && (
                <span className="sm:hidden font-semibold text-[#174B3D] truncate">
                  · {activeDisplayName}
                </span>
              )}
            </span>
            <span className="hidden sm:block text-[10px] text-stone-500">
              Retoma cualquier obra sin volver a generarla
            </span>
          </div>
        </div>

        <span className="sm:hidden inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-cream-50 border border-cream-200 text-[10px] font-bold text-[#174B3D] shrink-0">
          <span>{isOpenMobile ? "Ocultar" : "Cambiar"}</span>
          <ChevronDown
            className={`w-3 h-3 transition-transform duration-200 ${
              isOpenMobile ? "rotate-180" : ""
            }`}
          />
        </span>
      </button>

      {/* Carrusel horizontal de creaciones */}
      <div
        className={`min-w-0 flex-1 w-full ${
          isOpenMobile ? "block" : "hidden sm:block"
        }`}
      >
        <Swiper
          modules={[FreeMode]}
          slidesPerView="auto"
          spaceBetween={8}
          freeMode={{ enabled: true, momentumRatio: 0.75 }}
          grabCursor
          className="w-full !py-0.5"
        >
          {items.map((item) => {
            const itemProduct = getCreationProductKey(item);
            const isSameProduct = itemProduct === currentProduct;
            const displayCharName = getCreationDisplayName(item);
            const isActive =
              isSameProduct && isActiveInStage && activeJobId === item.jobId;

            const subtitle = isActive
              ? "Viendo ahora"
              : itemProduct === "retrato_lapiz"
                ? isSameProduct
                  ? "Retomar dibujo"
                  : "Abrir en Lápiz"
                : isSameProduct
                  ? "Retomar obra"
                  : "Abrir en Estilos";

            return (
              <SwiperSlide key={item.jobId} className="!w-auto">
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => handleClickItem(item)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      handleClickItem(item);
                    }
                  }}
                  className={`group relative flex items-center gap-2 pl-1.5 pr-7 py-1 rounded-full border text-left transition-all cursor-pointer ${
                    isActive
                      ? "bg-[#174B3D] text-white border-[#174B3D] shadow-xs"
                      : "bg-cream-50 hover:bg-cream-100 text-stone-800 border-cream-200"
                  }`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={item.fusedResultUrl}
                    alt={displayCharName}
                    className="w-7 h-7 rounded-full object-cover border border-white/40 shrink-0"
                  />
                  <div className="min-w-0 max-w-[135px] leading-tight">
                    <span className="text-[11px] font-semibold block truncate">
                      {item.petInscriptionName?.trim()
                        ? `${item.petInscriptionName.trim()} · ${displayCharName}`
                        : displayCharName}
                    </span>
                    <span
                      className={`text-[9px] block truncate ${
                        isActive ? "text-[#DFC18D]" : "text-stone-500"
                      }`}
                    >
                      {subtitle}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => handleDeleteItem(e, item)}
                    aria-label={`Eliminar creación ${displayCharName}`}
                    className={`absolute right-1.5 top-1/2 -translate-y-1/2 w-4 h-4 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                      isActive
                        ? "text-white/70 hover:text-white hover:bg-white/15"
                        : "text-stone-400 hover:text-stone-700 hover:bg-stone-200/70"
                    }`}
                  >
                    <X className="w-2.5 h-2.5" />
                  </button>
                </div>
              </SwiperSlide>
            );
          })}

          {onNewCreation && (
            <SwiperSlide className="!w-auto">
              <button
                type="button"
                onClick={() => {
                  setIsOpenMobile(false);
                  onNewCreation();
                }}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white hover:bg-cream-100 border border-dashed border-[#c6a26c] text-[#174B3D] text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5 text-[#94713F]" />
                <span>{newLabel}</span>
              </button>
            </SwiperSlide>
          )}
        </Swiper>
      </div>
    </div>
  );
}
