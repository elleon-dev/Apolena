import type { Metadata } from "next";
import { Footer } from "@/components/Footer";
import { ProductSeoEnhancer } from "@/components/seo/ProductSeoEnhancer";

export const revalidate = 60;

export const metadata: Metadata = {
  title: "Cuadros Dúo (2 Mascotas Juntas) Personalizados en Perú",
  description:
    "Crea un cuadro personalizado con tus 2 mascotas juntas en un solo lienzo Fine Art a 300 DPI. Sube 2 fotos separadas o 1 foto grupal, elige qué mascota va a la izquierda y cuál a la derecha, y aprueba tu vista previa gratis antes de pagar. Delivery incluido en Lima.",
  keywords: [
    "cuadro de dos mascotas juntas",
    "cuadro duo perros peru",
    "cuadro duo gatos lima",
    "retrato personalizado dos mascotas",
    "cuadro de 2 perros personalizado",
    "regalo para dueños de dos perros peru",
    "Apolena Cuadros Duo",
  ],
  alternates: {
    canonical: "/products/cuadros-duo",
  },
  openGraph: {
    type: "website",
    locale: "es_PE",
    url: "/products/cuadros-duo",
    siteName: "Apolena Studio",
    title: "Cuadros Dúo (2 Mascotas Juntas) en Lienzo 300 DPI | Apolena Studio",
    description:
      "Inmortaliza a tus 2 mascotas juntas en estilos icónicos (Dinastía Inca, Alianza, Universitario, Magos, Star Wars, Halcones y más). Vista previa gratis antes de pagar.",
    images: [
      {
        url: "/images/services/cuadros-duo.webp",
        width: 1024,
        height: 1536,
        alt: "Cuadro Dúo personalizado de 2 mascotas juntas — Apolena Studio",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Cuadros Dúo (2 Mascotas Juntas) | Apolena Studio",
    description:
      "Sube 2 fotos o 1 foto grupal, elige el lado de cada mascota y aprueba tu Cuadro Dúo gratis antes de pedir. Envíos a todo el Perú.",
    images: ["/images/services/cuadros-duo.webp"],
    creator: "@apolenastudio",
  },
};

export default function CuadrosDuoLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <>
      {children}
      <ProductSeoEnhancer slug="cuadros-duo" />
      <Footer />
    </>
  );
}
