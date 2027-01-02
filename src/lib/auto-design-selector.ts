import { FAMOUS_CHARACTERS, type FamousCharacter } from "@/data/characters";
import { isDatabaseConfigured, prisma } from "@/lib/prisma";
import { resolveIntegrationCredential } from "@/lib/integrations-service";
import {
  resolveTemplateMeta,
  type AudienceCategoryId,
  type SubjectMode,
} from "@/lib/studio-templates";
import { isPencilPortraitTemplate } from "@/lib/pencil-portrait";

export type AutoAudienceKey =
  | "dogs"
  | "cats"
  | "multi_pets"
  | "man_pet"
  | "woman_pet"
  | "couple_pet"
  | "other_pets";

export type DetectedVibe =
  | "elegant"
  | "playful"
  | "heroic"
  | "cozy"
  | "cultural"
  | "classic";

export interface RawPhotoDetection {
  petCount: number;
  species: "dog" | "cat" | "both" | "other" | "none";
  humanCount: number;
  humanComposition: "none" | "man" | "woman" | "couple" | "group";
  vibe?: DetectedVibe;
}

export interface PhotoAudienceAnalysis extends RawPhotoDetection {
  primaryAudience: AutoAudienceKey;
  fallbackAudiences: AudienceCategoryId[];
  detectedSpeciesForJob: "dog" | "cat" | "both" | "other";
  detectedSummary: string;
}

export interface AutoDesignCandidate {
  id: string;
  name: string;
  category: string;
  subjectMode: SubjectMode;
  audienceTags: AudienceCategoryId[];
  isFeatured: boolean;
  position: number;
  promptHint?: string;
}

export interface AutoDesignSelectionResult {
  templateId: string;
  templateName: string;
  species: "dog" | "cat" | "both" | "other";
  analysis: PhotoAudienceAnalysis;
  usedVisionModel: boolean;
}

const VISION_TIMEOUT_MS = 5500;
const AUTO_VISION_MODELS = ["gemini-2.5-flash", "gemini-flash-lite-latest"];

/**
 * Convierte una detección estructurada (mascotas + personas) en la audiencia
 * principal y audiencias de respaldo compatibles con `portrait_categories`.
 */
export function deriveAudienceFromDetection(
  raw: RawPhotoDetection,
): PhotoAudienceAnalysis {
  const petCount = Math.max(0, Math.floor(Number(raw.petCount) || 0));
  const humanCount = Math.max(0, Math.floor(Number(raw.humanCount) || 0));
  const species =
    raw.species === "dog" ||
    raw.species === "cat" ||
    raw.species === "both" ||
    raw.species === "other" ||
    raw.species === "none"
      ? raw.species
      : "dog";
  const humanComposition =
    raw.humanComposition === "man" ||
    raw.humanComposition === "woman" ||
    raw.humanComposition === "couple" ||
    raw.humanComposition === "group" ||
    raw.humanComposition === "none"
      ? raw.humanComposition
      : "none";

  const speciesTag: AutoAudienceKey =
    species === "cat"
      ? "cats"
      : species === "other"
        ? "other_pets"
        : "dogs";

  const detectedSpeciesForJob: "dog" | "cat" | "both" | "other" =
    species === "none" ? "dog" : species;

  let primaryAudience: AutoAudienceKey;
  let fallbackAudiences: AudienceCategoryId[];
  let detectedSummary: string;

  if (
    humanCount >= 2 ||
    humanComposition === "couple" ||
    humanComposition === "group"
  ) {
    primaryAudience = "couple_pet";
    fallbackAudiences = ["owner_pet", "woman_pet", "man_pet", speciesTag];
    detectedSummary =
      petCount > 0 ? "Pareja con mascota" : "Pareja / personas";
  } else if (humanCount === 1 || humanComposition === "man" || humanComposition === "woman") {
    if (humanComposition === "man") {
      primaryAudience = "man_pet";
      fallbackAudiences = ["owner_pet", "couple_pet", speciesTag];
      detectedSummary = petCount > 0 ? "Hombre con mascota" : "Retrato masculino";
    } else {
      primaryAudience = "woman_pet";
      fallbackAudiences = ["owner_pet", "couple_pet", speciesTag];
      detectedSummary = petCount > 0 ? "Mujer con mascota" : "Retrato femenino";
    }
  } else if (petCount >= 2 || species === "both") {
    primaryAudience = "multi_pets";
    fallbackAudiences = ["duo_pets", speciesTag, "dogs", "cats"];
    detectedSummary = `${Math.max(2, petCount)} mascotas`;
  } else if (species === "cat") {
    primaryAudience = "cats";
    fallbackAudiences = ["dogs"];
    detectedSummary = "Gato";
  } else if (species === "other") {
    primaryAudience = "other_pets";
    fallbackAudiences = ["dogs", "cats"];
    detectedSummary = "Otra mascota";
  } else {
    primaryAudience = "dogs";
    fallbackAudiences = ["cats"];
    detectedSummary = "Perro";
  }

  return {
    petCount,
    species,
    humanCount,
    humanComposition,
    vibe: raw.vibe,
    primaryAudience,
    fallbackAudiences,
    detectedSpeciesForJob,
    detectedSummary,
  };
}

