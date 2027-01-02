import { NextResponse } from "next/server";
import { prisma, isDatabaseConfigured } from "@/lib/prisma";
import {
  getCharacterEngagementStats,
  getCharacterManualOrder,
  sortCharactersByPriority,
} from "@/lib/character-engagement";
import { getCharacterShowcaseMap } from "@/lib/character-showcase";
import { parseCharacterVariantUrls } from "@/lib/character-variants";
import { inferCharacterCategory } from "@/lib/character-categories";
import {
  resolveTemplateMeta,
  subjectModeUsesDualSlots,
} from "@/lib/studio-templates";

export const dynamic = "force-dynamic";

export async function GET() {
  if (isDatabaseConfigured()) {
    try {
      const [rows, engagementMap, pinnedSlugs, showcaseMap] = await Promise.all([
        prisma.characterTemplate.findMany({
          where: { is_available: true },
          select: {
            id: true,
            slug: true,
            name: true,
            character_title: true,
            category: true,
            universe: true,
            description: true,
            character_image_url: true,
            mask_url: true,
            fusion_sample_url: true,
            lifestyle_preview_url: true,
            accent_color: true,
            tag_color: true,
            prompt: true,
            negative_prompt: true,
            subject_mode: true,
            art_mode: true,
            audience_tags: true,
            price_tier: true,
            supports_pet_name: true,
            supports_dedication: true,
            slot_labels: true,
            style_blueprint: true,
            is_featured: true,
            is_new: true,
            is_available: true,
            position: true,
            created_at: true,
          },
          orderBy: [{ position: "asc" }, { created_at: "desc" }],
        }),
        getCharacterEngagementStats(),
        getCharacterManualOrder(),
        getCharacterShowcaseMap(),
      ]);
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
          const variantUrls = parseCharacterVariantUrls(c.lifestyle_preview_url);
          const rawSlotLabels =
            c.slot_labels &&
            typeof c.slot_labels === "object" &&
            !Array.isArray(c.slot_labels)
              ? (c.slot_labels as { left?: string; right?: string })
              : undefined;
          const base = {
            id: c.slug,
            name: c.name,
            characterTitle: c.character_title || "",
            category: inferCharacterCategory({
              category: c.category,
              slug: c.slug,
              name: c.name,
              universe: c.universe,
            }),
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
            subjectMode: c.subject_mode as any,
            artMode: c.art_mode as any,
            audienceTags: c.audience_tags as any,
            priceTier: c.price_tier as any,
            supportsPetName: c.supports_pet_name,
            supportsDedication: c.supports_dedication,
            slotLabels: rawSlotLabels
              ? {
                  left: rawSlotLabels.left || "Izquierda",
                  right: rawSlotLabels.right || "Derecha",
                }
              : undefined,
            styleBlueprint: c.style_blueprint || "",
            isFeatured: c.is_featured,
            isNew: c.is_new,
          };
          const meta = resolveTemplateMeta(base);
          return {
            ...base,
            ...meta,
            petSlots: subjectModeUsesDualSlots(meta.subjectMode) ? 2 : 1,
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
