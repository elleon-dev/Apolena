import sharp from "sharp";
import type { TemplateManifestV2 } from "@/lib/ai-engine/manifest-schema";
import type { EngineImageAsset } from "@/lib/ai-engine/providers/types";
import type { QualityBreakdown } from "@/lib/ai-quality-judge";

export interface QualityWeights {
  identity: number;
  composition: number;
  style: number;
  anatomy: number;
  technical: number;
}

export const DEFAULT_QUALITY_WEIGHTS: QualityWeights = {
  identity: 0.35,
  composition: 0.25,
  style: 0.2,
  anatomy: 0.15,
  technical: 0.05,
};

export interface UniversalQualityBreakdown {
  identity: number;
  composition: number;
  style: number;
  anatomy: number;
  technical: number;
}

export interface UniversalQualityEvaluation {
  score: number;
  passed: boolean;
  isUnusable: boolean;
  needsAutoRetry: boolean;
  breakdown: UniversalQualityBreakdown;
  /** Compatibilidad directa con `design_learning_profiles` y métricas históricas */
  legacyBreakdown: QualityBreakdown;
  correctionNote: string | null;
  evaluatorProvider: "gemini" | "openai";
  latencyMs: number;
}

function clamp10(v: unknown, fallback = 8): number {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(1, Math.min(10, Math.round(n * 10) / 10));
}

export function computeWeightedQualityScore(
  bd: UniversalQualityBreakdown,
  weights: QualityWeights = DEFAULT_QUALITY_WEIGHTS,
): number {
  const sum =
    bd.identity * weights.identity +
    bd.composition * weights.composition +
    bd.style * weights.style +
    bd.anatomy * weights.anatomy +
    bd.technical * weights.technical;
  return Math.round(sum * 10) / 10;
}

export function sanitizeQualityCorrectionNote(note: string): string {
  return note
    .replace(/\bIMAGE\s*B\b/gi, "the design template")
    .replace(/\bIMAGE\s*A\b/gi, "the customer's photo")
    .replace(/\bIMAGE\s*C\b/gi, "the generated portrait")
    .replace(/\bImage\s*1\b/gi, "the design template")
    .replace(/\bImage\s*2\b/gi, "the customer's photo")
    .replace(/\s+/g, " ")
    .trim();
}

function parseDataUrl(
  dataUrl: string,
): { mimeType: string; base64: string } | null {
  if (!dataUrl || !dataUrl.startsWith("data:")) return null;
  const marker = ";base64,";
  const idx = dataUrl.indexOf(marker);
  if (idx === -1) return null;
  const mimeType = dataUrl.slice(5, idx).trim();
  if (!mimeType.startsWith("image/")) return null;
  const base64 = dataUrl.slice(idx + marker.length);
  return base64 ? { mimeType, base64 } : null;
}

async function downscaleForJudge(img: {
  mimeType: string;
  base64: string;
}): Promise<{ mimeType: string; base64: string }> {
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
    return { mimeType: "image/jpeg", base64: resized.toString("base64") };
  } catch {
    return img;
  }
}

