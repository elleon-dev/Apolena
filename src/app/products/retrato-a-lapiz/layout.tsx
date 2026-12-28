import type { Metadata } from "next";
import { Footer } from "@/components/Footer";
import { ProductSeoEnhancer } from "@/components/seo/ProductSeoEnhancer";

export const revalidate = 60;

export const metadata: Metadata = {
  title: "Retrato a Lápiz de Mascota Hiperrealista con Dedicatoria en Perú",
  description:
    "Convierte la foto real de tu perro o gato en un Retrato a Lápiz grafito hiperrealista (fiel a su pose y mirada real, 1 o más mascotas juntas) con nombre caligráfico y dedicatoria gratis a 300 DPI. Vista previa gratuita antes de pagar. Delivery incluido en Lima.",
  keywords: [
    "retrato a lapiz de mascota peru",
    "dibujo a lapiz de perro lima",
    "dibujo a grafito de gato peru",
    "retrato a lapiz perro con dedicatoria",
    "cuadro homenaje mascota fallecida peru",
    "regalo memorial perro gato lima",
    "Apolena Retrato a Lapiz",
  ],
  alternates: {
    canonical: "/products/retrato-a-lapiz",
  },
  openGraph: {
    type: "website",
    locale: "es_PE",
    url: "/products/retrato-a-lapiz",
    siteName: "Apolena Studio",
    title: "Retrato a Lápiz de Mascota (Grafito 300 DPI) | Apolena Studio",
    description:
      "Dibujo hiperrealista a grafito fiel a tu foto real (sin disfraces), con nombre caligráfico y dedicatoria opcional gratis. Apruebas tu retrato antes de pagar.",
    images: [
      {
        url: "/images/services/retrato-a-lapiz.webp",
        width: 1024,
        height: 1536,
        alt: "Retrato a Lápiz grafito hiperrealista de mascota con nombre — Apolena Studio",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Retrato a Lápiz Hiperrealista de Mascota | Apolena Studio",
    description:
      "Dibujo a grafito fiel a la foto real de tu mascota con nombre caligráfico y dedicatoria gratis. Delivery incluido en Lima y envíos a todo el Perú.",
    images: ["/images/services/retrato-a-lapiz.webp"],
    creator: "@apolenastudio",
  },
};

export default function RetratoLapizLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <>
      {children}
      <ProductSeoEnhancer slug="retrato-a-lapiz" />
      <Footer />
    </>
  );
}
