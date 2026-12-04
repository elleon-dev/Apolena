import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Orden Confirmada",
  description: "Confirmación oficial de tu pedido personalizado en Apolena.",
  robots: {
    index: false,
    follow: false,
  },
};

export default function CheckoutSuccessLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
