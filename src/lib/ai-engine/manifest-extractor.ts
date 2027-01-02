import sharp from "sharp";
import { isDatabaseConfigured, prisma } from "@/lib/prisma";
import type { SubjectMode } from "@/lib/studio-templates";
import {
  buildManifestFromVisualSpecV3,
  manifestToVisualSpecV3,
  normalizeTemplateManifest,
  parseTemplateManifest,
  TEMPLATE_MANIFEST_SCHEMA_VERSION,
  TEMPLATE_MANIFEST_VERSION,
  type TemplateManifestV2,
} from "@/lib/ai-engine/manifest-schema";

const MANIFEST_CACHE_TTL_MS = 60 * 60 * 1000; // 1 hora
const MANIFEST_CACHE_MAX = 750;
const manifestCache = new Map<
  string,
  { value: TemplateManifestV2; expiresAt: number }
>();

export function invalidateTemplateManifestCache(templateSlug?: string): void {
  if (!templateSlug) {
    manifestCache.clear();
    return;
  }
  const clean = templateSlug.trim().toLowerCase();
  for (const key of Array.from(manifestCache.keys())) {
    if (key === clean || key.startsWith(`${clean}:`)) {
      manifestCache.delete(key);
    }
  }
}

function rememberManifest(
  cacheKey: string,
  manifest: TemplateManifestV2,
): TemplateManifestV2 {
  if (manifestCache.size >= MANIFEST_CACHE_MAX) {
    const oldest = manifestCache.keys().next().value;
    if (oldest) manifestCache.delete(oldest);
  }
  manifestCache.set(cacheKey, {
    value: manifest,
    expiresAt: Date.now() + MANIFEST_CACHE_TTL_MS,
  });
  return manifest;
}

const MANIFEST_EXTRACTION_PROMPT = `You are a lead visual architecture analyst for Apolena (a custom fine-art pet & owner portrait studio).
Inspect this design template image carefully and return STRICT JSON matching this exact TemplateManifest v2.0 contract so ANY customer pet(s) or person(s) can be rendered into THIS EXACT DESIGN with maximum fidelity:

{
  "schema_version": "2.0",
  "complexity_tier": 1 | 2 | 3,
  "composition_mode": "single_scene_adapt" | "multi_panel_repeat" | "strict_slots",
  "art_direction": {
    "style_family": "classical_oil" | "illustration_painterly" | "watercolor_gouache" | "photography_editorial" | "pop_art_graphic" | "pencil_charcoal" | "vintage_retro" | "cartoon_stylized" | "mixed_fine_art",
    "medium_description": "Concise English description of exact brushwork, grain, texture, and finish (NEVER write 'oil painting' unless genuinely oil).",
    "lighting": "Exact lighting brightness, direction, and softness.",
    "color_palette": "Exact dominant colors and tonal mood.",
    "style_unification": "full_re_render_no_photo_cutout" | "cinematic_relight"
  },
  "camera_signature": {
    "lens": "standard" | "ultra_wide_fisheye" | "macro_closeup" | "low_angle" | "overhead" | "peeking_dynamic",
    "framing": "chest_up" | "full_body" | "extreme_closeup" | "multi_panel_grid" | "narrative_scene" | "half_body",
    "perspective_description": "Exact camera lens, foreshortening/distortion (explicitly detect ultra-wide 0.5x close-up foreshortened noses like BOOP!, peeking through torn paper, stacked heads, foreground/midground depth, or distinct poses per panel), head tilt, and expression.",
    "expression_policy": "template_first" | "preserve_subject",
    "pose_transfer": "strict" | "adaptive"
  },
  "subjects": {
    "expected_slots": 1..6,
    "min_count": 1,
    "max_count": 4,
    "allows_humans": boolean,
    "species": "any",
    "slots": [
      { "id": "main_subject", "role": "primary" | "secondary" | "owner" | "companion", "position": "center_foreground / left / right / etc.", "scale": "large" | "medium" | "small", "accessories": ["exact visible accessory on this slot, or []"] }
    ]
  },
  "decorative_figures": [
    { "kind": "e.g. winged Renaissance cherubs/angels or marble statue (ONLY for fixed decorative non-pet theme figures; [] if none)", "position": "where they appear", "action_or_props": "what they hold/do e.g. lowering golden crown, pouring milk from terracotta pitcher into golden basin", "requires_modest_drapery": boolean }
  ],
  "layout": {
    "panel_count": 1..9,
    "panel_structure": "e.g. 'Single full-bleed portrait' or '2x2 4-panel photobooth collage grid with crisp white dividers' or '4-panel asymmetrical storybook collage with diagonal white divider'",
    "has_white_dividers": boolean,
    "background_description": "Exact background color(s), stripes, scenery, floor pattern, furniture, or studio backdrop."
  },
  "wardrobe_policy": {
    "is_bare_fur_default": boolean,
    "visible_items": ["List EVERY visible garment, bow, sunglasses, hat, crown, bandana, drink, or prop with colors & slot — [] if completely bare-fur"],
    "strip_customer_collars": true
  },
  "typography": {
    "mode": "none" | "fixed_slogan" | "replaceable_sample_name",
    "text": "Exact visible text e.g. 'BOOP!' or 'KISSES' or 'COOKIE', or null if none",
    "placement": "Exact style, color, and position of text, or null"
  },
  "safety_profile": "standard" | "classical_drapery" | "wholesome_bath",
  "print_output": {
    "aspect_ratio": "2:3" | "3:2",
    "full_bleed": true
  }
}

STRICT RULES:
1. SPECIES-NEUTRAL: NEVER mention the sample animal's species, breed, fur color, coat length, or eye color, nor a sample portrait owner's hair/skin/gender.
2. DECORATIVE FIGURES vs EDITABLE SLOTS: Do NOT count decorative background Renaissance cherubs/angels/statues in "subjects.slots" — place them in "decorative_figures" (and set "safety_profile": "classical_drapery" + "requires_modest_drapery": true if classical cherubs/angels appear without full clothing).
3. MULTI-PANEL COLLAGES: If the image has 2+ distinct panels separated by white dividers, set "composition_mode": "multi_panel_repeat", exact "panel_count", and "has_white_dividers": true.
4. STYLE UNIFICATION: Use "cinematic_relight" ONLY for photographic/editorial-photo templates; use "full_re_render_no_photo_cutout" for ALL painted, illustrated, watercolor, oil, pop-art, cartoon, and drawn templates.
5. Return STRICT VALID JSON ONLY.`;

