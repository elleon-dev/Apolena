import { NextResponse } from "next/server";
import { isAdminRole } from "@/lib/auth";
import {
  getAuthoritativeSessionUser,
  getWallArtCharacterById,
} from "@/lib/db-service";
import { runMultiModelFusionPipeline } from "@/lib/ai-providers";
import { getLearnedDesignProfile } from "@/lib/design-learning-engine";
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
    const usesDual = subjectModeUsesDualSlots(meta.subjectMode);

    // Soporta arreglo flexible de 1 a 4 fotos (igual que el flujo de usuarios)
    // más retrocompatibilidad con customPetImageUrl / customSecondPetImageUrl / samplePreset
    const incomingPhotos: string[] = Array.isArray(body.photos)
      ? body.photos
          .filter((u: unknown): u is string => typeof u === "string" && u.trim().length > 0)
          .map((u: string) => u.trim())
          .slice(0, 4)
      : [];

    if (
      incomingPhotos.length === 0 &&
      typeof body.customPetImageUrl === "string" &&
      body.customPetImageUrl.trim()
    ) {
      incomingPhotos.push(body.customPetImageUrl.trim());
      if (
        typeof body.customSecondPetImageUrl === "string" &&
        body.customSecondPetImageUrl.trim()
      ) {
        incomingPhotos.push(body.customSecondPetImageUrl.trim());
      }
    }

    const samplePreset =
      body.samplePreset === "cat" || body.samplePreset === "duo"
        ? (body.samplePreset as "cat" | "duo")
        : usesDual
          ? "duo"
          : "dog";

    const fallbackSample = BUILTIN_SAMPLE_MAP[samplePreset];
    const resolvedPhotos =
      incomingPhotos.length > 0
        ? incomingPhotos
        : fallbackSample.pet2
          ? [fallbackSample.pet1, fallbackSample.pet2]
          : [fallbackSample.pet1];

    const petImageUrl = resolvedPhotos[0];
    const secondPetImageUrl =
      usesDual && resolvedPhotos.length === 2 ? resolvedPhotos[1] : null;
    const extraPetImageUrls =
      secondPetImageUrl ? [] : resolvedPhotos.slice(1, 4);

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

    const userTweak =
      typeof body.customPrompt === "string" && body.customPrompt.trim()
        ? body.customPrompt.trim()
        : null;
    const finalCustomPrompt = [spatialPrompt, userTweak]
      .filter(Boolean)
      .join("\n\n") || null;

    const preferredProvider =
      body.preferredProvider === "openai" || body.preferredProvider === "gemini"
        ? (body.preferredProvider as "openai" | "gemini")
        : undefined;

    // Hidratar templateManifest persistido en BD si el formulario del Dashboard no lo envió
    let hydratedCharacter = character;
    if (character.id && !character.templateManifest) {
      const dbChar = await getWallArtCharacterById(character.id).catch(
        () => null,
      );
      if (dbChar?.templateManifest) {
        hydratedCharacter = {
          ...character,
          templateManifest: dbChar.templateManifest,
          manifestVersion: dbChar.manifestVersion,
        };
      }
    }

    const result = await runMultiModelFusionPipeline({
      jobId: `admin-test-${character.id}-${Date.now()}`,
      petImageUrl,
      secondPetImageUrl,
      extraPetImageUrls,
      characterInput: {
        ...hydratedCharacter,
        ...meta,
      },
      customPrompt: finalCustomPrompt,
      provider: preferredProvider || "gemini",
      preferredProvider: preferredProvider || "gemini",
      generationMode: "fast_single",
      learningSource: "admin_test",
      species: incomingPhotos.length > 0 ? undefined : fallbackSample.species,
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

    const learningProfile = character.id
      ? await getLearnedDesignProfile(character.id).catch(() => null)
      : null;

    return NextResponse.json({
      success: true,
      previewImageUrl: variant.imageUrl,
      provider: variant.provider,
      modelUsed: variant.modelUsed,
      providerModelId: variant.providerModelId || null,
      executionSeconds: result.executionSeconds,
      qualityScore: variant.qualityScore ?? null,
      qualityBreakdown: variant.qualityBreakdown ?? null,
      telemetry: variant.telemetry ?? null,
      randomPetFallback: result.randomPetFallback ?? null,
      wasAutoRetried: Boolean(variant.wasAutoRetried),
      isSimulation: Boolean(result.isSimulation),
      simulationReason: result.simulationReason || null,
      learningProfile,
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
