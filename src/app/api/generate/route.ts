import { NextRequest, NextResponse } from "next/server";
import { createHash, randomUUID } from "crypto";
import { enqueueJob } from "@/lib/queue";
import { FAMOUS_CHARACTERS } from "@/data/characters";
import { isSupabaseConfigured, supabase } from "@/lib/supabase";
import { externalizeBase64Image } from "@/lib/image-storage";
import { prisma, isDatabaseConfigured } from "@/lib/prisma";
import { AIProviderId, ApiKeysOverride } from "@/lib/types";
import { getSessionUser } from "@/lib/auth";
import { resolveAutoDesignForPhotos } from "@/lib/auto-design-selector";
import { moderateUploadedContent } from "@/lib/ai-engine/content-moderation";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const GUEST_GENERATION_MAX_PER_24H = 50;
const GUEST_GENERATION_WINDOW_MS = 24 * 60 * 60 * 1000;
const GUEST_WINDOW_COOKIE_NAME = "apolena_guest_gen_window";

function extractClientIpHash(req: NextRequest): string | null {
  const rawForwarded =
    req.headers.get("cf-connecting-ip") ||
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip")?.trim() ||
    "";
  const cleaned = rawForwarded.replace(/^::ffff:/, "").trim();
  if (!cleaned) return null;
  return createHash("sha256")
    .update(`${cleaned}|apolena-guest-gen-v1`)
    .digest("hex")
    .slice(0, 32);
}

function parseGuestWindowCookie(
  raw: string | undefined,
  nowMs: number,
): { count: number; windowStartMs: number } {
  if (!raw) return { count: 0, windowStartMs: nowMs };
  const [countStr, startStr] = raw.split(":");
  const parsedCount = Number(countStr);
  const parsedStart = Number(startStr);
  if (
    !Number.isFinite(parsedCount) ||
    parsedCount < 0 ||
    !Number.isFinite(parsedStart) ||
    nowMs - parsedStart >= GUEST_GENERATION_WINDOW_MS
  ) {
    return { count: 0, windowStartMs: nowMs };
  }
  return { count: Math.floor(parsedCount), windowStartMs: parsedStart };
}