async function downscaleForManifestVision(
  buffer: Buffer,
  mimeType: string,
): Promise<{ base64: string; mimeType: string }> {
  try {
    const resized = await sharp(buffer)
      .rotate()
      .resize({
        width: 768,
        height: 768,
        fit: "inside",
        withoutEnlargement: true,
      })
      .jpeg({ quality: 82 })
      .toBuffer();
    return {
      base64: resized.toString("base64"),
      mimeType: "image/jpeg",
    };
  } catch {
    return {
      base64: buffer.toString("base64"),
      mimeType,
    };
  }
}

function coerceExtractedManifest(raw: unknown): TemplateManifestV2 | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, any>;
  const safeSlots =
    Array.isArray(obj.subjects?.slots) && obj.subjects.slots.length > 0
      ? obj.subjects.slots.slice(0, 6).map((s: any, idx: number) => ({
          id: String(s?.id || (idx === 0 ? "main_subject" : `slot_${idx + 1}`)).slice(0, 60),
          role: ["primary", "secondary", "owner", "companion"].includes(s?.role)
            ? s.role
            : idx === 0
              ? "primary"
              : "secondary",
          position: String(s?.position || "center").slice(0, 80),
          scale: ["large", "medium", "small"].includes(s?.scale)
            ? s.scale
            : idx === 0
              ? "large"
              : "medium",
          accessories: Array.isArray(s?.accessories)
            ? s.accessories
                .filter((a: unknown): a is string => typeof a === "string" && a.trim().length > 0)
                .slice(0, 8)
            : [],
        }))
      : [
          {
            id: "main_subject",
            role: "primary" as const,
            position: "center",
            scale: "large" as const,
            accessories: [],
          },
        ];

  const candidate = {
    schema_version: TEMPLATE_MANIFEST_SCHEMA_VERSION,
    complexity_tier: [1, 2, 3].includes(Number(obj.complexity_tier))
      ? (Number(obj.complexity_tier) as 1 | 2 | 3)
      : 1,
    composition_mode: [
      "single_scene_adapt",
      "multi_panel_repeat",
      "strict_slots",
    ].includes(obj.composition_mode)
      ? obj.composition_mode
      : "single_scene_adapt",
    art_direction: {
      style_family: [
        "classical_oil",
        "illustration_painterly",
        "watercolor_gouache",
        "photography_editorial",
        "pop_art_graphic",
        "pencil_charcoal",
        "vintage_retro",
        "cartoon_stylized",
        "mixed_fine_art",
      ].includes(obj.art_direction?.style_family)
        ? obj.art_direction.style_family
        : "illustration_painterly",
      medium_description: String(
        obj.art_direction?.medium_description ||
          "Mirror the exact artistic medium and brushwork of the design template.",
      ).slice(0, 260),
      lighting: String(
        obj.art_direction?.lighting || "Match the exact ambient lighting of the template.",
      ).slice(0, 180),
      color_palette: String(
        obj.art_direction?.color_palette || "Match the exact color palette of the template.",
      ).slice(0, 180),
      style_unification:
        obj.art_direction?.style_unification === "cinematic_relight"
          ? "cinematic_relight"
          : "full_re_render_no_photo_cutout",
    },
    camera_signature: {
      lens: [
        "standard",
        "ultra_wide_fisheye",
        "macro_closeup",
        "low_angle",
        "overhead",
        "peeking_dynamic",
      ].includes(obj.camera_signature?.lens)
        ? obj.camera_signature.lens
        : "standard",
      framing: [
        "chest_up",
        "full_body",
        "extreme_closeup",
        "multi_panel_grid",
        "narrative_scene",
        "half_body",
      ].includes(obj.camera_signature?.framing)
        ? obj.camera_signature.framing
        : "chest_up",
      perspective_description: String(
        obj.camera_signature?.perspective_description ||
          "Match the exact camera lens, framing, and pose of the design template.",
      ).slice(0, 280),
      expression_policy:
        obj.camera_signature?.expression_policy === "preserve_subject"
          ? "preserve_subject"
          : "template_first",
      pose_transfer:
        obj.camera_signature?.pose_transfer === "strict" ? "strict" : "adaptive",
    },
    subjects: {
      expected_slots: Math.max(
        1,
        Math.min(6, Math.floor(Number(obj.subjects?.expected_slots || safeSlots.length))),
      ),
      min_count: Math.max(1, Math.min(6, Math.floor(Number(obj.subjects?.min_count || 1)))),
      max_count: Math.max(1, Math.min(6, Math.floor(Number(obj.subjects?.max_count || 4)))),
      allows_humans: Boolean(obj.subjects?.allows_humans),
      species: "any" as const,
      slots: safeSlots,
    },
    decorative_figures: Array.isArray(obj.decorative_figures)
      ? obj.decorative_figures
          .filter((d: any) => d && typeof d.kind === "string" && d.kind.trim().length > 0)
          .slice(0, 6)
          .map((d: any) => ({
            kind: String(d.kind).trim().slice(0, 80),
            position: String(d.position || "background").trim().slice(0, 80),
            action_or_props: String(d.action_or_props || "decorative theme element")
              .trim()
              .slice(0, 160),
            requires_modest_drapery: Boolean(d.requires_modest_drapery),
          }))
      : [],
    layout: {
      panel_count: Math.max(
        1,
        Math.min(9, Math.floor(Number(obj.layout?.panel_count || 1))),
      ),
      panel_structure: String(
        obj.layout?.panel_structure || "Single full-bleed portrait",
      ).slice(0, 180),
      has_white_dividers: Boolean(obj.layout?.has_white_dividers),
      background_description: String(
        obj.layout?.background_description || "Match the exact background of the template.",
      ).slice(0, 260),
    },
    wardrobe_policy: {
      is_bare_fur_default: Boolean(obj.wardrobe_policy?.is_bare_fur_default),
      visible_items: Array.isArray(obj.wardrobe_policy?.visible_items)
        ? obj.wardrobe_policy.visible_items
            .filter((i: unknown): i is string => typeof i === "string" && i.trim().length > 1)
            .slice(0, 10)
            .map((i: string) => i.trim().slice(0, 180))
        : [],
      strip_customer_collars: obj.wardrobe_policy?.strip_customer_collars !== false,
    },
    typography: {
      mode: ["none", "fixed_slogan", "replaceable_sample_name"].includes(
        obj.typography?.mode,
      )
        ? obj.typography.mode
        : "none",
      text:
        typeof obj.typography?.text === "string" && obj.typography.text.trim()
          ? obj.typography.text.trim().slice(0, 80)
          : null,
      placement:
        typeof obj.typography?.placement === "string" &&
        obj.typography.placement.trim()
          ? obj.typography.placement.trim().slice(0, 160)
          : null,
    },
    safety_profile: [
      "standard",
      "classical_drapery",
      "wholesome_bath",
    ].includes(obj.safety_profile)
      ? obj.safety_profile
      : "standard",
    print_output: {
      aspect_ratio: ["2:3", "3:2", "4:5", "1:1"].includes(
        obj.print_output?.aspect_ratio,
      )
        ? obj.print_output.aspect_ratio
        : "2:3",
      full_bleed: obj.print_output?.full_bleed !== false,
    },
  };

  const validated = parseTemplateManifest(candidate);
  return validated ? normalizeTemplateManifest(validated) : null;
}

