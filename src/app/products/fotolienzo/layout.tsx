import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Fotolienzo Personalizado de Mascotas",
  description:
    "Sube tu fotografía favorita en alta calidad e imprímela en lienzo de tela canvas a 300 DPI con bastidor o marco elegante, adaptada automáticamente a su orientación.",
  openGraph: {
    title: "Fotolienzo Personalizado para Mascotas | Apolena",
    description:
      "Convierte tu fotografía favorita en un cuadro sobre lienzo de tela canvas listo para colgar. Delivery incluido en Lima Metropolitana.",
    images: ["/images/services/fotolienzo.jpg"],
  },
};

export default function FotolienzoLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
