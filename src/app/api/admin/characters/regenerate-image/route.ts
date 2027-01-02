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
import { invalidateTemplateManifestCache } from "@/lib/ai-engine/manifest-extractor";
import { Prisma } from "@prisma/client";
import { prisma, isDatabaseConfigured } from "@/lib/prisma";
import {
  resolveIntegrationCredential,
  recordIntegrationSuccess,
} from "@/lib/integrations-service";
import { resolveOrderedImageModels } from "@/lib/ai-model-registry";
import { recordAiImageSpend } from "@/lib/ai-balance-monitor";
import { revalidateStorefrontCatalog } from "@/lib/revalidate-storefront";
import { createClient } from "@supabase/supabase-js";
import {
  parseCharacterVariantUrls,
  serializeCharacterVariantUrls,
} from "@/lib/character-variants";

function supportsLegacyInputFidelity(modelId: string): boolean {
  return /^gpt-image-1(?:[.-]|$)/i.test(modelId);
}

export const dynamic = "force-dynamic";
export const maxDuration = 120;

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
  name: string;
  category?: string | null;
  description?: string | null;
  customNote?: string | null;
}): string {
  const extraTweak = params.customNote?.trim()
    ? `\nSPECIFIC STUDIO ADJUSTMENT REQUESTED BY ART DIRECTOR: ${params.customNote.trim()}`
    : "";

  return [
    "Create a brand-new original fine-art portrait inspired directly by the attached reference artwork.",
    `Design title & theme: "${params.name}"${params.category ? ` (${params.category})` : ""}.`,
    params.description?.trim() ? `Scene context: ${params.description.trim()}` : "",
    "CRITICAL REQUIREMENTS:",
    "1. PRESERVE THE EXACT CONCEPT & VISUAL APPEAL: Keep the same overall scene, artistic medium (oil painting / editorial studio photo / watercolor / graphite as shown), camera framing, subject count & roles (same number/type of pets and humans if present), outfit/theme aesthetic, and harmonious color palette.",
    "2. SUBTLE ORIGINAL VARIATIONS (MUST BE A FRESH NEW IMAGE, NOT A PIXEL COPY): Introduce tasteful, natural micro-variations so this is unmistakably a brand-new original artwork — gently vary the pet's facial expression, slight head tilt, subtle fur/coat markings or breed nuances, slight adjustments in lighting highlights, fabric folds, brushwork strokes, and minor background props/textures.",
    "3. GALLERY-READY FINISH: Clean, crisp, museum-grade full-bleed edge-to-edge 2:3 vertical artwork. Strictly NO picture frame, NO border, NO wall mockup, NO text, NO signatures, NO logos, NO watermarks.",
    extraTweak,
  ]
    .filter(Boolean)
    .join("\n");
}

async function generateWithOpenAI(
  sourceImg: { buffer: Buffer; mimeType: string; ext: string },
  prompt: string,
  openaiKey: string,
): Promise<{ dataUrl: string; modelUsed: string }> {
  const models = await resolveOrderedImageModels("openai", openaiKey);

  let lastErr = "OpenAI no devolvió una imagen.";
  for (const model of models) {
    const buildForm = (withFidelity: boolean) => {
      const fd = new FormData();
      fd.append("model", model);
      fd.append("prompt", prompt);
      fd.append("size", "1024x1536");
      fd.append("quality", "medium");
      fd.append("background", "opaque");
      if (withFidelity && supportsLegacyInputFidelity(model)) {
        fd.append("input_fidelity", "high");
      }
      fd.append(
        "image[]",
        new Blob([new Uint8Array(sourceImg.buffer)], {
          type: sourceImg.mimeType,
        }),
        `reference.${sourceImg.ext}`,
      );
      return fd;
    };

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 90000);
    try {
      let res = await fetch("https://api.openai.com/v1/images/edits", {
        method: "POST",
        headers: { Authorization: `Bearer ${openaiKey}` },
        signal: controller.signal,
        body: buildForm(true),
      });

      if (!res.ok && res.status === 400) {
        const errTxt = await res.text();
        if (errTxt.includes("input_fidelity")) {
          res = await fetch("https://api.openai.com/v1/images/edits", {
            method: "POST",
            headers: { Authorization: `Bearer ${openaiKey}` },
            signal: controller.signal,
            body: buildForm(false),
          });
        } else {
          lastErr = errTxt.slice(0, 220);
          continue;
        }
      }

      if (res.ok) {
        const json = await res.json();
        const b64 = json?.data?.[0]?.b64_json;
        if (b64) {
          void recordAiImageSpend("openai", 1);
          void recordIntegrationSuccess("openai", { activeModel: model });
          return {
            dataUrl: `data:image/png;base64,${b64}`,
            modelUsed: model,
          };
        }
        const url = json?.data?.[0]?.url;
        if (url) {
          const downloaded = await loadImageBuffer(url);
          void recordAiImageSpend("openai", 1);
          void recordIntegrationSuccess("openai", { activeModel: model });
          return {
            dataUrl: `data:${downloaded.mimeType};base64,${downloaded.buffer.toString("base64")}`,
            modelUsed: model,
          };
        }
      } else {
        lastErr = (await res.text().catch(() => `HTTP ${res.status}`)).slice(0, 220);
      }
    } catch (e: any) {
      lastErr = e?.message || String(e);
    } finally {
      clearTimeout(timer);
    }
  }

  throw new Error(`OpenAI Image error: ${lastErr}`);
}

