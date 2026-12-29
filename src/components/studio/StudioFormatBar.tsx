"use client";

import React from "react";
import Link from "next/link";
import { Frame, LayoutGrid, Pencil, Sparkles, Users } from "lucide-react";

export type ActiveStudioFormat =
  | "cuadros-personalizados"
  | "cuadros-duo"
  | "retrato-a-lapiz"
  | "fotolienzo";

interface StudioFormatBarProps {
  active: ActiveStudioFormat;
}

const FORMAT_ITEMS: Array<{
  id: ActiveStudioFormat;
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    id: "cuadros-personalizados",
    label: "Estilos 1 Mascota",
    href: "/products/cuadros-personalizados",
    icon: Sparkles,
  },
  {
    id: "cuadros-duo",
    label: "2 Mascotas (Dúo)",
    href: "/products/cuadros-duo",
    icon: Users,
  },
  {
    id: "retrato-a-lapiz",
    label: "Retrato a Lápiz",
    href: "/products/retrato-a-lapiz",
    icon: Pencil,
  },
  {
    id: "fotolienzo",
    label: "Fotolienzo",
    href: "/products/fotolienzo",
    icon: Frame,
  },
];

/**
 * Barra superior unificada y discreta para cambiar entre formatos de Apolena Studio
 * sin perder la foto de sesión recién subida.
 */
export function StudioFormatBar({ active }: StudioFormatBarProps) {
  return (
    <nav
      aria-label="Cambiar formato de cuadro"
      className="w-full max-w-6xl mx-auto px-3 sm:px-6 pt-2 pb-1"
    >
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-1">
        {FORMAT_ITEMS.map((item) => {
          const Icon = item.icon;
          const isCurrent = item.id === active;
          return (
            <Link
              key={item.id}
              href={item.href}
              aria-current={isCurrent ? "page" : undefined}
              className={`shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] sm:text-xs font-bold transition-colors border ${
                isCurrent
                  ? "bg-[#174B3D] text-[#f4dcab] border-[#174B3D] shadow-2xs"
                  : "bg-white/90 text-stone-600 border-[#E8DEC8] hover:border-[#174B3D]/40 hover:text-[#174B3D]"
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span>{item.label}</span>
            </Link>
          );
        })}
        <Link
          href="/products"
          className="shrink-0 ml-auto inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] sm:text-xs font-semibold bg-cream-100/80 hover:bg-cream-200 text-stone-700 border border-transparent transition-colors"
        >
          <LayoutGrid className="w-3.5 h-3.5 shrink-0" />
          <span>Todos los estilos</span>
        </Link>
      </div>
    </nav>
  );
}
