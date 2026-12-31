import sharp from "sharp";
import { prisma, isDatabaseConfigured } from "@/lib/prisma";
import type { ArtTechniqueMode, SubjectMode } from "@/lib/studio-templates";
import { getLearnedDesignDirectives } from "@/lib/design-learning-engine";

export interface QualityBreakdown {
  petFidelity: number;
  proportions: number;
  characterMatch: number;
  framing: number;
}

export interface PortraitQualityEvaluation {
  score: number;
  passed: boolean;
  isValidPetPortrait: boolean;
  isRefusalOrTextCard: boolean;
  breakdown: QualityBreakdown;
  correctionNote: string | null;
}

interface JudgeImageInput {
  mimeType: string;
  base64: string;
}

const FEEDBACK_HINT_MAP: Record<string, string> = {
  no_match_pet:
    "CRITICAL LEARNED RULE: Strictly preserve the customer pet's exact species, snout shape, eye color, ear shape, and fur color/markings from the uploaded photo.",
  bad_proportions:
    "CRITICAL LEARNED RULE: Keep 100% realistic, natural head-to-shoulders anatomical proportions — NEVER generate an oversized bobblehead or shrunk body.",
  too_dark:
    "CRITICAL LEARNED RULE: Preserve the exact bright, vibrant daylight/ambient lighting and colors of the character template — NEVER darken the scene or add gloomy shadows.",
  cropped_ears:
    "CRITICAL LEARNED RULE: Leave comfortable open background headroom matching the design template's framing so the head and ears are never awkwardly cropped.",
};

// In-memory cache (10 min TTL) for learned per-character hints so we don't hit DB on every generation
const learnedHintsCache = new Map<
  string,
  { hint: string | null; expiresAt: number }
>();

function parseDataUrl(dataUrl: string): JudgeImageInput | null {
  if (!dataUrl || !dataUrl.startsWith("data:")) return null;
  const marker = ";base64,";
  const idx = dataUrl.indexOf(marker);
  if (idx === -1) return null;
  const mimeType = dataUrl.slice(5, idx).trim();
  if (!mimeType.startsWith("image/")) return null;
  const base64 = dataUrl.slice(idx + marker.length);
  if (!base64) return null;
  return { mimeType, base64 };
}

function clampScore(value: unknown, fallback = 8): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(1, Math.min(10, Math.round(n * 10) / 10));
}

async function downscaleForFastJudge(
  img: JudgeImageInput,
): Promise<JudgeImageInput> {
  try {
    const buf = Buffer.from(img.base64, "base64");
    if (buf.length <= 95 * 1024) return img;
    const resized = await sharp(buf)
      .rotate()
      .resize({
        width: 512,
        height: 512,
        fit: "inside",
        withoutEnlargement: true,
      })
      .jpeg({ quality: 76 })
      .toBuffer();
    return {
      mimeType: "image/jpeg",
      base64: resized.toString("base64"),
    };
  } catch {
    return img;
  }
}

function sanitizeJudgeCorrectionNote(note: string): string {
  return note
    .replace(/\bIMAGE\s*B\b/gi, "the design template")
    .replace(/\bIMAGE\s*A\b/gi, "the customer's photo")
    .replace(/\bIMAGE\s*C\b/gi, "the generated portrait")
    .replace(/\s+/g, " ")
    .trim();
}

