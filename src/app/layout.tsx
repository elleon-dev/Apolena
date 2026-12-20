import type { Metadata, Viewport } from "next";
import dynamic from "next/dynamic";
import Script from "next/script";
import {
  Plus_Jakarta_Sans,
  Playfair_Display,
  Kaushan_Script,
} from "next/font/google";
import "./globals.css";
import { AuthHashListener } from "@/components/AuthHashListener";
import { CouponUrlListener } from "@/components/CouponUrlListener";
import { CartProvider } from "@/components/CartProvider";

const LiveSocialProofToast = dynamic(
  () =>
    import("@/components/LiveSocialProofToast").then(
      (mod) => mod.LiveSocialProofToast,
    ),
  { ssr: false },
);
import { GoogleAnalytics } from "@/components/GoogleAnalytics";
import { MetaPixel } from "@/components/MetaPixel";
import { JsonLd } from "@/components/JsonLd";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { resolveAppUrl } from "@/lib/app-url";
import { resolvePublicTrackingConfig } from "@/lib/integrations-service";

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-jakarta",
  display: "swap",
});

const playfairDisplay = Playfair_Display({
  subsets: ["latin"],
  style: ["normal"],
  variable: "--font-playfair",
  display: "swap",
});

const kaushanScript = Kaushan_Script({
  subsets: ["latin"],
  weight: ["400"],
  variable: "--font-kaushan",
  display: "swap",
  preload: false,
});

const baseUrl = resolveAppUrl();

export const viewport: Viewport = {
  themeColor: "#174B3D",
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
};

export const metadata: Metadata = {
  metadataBase: new URL(baseUrl),
  title: {
    default:
      "Apolena — Cuadros Personalizados y Fotolienzos de Mascotas en Perú",
    template: "%s | Apolena",
  },
  description:
    "Crea cuadros personalizados de tu perro o gato en estilos artísticos o imprime tu foto favorita en Fotolienzo Fine Art a 300 DPI. Bastidor 3D y marcos de galería listos para colgar. Delivery incluido en Lima Metropolitana y envíos a todo el Perú.",
  applicationName: "Apolena",
  authors: [{ name: "Apolena", url: baseUrl }],
  generator: "Next.js",
  keywords: [
    "Apolena",
    "Apolena Studio",
    "cuadros personalizados de mascotas",
    "fotolienzo peru",
    "fotolienzo lima",
    "fotolienzo personalizado de mascotas",
    "imprimir foto en lienzo lima",
    "foto en canvas peru",
    "retratos de mascotas lima",
    "cuadros para perros",
    "cuadros para gatos",
    "lienzo bastidor mascotas",
    "arte de mascotas peru",
    "regalo para amantes de perros",
    "fine art 300 dpi mascotas",
    "cuadro personalizado lima peru",
  ],
  creator: "Apolena",
  publisher: "Apolena",
  alternates: {
    canonical: "/",
  },
  openGraph: {
    type: "website",
    locale: "es_PE",
    url: baseUrl,
    siteName: "Apolena",
    title:
      "Apolena — Cuadros Personalizados y Fotolienzos para Mascotas en Lienzo",
    description:
      "Estilos Personalizados y Fotolienzos 300 DPI con tu fotografía real. Lienzo tensado a mano en bastidor 3D o marcos de galería. Delivery incluido en Lima y envíos a todo el Perú.",
    images: [
      {
        url: "/og-image.jpg",
        width: 1200,
        height: 630,
        alt: "Cuadros Personalizados y Fotolienzos para Mascotas Apolena",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Apolena — Cuadros Personalizados y Fotolienzos de Mascotas",
    description:
      "Convierte la foto de tu mascota en un cuadro artístico o un Fotolienzo Fine Art 300 DPI. Delivery incluido en Lima Metropolitana.",
    images: ["/og-image.jpg"],
    creator: "@apolenastudio",
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  icons: {
    icon: [
      { url: "/icon.png", sizes: "32x32", type: "image/png" },
      { url: "/logo.png", sizes: "192x192", type: "image/png" },
    ],
    shortcut: "/logo.png",
    apple: "/logo.png",
  },
};

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const tracking = await resolvePublicTrackingConfig().catch(() => ({
    gtmId: process.env.NEXT_PUBLIC_GTM_ID?.trim() || "GTM-54JPQQK2",
    gaMeasurementId:
      process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID?.trim() || "G-QK22TGKT0M",
    metaPixelId: process.env.NEXT_PUBLIC_FACEBOOK_PIXEL_ID?.trim() || "",
  }));

  const cfBeaconToken =
    process.env.NEXT_PUBLIC_CLOUDFLARE_BEACON_TOKEN?.trim() ||
    "3ac21459c51d417cb4680cedf9f6c206";

  return (
    <html
      lang="es"
      className={`${plusJakartaSans.variable} ${playfairDisplay.variable} ${kaushanScript.variable}`}
    >
      <head>
        <link rel="preconnect" href="https://connect.facebook.net" />
        <link rel="dns-prefetch" href="https://connect.facebook.net" />
        <JsonLd />
      </head>
      <body className="bg-[#FFFBF2] text-[#141414] min-h-screen selection:bg-[#c6a26c]/30 selection:text-[#174B3D]">
        <MetaPixel pixelId={tracking.metaPixelId} />
        <GoogleAnalytics
          gtmId={tracking.gtmId}
          gaMeasurementId={tracking.gaMeasurementId}
        />
        <AuthHashListener />
        <CouponUrlListener />
        <CartProvider>{children}</CartProvider>
        <LiveSocialProofToast />
        <SpeedInsights />
        {cfBeaconToken && (
          <Script
            id="cloudflare-web-analytics"
            src="https://static.cloudflareinsights.com/beacon.min.js"
            type="module"
            strategy="afterInteractive"
            data-cf-beacon={JSON.stringify({ token: cfBeaconToken })}
          />
        )}
      </body>
    </html>
  );
}
