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
import { resolveSupabaseStorageOrigin } from "@/lib/image-delivery";
import { resolvePublicTrackingConfig } from "@/lib/integrations-service";

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-jakarta",
  display: "swap",
});

const playfairDisplay = Playfair_Display({
  subsets: ["latin"],
  style: ["normal", "italic"],
  variable: "--font-playfair",
  display: "swap",
});

const kaushanScript = Kaushan_Script({
  subsets: ["latin"],
  weight: ["400"],
  variable: "--font-kaushan",
  display: "swap",
});

const baseUrl = resolveAppUrl();

export const viewport: Viewport = {
  themeColor: "#174634",
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
};

export const metadata: Metadata = {
  metadataBase: new URL(baseUrl),
  title: {
    default:
      "Cuadros Personalizados y Productos Personalizados para Mascotas | Apolena",
    template: "%s | Apolena",
  },
  description:
    "Cuadros personalizados y productos personalizados para mascotas en Perú: retratos de perros y gatos, cuadros dúo (2 mascotas), retrato a lápiz y fotolienzo 300 DPI. Vista previa gratis antes de pagar y delivery incluido en Lima.",
  applicationName: "Apolena",
  authors: [{ name: "Apolena Studio", url: baseUrl }],
  generator: "Next.js",
  keywords: [
    "cuadros personalizados",
    "productos personalizados para mascotas",
    "cuadros personalizados para mascotas",
    "cuadros personalizados peru",
    "cuadros personalizados lima",
    "productos personalizados mascotas peru",
    "regalos personalizados para mascotas",
    "Apolena",
    "Apolena Studio",
    "cuadro de dos mascotas juntas",
    "cuadro duo perros gatos peru",
    "retrato a lapiz de mascota peru",
    "dibujo a lapiz de perro lima",
    "fotolienzo peru",
    "fotolienzo personalizado de mascotas",
    "imprimir foto en lienzo lima",
    "cuadros para perros",
    "cuadros para gatos",
  ],
  creator: "Apolena Studio",
  publisher: "Apolena Studio",
  category: "shopping",
  alternates: {
    canonical: "/",
    languages: {
      "es-PE": "/",
      es: "/",
    },
  },
  openGraph: {
    type: "website",
    locale: "es_PE",
    url: baseUrl,
    siteName: "Apolena",
    title:
      "Cuadros Personalizados y Productos Personalizados para Mascotas | Apolena",
    description:
      "Crea cuadros personalizados y productos personalizados para mascotas en lienzo Fine Art 300 DPI: Estilos Personalizados, Cuadros Dúo (2 mascotas), Retrato a Lápiz y Fotolienzo. Vista previa gratis y delivery incluido en Lima.",
    images: [
      {
        url: "/og-image.jpg",
        width: 1200,
        height: 630,
        alt: "Apolena — Cuadros Personalizados y Productos Personalizados para Mascotas en Perú",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title:
      "Cuadros Personalizados y Productos para Mascotas | Apolena",
    description:
      "Cuadros personalizados, Cuadros Dúo (2 mascotas), Retrato a Lápiz y Fotolienzo 300 DPI. Vista previa gratis antes de pagar y delivery incluido en Lima.",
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
  ...(process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION?.trim()
    ? {
        verification: {
          google: process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION.trim(),
        },
      }
    : {}),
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
  const supabaseOrigin = resolveSupabaseStorageOrigin();

  return (
    <html
      lang="es"
      className={`${plusJakartaSans.variable} ${playfairDisplay.variable} ${kaushanScript.variable}`}
    >
      <head>
        {supabaseOrigin && (
          <>
            <link
              rel="preconnect"
              href={supabaseOrigin}
              crossOrigin="anonymous"
            />
            <link rel="dns-prefetch" href={supabaseOrigin} />
          </>
        )}
        <link rel="preconnect" href="https://connect.facebook.net" />
        <link rel="dns-prefetch" href="https://connect.facebook.net" />
        <link
          rel="alternate"
          type="text/plain"
          title="Apolena Studio LLMs Guide"
          href="/llms.txt"
        />
        <JsonLd />
      </head>
      <body className="bg-white text-[#111816] min-h-screen selection:bg-[#D99B26]/20 selection:text-primary">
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
