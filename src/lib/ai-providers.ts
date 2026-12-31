import * as fal from "@fal-ai/serverless-client";
import { createHash } from "crypto";
import fs from "fs";
import path from "path";
import sharp from "sharp";
import {
  FamousCharacter,
  getCharacterById,
  FAMOUS_CHARACTERS,
} from "@/data/characters";
import { AIProviderId, ApiKeysOverride, GeneratedVariant } from "./types";
import {
  evaluatePortraitQuality,
  getLearnedCharacterPromptHints,
  QualityBreakdown,
} from "./ai-quality-judge";
import {
  invalidateAiModelCache,
  isModelRetiredOrMissingError,
  reportAiProviderDegradation,
  resolveOrderedImageModels,
} from "./ai-model-registry";
import {
  recordIntegrationSuccess,
  resolveIntegrationCredential,
} from "./integrations-service";
import { recordAiImageSpend } from "./ai-balance-monitor";
import {
  buildPencilPortraitPrompt,
  isPencilPortraitTemplate,
} from "./pencil-portrait";
import { isDuoCharacter } from "./duo-wall-art";
import {
  artModeUsesReferenceScene,
  buildAdaptiveUniversalDirective,
  buildPureMediumPrompt,
  isAdaptiveSubjectMode,
  resolveTemplateMeta,
  subjectModeAllowsHumans,
  subjectModeUsesDualSlots,
  type ArtTechniqueMode,
  type SubjectMode,
} from "./studio-templates";

export interface PipelineProgressCallback {
  (progress: number, stepLabel: string, stage: string): void;
}

export type GenerationSpeedMode = "fast_single" | "dual";

export interface MultiModelFusionInput {
  petImageUrl: string;
  extraPetImageUrls?: string[];
  secondPetImageUrl?: string | null;
  characterInput: FamousCharacter | string;
  customThemeImageUrl?: string | null;
  customPrompt?: string | null;
  /** Notas internas de dirección artística / corrección del Quality Judge (separadas de customPrompt del cliente) */
  internalArtDirection?: string | null;
  provider: AIProviderId;
  apiKeys?: ApiKeysOverride;
  onProgress?: PipelineProgressCallback;
  species?: "dog" | "cat" | "both" | "other";
  generationMode?: GenerationSpeedMode;
  preferredProvider?: "gemini" | "openai";
  variationIndex?: number;
}

export interface MultiModelFusionOutput {
  outputImageUrl: string;
  hdOutputImageUrl: string;
  executionSeconds: number;
  providerUsed: AIProviderId;
  modelUsed: string;
  variants: GeneratedVariant[];
  isSimulation?: boolean;
  simulationReason?: string;
}

interface ResolvedImageData {
  buffer: Buffer;
  mimeType: string;
  base64: string;
  ext: string;
}

/**
 * Resolves a data URI, local public path, or remote URL into Buffer + base64 + mimeType
 */
async function resolveImageData(source: string): Promise<ResolvedImageData> {
  if (source.startsWith("data:")) {
    const commaIdx = source.indexOf(",");
    const header = source.substring(0, commaIdx);
    const base64 = source.substring(commaIdx + 1);
    const mimeMatch = header.match(/:(.*?);/);
    const mimeType = mimeMatch ? mimeMatch[1] : "image/jpeg";
    const ext = mimeType.includes("png")
      ? "png"
      : mimeType.includes("webp")
        ? "webp"
        : "jpg";
    return {
      buffer: Buffer.from(base64, "base64"),
      mimeType,
      base64,
      ext,
    };
  }

  if (source.startsWith("http://") || source.startsWith("https://")) {
    if (!source.includes("localhost") && !source.includes("127.0.0.1")) {
      const res = await fetch(source);
      if (!res.ok)
        throw new Error(`No se pudo descargar la imagen remota: ${source}`);
      const arrayBuf = await res.arrayBuffer();
      const buffer = Buffer.from(arrayBuf);
      const mimeType = res.headers.get("content-type") || "image/jpeg";
      const ext = mimeType.includes("png")
        ? "png"
        : mimeType.includes("webp")
          ? "webp"
          : "jpg";
      return {
        buffer,
        mimeType,
        base64: buffer.toString("base64"),
        ext,
      };
    }
  }

  // Local public directory file
  const cleanPath = source.replace(/^https?:\/\/[^\/]+/, "");
  const localFile = path.join(process.cwd(), "public", cleanPath);
  if (fs.existsSync(localFile)) {
    const buffer = fs.readFileSync(localFile);
    const extName = path.extname(localFile).toLowerCase();
    const mimeMap: Record<string, string> = {
      ".png": "image/png",
      ".jpg": "image/jpeg",
      ".jpeg": "image/jpeg",
      ".webp": "image/webp",
    };
    const mimeType = mimeMap[extName] || "image/jpeg";
    return {
      buffer,
      mimeType,
      base64: buffer.toString("base64"),
      ext: extName.replace(".", "") || "jpg",
    };
  }

  throw new Error(`No se pudo resolver la imagen: ${source.substring(0, 60)}`);
}

/**
 * Sanitizes any character prompt so it is 100% species-neutral and never forces
 * a hardcoded animal (such as "an orange tabby cat", "a majestic cat", "tabby cat",
 * "feline", "dog", "canine") over the user's actual uploaded pet photo.
 */
export function sanitizeCharacterPromptToSpeciesNeutral(
  rawPrompt: string,
  hasSecondPet: boolean = false,
): string {
  const replacementSubject = hasSecondPet
    ? "the uploaded pets from the reference photos"
    : "the uploaded pet from the reference photo";

  let cleaned = rawPrompt || "";

  // Replace specific multi-word animal subject phrases first
  cleaned = cleaned.replace(
    /\b(?:a|an|the)\s+(?:majestic\s+|regal\s+|noble\s+|cute\s+|adorable\s+|photorealistic\s+|fluffy\s+|charming\s+|happy\s+|playful\s+|small\s+|large\s+|young\s+|long[- ]haired\s+|short[- ]haired\s+|curly[- ]haired\s+|white\s+|black\s+|brown\s+|golden\s+|orange\s+|ginger\s+|grey\s+|gray\s+|cream\s+|beige\s+|spotted\s+|striped\s+|calico\s+|tortoiseshell\s+|tuxedo\s+|tabby\s+)*(?:portrait\s+of\s+(?:a|an|the)\s+)?(?:orange\s+tabby\s+|black\s+and\s+white\s+|orange\s+and\s+black\s+|tuxedo\s+|siamese\s+|persian\s+|tabby\s+|ginger\s+|golden\s+retriever\s+|french\s+bulldog\s+|pug\s+)*(?:cat|cats|kitten|kittens|feline|felines|dog|dogs|puppy|puppies|canine|canines|pet|pets)\b/gi,
    `a portrait of ${replacementSubject}`,
  );

  // Strip sample-animal fur/coat color, coat length, and eye color leaks so they never graft onto the customer's pet
  cleaned = cleaned.replace(
    /\b(?:with|featuring|showing|having|and)\s+(?:striking\s+|bright\s+|piercing\s+|vivid\s+|soft\s+|long\s+|short\s+|thick\s+|fluffy\s+|silky\s+|curly\s+|glossy\s+|vibrant\s+)*(?:(?:orange|black|white|brown|golden|ginger|grey|gray|cream|tan|yellow|amber|blue|green|hazel|dark|light|spotted|striped|calico|tortoiseshell|tabby)(?:\s+and\s+(?:orange|black|white|brown|golden|ginger|grey|gray|cream|tan))?\s+)+(?:fur|coat|eyes|ears|pelage|plumage)\b/gi,
    "",
  );
  cleaned = cleaned.replace(
    /\b(?:striking\s+|bright\s+|piercing\s+|vivid\s+|soft\s+)*(?:blue|green|amber|hazel|yellow|brown)\s+eyes\b/gi,
    "expressive eyes",
  );
  cleaned = cleaned.replace(
    /\b(?:fluffy|long[- ]haired|short[- ]haired|curly[- ]haired)\s+(?:fur|coat|body|chest)\b/gi,
    "natural coat",
  );
  cleaned = cleaned.replace(
    /\b(?:a|an|the)\s+(?:fluffy|white|black|brown|golden|orange|ginger|grey|gray|cream|spotted|striped)\s+(?:pet|animal)\b/gi,
    replacementSubject,
  );

  // Replace remaining standalone species terms (English & Spanish) that might bias generation
  cleaned = cleaned.replace(
    /\b(?:orange\s+tabby\s+cat|tabby\s+cat|tuxedo\s+cat|siamese\s+cat|feline|cat|kitten|gato|gata|gatito|felino|perro|perra|perrito|canino)\b/gi,
    replacementSubject,
  );

  // Clean up accidental duplicate "of a portrait of" and extra whitespace/punctuation
  cleaned = cleaned
    .replace(/portrait\s+of\s+a\s+portrait\s+of/gi, "portrait of")
    .replace(/\s+,/g, ",")
    .replace(/\s+\./g, ".")
    .replace(/\s{2,}/g, " ")
    .trim();

  return cleaned;
}

// In-memory LRU cache (30 min TTL) for subject identity fingerprints:
// Switching styles or requesting "Probar otra variación" with the same photo takes 0 ms!
const identityFingerprintCache = new Map<
  string,
  { value: string; expiresAt: number }
>();
const FINGERPRINT_CACHE_TTL_MS = 30 * 60 * 1000;
const FINGERPRINT_CACHE_MAX = 120;

function computeFingerprintCacheKey(
  pet1Data: ResolvedImageData,
  pet2Data: ResolvedImageData | null,
  subjectMode: SubjectMode,
  extraPetImages: ResolvedImageData[] = [],
): string {
  const hash = createHash("sha256")
    .update(subjectMode)
    .update("|")
    .update(pet1Data.buffer.subarray(0, Math.min(pet1Data.buffer.length, 65536)))
    .update(`:${pet1Data.buffer.length}`);
  if (pet2Data) {
    hash
      .update("|")
      .update(
        pet2Data.buffer.subarray(0, Math.min(pet2Data.buffer.length, 65536)),
      )
      .update(`:${pet2Data.buffer.length}`);
  }
  for (const extra of extraPetImages.slice(0, 3)) {
    hash
      .update("|e|")
      .update(extra.buffer.subarray(0, Math.min(extra.buffer.length, 32768)))
      .update(`:${extra.buffer.length}`);
  }
  return hash.digest("hex").slice(0, 32);
}