function matchesVibeHint(
  candidate: AutoDesignCandidate,
  vibe?: DetectedVibe,
): boolean {
  if (!vibe) return false;
  const hay =
    `${candidate.id} ${candidate.name} ${candidate.category} ${candidate.promptHint || ""}`.toLowerCase();
  switch (vibe) {
    case "cultural":
      return /inca|andino|peru|cusco|chullo|poncho|tradici|cultura/.test(hay);
    case "elegant":
      return /rey|reina|royal|duque|noble|traje|suit|gala|arist|princ|realeza/.test(
        hay,
      );
    case "heroic":
      return /super|hero|galac|star|jedi|polic|capitan|guerrer|viking|caballer|astronaut/.test(
        hay,
      );
    case "playful":
      return /chef|cocin|navidad|papa-noel|santa|surf|futbol|deport|fiesta|pop|divert/.test(
        hay,
      );
    case "cozy":
      return /bano|bath|navidad|hogar|sof|cafe|invierno|acogedor/.test(hay);
    case "classic":
      return /oleo|oil|renac|clasic|museo|fine|pintura/.test(hay);
    default:
      return false;
  }
}

/**
 * Puntúa y selecciona el diseño más compatible y atractivo para la audiencia
 * detectada en las fotos subidas. Función 100% pura y testeable.
 */
