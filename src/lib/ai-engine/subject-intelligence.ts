import { createHash } from "crypto";
import sharp from "sharp";
import { z } from "zod";
import { detectGeminiSafetyBlock } from "@/lib/ai-engine/content-moderation";
import type { SubjectBiologicalProfile } from "@/lib/ai-engine/random-pet-engine";

export interface SubjectImageInput {
  buffer: Buffer;
  mimeType: string;
  base64: string;
}

export interface HumanBiologicalProfile {
  presentation: string;
  skinTone: string;
  hairStyle: string;
  distinctiveFeatures: string;
}

export interface SubjectAnalysisResult {
  status: "valid" | "uncertain" | "invalid_no_pet" | "unsafe_blocked";
  confidence: number;
  uniquePetsCount: number;
  uniqueHumansCount: number;
  primarySpecies: "dog" | "cat" | "other";
  pets: SubjectBiologicalProfile[];
  humans: HumanBiologicalProfile[];
  invalidReasonEs: string | null;
  compactSwatch: string;
  doubleChecked: boolean;
  providerUsed: "openai" | "gemini" | "fallback";
}

const RawSubjectVisionSchema = z.object({
  status: z.enum(["valid", "uncertain", "invalid_no_pet"]).default("valid"),
  confidence: z.number().min(0).max(1).default(0.85),
  uniquePetsCount: z.number().int().min(0).max(6).default(1),
  uniqueHumansCount: z.number().int().min(0).max(6).default(0),
  pets: z
    .array(
      z.object({
        species: z.string().min(1).max(40).default("dog"),
        breedOrMix: z.string().min(1).max(80).default("mixed breed"),
        coatColors: z.array(z.string().max(40)).max(5).default([]),
        uniqueMarkings: z.string().max(160).default("natural coat markings"),
        furLength: z.string().max(60).default("medium coat"),
        eyeColor: z.string().max(40).default("brown"),
        noseColor: z.string().max(40).default("black"),
        earShape: z.string().max(60).default("natural ears"),
      }),
    )
    .max(6)
    .default([]),
  humans: z
    .array(
      z.object({
        presentation: z.string().max(60).default("adult"),
        skinTone: z.string().max(60).default("natural skin tone"),
        hairStyle: z.string().max(100).default("natural hair"),
        distinctiveFeatures: z.string().max(120).default("none"),
      }),
    )
    .max(4)
    .default([]),
  invalidReasonEs: z.string().max(180).nullable().default(null),
});

const SUBJECT_CACHE_TTL_MS = 30 * 60 * 1000;
const SUBJECT_CACHE_MAX = 150;
const subjectCache = new Map<
  string,
  { value: SubjectAnalysisResult; expiresAt: number }
>();

export function invalidateSubjectIntelligenceCache(): void {
  subjectCache.clear();
}

function buildCacheKey(
  images: SubjectImageInput[],
  allowsHumans: boolean,
): string {
  const hash = createHash("sha256").update(`v2|h=${allowsHumans ? 1 : 0}`);
  for (const img of images.slice(0, 4)) {
    hash
      .update("|")
      .update(img.buffer.subarray(0, Math.min(img.buffer.length, 49152)))
      .update(`:${img.buffer.length}`);
  }
  return hash.digest("hex").slice(0, 32);
}

async function resizeForVision(
  img: SubjectImageInput,
  maxDim: number,
): Promise<{ mimeType: string; base64: string }> {
  try {
    if (img.buffer.length <= 85 * 1024 && maxDim <= 512) {
      return { mimeType: img.mimeType, base64: img.base64 };
    }
    const resized = await sharp(img.buffer)
      .rotate()
      .resize({
        width: maxDim,
        height: maxDim,
        fit: "inside",
        withoutEnlargement: true,
      })
      .jpeg({ quality: 80 })
      .toBuffer();
    return {
      mimeType: "image/jpeg",
      base64: resized.toString("base64"),
    };
  } catch {
    return { mimeType: img.mimeType, base64: img.base64 };
  }
}

