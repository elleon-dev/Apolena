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
      className="cv-auto w-full pb-12 sm:pb-16 lg:pb-20 px-4 sm:px-6 lg:px-8 bg-[#FFFBF2]"
    >
      <div className="max-w-5xl mx-auto">
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#174B3D] via-[#123B30] to-[#0D2B23] text-white border border-[#c6a26c]/50 shadow-[0_20px_50px_rgba(23,75,61,0.2)] px-6 py-9 sm:px-10 sm:py-12 text-center">
          {/* Halo sutil decorativo */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 w-80 h-80 rounded-full bg-[#c6a26c]/15 blur-3xl"
          />

          <div className="relative z-10 max-w-2xl mx-auto space-y-4 sm:space-y-5">
            <div className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-white/10 border border-[#e6c88e]/45 text-[#f4dcab] text-[10.5px] sm:text-xs font-bold uppercase tracking-[0.12em]">
              <Sparkles className="w-3.5 h-3.5 text-[#f0d59c] shrink-0" />
              <span>
                {promoBadgeLabel
                  ? `${promoCampaignLabel || "Oferta activa"} (${promoBadgeLabel}) · Vista previa gratis`
                  : "Sin riesgo · Vista previa gratis en segundos"}
              </span>
            </div>

            <h2 className="font-serif text-[26px] sm:text-4xl font-bold leading-[1.12] tracking-tight text-white">
              ¿Listo para ver a tu mascota hecha obra de arte?
            </h2>

            <p className="text-xs sm:text-base text-white/85 leading-relaxed max-w-xl mx-auto">
              Sube una foto desde tu celular, recibe 2 propuestas gratis en
              segundos y decide solo si te enamora. Cuadros desde{" "}
              {hasPromo && originalFromPricePen ? (
                <>
                  <span className="line-through text-white/55 tabular-nums">
                    S/ {formatPenShort(originalFromPricePen)}
                  </span>{" "}
                  <strong className="text-[#f4dcab] font-extrabold tabular-nums">
                    S/ {formatPenShort(fromPricePen)}
                  </strong>
                </>
              ) : (
                <strong className="text-[#f4dcab] font-extrabold tabular-nums">
                  S/ {formatPenShort(fromPricePen)}
                </strong>
              )}
              .
            </p>

            {/* Botones de acción duales */}
            <div className="pt-1 flex flex-col sm:flex-row items-center justify-center gap-3">
              <Link
                href="/products/cuadros-personalizados?step=1"
                className="w-full sm:w-auto min-h-[50px] inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-full bg-[#FFFBF2] hover:bg-[#f6ecd7] text-[#174B3D] text-sm sm:text-base font-extrabold shadow-lg border border-[#e6c88e] active:scale-[0.98] transition-all group"
              >
                <Sparkles className="w-4 h-4 text-[#94713F] shrink-0" />
                <span>Ver a mi mascota en cuadro GRATIS</span>
                <ArrowRight className="w-4 h-4 shrink-0 transition-transform group-hover:translate-x-1" />
              </Link>

              <Link
                href="/products/fotolienzo"
                className="w-full sm:w-auto min-h-[46px] inline-flex items-center justify-center gap-2 px-6 py-3 rounded-full bg-white/10 hover:bg-white/18 text-white text-xs sm:text-sm font-bold border border-white/25 transition-all"
              >
                <span>Imprimir foto real (Fotolienzo)</span>
              </Link>
            </div>

            {/* Garantías breves */}
            <div className="pt-2 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-[11px] sm:text-xs font-semibold text-[#e8d2a6]">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#c6a26c] shrink-0" />
                <span>No pagas hasta aprobar tu diseño</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Truck className="w-3.5 h-3.5 text-[#c6a26c] shrink-0" />
                <span>Delivery incluido Lima</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-[#c6a26c] shrink-0" />
                <span>Yape · Plin · BCP</span>
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
