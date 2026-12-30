import React from "react";
import { Camera, Eye, Sun, ZoomIn } from "lucide-react";

const PHOTO_TIPS = [
  {
    id: "lighting",
    icon: Sun,
    title: "Buena iluminación",
    description:
      "La luz natural del día en el rostro es mucho mejor que cualquier flash.",
  },
  {
    id: "eyes",
    icon: Eye,
    title: "Ojos a la cámara",
    description: "Una mirada directa le da alma y expresión al retrato.",
  },
  {
    id: "closeup",
    icon: ZoomIn,
    title: "Acércate",
    description: "La cabeza y los hombros llenan el encuadre con mayor detalle.",
  },
  {
    id: "sharp",
    icon: Camera,
    title: "Foto nítida",
    description:
      "Un enfoque nítido siempre supera a una foto movida o con filtros.",
  },
] as const;

export function PhotoTipsBand() {
  return (
    <section
      aria-label="Consejos para elegir la mejor foto"
      className="w-full bg-[#F6F8F7] border-t border-[#E6ECE9] py-14 sm:py-16 px-4 sm:px-6 lg:px-8"
    >
      <div className="max-w-5xl mx-auto text-center">
        <h2 className="font-serif text-[28px] sm:text-4xl font-bold tracking-tight text-[#111816]">
          Todo comienza con{" "}
          <span className="italic text-primary">tu foto.</span>
        </h2>
        <p className="mt-2.5 text-sm sm:text-[15px] text-stone-600 max-w-2xl mx-auto">
          Una mejor foto se traduce en mejores retratos: estos cuatro consejos
          marcan el 90% de la diferencia.
        </p>

        <div className="mt-9 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {PHOTO_TIPS.map((tip) => {
            const Icon = tip.icon;
            return (
              <div
                key={tip.id}
                className="rounded-2xl bg-white border border-[#E6ECE9] px-5 py-6 text-center shadow-[0_2px_12px_-6px_rgba(17,24,22,0.06)] flex flex-col items-center"
              >
                <span className="w-10 h-10 rounded-full bg-[#E8F3EE] text-primary flex items-center justify-center mb-3.5">
                  <Icon className="w-4 h-4 stroke-[2]" />
                </span>
                <h3 className="font-sans text-sm font-bold text-[#111816]">
                  {tip.title}
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-stone-500">
                  {tip.description}
                </p>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
