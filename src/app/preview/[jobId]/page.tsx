import React, { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { resolveCreatorPageDataByJobId } from "@/lib/creator-page-loader";
import { UnifiedPortraitCreatorClient } from "@/components/studio/UnifiedPortraitCreatorClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Vista previa de tu retrato | Apolena",
  description:
    "Revisa tu retrato personalizado, genera nuevas versiones o edita el estilo antes de personalizar tu cuadro.",
};

export default async function PreviewJobPage({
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
        initialJobId={data.jobId}
        initialStep={1}
      />
    </Suspense>
  );
}
