"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";

/**
 * Barra CTA flotante exclusiva para móvil/tablet en el Home (UI editorial v2).
 * Aparece al salir del Hero y se oculta automáticamente al llegar al cierre final / Footer
 * para no superponerse con los botones finales ni con el newsletter.
 */
export default function MobileStickyHomeCta() {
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

  return (
    <div
      aria-hidden={!isVisible}
      className={`lg:hidden fixed inset-x-0 bottom-0 z-40 transition-all duration-300 ${
        isVisible
          ? "translate-y-0 opacity-100"
          : "translate-y-full opacity-0 pointer-events-none"
      }`}
    >
      <div className="bg-white/95 backdrop-blur-md border-t border-[#E6ECE9] px-4 pt-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-[0_-6px_20px_rgba(17,24,22,0.06)]">
        <div className="max-w-lg mx-auto">
          <Link
            href="/productos"
            tabIndex={isVisible ? 0 : -1}
            className="w-full h-12 inline-flex items-center justify-center gap-2 rounded-full bg-[#111816] hover:bg-[#1D2824] active:scale-[0.985] text-white px-6 text-[14.5px] font-semibold tracking-[-0.01em] shadow-xs transition-all"
          >
            <span>Ver a mi mascota gratis</span>
            <ArrowRight className="w-4 h-4 shrink-0" />
          </Link>
        </div>
      </div>
    </div>
  );
}
