import Link from "next/link";
import type { Metadata } from "next";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { ArrowLeft, ArrowRight } from "lucide-react";

export const metadata: Metadata = {
  title: "Página no encontrada · Apolena",
  description:
    "La página que buscas no existe o fue movida. Explora el catálogo de Apolena.",
  robots: {
    index: false,
    follow: true,
  },
};

export default function NotFound() {
  return (
    <div className="min-h-screen flex flex-col bg-[#F6F8F7] text-[#111816]">
      <Header />

      <main className="flex-1 flex items-center justify-center px-4 py-14 sm:py-24">
        <div className="w-full max-w-md bg-white border border-[#E6ECE9] rounded-3xl shadow-xs px-7 py-10 sm:p-11 text-center space-y-6">
          <div className="space-y-2.5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-primary">
              Error 404
            </p>
            <h1 className="font-serif italic text-3xl sm:text-4xl font-bold text-[#111816] leading-tight">
              Página no encontrada
            </h1>
            <p className="text-xs sm:text-sm text-[#52605B] leading-relaxed max-w-xs mx-auto">
              El enlace que buscas pudo haber cambiado o ya no se encuentra
              disponible.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 pt-1">
            <Link
              href="/productos"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-full bg-primary hover:bg-primary-600 text-white text-sm font-semibold transition-colors"
            >
              <span>Explorar catálogo</span>
              <ArrowRight className="w-4 h-4" />
            </Link>

            <Link
              href="/"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-full bg-white hover:bg-[#F6F8F7] border border-[#E6ECE9] text-[#111816] text-sm font-semibold transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Inicio</span>
            </Link>
          </div>

          <div className="pt-4 border-t border-[#E6ECE9] flex items-center justify-center gap-4 text-xs font-semibold text-[#52605B]">
            <Link
              href="/track"
              className="hover:text-primary transition-colors"
            >
              Rastrear pedido
            </Link>
            <span className="text-[#CBD5D0]" aria-hidden="true">
              ·
            </span>
            <Link
              href="/contacto"
              className="hover:text-primary transition-colors"
            >
              Soporte
            </Link>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}