function parseQualityJudgeEvaluation(
  rawText: string,
): PortraitQualityEvaluation | null {
  try {
    const cleaned = rawText
      .replace(/^```json\s*/i, "")
      .replace(/^```\s*/i, "")
      .replace(/\s*```$/i, "")
      .trim();
    const parsed = JSON.parse(cleaned);
    const isRefusalOrTextCard = Boolean(parsed.isRefusalOrTextCard);
    const isValidPetPortrait =
      !isRefusalOrTextCard && parsed.isValidPetPortrait !== false;

    if (isRefusalOrTextCard || !isValidPetPortrait) {
      return {
        score: 1,
        passed: false,
        isValidPetPortrait: false,
        isRefusalOrTextCard: true,
        breakdown: {
          petFidelity: 1,
          proportions: 1,
          characterMatch: 1,
          framing: 1,
        },
        correctionNote:
          "Previous attempt rendered a refusal or invalid graphic. Generate a museum-grade gallery portrait of the exact subject(s) from the customer's reference photo(s) faithfully matching the artistic medium, camera perspective, lighting, and scene of the design template without inventing unshown clothing or collars.",
      };
    }

    const breakdown: QualityBreakdown = {
      petFidelity: clampScore(parsed.petFidelity, 8),
      proportions: clampScore(parsed.proportions, 8),
      characterMatch: clampScore(parsed.characterMatch, 8),
      framing: clampScore(parsed.framing, 8),
    };

    // Weighted score: petFidelity (40%) + proportions (25%) + characterMatch (20%) + framing (15%)
    const weighted =
      breakdown.petFidelity * 0.4 +
      breakdown.proportions * 0.25 +
      breakdown.characterMatch * 0.2 +
      breakdown.framing * 0.15;
    const score = Math.round(weighted * 10) / 10;
    const passed =
      score >= 6.4 &&
      breakdown.petFidelity >= 6.0 &&
      breakdown.proportions >= 6.0 &&
      breakdown.characterMatch >= 5.5;

    const correctionNote =
      typeof parsed.correctionNote === "string" &&
      parsed.correctionNote.trim().length > 0
        ? sanitizeJudgeCorrectionNote(parsed.correctionNote).slice(0, 260)
        : !passed
          ? "Preserve the customer's exact pet face and fur markings from the customer's reference photo(s), keep realistic head-to-body proportions, and match the exact camera perspective, bright lighting, and wardrobe of the design template."
          : null;

    return {
      score,
      passed,
      isValidPetPortrait: true,
      isRefusalOrTextCard: false,
      breakdown,
      correctionNote,
    };
  } catch {
    return null;
  }
}

/**
 * Juez Automático de Calidad con OpenAI Vision (primario) + Gemini Vision (respaldo).
 * Evalúa la obra generada frente a la foto original y la plantilla adaptándose a
 * cualquier técnica artística (escena, grafito, acuarela, óleo, pop art, dueño+mascota).
 * Diseño fail-open: si la API falla o excede el timeout, retorna null sin bloquear la generación.
 */
export async function evaluatePortraitQuality(params: {
  pet1Data: JudgeImageInput;
  themeData?: JudgeImageInput | null;
  generatedDataUrl: string;
  openaiKey?: string;
  geminiKey?: string;
  characterName: string;
  isPencilPortrait?: boolean;
  subjectMode?: SubjectMode;
  artMode?: ArtTechniqueMode;
}): Promise<PortraitQualityEvaluation | null> {
  const {
    pet1Data,
    themeData,
    generatedDataUrl,
    openaiKey = "",
    geminiKey = "",
    characterName,
    isPencilPortrait = false,
    subjectMode = "single_pet",
    artMode,
  } = params;

  const hasValidOpenAI = Boolean(openaiKey && !openaiKey.includes("your_"));
  const hasValidGemini = Boolean(geminiKey && !geminiKey.includes("your_"));
  if (!hasValidOpenAI && !hasValidGemini) return null;
  const generatedImgRaw = parseDataUrl(generatedDataUrl);
  if (!generatedImgRaw) return null;

  const [pet1Small, themeSmall, generatedSmall] = await Promise.all([
    downscaleForFastJudge(pet1Data),
    themeData ? downscaleForFastJudge(themeData) : Promise.resolve(null),
    downscaleForFastJudge(generatedImgRaw),
  ]);

  const effectiveArtMode: ArtTechniqueMode =
    artMode || (isPencilPortrait ? "pencil_graphite" : "scene_fusion");
  const isHumanPet =
    subjectMode === "owner_pet" || subjectMode === "couple_pet";
  const isDuo = subjectMode === "duo_pets";
  const isPureMedium =
    !themeSmall &&
    (effectiveArtMode === "pencil_graphite" ||
      effectiveArtMode === "watercolor" ||
      effectiveArtMode === "oil_classic" ||
      effectiveArtMode === "pop_art" ||
      effectiveArtMode === "name_drop");

  const rubricPrompt =
    effectiveArtMode === "pencil_graphite"
      ? `You are a strict art quality inspector for hyper-realistic graphite/charcoal pencil portraits on white cotton paper. Evaluate IMAGE C against IMAGE A.
FIRST CHECK (CRITICAL): Is IMAGE C actually a monochrome black-and-white graphite/charcoal pencil drawing on clean white paper? If IMAGE C is an AI policy refusal graphic, a text card, an error screen, blank/corrupted, a full-color photograph/oil painting, or does NOT show a pencil drawing of the subject, you MUST set "isRefusalOrTextCard": true, "isValidPetPortrait": false, and set all 4 scores to 1.
Otherwise set "isRefusalOrTextCard": false, "isValidPetPortrait": true, and score 1-10:
1. "petFidelity": Does IMAGE C depict the EXACT same species, pose, face, eyes, ears, and fur markings as IMAGE A?
2. "proportions": Are head, ears, snout, body, and paws anatomically natural and faithful to IMAGE A?
3. "characterMatch": Is IMAGE C strictly a museum-grade monochrome black-and-white graphite/charcoal pencil drawing on clean bright white drawing paper (NO color, NO costumes, NO text/names/signatures, NO picture frame)?
4. "framing": Is the full subject uncropped with clean white paper margin around it (especially bottom) and NO frame, border, or table?`
      : isPureMedium
        ? `You are a strict art quality inspector for gallery fine-art portraits (${effectiveArtMode}). Evaluate IMAGE C against IMAGE A.
FIRST CHECK (CRITICAL): If IMAGE C is an AI refusal graphic, text card, error screen, blank/corrupted, or missing the subject from IMAGE A, set "isRefusalOrTextCard": true, "isValidPetPortrait": false, and all 4 scores to 1.
Otherwise set "isRefusalOrTextCard": false, "isValidPetPortrait": true, and score 1-10:
1. "petFidelity": Does IMAGE C preserve the EXACT subject(s) face, eyes, markings${isHumanPet ? " (including human likeness + pet likeness)" : ""} from IMAGE A?
2. "proportions": Are anatomical proportions natural and faithful to IMAGE A?
3. "characterMatch": Does IMAGE C cleanly embody the "${effectiveArtMode}" fine-art medium (NO costumes, NO text/letters, NO drawn picture frame)?
4. "framing": Uncropped head/ears with clean breathing room and NO frame, border, or wall?`
        : `You are a strict art quality inspector for luxury custom portraits${isHumanPet ? " featuring BOTH owner(s) and pet(s)" : isDuo ? " featuring TWO pets side-by-side" : " of pets"}. Evaluate IMAGE C against IMAGE A${themeSmall ? " and IMAGE B" : ""}.
FIRST CHECK (CRITICAL): Is IMAGE C actually a valid portrait? If IMAGE C is an AI policy refusal graphic, a text card, an error screen, blank/corrupted, or missing the subject(s) from IMAGE A, set "isRefusalOrTextCard": true, "isValidPetPortrait": false, and set all 4 scores to 1.
Otherwise set "isRefusalOrTextCard": false, "isValidPetPortrait": true, and score 1-10:
1. "petFidelity": Does IMAGE C depict the EXACT same ${isHumanPet ? "person(s) AND pet(s) (exact human facial identity + exact pet species, breed, eyes, ears, coat, fur markings)" : isDuo ? "BOTH pets (preserving each individual pet's species, face, ears, coat, and fur markings without merging them)" : "animal species, face, natural eye color, fur colors/markings, coat length, and natural chest/shoulders"} as IMAGE A? (Score <= 4.5 if it kept the sample subject's face OR grafted the sample animal's fur coat from IMAGE B onto the customer's pet).
2. "proportions": Are head-to-body proportions, neck blending, and visible limbs/paws natural and anatomically accurate?
3. "characterMatch": Does IMAGE C faithfully match the EXACT layout structure (including 2x2 4-panel photobooth grids, 3-panel/4-panel diagonal or straight triptychs, or single portrait), ARTISTIC MEDIUM & BRUSHWORK UNIFICATION (zero photographic paste-in / cut-out fur on painted/illustrated designs), CAMERA LENS / PERSPECTIVE / POSE & EXPRESSION (including ultra-wide-angle/fisheye close-up foreshortened noses pushed into the lens, closed-mouth playful poses, peeking poses, foreground/midground slot order), brightness, color palette, background scene, AND EVERY key visible outfit/accessory/prop of "${characterName}"${themeSmall ? " in IMAGE B" : ""}? (Score <= 4.0 if IMAGE B is a multi-panel collage/photobooth grid and IMAGE C collapsed it into a single portrait! Score <= 4.5 if IMAGE B is painted/illustrated/watercolor/cartoon and IMAGE C pasted photographic real-photo fur/faces onto a painted background instead of re-painting every subject in IMAGE B's exact brushwork! Score <= 4.5 if IMAGE B uses a distinctive camera perspective/pose/expression — such as wide-angle close-up fisheye noses pushed toward the lens, closed-mouth playful gaze, peeking through paper, or stacked heads — and IMAGE C reverted to a flat distant or panting open-mouth pose copied from IMAGE A! Score <= 4.5 if IMAGE C OMITS key visible accessories/outfits from IMAGE B — such as sunglasses, bows, bandanas, hats, garments, or main props — OR if IMAGE C INVENTS a collar, medallion, jewelry, or costume that does NOT appear in IMAGE B).
4. "framing": Is the full head/ears/headwear uncropped with clean headroom and NO picture frame, border, or wall?`;

  const finalInstruction = `${rubricPrompt}

Return STRICT JSON ONLY:
{
  "isValidPetPortrait": boolean,
  "isRefusalOrTextCard": boolean,
  "petFidelity": number,
  "proportions": number,
  "characterMatch": number,
  "framing": number,
  "correctionNote": string | null
}
If any metric is below 6.5, write a concise English "correctionNote" (max 35 words) instructing the image model exactly what to fix on retry. NEVER reference "IMAGE A", "IMAGE B", "IMAGE C", "Image 1", or "Image 2" inside "correctionNote" — always write "the customer's photo(s)" and "the design template". Otherwise set "correctionNote" to null.`;

  // 1. Primario: OpenAI gpt-4o-mini (miniaturas 512 px con detail: "low")
  if (hasValidOpenAI) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 8500);
    try {
      const content: any[] = [
        {
          type: "text",
          text: "IMAGE A — ORIGINAL CUSTOMER PHOTO (ground truth for exact facial likeness, species, and markings):",
        },
        {
          type: "image_url",
          image_url: {
            url: `data:${pet1Small.mimeType};base64,${pet1Small.base64}`,
            detail: "low",
          },
        },
        ...(themeSmall
          ? [
              {
                type: "text",
                text: `IMAGE B — DESIGN TEMPLATE "${characterName}" (ground truth for outfits, lighting, colors, and scene — IGNORE the sample subjects in Image B):`,
              },
              {
                type: "image_url",
                image_url: {
                  url: `data:${themeSmall.mimeType};base64,${themeSmall.base64}`,
                  detail: "auto",
                },
              },
            ]
          : []),
        {
          type: "text",
          text: "IMAGE C — GENERATED PORTRAIT TO EVALUATE:",
        },
        {
          type: "image_url",
          image_url: {
            url: `data:${generatedSmall.mimeType};base64,${generatedSmall.base64}`,
            detail: "auto",
          },
        },
        { type: "text", text: finalInstruction },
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
          messages: [{ role: "user", content }],
          temperature: 0.1,
          max_tokens: 260,
          response_format: { type: "json_object" },
        }),
      });
      clearTimeout(timeoutId);

      if (res.ok) {
        const json = await res.json();
        const rawText = json?.choices?.[0]?.message?.content?.trim();
        if (rawText) {
          const evaluated = parseQualityJudgeEvaluation(rawText);
          if (evaluated) return evaluated;
        }
      }
    } catch {
      clearTimeout(timeoutId);
      // Fail-open al respaldo Gemini
    }
  }

  // 2. Respaldo automático: Gemini Flash Lite
  if (hasValidGemini) {
    const parts: any[] = [
      {
        text: "IMAGE A — ORIGINAL CUSTOMER PHOTO (ground truth for exact facial likeness, species, and markings):",
      },
      {
        inlineData: {
          mimeType: pet1Small.mimeType,
          data: pet1Small.base64,
        },
      },
      ...(themeSmall
        ? [
            {
              text: `IMAGE B — DESIGN TEMPLATE "${characterName}" (ground truth for outfits, lighting, colors, and scene — IGNORE the sample subjects in Image B):`,
            },
            {
              inlineData: {
                mimeType: themeSmall.mimeType,
                data: themeSmall.base64,
              },
            },
          ]
        : []),
      {
        text: "IMAGE C — GENERATED PORTRAIT TO EVALUATE:",
      },
      {
        inlineData: {
          mimeType: generatedSmall.mimeType,
          data: generatedSmall.base64,
        },
      },
      { text: finalInstruction },
    ];

    const models = ["gemini-flash-lite-latest", "gemini-flash-latest", "gemini-2.5-flash"];

    for (const modelId of models) {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 9500);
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
              responseMimeType: "application/json",
              thinkingConfig: { thinkingBudget: 0 },
            },
          }),
        });
        clearTimeout(timeoutId);

        if (!res.ok) continue;
        const json = await res.json();
        const rawText = json?.candidates?.[0]?.content?.parts
          ?.map((p: any) => p.text || "")
          .join("")
          .trim();
        if (!rawText) continue;

        const evaluated = parseQualityJudgeEvaluation(rawText);
        if (evaluated) return evaluated;
      } catch {
        clearTimeout(timeoutId);
        // Fail-open to next model or null
      }
    }
  }

  return null;
}

/**
 * Obtiene reglas de mejora aprendidas automáticamente para un personaje específico
 * a partir del feedback real de clientes y puntajes históricos recientes en `generation_jobs`.
 */
export async function getLearnedCharacterPromptHints(
  characterId: string,
): Promise<string | null> {
  if (!characterId || !isDatabaseConfigured()) return null;

  // 1. Fuente primaria: memoria persistente auto-validada en `design_learning_profiles` (O(1) + caché)
  const learnedDirectives = await getLearnedDesignDirectives(characterId).catch(
    () => null,
  );
  if (learnedDirectives) {
    return learnedDirectives;
  }

  const cached = learnedHintsCache.get(characterId);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.hint;
  }

  try {
    const recentJobs = await prisma.generationJob.findMany({
      where: {
        template_id: characterId,
        status: "completed",
      },
      select: {
        settings: true,
        variants: true,
      },
      orderBy: { created_at: "desc" },
      take: 60,
    });

    const reasonCounts: Record<string, number> = {};
    let lowProportionCount = 0;
    let lowBrightnessCount = 0;
    let lowFidelityCount = 0;

    for (const job of recentJobs) {
      const settings = job.settings as Record<string, any> | null;
      const fbReason = settings?.feedback?.reason;
      if (typeof fbReason === "string" && FEEDBACK_HINT_MAP[fbReason]) {
        reasonCounts[fbReason] = (reasonCounts[fbReason] || 0) + 1;
      }

      const variants = Array.isArray(job.variants)
        ? (job.variants as Array<Record<string, any>>)
        : [];
      for (const v of variants) {
        const bd = v?.qualityBreakdown;
        if (bd && typeof bd === "object") {
          if (Number(bd.proportions) > 0 && Number(bd.proportions) < 7) {
            lowProportionCount += 1;
          }
          if (Number(bd.characterMatch) > 0 && Number(bd.characterMatch) < 7) {
            lowBrightnessCount += 1;
          }
          if (Number(bd.petFidelity) > 0 && Number(bd.petFidelity) < 7) {
            lowFidelityCount += 1;
          }
        }
      }
    }

    const hints: string[] = [];
    const sortedReasons = Object.entries(reasonCounts)
      .filter(([, count]) => count >= 1)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 2);

    for (const [reason] of sortedReasons) {
      if (FEEDBACK_HINT_MAP[reason]) {
        hints.push(FEEDBACK_HINT_MAP[reason]);
      }
    }

    if (lowFidelityCount >= 2 && !reasonCounts.no_match_pet) {
      hints.push(FEEDBACK_HINT_MAP.no_match_pet);
    }
    if (lowProportionCount >= 2 && !reasonCounts.bad_proportions) {
      hints.push(FEEDBACK_HINT_MAP.bad_proportions);
    }
    if (lowBrightnessCount >= 2 && !reasonCounts.too_dark) {
      hints.push(FEEDBACK_HINT_MAP.too_dark);
    }

    const combined = hints.length > 0 ? hints.slice(0, 3).join("\n") : null;
    learnedHintsCache.set(characterId, {
      hint: combined,
      expiresAt: Date.now() + 10 * 60 * 1000,
    });
    return combined;
  } catch {
    return null;
  }
}
