import type { Metadata } from "next";
import { Footer } from "@/components/Footer";
import { ProductSeoEnhancer } from "@/components/seo/ProductSeoEnhancer";

export const revalidate = 60;

export const metadata: Metadata = {
  title: "Fotolienzo Personalizado de Mascotas en Perú (300 DPI)",
  description:
    "Imprime tu fotografía favorita de tu perro o gato en Fotolienzo Fine Art a 300 DPI. Orientación automática vertical, horizontal o cuadrada, bastidor 3D o marcos de galería y nombre opcional. Delivery incluido en Lima y envíos a todo el Perú.",
  keywords: [
    "fotolienzo peru",
    "fotolienzo lima",
    "fotolienzo personalizado",
    "fotolienzo de mascotas",
    "imprimir foto en lienzo lima",
    "cuadro fotolienzo canvas",
    "foto en bastidor de madera peru",
    "Apolena fotolienzo",
  ],
  alternates: {
    canonical: "/products/fotolienzo",
  },
  openGraph: {
    type: "website",
    locale: "es_PE",
    url: "/products/fotolienzo",
    siteName: "Apolena",
    title: "Fotolienzo Personalizado para Mascotas | Apolena",
    description:
      "Imprime tu fotografía real en lienzo de algodón 300 DPI listo para colgar. Adaptación automática vertical, horizontal o cuadrada. Delivery incluido en Lima.",
    images: [
      {
        url: "/images/fotolienzo/bastidor-3d.jpg",
        width: 760,
        height: 1140,
        alt: "Fotolienzo Personalizado de Mascota en Bastidor 3D Apolena",
      },
      {
        url: "/images/services/fotolienzo.jpg",
        width: 1200,
        height: 800,
        alt: "Fotolienzo Personalizado Apolena Perú",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Fotolienzo Personalizado para Mascotas | Apolena",
    description:
      "Convierte tu fotografía favorita en un Fotolienzo Fine Art a 300 DPI con bastidor 3D o marco de galería. Envíos a todo el Perú.",
    images: ["/images/fotolienzo/bastidor-3d.jpg"],
    creator: "@apolenastudio",
  },
};

export default function FotolienzoLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <>
      {children}
      <ProductSeoEnhancer slug="fotolienzo" />
      <Footer />
    </>
  );
}
