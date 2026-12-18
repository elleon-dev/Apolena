"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Sparkles } from "lucide-react";

interface MobileStickyHomeCtaProps {
  promoBadge?: string | null;
}

/**
 * Barra CTA flotante exclusiva para móvil/tablet en el Home.
 * Aparece al salir del Hero y se oculta automáticamente al llegar al cierre final / Footer
 * para no superponerse con los botones finales ni con el newsletter.
 */
export default function MobileStickyHomeCta({
  promoBadge = null,
}: MobileStickyHomeCtaProps) {
  const [pastHero, setPastHero] = useState(false);
  const [nearBottomCta, setNearBottomCta] = useState(false);

  useEffect(() => {
    const handleScroll = () => {
      setPastHero(window.scrollY > 440);
    };
    handleScroll();
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return;
    const targets = [
      document.getElementById("cierre-conversion"),
      document.querySelector("footer"),
    ].filter((el): el is HTMLElement => Boolean(el));

    if (targets.length === 0) return;

    const visibleSet = new Set<Element>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            visibleSet.add(entry.target);
          } else {
            visibleSet.delete(entry.target);
          }
        }
        setNearBottomCta(visibleSet.size > 0);
      },
      { threshold: 0.05 },
    );

    targets.forEach((t) => observer.observe(t));
    return () => observer.disconnect();
  }, []);

  const isVisible = pastHero && !nearBottomCta;
  const cleanBadge = promoBadge ? promoBadge.replace(/^-/, "") : null;

  return (
    <div
      aria-hidden={!isVisible}
      className={`lg:hidden fixed inset-x-0 bottom-0 z-40 transition-all duration-300 ${
        isVisible
          ? "translate-y-0 opacity-100"
          : "translate-y-full opacity-0 pointer-events-none"
      }`}
    >
      <div className="bg-[#FFFBF2]/95 backdrop-blur-md border-t border-[#E8DEC8] px-4 pt-2.5 pb-[max(0.7rem,env(safe-area-inset-bottom))] shadow-[0_-8px_24px_rgba(23,75,61,0.12)]">
        <div className="max-w-lg mx-auto">
          <Link
            href="/products/cuadros-personalizados?step=1"
            tabIndex={isVisible ? 0 : -1}
            className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-full bg-[#174B3D] hover:bg-[#0E2F26] active:scale-[0.98] text-white px-5 py-2.5 text-sm font-bold shadow-md border border-[#d9b574]/70 transition-all"
          >
            <Sparkles className="w-4 h-4 text-[#f0d59c] shrink-0" />
            <span>Ver a mi mascota GRATIS</span>
            {cleanBadge && (
              <span className="px-2 py-0.5 rounded-full bg-[#DC2626] text-white text-[10px] font-extrabold leading-none">
                -{cleanBadge}
              </span>
            )}
            <ArrowRight className="w-4 h-4 shrink-0" />
          </Link>
        </div>
      </div>
    </div>
  );
}
