import React from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle2, ShieldCheck, Sparkles, Truck } from "lucide-react";

interface HomeFinalCtaSectionProps {
  fromPricePen?: number;
  originalFromPricePen?: number | null;
  promoBadgeLabel?: string | null;
  promoCampaignLabel?: string | null;
}

function formatPenShort(amount: number): string {
  return Number.isInteger(amount) ? String(amount) : amount.toFixed(2);
}

/**
 * Cierre final de conversión pre-Footer.
 * Captura al visitante inmediatamente después de resolver sus objeciones en el FAQ.
 */
export default function HomeFinalCtaSection({
  fromPricePen = 160,
  originalFromPricePen = null,
  promoBadgeLabel = null,
  promoCampaignLabel = null,
}: HomeFinalCtaSectionProps) {
  const hasPromo = Boolean(
    originalFromPricePen && originalFromPricePen > fromPricePen,
  );

  return (
    <section
      id="cierre-conversion"
      aria-label="Comienza a crear tu cuadro personalizado"
      className="cv-auto w-full py-12 sm:py-16 px-4 sm:px-6 lg:px-8 bg-white"
    >
      <div className="max-w-4xl mx-auto">
        <div className="relative overflow-hidden rounded-3xl bg-primary-600 text-white px-6 py-10 sm:px-12 sm:py-14 text-center">
          <div className="relative z-10 max-w-xl mx-auto space-y-5">
            <h2 className="font-serif text-[28px] sm:text-4xl font-bold leading-tight tracking-tight text-white">
              ¿Listo para ver a tu mascota hecha{" "}
              <span className="text-[#F5C451]">arte</span>?
            </h2>

            <p className="text-sm sm:text-base text-white/80 leading-relaxed">
              Sube una foto y mira tu vista previa gratis en segundos.
            </p>

            <div className="pt-1 flex justify-center">
              <Link
                href="/crear/nuevo"
                className="inline-flex items-center justify-center gap-2 px-8 py-3.5 rounded-full bg-white hover:bg-[#F5C451] text-[#111816] text-sm sm:text-base font-bold shadow-sm active:scale-[0.98] transition-all"
              >
                <span>Sube tu foto gratis</span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
