import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Quiénes Somos — Estudio de Cuadros Personalizados de Mascotas en Perú",
  description:
    "Conoce a Apolena Studio: transformamos fotografías de perros y gatos en cuadros personalizados, Cuadros Dúo, Retratos a Lápiz y Fotolienzos Fine Art 300 DPI con delivery en Lima y envíos a todo el Perú.",
  alternates: {
    canonical: "/quienes-somos",
  },
  openGraph: {
    type: "website",
    locale: "es_PE",
    url: "/quienes-somos",
    siteName: "Apolena Studio",
    title: "Quiénes Somos — Apolena Studio Perú",
    description:
      "Celebramos el amor por las mascotas con cuadros personalizados en lienzo Fine Art a 300 DPI, vista previa gratis antes de pagar y entrega en todo el Perú.",
    images: [
      {
        url: "/og-image.jpg",
        width: 1200,
        height: 630,
        alt: "Apolena Studio — Quiénes Somos",
      },
    ],
  },
};

export default function QuienesSomosLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
