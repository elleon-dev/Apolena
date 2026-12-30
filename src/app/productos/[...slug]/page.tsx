import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import ProductsCatalogClient from "@/components/ProductsCatalogClient";
import { loadProductsCatalogData } from "@/lib/products-catalog-loader";
import { resolveCatalogRouteFromSegments } from "@/lib/catalog-routes";

export const revalidate = 60;

interface ProductosSlugPageProps {
  params: { slug: string[] };
}

export async function generateMetadata({
  params,
}: ProductosSlugPageProps): Promise<Metadata> {
  const data = await loadProductsCatalogData();
  const resolved = resolveCatalogRouteFromSegments(
    params.slug || [],
    data.allPortraitCategories,
  );
  if (!resolved.valid) {
    return { title: "Catálogo | Apolena" };
  }

  const catName = resolved.audience
    ? data.allPortraitCategories.find((c) => c.id === resolved.audience)?.name
    : null;
  const subName = resolved.subcategory
    ? data.allPortraitCategories.find((c) => c.id === resolved.subcategory)
        ?.name
    : null;

  const resolvedThemeTitle =
    resolved.themeCategory === "__collections__"
      ? "Colecciones"
      : resolved.themeCategory;

  const titleParts = [
    subName || catName || resolvedThemeTitle,
    resolved.collection === "bestsellers" ? "Los más vendidos" : null,
    "Cuadros Personalizados para Mascotas",
  ].filter(Boolean);

  const canonicalPath = `/productos/${(params.slug || []).join("/")}`;
  return {
    title: titleParts.join(" — "),
    description: `Explora nuestros retratos personalizados de ${(subName || catName || resolvedThemeTitle || "mascotas").toLowerCase()} en Apolena Perú. Vista previa gratis y delivery incluido en Lima.`,
    alternates: { canonical: canonicalPath },
  };
}

export default async function ProductosCategorySlugPage({
  params,
}: ProductosSlugPageProps) {
  const data = await loadProductsCatalogData();
  const resolved = resolveCatalogRouteFromSegments(
    params.slug || [],
    data.allPortraitCategories,
  );

  if (!resolved.valid) {
    notFound();
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F8F7] text-[#111816]">
      <Header />
      <ProductsCatalogClient
        initialItems={data.initialItems}
        themeFacets={data.themeFacets}
        hasAnyDiscount={data.hasAnyDiscount}
        audienceItems={data.audienceItems}
        subcategoriesByParent={data.subcategoriesByParent}
        fallbackDiscountText={data.fallbackDiscountText}
        promoBannerText={data.promoBannerText}
        initialCollection={resolved.collection}
        initialAudience={resolved.audience}
        initialSubcategory={resolved.subcategory}
        initialCategory={resolved.themeCategory}
      />
      <Footer />
    </div>
  );
}
