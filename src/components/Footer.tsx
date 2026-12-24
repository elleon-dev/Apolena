"use client";

import React from "react";
import dynamic from "next/dynamic";
import Image from "next/image";
import Link from "next/link";
import { BookOpen, Instagram, ShieldCheck, Truck } from "lucide-react";

const FooterNewsletterForm = dynamic(
  () => import("@/components/FooterNewsletterForm"),
  {
    ssr: false,
    loading: () => (
      <div
        aria-hidden="true"
        className="flex flex-col sm:flex-row gap-2 opacity-60"
      >
        <div className="w-full h-9 rounded-full bg-[#11382D] border border-[#c6a26c]/30" />
        <div className="h-9 w-20 rounded-full bg-[#c6a26c]/70 shrink-0" />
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
    <footer className="cv-auto w-full bg-[#174B3D] text-white border-t border-[#c6a26c]/35 pt-10 sm:pt-14 pb-8 sm:pb-10">
      <div className="max-w-7xl mx-auto px-4 sm:px-8 space-y-8">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-start">
          {/* Columna 1: Marca y Redes */}
          <div className="md:col-span-4 space-y-3">
            <Link href="/" className="inline-block">
              <div className="relative w-24 h-16 sm:w-28 sm:h-20">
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
            <p className="text-xs text-white/80 leading-relaxed max-w-xs">
              Cuadros personalizados y Fotolienzos de tu mascota en lienzo
              canvas 100% algodón 300 DPI, listos para colgar.
            </p>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <a
                href="https://www.tiktok.com/@apolenastudio"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="TikTok @apolenastudio"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#11382D] hover:bg-[#0e2d24] border border-[#c6a26c]/40 text-white/90 text-xs font-semibold transition-all"
              >
                <TikTokIcon className="w-3.5 h-3.5 text-[#c6a26c]" />
                <span>TikTok</span>
              </a>

              <a
                href="https://www.instagram.com/apolenastudio"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Instagram @apolenastudio"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#11382D] hover:bg-[#0e2d24] border border-[#c6a26c]/40 text-white/90 text-xs font-semibold transition-all"
              >
                <Instagram className="w-3.5 h-3.5 text-[#c6a26c]" />
                <span>Instagram</span>
              </a>

              <a
                href="https://www.facebook.com/profile.php?id=61596492996732"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Facebook Apolena"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#11382D] hover:bg-[#0e2d24] border border-[#c6a26c]/40 text-white/90 text-xs font-semibold transition-all"
              >
                <FacebookIcon className="w-3.5 h-3.5 text-[#c6a26c]" />
                <span>Facebook</span>
              </a>
            </div>
          </div>

          {/* Columna 2: Enlaces esenciales */}
          <div className="md:col-span-5 grid grid-cols-3 gap-3 text-xs">
            <div className="space-y-2">
              <span className="font-bold text-[#c6a26c] uppercase tracking-wider block">
                Productos
              </span>
              <ul className="space-y-2 text-white/85">
                <li>
                  <Link
                    href="/products/cuadros-personalizados?step=1"
                    className="hover:text-[#c6a26c] transition-colors"
                  >
                    Estilos Personalizados
                  </Link>
                </li>
                <li>
                  <Link
                    href="/products/fotolienzo"
                    className="hover:text-[#c6a26c] transition-colors"
                  >
                    Fotolienzo
                  </Link>
                </li>
                <li>
                  <Link
                    href="/#como-funciona"
                    className="hover:text-[#c6a26c] transition-colors"
                  >
                    Cómo funciona
                  </Link>
                </li>
              </ul>
            </div>

            <div className="space-y-2">
              <span className="font-bold text-[#c6a26c] uppercase tracking-wider block">
                Soporte
              </span>
              <ul className="space-y-2 text-white/85">
                <li>
                  <Link
                    href="/track"
                    className="hover:text-[#c6a26c] transition-colors"
                  >
                    Rastrear pedido
                  </Link>
                </li>
                <li>
                  <Link
                    href="/contacto"
                    className="hover:text-[#c6a26c] transition-colors"
                  >
                    Contacto
                  </Link>
                </li>
                <li>
                  <Link
                    href="/orders"
                    className="hover:text-[#c6a26c] transition-colors"
                  >
                    Mis órdenes
                  </Link>
                </li>
              </ul>
            </div>

            <div className="space-y-2">
              <span className="font-bold text-[#c6a26c] uppercase tracking-wider block">
                Legal
              </span>
              <ul className="space-y-2 text-white/85">
                <li>
                  <Link
                    href="/terminos"
                    className="hover:text-[#c6a26c] transition-colors"
                  >
                    Términos y Condiciones
                  </Link>
                </li>
                <li>
                  <Link
                    href="/privacidad"
                    className="hover:text-[#c6a26c] transition-colors"
                  >
                    Política de Privacidad
                  </Link>
                </li>
                <li>
                  <Link
                    href="/terminos#cambios-y-devoluciones"
                    className="hover:text-[#c6a26c] transition-colors"
                  >
                    Cambios y Devoluciones
                  </Link>
                </li>
                <li>
                  <Link
                    href="/libro-de-reclamaciones"
                    className="inline-flex items-center gap-1.5 text-[#f0d59c] hover:text-white font-semibold transition-colors"
                  >
                    <BookOpen className="w-3.5 h-3.5 shrink-0" />
                    <span>Libro de Reclamaciones</span>
                  </Link>
                </li>
              </ul>
            </div>
          </div>

          {/* Columna 3: Suscripción diferida validada con react-hook-form + zod */}
          <div className="md:col-span-3 space-y-2.5">
            <span className="font-bold text-[#c6a26c] uppercase tracking-wider block text-xs">
              Ofertas exclusivas
            </span>
            <p className="text-xs text-white/80">
              Recibe descuentos y nuevos estilos antes que nadie.
            </p>
            <FooterNewsletterForm />
          </div>
        </div>

        {/* Franja de métodos de pago locales y envío */}
        <div className="border-t border-white/15 pt-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-white/75">
          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#e8d2a6]">
              <ShieldCheck className="w-3.5 h-3.5 text-[#c6a26c] shrink-0" />
              <span>Pagos verificados en Perú:</span>
            </span>
            {[
              "Visa",
              "Mastercard",
              "Amex",
              "Diners",
              "Yape",
              "Plin",
              "Transferencia BCP",
            ].map((method) => (
              <span
                key={method}
                className="px-2.5 py-0.5 rounded-full bg-[#11382D] border border-[#c6a26c]/35 text-[11px] font-semibold text-white/90"
              >
                {method}
              </span>
            ))}
          </div>

          <span className="inline-flex items-center justify-center sm:justify-end gap-1.5 text-[11px] text-white/80">
            <Truck className="w-3.5 h-3.5 text-[#c6a26c] shrink-0" />
            <span>Delivery incluido Lima · Envíos a todo el Perú</span>
          </span>
        </div>

        {/* Copyright e Información Fiscal Legal */}
        <div className="border-t border-white/10 pt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-center sm:text-left text-[11px] sm:text-xs text-white/70">
          <p>
            © {currentYear} Apolena · Titular: Aldo Ticlla Valiente · RUC:
            10487276958 · Jirón Vigil 265, Barranco, Lima, Perú
          </p>
          <p className="text-white/65">
            apolenaperu@gmail.com · +51 993 920 853
          </p>
        </div>
      </div>
    </footer>
  );
}

export default Footer;