/**
 * Extrae el `TemplateManifestV2` directamente desde los píxeles de una plantilla
 * usando OpenAI Vision (`gpt-4o-mini`) con respaldo automático en Gemini Flash Lite.
 */
export async function extractTemplateManifestFromImage(params: {
  imageBuffer: Buffer;
  mimeType: string;
  openaiKey?: string;
  geminiKey?: string;
}): Promise<TemplateManifestV2 | null> {
  const { imageBuffer, mimeType, openaiKey = "", geminiKey = "" } = params;
  const hasOpenAI = Boolean(openaiKey && !openaiKey.includes("your_"));
  const hasGemini = Boolean(geminiKey && !geminiKey.includes("your_"));
  if (!hasOpenAI && !hasGemini) return null;

  const prepared = await downscaleForManifestVision(imageBuffer, mimeType);

  if (hasOpenAI) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 14000);
    try {
      const res = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${openaiKey}`,
        },
        signal: controller.signal,
        body: JSON.stringify({
          model: "gpt-4o-mini",
          temperature: 0.1,
          max_tokens: 720,
          response_format: { type: "json_object" },
          messages: [
            {
              role: "user",
              content: [
                { type: "text", text: MANIFEST_EXTRACTION_PROMPT },
                {
                  type: "image_url",
                  image_url: {
                    url: `data:${prepared.mimeType};base64,${prepared.base64}`,
                    detail: "auto",
                  },
                },
              ],
            },
          ],
        }),
      });
      if (res.ok) {
        const json = await res.json();
        const rawText = json?.choices?.[0]?.message?.content?.trim();
        if (rawText) {
          const manifest = coerceExtractedManifest(JSON.parse(rawText));
          if (manifest) return manifest;
        }
      }
    } catch {
      // Fallback to Gemini
    } finally {
      clearTimeout(timer);
    }
  }

  if (hasGemini) {
    for (const modelId of ["gemini-flash-lite-latest", "gemini-flash-latest"]) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 14000);
      try {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${modelId}:generateContent?key=${encodeURIComponent(geminiKey)}`;
        const res = await fetch(url, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            contents: [
              {
                role: "user",
                parts: [
                  { text: MANIFEST_EXTRACTION_PROMPT },
                  {
                    inlineData: {
                      mimeType: prepared.mimeType,
                      data: prepared.base64,
                    },
                  },
                ],
              },
            ],
            generationConfig: {
              temperature: 0.1,
              maxOutputTokens: 820,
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
        const cleaned = rawText
          .replace(/^```json\s*/i, "")
          .replace(/^```\s*/i, "")
          .replace(/\s*```$/i, "")
          .trim();
        const manifest = coerceExtractedManifest(JSON.parse(cleaned));
        if (manifest) return manifest;
      } catch {
        // Next Gemini model
      } finally {
        clearTimeout(timer);
      }
    }
  }

  return null;
}

export async function persistTemplateManifest(
  slug: string,
  manifest: TemplateManifestV2,
): Promise<void> {
  const cleanSlug = slug.trim().toLowerCase();
  if (!cleanSlug || !isDatabaseConfigured()) return;
  const manifestJson = JSON.stringify(manifest);
  const specV3 = manifestToVisualSpecV3(manifest);
  await prisma.$executeRaw`
    UPDATE "character_templates"
    SET "template_manifest" = ${manifestJson}::jsonb,
        "manifest_version" = ${TEMPLATE_MANIFEST_VERSION},
        "style_blueprint" = ${specV3},
        "updated_at" = NOW()
    WHERE "slug" = ${cleanSlug}
  `;
}

/**
 * Resuelve el `TemplateManifestV2` en 0 ms (caché / columna JSONB) o lo extrae y persiste
 * automáticamente si aún no está hidratado a `manifest_version >= 2`.
 * Fallback garantizado a `buildManifestFromVisualSpecV3` (nunca bloquea una generación).
 */
export async function resolveOrExtractTemplateManifest(params: {
  templateSlug: string;
  templateName: string;
  existingManifest?: unknown;
  existingManifestVersion?: number;
  existingStyleBlueprint?: string | null;
  existingPrompt?: string | null;
  subjectMode?: SubjectMode;
  petSlots?: 1 | 2;
  imageBuffer?: Buffer | null;
  mimeType?: string;
  isCustomReference?: boolean;
  openaiKey?: string;
  geminiKey?: string;
}): Promise<TemplateManifestV2> {
  const slug = String(params.templateSlug || "").trim().toLowerCase();
  const cacheKey = params.isCustomReference
    ? `custom:${params.imageBuffer?.length || 0}:${params.imageBuffer?.subarray(0, 32).toString("hex") || "none"}`
    : slug;

  // 1. Hot in-memory cache (0 ms)
  if (cacheKey) {
    const cached = manifestCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.value;
    }
  }

  // 2. Existing validated v2 manifest passed on character object (0 ms)
  if (!params.isCustomReference && (params.existingManifestVersion ?? 0) >= TEMPLATE_MANIFEST_VERSION) {
    const parsedExisting = parseTemplateManifest(params.existingManifest);
    if (parsedExisting) {
      return rememberManifest(cacheKey, parsedExisting);
    }
  }

  // 3. Read directly from PostgreSQL in case caller had a stale cached template object
  if (!params.isCustomReference && slug && isDatabaseConfigured()) {
    try {
      const rows = await prisma.$queryRaw<
        Array<{ template_manifest: unknown; manifest_version: number | null }>
      >`
        SELECT "template_manifest", "manifest_version"
        FROM "character_templates"
        WHERE "slug" = ${slug}
        LIMIT 1
      `;
      const row = rows[0];
      if (row && Number(row.manifest_version || 0) >= TEMPLATE_MANIFEST_VERSION) {
        const parsedDb = parseTemplateManifest(row.template_manifest);
        if (parsedDb) {
          return rememberManifest(cacheKey, parsedDb);
        }
      }
    } catch {
      // Fall through cleanly
    }
  }

  // 4. Instant structural bridge from [VISUAL_SPEC_V3] (0 ms) + background Vision extraction to upgrade DB!
  const bridged = buildManifestFromVisualSpecV3({
    name: params.templateName,
    styleBlueprint: params.existingStyleBlueprint,
    prompt: params.existingPrompt,
    subjectMode: params.subjectMode,
    petSlots: params.petSlots,
  });

  if (params.imageBuffer && (params.openaiKey || params.geminiKey)) {
    // For custom references (no prior spec) extract live; for catalog templates already having [VISUAL_SPEC_V3],
    // use live extraction only if no structured spec exists, otherwise upgrade in background without adding latency.
    const hasExistingSpec = Boolean(
      params.existingStyleBlueprint &&
        params.existingStyleBlueprint.includes("[VISUAL_SPEC_V3]"),
    );

    if (params.isCustomReference || !hasExistingSpec) {
      const extracted = await extractTemplateManifestFromImage({
        imageBuffer: params.imageBuffer,
        mimeType: params.mimeType || "image/jpeg",
        openaiKey: params.openaiKey,
        geminiKey: params.geminiKey,
      }).catch(() => null);
      if (extracted) {
        if (!params.isCustomReference && slug) {
          void persistTemplateManifest(slug, extracted).catch(() => {});
        }
        return rememberManifest(cacheKey, extracted);
      }
    } else if (slug) {
      // Fire-and-forget upgrade in background so the next generation uses the rich native v2 JSON manifest
      void extractTemplateManifestFromImage({
        imageBuffer: params.imageBuffer,
        mimeType: params.mimeType || "image/jpeg",
        openaiKey: params.openaiKey,
        geminiKey: params.geminiKey,
      })
        .then((extracted) => {
          if (extracted) {
            rememberManifest(cacheKey, extracted);
            return persistTemplateManifest(slug, extracted);
          }
        })
        .catch(() => {});
    }
  }

  return rememberManifest(cacheKey, bridged);
}
