import { NextRequest, NextResponse } from "next/server";
import {
  getCommunityCreationsForTarget,
  MAX_COMMUNITY_CREATIONS_TO_DISPLAY,
  MIN_COMMUNITY_CREATIONS_TO_DISPLAY,
} from "@/lib/community-creations";

export const revalidate = 120;

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const templateId = searchParams.get("templateId")?.trim() || null;
  const productType = searchParams.get("productType")?.trim() || null;
  const label = searchParams.get("label")?.trim() || undefined;
  const rawLimit = Number(
    searchParams.get("limit") || String(MAX_COMMUNITY_CREATIONS_TO_DISPLAY),
  );
  const limit = Number.isFinite(rawLimit)
    ? Math.min(
        MAX_COMMUNITY_CREATIONS_TO_DISPLAY,
        Math.max(MIN_COMMUNITY_CREATIONS_TO_DISPLAY, Math.floor(rawLimit)),
      )
    : MAX_COMMUNITY_CREATIONS_TO_DISPLAY;

  if (!templateId && !productType) {
    return NextResponse.json(
      { items: [], total: 0, minRequired: MIN_COMMUNITY_CREATIONS_TO_DISPLAY },
      { status: 400 },
    );
  }

  const items = await getCommunityCreationsForTarget({
    templateId,
    productType,
    label,
    limit,
  });

  return NextResponse.json(
    {
      items,
      total: items.length,
      minRequired: MIN_COMMUNITY_CREATIONS_TO_DISPLAY,
    },
    {
      headers: {
        "Cache-Control": "public, s-maxage=120, stale-while-revalidate=300",
      },
    },
  );
}