export function parseUniversalQualityJson(
  rawText: string,
  evaluatorProvider: "gemini" | "openai",
  latencyMs: number,
  weights: QualityWeights = DEFAULT_QUALITY_WEIGHTS,
): UniversalQualityEvaluation | null {
  try {
    const cleaned = rawText
      .replace(/^```json\s*/i, "")
      .replace(/^```\s*/i, "")
      .replace(/\s*```$/i, "")
      .trim();
    const parsed = JSON.parse(cleaned);
    const isRefusal = Boolean(parsed.isRefusalOrInvalid);
    if (isRefusal) {
      return {
        score: 1,
        passed: false,
        isUnusable: true,
        needsAutoRetry: true,
        breakdown: {
          identity: 1,
          composition: 1,
          style: 1,
          anatomy: 1,
          technical: 1,
        },
        legacyBreakdown: {
          petFidelity: 1,
          proportions: 1,
          characterMatch: 1,
          framing: 1,
        },
        correctionNote:
          "Previous output was unusable or a refusal. Re-create the design template cleanly with the exact subject(s) in matching brushwork, lens perspective, and full-bleed 2D framing.",
        evaluatorProvider,
        latencyMs,
      };
    }

    const breakdown: UniversalQualityBreakdown = {
      identity: clamp10(parsed.identity, 8),
      composition: clamp10(parsed.composition, 8),
      style: clamp10(parsed.style, 8),
      anatomy: clamp10(parsed.anatomy, 8),
      technical: clamp10(parsed.technical, 8),
    };

    const score = computeWeightedQualityScore(breakdown, weights);
    const isUnusable = score <= 2.5;
    const passed =
      !isUnusable &&
      score >= 6.8 &&
      breakdown.identity >= 6.0 &&
      breakdown.composition >= 6.0 &&
      breakdown.style >= 6.0 &&
      breakdown.anatomy >= 6.0;

    // Trigger surgical auto-retry only on clear visual defects
    const needsAutoRetry =
      isUnusable ||
      score < 5.8 ||
      breakdown.identity < 5.5 ||
      breakdown.composition < 5.5 ||
      breakdown.style < 5.5 ||
      breakdown.anatomy < 5.5;

    const rawNote =
      typeof parsed.correctionNote === "string" &&
      parsed.correctionNote.trim().length > 0
        ? sanitizeQualityCorrectionNote(parsed.correctionNote).slice(0, 260)
        : null;

    const correctionNote =
      rawNote ||
      (needsAutoRetry
        ? "Preserve exact subject facial markings and species, unify every pixel into the design template's exact artistic brushwork (zero photo cut-outs), and strictly match the template's camera lens, pose, layout, and accessories."
        : null);

    const legacyBreakdown: QualityBreakdown = {
      petFidelity: breakdown.identity,
      proportions: breakdown.anatomy,
      characterMatch: Math.round(((breakdown.composition + breakdown.style) / 2) * 10) / 10,
      framing: breakdown.technical,
    };

    return {
      score,
      passed,
      isUnusable,
      needsAutoRetry,
      breakdown,
      legacyBreakdown,
      correctionNote,
      evaluatorProvider,
      latencyMs,
    };
  } catch {
    return null;
  }
}

/**
 * Quality Controller v2.0 (Manifest-Aware, 5 ejes ponderados 35/25/20/15/5):
 * Evalúa la obra generada frente a las fotos del cliente y el diseño original usando
 * las reglas reales del `TemplateManifestV2` (lente, multi-panel, figuras decorativas,
 * unificación de pincelada sin recortes fotográficos y conteo exacto sin clonado).
 */
export async function evaluateUniversalQuality(params: {
  templateName: string;
  manifest: TemplateManifestV2;
  templateImage: EngineImageAsset;
  customerImage?: EngineImageAsset | null;
  generatedDataUrl: string;
  expectedPetsCount: number;
  isRandomPetFallback: boolean;
  geminiKey?: string;
  openaiKey?: string;
}): Promise<UniversalQualityEvaluation | null> {
  const startMs = Date.now();
  const hasGemini = Boolean(
    params.geminiKey && !params.geminiKey.includes("your_"),
  );
  const hasOpenAI = Boolean(
    params.openaiKey && !params.openaiKey.includes("your_"),
  );
  if (!hasGemini && !hasOpenAI) return null;

  const generatedRaw = parseDataUrl(params.generatedDataUrl);
  if (!generatedRaw) return null;

  const [tplSmall, customerSmall, genSmall] = await Promise.all([
    downscaleForJudge(params.templateImage),
    params.customerImage && !params.isRandomPetFallback
      ? downscaleForJudge(params.customerImage)
      : Promise.resolve(null),
    downscaleForJudge(generatedRaw),
  ]);

  const { manifest, templateName, expectedPetsCount } = params;
  const isMultiPanel =
    manifest.composition_mode === "multi_panel_repeat" ||
    manifest.layout.panel_count >= 2;
  const isPaintedStyle =
    manifest.art_direction.style_unification ===
    "full_re_render_no_photo_cutout";

  const rubric = `You are a strict gallery quality inspector for Apolena evaluating IMAGE C (generated portrait) against ${customerSmall ? "IMAGE A (customer pet photo) and " : ""}IMAGE B (design template "${templateName}").

TEMPLATE EXPECTATIONS:
- Layout: ${manifest.layout.panel_structure} (${isMultiPanel ? `${manifest.layout.panel_count} panels with dividers — MUST NOT collapse into 1 portrait` : `single scene with EXACTLY ${expectedPetsCount} pet(s) — MUST NOT clone extra duplicate pets`})
- Camera lens / pose: ${manifest.camera_signature.lens} (${manifest.camera_signature.perspective_description})
- Style unification: ${isPaintedStyle ? "Painted/illustrated — ZERO photographic real-photo fur cut-outs allowed!" : "Photographic/editorial — seamless lighting & grain match"}
- Wardrobe/accessories: ${manifest.wardrobe_policy.is_bare_fur_default ? "Bare-fur only (NEVER invent collars/jewelry)" : manifest.wardrobe_policy.visible_items.join("; ")}
${manifest.decorative_figures.length > 0 ? `- Decorative theme figures to preserve: ${manifest.decorative_figures.map((d) => `${d.kind} (${d.action_or_props})`).join("; ")}` : ""}
${manifest.typography.mode === "fixed_slogan" ? `- Fixed slogan to preserve: "${manifest.typography.text}"` : ""}

FIRST CHECK: If IMAGE C is an AI refusal card, blank/corrupted, or completely broken, set "isRefusalOrInvalid": true and all 5 scores to 1.
Otherwise set "isRefusalOrInvalid": false and score 1-10:
1. "identity" (35%): ${customerSmall ? "Exact species, breed, coat markings, eyes, ears from IMAGE A with ZERO sample-animal fur bleed from IMAGE B (score <= 4.5 if sample animal face/fur leaked)." : "Coherent, realistic, appealing pet identity replacing IMAGE B's sample animal cleanly."}
2. "composition" (25%): Exact layout/panels, camera lens/foreshortening/pose, exact subject count (score <= 4.0 if multi-panel collapsed or if single-scene duplicated 1 pet into multiple clones), decorative figures & key accessories/slogan preserved (score <= 4.5 if distinctive fisheye/close-up nose or pose reverted to static flat photo pose).
3. "style" (20%): Exact artistic medium, brushwork, lighting, and palette of IMAGE B (score <= 4.5 if IMAGE B is painted/illustrated and IMAGE C pasted photographic real-photo fur/faces onto a painted backdrop!).
4. "anatomy" (15%): Natural head-to-body proportions, realistic species limbs/paws/ears/beak, zero deformations.
5. "technical" (5%): Flat full-bleed 2D artwork, sharp detail, zero 3D frames, borders, rounded corners, or watermarks.

Return STRICT JSON ONLY:
{
  "isRefusalOrInvalid": boolean,
  "identity": number,
  "composition": number,
  "style": number,
  "anatomy": number,
  "technical": number,
  "correctionNote": string | null
}
If any metric < 6.5, write a concise English "correctionNote" (max 35 words) stating the exact fix. NEVER mention "IMAGE A", "IMAGE B", "IMAGE C", "Image 1", or "Image 2" inside correctionNote — always write "the customer's photo(s)" and "the design template". Otherwise set correctionNote to null.`;

  // 1. Primary: Gemini Flash Lite (ultra-fast ~1.3s, low cost)
  if (hasGemini) {
    for (const modelId of ["gemini-flash-lite-latest", "gemini-flash-latest"]) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 7500);
      try {
        const parts: any[] = [
          ...(customerSmall
            ? [
                { text: "IMAGE A — CUSTOMER PHOTO (identity ground truth):" },
                {
                  inlineData: {
                    mimeType: customerSmall.mimeType,
                    data: customerSmall.base64,
                  },
                },
              ]
            : []),
          { text: `IMAGE B — DESIGN TEMPLATE "${templateName}":` },
          {
            inlineData: {
              mimeType: tplSmall.mimeType,
              data: tplSmall.base64,
            },
          },
          { text: "IMAGE C — GENERATED PORTRAIT TO EVALUATE:" },
          {
            inlineData: {
              mimeType: genSmall.mimeType,
              data: genSmall.base64,
            },
          },
          { text: rubric },
        ];
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${modelId}:generateContent?key=${encodeURIComponent(params.geminiKey!)}`;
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
        if (!res.ok) continue;
        const json = await res.json();
        const rawText = json?.candidates?.[0]?.content?.parts
          ?.map((p: any) => p.text || "")
          .join("")
          .trim();
        if (!rawText) continue;
        const evaluated = parseUniversalQualityJson(
          rawText,
          "gemini",
          Date.now() - startMs,
        );
        if (evaluated) return evaluated;
      } catch {
        // Fallback to next model or OpenAI
      } finally {
        clearTimeout(timer);
      }
    }
  }

  // 2. Fallback: OpenAI gpt-4o-mini
  if (hasOpenAI) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8500);
    try {
      const content: any[] = [
        ...(customerSmall
          ? [
              { type: "text", text: "IMAGE A — CUSTOMER PHOTO (identity ground truth):" },
              {
                type: "image_url",
                image_url: {
                  url: `data:${customerSmall.mimeType};base64,${customerSmall.base64}`,
                  detail: "low",
                },
              },
            ]
          : []),
        { type: "text", text: `IMAGE B — DESIGN TEMPLATE "${templateName}":` },
        {
          type: "image_url",
          image_url: {
            url: `data:${tplSmall.mimeType};base64,${tplSmall.base64}`,
            detail: "auto",
          },
        },
        { type: "text", text: "IMAGE C — GENERATED PORTRAIT TO EVALUATE:" },
        {
          type: "image_url",
          image_url: {
            url: `data:${genSmall.mimeType};base64,${genSmall.base64}`,
            detail: "auto",
          },
        },
        { type: "text", text: rubric },
      ];
      const res = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${params.openaiKey}`,
        },
        signal: controller.signal,
        body: JSON.stringify({
          model: "gpt-4o-mini",
          messages: [{ role: "user", content }],
          temperature: 0.1,
          max_tokens: 280,
          response_format: { type: "json_object" },
        }),
      });
      if (res.ok) {
        const json = await res.json();
        const rawText = json?.choices?.[0]?.message?.content?.trim();
        if (rawText) {
          const evaluated = parseUniversalQualityJson(
            rawText,
            "openai",
            Date.now() - startMs,
          );
          if (evaluated) return evaluated;
        }
      }
    } catch {
      // Fail-open
    } finally {
      clearTimeout(timer);
    }
  }

  return null;
}
