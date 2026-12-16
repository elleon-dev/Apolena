import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Pago No Completado",
  description: "Detalle del intento de pago y opciones para reintentar tu orden en Apolena.",
  robots: {
    index: false,
    follow: false,
  },
};

export default function CheckoutFailedLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