async function downscaleForFastVision(
  img: ResolvedImageData,
  maxDim = 512,
): Promise<{ mimeType: string; base64: string }> {
  try {
    if (img.buffer.length <= 90 * 1024) {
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
      .jpeg({ quality: 78 })
      .toBuffer();
    return {
      mimeType: "image/jpeg",
      base64: resized.toString("base64"),
    };
  } catch {
    return { mimeType: img.mimeType, base64: img.base64 };
  }
}

/**
 * Extracts a concise, high-precision physical fingerprint of the user's uploaded subject(s)
 * (1 pet, 2 pets, or owner+pet) using fast Gemini Flash Vision (~1.0 s) with LRU caching
 * and automatic OpenAI fallback.
 */
async function extractPetIdentityFingerprint(
  pet1Data: ResolvedImageData,
  pet2Data: ResolvedImageData | null,
  openaiKey?: string,
  geminiKey?: string,
  subjectMode: SubjectMode = "single_pet",
  extraPetImages: ResolvedImageData[] = [],
): Promise<string | null> {
  const cleanExtras = pet2Data ? [] : extraPetImages.slice(0, 3);
  const totalPhotos = 1 + (pet2Data ? 1 : 0) + cleanExtras.length;
  const cacheKey = computeFingerprintCacheKey(
    pet1Data,
    pet2Data,
    subjectMode,
    cleanExtras,
  );
  const cached = identityFingerprintCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.value;
  }

  const isAdaptive = isAdaptiveSubjectMode(subjectMode);
  const allowsHumans = subjectModeAllowsHumans(subjectMode);
  const photoRangeDesc =
    totalPhotos > 1
      ? `ALL ${totalPhotos} uploaded customer photos (Image 1 through Image ${totalPhotos})`
      : "Image 1";
  const multiAngleSynthesisNote =
    cleanExtras.length > 0
      ? ` IMPORTANT: The customer uploaded ${totalPhotos} photos. First determine whether multiple photos show DIFFERENT ANGLES of the SAME individual pet/person (do NOT double-count them — instead synthesize facial markings, fur texture, ears, eyes, and hair across ALL angles for higher accuracy!) OR distinct pets/people (include EVERY unique pet and featured person in the count and description).`
      : "";

  const promptText = isAdaptive
    ? `Inspect ${photoRangeDesc} at high visual detail.${multiAngleSynthesisNote} Start on line 1 with the exact UNIQUE subject count: "SUBJECT COUNT: <H> human(s), <P> pet(s)." (if 0 humans, add "NO HUMANS IN PHOTO"). Then write a concise forensic identity sheet (max 110 words) describing EVERY unique pet (exact species, breed/mix, fur colors, facial markings, eyes, ears, texture) and — ONLY if humans are actually present — EVERY unique featured human (approximate age/gender presentation, skin tone, hair color/style, glasses/facial hair, expression) synthesized across ${photoRangeDesc}. Output ONLY the factual physical count and description.`
    : allowsHumans
      ? `Inspect ${photoRangeDesc} at high visual detail.${multiAngleSynthesisNote} Write a concise forensic identity sheet (max 105 words) describing BOTH the unique human(s) AND the unique pet(s) visible across ${photoRangeDesc} so a master portrait artist preserves EVERY subject's exact recognizable identity:
1. HUMAN(S): Approximate age/gender presentation, exact skin tone, face shape, eye color, hair color/length/style, glasses or facial hair if present, natural expression.
2. PET(S): Exact species (DOG/CAT/other), breed/mix, exact fur base colors and facial markings, eye color, nose color, ear shape/posture, fur texture.
Output ONLY the factual physical description, nothing else.`
      : `Inspect ${photoRangeDesc} at high visual detail.${multiAngleSynthesisNote} Write a concise, forensic physical identity sheet (max 95 words) of ${pet2Data ? "Pet #1 (first image) and Pet #2 (second image)" : "the unique pet(s) across the uploaded photo(s)"} so a master portrait painter reproduces every EXACT individual animal without changing a single marking.
Explicitly state:
1. Exact animal species (DOG, CAT, or other) and specific breed/mix.
2. Exact fur/coat base colors, EVERY distinctive facial marking (stripes, tabby M, white blaze, eye patches, cheek fur, muzzle spots, chin/chest fur), exact fur length/texture (short sleek, smooth, silky, curly, fluffy, wiry), and matching coat color/texture on neck, chest, and paws.
3. Exact eye color (precise iris hue), exact nose color/shape, exact muzzle/snout length & width, exact ear shape/size/posture (upright, half-folded, floppy), and natural gaze/expression.
Output ONLY the factual physical description, nothing else.`;

  const [img1Small, img2Small, ...extraSmallImgs] = await Promise.all([
    downscaleForFastVision(pet1Data, 512),
    pet2Data ? downscaleForFastVision(pet2Data, 512) : Promise.resolve(null),
    ...cleanExtras.map((extra) => downscaleForFastVision(extra, 512)),
  ]);

  const remember = (text: string) => {
    if (identityFingerprintCache.size >= FINGERPRINT_CACHE_MAX) {
      const oldestKey = identityFingerprintCache.keys().next().value;
      if (oldestKey) identityFingerprintCache.delete(oldestKey);
    }
    identityFingerprintCache.set(cacheKey, {
      value: text,
      expiresAt: Date.now() + FINGERPRINT_CACHE_TTL_MS,
    });
    return text;
  };

  // 1. Primary path: OpenAI gpt-4o-mini (downscaled 512px, detail: "low")
  if (openaiKey && !openaiKey.includes("your_")) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 7000);
    try {
      const content: any[] = [
        { type: "text", text: promptText },
        {
          type: "image_url",
          image_url: {
            url: `data:${img1Small.mimeType};base64,${img1Small.base64}`,
            detail: "auto",
          },
        },
      ];
      if (img2Small) {
        content.push({
          type: "image_url",
          image_url: {
            url: `data:${img2Small.mimeType};base64,${img2Small.base64}`,
            detail: "auto",
          },
        });
      }
      for (const extraSmall of extraSmallImgs) {
        if (extraSmall) {
          content.push({
            type: "image_url",
            image_url: {
              url: `data:${extraSmall.mimeType};base64,${extraSmall.base64}`,
              detail: "auto",
            },
          });
        }
      }
      const res = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${openaiKey}`,
        },
        signal: controller.signal,
        body: JSON.stringify({
          model: "gpt-4o-mini",
          messages: [{ role: "user", content }],
          max_tokens: 180,
          temperature: 0.1,
        }),
      });
      clearTimeout(timer);
      if (res.ok) {
        const json = await res.json();
        const text = json?.choices?.[0]?.message?.content?.trim();
        if (text && !isVisionRefusal(text)) return remember(text);
      }
    } catch (e) {
      clearTimeout(timer);
      console.warn("[extractPetIdentityFingerprint OpenAI warning]:", e);
    }
  }

  // 2. Fallback: Gemini Flash Lite / Flash with thinkingBudget=0
  if (geminiKey && !geminiKey.includes("your_")) {
    try {
      const parts: any[] = [
        { inlineData: { mimeType: img1Small.mimeType, data: img1Small.base64 } },
      ];
      if (img2Small) {
        parts.push({
          inlineData: { mimeType: img2Small.mimeType, data: img2Small.base64 },
        });
      }
      for (const extraSmall of extraSmallImgs) {
        if (extraSmall) {
          parts.push({
            inlineData: {
              mimeType: extraSmall.mimeType,
              data: extraSmall.base64,
            },
          });
        }
      }
      parts.push({ text: promptText });

      const candidateVisionModels = [
        "gemini-flash-lite-latest",
        "gemini-flash-latest",
        "gemini-2.5-flash",
      ];
      for (const modelId of candidateVisionModels) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 7000);
        try {
          const url = `https://generativelanguage.googleapis.com/v1beta/models/${modelId}:generateContent?key=${encodeURIComponent(geminiKey)}`;
          const res = await fetch(url, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            signal: controller.signal,
            body: JSON.stringify({
              contents: [{ role: "user", parts }],
              generationConfig: {
                temperature: 0.1,
                maxOutputTokens: 200,
                thinkingConfig: { thinkingBudget: 0 },
              },
            }),
          });
          clearTimeout(timer);
          if (res.ok) {
            const json = await res.json();
            const text = json?.candidates?.[0]?.content?.parts
              ?.map((p: any) => p.text || "")
              .join(" ")
              .trim();
            if (text && !isVisionRefusal(text)) return remember(text);
          }
        } catch {
          clearTimeout(timer);
        }
      }
    } catch (e) {
      console.warn("[extractPetIdentityFingerprint Gemini warning]:", e);
    }
  }

  return null;
}

function parseDetectedSubjectsFromFingerprint(
  fingerprint?: string | null,
): { humansCount: number; petsCount: number } | null {
  if (!fingerprint) return null;
  const match = fingerprint.match(
    /SUBJECT COUNT:\s*(\d+)\s*human\(s\),\s*(\d+)\s*pet\(s\)/i,
  );
  if (!match) return null;
  return {
    humansCount: Number(match[1]),
    petsCount: Number(match[2]),
  };
}

/**
 * Builds the universal portrait fusion prompt supporting all template modes:
 * - scene_fusion / editorial_portrait (automatically adapts to 1 pet, multiple pets, or humans + pets!)
 * - pencil_graphite, watercolor, oil_classic, pop_art, name_drop (pure mediums)
 */
