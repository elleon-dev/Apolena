import { NextResponse } from "next/server";
import { isAdminRole } from "@/lib/auth";
import { getAuthoritativeSessionUser } from "@/lib/db-service";
import { runMultiModelFusionPipeline } from "@/lib/ai-providers";
import type { FamousCharacter } from "@/data/characters";
import {
  resolveTemplateMeta,
  subjectModeUsesDualSlots,
} from "@/lib/studio-templates";
import { buildDuoSpatialDirective } from "@/lib/duo-wall-art";
import { buildHumanPetSpatialDirective } from "@/lib/studio-templates";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const BUILTIN_SAMPLE_MAP = {
  dog: {
    pet1: "/samples/dog-sample.jpg",
    pet2: null as string | null,
    species: "dog" as const,
  },
  cat: {
    pet1: "/samples/cat-sample.jpg",
    pet2: null as string | null,
    species: "cat" as const,
  },
  duo: {
    pet1: "/samples/dog-sample.jpg",
    pet2: "/samples/cat-sample.jpg",
    species: "both" as const,
  },
} as const;

/**
 * POST /api/admin/test-design
 * Permite al administrador probar cualquier diseño (borrador o publicado) en 1 clic
 * directamente desde el Dashboard con una foto de prueba y ver la calificación del
 * Juez de Calidad (petFidelity, proportions, characterMatch, framing) + tiempo real.
 */
export async function POST(request: Request) {
  try {
    const user = await getAuthoritativeSessionUser(request);
    if (!user || !isAdminRole(user.role)) {
      return NextResponse.json(
        { success: false, error: "Acceso denegado. Se requiere rol de Administrador." },
        { status: 403 },
      );
    }

    const body = await request.json();
    const character = body.character as FamousCharacter | undefined;
    if (!character || !character.name) {
      return NextResponse.json(
        { success: false, error: "Debes enviar los datos del diseño a probar." },
        { status: 400 },
      );
    }

    const meta = resolveTemplateMeta(character);
    const samplePreset =
      body.samplePreset === "cat" || body.samplePreset === "duo"
        ? (body.samplePreset as "cat" | "duo")
        : subjectModeUsesDualSlots(meta.subjectMode)
          ? "duo"
          : "dog";

    const fallbackSample = BUILTIN_SAMPLE_MAP[samplePreset];
    const petImageUrl =
      typeof body.customPetImageUrl === "string" && body.customPetImageUrl.trim()
        ? body.customPetImageUrl.trim()
        : fallbackSample.pet1;
    const secondPetImageUrl =
      typeof body.customSecondPetImageUrl === "string" &&
      body.customSecondPetImageUrl.trim()
        ? body.customSecondPetImageUrl.trim()
        : subjectModeUsesDualSlots(meta.subjectMode) && !body.customPetImageUrl
          ? fallbackSample.pet2
          : null;

    let spatialPrompt: string | null = null;
    if (meta.subjectMode === "duo_pets") {
      spatialPrompt = buildDuoSpatialDirective({
        mode: secondPetImageUrl ? "two-photos" : "single-group-photo",
        leftLabel: meta.slotLabels.left,
        rightLabel: meta.slotLabels.right,
      });
    } else if (
      meta.subjectMode === "owner_pet" ||
      meta.subjectMode === "couple_pet"
    ) {
      spatialPrompt = buildHumanPetSpatialDirective({
        subjectMode: meta.subjectMode,
        mode: secondPetImageUrl ? "two-photos" : "single-group-photo",
        leftLabel: meta.slotLabels.left,
        rightLabel: meta.slotLabels.right,
      });
    }

    const preferredProvider =
      body.preferredProvider === "openai" || body.preferredProvider === "gemini"
        ? (body.preferredProvider as "openai" | "gemini")
        : undefined;

    const result = await runMultiModelFusionPipeline({
      petImageUrl,
      secondPetImageUrl,
      characterInput: {
        ...character,
        ...meta,
      },
      customPrompt: spatialPrompt,
      provider: preferredProvider || "gemini",
      preferredProvider,
      generationMode: "fast_single",
      species: fallbackSample.species,
    });

    const variant = result.variants[0];
    if (!variant) {
      return NextResponse.json(
        {
          success: false,
          error: "El motor no devolvió ninguna propuesta en esta prueba.",
        },
        { status: 502 },
      );
    }

    return NextResponse.json({
      success: true,
      previewImageUrl: variant.imageUrl,
      provider: variant.provider,
      modelUsed: variant.modelUsed,
      executionSeconds: result.executionSeconds,
      qualityScore: variant.qualityScore ?? null,
      qualityBreakdown: variant.qualityBreakdown ?? null,
      wasAutoRetried: Boolean(variant.wasAutoRetried),
      isSimulation: Boolean(result.isSimulation),
      simulationReason: result.simulationReason || null,
    });
  } catch (error: any) {
    console.error("[POST /api/admin/test-design] error:", error);
    return NextResponse.json(
      {
        success: false,
        error:
          error?.message ||
          "Ocurrió un error al ejecutar la prueba de calidad del diseño.",
      },
      { status: 500 },
    );
  }
}