export function pickBestAutoDesign(params: {
  candidates: AutoDesignCandidate[];
  analysis: PhotoAudienceAnalysis;
  excludeTemplateIds?: string[];
  fallbackTemplateId?: string | null;
  pickIndex?: number;
}): AutoDesignCandidate | null {
  const {
    candidates,
    analysis,
    excludeTemplateIds = [],
    fallbackTemplateId = null,
    pickIndex,
  } = params;

  if (candidates.length === 0) return null;

  const excludedSet = new Set(
    excludeTemplateIds.map((id) => id.trim().toLowerCase()).filter(Boolean),
  );
  const hasHumans =
    analysis.humanCount > 0 ||
    analysis.primaryAudience === "man_pet" ||
    analysis.primaryAudience === "woman_pet" ||
    analysis.primaryAudience === "couple_pet";
  const isMultiPet =
    analysis.petCount >= 2 || analysis.primaryAudience === "multi_pets";

  const scored = candidates.map((candidate) => {
    const normalizedTags = new Set(
      candidate.audienceTags.map((t) => String(t).trim().toLowerCase()),
    );
    let score = 0;

    const hasPrimaryTag = normalizedTags.has(analysis.primaryAudience);
    const isBroadUniversal =
      candidate.subjectMode === "adaptive" || normalizedTags.size >= 6;

    if (hasPrimaryTag) {
      // Premiar más a los diseños especializados para la audiencia exacta que a los genéricos
      score += isBroadUniversal ? 72 : 105;
    } else {
      const fallbackIdx = analysis.fallbackAudiences.findIndex((fb) =>
        normalizedTags.has(String(fb).toLowerCase()),
      );
      if (fallbackIdx >= 0) {
        score += Math.max(20, 52 - fallbackIdx * 10);
      }
    }

    // Afinidad / penalización por `subjectMode`
    if (hasHumans) {
      if (
        (analysis.primaryAudience === "couple_pet" &&
          candidate.subjectMode === "couple_pet") ||
        ((analysis.primaryAudience === "man_pet" ||
          analysis.primaryAudience === "woman_pet") &&
          candidate.subjectMode === "owner_pet")
      ) {
        score += 30;
      } else if (candidate.subjectMode === "adaptive") {
        score += 18;
      } else if (
        candidate.subjectMode === "single_pet" ||
        candidate.subjectMode === "duo_pets"
      ) {
        score -= 65;
      }
    } else if (isMultiPet) {
      if (
        candidate.subjectMode === "duo_pets" ||
        candidate.subjectMode === "multi_pets"
      ) {
        score += 32;
      } else if (candidate.subjectMode === "adaptive") {
        score += 14;
      } else if (
        candidate.subjectMode === "owner_pet" ||
        candidate.subjectMode === "couple_pet"
      ) {
        score -= 45;
      }
    } else {
      // 1 sola mascota (perro, gato u otra)
      if (candidate.subjectMode === "single_pet") {
        score += 22;
      } else if (candidate.subjectMode === "adaptive") {
        score += 12;
      } else if (
        candidate.subjectMode === "duo_pets" ||
        candidate.subjectMode === "owner_pet" ||
        candidate.subjectMode === "couple_pet"
      ) {
        score -= 55;
      }
    }

    // Popularidad y curaduría del Dashboard
    if (candidate.isFeatured) {
      score += 24;
    }

    // Ligero orden de catálogo (primeras posiciones del Dashboard tienen prioridad editorial)
    score += Math.max(0, 10 - candidate.position * 0.25);

    // Coincidencia de estilo/atmósfera
    if (matchesVibeHint(candidate, analysis.vibe)) {
      score += 10;
    }

    // En la Home priorizamos retratos con escena/vestuario de mayor efecto "wow"
    // frente al grafito puro cuando haya otros candidatos igualmente compatibles
    if (isPencilPortraitTemplate(candidate.id)) {
      score -= 14;
    }

    // Evitar repetir diseños recién generados en la misma sesión
    if (excludedSet.has(candidate.id.trim().toLowerCase())) {
      score -= 120;
    }

    return { candidate, score };
  });

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.candidate.position - b.candidate.position;
  });

  const topScore = scored[0]?.score ?? -999;

  // Si ningún candidato tuvo un puntaje razonable, usar el fallback solicitado si existe
  if (topScore < 10 && fallbackTemplateId) {
    const fallbackMatch = candidates.find(
      (c) => c.id.toLowerCase() === fallbackTemplateId.trim().toLowerCase(),
    );
    if (fallbackMatch) return fallbackMatch;
  }

  // Tomar los mejores candidatos cercanos al puntaje líder (hasta 3) para dar variedad natural
  const topPool = scored
    .filter((entry) => entry.score >= topScore - 8)
    .slice(0, 3);

  if (topPool.length === 1) {
    return topPool[0].candidate;
  }

  const chosenIdx =
    typeof pickIndex === "number" && Number.isFinite(pickIndex)
      ? Math.abs(Math.floor(pickIndex)) % topPool.length
      : Math.floor(Math.random() * topPool.length);

  return topPool[chosenIdx].candidate;
}

async function resolveInlinePhotoPart(
  source: string,
): Promise<{ mimeType: string; data: string } | null> {
  const trimmed = source.trim();
  if (!trimmed) return null;

  if (trimmed.startsWith("data:image/")) {
    const commaIdx = trimmed.indexOf(",");
    if (commaIdx < 0) return null;
    const header = trimmed.slice(0, commaIdx);
    const data = trimmed.slice(commaIdx + 1);
    const mimeMatch = header.match(/data:(image\/[a-zA-Z0-9.+-]+);/);
    return {
      mimeType: mimeMatch?.[1] || "image/jpeg",
      data,
    };
  }

  if (trimmed.startsWith("https://") || trimmed.startsWith("http://")) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 3500);
      const res = await fetch(trimmed, { signal: controller.signal });
      clearTimeout(timeout);
      if (!res.ok) return null;
      const mimeType = res.headers.get("content-type")?.split(";")[0] || "image/jpeg";
      const buf = Buffer.from(await res.arrayBuffer());
      return { mimeType, data: buf.toString("base64") };
    } catch {
      return null;
    }
  }

  return null;
}

/**
 * Analiza las 1..4 fotos subidas con OpenAI Vision (primario) + Gemini Vision (respaldo)
 * para clasificar quién aparece (perro, gato, varias mascotas, hombre/mujer/pareja + mascota).
 */
