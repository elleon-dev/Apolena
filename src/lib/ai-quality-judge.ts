import { prisma, isDatabaseConfigured } from "@/lib/prisma";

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
    "CRITICAL LEARNED RULE: Leave 20-25% open painted background headroom above the pet's ears/crown so the head and ears are NEVER cropped.",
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

/**
 * Juez Automático de Calidad con Gemini Vision (ultra rápido y <$0.0002/eval).
 * Evalúa la obra generada frente a la foto original de la mascota y la imagen del personaje.
 * Diseño fail-open: si la API falla o excede el timeout, retorna null sin bloquear la generación.
 */
export async function evaluatePortraitQuality(params: {
  pet1Data: JudgeImageInput;
  themeData?: JudgeImageInput | null;
  generatedDataUrl: string;
  geminiKey: string;
  characterName: string;
  isPencilPortrait?: boolean;
}): Promise<PortraitQualityEvaluation | null> {
  const {
    pet1Data,
    themeData,
    generatedDataUrl,
    geminiKey,
    characterName,
    isPencilPortrait = false,
  } = params;

  if (!geminiKey || geminiKey.includes("your_")) return null;
  const generatedImg = parseDataUrl(generatedDataUrl);
  if (!generatedImg) return null;

  const parts: any[] = [
    {
      text: "IMAGE A — ORIGINAL CUSTOMER PET PHOTO (ground truth for species, face, eyes, ears, and fur markings):",
    },
    {
      inlineData: {
        mimeType: pet1Data.mimeType,
        data: pet1Data.base64,
      },
    },
    ...(themeData
      ? [
          {
            text: `IMAGE B — CHARACTER TEMPLATE "${characterName}" (ground truth for costume, brightness, colors, and background — IGNORE the sample animal in Image B):`,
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
      text: "IMAGE C — GENERATED PORTRAIT TO EVALUATE:",
    },
    {
      inlineData: {
        mimeType: generatedImg.mimeType,
        data: generatedImg.base64,
      },
    },
    {
      text: `${
        isPencilPortrait
          ? `You are a strict art quality inspector for hyper-realistic graphite/charcoal pencil pet portraits on white cotton paper. Evaluate IMAGE C against IMAGE A.
FIRST CHECK (CRITICAL): Is IMAGE C actually a monochrome black-and-white graphite/charcoal pencil drawing of the pet on clean white paper? If IMAGE C is an AI policy refusal graphic, a text card, an error screen, blank/corrupted, a full-color photograph/oil painting, or does NOT show a pencil drawing of the pet, you MUST set "isRefusalOrTextCard": true, "isValidPetPortrait": false, and set all 4 scores to 1.

Otherwise set "isRefusalOrTextCard": false, "isValidPetPortrait": true, and score each metric from 1 (terrible) to 10 (perfect):
1. "petFidelity": Does IMAGE C depict the EXACT same animal species, pose, face, eyes, ears, and fur markings as IMAGE A?
2. "proportions": Are the head, ears, snout, body, and paws anatomically natural and faithful to IMAGE A?
3. "characterMatch": Is IMAGE C strictly a museum-grade monochrome black-and-white graphite/charcoal pencil drawing on clean bright white drawing paper (with NO color, NO costumes, NO added text/names/signatures, NO drawn picture frame)? (Score <= 5 if it has color, costumes, text, or a drawn frame).
4. "framing": Is the full pet uncropped with clean white paper margin around it (especially at the bottom) and NO picture frame, border, or table?`
          : `You are a strict art quality inspector for luxury custom pet portraits. Evaluate IMAGE C against IMAGE A${themeData ? " and IMAGE B" : ""}.
FIRST CHECK (CRITICAL): Is IMAGE C actually a pet portrait? If IMAGE C is an AI policy refusal graphic (e.g., a shield icon or text like "I'm sorry, but I can't assist with that"), a text card, an error screen, blank/corrupted, or does NOT show a pet portrait at all, you MUST set "isRefusalOrTextCard": true, "isValidPetPortrait": false, and set all 4 scores to 1.

Otherwise set "isRefusalOrTextCard": false, "isValidPetPortrait": true, and score each metric from 1 (terrible) to 10 (perfect):
1. "petFidelity": Does IMAGE C depict the EXACT same animal species, face, natural real eye color/expression, fur colors/markings, and ears as IMAGE A? (Score <= 5 if it kept the sample animal from Image B, changed fur/species, or over-brightened/cartoonized the face).
2. "proportions": Are the head-to-body proportions, neck-to-collar blending, and visible paws/limbs anatomically faithful to the EXACT SPECIES of IMAGE A (e.g., dainty cat paws for a cat, canine paws for a dog)? (Score <= 5 if bobblehead, pasted/floating cutout head at the collar, wrong-species paws like chunky dog paws on a cat, or oversized/bulky/splayed paws).
3. "characterMatch": Does IMAGE C match the costume, accessories, brightness, and vibrant colors of "${characterName}"${themeData ? " in IMAGE B" : ""}? (Score <= 5 if overly dark/gloomy or wrong costume).
4. "framing": Is the full head/ears/hat uncropped with clean headroom and NO picture frame, border, or wall?`
      }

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
If any metric is below 7, write a concise, concrete English "correctionNote" (max 40 words) instructing the image model exactly what to fix on retry. Otherwise set "correctionNote" to null.`,
    },
  ];

  const models = ["gemini-flash-latest", "gemini-2.5-flash"];

  for (const modelId of models) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 15000);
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

      const parsed = JSON.parse(rawText);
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
            "Previous attempt rendered a refusal or invalid graphic. Generate a warm, artistic fine-art oil portrait of the pet from Image 1 wearing the festive/royal costume inspired by Image 2.",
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
        score >= 7.0 &&
        breakdown.petFidelity >= 6.5 &&
        breakdown.proportions >= 6.5 &&
        breakdown.characterMatch >= 6.0;

      const correctionNote =
        typeof parsed.correctionNote === "string" &&
        parsed.correctionNote.trim().length > 0
          ? parsed.correctionNote.trim().slice(0, 260)
          : !passed
            ? "Preserve the customer's exact pet face and fur markings from Image A, keep realistic head-to-body proportions, and match the exact bright lighting and costume of the character reference."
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
      clearTimeout(timeoutId);
      // Fail-open to next model or null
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