export function buildFusionPrompt(
  character: FamousCharacter,
  hasSecondPet: boolean,
  customPrompt?: string | null,
  extractedWardrobeDescription?: string | null,
  petIdentityFingerprint?: string | null,
  hasCustomReferenceImage: boolean = false,
  hasThemeRefImage: boolean = false,
  species?: "dog" | "cat" | "both" | "other",
  extraPhotosCount: number = 0,
): string {
  const templateMeta = resolveTemplateMeta(character);
  const { subjectMode, artMode, styleBlueprint } = templateMeta;

  if (artMode === "pencil_graphite" || isPencilPortraitTemplate(character.id)) {
    return buildPencilPortraitPrompt({
      hasSecondPet,
      petIdentityFingerprint,
      customPrompt,
    });
  }

  // Solo usar modo medio puro sin escena de referencia cuando NO existe una imagen de
  // diseño de referencia (o en el producto independiente Retrato a Lápiz).
  // Si el diseño tiene imagen de referencia (`hasThemeRefImage` o `hasCustomReferenceImage`),
  // SIEMPRE usamos la fusión multi-imagen para reproducir fielmente el diseño elegido.
  if (
    !hasThemeRefImage &&
    !hasCustomReferenceImage &&
    (artMode === "watercolor" ||
      artMode === "oil_classic" ||
      artMode === "pop_art" ||
      artMode === "name_drop")
  ) {
    return buildPureMediumPrompt({
      artMode,
      subjectMode,
      hasSecondImage: hasSecondPet,
      identityFingerprint: petIdentityFingerprint,
      styleBlueprint: styleBlueprint || character.prompt || character.description,
      customPrompt,
    });
  }

  const isAdaptive = isAdaptiveSubjectMode(subjectMode);
  const allowsHumans = subjectModeAllowsHumans(subjectMode);
  const isDuo = subjectMode === "duo_pets" || isDuoCharacter(character);

  const detectedCounts = parseDetectedSubjectsFromFingerprint(
    petIdentityFingerprint,
  );
  // Estilo Frame & Tail: las etiquetas "FUNCIONA CON" son solo referenciales.
  // Si la foto trae humanos, múltiples mascotas, varias fotos subidas o el conteo difiere de la plantilla,
  // activamos SIEMPRE el motor adaptativo universal para incluir a TODOS los sujetos reales sin rechazar ni omitir nadie.
  const shouldUseAdaptiveUniversal =
    isAdaptive ||
    extraPhotosCount > 0 ||
    detectedCounts === null ||
    detectedCounts.humansCount > 0 ||
    (detectedCounts.petsCount > 1 && !isDuo) ||
    (isDuo && !hasSecondPet && detectedCounts.petsCount !== 2);

  if (shouldUseAdaptiveUniversal) {
    const isCustomRef =
      hasCustomReferenceImage || character.id === "custom-reference";
    const hasVisualRef = isCustomRef || hasThemeRefImage;
    const totalCustomerPhotos = hasSecondPet ? 2 : 1 + extraPhotosCount;
    const refImageIndex = totalCustomerPhotos + 1;
    const customerImagesRange =
      totalCustomerPhotos > 1
        ? `IMAGES 1 through ${totalCustomerPhotos}`
        : "IMAGE 1";
    const rawAdaptiveConcept =
      styleBlueprint ||
      extractedWardrobeDescription ||
      character.prompt?.trim() ||
      (character.description || "").trim() ||
      character.name;
    const adaptiveConcept = sanitizeCharacterPromptToSpeciesNeutral(
      rawAdaptiveConcept,
      hasSecondPet || (detectedCounts?.petsCount ?? 1) > 1,
    );

    const detectedSubjects = detectedCounts
      ? {
          humansCount: detectedCounts.humansCount,
          petsCount: detectedCounts.petsCount,
          subjectsSummary: null,
        }
      : null;

    const adaptiveDirective = buildAdaptiveUniversalDirective({
      detected: detectedSubjects,
      styleBlueprint: adaptiveConcept,
      conceptDescription: `${character.name}${character.universe ? ` (${character.universe})` : ""}`,
    });

    const refRoleBlock = hasVisualRef
      ? `STUDIO ART DIRECTION — UNIVERSAL ADAPTIVE ROLES (STRICT VISUAL REFERENCE MATCH):
- ${customerImagesRange}: ALL CUSTOMER SUBJECTS. Render EVERY distinct pet and EVERY featured human actually present across the customer photo(s) with 100% recognizable facial likeness, species/breed anatomy, coat length, natural chest/neck/shoulder fur, markings, hair, and expression. If multiple photos show different angles of the same subject, synthesize them for higher accuracy; if they show distinct subjects, compose all of them together harmoniously.
- IMAGE ${refImageIndex}: PRIMARY DESIGN REFERENCE ("${character.name}"). FAITHFULLY RECREATE the EXACT scene, background setting, artistic medium, brushwork/texture, lighting mood, color palette, and compositional layout shown in Image ${refImageIndex}.
- CONDITIONAL WARDROBE RULE (CRITICAL): Include clothing, collars, headwear, jewelry, or props ONLY IF THEY ARE ACTUALLY PRESENT in Image ${refImageIndex}. If Image ${refImageIndex} depicts a natural bare-fur pet with NO clothes/collar, render 100% the customer pet's OWN natural neck, chest, shoulders, and fur texture/color from ${customerImagesRange} painted in the exact brushwork of Image ${refImageIndex} — STRICTLY NEVER invent costumes, collars, or medallions, and STRICTLY NEVER graft the sample animal's fur coat/color from Image ${refImageIndex} onto the customer's pet.
- POSTER TEXT RULE: If Image ${refImageIndex} contains decorative headline typography (such as a sample pet name), replace it ONLY with the name/text explicitly requested by the user in the EXACT same font, color, and placement; if the user did NOT request any name or text, remove the sample name cleanly and leave pure background.\n\n`
      : "";

    const extraAdaptivePrompt = customPrompt?.trim()
      ? `\n\nUSER EXPLICIT EDIT / CUSTOMIZATION REQUEST (HIGH PRIORITY — MUST BE CLEARLY VISIBLE):\n"${customPrompt.trim()}"\nVisibly incorporate this requested change into the portrait (overriding style defaults where needed for the requested edit) while preserving 100% of the customer subject(s)' exact facial likeness and full-bleed framing.`
      : "";

    return `${refRoleBlock}${adaptiveDirective}${
      petIdentityFingerprint
        ? `\n\nSUBJECT IDENTITY LOCK (PRESERVE EVERY DETECTED SUBJECT ACCURATELY):\n${petIdentityFingerprint}`
        : ""
    }\n\nQUALITY & FRAMING RULES:\n1. FULL-BLEED EDGE-TO-EDGE ARTWORK ONLY: Fill 100% of the canvas edge-to-edge with ZERO picture frames, borders, mats, walls, or mockups.\n2. COMPLETE HEADS & EARS: Keep 15-20% breathing headroom above the highest ear/head; never crop faces or ears.\n3. ZERO TEXT / ZERO WATERMARK: Strictly no letters, signatures, or watermarks.${extraAdaptivePrompt}`;
  }

  const speciesAnatomyRule = allowsHumans
    ? "NATURAL HUMAN & PET ANATOMY LOCK: Preserve natural human facial geometry, hands, and posture alongside 100% species-accurate pet anatomy (head, ears, muzzle, paws) matching the uploaded photos."
    : species === "cat"
      ? "SPECIES-MATCHED ANATOMY LOCK (CAT): Every visible body part — head, ears, muzzle, neck, legs, AND paws — MUST be 100% FELINE (small, dainty, compact, soft cat paws matching the cat in Image 1). STRICTLY DISCARD any bulky dog paws or canine limbs from the character reference image."
      : species === "dog"
        ? "SPECIES-MATCHED ANATOMY LOCK (DOG): Every visible body part — head, ears, muzzle, neck, legs, AND paws — MUST be 100% CANINE matching the exact dog breed and paw anatomy of Image 1. STRICTLY DISCARD any cat paws or other-breed limbs from the character reference image."
        : "SPECIES-MATCHED ANATOMY LOCK: Every visible body part (head, ears, muzzle, neck, legs, and paws/limbs) MUST 100% match the exact species and breed of the uploaded pet in Image 1 — STRICTLY DISCARD paws or limbs of any different species from the character reference image.";

  const petCountText = allowsHumans
    ? hasSecondPet
      ? "BOTH the exact person(s) from Image 1 AND the exact pet from Image 2 together harmoniously in a vertical 2:3 portrait"
      : "BOTH the exact person(s) AND exact pet(s) from Image 1 together in a vertical 2:3 portrait"
    : isDuo
      ? hasSecondPet
        ? "BOTH uploaded pets (Pet #1 from Image 1 on the LEFT and Pet #2 from Image 2 on the RIGHT) side by side in a vertical 2:3 duo portrait"
        : "BOTH pets visible in the uploaded group photo (Image 1) side by side in a vertical 2:3 duo portrait"
      : hasSecondPet
        ? "BOTH uploaded pets (Pet #1 from Image 1 and Pet #2 from Image 2) side by side"
        : "the exact uploaded pet shown in Image 1";

  const isCustomRef =
    hasCustomReferenceImage || character.id === "custom-reference";
  const hasVisualRef = isCustomRef || hasThemeRefImage;
  const refImageIndex = hasSecondPet ? 3 : 2;

  const safeCatalogDescription = allowsHumans
    ? (character.description || "").trim()
    : sanitizeCharacterPromptToSpeciesNeutral(
        character.description || "",
        hasSecondPet,
      );

  const safeStyleBlueprint = allowsHumans
    ? styleBlueprint
    : styleBlueprint
      ? sanitizeCharacterPromptToSpeciesNeutral(styleBlueprint, hasSecondPet)
      : styleBlueprint;

  const themeGuideText = isCustomRef
    ? extractedWardrobeDescription ||
      customPrompt?.trim() ||
      `Copy 100% of the exact visual style, lighting mood, exact background scenery, and ONLY any clothing/headwear/accessories actually shown in Image ${refImageIndex} (the user's custom reference image).`
    : safeStyleBlueprint ||
      extractedWardrobeDescription ||
      `Theme: ${character.name} (${character.characterTitle || character.universe}). Scene and atmosphere: ${safeCatalogDescription}`;

  const multiImageAssignment = hasVisualRef
    ? allowsHumans
      ? `STUDIO ART DIRECTION — OWNER & PET REFERENCE ROLES:
- ${hasSecondPet ? "IMAGE 1 (PERSON) & IMAGE 2 (PET)" : "IMAGE 1 (OWNER & PET TOGETHER)"}: THE EXACT CUSTOMER SUBJECTS. Faithfully preserve BOTH the exact human face(s), skin tone, hair, age, and natural expression AND the exact pet species, breed, face, eyes, ears, coat length, and fur markings.
- IMAGE ${refImageIndex}: THE PRIMARY DESIGN REFERENCE (artistic medium, lighting, color palette, background scene, and composition). Include outfits/accessories ONLY if actually present in Image ${refImageIndex}; replace ONLY the sample people/pets with the exact customer subjects without cloning the sample animal's fur or inventing unshown accessories.\n\n`
      : isDuo
        ? `STUDIO ART DIRECTION — DUO REFERENCE ROLES (2 PETS):
- ${hasSecondPet ? "IMAGE 1 (LEFT PET) & IMAGE 2 (RIGHT PET)" : "IMAGE 1 (BOTH PETS IN GROUP PHOTO)"}: THE TWO BELOVED PET SUBJECTS. Faithfully paint BOTH exact pets' individual species, breeds, facial structures, muzzle/snout shapes, fur colors, natural markings, eye colors, nose colors, ear shapes, and full coat textures (head, neck, chest, shoulders) without blending or swapping traits between them.
- IMAGE ${refImageIndex}: THE PRIMARY DUO DESIGN REFERENCE (artistic medium, brushwork, lighting, color palette, background scenery, and composition). Recreate outfits, headwear, or props ONLY if visibly present in Image ${refImageIndex}; if Image ${refImageIndex} shows bare-fur pets without clothes, render ONLY each customer pet's own natural body/fur in the exact painterly style of Image ${refImageIndex} — NEVER invent collars/costumes or copy the sample animals' fur.\n\n`
        : `STUDIO ART DIRECTION — REFERENCE ROLES (STRICT VISUAL FIDELITY):
- IMAGE 1${hasSecondPet ? " & IMAGE 2" : ""}: THE BELOVED PET SUBJECT. Faithfully paint this exact pet's species, breed, facial structure, muzzle/snout shape, fur colors, coat length/texture, natural markings/spots/stripes, eye color, nose color, ear shape/posture, AND natural neck, chest, shoulders, and visible paws.
- IMAGE ${refImageIndex}: THE PRIMARY DESIGN REFERENCE (artistic medium, brushwork/rendering technique, color palette, lighting, background scenery, and framing).
  * CONDITIONAL WARDROBE RULE (CRITICAL): Include clothing, collars, headwear, jewelry, or props ONLY IF THEY ARE VISIBLY PRESENT in Image ${refImageIndex}. If Image ${refImageIndex} shows a natural bare-fur pet with NO clothes or collar, render 100% the customer pet's OWN natural neck, chest, shoulders, and coat from Image 1 painted in the EXACT brushwork/style of Image ${refImageIndex} — STRICTLY NEVER invent costumes, collars, or medallions, and STRICTLY NEVER copy or graft the sample animal's fur coat/color from Image ${refImageIndex} onto the customer's pet.
  * POSTER TEXT RULE: If Image ${refImageIndex} contains decorative headline typography (such as a sample pet name), replace it ONLY with the name/text explicitly requested by the customer in the EXACT same font, color, and placement; if the customer did NOT request any name or text, remove the sample name cleanly and leave pure background.\n\n`
    : "";

  const protagonistSection = `${multiImageAssignment}PRIMARY SUBJECT (GALLERY STUDIO PORTRAIT):
Create a museum-grade 8K gallery portrait of ${petCountText}.${
    petIdentityFingerprint
      ? `\nSUBJECT IDENTITY LOCK (PRESERVE ACCURATELY): ${petIdentityFingerprint}`
      : ""
  }`;

  const themeGuideSection = hasVisualRef
    ? `
DESIGN STYLE, SCENE & CONDITIONAL ACCESSORIES (STRICTLY MATCH IMAGE ${refImageIndex}):
Place ${allowsHumans ? "the person(s) and pet(s)" : isDuo ? (hasSecondPet ? "BOTH pets (Image 1 on the LEFT and Image 2 on the RIGHT)" : "BOTH pets from Image 1") : "the pet from Image 1"} into the EXACT artistic medium, brushwork/texture, lighting mood, color palette, and background setting shown in Image ${refImageIndex} ("${character.name}"):
${themeGuideText}
CONSISTENCY NOTE: Match Image ${refImageIndex}'s artistic technique, background scenery, and ONLY any garments/props actually visible in Image ${refImageIndex}. Do NOT invent unshown collars, jewelry, or costumes, and do NOT graft the sample animal's fur/body onto the customer's pet — keep the customer subject's entire head, neck, chest, coat, and proportions 100% faithful to the uploaded photo(s).`
    : `
THEMATIC WARDROBE & SCENE GUIDE (USE "${character.name}" AS DESIGN & ENVIRONMENT GUIDE):
Adapt the following thematic setting, lighting mood, and any explicitly described attire/accessories onto the subject(s):
${themeGuideText}`;

  const identityRules = `
MANDATORY IDENTITY, CONSISTENCY & FULL-BLEED PORTRAIT RULES:
1. 100% FACIAL, BODY & MARKINGS FIDELITY: The generated portrait MUST unmistakably depict the EXACT subject(s) from the uploaded photo(s) — head, eyes, ears, muzzle, neck, chest, and coat texture/length${allowsHumans ? ", plus exact human facial features, hair, and skin tone" : ""}. NEVER graft the sample animal's fur coat from Image ${refImageIndex} onto the customer's pet.
2. ZERO HALLUCINATED CLOTHING OR COLLARS: NEVER invent collars, medallions, jewelry, capes, hats, or outfits that are NOT visibly present in Image ${refImageIndex} (unless explicitly requested by the customer).
3. FULL-BLEED EDGE-TO-EDGE ARTWORK ONLY (CRITICAL): Render a flat, full-bleed 2D portrait filling 100% of the image rectangle edge-to-edge. NEVER draw a picture frame, 3D canvas edge, wooden stretcher, white border, margin, mat, wall, or product mockup around the portrait.
4. COMPLETE UNCROPPED HEAD, EARS & GENEROUS HEADROOM: NEVER crop or cut off the top of the head, forehead, ears, headwear, or chin! Maintain balanced framing matching Image ${refImageIndex} with comfortable headroom above the highest point.
5. NATURAL ANATOMICAL PROPORTIONS & SEAMLESS INTEGRATION: Realistic head-to-shoulder proportions with soft natural integration (NEVER a pasted cutout head). ${speciesAnatomyRule}
6. ARTISTIC FINISH: Mirror Image ${refImageIndex}'s EXACT artistic medium, lighting, and color vibrancy, with crisp eye catchlights. Strictly NO watermarks, NO borders, NO frames (and NO text unless replacing poster typography with a customer-requested name).`;

  const extraUserPrompt = customPrompt?.trim()
    ? `\n\nUSER EXPLICIT EDIT / CUSTOMIZATION REQUEST (HIGH PRIORITY — MUST BE CLEARLY VISIBLE):\n"${customPrompt.trim()}"\nVisibly apply this exact customer request in the portrait (adjusting accessories, props, colors, expression, or background as requested) while preserving 100% of the subject(s)' exact facial likeness and full-bleed framing.`
    : "";

  return `${protagonistSection}\n${themeGuideSection}\n${identityRules}${extraUserPrompt}`;
}

function isVisionRefusal(text?: string | null): boolean {
  if (!text) return true;
  return /\b(i'm sorry|i am sorry|i can't|i cannot|cannot assist|unable to|as an ai)\b/i.test(
    text,
  );
}

/**
 * Extracts a 100% species-neutral wardrobe & background description from any character/theme reference image
 * so the character reference image serves strictly as a visual guide for clothing and background.
 */
async function extractWardrobeFromThemeImage(
  themeData: ResolvedImageData,
  characterName: string,
  characterDescription?: string,
  openaiKey?: string,
  geminiKey?: string,
  isCustomReference: boolean = false,
): Promise<string | null> {
  const promptText = isCustomReference
    ? `You are a costume, prop, and location designer for a portrait studio. Inspect this reference image and describe ONLY in English (90 to 120 words):
1. EXACT ATTIRE & GARMENTS: Every piece of clothing, robe, tunic, coat, suit, cloak, collar, fabric texture, exact colors, trim, and embroidery visible in the image.
2. EXACT HEADWEAR & ACCESSORIES: Describe the exact headwear (for example: white Arab ghutra headscarf with black agal cord, crown, helmet, hat, glasses, necklace, etc.) OR explicitly write "no headwear" if none is worn. Do NOT invent pirate hats or unrelated costumes.
3. EXACT BACKGROUND, LANDMARKS & LIGHTING: Describe the exact background environment, recognizable buildings/architecture (e.g., sail-shaped hotel, beach, ocean, city skyline, palace, landscape), sky, time of day, and lighting mood.
CRITICAL RULE: Do NOT identify any person and do NOT mention any animal species (never write "cat", "dog", "feline", "canine", "tabby", "fur", or "person"). Output ONLY the factual description of the wardrobe, headwear, and background scenery.`
    : `You are a costume and set design analyst. Inspect this reference image for "${characterName}"${characterDescription ? ` (${characterDescription})` : ""} and describe ONLY in English:
1. The exact clothing, tunic, coat, cape, fabrics, colors, and embroidery patterns.
2. The exact headwear, crown, diadem, hat, earrings, necklaces, or props.
3. The background environment, architecture, and lighting atmosphere.
CRITICAL RULE: Completely ignore whatever animal or person is wearing the costume. Do NOT mention any animal species (never write "cat", "dog", "feline", "canine", "tabby", "fur", or "person"). Describe ONLY the wardrobe, accessories, and background in 75 words or less.`;

  if (openaiKey && !openaiKey.includes("your_")) {
    try {
      const res = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${openaiKey}`,
        },
        body: JSON.stringify({
          model: "gpt-4o-mini",
          messages: [
            {
              role: "user",
              content: [
                { type: "text", text: promptText },
                {
                  type: "image_url",
                  image_url: {
                    url: `data:${themeData.mimeType};base64,${themeData.base64}`,
                    detail: isCustomReference ? "high" : "low",
                  },
                },
              ],
            },
          ],
          max_tokens: 220,
        }),
      });
      if (res.ok) {
        const json = await res.json();
        const text = json?.choices?.[0]?.message?.content?.trim();
        const refusal = json?.choices?.[0]?.message?.refusal;
        if (text && !refusal && !isVisionRefusal(text)) {
          return sanitizeCharacterPromptToSpeciesNeutral(text, false);
        }
      }
    } catch (e) {
      console.warn("[extractWardrobeFromThemeImage OpenAI warning]:", e);
    }
  }

  if (geminiKey && !geminiKey.includes("your_")) {
    try {
      const candidateVisionModels = [
        "gemini-flash-lite-latest",
        "gemini-flash-latest",
        "gemini-flash-lite-latest",
        "gemini-flash-latest",
      ];
      for (const modelId of candidateVisionModels) {
        try {
          const url = `https://generativelanguage.googleapis.com/v1beta/models/${modelId}:generateContent?key=${encodeURIComponent(geminiKey)}`;
          const res = await fetch(url, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              contents: [
                {
                  role: "user",
                  parts: [
                    {
                      inlineData: {
                        mimeType: themeData.mimeType,
                        data: themeData.base64,
                      },
                    },
                    { text: promptText },
                  ],
                },
              ],
            }),
          });
          if (res.ok) {
            const json = await res.json();
            const text = json?.candidates?.[0]?.content?.parts
              ?.map((p: any) => p.text || "")
              .join(" ")
              .trim();
            if (text && !isVisionRefusal(text)) {
              return sanitizeCharacterPromptToSpeciesNeutral(text, false);
            }
          }
        } catch {}
      }
    } catch (e) {
      console.warn("[extractWardrobeFromThemeImage Gemini warning]:", e);
    }
  }

  return null;
}

