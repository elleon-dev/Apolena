import React, { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { resolveCreatorPageDataByJobId } from "@/lib/creator-page-loader";
import { UnifiedPortraitCreatorClient } from "@/components/studio/UnifiedPortraitCreatorClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Personaliza tu cuadro | Apolena",
  description:
    "Elige el marco, tamaño y nombre caligráfico para tu cuadro personalizado en lienzo Fine Art 300 DPI.",
};

export default async function CustomizeJobPage({
  params,
}: {
  params: { jobId: string };
}) {
  const data = await resolveCreatorPageDataByJobId(params.jobId);
  if (!data) {
    notFound();
  }

  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#F2F4F3] flex items-center justify-center">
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
        initialJobId={data.jobId}
        initialStep={2}
      />
    </Suspense>
  );
}