export async function POST(req: NextRequest) {
  try {
    const contentType = req.headers.get("content-type") || "";
    let characterId = "";
    let petName = "Mi Mascota";
    let species: "dog" | "cat" | "both" | "other" = "dog";
    let petImageUrl = "";
    let extraPetImageUrls: string[] = [];
    let secondPetImageUrl: string | null = null;
    let customThemeImageUrl: string | null = null;
    let customPrompt: string | null = null;
    let guestEmail: string | null = null;
    let provider: AIProviderId = "gemini";
    let apiKeys: ApiKeysOverride | undefined;
    let fallbackCharacterId: string | null = null;
    let excludeTemplateIds: string[] = [];
    let pendingMultipartFile: {
      buffer: Buffer;
      fileName: string;
      contentType: string;
    } | null = null;

    if (contentType.includes("multipart/form-data")) {
      const formData = await req.formData();
      characterId =
        (formData.get("characterId") as string) ||
        (formData.get("templateId") as string) ||
        "";
      petName = (formData.get("petName") as string) || "Mi Mascota";
      species = ((formData.get("species") as string) || "dog") as any;
      // Motor Universal v2.0 en tienda: siempre prioriza Gemini Nano Banana 3 (OpenAI solo en emergencia)
      provider = "gemini";
      customPrompt = (formData.get("customPrompt") as string) || null;

      const file = formData.get("file") as File | null;
      if (file) {
        const bytes = await file.arrayBuffer();
        const buffer = Buffer.from(bytes);
        pendingMultipartFile = {
          buffer,
          fileName: `${Date.now()}-${file.name.replace(/[^a-zA-Z0-9.-]/g, "_")}`,
          contentType: file.type || "image/jpeg",
        };
        petImageUrl = `data:${pendingMultipartFile.contentType};base64,${buffer.toString("base64")}`;
      }
    } else {
      const body = await req.json();
      characterId = body.characterId || body.templateId;
      petName = body.petName || "Mi Mascota";
      species = body.species || "dog";
      petImageUrl = body.petImageUrl;
      secondPetImageUrl = body.secondPetImageUrl || null;
      if (Array.isArray(body.extraPetImageUrls) && !secondPetImageUrl) {
        extraPetImageUrls = body.extraPetImageUrls
          .filter(
            (u: unknown): u is string =>
              typeof u === "string" &&
              (u.startsWith("data:image/") || u.startsWith("http")),
          )
          .slice(0, 3);
      }
      customThemeImageUrl = body.customThemeImageUrl || null;
      customPrompt = body.customPrompt || null;
      guestEmail =
        typeof body.guestEmail === "string" && body.guestEmail.includes("@")
          ? body.guestEmail.trim().toLowerCase()
          : null;
      // Motor Universal v2.0 en tienda: siempre prioriza Gemini Nano Banana 3 (OpenAI queda solo como failover de emergencia)
      provider = "gemini";
      apiKeys = body.apiKeys;
      if (typeof body.fallbackCharacterId === "string" && body.fallbackCharacterId.trim()) {
        fallbackCharacterId = body.fallbackCharacterId.trim();
      }
      if (Array.isArray(body.excludeTemplateIds)) {
        excludeTemplateIds = body.excludeTemplateIds
          .filter((id: unknown): id is string => typeof id === "string" && id.trim().length > 0)
          .map((id: string) => id.trim())
          .slice(0, 8);
      }
    }

    if (!characterId) {
      characterId = FAMOUS_CHARACTERS[0].id;
    }

    if (!petImageUrl) {
      return NextResponse.json(
        {
          success: false,
          error:
            "Se requiere al menos 1 imagen de tu mascota para realizar la fusión",
        },
        { status: 400 },
      );
    }

    // Escudo de Moderación Pre-Upload (en memoria, ANTES de subir a Storage o crear el job):
    // Bloquea pornografía, desnudez explícita, violencia/gore o prompts prohibidos sin almacenar nada.
    const moderation = await moderateUploadedContent({
      images: [
        pendingMultipartFile ? pendingMultipartFile.buffer : petImageUrl,
        secondPetImageUrl,
        ...extraPetImageUrls,
        customThemeImageUrl,
      ],
      text: customPrompt,
      geminiKey: apiKeys?.geminiKey,
      openaiKey: apiKeys?.openaiKey,
    });
    if (!moderation.allowed) {
      return NextResponse.json(
        {
          success: false,
          code: "UNSAFE_CONTENT",
          category: moderation.category,
          error: moderation.reasonEs,
        },
        { status: 400 },
      );
    }

    // Solo tras aprobar moderación se externaliza el archivo multipart a Storage
    if (pendingMultipartFile && isSupabaseConfigured && supabase) {
      const objectPath = `pets/${pendingMultipartFile.fileName}`;
      const { data: uploadData, error: uploadError } = await supabase.storage
        .from("apolena-media")
        .upload(objectPath, pendingMultipartFile.buffer, {
          contentType: pendingMultipartFile.contentType,
          upsert: true,
        });
      if (!uploadError && uploadData) {
        const { data: publicUrlData } = supabase.storage
          .from("apolena-media")
          .getPublicUrl(objectPath);
        if (publicUrlData?.publicUrl) {
          petImageUrl = publicUrlData.publicUrl;
        }
      }
    }

    // UUID so the job can be persisted in `generation_jobs` and linked to `order_items.generation_job_id`
    const jobId = randomUUID();
    const sessionUser = await getSessionUser(req).catch(() => null);
    const nowMs = Date.now();
    let guestClientIpHash: string | null = null;
    let guestWindowState = { count: 0, windowStartMs: nowMs };
    let guestRemainingAfter: number | undefined;

    // Anti-abuso para invitados: hasta 5 generaciones gratuitas en 24h (cookie + conteo por IP en BD)
    if (!sessionUser) {
      guestClientIpHash = extractClientIpHash(req);
      guestWindowState = parseGuestWindowCookie(
        req.cookies.get(GUEST_WINDOW_COOKIE_NAME)?.value,
        nowMs,
      );

      let dbIpCount = 0;
      if (guestClientIpHash && isDatabaseConfigured()) {
        const windowCutoff = new Date(nowMs - GUEST_GENERATION_WINDOW_MS);
        dbIpCount = await prisma.generationJob
          .count({
            where: {
              user_id: null,
              status: { not: "failed" },
              created_at: { gte: windowCutoff },
              settings: {
                path: ["client_ip_hash"],
                equals: guestClientIpHash,
              },
            },
          })
          .catch(() => 0);
      }

      const effectiveGuestCount = Math.max(guestWindowState.count, dbIpCount);
      if (effectiveGuestCount >= GUEST_GENERATION_MAX_PER_24H) {
        return NextResponse.json(
          {
            success: false,
            code: "GUEST_GENERATION_LIMIT_REACHED",
            limit: GUEST_GENERATION_MAX_PER_24H,
            windowHours: 24,
            error: `Alcanzaste el límite de ${GUEST_GENERATION_MAX_PER_24H} creaciones gratuitas como invitado en las últimas 24 horas. Inicia sesión gratis para seguir creando sin límites.`,
          },
          { status: 429 },
        );
      }

      guestRemainingAfter = Math.max(
        0,
        GUEST_GENERATION_MAX_PER_24H - (effectiveGuestCount + 1),
      );
    }

    // Ejecutar en paralelo: (1) selección automática de estilo si characterId === "auto"
    // y (2) externalización de fotos adicionales (2..4) en Storage para eliminar latencia secuencial
    let autoSelectionMeta: {
      templateId: string;
      templateName: string;
      primaryAudience: string;
      detectedSummary: string;
      usedVisionModel: boolean;
    } | null = null;

    const isAutoDesign = characterId.trim().toLowerCase() === "auto";
    const [autoResult, uploadedExtrasRaw] = await Promise.all([
      isAutoDesign
        ? resolveAutoDesignForPhotos({
            photos: [petImageUrl, ...extraPetImageUrls],
            excludeTemplateIds,
            fallbackTemplateId: fallbackCharacterId || FAMOUS_CHARACTERS[0].id,
          })
        : Promise.resolve(null),
      extraPetImageUrls.length > 0
        ? Promise.all(
            extraPetImageUrls.map(async (rawUrl) => {
              if (rawUrl.startsWith("http")) return rawUrl;
              const uploaded = await externalizeBase64Image(rawUrl, "pets", {
                maxDimension: 1080,
                quality: 86,
              }).catch(() => null);
              return uploaded || null;
            }),
          )
        : Promise.resolve([] as Array<string | null>),
    ]);

    if (autoResult) {
      characterId = autoResult.templateId;
      species = autoResult.species;
      autoSelectionMeta = {
        templateId: autoResult.templateId,
        templateName: autoResult.templateName,
        primaryAudience: autoResult.analysis.primaryAudience,
        detectedSummary: autoResult.analysis.detectedSummary,
        usedVisionModel: autoResult.usedVisionModel,
      };
    }

    const persistedExtraUrls = uploadedExtrasRaw.filter(
      (u): u is string => Boolean(u && u.startsWith("http")),
    );
    if (
      extraPetImageUrls.length > 0 &&
      persistedExtraUrls.length === extraPetImageUrls.length
    ) {
      extraPetImageUrls = persistedExtraUrls;
    }

    const jobSettings: Record<string, any> = {};
    if (!sessionUser && guestClientIpHash) {
      jobSettings.client_ip_hash = guestClientIpHash;
    }
    if (persistedExtraUrls.length > 0) {
      jobSettings.extra_pet_image_urls = persistedExtraUrls;
    }
    if (autoSelectionMeta) {
      jobSettings.auto_selected_design = autoSelectionMeta;
    }

    const job = await enqueueJob({
      jobId,
      userId: sessionUser?.id || null,
      guestEmail: !sessionUser ? guestEmail : null,
      characterId,
      petImageUrl,
      extraPetImageUrls,
      secondPetImageUrl,
      customThemeImageUrl,
      customPrompt,
      provider,
      apiKeys,
      petName,
      species,
      settings: Object.keys(jobSettings).length > 0 ? jobSettings : undefined,
    });

    const response = NextResponse.json(
      {
        success: true,
        message: "Tarea de fusión multimodal encolada con éxito",
        jobId: job.id,
        status: job.status,
        provider: job.provider,
        selectedCharacterId: characterId,
        ...(autoSelectionMeta
          ? {
              selectedCharacterName: autoSelectionMeta.templateName,
              autoDetectedAudience: autoSelectionMeta.primaryAudience,
            }
          : {}),
        checkStatusUrl: `/api/jobs/${job.id}`,
        eventsUrl: `/api/jobs/${job.id}/events`,
        ...(guestRemainingAfter !== undefined
          ? {
              guestRemaining: guestRemainingAfter,
              guestLimit: GUEST_GENERATION_MAX_PER_24H,
            }
          : {}),
      },
      { status: 202 },
    );

    if (!sessionUser) {
      const baseCookieOptions = {
        httpOnly: true,
        sameSite: "lax" as const,
        secure: process.env.NODE_ENV === "production",
        path: "/",
      };
      const remainingSeconds = Math.max(
        60,
        Math.ceil(
          (guestWindowState.windowStartMs + GUEST_GENERATION_WINDOW_MS - nowMs) /
            1000,
        ),
      );
      response.cookies.set(
        GUEST_WINDOW_COOKIE_NAME,
        `${guestWindowState.count + 1}:${guestWindowState.windowStartMs}`,
        {
          ...baseCookieOptions,
          maxAge: remainingSeconds,
        },
      );
      response.cookies.set("apolena_guest_last_job", job.id, {
        ...baseCookieOptions,
        maxAge: 60 * 60 * 24 * 30, // 30 días
      });
    }

    return response;
  } catch (error: any) {
    console.error("Error in POST /api/generate:", error);
    return NextResponse.json(
      {
        success: false,
        error:
          error?.message ||
          "Error interno del servidor al procesar la solicitud",
      },
      { status: 500 },
    );
  }
}