export function formatSubjectBiologicalSwatch(params: {
  uniquePetsCount: number;
  uniqueHumansCount: number;
  pets: SubjectBiologicalProfile[];
  humans: HumanBiologicalProfile[];
}): string {
  const { uniquePetsCount, uniqueHumansCount, pets, humans } = params;
  const header = `SUBJECT COUNT: ${uniqueHumansCount} human(s), ${uniquePetsCount} pet(s).${uniqueHumansCount === 0 ? " NO HUMANS IN PHOTO." : ""}`;
  const petLines = pets.slice(0, 4).map((p, idx) => {
    const colors = p.coatColors.length ? p.coatColors.join("/") : "natural";
    return `${idx + 1}) ${p.species.toUpperCase()} — ${p.breedOrMix}: ${colors} ${p.furLength}; markings: ${p.uniqueMarkings}; eyes: ${p.eyeColor}; nose: ${p.noseColor}; ears: ${p.earShape}.`;
  });
  const humanLines =
    uniqueHumansCount > 0
      ? humans
          .slice(0, 2)
          .map(
            (h, idx) =>
              `Human #${idx + 1}: ${h.presentation}, ${h.skinTone}, hair: ${h.hairStyle}${h.distinctiveFeatures && h.distinctiveFeatures.toLowerCase() !== "none" ? `, ${h.distinctiveFeatures}` : ""}.`,
          )
      : [];

  return [header, ...petLines, ...humanLines].join("\n").trim();
}

function buildVisionPrompt(totalPhotos: number, allowsHumans: boolean): string {
  const multiAngle =
    totalPhotos > 1
      ? ` The customer uploaded ${totalPhotos} photos: first deduplicate if multiple photos show DIFFERENT ANGLES of the SAME individual pet/person (do NOT double-count!), OR count every distinct animal/person if they are different individuals.`
      : "";

  return `You are Apolena's Subject Intelligence Engine. Inspect the ${totalPhotos} uploaded customer photo(s) carefully.${multiAngle}

Return STRICT JSON ONLY with this exact schema:
{
  "status": "valid" | "uncertain" | "invalid_no_pet",
  "confidence": 0.0..1.0,
  "uniquePetsCount": integer,
  "uniqueHumansCount": integer,
  "pets": [
    {
      "species": "dog | cat | rabbit | guinea_pig | hamster | bird | parrot | turtle | ferret | reptile | other",
      "breedOrMix": "specific breed or mix",
      "coatColors": ["main coat/feather/shell colors"],
      "uniqueMarkings": "facial/chest markings only (stripes, blaze, eyebrow pips, white chin, spots)",
      "furLength": "short sleek / plush / curly / long silky / feathers / shell",
      "eyeColor": "iris color",
      "noseColor": "nose or beak color",
      "earShape": "upright / folded / floppy / crest / none"
    }
  ],
  "humans": [
    {
      "presentation": "approximate age and gender presentation (ONLY if humans are actually present)",
      "skinTone": "skin tone",
      "hairStyle": "hair color, length, and style",
      "distinctiveFeatures": "glasses, beard, freckles, or 'none'"
    }
  ],
  "invalidReasonEs": "If status is invalid_no_pet, short friendly Spanish sentence (max 18 words) explaining what was detected; otherwise null"
}

CRITICAL RULES:
1. VALIDATION: Mark "invalid_no_pet" ONLY when there is genuinely NO real animal/pet visible (e.g., empty room, car, object, landscape, screenshot, text, or human-only photo when ${allowsHumans ? "neither a pet nor a portrait subject is clear" : "NO pet is present"}). If a pet IS present even if blurry, dim, or partially occluded, mark "valid" or "uncertain" (NEVER falsely mark a real pet as invalid_no_pet).
2. STRICTLY POSE-FREE BIOLOGICAL IDENTITY: Record ONLY permanent biological traits. STRICTLY OMIT posture, camera angle, mouth state (open/closed/panting/tongue/slobber), facial expression, collars, harnesses, leashes, everyday clothes, lighting, and background.
3. Keep every field ultra-concise. Return STRICT JSON ONLY.`;
}

function normalizeVisionPayload(
  raw: unknown,
  allowsHumans: boolean,
  doubleChecked: boolean,
  providerUsed: "openai" | "gemini",
): SubjectAnalysisResult | null {
  const parsed = RawSubjectVisionSchema.safeParse(raw);
  if (!parsed.success) return null;
  const d = parsed.data;

  // Enforce consistent status based on counts
  let status = d.status;
  if (d.uniquePetsCount === 0 && !(allowsHumans && d.uniqueHumansCount > 0)) {
    status = d.confidence >= 0.7 ? "invalid_no_pet" : "uncertain";
  } else if (d.uniquePetsCount > 0 && status === "invalid_no_pet") {
    status = "valid";
  }

  const firstSpeciesRaw = (d.pets[0]?.species || "").toLowerCase();
  const primarySpecies: "dog" | "cat" | "other" = firstSpeciesRaw.includes("cat")
    ? "cat"
    : firstSpeciesRaw.includes("dog")
      ? "dog"
      : "other";

  const compactSwatch = formatSubjectBiologicalSwatch({
    uniquePetsCount: d.uniquePetsCount,
    uniqueHumansCount: d.uniqueHumansCount,
    pets: d.pets,
    humans: d.humans,
  });

  return {
    status,
    confidence: d.confidence,
    uniquePetsCount: d.uniquePetsCount,
    uniqueHumansCount: d.uniqueHumansCount,
    primarySpecies,
    pets: d.pets,
    humans: d.humans,
    invalidReasonEs:
      status === "invalid_no_pet"
        ? d.invalidReasonEs ||
          "No detectamos una mascota en tu foto, así que creamos una muestra aleatoria para que veas el estilo."
        : null,
    compactSwatch,
    doubleChecked,
    providerUsed,
  };
}