/**
 * ============================================================================
 * 1. OPENAI PIPELINE: Dynamic Auto-Discovery (gpt-image-2.6-sunburst+) + Fallback
 * ============================================================================
 */
function supportsLegacyInputFidelity(model: string): boolean {
  return model.startsWith("gpt-image-1");
}

interface PrecomputedFusionAssets {
  pet1Data: ResolvedImageData;
  extraPetImages?: ResolvedImageData[];
  pet2Data: ResolvedImageData | null;
  themeData: ResolvedImageData | null;
}

async function runOpenAIFusion(
  input: MultiModelFusionInput,
  character: FamousCharacter,
  openaiKey: string,
  preferredModels?: string[],
  precomputedPetFingerprint?: string | null,
  precomputedWardrobeDesc?: string | null,
  precomputedAssets?: PrecomputedFusionAssets,
  excludeModels?: string[],
): Promise<{ imageUrl: string; modelUsed: string; providerModelId?: string }> {
  const {
    petImageUrl,
    secondPetImageUrl,
    customThemeImageUrl,
    customPrompt,
    onProgress,
  } = input;
  const themeSource =
    customThemeImageUrl ||
    character.characterImageUrl ||
    character.fusionSampleUrl;
  const hasSecondPet = Boolean(secondPetImageUrl);
  const isCustomRef =
    Boolean(customThemeImageUrl) || character.id === "custom-reference";

  onProgress?.(
    20,
    "Preparando boceto inicial y paleta de iluminación...",
    "analyzing",
  );

  const pet1Data =
    precomputedAssets?.pet1Data ?? (await resolveImageData(petImageUrl));
  const pet2Data =
    precomputedAssets !== undefined
      ? precomputedAssets.pet2Data
      : secondPetImageUrl
        ? await resolveImageData(secondPetImageUrl)
        : null;
  const themeData =
    precomputedAssets !== undefined
      ? precomputedAssets.themeData
      : themeSource
        ? await resolveImageData(themeSource).catch(() => null)
        : null;

  const petIdentityFingerprint =
    precomputedPetFingerprint ??
    (await extractPetIdentityFingerprint(pet1Data, pet2Data, openaiKey));

  const hasDetailedCatalogDesc =
    !isCustomRef && (character.description?.trim().length ?? 0) >= 40;

  let wardrobeDesc = precomputedWardrobeDesc ?? null;
  if (!wardrobeDesc && themeData && !hasDetailedCatalogDesc) {
    try {
      wardrobeDesc = await extractWardrobeFromThemeImage(
        themeData,
        character.name,
        character.description,
        openaiKey,
        undefined,
        isCustomRef,
      );
    } catch (e) {
      console.warn("[OpenAI theme wardrobe extraction fallback]:", e);
    }
  }

  const extraPetImages =
    precomputedAssets?.extraPetImages !== undefined
      ? precomputedAssets.extraPetImages
      : !hasSecondPet && Array.isArray(input.extraPetImageUrls)
        ? (
            await Promise.all(
              input.extraPetImageUrls
                .slice(0, 3)
                .map((u) => resolveImageData(u).catch(() => null)),
            )
          ).filter((img): img is ResolvedImageData => Boolean(img))
        : [];
  const multiAnglePromptNote =
    !hasSecondPet && extraPetImages.length > 0
      ? `\n\nMULTI-PHOTO ADAPTIVE SYNTHESIS (CRITICAL): The customer uploaded ${1 + extraPetImages.length} photos. Inspect ALL ${1 + extraPetImages.length} photos intelligently: if multiple photos show DIFFERENT ANGLES of the SAME pet or person, synthesize those angles for higher facial accuracy; if the photos show DIFFERENT distinct pets and/or featured people, compose ALL distinct subjects together harmoniously in ONE cohesive masterpiece — NEVER drop a distinct pet or featured person.`
      : "";

  const internalDirectionBlock = input.internalArtDirection?.trim()
    ? `\n\n${input.internalArtDirection.trim()}`
    : "";

  const fusionPrompt =
    buildFusionPrompt(
      character,
      hasSecondPet,
      customPrompt,
      wardrobeDesc,
      petIdentityFingerprint,
      isCustomRef,
      Boolean(themeData),
      input.species,
      extraPetImages.length,
    ) +
    multiAnglePromptNote +
    internalDirectionBlock;

  // Attempt 1: Native Multi-Image Fusion (/v1/images/edits) con auto-descubrimiento dinámico
  const rawEditModels = preferredModels?.length
    ? [...preferredModels]
    : await resolveOrderedImageModels("openai", openaiKey);
  const excludedSet = new Set(excludeModels || []);
  const editModels = rawEditModels.filter((m) => !excludedSet.has(m));
  if (editModels.length === 0) editModels.push(...rawEditModels);
  let didForceRefreshOpenAi = false;

  const buildEditFormData = (editModel: string, withHighFidelity: boolean) => {
    const formData = new FormData();
    formData.append("model", editModel);
    formData.append("prompt", fusionPrompt);
    const templateMeta = resolveTemplateMeta(character);
    const useLandscape =
      hasSecondPet && !subjectModeUsesDualSlots(templateMeta.subjectMode);
    formData.append("size", useLandscape ? "1536x1024" : "1024x1536");
    // Cost-optimized quality tier: 'medium' balances photorealism and unit cost
    formData.append("quality", "medium");
    // Always request an opaque studio canvas (prevents transparent PNG outputs on 2.6 models)
    formData.append("background", "opaque");
    if (withHighFidelity && supportsLegacyInputFidelity(editModel)) {
      // Legacy gpt-image-1.x parameter; gpt-image-2.x preserves high input fidelity natively
      formData.append("input_fidelity", "high");
    }

    // Append Pet 1 (and optional extra angles of Pet 1, or Pet 2) first for #1 identity lock,
    // followed by the character/theme reference image so the model faithfully reproduces the exact outfit & scene.
    formData.append(
      "image[]",
      new Blob([new Uint8Array(pet1Data.buffer)], {
        type: pet1Data.mimeType,
      }),
      `pet1.${pet1Data.ext}`,
    );
    if (!pet2Data && extraPetImages.length > 0) {
      extraPetImages.forEach((extraImg, idx) => {
        formData.append(
          "image[]",
          new Blob([new Uint8Array(extraImg.buffer)], {
            type: extraImg.mimeType,
          }),
          `pet1_angle${idx + 2}.${extraImg.ext}`,
        );
      });
    }
    if (pet2Data) {
      formData.append(
        "image[]",
        new Blob([new Uint8Array(pet2Data.buffer)], {
          type: pet2Data.mimeType,
        }),
        `pet2.${pet2Data.ext}`,
      );
    }
    if (themeData) {
      formData.append(
        "image[]",
        new Blob([new Uint8Array(themeData.buffer)], {
          type: themeData.mimeType,
        }),
        `character_reference.${themeData.ext}`,
      );
    }
    return formData;
  };

  for (let i = 0; i < editModels.length; i++) {
    const editModel = editModels[i];
    try {
      onProgress?.(
        45,
        `Pintando textura y composición del retrato en estilo ${character.name}...`,
        "inpainting",
      );

      let editRes = await fetch("https://api.openai.com/v1/images/edits", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${openaiKey}`,
        },
        body: buildEditFormData(editModel, true),
      });

      // If a specific model rejects `input_fidelity`, retry immediately without it
      if (!editRes.ok && editRes.status === 400) {
        const firstErr = await editRes.text();
        if (firstErr.includes("input_fidelity")) {
          console.warn(
            `[OpenAI ${editModel}] input_fidelity not supported, retrying without it.`,
          );
          editRes = await fetch("https://api.openai.com/v1/images/edits", {
            method: "POST",
            headers: {
              Authorization: `Bearer ${openaiKey}`,
            },
            body: buildEditFormData(editModel, false),
          });
        } else {
          console.warn(`[OpenAI ${editModel} fallback notice]:`, firstErr);
          if (
            !didForceRefreshOpenAi &&
            isModelRetiredOrMissingError(editRes.status, firstErr)
          ) {
            didForceRefreshOpenAi = true;
            invalidateAiModelCache("openai");
            const refreshed = await resolveOrderedImageModels(
              "openai",
              openaiKey,
              { forceRefresh: true },
            );
            for (const candidate of refreshed) {
              if (!editModels.includes(candidate)) editModels.push(candidate);
            }
          }
          continue;
        }
      }

      if (editRes.ok) {
        const editJson = await editRes.json();
        const b64 = editJson?.data?.[0]?.b64_json;
        const url = editJson?.data?.[0]?.url;
        if (b64) {
          onProgress?.(
            95,
            "Retrato revelado con técnica de óleo fino",
            "finishing",
          );
          return {
            imageUrl: `data:image/png;base64,${b64}`,
            modelUsed: "Técnica Óleo Bellas Artes",
            providerModelId: editModel,
          };
        }
        if (url) {
          onProgress?.(
            95,
            "Retrato revelado con técnica de óleo fino",
            "finishing",
          );
          return {
            imageUrl: url,
            modelUsed: "Técnica Óleo Bellas Artes",
            providerModelId: editModel,
          };
        }
      } else {
        const errBody = await editRes.text();
        console.warn(`[OpenAI ${editModel} fallback notice]:`, errBody);
        if (editRes.status === 401) {
          throw new Error(
            "La clave OPENAI_API_KEY no es válida (Error 401). Verifica tu API Key.",
          );
        }
        if (
          errBody.includes("insufficient_quota") ||
          errBody.includes("billing_hard_limit_reached")
        ) {
          throw new Error(
            "Tu cuenta de OpenAI no tiene saldo disponible (insufficient_quota).",
          );
        }
        if (
          !didForceRefreshOpenAi &&
          isModelRetiredOrMissingError(editRes.status, errBody)
        ) {
          didForceRefreshOpenAi = true;
          invalidateAiModelCache("openai");
          const refreshed = await resolveOrderedImageModels(
            "openai",
            openaiKey,
            { forceRefresh: true },
          );
          for (const candidate of refreshed) {
            if (!editModels.includes(candidate)) editModels.push(candidate);
          }
        }
      }
    } catch (err: any) {
      if (
        err.message?.includes("OPENAI_API_KEY") ||
        err.message?.includes("insufficient_quota")
      ) {
        throw err;
      }
      console.warn(`[OpenAI ${editModel} exception]:`, err);
    }
  }

  // Attempt 2: Cost-optimized Multimodal GPT-4o-mini Vision Analysis of Pet(s) + OpenAI Image Generation
  onProgress?.(
    60,
    "Armonizando facciones naturales y vestimenta de época...",
    "analyzing",
  );

  const wardrobeSpec =
    wardrobeDesc ||
    `${character.name} (${character.characterTitle || character.universe}): ${character.description}`;

  const visionContent: any[] = [
    {
      type: "text",
      text: `You are an expert visual director for photorealistic pet portrait fusion.
Inspect the attached pet photo(s) carefully:
- Image 1 is Pet #1.${pet2Data ? "\n- Image 2 is Pet #2." : ""}

Write a single, detailed English image generation prompt (max 140 words) for a photorealistic 8K fine art portrait showing ${hasSecondPet ? "both uploaded pets side by side" : "this exact uploaded pet"} dressed in the following royal/character attire and setting:
"${wardrobeSpec}"

You MUST explicitly describe:
1. Pet #1's exact animal species (DOG vs CAT), exact breed, snout/muzzle shape, ear shape and position, fur colors, coat texture/markings, eye color, nose color, and facial expression.${pet2Data ? "\n2. Pet #2's exact animal species (DOG vs CAT), exact breed, snout/muzzle shape, ear shape, fur colors, markings, eye color, nose color, and expression." : ""}
3. Every detail of the royal/character garments, crowns/headpieces, necklaces, fabric patterns, and background scenery from the wardrobe specification above, naturally fitted onto ${hasSecondPet ? "these exact pets" : "this exact pet"} without covering or obscuring their ears or faces.
4. FRAMING & HEADROOM (MANDATORY): Medium-wide chest-up portrait shot with at least 20% to 25% of open background headroom above the top of the head/ears/crown and generous space on the sides so the COMPLETE head, forehead, ears, and upper torso are 100% visible inside the frame without any cropping.
${customPrompt ? `5. Also incorporate: ${customPrompt}` : ""}
Output ONLY the raw prompt text, nothing else.`,
    },
    {
      type: "image_url",
      image_url: {
        url: `data:${pet1Data.mimeType};base64,${pet1Data.base64}`,
        detail: "low",
      },
    },
  ];

  if (pet2Data) {
    visionContent.push({
      type: "image_url",
      image_url: {
        url: `data:${pet2Data.mimeType};base64,${pet2Data.base64}`,
        detail: "low",
      },
    });
  }

  let detailedPrompt = fusionPrompt;
  const visionRes = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${openaiKey}`,
    },
    body: JSON.stringify({
      model: "gpt-4o-mini",
      messages: [{ role: "user", content: visionContent }],
      max_tokens: 300,
    }),
  });

  if (visionRes.ok) {
    const visionJson = await visionRes.json();
    const synthesized = visionJson?.choices?.[0]?.message?.content?.trim();
    if (synthesized) {
      detailedPrompt = synthesized;
    }
  }

  onProgress?.(
    80,
    "Aplicando técnica de óleo y barniz de estudio...",
    "inpainting",
  );

  let lastGenErr = "";
  for (const genModel of editModels) {
    const genRes = await fetch("https://api.openai.com/v1/images/generations", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${openaiKey}`,
      },
      body: JSON.stringify({
        model: genModel,
        prompt: detailedPrompt,
        n: 1,
        size: hasSecondPet && !isDuoCharacter(character) ? "1536x1024" : "1024x1536",
        quality: "medium",
        background: "opaque",
      }),
    });

    if (!genRes.ok) {
      lastGenErr = await genRes.text();
      console.warn(`[OpenAI generations ${genModel} fallback notice]:`, lastGenErr);
      continue;
    }

    const genJson = await genRes.json();
    const b64 = genJson?.data?.[0]?.b64_json;
    const genUrl = genJson?.data?.[0]?.url;
    if (b64) {
      return {
        imageUrl: `data:image/png;base64,${b64}`,
        modelUsed: "Técnica Óleo Bellas Artes",
      };
    }
    if (genUrl) {
      return {
        imageUrl: genUrl,
        modelUsed: "Técnica Óleo Bellas Artes",
      };
    }
  }

  throw new Error(
    lastGenErr
      ? `Error en atelier artístico: ${lastGenErr}`
      : "OpenAI no devolvió una imagen válida.",
  );
}

/**
 * ============================================================================
 * 2. GOOGLE GEMINI PIPELINE: gemini-2.5-flash-image / gemini-3.1-flash-image
 * ============================================================================
 */
async function runGeminiFusion(
  input: MultiModelFusionInput,
  character: FamousCharacter,
  geminiKey: string,
  openaiKeyFallback?: string,
  precomputedPetFingerprint?: string | null,
  precomputedWardrobeDesc?: string | null,
  precomputedAssets?: PrecomputedFusionAssets,
): Promise<{ imageUrl: string; modelUsed: string; providerModelId?: string }> {
  const {
    petImageUrl,
    secondPetImageUrl,
    customThemeImageUrl,
    customPrompt,
    onProgress,
  } = input;
  const themeSource =
    customThemeImageUrl ||
    character.characterImageUrl ||
    character.fusionSampleUrl;
  const hasSecondPet = Boolean(secondPetImageUrl);
  const isCustomRef =
    Boolean(customThemeImageUrl) || character.id === "custom-reference";

  onProgress?.(
    20,
    "Elaborando propuesta con matices de claroscuro y detalle...",
    "analyzing",
  );

  const pet1Data =
    precomputedAssets?.pet1Data ?? (await resolveImageData(petImageUrl));
  const pet2Data =
    precomputedAssets !== undefined
      ? precomputedAssets.pet2Data
      : secondPetImageUrl
        ? await resolveImageData(secondPetImageUrl)
        : null;
  const themeData =
    precomputedAssets !== undefined
      ? precomputedAssets.themeData
      : themeSource
        ? await resolveImageData(themeSource).catch(() => null)
        : null;

  const petIdentityFingerprint =
    precomputedPetFingerprint ??
    (await extractPetIdentityFingerprint(
      pet1Data,
      pet2Data,
      openaiKeyFallback,
      geminiKey,
    ));

  // Para Gemini multi-imagen (priorizando gemini-3.1-flash-image-preview),
  // enviamos primero la imagen base del personaje (escena, luz, vestuario y encuadre exactos)
  // y luego la foto de la mascota del cliente con instrucción explícita de reemplazo de sujeto
  // manteniendo proporciones anatómicas naturales y el brillo original del personaje.
  let wardrobeDesc = precomputedWardrobeDesc ?? null;
  if (!wardrobeDesc && themeData && !isCustomRef && (character.description?.trim().length ?? 0) < 40) {
    try {
      wardrobeDesc = await extractWardrobeFromThemeImage(
        themeData,
        character.name,
        character.description,
        openaiKeyFallback,
        geminiKey,
        isCustomRef,
      );
    } catch (e) {
      console.warn("[Gemini theme wardrobe extraction fallback]:", e);
    }
  }

  const extraPhotosCountHint =
    precomputedAssets?.extraPetImages !== undefined
      ? precomputedAssets.extraPetImages.length
      : !hasSecondPet && Array.isArray(input.extraPetImageUrls)
        ? Math.min(3, input.extraPetImageUrls.length)
        : 0;

  const internalDirectionBlock = input.internalArtDirection?.trim()
    ? `\n\n${input.internalArtDirection.trim()}`
    : "";

  const fusionPrompt =
    buildFusionPrompt(
      character,
      hasSecondPet,
      customPrompt,
      wardrobeDesc,
      petIdentityFingerprint,
      isCustomRef,
      Boolean(themeData),
      input.species,
      extraPhotosCountHint,
    ) + internalDirectionBlock;

  const petParts: any[] = [
    {
      inlineData: {
        mimeType: pet1Data.mimeType,
        data: pet1Data.base64,
      },
    },
  ];

  if (pet2Data) {
    petParts.push({
      inlineData: {
        mimeType: pet2Data.mimeType,
        data: pet2Data.base64,
      },
    });
  }

  const extraPetImages =
    precomputedAssets?.extraPetImages !== undefined
      ? precomputedAssets.extraPetImages
      : !hasSecondPet && Array.isArray(input.extraPetImageUrls)
        ? (
            await Promise.all(
              input.extraPetImageUrls
                .slice(0, 3)
                .map((u) => resolveImageData(u).catch(() => null)),
            )
          ).filter((img): img is ResolvedImageData => Boolean(img))
        : [];

  const templateMeta = resolveTemplateMeta(character);
  const isPencilPortrait =
    templateMeta.artMode === "pencil_graphite" ||
    isPencilPortraitTemplate(character.id);
  const isPureMediumNoTheme =
    !themeData && !artModeUsesReferenceScene(templateMeta.artMode);
  const detectedInPhoto = parseDetectedSubjectsFromFingerprint(
    petIdentityFingerprint,
  );
  const isAdaptivePhotoRender =
    isAdaptiveSubjectMode(templateMeta.subjectMode) ||
    extraPetImages.length > 0 ||
    detectedInPhoto === null ||
    detectedInPhoto.humansCount > 0 ||
    detectedInPhoto.petsCount > 1;
  const allowsHumans =
    subjectModeAllowsHumans(templateMeta.subjectMode) ||
    extraPetImages.length > 0 ||
    detectedInPhoto === null ||
    Boolean(detectedInPhoto && detectedInPhoto.humansCount > 0);
  const isDualSlotVertical = subjectModeUsesDualSlots(templateMeta.subjectMode);

  const parts: any[] = isPencilPortrait
    ? [
        {
          text:
            hasSecondPet || extraPetImages.length > 0
              ? "IMAGE 1 — CUSTOMER PHOTO 1 (DRAW EVERY DISTINCT MAIN SUBJECT ACROSS ALL ATTACHED CUSTOMER PHOTOS — PETS AND/OR FEATURED PEOPLE POSING TOGETHER — AS A HAND-DRAWN HYPER-REALISTIC GRAPHITE & CHARCOAL PENCIL PORTRAIT ON PURE WHITE COTTON PAPER, OMITTING ONLY BACKGROUND CLUTTER):"
              : "IMAGE 1 — CUSTOMER PHOTO (DRAW EVERY MAIN SUBJECT SHOWN IN IMAGE 1 — WHETHER 1 PET, MULTIPLE PETS, OR PERSON(S) POSING WITH THEIR PET(S) — AS A HAND-DRAWN HYPER-REALISTIC GRAPHITE & CHARCOAL PENCIL PORTRAIT ON PURE WHITE COTTON PAPER, OMITTING ONLY MESSY BACKGROUND SCENERY):",
        },
        {
          inlineData: {
            mimeType: pet1Data.mimeType,
            data: pet1Data.base64,
          },
        },
        ...(pet2Data
          ? [
              {
                text: "IMAGE 2 — CUSTOMER PHOTO 2 (COMPOSE ALL DISTINCT SUBJECTS HARMONIOUSLY WITH IMAGE 1 IN THE SAME GRAPHITE PENCIL DRAWING):",
              },
              {
                inlineData: {
                  mimeType: pet2Data.mimeType,
                  data: pet2Data.base64,
                },
              },
            ]
          : []),
        ...(!hasSecondPet && extraPetImages.length > 0
          ? extraPetImages.flatMap((extraImg, idx) => [
              {
                text: `ADDITIONAL CUSTOMER PHOTO #${idx + 2} (IF SAME SUBJECT FROM ANOTHER ANGLE, SYNTHESIZE FOR ACCURACY; IF A DISTINCT PET OR FEATURED PERSON, INCLUDE THEM HARMONIOUSLY IN THE SAME GRAPHITE PENCIL PORTRAIT):`,
              },
              {
                inlineData: {
                  mimeType: extraImg.mimeType,
                  data: extraImg.base64,
                },
              },
            ])
          : []),
        {
          text: `${fusionPrompt}\n\nSTRICT GRAPHITE PENCIL DRAWING RULES:\n1. Render STRICTLY as a monochrome black-and-white hand-drawn graphite & velvety charcoal pencil illustration on pure bright white textured cotton drawing paper (#FAFAFA). ZERO color anywhere — NEVER output a color photograph.\n2. Faithfully include EVERY main subject starring in the customer photo(s) (pets and any featured person posing with them), omitting ONLY messy background clutter (grass, furniture, walls, frames).\n3. Preserve 100% of every subject's exact face, eyes, fur/hair strokes, and natural expression with rich tonal contrast and fine hand-drawn pencil hatching.\n4. Leave a clean, completely blank white paper margin (~18% height) at the bottom and clean white paper around the head/ears. Output a ${hasSecondPet ? "HORIZONTAL 3:2" : "VERTICAL 2:3"} full-bleed drawing with NO picture frame, NO pencils on a desk, NO text, NO letters, and NO watermark.`,
        },
      ]
    : isPureMediumNoTheme
      ? [
          {
            text: "IMAGE 1 — CUSTOMER PHOTO (PRESERVE EVERY EXACT MAIN SUBJECT — PET(S) AND ANY FEATURED PERSON(S) — IN THIS FINE-ART MEDIUM — NO UNREQUESTED COSTUMES, NO TEXT, NO FRAME):",
          },
          {
            inlineData: {
              mimeType: pet1Data.mimeType,
              data: pet1Data.base64,
            },
          },
          ...(pet2Data
            ? [
                {
                  text: "IMAGE 2 — SECOND CUSTOMER PHOTO (COMPOSE HARMONIOUSLY TOGETHER WITH IMAGE 1 PRESERVING 100% FACIAL LIKENESS):",
                },
                {
                  inlineData: {
                    mimeType: pet2Data.mimeType,
                    data: pet2Data.base64,
                  },
                },
              ]
            : []),
          ...(!hasSecondPet && extraPetImages.length > 0
            ? extraPetImages.flatMap((extraImg, idx) => [
                {
                  text: `ADDITIONAL CUSTOMER PHOTO #${idx + 2} (SYNTHESIZE ANGLES IF SAME SUBJECT, OR COMPOSE ALL DISTINCT SUBJECTS TOGETHER HARMONIOUSLY IN THE SAME FINE-ART PORTRAIT):`,
                },
                {
                  inlineData: {
                    mimeType: extraImg.mimeType,
                    data: extraImg.base64,
                  },
                },
              ])
            : []),
          {
            text: `${fusionPrompt}\n\nOutput a VERTICAL 2:3 full-bleed fine-art portrait with NO picture frame, NO border, NO text, and NO watermark.`,
          },
        ]
      : [
    ...(themeData
      ? [
          {
            text: isAdaptivePhotoRender
              ? extraPetImages.length > 0
                ? `IMAGE 1 — ARTISTIC STYLE, COSTUME THEME & LIGHTING REFERENCE ONLY (KEEP THIS ARTISTIC MEDIUM, WARDROBE THEME, LIGHTING, AND BACKGROUND STYLE — ADAPT THE COMPOSITION TO SYNTHESIZE EVERY EXACT SUBJECT ACROSS ALL ${1 + extraPetImages.length} ATTACHED CUSTOMER PHOTOS WITHOUT COPYING SAMPLE HUMANS OR PETS):`
                : "IMAGE 1 — ARTISTIC STYLE, COSTUME THEME & LIGHTING REFERENCE ONLY (KEEP THIS ARTISTIC MEDIUM, WARDROBE THEME, LIGHTING, AND BACKGROUND STYLE — ADAPT THE COMPOSITION TO INCLUDE EVERY EXACT SUBJECT FROM IMAGE 2 WITHOUT COPYING SAMPLE HUMANS OR PETS):"
              : allowsHumans
                ? "IMAGE 1 — BASE STYLE TEMPLATE TO EDIT (KEEP THIS EXACT COMPOSITION, OUTFITS, BACKGROUND SCENE, BRIGHTNESS, AND ARTISTIC LIGHTING — REPLACE THE SAMPLE PERSON(S) AND PET(S) WITH THE CUSTOMER'S EXACT SUBJECTS):"
                : "IMAGE 1 — BASE CHARACTER TEMPLATE TO EDIT (KEEP THIS EXACT COSTUME, ACCESSORIES, POSE, BACKGROUND SCENE, BRIGHTNESS, AND VIBRANT LIGHTING — REPLACE ONLY THE ANIMAL):",
          },
          {
            inlineData: {
              mimeType: themeData.mimeType,
              data: themeData.base64,
            },
          },
        ]
      : []),
    {
      text: isAdaptivePhotoRender
        ? extraPetImages.length > 0
          ? `IMAGE 2 — CUSTOMER PHOTO #1 OF ${1 + extraPetImages.length} (SYNTHESIZE ALL ${1 + extraPetImages.length} CUSTOMER PHOTOS BELOW FOR MAXIMUM FACIAL & COAT ACCURACY; IF MULTIPLE PHOTOS SHOW DIFFERENT ANGLES OF THE SAME SUBJECT, MERGE THEIR DETAILS; IF THEY SHOW DISTINCT PETS/PEOPLE, INCLUDE EVERY UNIQUE SUBJECT WITH 100% REAL LIKENESS):`
          : "IMAGE 2 — CUSTOMER PHOTO (RENDER EVERY SINGLE PET AND EVERY SINGLE PERSON VISIBLE IN THIS PHOTO WITH 100% REAL FACIAL LIKENESS, MARKINGS, AND EXACT SUBJECT COUNT — DO NOT DROP ANY SUBJECT):"
        : allowsHumans
          ? hasSecondPet
            ? "IMAGE 2 — CUSTOMER PERSON PHOTO (REPLACE THE SAMPLE PERSON IN IMAGE 1 WITH THIS EXACT PERSON — PRESERVE 100% OF THEIR REAL FACE, SKIN TONE, HAIR, AND EXPRESSION):"
            : "IMAGE 2 — CUSTOMER OWNER & PET PHOTO (REPLACE THE SAMPLE SUBJECTS IN IMAGE 1 WITH BOTH THIS EXACT PERSON AND THIS EXACT PET — PRESERVE 100% OF BOTH REAL FACES AND MARKINGS):"
          : hasSecondPet
            ? "IMAGE 2 — CUSTOMER PET 1 (REPLACE THE ANIMAL IN IMAGE 1 WITH THIS EXACT PET AND PET 2 BELOW — COPY 100% OF THIS PET'S REAL FACE, EYES, FUR COLOR/PATTERN, NOSE, AND EARS):"
            : "IMAGE 2 — CUSTOMER PET PHOTO (PRIMARY ANGLE — COMPLETELY REPLACE THE ANIMAL IN IMAGE 1 WITH THIS EXACT PET — COPY 100% OF THIS PET'S REAL SPECIES, FACE, EYES, FUR COLOR/PATTERN, NOSE, EARS, AND PAWS):",
    },
    {
      inlineData: {
        mimeType: pet1Data.mimeType,
        data: pet1Data.base64,
      },
    },
    ...(!hasSecondPet && extraPetImages.length > 0
      ? extraPetImages.flatMap((extraImg, idx) => [
          {
            text: `ADDITIONAL CUSTOMER PHOTO #${idx + 2} (INTELLIGENT MULTI-PHOTO SYNTHESIS: IF THIS PHOTO SHOWS ANOTHER ANGLE OF THE SAME SUBJECT, USE IT TO INCREASE FACIAL ACCURACY; IF IT SHOWS AN ADDITIONAL DISTINCT PET OR FEATURED PERSON, INCLUDE EVERY DISTINCT SUBJECT HARMONIOUSLY TOGETHER IN THE FINAL PORTRAIT):`,
          },
          {
            inlineData: {
              mimeType: extraImg.mimeType,
              data: extraImg.base64,
            },
          },
        ])
      : []),
    ...(pet2Data
      ? [
          {
            text: allowsHumans
              ? "IMAGE 3 — CUSTOMER PET PHOTO (PLACE THIS EXACT PET IN IMAGE 1 WITH 100% REAL SPECIES, FACE, EARS, AND FUR MARKINGS):"
              : "IMAGE 3 — CUSTOMER PET 2 (ALSO PLACE THIS EXACT SECOND PET SIDE-BY-SIDE IN THE PORTRAIT, PRESERVING 100% OF ITS REAL FACE, FUR, AND IDENTITY):",
          },
          {
            inlineData: {
              mimeType: pet2Data.mimeType,
              data: pet2Data.base64,
            },
          },
        ]
      : []),
    {
      text: `${fusionPrompt}\n\nSTRICT EDITING & PHOTOREALISM RULES:\n1. Edit IMAGE 1 by COMPLETELY REPLACING its sample ${allowsHumans ? "person(s) and pet(s)" : isDuoCharacter(character) ? "animals (BOTH the LEFT and RIGHT subjects)" : "animal"} with the EXACT customer ${allowsHumans ? "person(s) and pet(s)" : `pet${hasSecondPet ? "s" : ""}`} from IMAGE 2${hasSecondPet ? " (LEFT position) and IMAGE 3 (RIGHT position)" : extraPetImages.length > 0 ? " (using the additional reference angle photos of that SAME single pet — photograph STRICTLY ONE animal)" : ""}. Zero trace of the original sample subject may remain.\n2. Keep IMAGE 1's exact outfits, accessories, background, camera framing, brightness, and vibrant natural studio lighting — DO NOT darken the scene or add gloomy shadows.\n3. GALLERY FINISH & SEAMLESS BLENDING: Render with ultra-crisp natural texture, individual hairs/whiskers, realistic woven fabrics, natural depth of field, and soft contact shadows — NEVER pasted cutout heads or plastic CGI.\n4. Keep 100% realistic anatomical proportions with 20-25% headroom above the ears/head/headwear.\n5. Output a ${hasSecondPet && !isDualSlotVertical ? "HORIZONTAL 3:2" : "VERTICAL 2:3"} full-bleed artwork with NO picture frame, NO border, and NO watermark.`,
    },
  ];

  // Auto-descubrimiento dinámico de modelos Gemini de imagen (prioriza última versión estable)
  const candidateModels = await resolveOrderedImageModels("gemini", geminiKey);
  let didForceRefreshGemini = false;
  let lastError = "";

  for (let i = 0; i < candidateModels.length; i++) {
    const modelId = candidateModels[i];
    onProgress?.(
      45,
      "Componiendo contrastes de luz y atmósfera escénica...",
      "inpainting",
    );

    const url = `https://generativelanguage.googleapis.com/v1beta/models/${modelId}:generateContent?key=${encodeURIComponent(geminiKey)}`;
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ role: "user", parts }],
        generationConfig: {
          responseModalities: ["TEXT", "IMAGE"],
          imageConfig: {
            aspectRatio:
              hasSecondPet && !isDualSlotVertical ? "3:2" : "2:3",
          },
        },
      }),
    });

    if (res.ok) {
      const json = await res.json();
      const responseParts = json?.candidates?.[0]?.content?.parts || [];
      const imgPart = responseParts.find(
        (p: any) => p.inlineData && p.inlineData.data,
      );
      if (imgPart) {
        const mime = imgPart.inlineData.mimeType || "image/png";
        return {
          imageUrl: `data:${mime};base64,${imgPart.inlineData.data}`,
          modelUsed: "Técnica Claroscuro de Estudio",
          providerModelId: modelId,
        };
      }
    } else {
      lastError = await res.text();
      if (res.status === 400 && lastError.includes("API_KEY_INVALID")) {
        throw new Error(
          "La clave GEMINI_API_KEY no es válida. Verifica tu API Key en Google AI Studio.",
        );
      }
      if (
        !didForceRefreshGemini &&
        isModelRetiredOrMissingError(res.status, lastError)
      ) {
        didForceRefreshGemini = true;
        invalidateAiModelCache("gemini");
        const refreshed = await resolveOrderedImageModels("gemini", geminiKey, {
          forceRefresh: true,
        });
        for (const candidate of refreshed) {
          if (!candidateModels.includes(candidate)) {
            candidateModels.push(candidate);
          }
        }
      }
    }
  }

  // Fallback for Free-Tier Gemini Keys (where direct image output has limit: 0):
  // Use `gemini-2.5-flash` Vision (free-tier eligible) on the uploaded pet photo(s) + OpenAI medium edit
  onProgress?.(
    60,
    "Calibrando proporciones fisonómicas y microtextura de pelaje...",
    "analyzing",
  );

  const wardrobeSpec =
    wardrobeDesc ||
    `${character.name} (${character.characterTitle || character.universe}): ${character.description}`;

  const visionPrompt = `You are a master pet portrait director. Inspect the attached pet photo(s) carefully.
Write a concise English photographic direction note (max 95 words) specifying:
1. The exact animal species (explicitly state whether it is a DOG or a CAT), exact breed, snout/muzzle structure, ear shape, coat coloration, fur texture, eye color, nose color, and natural head-to-body anatomical proportions of the pet in Image 1${pet2Data ? " and Image 2" : ""}.
2. How this exact ${hasSecondPet ? "pair of pets is" : "pet is"} dressed in the FULL wardrobe, uniform, accessories, and scene with dramatic chiaroscuro lighting and natural fur overlapping the collar: "${wardrobeSpec}".
3. Crucial framing rule: Full-bleed edge-to-edge 2D portrait (NO frames, NO borders, NO 3D canvas edges, NO walls) in a medium-wide chest-up shot with 25% open painted background headroom above the head/ears/hat so the entire head and ears are uncropped.
Output ONLY the direction note, nothing else.`;

  const visionParts = [...petParts, { text: visionPrompt }];

  let geminiDirectionNote = customPrompt || "";
  try {
    const candidateVisionModels = [
      "gemini-flash-lite-latest",
      "gemini-flash-latest",
    ];
    for (const modelId of candidateVisionModels) {
      try {
        const visionUrl = `https://generativelanguage.googleapis.com/v1beta/models/${modelId}:generateContent?key=${encodeURIComponent(geminiKey)}`;
        const visionRes = await fetch(visionUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ role: "user", parts: visionParts }],
          }),
        });

        if (visionRes.ok) {
          const visionJson = await visionRes.json();
          const textOut = visionJson?.candidates?.[0]?.content?.parts
            ?.map((p: any) => p.text || "")
            .join(" ")
            .trim();
          if (textOut) {
            geminiDirectionNote = customPrompt
              ? `${customPrompt}\n${textOut}`
              : textOut;
            break;
          }
        }
      } catch {}
    }
  } catch (e) {
    console.warn("[Gemini Flash vision fallback warning]:", e);
  }

  if (openaiKeyFallback && !openaiKeyFallback.includes("your_")) {
    onProgress?.(
      78,
      "Revelando propuesta de claroscuro con máxima nitidez...",
      "inpainting",
    );
    const openAiResult = await runOpenAIFusion(
      {
        ...input,
        customPrompt: `${geminiDirectionNote}\nCompose a dramatic chiaroscuro medium-wide chest-up 50mm studio portrait angle with at least 20-25% open headroom above the pet's head and ears, rich depth of field, warm golden rim lighting, and deep atmospheric shadows while strictly preserving the uploaded pet's exact species, breed, snout, complete uncropped head, complete ears, and natural proportions.`,
      },
      character,
      openaiKeyFallback,
      undefined,
      petIdentityFingerprint,
      wardrobeDesc,
      { pet1Data, pet2Data, themeData },
    );
    return {
      imageUrl: openAiResult.imageUrl,
      modelUsed: "Técnica Claroscuro de Estudio",
    };
  }

  throw new Error(
    `Tu clave de Google Gemini está en nivel gratuito sin cuota de generación directa de imágenes (Error 429).`,
  );
}

