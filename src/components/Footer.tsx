"use client";

import React from "react";
import dynamic from "next/dynamic";
import Image from "next/image";
import Link from "next/link";
import { Instagram } from "lucide-react";

const FooterNewsletterForm = dynamic(
  () => import("@/components/FooterNewsletterForm"),
  {
    ssr: false,
    loading: () => (
      <div
        aria-hidden="true"
        className="flex flex-col sm:flex-row gap-2.5 opacity-60"
      >
        <div className="w-full h-11 rounded-full bg-white/[0.06] border border-white/15" />
        <div className="h-11 w-32 rounded-full bg-white/80 shrink-0" />
      </div>
    ),
  },
);

function TikTokIcon({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="currentColor"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <path d="M19.589 6.686a4.793 4.793 0 0 1-3.77-4.245V2h-3.445v13.672a2.896 2.896 0 0 1-5.201 1.743l-.002-.001.002.001a2.895 2.895 0 0 1 3.183-4.51v-3.5a6.329 6.329 0 0 0-5.394 6.27c0 3.5 2.841 6.341 6.341 6.341 3.5 0 6.341-2.841 6.341-6.341V8.71a8.19 8.19 0 0 0 4.945 1.637V6.892a4.82 4.82 0 0 1-2.999-.206z" />
    </svg>
  );
}

function FacebookIcon({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="currentColor"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <path d="M13.5 22v-8.2h2.76l.41-3.2H13.5V8.56c0-.93.26-1.56 1.59-1.56h1.7V4.14c-.29-.04-1.3-.14-2.47-.14-2.45 0-4.12 1.49-4.12 4.24v2.36H7.44v3.2h2.76V22h3.3z" />
    </svg>
  );
}

