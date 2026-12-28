import type { Metadata } from "next";

export const metadata: Metadata = {
  title: {
    default: "Catálogo de Cuadros y Productos Personalizados para Mascotas | Apolena",
    template: "%s | Apolena",
  },
  description:
    "Explora los 4 formatos oficiales de Apolena Studio en Perú: Estilos Personalizados (30+ personajes), Cuadros Dúo para 2 mascotas juntas, Retrato a Lápiz con dedicatoria y Fotolienzo 300 DPI. Vista previa gratis antes de pagar.",
  keywords: [
    "catalogo cuadros mascotas peru",
    "cuadros personalizados perros gatos lima",
    "cuadros duo 2 mascotas",
    "retrato a lapiz mascota peru",
    "fotolienzo personalizado peru",
    "Apolena Studio productos",
  ],
  alternates: {
    canonical: "/products",
  },
  openGraph: {
    type: "website",
    locale: "es_PE",
    url: "/products",
    siteName: "Apolena Studio",
    title: "Todos los Productos y Estilos para Mascotas | Apolena Studio",
    description:
      "Estilos Personalizados, Cuadros Dúo (2 Mascotas), Retrato a Lápiz y Fotolienzo Fine Art 300 DPI. Delivery incluido en Lima y envíos a todo el Perú.",
    images: [
      {
        url: "/og-image.jpg",
        width: 1200,
        height: 630,
        alt: "Catálogo de Cuadros Personalizados de Mascotas Apolena Studio",
      },
    ],
  },
};

export default function ProductsCatalogLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
