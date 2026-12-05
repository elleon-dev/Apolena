import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Portal de Socios e Influencers",
  description:
    "Consulta en vivo tus conversiones verificadas, comisiones acumuladas e historial de pagos en Apolena.",
  robots: {
    index: false,
    follow: false,
  },
};

export default function PartnerPortalLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