/**
 * ============================================================================
 * 3. FAL.AI PIPELINE: FLUX.1 Kontext Pro ($0.04) / Multi-Image ($0.08)
 * ============================================================================
 */
async function uploadToFalStorage(
  imageData: ResolvedImageData,
): Promise<string> {
  const blob = new Blob([new Uint8Array(imageData.buffer)], {
    type: imageData.mimeType,
  });
  return await fal.storage.upload(blob);
}

async function runFalMultiImageFusion(
  input: MultiModelFusionInput,
  character: FamousCharacter,
  falKey: string,
): Promise<{ imageUrl: string; hdImageUrl: string; modelUsed: string }> {
  const { petImageUrl, secondPetImageUrl, customPrompt, onProgress } = input;
  const hasSecondPet = Boolean(secondPetImageUrl);

  fal.config({ credentials: falKey });

  onProgress?.(20, "Subiendo fotos de mascotas a fal.ai CDN...", "analyzing");

  const pet1Data = await resolveImageData(petImageUrl);
  const pet2Data = secondPetImageUrl
    ? await resolveImageData(secondPetImageUrl)
    : null;

  const [pet1Cdn, pet2Cdn] = await Promise.all([
    uploadToFalStorage(pet1Data),
    pet2Data ? uploadToFalStorage(pet2Data) : Promise.resolve(null),
  ]);

  const imageUrls = [pet1Cdn, ...(pet2Cdn ? [pet2Cdn] : [])];
  const fusionPrompt = buildFusionPrompt(character, hasSecondPet, customPrompt);

  let fusedUrl = "";
  let modelUsed = "FLUX.1 Kontext Pro";

  try {
    if (!hasSecondPet) {
      onProgress?.(
        50,
        "Fusionando retrato con FLUX.1 Kontext Pro...",
        "inpainting",
      );
      const singleResult: any = await fal.subscribe("fal-ai/flux-pro/kontext", {
        input: {
          prompt: fusionPrompt,
          image_url: pet1Cdn,
          guidance_scale: 3.5,
          output_format: "jpeg",
        },
        pollInterval: 1000,
        logs: true,
      });
      fusedUrl =
        singleResult?.images?.[0]?.url || singleResult?.image?.url || "";
    } else {
      modelUsed = "FLUX.1 Kontext Multi-Image";
      onProgress?.(
        50,
        `Fusionando ${imageUrls.length} mascotas con FLUX.1 Kontext Multi-Image...`,
        "inpainting",
      );

      const kontextResult: any = await fal.subscribe(
        "fal-ai/flux-pro/kontext/max/multi",
        {
          input: {
            prompt: fusionPrompt,
            image_urls: imageUrls,
            guidance_scale: 3.5,
            num_images: 1,
            output_format: "jpeg",
            aspect_ratio: "3:2",
          },
          pollInterval: 1000,
          logs: true,
        },
      );

      fusedUrl =
        kontextResult?.images?.[0]?.url || kontextResult?.image?.url || "";
    }
  } catch (multiErr: any) {
    const detail = multiErr?.body?.detail || multiErr?.message || "";
    if (detail.includes("Exhausted balance") || multiErr?.status === 403) {
      throw new Error(
        "Tu cuenta de fal.ai tiene saldo agotado (Exhausted balance). Cambia al modelo OpenAI o Google Gemini, o recarga saldo en fal.ai/dashboard/billing.",
      );
    }

    onProgress?.(
      55,
      "Ejecutando FLUX.1 Kontext Pro con la mascota principal...",
      "inpainting",
    );
    modelUsed = "FLUX.1 Kontext Pro";
    const singleResult: any = await fal.subscribe("fal-ai/flux-pro/kontext", {
      input: {
        prompt: fusionPrompt,
        image_url: pet1Cdn,
        guidance_scale: 3.5,
        output_format: "jpeg",
      },
      pollInterval: 1000,
      logs: true,
    });
    fusedUrl = singleResult?.images?.[0]?.url || singleResult?.image?.url || "";
  }

  if (!fusedUrl) {
    throw new Error("No se recibió imagen de salida desde fal.ai.");
  }

  return {
    imageUrl: fusedUrl,
    hdImageUrl: fusedUrl,
    modelUsed,
  };
}