export function Footer() {
  const currentYear = new Date().getFullYear();

  return (
    <footer className="cv-auto w-full bg-[#0E1110] text-white pt-12 sm:pt-16 pb-[max(2rem,env(safe-area-inset-bottom))] sm:pb-10">
      <div className="max-w-7xl mx-auto px-4 sm:px-8 space-y-8 sm:space-y-10">
        {/* Fila 1: Newsletter */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-center">
          <div className="lg:col-span-5 space-y-2">
            <h2 className="font-serif italic text-2xl sm:text-3xl font-bold text-white tracking-tight leading-tight">
              Únete al club Apolena
            </h2>
            <p className="text-xs sm:text-sm text-white/65 leading-relaxed max-w-md">
              Entérate antes que nadie de nuevos diseños, descuentos especiales e
              ideas de regalo para quienes aman a sus mascotas.
            </p>
          </div>

          <div className="lg:col-span-7 lg:pl-8">
            <FooterNewsletterForm />
          </div>
        </div>

        {/* Fila 2: Marca + Redes + Columnas limpias de enlaces */}
        <div className="border-t border-white/10 pt-8 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10">
          {/* Marca y redes */}
          <div className="lg:col-span-4 flex flex-row lg:flex-col items-center lg:items-start justify-between lg:justify-start gap-4">
            <Link href="/" className="inline-block">
              <div className="relative w-24 h-12 sm:w-28 sm:h-14">
                <Image
                  src="/logo-light.png"
                  alt="Apolena — Retratos Personalizados de Mascotas"
                  fill
                  loading="lazy"
                  sizes="112px"
                  className="object-contain object-left"
                />
              </div>
            </Link>

            <div className="flex items-center gap-2.5">
              <a
                href="https://www.instagram.com/apolenastudio"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Instagram @apolenastudio"
                className="w-9 h-9 rounded-full border border-white/20 hover:border-white hover:bg-white/10 text-white/85 hover:text-white inline-flex items-center justify-center transition-colors"
              >
                <Instagram className="w-4 h-4" />
              </a>

              <a
                href="https://www.facebook.com/profile.php?id=61596492996732"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Facebook Apolena"
                className="w-9 h-9 rounded-full border border-white/20 hover:border-white hover:bg-white/10 text-white/85 hover:text-white inline-flex items-center justify-center transition-colors"
              >
                <FacebookIcon className="w-4 h-4" />
              </a>

              <a
                href="https://www.tiktok.com/@apolenastudio"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="TikTok @apolenastudio"
                className="w-9 h-9 rounded-full border border-white/20 hover:border-white hover:bg-white/10 text-white/85 hover:text-white inline-flex items-center justify-center transition-colors"
              >
                <TikTokIcon className="w-4 h-4" />
              </a>
            </div>
          </div>

          {/* Enlaces organizados */}
          <nav
            aria-label="Navegación del pie de página"
            className="lg:col-span-8 grid grid-cols-2 sm:grid-cols-3 gap-6 sm:gap-8"
          >
            {/* Tienda */}
            <div className="space-y-3">
              <h3 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-white/45">
                Tienda
              </h3>
              <ul className="space-y-2 text-xs sm:text-[13px] text-white/80">
                <li>
                  <Link
                    href="/productos/mas-vendidos"
                    className="hover:text-white transition-colors"
                  >
                    Los más vendidos
                  </Link>
                </li>
                <li>
                  <Link
                    href="/productos"
                    className="hover:text-white transition-colors"
                  >
                    Catálogo
                  </Link>
                </li>
                <li>
                  <Link
                    href="/productos/fotolienzo"
                    className="hover:text-white transition-colors"
                  >
                    Fotolienzo
                  </Link>
                </li>
              </ul>
            </div>

            {/* Apolena y Soporte */}
            <div className="space-y-3">
              <h3 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-white/45">
                Apolena
              </h3>
              <ul className="space-y-2 text-xs sm:text-[13px] text-white/80">
                <li>
                  <Link
                    href="/quienes-somos"
                    className="hover:text-white transition-colors"
                  >
                    Quiénes somos
                  </Link>
                </li>
                <li>
                  <Link
                    href="/track"
                    className="hover:text-white transition-colors"
                  >
                    Rastrear pedido
                  </Link>
                </li>
                <li>
                  <Link
                    href="/orders"
                    className="hover:text-white transition-colors"
                  >
                    Mis pedidos
                  </Link>
                </li>
                <li>
                  <Link
                    href="/contacto"
                    className="hover:text-white transition-colors"
                  >
                    Contacto
                  </Link>
                </li>
              </ul>
            </div>

            {/* Legal + Libro de Reclamaciones */}
            <div className="col-span-2 sm:col-span-1 space-y-3">
              <h3 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-white/45">
                Legal
              </h3>
              <ul className="space-y-2 text-xs sm:text-[13px] text-white/80">
                <li>
                  <Link
                    href="/privacidad"
                    className="hover:text-white transition-colors"
                  >
                    Política de privacidad
                  </Link>
                </li>
                <li>
                  <Link
                    href="/terminos"
                    className="hover:text-white transition-colors"
                  >
                    Términos y condiciones
                  </Link>
                </li>
              </ul>

              <div className="pt-1">
                <Link
                  href="/libro-de-reclamaciones"
                  aria-label="Libro de Reclamaciones"
                  className="inline-flex items-center rounded-lg bg-white px-2 py-1 hover:opacity-90 transition-opacity shadow-xs"
                >
                  <Image
                    src="/images/libro-reclamaciones.webp"
                    alt="Libro de Reclamaciones"
                    width={78}
                    height={45}
                    loading="lazy"
                    className="h-7 w-auto object-contain"
                  />
                </Link>
              </div>
            </div>
          </nav>
        </div>

        {/* Fila 3: Copyright e información fiscal */}
        <div className="border-t border-white/10 pt-5 pr-14 sm:pr-0 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px] sm:text-xs text-white/50">
          <p>
            © {currentYear} Apolena · RUC: 10487276958 · Jirón Vigil 265,
            Barranco, Lima, Perú
          </p>
          <p>apolenaperu@gmail.com · +51 993 920 853</p>
        </div>
      </div>
    </footer>
  );
}

export default Footer;
