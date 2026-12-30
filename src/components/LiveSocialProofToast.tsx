"use client";

import React, { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { Flame, Sparkles, X } from "lucide-react";
import type { SocialProofEventItem } from "@/app/api/social-proof/route";

const DISMISSED_STORAGE_KEY = "apolena_social_proof_dismissed";

const ALLOWED_STATIC_PATHS = new Set([
  "/",
  "/quienes-somos",
  "/contacto",
  "/track",
]);

const STUDIO_CHARACTERS_PATH = "/products/cuadros-personalizados";

function isBasePathAllowed(pathname: string): boolean {
  if (ALLOWED_STATIC_PATHS.has(pathname)) return true;
  if (pathname.startsWith("/track/")) return true;
  if (pathname === "/productos") return true;
  if (
    pathname.startsWith("/productos/") &&
    !pathname.startsWith("/productos/fotolienzo")
  ) {
    return true;
  }
  if (pathname === STUDIO_CHARACTERS_PATH) return true;
  return false;
}

function shuffleEvents(list: SocialProofEventItem[]): SocialProofEventItem[] {
  const arr = [...list];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function randomBetween(minMs: number, maxMs: number): number {
  return minMs + Math.floor(Math.random() * (maxMs - minMs + 1));
}

/**
 * Notificaciones consecutivas de prueba social (compras y retratos recientes).
 * - Ubicada en la parte superior izquierda (debajo del Header sticky).
 * - Solo visible en: Home, Tracking, Quiénes Somos, Contacto y galería de personajes
 *   de /products/cuadros-personalizados (Paso 1 únicamente).
 * - Oculta en /checkout, /products/fotolienzo y en Paso 2/3 de estilos personalizados.
 */
export function LiveSocialProofToast() {
  const pathname = usePathname() || "";
  const isStudioPath = pathname === STUDIO_CHARACTERS_PATH;
  const [studioAllowsToast, setStudioAllowsToast] = useState(false);

  useEffect(() => {
    if (!isStudioPath) {
      setStudioAllowsToast(false);
      return;
    }

    const syncFromDom = () => {
      if (typeof document === "undefined") return;
      setStudioAllowsToast(
        document.documentElement.dataset.apolenaStudioStep === "1",
      );
    };

    syncFromDom();

    const onStepChange = (ev: Event) => {
      const detail = (ev as CustomEvent<{ allowSocialProof?: boolean }>).detail;
      if (typeof detail?.allowSocialProof === "boolean") {
        setStudioAllowsToast(detail.allowSocialProof);
      } else {
        syncFromDom();
      }
    };

    window.addEventListener("apolena:studio-step-change", onStepChange);
    return () => {
      window.removeEventListener("apolena:studio-step-change", onStepChange);
    };
  }, [isStudioPath]);

  const isAllowedPage =
    isBasePathAllowed(pathname) && (!isStudioPath || studioAllowsToast);

  const [events, setEvents] = useState<SocialProofEventItem[]>([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [isVisible, setIsVisible] = useState(false);
  const [isDismissed, setIsDismissed] = useState(false);
  const hasFetchedRef = useRef(false);

  useEffect(() => {
    try {
      if (sessionStorage.getItem(DISMISSED_STORAGE_KEY) === "1") {
        setIsDismissed(true);
      }
    } catch {}
  }, []);

  useEffect(() => {
    if (!isAllowedPage || isDismissed || hasFetchedRef.current) return;
    hasFetchedRef.current = true;

    fetch("/api/social-proof")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (Array.isArray(data?.events) && data.events.length > 0) {
          setEvents(shuffleEvents(data.events));
        }
      })
      .catch(() => {});
  }, [isAllowedPage, isDismissed]);

  useEffect(() => {
    if (!isAllowedPage || isDismissed || events.length === 0) {
      setIsVisible(false);
      return;
    }

    let cancelled = false;
    let showTimer: ReturnType<typeof setTimeout> | null = null;
    let hideTimer: ReturnType<typeof setTimeout> | null = null;

    const scheduleCycle = (delayMs: number, nextIdx: number) => {
      showTimer = setTimeout(() => {
        if (cancelled) return;
        setCurrentIdx(nextIdx);
        setIsVisible(true);

        const visibleDuration = randomBetween(5000, 6500);
        hideTimer = setTimeout(() => {
          if (cancelled) return;
          setIsVisible(false);
          // Pausa aleatoria orgánica entre alertas (11 s a 22 s)
          const nextDelay = randomBetween(11000, 22000);
          const upcomingIdx = nextIdx + 1;
          if (upcomingIdx >= events.length) {
            setEvents((prev) => shuffleEvents(prev));
            scheduleCycle(nextDelay, 0);
          } else {
            scheduleCycle(nextDelay, upcomingIdx);
          }
        }, visibleDuration);
      }, delayMs);
    };

    // Primera aparición aleatoria natural entre 3 s y 5.5 s
    scheduleCycle(randomBetween(3000, 5500), 0);

    return () => {
      cancelled = true;
      if (showTimer) clearTimeout(showTimer);
      if (hideTimer) clearTimeout(hideTimer);
    };
  }, [isAllowedPage, isDismissed, events]);

  if (!isAllowedPage || isDismissed || events.length === 0) {
    return null;
  }

  const current = events[currentIdx] || events[0];
  const isPurchase = current.kind === "purchase";

  const handleDismiss = () => {
    setIsVisible(false);
    setIsDismissed(true);
    try {
      sessionStorage.setItem(DISMISSED_STORAGE_KEY, "1");
    } catch {}
  };

  return (
    <div
      role="status"
      aria-live="polite"
      aria-atomic="true"
      className={`fixed bottom-20 left-2.5 sm:bottom-5 sm:left-5 z-40 w-[calc(100vw-88px)] max-w-[275px] sm:w-[320px] sm:max-w-[320px] transition-all duration-300 ease-out ${
        isVisible
          ? "opacity-100 translate-y-0 pointer-events-auto"
          : "opacity-0 translate-y-3 pointer-events-none"
      }`}
    >
      <div className="relative flex items-center gap-2 sm:gap-2.5 p-2 sm:p-2.5 rounded-xl sm:rounded-2xl bg-white border border-[#D1DBD6] shadow-[0_8px_24px_rgba(23,75,61,0.18)]">
        <span
          className={`w-7 h-7 sm:w-8 sm:h-8 rounded-lg sm:rounded-xl flex items-center justify-center shrink-0 shadow-xs ${
            isPurchase
              ? "bg-gradient-to-br from-[#DC2626] to-[#B91C1C] text-white"
              : "bg-gradient-to-br from-primary to-primary-600 text-[#F5C451]"
          }`}
        >
          {isPurchase ? (
            <Flame className="w-3.5 h-3.5 sm:w-4 sm:h-4 fill-current" />
          ) : (
            <Sparkles className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
          )}
        </span>

        <div className="flex-1 min-w-0 pr-5 space-y-0.5">
          <div className="flex items-center gap-1.5 min-w-0">
            <p className="text-[11px] sm:text-xs font-extrabold text-primary leading-tight truncate">
              {current.headline}
            </p>
            <span className="text-[9px] sm:text-[10px] font-semibold text-stone-400 shrink-0">
              · {current.timeAgo}
            </span>
          </div>
          <p className="text-[10px] sm:text-[11px] text-stone-700 leading-tight line-clamp-2">
            {current.body}
          </p>
        </div>

        <button
          type="button"
          onClick={handleDismiss}
          aria-label="Cerrar notificación"
          className="absolute top-1.5 right-1.5 w-5 h-5 rounded-full text-stone-400 hover:text-stone-700 hover:bg-cream-200/70 flex items-center justify-center transition-colors cursor-pointer"
        >
          <X className="w-3 h-3" />
        </button>
      </div>
    </div>
  );
}
