import { NextResponse } from "next/server";
import { prisma, isDatabaseConfigured } from "@/lib/prisma";
import {
  getCharacterEngagementStats,
  getCharacterManualOrder,
  sortCharactersByPriority,
} from "@/lib/character-engagement";
import { getCharacterShowcaseMap } from "@/lib/character-showcase";
import { parseCharacterVariantUrls } from "@/lib/character-variants";

export const dynamic = "force-dynamic";

export async function GET() {
  if (isDatabaseConfigured()) {
    try {
      const [rows, engagementMap, pinnedSlugs, lifestyleRows, showcaseMap] =
        await Promise.all([
          prisma.characterTemplate.findMany({
            where: { is_available: true },
            orderBy: [{ created_at: "desc" }],
          }),
          getCharacterEngagementStats(),
          getCharacterManualOrder(),
          prisma
            .$queryRaw<
              Array<{ slug: string; lifestyle_preview_url: string | null }>
            >`SELECT slug, lifestyle_preview_url FROM character_templates`
            .catch(
              () =>
                [] as Array<{
                  slug: string;
                  lifestyle_preview_url: string | null;
                }>,
            ),
          getCharacterShowcaseMap(),
        ]);
      const lifestyleMap = new Map(
        lifestyleRows.map((row) => [
          row.slug,
          row.lifestyle_preview_url || "",
        ]),
      );
      const sortedRows = sortCharactersByPriority(
        rows.map((c) => ({ ...c, id: c.slug, createdAt: c.created_at })),
        engagementMap,
        pinnedSlugs,
      );
      return NextResponse.json({
        success: true,
        fromDatabase: true,
        count: sortedRows.length,
        templates: sortedRows.map((c) => {
          const variantUrls = parseCharacterVariantUrls(
            c.lifestyle_preview_url || lifestyleMap.get(c.slug) || "",
          );
          return {
            id: c.slug,
            name: c.name,
            characterTitle: c.character_title || "",
            universe: c.universe,
            description: c.description || "",
            characterImageUrl: c.character_image_url,
            maskUrl: c.mask_url || "",
            fusionSampleUrl: c.fusion_sample_url || c.character_image_url || "",
            lifestylePreviewUrl: variantUrls[0] || "",
            variantPreviewUrls: variantUrls,
            showcaseImages: (
              showcaseMap[c.slug.trim().toLowerCase()] || []
            ).map((e) => e.imageUrl),
            accentColor: c.accent_color || "bg-terracotta-500",
            tagColor:
              c.tag_color || "bg-white/90 text-stone-800 border-stone-200/80",
            prompt: c.prompt || "",
            negativePrompt: c.negative_prompt || "",
            isAvailable: c.is_available,
          };
        }),
      });
    } catch (e) {
      console.warn("Prisma /api/templates error:", e);
    }
  }

  return NextResponse.json(
    {
      success: false,
      fromDatabase: false,
      count: 0,
      templates: [],
    },
    { status: 503 },
  );
}