/**
 * ============================================================================
 * UNIFIED COST-OPTIMIZED ORCHESTRATOR (SINGLE ENGINE + AUTOMATIC FAILOVER)
 * ============================================================================
 */
function getLiveEnvVar(key: string): string {
  const fromProcess = (process.env[key] || "").trim();
  if (fromProcess && !fromProcess.includes("your_")) return fromProcess;
  try {
    const envPath = path.join(process.cwd(), ".env.local");
    if (fs.existsSync(envPath)) {
      const content = fs.readFileSync(envPath, "utf8");
      const match = content.match(new RegExp(`^${key}=(.*)$`, "m"));
      if (match && match[1]) {
        const val = match[1].trim().replace(/^["']|["']$/g, "");
        if (val && !val.includes("your_")) {
          process.env[key] = val;
          return val;
        }
      }
    }
  } catch (e) {}
  return "";
}

export async function runMultiModelFusionPipeline(
  input: MultiModelFusionInput,
): Promise<MultiModelFusionOutput> {
  const startTime = Date.now();
  const {
    characterInput,
    provider,
    apiKeys,
    onProgress,
    petImageUrl,
    secondPetImageUrl,
    customThemeImageUrl,
  } = input;

  const character =
    typeof characterInput === "string"
      ? getCharacterById(characterInput) || FAMOUS_CHARACTERS[0]
      : characterInput;

  const [openaiCred, geminiCred] = await Promise.all([
    apiKeys?.openaiKey
      ? Promise.resolve(null)
      : resolveIntegrationCredential("openai"),
    apiKeys?.geminiKey
      ? Promise.resolve(null)
      : resolveIntegrationCredential("gemini"),
  ]);

  const openaiKey = (
    apiKeys?.openaiKey ||
    (openaiCred ? openaiCred.apiKey : getLiveEnvVar("OPENAI_API_KEY"))
  ).trim();
  const geminiKey = (
    apiKeys?.geminiKey ||
    (geminiCred ? geminiCred.apiKey : getLiveEnvVar("GEMINI_API_KEY"))
  ).trim();
  const falKey = (apiKeys?.falKey || getLiveEnvVar("FAL_KEY")).trim();

  const hasValidOpenAI = Boolean(
    openaiKey &&
      !openaiKey.includes("your_") &&
      (openaiCred ? openaiCred.isEnabled : true),
  );
  const hasValidGemini = Boolean(
    geminiKey &&
      !geminiKey.includes("your_") &&
      (geminiCred ? geminiCred.isEnabled : true),
  );
  const hasValidFal = Boolean(falKey && !falKey.includes("your_"));

  const species = input.species || "dog";
  const isCat = species === "cat";

  // Helper to resolve demo sample image when running in pure offline simulation
  const getSampleFallbackUrl = (variantIndex: 1 | 2) => {
    if (
      character.id !== "custom-reference" &&
      character.fusionSampleUrl &&
      character.fusionSampleUrl.startsWith("http")
    ) {
      return character.fusionSampleUrl;
    }

    const knownSamplePrefix = ["jack-sparrow", "joker", "godfather"].includes(
      character.id,
    )
      ? character.id
      : variantIndex === 1
        ? "jack-sparrow"
        : "joker";

    return isCat
      ? `/fusions/${knownSamplePrefix}-cat.jpg`
      : `/fusions/${knownSamplePrefix}-dog.jpg`;
  };

  // ULTRA-FAST SINGLE PROPOSAL MODE (default, estilo Frame & Tail: ~10-14 s, 50% menor costo IA)
  // o MODO DUAL (solo cuando se solicita explícitamente `generationMode: "dual"`).
  if (hasValidOpenAI || hasValidGemini) {
    const generationMode: GenerationSpeedMode =
      input.generationMode || "fast_single";
    const templateMeta = resolveTemplateMeta(character);
    const isPencilPortrait =
      templateMeta.artMode === "pencil_graphite" ||
      isPencilPortraitTemplate(character.id);
    // La imagen del diseño elegido es SIEMPRE la referencia visual principal salvo
    // en el producto independiente Retrato a Lápiz (grafito puro sobre la foto real).
    const usesReferenceScene = !isPencilPortrait;

    onProgress?.(
      18,
      "Analizando facciones y preparando tu composición...",
      "analyzing",
    );

    let sharedPetFingerprint: string | null = null;
    let sharedWardrobeDesc: string | null = null;
    let learnedCharacterHints: string | null = null;
    let sharedAssets: PrecomputedFusionAssets | undefined = undefined;
    const themeSource = !usesReferenceScene
      ? ""
      : customThemeImageUrl ||
        character.characterImageUrl ||
        character.fusionSampleUrl;
    const isCustomRef =
      usesReferenceScene &&
      (Boolean(customThemeImageUrl) || character.id === "custom-reference");
    const hasDetailedCatalogDesc =
      !isCustomRef &&
      ((templateMeta.styleBlueprint?.length ?? 0) >= 30 ||
        (character.description?.trim().length ?? 0) >= 40);

    try {
      const [pet1Data, pet2Data, themeData, extraPetRaw] = await Promise.all([
        resolveImageData(petImageUrl),
        secondPetImageUrl
          ? resolveImageData(secondPetImageUrl)
          : Promise.resolve(null),
        themeSource
          ? resolveImageData(themeSource).catch(() => null)
          : Promise.resolve(null),
        !secondPetImageUrl && Array.isArray(input.extraPetImageUrls)
          ? Promise.all(
              input.extraPetImageUrls
                .slice(0, 3)
                .map((u) => resolveImageData(u).catch(() => null)),
            )
          : Promise.resolve([]),
      ]);

      const extraPetImages = extraPetRaw.filter(
        (img): img is ResolvedImageData => Boolean(img),
      );
      sharedAssets = { pet1Data, extraPetImages, pet2Data, themeData };

      const shouldExtractWardrobe = Boolean(
        themeData && (isCustomRef || !hasDetailedCatalogDesc),
      );

      const [fpResult, wardrobeResult, learnedHintsResult] = await Promise.all([
        extractPetIdentityFingerprint(
          pet1Data,
          pet2Data,
          hasValidOpenAI ? openaiKey : undefined,
          hasValidGemini ? geminiKey : undefined,
          "adaptive",
          extraPetImages,
        ),
        shouldExtractWardrobe && themeData
          ? extractWardrobeFromThemeImage(
              themeData,
              character.name,
              character.description,
              hasValidOpenAI ? openaiKey : undefined,
              hasValidGemini ? geminiKey : undefined,
              isCustomRef,
            )
          : Promise.resolve(templateMeta.styleBlueprint || null),
        usesReferenceScene
          ? getLearnedCharacterPromptHints(character.id).catch(() => null)
          : Promise.resolve(null),
      ]);

      sharedPetFingerprint = fpResult;
      sharedWardrobeDesc = wardrobeResult;
      learnedCharacterHints = learnedHintsResult;
    } catch (fpErr) {
      console.warn("[Pet & wardrobe pre-analysis warning]:", fpErr);
    }

    onProgress?.(
      38,
      "Revelando tu retrato artístico en alta definición...",
      "lighting",
    );

    const buildArtDirectionPrompt = (
      variantSlot: "gemini_crisp" | "openai_oil",
    ): MultiModelFusionInput => {
      const styleFlavor = isPencilPortrait
        ? variantSlot === "openai_oil"
          ? "ARTISTIC DIRECTION (CLASSIC GRAPHITE 2B/4B): Fine, delicate hand-drawn graphite pencil strokes on pure white cotton paper. Crisp hair-by-hair fur texture, luminous realistic eyes, gentle airy shading fading smoothly into clean white paper. Strictly monochrome black-and-white graphite, no text, no frame."
          : "ARTISTIC DIRECTION (VELVET CHARCOAL & GRAPHITE GALLERY): Richer tonal depth and velvety charcoal-graphite shading with ultra-sharp whisker and eye highlights on clean bright white drawing paper, generous clean white margin at the bottom. Strictly monochrome black-and-white, no text, no frame."
        : !usesReferenceScene
          ? variantSlot === "openai_oil"
            ? "ARTISTIC DIRECTION (GALLERY MASTERWORK VARIATION): Rich artisanal fine-art texture, crisp lifelike eyes, balanced luminous tones, full-bleed artwork with NO frame and NO text."
            : "ARTISTIC DIRECTION (LUMINOUS STUDIO DETAIL): Ultra-crisp fine fur/facial detail, luminous eyes, vibrant gallery finish, full-bleed composition with NO frame and NO text."
          : variantSlot === "openai_oil"
            ? "ARTISTIC DIRECTION (EXACT DESIGN REFERENCE MATCH): Mirror the EXACT artistic medium and rendering technique of the design reference image — if it is an oil painting, match its brushwork; if it is editorial photography, keep it crisp photorealistic photography; if it is watercolor, pop art, vintage illustration, or B&W monochrome, match that EXACT medium, grain, brightness, vibrant color palette, wardrobe, props, and background scene. NEVER force a different medium and NEVER darken the scene."
            : "ARTISTIC DIRECTION (CRISP DESIGN REFERENCE MATCH): Faithfully mirror the EXACT artistic medium, brightness, luminous ambient lighting, color palette, wardrobe, props, and background scene of the design reference image — strictly NO darkening and NO altering the medium. Emphasize ultra-crisp fine detail in the eyes, whiskers, and fur/facial texture with a clean gallery finish and full-bleed edge-to-edge composition (strictly NO frames, NO canvas borders, NO walls).";

      return {
        ...input,
        internalArtDirection: [
          input.internalArtDirection?.trim(),
          usesReferenceScene ? learnedCharacterHints : null,
          styleFlavor,
        ]
          .filter(Boolean)
          .join("\n"),
      };
    };

    const proposal1Input = buildArtDirectionPrompt("openai_oil");
    const proposal2Input = buildArtDirectionPrompt("gemini_crisp");

    const runOpenAiGenerator = async (
      attemptInput: MultiModelFusionInput,
      retryCtx?: { excludeModelId?: string; isRefusalRetry?: boolean },
    ) => {
      const res = await runOpenAIFusion(
        attemptInput,
        character,
        openaiKey,
        undefined,
        sharedPetFingerprint,
        sharedWardrobeDesc,
        sharedAssets,
        retryCtx?.excludeModelId ? [retryCtx.excludeModelId] : undefined,
      );
      void recordAiImageSpend("openai", 1);
      return res;
    };

    const runGeminiGenerator = async (attemptInput: MultiModelFusionInput) => {
      const res = await runGeminiFusion(
        attemptInput,
        character,
        geminiKey,
        openaiKey,
        sharedPetFingerprint,
        sharedWardrobeDesc,
        sharedAssets,
      );
      void recordAiImageSpend("gemini", 1);
      return res;
    };

    const runWithQualityGuard = async (
      baseInput: MultiModelFusionInput,
      generator: (
        attemptInput: MultiModelFusionInput,
        retryCtx?: { excludeModelId?: string; isRefusalRetry?: boolean },
      ) => Promise<{
        imageUrl: string;
        modelUsed: string;
        providerModelId?: string;
      }>,
      label: string,
      fallbackGenerator?: (
        attemptInput: MultiModelFusionInput,
      ) => Promise<{
        imageUrl: string;
        modelUsed: string;
        providerModelId?: string;
      }>,
    ): Promise<{
      imageUrl: string;
      modelUsed: string;
      providerModelId?: string;
      usedFallbackProvider?: boolean;
      qualityScore?: number;
      qualityBreakdown?: QualityBreakdown;
      wasAutoRetried?: boolean;
    }> => {
      const first = await generator(baseInput);
      if ((!hasValidOpenAI && !hasValidGemini) || !sharedAssets?.pet1Data) {
        return first;
      }

      const eval1 = await evaluatePortraitQuality({
        pet1Data: sharedAssets.pet1Data,
        themeData: sharedAssets.themeData,
        generatedDataUrl: first.imageUrl,
        openaiKey: hasValidOpenAI ? openaiKey : undefined,
        geminiKey: hasValidGemini ? geminiKey : undefined,
        characterName: character.name,
        isPencilPortrait,
        subjectMode: templateMeta.subjectMode,
        artMode: templateMeta.artMode,
      });

      if (!eval1) {
        return first;
      }

      const isFirstUnusable =
        eval1.isRefusalOrTextCard ||
        !eval1.isValidPetPortrait ||
        eval1.score <= 2.5;

      // En modo interactivo `fast_single`, disparamos auto-reintento silencioso si la obra
      // tiene un defecto serio: rechazo, baja calidad general (< 5.2), baja fidelidad al sujeto
      // (< 5.0) o desvío visible respecto al diseño elegido (characterMatch < 5.0).
      const isCriticallyDefective =
        isFirstUnusable ||
        eval1.score < 5.2 ||
        eval1.breakdown.petFidelity < 5.0 ||
        (usesReferenceScene && eval1.breakdown.characterMatch < 5.0);

      if (
        !isFirstUnusable &&
        (generationMode === "fast_single"
          ? !isCriticallyDefective
          : eval1.passed || !eval1.correctionNote)
      ) {
        return {
          ...first,
          qualityScore: eval1.score,
          qualityBreakdown: eval1.breakdown,
          wasAutoRetried: false,
        };
      }

      console.info(
        `[AI Quality Judge] ${label} scored ${eval1.score}/10 (refusal=${eval1.isRefusalOrTextCard}) — auto-retrying with correction: ${eval1.correctionNote}`,
      );
      onProgress?.(
        78,
        "Perfeccionando fidelidad y detalles finales de tu retrato...",
        "upscaling",
      );

      try {
        const retryInput: MultiModelFusionInput = {
          ...baseInput,
          internalArtDirection: isFirstUnusable
            ? isPencilPortrait
              ? "Create a hyper-realistic, strictly monochrome black-and-white graphite and charcoal pencil drawing of this exact pet on clean bright white textured cotton paper. Preserve the pet's exact pose, eyes, ears, and fur strokes. Pure white background, NO color, NO costumes, NO text, NO letters, NO frame."
              : "Create a gallery-grade portrait preserving 100% of the uploaded subject's exact facial likeness and mirroring the EXACT artistic medium, scene, wardrobe, props, and lighting of the design reference image cleanly. Pure full-bleed artwork, no text, no icons, no frame."
            : [
                baseInput.internalArtDirection?.trim(),
                `ART STUDIO REFINEMENT NOTE (HIGH PRIORITY): ${eval1.correctionNote}`,
              ]
                .filter(Boolean)
                .join("\n"),
        };

        const useFallback = Boolean(fallbackGenerator && (isFirstUnusable || eval1.score < 5.5));
        const second = useFallback
          ? await fallbackGenerator!(retryInput)
          : await generator(retryInput, {
              excludeModelId: isFirstUnusable
                ? first.providerModelId
                : undefined,
              isRefusalRetry: isFirstUnusable,
            });

        const eval2 = await evaluatePortraitQuality({
          pet1Data: sharedAssets.pet1Data,
          themeData: sharedAssets.themeData,
          generatedDataUrl: second.imageUrl,
          openaiKey: hasValidOpenAI ? openaiKey : undefined,
          geminiKey: hasValidGemini ? geminiKey : undefined,
          characterName: character.name,
          isPencilPortrait,
          subjectMode: templateMeta.subjectMode,
          artMode: templateMeta.artMode,
        });

        const isSecondUnusable = Boolean(
          eval2 &&
            (eval2.isRefusalOrTextCard ||
              !eval2.isValidPetPortrait ||
              eval2.score <= 2.5),
        );

        if (isSecondUnusable) {
          if (isFirstUnusable) {
            throw new Error(
              `${label} generó una imagen de rechazo o no válida en ambos intentos y fue descartada.`,
            );
          }
          return {
            ...first,
            qualityScore: eval1.score,
            qualityBreakdown: eval1.breakdown,
            wasAutoRetried: true,
          };
        }

        if (isFirstUnusable || !eval2 || eval2.score >= eval1.score) {
          return {
            ...second,
            usedFallbackProvider: useFallback,
            qualityScore: eval2?.score ?? (isFirstUnusable ? 8 : eval1.score),
            qualityBreakdown: eval2?.breakdown ?? eval1.breakdown,
            wasAutoRetried: true,
          };
        }

        return {
          ...first,
          qualityScore: eval1.score,
          qualityBreakdown: eval1.breakdown,
          wasAutoRetried: true,
        };
      } catch (retryErr) {
        if (isFirstUnusable) {
          throw retryErr;
        }
        console.warn(
          `[AI Quality Judge] ${label} retry failed, keeping first attempt:`,
          retryErr,
        );
        return {
          ...first,
          qualityScore: eval1.score,
          qualityBreakdown: eval1.breakdown,
          wasAutoRetried: false,
        };
      }
    };

    const variants: GeneratedVariant[] = [];

    if (generationMode === "fast_single") {
      // Modo Principal (Opción A): prioriza OpenAI (máxima calidad artística) en la Propuesta 1,
      // Editar y Reintentar, manteniendo Gemini Image como respaldo automático (failover)
      // para garantizar continuidad sin cortes. Solo usa Gemini primero si se solicita explícitamente.
      const primaryProvider: "openai" | "gemini" =
        input.preferredProvider === "gemini" && hasValidGemini
          ? "gemini"
          : hasValidOpenAI
            ? "openai"
            : "gemini";
      const secondaryProvider: "openai" | "gemini" | null =
        primaryProvider === "openai"
          ? hasValidGemini
            ? "gemini"
            : null
          : hasValidOpenAI
            ? "openai"
            : null;

      const variantIdx = Math.max(1, input.variationIndex || 1);
      const variantId = `variant-${variantIdx}`;

      // En variaciones (Reintentar) sobre OpenAI rotamos la dirección artística para entregar
      // propuestas genuinamente distintas manteniendo siempre el máximo estándar visual.
      const resolveFastSingleInput = (
        prov: "gemini" | "openai",
      ): MultiModelFusionInput => {
        if (prov === "gemini") return proposal2Input;
        if (variantIdx === 2) return proposal2Input;
        if (variantIdx >= 3) {
          return {
            ...proposal1Input,
            customPrompt: [
              proposal1Input.customPrompt?.trim(),
              "FRESH VARIATION NOTE: Offer a subtly refreshed camera angle, warm luminous gallery lighting, and expressive natural pose while preserving 100% of the exact facial identity and template style.",
            ]
              .filter(Boolean)
              .join("\n"),
          };
        }
        return proposal1Input;
      };

      const attemptProvider = async (prov: "gemini" | "openai") => {
        const isGemini = prov === "gemini";
        const baseInput = resolveFastSingleInput(prov);
        const primaryGen = isGemini ? runGeminiGenerator : runOpenAiGenerator;
        const fallbackGen =
          secondaryProvider && secondaryProvider !== prov
            ? secondaryProvider === "gemini"
              ? runGeminiGenerator
              : runOpenAiGenerator
            : undefined;
        const out = await runWithQualityGuard(
          baseInput,
          primaryGen,
          `Propuesta ${variantIdx} (${isGemini ? "Gemini" : "OpenAI"})`,
          fallbackGen,
        );
        const actualProv: "gemini" | "openai" = out.usedFallbackProvider && secondaryProvider
          ? secondaryProvider
          : prov;
        void recordIntegrationSuccess(actualProv, {
          activeModel: out.providerModelId,
        });
        return { out, actualProv };
      };

      let succeeded: {
        out: Awaited<ReturnType<typeof runWithQualityGuard>>;
        actualProv: "gemini" | "openai";
      } | null = null;

      try {
        succeeded = await attemptProvider(primaryProvider);
      } catch (primaryErr: any) {
        const reason =
          primaryErr?.message || String(primaryErr || "Error en proveedor primario");
        console.warn(`[FastSingle ${primaryProvider} Error]:`, reason);
        void reportAiProviderDegradation({ provider: primaryProvider, reason });

        if (secondaryProvider) {
          onProgress?.(
            55,
            "Aplicando motor artístico de respaldo para asegurar máxima calidad...",
            "inpainting",
          );
          try {
            succeeded = await attemptProvider(secondaryProvider);
          } catch (secondaryErr: any) {
            const secReason =
              secondaryErr?.message || String(secondaryErr || "Error en respaldo");
            console.warn(`[FastSingle ${secondaryProvider} Error]:`, secReason);
            void reportAiProviderDegradation({
              provider: secondaryProvider,
              reason: secReason,
            });
          }
        }
      }

      if (succeeded) {
        const { out, actualProv } = succeeded;
        const executionSeconds = parseFloat(
          ((Date.now() - startTime) / 1000).toFixed(2),
        );
        const titleLabel =
          actualProv === "openai"
            ? `Propuesta ${variantIdx} · Óleo Fine Art`
            : `Propuesta ${variantIdx} · Detalle y Luminosidad`;
        const modelLabel =
          actualProv === "openai"
            ? "Técnica Óleo Bellas Artes"
            : "Técnica Detalle de Estudio";

        variants.push({
          id: variantId,
          provider: actualProv,
          providerTitle: titleLabel,
          modelUsed: modelLabel,
          imageUrl: out.imageUrl,
          executionSeconds,
          qualityScore: out.qualityScore,
          qualityBreakdown: out.qualityBreakdown,
          wasAutoRetried: out.wasAutoRetried,
        });

        onProgress?.(
          92,
          "¡Retrato listo! Preparando vista previa...",
          "finishing",
        );

        return {
          outputImageUrl: variants[0].imageUrl,
          hdOutputImageUrl: variants[0].imageUrl,
          executionSeconds,
          providerUsed: actualProv,
          modelUsed: modelLabel,
          variants,
        };
      }
    } else {
      // MODO DUAL (compatibilidad explícita: OpenAI + Gemini en paralelo)
      const [openaiResult, geminiResult] = await Promise.allSettled([
        hasValidOpenAI
          ? runWithQualityGuard(
              proposal1Input,
              runOpenAiGenerator,
              "Propuesta 1 (OpenAI)",
            )
          : Promise.reject(new Error("OpenAI no configurado")),
        hasValidGemini
          ? runWithQualityGuard(
              proposal2Input,
              runGeminiGenerator,
              "Propuesta 2 (Gemini)",
            )
          : Promise.reject(new Error("Gemini no configurado")),
      ]);

      if (openaiResult.status === "fulfilled") {
        variants.push({
          id: "variant-1",
          provider: "openai",
          providerTitle: "Propuesta 1 · Óleo Fine Art",
          modelUsed: "Técnica Óleo Bellas Artes",
          imageUrl: openaiResult.value.imageUrl,
          executionSeconds: parseFloat(
            ((Date.now() - startTime) / 1000).toFixed(2),
          ),
          qualityScore: openaiResult.value.qualityScore,
          qualityBreakdown: openaiResult.value.qualityBreakdown,
          wasAutoRetried: openaiResult.value.wasAutoRetried,
        });
        void recordIntegrationSuccess("openai", {
          activeModel: openaiResult.value.providerModelId,
        });
      } else {
        const errObj = (openaiResult as PromiseRejectedResult).reason;
        const reason =
          errObj?.message || String(errObj || "Error en OpenAI");
        console.warn("[OpenAI Proposal 1 Error]:", errObj?.stack || reason);
        if (hasValidOpenAI) {
          void reportAiProviderDegradation({ provider: "openai", reason });
        }
      }

      if (geminiResult.status === "fulfilled") {
        variants.push({
          id: "variant-2",
          provider: "gemini",
          providerTitle: "Propuesta 2 · Detalle y Luminosidad",
          modelUsed: "Técnica Detalle de Estudio",
          imageUrl: geminiResult.value.imageUrl,
          executionSeconds: parseFloat(
            ((Date.now() - startTime) / 1000).toFixed(2),
          ),
          qualityScore: geminiResult.value.qualityScore,
          qualityBreakdown: geminiResult.value.qualityBreakdown,
          wasAutoRetried: geminiResult.value.wasAutoRetried,
        });
        void recordIntegrationSuccess("gemini", {
          activeModel: geminiResult.value.providerModelId,
        });
      } else {
        const errObj = (geminiResult as PromiseRejectedResult).reason;
        const reason =
          errObj?.message || String(errObj || "Error en Gemini");
        console.warn("[Gemini Proposal 2 Error]:", errObj?.stack || reason);
        if (hasValidGemini) {
          void reportAiProviderDegradation({ provider: "gemini", reason });
        }
      }

      if (variants.length >= 1) {
        const count = variants.length;
        onProgress?.(
          92,
          count > 1
            ? `¡${count} propuestas artísticas listas! Preparando vista previa...`
            : "¡Retrato listo! Preparando vista previa...",
          "finishing",
        );
        const executionSeconds = parseFloat(
          ((Date.now() - startTime) / 1000).toFixed(2),
        );
        return {
          outputImageUrl: variants[0].imageUrl,
          hdOutputImageUrl: variants[0].imageUrl,
          executionSeconds,
          providerUsed: variants[0].provider,
          modelUsed:
            count > 1
              ? `Composición Multi-Modelo (${count} propuestas)`
              : variants[0].modelUsed,
          variants,
        };
      }
    }
  }

  // Fallback Demo Mode when no API keys are configured or both fail
  const sleep = (ms: number) => new Promise((res) => setTimeout(res, ms));

  onProgress?.(
    30,
    `Analizando facciones de ${secondPetImageUrl ? "las 2 mascotas" : "la mascota"}...`,
    "analyzing",
  );
  await sleep(700);

  onProgress?.(
    65,
    "Elaborando 2 propuestas artísticas en el atelier...",
    "inpainting",
  );
  await sleep(900);

  onProgress?.(100, "¡2 propuestas listas!", "finishing");

  const executionSeconds = parseFloat(
    ((Date.now() - startTime) / 1000).toFixed(2),
  );
  const sample1 = getSampleFallbackUrl(1);
  const sample2 = getSampleFallbackUrl(2);

  const demoVariants: GeneratedVariant[] = [
    {
      id: "variant-1",
      provider: "openai",
      providerTitle: "Propuesta 1 · Óleo Fine Art",
      modelUsed: "Técnica Óleo Bellas Artes",
      imageUrl: sample1,
      executionSeconds,
    },
    {
      id: "variant-2",
      provider: "gemini",
      providerTitle: "Propuesta 2 · Detalle y Luminosidad",
      modelUsed: "Técnica Detalle de Estudio",
      imageUrl: sample2,
      executionSeconds,
    },
  ];

  return {
    outputImageUrl: sample1,
    hdOutputImageUrl: sample1,
    executionSeconds,
    providerUsed: "openai",
    modelUsed: "Muestra Ilustrativa de Atelier",
    variants: demoVariants,
    isSimulation: true,
    simulationReason:
      "Las claves de API alcanzaron el límite de cuota o saldo disponible (Error 429 Quota Exceeded). Se desplegó una muestra ilustrativa.",
  };
}