async function runVisionPass(params: {
  images: Array<{ mimeType: string; base64: string }>;
  prompt: string;
  detail: "low" | "auto";
  openaiKey?: string;
  geminiKey?: string;
}): Promise<
  | { raw: unknown; provider: "openai" | "gemini"; unsafeBlocked?: false }
  | { raw: null; provider: "openai" | "gemini"; unsafeBlocked: true }
  | null
> {
  const { images, prompt, detail, openaiKey = "", geminiKey = "" } = params;
  const hasGemini = Boolean(geminiKey && !geminiKey.includes("your_"));
  const hasOpenAI = Boolean(openaiKey && !openaiKey.includes("your_"));

  // Prefer Gemini Flash Lite (ultra-fast & cheap) when available, fallback seamlessly to OpenAI gpt-4o-mini
  if (hasGemini) {
    for (const modelId of ["gemini-flash-lite-latest", "gemini-flash-latest"]) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8000);
      try {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${modelId}:generateContent?key=${encodeURIComponent(geminiKey)}`;
        const parts: any[] = [
          { text: prompt },
          ...images.map((img) => ({
            inlineData: { mimeType: img.mimeType, data: img.base64 },
          })),
        ];
        const res = await fetch(url, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            contents: [{ role: "user", parts }],
            generationConfig: {
              temperature: 0.05,
              maxOutputTokens: 480,
              responseMimeType: "application/json",
              thinkingConfig: { thinkingBudget: 0 },
            },
          }),
        });
        if (!res.ok) continue;
        const json = await res.json();
        // FAIL-CLOSED: jamás hacer fail-open cuando Gemini bloquea una imagen por SAFETY / PROHIBITED_CONTENT
        if (detectGeminiSafetyBlock(json)) {
          return { raw: null, provider: "gemini", unsafeBlocked: true };
        }
        const text = json?.candidates?.[0]?.content?.parts
          ?.map((p: any) => p.text || "")
          .join("")
          .trim();
        if (!text) continue;
        const cleaned = text
          .replace(/^```json\s*/i, "")
          .replace(/^```\s*/i, "")
          .replace(/\s*```$/i, "")
          .trim();
        return { raw: JSON.parse(cleaned), provider: "gemini" };
      } catch {
        // Fallback to next model or OpenAI
      } finally {
        clearTimeout(timer);
      }
    }
  }

  if (hasOpenAI) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 9000);
    try {
      const content: any[] = [
        { type: "text", text: prompt },
        ...images.map((img) => ({
          type: "image_url",
          image_url: {
            url: `data:${img.mimeType};base64,${img.base64}`,
            detail,
          },
        })),
      ];
      const res = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${openaiKey}`,
        },
        signal: controller.signal,
        body: JSON.stringify({
          model: "gpt-4o-mini",
          temperature: 0.05,
          max_tokens: 460,
          response_format: { type: "json_object" },
          messages: [{ role: "user", content }],
        }),
      });
      if (res.ok) {
        const json = await res.json();
        const choice = json?.choices?.[0];
        if (
          choice?.finish_reason === "content_filter" ||
          Boolean(choice?.message?.refusal)
        ) {
          return { raw: null, provider: "openai", unsafeBlocked: true };
        }
        const text = choice?.message?.content?.trim();
        if (text) {
          return { raw: JSON.parse(text), provider: "openai" };
        }
      }
    } catch {
      // Fail-open below only for transient network outages
    } finally {
      clearTimeout(timer);
    }
  }

  return null;
}

/**
 * Subject Intelligence Engine v2.0:
 * - Analiza 1..4 fotos del cliente en una sola pasada y produce perfil biológico pose-free.
 * - Realiza doble verificación automática (`detail: "auto"`, 768 px) si hay duda o sospecha
 *   de foto inválida antes de activar el `Random Pet Engine` (Opción B).
 * - Caché LRU de 30 min para reutilización instantánea (0 ms) al cambiar de plantilla o reintentar.
 */
export async function analyzeCustomerSubjects(params: {
  images: SubjectImageInput[];
  allowsHumans?: boolean;
  openaiKey?: string;
  geminiKey?: string;
  fallbackSpecies?: "dog" | "cat" | "other";
}): Promise<SubjectAnalysisResult> {
  const cleanImages = params.images.slice(0, 4);
  const allowsHumans = Boolean(params.allowsHumans);
  const cacheKey = buildCacheKey(cleanImages, allowsHumans);

  const cached = subjectCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.value;
  }

  const prompt = buildVisionPrompt(cleanImages.length, allowsHumans);
  const fastImgs = await Promise.all(
    cleanImages.map((img) => resizeForVision(img, 512)),
  );

  const pass1 = await runVisionPass({
    images: fastImgs,
    prompt,
    detail: "low",
    openaiKey: params.openaiKey,
    geminiKey: params.geminiKey,
  });

  if (pass1?.unsafeBlocked) {
    const blocked: SubjectAnalysisResult = {
      status: "unsafe_blocked",
      confidence: 0.99,
      uniquePetsCount: 0,
      uniqueHumansCount: 0,
      primarySpecies: "other",
      pets: [],
      humans: [],
      invalidReasonEs:
        "Esta imagen contiene contenido no permitido por nuestras políticas de seguridad. Por favor sube una fotografía apropiada de tu mascota.",
      compactSwatch: "",
      doubleChecked: false,
      providerUsed: pass1.provider,
    };
    subjectCache.set(cacheKey, {
      value: blocked,
      expiresAt: Date.now() + SUBJECT_CACHE_TTL_MS,
    });
    return blocked;
  }

  let result = pass1
    ? normalizeVisionPayload(pass1.raw, allowsHumans, false, pass1.provider)
    : null;

  // Double-check protocol: never discard a real pet due to low lighting, blur, or small crop
  const needsDoubleCheck = Boolean(
    result &&
      (result.status === "uncertain" ||
        (result.status === "invalid_no_pet" && result.confidence < 0.88)),
  );

  if (needsDoubleCheck) {
    const highResImgs = await Promise.all(
      cleanImages.map((img) => resizeForVision(img, 768)),
    );
    const pass2 = await runVisionPass({
      images: highResImgs,
      prompt:
        prompt +
        "\nDOUBLE-CHECK PASS: Inspect closely for partially visible, dark, or blurry pets before declaring invalid_no_pet.",
      detail: "auto",
      openaiKey: params.openaiKey,
      geminiKey: params.geminiKey,
    });
    if (pass2?.unsafeBlocked) {
      return {
        status: "unsafe_blocked",
        confidence: 0.99,
        uniquePetsCount: 0,
        uniqueHumansCount: 0,
        primarySpecies: "other",
        pets: [],
        humans: [],
        invalidReasonEs:
          "Esta imagen contiene contenido no permitido por nuestras políticas de seguridad. Por favor sube una fotografía apropiada de tu mascota.",
        compactSwatch: "",
        doubleChecked: true,
        providerUsed: pass2.provider,
      };
    }
    const verified = pass2
      ? normalizeVisionPayload(pass2.raw, allowsHumans, true, pass2.provider)
      : null;
    if (verified) {
      result = verified;
    }
  }

  // Fail-open safe default if both Vision APIs are unreachable
  if (!result) {
    const species = params.fallbackSpecies || "dog";
    result = {
      status: "valid",
      confidence: 0.5,
      uniquePetsCount: cleanImages.length,
      uniqueHumansCount: 0,
      primarySpecies: species,
      pets: [],
      humans: [],
      invalidReasonEs: null,
      compactSwatch: `SUBJECT COUNT: 0 human(s), ${cleanImages.length} pet(s). NO HUMANS IN PHOTO.`,
      doubleChecked: false,
      providerUsed: "fallback",
    };
  }

  if (subjectCache.size >= SUBJECT_CACHE_MAX) {
    const oldest = subjectCache.keys().next().value;
    if (oldest) subjectCache.delete(oldest);
  }
  subjectCache.set(cacheKey, {
    value: result,
    expiresAt: Date.now() + SUBJECT_CACHE_TTL_MS,
  });

  return result;
}
