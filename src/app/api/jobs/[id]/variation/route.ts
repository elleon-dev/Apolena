import { NextRequest, NextResponse } from "next/server";
import { getJobById, saveJob } from "@/lib/supabase";
import { getSessionUser, isAdminRole } from "@/lib/auth";
import { getWallArtCharacterById } from "@/lib/db-service";
import { FAMOUS_CHARACTERS, type FamousCharacter } from "@/data/characters";
import {
  isPencilPortraitTemplate,
  PENCIL_PORTRAIT_VIRTUAL_CHARACTER,
} from "@/lib/pencil-portrait";
import { runMultiModelFusionPipeline } from "@/lib/ai-providers";
import { protectAndAppendJobVariant } from "@/lib/server-watermark";
import type { GeneratedVariant, GenerationJobSettings } from "@/lib/types";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const MAX_VARIATIONS_PER_JOB = 3;

/**
 * POST /api/jobs/[id]/variation
 * Genera 1 nueva variación artística bajo demanda ("Probar otra variación") para una creación existente,
 * alternando el proveedor de IA (si la Propuesta 1 fue Gemini, usa OpenAI y viceversa) y agregándola
 * a `variants` y al vault maestro sin perder las propuestas previas.
 */
export async function POST(
  req: NextRequest,
  { params }: { params: { id: string } },
) {
  try {
    const jobId = params.id;
    const job = await getJobById(jobId);

    if (!job) {
      return NextResponse.json(
        { success: false, error: "Creación no encontrada." },
        { status: 404 },
      );
    }

    if (job.userId) {
      const sessionUser = await getSessionUser(req).catch(() => null);
      if (
        !sessionUser ||
        (sessionUser.id !== job.userId && !isAdminRole(sessionUser.role))
      ) {
        return NextResponse.json(
          {
            success: false,
            error: "No tienes permiso para generar variaciones en esta creación.",
          },
          { status: 403 },
        );
      }
    }

    const existingVariants: GeneratedVariant[] = Array.isArray(job.variants)
      ? job.variants
      : [];

    if (existingVariants.length >= MAX_VARIATIONS_PER_JOB) {
      return NextResponse.json(
        {
          success: false,
          code: "MAX_VARIATIONS_REACHED",
          error: `Esta creación ya alcanzó el máximo de ${MAX_VARIATIONS_PER_JOB} variaciones. Puedes elegir tu favorita o probar otro estilo.`,
        },
        { status: 409 },
      );
    }

    // Motor Universal v2.0: prioriza Gemini Nano Banana (Pro/2 según complejidad)
    // con failover resiliente automático a OpenAI (gpt-image-2.6-sunburst / flare)
    const nextPreferredProvider: "gemini" = "gemini";
    const nextIndex = existingVariants.length + 1;

    const isPencil = isPencilPortraitTemplate(job.templateId);
    const isCustomRef =
      !isPencil &&
      (Boolean(job.customThemeImageUrl) ||
        job.templateId === "custom-reference");
    const character: FamousCharacter = isPencil
      ? (await getWallArtCharacterById(job.templateId)) ||
        PENCIL_PORTRAIT_VIRTUAL_CHARACTER
      : isCustomRef
        ? {
            id: "custom-reference",
            name: "Referencia Personalizada",
            characterTitle: "Vestuario y Escenario a Medida",
            universe: "Referencia del Usuario",
            description:
              job.customPrompt?.trim() ||
              "Vestuario, iluminación y escenario exactos de la referencia subida.",
            prompt: "",
            negativePrompt: "cropped head, cut off ears, frame, watermark",
            characterImageUrl: job.customThemeImageUrl || "",
            fusionSampleUrl: job.customThemeImageUrl || "",
            maskUrl: "/masks/default-mask.png",
            accentColor: "bg-terracotta-500",
            tagColor: "bg-white/90 text-stone-800 border-stone-200/80",
          }
        : (await getWallArtCharacterById(job.templateId)) || FAMOUS_CHARACTERS[0];

    const savedExtraPetUrls = Array.isArray(
      (job.settings as Record<string, any> | null)?.extra_pet_image_urls,
    )
      ? ((job.settings as Record<string, any>).extra_pet_image_urls as unknown[])
          .filter((u): u is string => typeof u === "string" && u.trim().length > 0)
          .slice(0, 3)
      : [];

    const variationResult = await runMultiModelFusionPipeline({
      jobId: job.id,
      petImageUrl: job.petImageUrl,
      secondPetImageUrl: job.secondPetImageUrl,
      extraPetImageUrls: savedExtraPetUrls,
      characterInput: character,
      customThemeImageUrl: job.customThemeImageUrl,
      customPrompt: job.customPrompt,
      provider: nextPreferredProvider,
      preferredProvider: nextPreferredProvider,
      generationMode: "fast_single",
      learningSource: "retry",
      variationIndex: nextIndex,
      species: job.species,
    });

    const rawNewVariant = variationResult.variants[0];
    if (!rawNewVariant) {
      return NextResponse.json(
        {
          success: false,
          error: "No se pudo generar una nueva variación en este momento.",
        },
        { status: 502 },
      );
    }

    const existingMasters =
      ((job.settings as Record<string, any> | null)?.master_variants as
        | Record<string, string>
        | undefined) || {};

    const protectedAppend = await protectAndAppendJobVariant(
      job.id,
      rawNewVariant,
      existingVariants,
      existingMasters,
    );

    const nextSettings: GenerationJobSettings = {
      ...(job.settings || {}),
      selectedVariantId: protectedAppend.watermarkedVariant.id,
      updatedAt: new Date().toISOString(),
      ...(variationResult.randomPetFallback?.triggered
        ? { random_pet_fallback: variationResult.randomPetFallback }
        : {}),
    };
    const settingsWithVault = {
      ...nextSettings,
      master_variants: protectedAppend.allMasterVariants,
    };

    const updatedJob = {
      ...job,
      status: "completed" as const,
      progress: 100,
      currentStep: `¡Propuesta ${nextIndex} lista!`,
      outputImageUrl: protectedAppend.watermarkedVariant.imageUrl,
      hdOutputImageUrl: protectedAppend.cleanMasterUrl,
      variants: protectedAppend.allWatermarkedVariants,
      settings: settingsWithVault as GenerationJobSettings,
      updatedAt: new Date().toISOString(),
    };

    await saveJob(updatedJob);

    const { client_ip_hash: _omitIp, master_variants: _omitMasters, ...publicSettings } =
      settingsWithVault as Record<string, unknown>;

    return NextResponse.json({
      success: true,
      newVariant: protectedAppend.watermarkedVariant,
      job: {
        ...updatedJob,
        hdOutputImageUrl: updatedJob.outputImageUrl,
        settings: publicSettings,
      },
    });
  } catch (error: any) {
    console.error("[POST /api/jobs/[id]/variation] error:", error);
    return NextResponse.json(
      {
        success: false,
        error:
          error?.message ||
          "No se pudo generar una variación adicional. Intenta nuevamente.",
      },
      { status: 500 },
    );
  }
}