export async function analyzePhotosForAutoDesign(
  photoSources: string[],
): Promise<{ analysis: PhotoAudienceAnalysis; usedVisionModel: boolean }> {
  const fallbackAnalysis = deriveAudienceFromDetection({
    petCount: Math.max(1, photoSources.length >= 2 ? 2 : 1),
    species: "dog",
    humanCount: 0,
    humanComposition: "none",
  });

  try {
    const [openaiCred, geminiCred] = await Promise.all([
      resolveIntegrationCredential("openai").catch(() => null),
      resolveIntegrationCredential("gemini").catch(() => null),
    ]);
    const openaiKey = (
      openaiCred?.apiKey?.trim() ||
      process.env.OPENAI_API_KEY?.trim() ||
      ""
    ).trim();
    const geminiKey = (
      geminiCred?.apiKey?.trim() ||
      process.env.GEMINI_API_KEY?.trim() ||
      ""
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
      return { analysis: fallbackAnalysis, usedVisionModel: false };
    }

    const parts = (
      await Promise.all(photoSources.slice(0, 4).map(resolveInlinePhotoPart))
    ).filter((p): p is { mimeType: string; data: string } => Boolean(p));

    if (parts.length === 0) {
      return { analysis: fallbackAnalysis, usedVisionModel: false };
    }

    const promptText = `Analyze these ${parts.length} customer photo(s) as a single portrait request for a custom pet/owner portrait store.
Count DISTINCT subjects across all photos (if the same dog appears in 2 photos from different angles, petCount is 1; if 2 different pets appear, petCount is 2).
Return ONLY valid JSON with these exact keys:
{
  "petCount": integer (0, 1, 2, 3...),
  "species": "dog" | "cat" | "both" | "other" | "none",
  "humanCount": integer (0, 1, 2...),
  "humanComposition": "none" | "man" | "woman" | "couple" | "group",
  "vibe": "elegant" | "playful" | "heroic" | "cozy" | "cultural" | "classic"
}
Rules:
- If a man is visible (with or without a pet): humanCount >= 1, humanComposition = "man".
- If a woman is visible (with or without a pet): humanCount >= 1, humanComposition = "woman".
- If a couple (2 people) is visible: humanCount = 2, humanComposition = "couple".
- If both a dog and a cat appear: species = "both", petCount >= 2.
- If a rabbit, bird, hamster, horse, guinea pig, etc. appears: species = "other".
- Keep it concise and accurate.`;

    const parseDetectionJson = (rawText: string) => {
      const cleanedJson = rawText
        .replace(/^```json\s*/i, "")
        .replace(/^```\s*/i, "")
        .replace(/\s*```$/i, "")
        .trim();
      const parsed = JSON.parse(cleanedJson) as Partial<RawPhotoDetection>;
      return deriveAudienceFromDetection({
        petCount: Number(parsed.petCount ?? 1),
        species: (parsed.species as RawPhotoDetection["species"]) || "dog",
        humanCount: Number(parsed.humanCount ?? 0),
        humanComposition:
          (parsed.humanComposition as RawPhotoDetection["humanComposition"]) ||
          "none",
        vibe: parsed.vibe,
      });
    };

    // 1. Primario: Gemini Flash Lite (unificado con el saldo de Gemini, thinkingBudget: 0)
    if (hasGemini) {
      for (const model of AUTO_VISION_MODELS) {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), VISION_TIMEOUT_MS);
        try {
          const res = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(geminiKey)}`,
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              signal: controller.signal,
              body: JSON.stringify({
                contents: [
                  {
                    parts: [
                      { text: promptText },
                      ...parts.map((p) => ({
                        inlineData: { mimeType: p.mimeType, data: p.data },
                      })),
                    ],
                  },
                ],
                generationConfig: {
                  temperature: 0.1,
                  maxOutputTokens: 180,
                  responseMimeType: "application/json",
                  thinkingConfig: { thinkingBudget: 0 },
                },
              }),
            },
          );
          clearTimeout(timeout);

          if (!res.ok) continue;
          const json = await res.json();
          const rawText =
            json?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || "";
          if (!rawText) continue;

          return {
            analysis: parseDetectionJson(rawText),
            usedVisionModel: true,
          };
        } catch {
          clearTimeout(timeout);
        }
      }
    }

    // 2. Respaldo automático de emergencia: OpenAI gpt-4o-mini Vision
    if (hasOpenAI) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), VISION_TIMEOUT_MS);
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
            messages: [
              {
                role: "user",
                content: [
                  { type: "text", text: promptText },
                  ...parts.map((p) => ({
                    type: "image_url",
                    image_url: {
                      url: `data:${p.mimeType};base64,${p.data}`,
                      detail: "low",
                    },
                  })),
                ],
              },
            ],
            temperature: 0.1,
            max_tokens: 180,
            response_format: { type: "json_object" },
          }),
        });
        clearTimeout(timeout);

        if (res.ok) {
          const json = await res.json();
          const rawText = json?.choices?.[0]?.message?.content?.trim() || "";
          if (rawText) {
            return {
              analysis: parseDetectionJson(rawText),
              usedVisionModel: true,
            };
          }
        }
      } catch {
        clearTimeout(timeout);
      }
    }
  } catch (err) {
    console.warn("[auto-design-selector] Falling back after vision error:", err);
  }

  return { analysis: fallbackAnalysis, usedVisionModel: false };
}

