"use client";

import React, { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { Flame, Sparkles, X } from "lucide-react";
import type { SocialProofEventItem } from "@/app/api/social-proof/route";

const DISMISSED_STORAGE_KEY = "apolena_social_proof_dismissed";

const ALLOWED_PATHS = new Set([
  "/",
  "/products/cuadros-personalizados",
  "/products/fotolienzo",
  "/checkout",
]);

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
 * - Solo visible en páginas comerciales clave (Home, Estudios y Checkout).
 * - Respetuosa: se puede cerrar por sesión y no compite con el primer vistazo (espera 4.5s).
 */
export function LiveSocialProofToast() {
  const pathname = usePathname() || "";
  const isAllowedPage = ALLOWED_PATHS.has(pathname);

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

    // Primera aparición aleatoria natural entre 5 s y 9 s
    scheduleCycle(randomBetween(5000, 9000), 0);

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
      className={`fixed top-[104px] sm:top-[118px] left-3 sm:left-5 z-30 w-[calc(100vw-24px)] max-w-[310px] sm:max-w-[340px] transition-all duration-400 ease-out ${
        isVisible
          ? "opacity-100 translate-y-0 pointer-events-auto"
          : "opacity-0 -translate-y-3 pointer-events-none"
      }`}
    >
      <div className="relative flex items-start gap-3 p-3 sm:p-3.5 rounded-2xl bg-[#FFFBF2]/95 backdrop-blur-md border border-[#D9C7AE] shadow-[0_14px_34px_rgba(23,75,61,0.16)]">
        <span
          className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 shadow-xs ${
            isPurchase
              ? "bg-gradient-to-br from-[#DC2626] to-[#B91C1C] text-white"
              : "bg-gradient-to-br from-[#174B3D] to-[#0E2F26] text-[#f4dcab]"
          }`}
        >
          {isPurchase ? (
            <Flame className="w-4 h-4 fill-current" />
          ) : (
            <Sparkles className="w-4 h-4" />
          )}
        </span>

        <div className="flex-1 min-w-0 pr-4 space-y-0.5">
          <p className="text-xs font-extrabold text-[#174B3D] leading-tight truncate">
            {current.headline}
          </p>
          <p className="text-[11px] text-stone-700 leading-snug line-clamp-2">
            {current.body}
          </p>
          <span className="block text-[10px] font-semibold text-stone-400 pt-0.5">
            {current.timeAgo}
          </span>
        </div>

        <button
          type="button"
          onClick={handleDismiss}
          aria-label="Cerrar notificación"
          className="absolute top-2.5 right-2.5 w-6 h-6 rounded-full text-stone-400 hover:text-stone-700 hover:bg-cream-200/70 flex items-center justify-center transition-colors cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
