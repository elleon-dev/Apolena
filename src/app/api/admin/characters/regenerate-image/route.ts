import fs from "fs";
import path from "path";
import sharp from "sharp";
import { NextResponse } from "next/server";
import { isAdminRole } from "@/lib/auth";
import {
  getAuthoritativeSessionUser,
  invalidateProductsCache,
} from "@/lib/db-service";
import { invalidateTemplateVisualSpecCache } from "@/lib/template-visual-spec";
import {
  extractTemplateManifestFromImage,
  invalidateTemplateManifestCache,
  persistTemplateManifest,
} from "@/lib/ai-engine/manifest-extractor";
import { executeRoutedGeneration } from "@/lib/ai-engine/model-router";
import {
  resolveAspectRatioFromDimensions,
  type EngineAspectRatio,
} from "@/lib/ai-engine/providers/types";
import { prisma, isDatabaseConfigured } from "@/lib/prisma";
import { resolveIntegrationCredential } from "@/lib/integrations-service";
import { getAiModelConfig } from "@/lib/ai-model-registry";
import { revalidateStorefrontCatalog } from "@/lib/revalidate-storefront";
import { runInBackground } from "@/lib/vercel-wait-until";
import { createClient } from "@supabase/supabase-js";
import {
  parseCharacterVariantUrls,
  serializeCharacterVariantUrls,
} from "@/lib/character-variants";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const BUCKET = "apolena-media";