async function generateWithGeminiFallback(
  sourceImg: { buffer: Buffer; mimeType: string },
  prompt: string,
  geminiKey: string,
): Promise<{ dataUrl: string; modelUsed: string }> {
  const models = await resolveOrderedImageModels("gemini", geminiKey);
  let lastErr = "Gemini no devolvió imagen.";

  for (const model of models) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 70000);
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(geminiKey)}`;
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          contents: [
            {
              role: "user",
              parts: [
                {
                  inlineData: {
                    mimeType: sourceImg.mimeType,
                    data: sourceImg.buffer.toString("base64"),
                  },
                },
                { text: prompt },
              ],
            },
          ],
          generationConfig: {
            responseModalities: ["IMAGE", "TEXT"],
            imageConfig: { aspectRatio: "2:3" },
          },
        }),
      });

      if (res.ok) {
        const json = await res.json();
        const parts = json?.candidates?.[0]?.content?.parts || [];
        const imgPart = parts.find((p: any) => p?.inlineData?.data);
        if (imgPart?.inlineData?.data) {
          const mime = imgPart.inlineData.mimeType || "image/png";
          void recordAiImageSpend("gemini", 1);
          void recordIntegrationSuccess("gemini", { activeModel: model });
          return {
            dataUrl: `data:${mime};base64,${imgPart.inlineData.data}`,
            modelUsed: model,
          };
        }
      } else {
        lastErr = (await res.text().catch(() => `HTTP ${res.status}`)).slice(0, 220);
      }
    } catch (e: any) {
      lastErr = e?.message || String(e);
    } finally {
      clearTimeout(timer);
    }
  }

  throw new Error(`Gemini Image error: ${lastErr}`);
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
        .resize(1080, 1440, { fit: "inside", withoutEnlargement: true })
        .webp({ quality: 88 })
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
          template_manifest: Prisma.DbNull,
          manifest_version: 0,
        },
      });

      invalidateTemplateVisualSpecCache(slug);
      invalidateTemplateManifestCache(slug);
      invalidateProductsCache();
      revalidateStorefrontCatalog(slug);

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

    const [openaiCred, geminiCred] = await Promise.all([
      resolveIntegrationCredential("openai").catch(() => null),
      resolveIntegrationCredential("gemini").catch(() => null),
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
            "No hay credenciales activas de OpenAI ni Gemini configuradas para regenerar la imagen.",
        },
        { status: 503 },
      );
    }

    const sourceImg = await loadImageBuffer(sourceImageUrl);
    const prompt = buildSubtleRegenerationPrompt({
      name:
        (typeof body.name === "string" && body.name.trim()) ||
        existingRow?.name ||
        slug,
      category:
        (typeof body.category === "string" && body.category.trim()) ||
        existingRow?.category ||
        null,
      description:
        (typeof body.description === "string" && body.description.trim()) ||
        existingRow?.description ||
        null,
      customNote: typeof body.customNote === "string" ? body.customNote : null,
    });

    let generated: { dataUrl: string; modelUsed: string } | null = null;
    let providerUsed: "openai" | "gemini" = "openai";

    if (hasOpenAI) {
      try {
        generated = await generateWithOpenAI(sourceImg, prompt, openaiKey);
        providerUsed = "openai";
      } catch (err) {
        console.warn("[regenerate-image] OpenAI error, trying fallback:", err);
        if (!hasGemini) throw err;
      }
    }

    if (!generated && hasGemini) {
      generated = await generateWithGeminiFallback(sourceImg, prompt, geminiKey);
      providerUsed = "gemini";
    }

    if (!generated) {
      return NextResponse.json(
        { error: "No se pudo generar la nueva versión en este momento." },
        { status: 502 },
      );
    }

    // Comprimir preview para respuesta JSON rápida manteniendo nitidez (1080px WebP)
    const rawOutBuf = (await loadImageBuffer(generated.dataUrl)).buffer;
    const optimizedWebp = await sharp(rawOutBuf)
      .rotate()
      .resize(1080, 1440, { fit: "inside", withoutEnlargement: true })
      .webp({ quality: 88 })
      .toBuffer();

    const executionSeconds = Number(((Date.now() - startTime) / 1000).toFixed(1));

    return NextResponse.json({
      success: true,
      previewDataUrl: `data:image/webp;base64,${optimizedWebp.toString("base64")}`,
      providerUsed,
      modelUsed: generated.modelUsed,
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
