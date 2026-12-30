import type { Metadata } from "next";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import { resolveAppUrl } from "@/lib/app-url";
import ProductsCatalogClient from "@/components/ProductsCatalogClient";
import { loadProductsCatalogData } from "@/lib/products-catalog-loader";

// ISR cada 60s + revalidación inmediata desde Dashboard admin
export const revalidate = 60;

export const metadata: Metadata = {
  title: "Catálogo de Cuadros y Productos Personalizados para Mascotas",
  description:
    "Explora todos los cuadros personalizados para mascotas en Perú: retratos para perros, gatos, múltiples mascotas y dueños con su mascota. Vista previa gratis y delivery incluido en Lima.",
  alternates: {
    canonical: "/products",
  },
};

export default async function ProductsCatalogPage() {
  const data = await loadProductsCatalogData();
  const baseUrl = resolveAppUrl();

  const collectionJsonLd = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    "@id": `${baseUrl}/products#collection`,
    url: `${baseUrl}/products`,
    name: "Catálogo de Cuadros y Productos Personalizados para Mascotas — Apolena",
    description:
      "Colección oficial de cuadros personalizados de mascotas en Perú: retratos artísticos en lienzo 300 DPI.",
    inLanguage: "es-PE",
    mainEntity: {
      "@id": `${baseUrl}/#products`,
    },
  };
  const breadcrumbJsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Inicio", item: baseUrl },
      {
        "@type": "ListItem",
        position: 2,
        name: "Productos",
        item: `${baseUrl}/products`,
      },
    ],
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F8F7] text-[#111816]">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(collectionJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
      <Header />
      <ProductsCatalogClient
        initialItems={data.initialItems}
        themeFacets={data.themeFacets}
        hasAnyDiscount={data.hasAnyDiscount}
        audienceItems={data.audienceItems}
        subcategoriesByParent={data.subcategoriesByParent}
        fallbackDiscountText={data.fallbackDiscountText}
        promoBannerText={data.promoBannerText}
      />
      <Footer />
    </div>
  );
}