async function loadImageBuffer(sourceUrl: string): Promise<{
  buffer: Buffer;
  mimeType: string;
  ext: string;
}> {
  const trimmed = sourceUrl.trim();

  if (trimmed.startsWith("data:image/")) {
    const commaIdx = trimmed.indexOf(",");
    if (commaIdx < 0) throw new Error("Imagen base64 inválida.");
    const header = trimmed.slice(0, commaIdx);
    const mimeMatch = header.match(/data:(image\/[a-zA-Z0-9.+-]+);/);
    const mimeType = mimeMatch?.[1] || "image/jpeg";
    const buffer = Buffer.from(trimmed.slice(commaIdx + 1), "base64");
    const ext = mimeType.includes("png")
      ? "png"
      : mimeType.includes("webp")
        ? "webp"
        : "jpg";
    return { buffer, mimeType, ext };
  }

  if (trimmed.startsWith("/")) {
    const publicRoot = path.resolve(process.cwd(), "public");
    const publicPath = path.resolve(publicRoot, trimmed.replace(/^\/+/, ""));
    if (!publicPath.startsWith(`${publicRoot}${path.sep}`)) {
      throw new Error("Ruta de imagen local no permitida.");
    }
    if (!fs.existsSync(publicPath)) {
      throw new Error("No se encontró el archivo local de la imagen actual.");
    }
    const raw = fs.readFileSync(publicPath);
    const jpegBuf = await sharp(raw)
      .rotate()
      .resize(1200, 1500, { fit: "inside", withoutEnlargement: true })
      .jpeg({ quality: 92 })
      .toBuffer();
    return { buffer: jpegBuf, mimeType: "image/jpeg", ext: "jpg" };
  }

  if (trimmed.startsWith("https://") || trimmed.startsWith("http://")) {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();
    if (
      host === "localhost" ||
      host === "127.0.0.1" ||
      host === "0.0.0.0" ||
      host === "::1" ||
      host.startsWith("169.254.") ||
      host.startsWith("10.") ||
      host.startsWith("192.168.") ||
      host.endsWith(".local")
    ) {
      throw new Error("Origen de imagen no permitido.");
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    try {
      const res = await fetch(trimmed, { signal: controller.signal });
      if (!res.ok) {
        throw new Error(`No se pudo descargar la imagen actual (HTTP ${res.status}).`);
      }
      const raw = Buffer.from(await res.arrayBuffer());
      // Normalizar a JPEG limpio para máxima compatibilidad con OpenAI / Gemini
      const jpegBuf = await sharp(raw)
        .rotate()
        .resize(1200, 1500, { fit: "inside", withoutEnlargement: true })
        .jpeg({ quality: 92 })
        .toBuffer();
      return { buffer: jpegBuf, mimeType: "image/jpeg", ext: "jpg" };
    } finally {
      clearTimeout(timer);
    }
  }

  throw new Error("Formato de imagen de origen no soportado.");
}

function buildSubtleRegenerationPrompt(params: {
  category?: string | null;
  description?: string | null;
  customNote?: string | null;
  aspectRatio: EngineAspectRatio;
}): string {
  const extraTweak = params.customNote?.trim()
    ? `\nSPECIFIC STUDIO ADJUSTMENT REQUESTED BY ART DIRECTOR: ${params.customNote.trim()}`
    : "";

  return [
    "Create a brand-new original fine-art portrait inspired directly by IMAGE 1.",
    params.category ? `Theme collection: ${params.category}.` : "",
    params.description?.trim() ? `Scene context: ${params.description.trim()}` : "",
    "CRITICAL REQUIREMENTS:",
    "1. PRESERVE THE EXACT CONCEPT, NATURAL PROPORTIONS, STYLE & LAYOUT: Keep IMAGE 1's exact artistic medium and brushwork (oil painting / impasto / watercolor / illustration / editorial studio photo / graphite as visibly rendered), exact aspect ratio and natural body/head proportions (NEVER horizontally squish, stretch, or make characters look artificially skinny), camera lens & perspective, panel/collage layout if multi-panel, subject count & roles (same number/type of pets and humans if present), decorative figures, outfit/accessories aesthetic, lighting mood, and color palette.",
    "2. SUBTLE ORIGINAL VARIATIONS (MUST BE A FRESH NEW IMAGE, NOT A PIXEL COPY): Introduce tasteful, natural micro-variations so this is unmistakably a brand-new original artwork — gently vary the subject's facial expression, slight head tilt, subtle fur/coat markings or breed nuances, refined lighting highlights, fabric folds, brushwork strokes, and minor background props/textures.",
    `3. TYPOGRAPHY & GALLERY-READY FINISH: Preserve any short playful fixed theme slogan visibly integrated into IMAGE 1 (such as 'BOOP!'), but NEVER add catalog titles, bottom caption bars, sample pet names, signatures, logos, picture frames, rounded corners, wall mockups, or watermarks. Output clean, crisp, full-bleed edge-to-edge ${params.aspectRatio} 2D artwork matching IMAGE 1's exact frame proportions.`,
    extraTweak,
  ]
    .filter(Boolean)
    .join("\n");
}

export async function POST(req: Request) {
  try {
    const adminUser = await getAuthoritativeSessionUser(req).catch(() => null);
    if (!adminUser) {
      return NextResponse.json({ error: "No autenticado." }, { status: 401 });
    }
    if (!isAdminRole(adminUser.role)) {
      return NextResponse.json(
        { error: "Acceso denegado. Solo administradores." },
        { status: 403 },
      );
    }

    const body = await req.json().catch(() => ({}));
    const action = body.action === "apply" ? "apply" : "generate";
    const slug = typeof body.slug === "string" ? body.slug.trim() : "";

    // ─── ACTION 1: APLICAR IMAGEN REGENERADA EN STORAGE + BD ─────────────────
    if (action === "apply") {
      if (!slug) {
        return NextResponse.json(
          { error: "Falta el identificador (slug) del diseño." },
          { status: 400 },
        );
      }
      const previewDataUrl =
        typeof body.previewDataUrl === "string"
          ? body.previewDataUrl.trim()
          : "";
      if (!previewDataUrl.startsWith("data:image/")) {
        return NextResponse.json(
          { error: "Imagen regenerada inválida para guardar." },
          { status: 400 },
        );
      }

      if (!isDatabaseConfigured()) {
        return NextResponse.json(
          { error: "Base de datos no configurada." },
          { status: 500 },
        );
      }

      const supabaseUrl = (
        process.env.NEXT_PUBLIC_SUPABASE_URL ||
        process.env.SUPABASE_URL ||
        ""
      ).trim();
      const serviceKey = (
        process.env.SUPABASE_SERVICE_ROLE_KEY ||
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
        ""
      ).trim();

      if (!supabaseUrl || !serviceKey) {
        return NextResponse.json(
          { error: "Supabase Storage no configurado." },
          { status: 500 },
        );
      }

      const existing = await prisma.characterTemplate.findUnique({
        where: { slug },
        select: {
          id: true,
          slug: true,
          character_image_url: true,
          lifestyle_preview_url: true,
        },
      });
      if (!existing) {
        return NextResponse.json(
          { error: "Diseño no encontrado en la base de datos." },
          { status: 404 },
        );
      }

      const { buffer: rawBuf } = await loadImageBuffer(previewDataUrl);
      const webpBuffer = await sharp(rawBuf)
        .rotate()
        .resize(1440, 2160, { fit: "inside", withoutEnlargement: true })
        .webp({ quality: 90 })
        .toBuffer();

      const safeSlug = slug.replace(/[^a-z0-9-_]/gi, "-").slice(0, 60);
      const objectPath = `characters/regenerated/${safeSlug}-${Date.now()}.webp`;

      const storageClient = createClient(supabaseUrl, serviceKey, {
        auth: { persistSession: false },
      });

      const { error: uploadErr } = await storageClient.storage
        .from(BUCKET)
        .upload(objectPath, webpBuffer, {
          contentType: "image/webp",
          cacheControl: "31536000",
          upsert: true,
        });

      if (uploadErr) {
        return NextResponse.json(
          { error: `Error al subir imagen a Storage: ${uploadErr.message}` },
          { status: 500 },
        );
      }

      const publicUrl = `${supabaseUrl}/storage/v1/object/public/${BUCKET}/${objectPath}`;

      // Preservar variantes secundarias si el diseño tenía varias en lifestyle_preview_url,
      // reemplazando únicamente la portada principal (índice 0)
      const currentVariants = parseCharacterVariantUrls(
        existing.lifestyle_preview_url,
        undefined,
      );
      const nextLifestyleUrl =
        currentVariants.length > 1
          ? serializeCharacterVariantUrls([
              publicUrl,
              ...currentVariants.slice(1),
            ])
          : publicUrl;

      await prisma.characterTemplate.update({
        where: { id: existing.id },
        data: {
          character_image_url: publicUrl,
          fusion_sample_url: publicUrl,
          lifestyle_preview_url: nextLifestyleUrl,
          style_blueprint: null,
        },
      });
      await prisma
        .$executeRaw`
          UPDATE "character_templates"
          SET "template_manifest" = NULL,
              "manifest_version" = 0
          WHERE "slug" = ${slug}
        `
        .catch(() => null);

      invalidateTemplateVisualSpecCache(slug);
      invalidateTemplateManifestCache(slug);
      invalidateProductsCache();
      revalidateStorefrontCatalog(slug);

      // Re-extraer en segundo plano el TemplateManifest v2 de la imagen recién renovada
      runInBackground(
        (async () => {
          const [gCred, oCred] = await Promise.all([
            resolveIntegrationCredential("gemini").catch(() => null),
            resolveIntegrationCredential("openai").catch(() => null),
          ]);
          const gKey = (
            gCred && gCred.isEnabled ? gCred.apiKey : process.env.GEMINI_API_KEY || ""
          ).trim();
          const oKey = (
            oCred && oCred.isEnabled ? oCred.apiKey : process.env.OPENAI_API_KEY || ""
          ).trim();
          const manifest = await extractTemplateManifestFromImage({
            imageBuffer: webpBuffer,
            mimeType: "image/webp",
            geminiKey: gKey && !gKey.includes("your_") ? gKey : undefined,
            openaiKey: oKey && !oKey.includes("your_") ? oKey : undefined,
          }).catch(() => null);
          if (manifest) {
            await persistTemplateManifest(slug, manifest).catch(() => null);
          }
        })(),
      );

      return NextResponse.json({
        success: true,
        slug,
        imageUrl: publicUrl,
        lifestylePreviewUrl: nextLifestyleUrl,
      });
    }

    // ─── ACTION 2: GENERAR NUEVA VARIANTE SUTIL (SIN GUARDAR AÚN EN BD) ──────
    const startTime = Date.now();
    const existingRow =
      slug && isDatabaseConfigured()
        ? await prisma.characterTemplate
            .findUnique({
              where: { slug },
              select: {
                name: true,
                category: true,
                description: true,
                character_image_url: true,
              },
            })
            .catch(() => null)
        : null;

    const sourceImageUrl =
      (typeof body.sourceImageUrl === "string" && body.sourceImageUrl.trim()) ||
      existingRow?.character_image_url ||
      "";

    if (!sourceImageUrl) {
      return NextResponse.json(
        { error: "El diseño no tiene una imagen base para regenerar." },
        { status: 400 },
      );
    }

    const [openaiCred, geminiCred, modelConfig] = await Promise.all([
      resolveIntegrationCredential("openai").catch(() => null),
      resolveIntegrationCredential("gemini").catch(() => null),
      getAiModelConfig().catch(() => null),
    ]);

    const openaiKey = (
      openaiCred ? openaiCred.apiKey : process.env.OPENAI_API_KEY?.trim() || ""
    ).trim();
    const geminiKey = (
      geminiCred ? geminiCred.apiKey : process.env.GEMINI_API_KEY?.trim() || ""
    ).trim();

    const hasOpenAI = Boolean(
      openaiKey &&
        !openaiKey.includes("your_") &&
        (openaiCred ? openaiCred.isEnabled : true),
    );
    const hasGemini = Boolean(
      geminiKey &&
        !geminiKey.includes("your_") &&
        (geminiCred ? geminiCred.isEnabled : true),
    );

    if (!hasOpenAI && !hasGemini) {
      return NextResponse.json(
        {
          error:
            "No hay credenciales activas de Gemini ni OpenAI configuradas para regenerar la imagen.",
        },
        { status: 503 },
      );
    }

    const pinnedGeminiModel =
      (geminiCred?.modelMode === "pinned" && geminiCred.pinnedModel) ||
      (modelConfig?.geminiImageModel !== "auto"
        ? modelConfig?.geminiImageModel
        : null);
    const pinnedOpenAIModel =
      (openaiCred?.modelMode === "pinned" && openaiCred.pinnedModel) ||
      (modelConfig?.openaiImageModel !== "auto"
        ? modelConfig?.openaiImageModel
        : null);

    const sourceImg = await loadImageBuffer(sourceImageUrl);
    const sourceMeta = await sharp(sourceImg.buffer).metadata().catch(() => null);
    const matchedAspectRatio = resolveAspectRatioFromDimensions(
      sourceMeta?.width,
      sourceMeta?.height,
      "4:5",
    );

    const prompt = buildSubtleRegenerationPrompt({
      category:
        (typeof body.category === "string" && body.category.trim()) ||
        existingRow?.category ||
        null,
      description:
        (typeof body.description === "string" && body.description.trim()) ||
        existingRow?.description ||
        null,
      customNote: typeof body.customNote === "string" ? body.customNote : null,
      aspectRatio: matchedAspectRatio,
    });

    // Motor Universal v2.0: Model Router (Gemini Nano Banana 3 2K primario -> 2.1 -> 2 -> failover OpenAI)
    const routed = await executeRoutedGeneration({
      complexityTier: 2,
      prompt,
      aspectRatio: matchedAspectRatio,
      imageSize: "2K",
      templateLabel:
        `IMAGE 1 — REFERENCE ARTWORK (${matchedAspectRatio}) TO REFRESH INTO A BRAND-NEW ORIGINAL VERSION (KEEP THIS EXACT ASPECT RATIO, NATURAL UNSTRETCHED BODY/FACE PROPORTIONS, ARTISTIC MEDIUM, BRUSHWORK, CAMERA LENS, LAYOUT/PANELS, LIGHTING, BACKGROUND, DECORATIVE FIGURES, FIXED THEME SLOGAN, AND SUBJECT COUNT — INTRODUCE TASTEFUL NATURAL MICRO-VARIATIONS SO IT IS UNMISTAKABLY A FRESH NEW ORIGINAL ARTWORK):`,
      templateImage: {
        buffer: sourceImg.buffer,
        mimeType: sourceImg.mimeType,
        base64: sourceImg.buffer.toString("base64"),
        ext: sourceImg.ext,
      },
      customerImages: [],
      includeCustomerPhotos: false,
      geminiKey: hasGemini ? geminiKey : undefined,
      openaiKey: hasOpenAI ? openaiKey : undefined,
      preferredProvider: hasGemini ? "gemini" : "openai",
      pinnedGeminiModel,
      pinnedOpenAIModel,
      maxBudgetMs: 52000,
    });

    // Comprimir preview para respuesta JSON rápida preservando nitidez 2K (1440×2160 WebP)
    const rawOutBuf = (await loadImageBuffer(routed.imageUrl)).buffer;
    const optimizedWebp = await sharp(rawOutBuf)
      .rotate()
      .resize(1440, 2160, { fit: "inside", withoutEnlargement: true })
      .webp({ quality: 90 })
      .toBuffer();

    const executionSeconds = Number(((Date.now() - startTime) / 1000).toFixed(1));

    return NextResponse.json({
      success: true,
      previewDataUrl: `data:image/webp;base64,${optimizedWebp.toString("base64")}`,
      providerUsed: routed.provider,
      modelUsed: routed.modelId,
      estimatedCostUsd: routed.estimatedCostUsd,
      usedFailover: routed.usedFailover,
      executionSeconds,
    });
  } catch (error: any) {
    console.error("[admin/characters/regenerate-image POST] error:", error);
    return NextResponse.json(
      {
        error:
          error?.message ||
          "Ocurrió un error al generar la nueva versión del diseño.",
      },
      { status: 500 },
    );
  }
}