async function loadActiveAutoDesignCandidates(): Promise<AutoDesignCandidate[]> {
  if (isDatabaseConfigured()) {
    try {
      const rows = await prisma.characterTemplate.findMany({
        where: { is_available: true },
        orderBy: [{ is_featured: "desc" }, { position: "asc" }],
        select: {
          slug: true,
          name: true,
          category: true,
          description: true,
          prompt: true,
          style_blueprint: true,
          subject_mode: true,
          audience_tags: true,
          is_featured: true,
          position: true,
        },
      });

      const candidates: AutoDesignCandidate[] = [];
      for (const row of rows) {
        const charLike: Partial<FamousCharacter> & { id: string } = {
          id: row.slug,
          name: row.name,
          category: row.category || "Realeza",
          description: row.description || "",
          prompt: row.prompt || "",
          styleBlueprint: row.style_blueprint || undefined,
          subjectMode: row.subject_mode as SubjectMode | undefined,
          audienceTags:
            Array.isArray(row.audience_tags) && row.audience_tags.length > 0
              ? (row.audience_tags as AudienceCategoryId[])
              : undefined,
          isFeatured: row.is_featured,
        };
        const meta = resolveTemplateMeta(charLike);
        if (meta.status === "draft") continue;

        candidates.push({
          id: row.slug,
          name: row.name,
          category: row.category || "Realeza",
          subjectMode: meta.subjectMode,
          audienceTags: meta.audienceTags,
          isFeatured: Boolean(row.is_featured || meta.isFeatured),
          position: row.position ?? 999,
          promptHint: (
            row.style_blueprint ||
            row.description ||
            row.prompt ||
            ""
          ).slice(0, 180),
        });
      }

      if (candidates.length > 0) {
        return candidates;
      }
    } catch (err) {
      console.warn(
        "[auto-design-selector] Failed loading DB templates, using fallback list:",
        err,
      );
    }
  }

  return FAMOUS_CHARACTERS.map((ch, idx) => {
    const meta = resolveTemplateMeta(ch);
    return {
      id: ch.id,
      name: ch.name,
      category: ch.category || "Realeza",
      subjectMode: meta.subjectMode,
      audienceTags: meta.audienceTags,
      isFeatured: Boolean(ch.isFeatured || meta.isFeatured),
      position: idx,
      promptHint: (ch.styleBlueprint || ch.description || ch.prompt || "").slice(
        0,
        180,
      ),
    };
  });
}

/**
 * Pipeline completo de selección automática inteligente para el Hero de la Home (`characterId: "auto"`):
 * 1) Analiza las 1..4 fotos en paralelo con la carga del catálogo activo de BD.
 * 2) Elige el diseño más compatible y atractivo (evitando repetir los recientes de la sesión).
 * 3) Nunca bloquea: siempre garantiza un diseño válido.
 */
export async function resolveAutoDesignForPhotos(params: {
  photos: string[];
  excludeTemplateIds?: string[];
  fallbackTemplateId?: string | null;
}): Promise<AutoDesignSelectionResult> {
  const [visionResult, candidates] = await Promise.all([
    analyzePhotosForAutoDesign(params.photos),
    loadActiveAutoDesignCandidates(),
  ]);

  const picked = pickBestAutoDesign({
    candidates,
    analysis: visionResult.analysis,
    excludeTemplateIds: params.excludeTemplateIds,
    fallbackTemplateId: params.fallbackTemplateId,
  });

  if (picked) {
    return {
      templateId: picked.id,
      templateName: picked.name,
      species: visionResult.analysis.detectedSpeciesForJob,
      analysis: visionResult.analysis,
      usedVisionModel: visionResult.usedVisionModel,
    };
  }

  const fallback =
    FAMOUS_CHARACTERS.find((c) => c.id === params.fallbackTemplateId) ||
    FAMOUS_CHARACTERS[0];

  return {
    templateId: fallback.id,
    templateName: fallback.name,
    species: visionResult.analysis.detectedSpeciesForJob,
    analysis: visionResult.analysis,
    usedVisionModel: visionResult.usedVisionModel,
  };
}
