import React, { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { resolveCreatorPageDataBySlug } from "@/lib/creator-page-loader";
import { UnifiedPortraitCreatorClient } from "@/components/studio/UnifiedPortraitCreatorClient";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: { slug: string };
}): Promise<Metadata> {
  const data = await resolveCreatorPageDataBySlug(params.slug);
  if (!data) {
    return {
      title: "Crear retrato personalizado | Apolena",
    };
  }
  return {
    title: `${data.design.name} · Crear tu retrato | Apolena`,
    description: `Sube la foto de tu mascota y crea tu retrato personalizado estilo ${data.design.name} en segundos antes de pedirlo en lienzo Fine Art 300 DPI.`,
  };
}

export default async function CreatePortraitPage({
  params,
}: {
  params: { slug: string };
}) {
  const data = await resolveCreatorPageDataBySlug(params.slug);
  if (!data) {
    notFound();
  }

  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-white flex items-center justify-center">
          <div className="w-8 h-8 rounded-full border-2 border-primary border-t-transparent animate-spin" />
        </div>
      }
    >
      <UnifiedPortraitCreatorClient
        design={data.design}
        allDesigns={data.allDesigns}
        sizesByProductType={data.sizesByProductType}
        framesByProductType={data.framesByProductType}
        promoTitle={data.promoTitle}
        promoSubtitle={data.promoSubtitle}
        promoEndsAt={data.promoEndsAt}
        discountBadgeText={data.discountBadgeText}
        headerPromoBannerText={data.headerPromoBannerText}
      />
    </Suspense>
  );
}
