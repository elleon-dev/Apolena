import type { Metadata } from "next";
import { Footer } from "@/components/Footer";
import { ProductSeoEnhancer } from "@/components/seo/ProductSeoEnhancer";

export const revalidate = 60;

export const metadata: Metadata = {
  title: "Cuadros Personalizados de Mascotas — Estilos Artísticos en Lienzo",
  description:
    "Crea y personaliza el retrato artístico de tu perro o gato en estilos de Realeza, Culturas, Personajes, Profesiones y Navidad. Impresión 300 DPI en bastidor 3D o marco de galería. Envío a todo el Perú.",
  keywords: [
    "cuadros personalizados de mascotas",
    "retratos artísticos de mascotas",
    "cuadro de perro rey",
    "cuadro de gato personalizado",
    "estilos personalizados apolena",
    "regalo personalizado mascota lima peru",
    "cuadro canvas mascota 300 dpi",
  ],
  alternates: {
    canonical: "/products/cuadros-personalizados",
  },
  openGraph: {
    type: "website",
    locale: "es_PE",
    url: "/products/cuadros-personalizados",
    siteName: "Apolena",
    title: "Estilos Personalizados para Mascotas en Lienzo | Apolena",
    description:
      "Transforma la foto de tu mascota en un cuadro artístico Fine Art a 300 DPI con bastidor 3D o marcos de galería. Delivery incluido en Lima Metropolitana.",
    images: [
      {
        url: "/og-image.jpg",
        width: 1200,
        height: 630,
        alt: "Estilos Personalizados de Cuadros para Mascotas Apolena",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Estilos Personalizados para Mascotas | Apolena",
    description:
      "Crea el retrato artístico de tu mascota en lienzo 300 DPI listo para colgar. Delivery incluido en Lima y envíos a todo el Perú.",
    images: ["/og-image.jpg"],
    creator: "@apolenastudio",
  },
};

export default function CuadrosPersonalizadosLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <>
      {children}
      <ProductSeoEnhancer slug="cuadros-personalizados" />
      <Footer />
    </>
  );
}
