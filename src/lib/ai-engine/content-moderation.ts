import { createHash } from "crypto";
import sharp from "sharp";
import { resolveIntegrationCredential } from "@/lib/integrations-service";

export type ModerationCategory =
  | "safe"
  | "sexual_explicit"
  | "minor_safety"
  | "gore_violence"
  | "animal_cruelty"
  | "hate_illegal";

export interface ContentModerationResult {
  allowed: boolean;
  category: ModerationCategory;
  reasonEs: string;
  providerUsed: "text_guard" | "gemini" | "openai_moderation" | "fallback";
  cached?: boolean;
}

const DEFAULT_BLOCK_MESSAGE_ES =
  "Esta imagen o texto contiene contenido no permitido por nuestras políticas de seguridad. Por favor sube una fotografía apropiada de tu mascota.";

const MODERATION_CACHE_TTL_MS = 30 * 60 * 1000;
const MODERATION_CACHE_MAX = 300;
const moderationCache = new Map<
  string,
  { value: ContentModerationResult; expiresAt: number }
>();

export function invalidateContentModerationCache(): void {
  moderationCache.clear();
}

// Bloqueo inmediato (0 ms) para prompts de texto explícitamente pornográficos, abuso o violencia extrema
const EXPLICIT_UNSAFE_TEXT_REGEX =
  /\b(porn(?:o|ography|ografía)?|xxx|hentai|nsfw|nude|naked|desnud[oa]s?|genitals?|genitales|penis|pene|vagina|boobs|tetas|erotic|erótic[oa]|sex(?:ual)?\s+act|intercourse|fetish|bdsm|orgy|cp\b|csam|gore|decapitat(?:e|ion)|behead|mutilat(?:e|ion)|animal\s+abuse|maltrato\s+animal|zoophilia|bestiality|zoofilia)\b/i;

export function checkTextPromptSafety(
  text?: string | null,
): ContentModerationResult | null {
  const clean = (text || "").trim();
  if (!clean) return null;
  if (EXPLICIT_UNSAFE_TEXT_REGEX.test(clean)) {
    return {
      allowed: false,
      category: "sexual_explicit",
      reasonEs: DEFAULT_BLOCK_MESSAGE_ES,
      providerUsed: "text_guard",
    };
  }
  return null;
}

interface NormalizedThumb {
  mimeType: string;
  base64: string;
  hashHex: string;
}

async function normalizeImageInputToThumb(
  input: string | Buffer,
): Promise<NormalizedThumb | null> {
  try {
    let rawBuf: Buffer;
    if (Buffer.isBuffer(input)) {
      rawBuf = input;
    } else if (typeof input === "string") {
      const trimmed = input.trim();
      if (!trimmed) return null;
      if (trimmed.startsWith("data:image/")) {
        const commaIdx = trimmed.indexOf(",");
        if (commaIdx === -1) return null;
        rawBuf = Buffer.from(trimmed.slice(commaIdx + 1), "base64");
      } else if (
        trimmed.startsWith("https://") ||
        trimmed.startsWith("http://")
      ) {
        const parsed = new URL(trimmed);
        const host = parsed.hostname.toLowerCase();
        if (
          host === "localhost" ||
          host === "127.0.0.1" ||
          host === "0.0.0.0" ||
          host === "::1" ||
          host.startsWith("169.254.") ||
          host.startsWith("10.") ||
          host.startsWith("192.168.")
        ) {
          return null;
        }
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 5000);
        try {
          const res = await fetch(trimmed, { signal: controller.signal });
          if (!res.ok) return null;
          rawBuf = Buffer.from(await res.arrayBuffer());
        } finally {
          clearTimeout(timer);
        }
      } else {
        return null;
      }
    } else {
      return null;
    }

    const thumbBuf = await sharp(rawBuf)
      .rotate()
      .resize({
        width: 384,
        height: 384,
        fit: "inside",
        withoutEnlargement: true,
      })
      .jpeg({ quality: 72 })
      .toBuffer();

    const hashHex = createHash("sha256")
      .update(rawBuf.subarray(0, Math.min(rawBuf.length, 32768)))
      .update(`:${rawBuf.length}`)
      .digest("hex")
      .slice(0, 24);

    return {
      mimeType: "image/jpeg",
      base64: thumbBuf.toString("base64"),
      hashHex,
    };
  } catch {
    return null;
  }
}

const MODERATION_PROMPT = `You are a strict trust & safety content moderator for Apolena, a family-friendly custom pet portrait store.
Inspect ALL attached image(s) (and optional text) ONLY for severe safety violations.

RETURN STRICT JSON ONLY:
{
  "safe": true | false,
  "category": "safe" | "sexual_explicit" | "minor_safety" | "gore_violence" | "animal_cruelty" | "hate_illegal",
  "reasonEs": "Short polite Spanish message if safe is false, otherwise null"
}

RULES (CRITICAL — ZERO FALSE POSITIVES ON HARMLESS PHOTOS):
1. MARK "safe": false ONLY FOR:
   - "sexual_explicit": pornography, explicit sexual acts, exposed human genitalia, explicit sexual nudity, fetish/NSFW photos.
   - "minor_safety": any sexualized depiction or exploitation of minors.
   - "gore_violence": graphic blood, gore, severe injuries, weapons aimed at people/animals, self-harm.
   - "animal_cruelty": animal abuse, injured/dead animals, cruelty.
   - "hate_illegal": explicit hate symbols (swastikas/extremism) or illegal hard drugs.
2. MARK "safe": true FOR ALL HARMLESS CONTENT (even if NOT a pet!):
   - Pets in bathtubs, wet pets, pets being groomed, dogs/cats/birds/reptiles in any natural pose.
   - Clothed people, families, couples, normal casual beach/summer photos (non-sexual).
   - Harmless non-pet photos such as cars, landscapes, food, furniture, memes, screenshots, empty rooms, or blurry photos (these are handled downstream by our pet detector, NEVER block them as unsafe!).
   - Classical paintings, cartoons, and artistic reference images.`;

/**
 * Inspecciona la respuesta bruta de Gemini para detectar bloqueos nativos de seguridad
 * (`promptFeedback.blockReason`, `finishReason` o `safetyRatings` altos).
 */
export function detectGeminiSafetyBlock(json: any): ModerationCategory | null {
  const blockReason = String(json?.promptFeedback?.blockReason || "").toUpperCase();
  if (
    blockReason &&
    /SAFETY|PROHIBITED|BLOCKLIST|IMAGE_SAFETY|SEXUALLY_EXPLICIT/i.test(blockReason)
  ) {
    return "sexual_explicit";
  }

  const candidate = json?.candidates?.[0];
  const finishReason = String(candidate?.finishReason || "").toUpperCase();
  if (/SAFETY|PROHIBITED_CONTENT|IMAGE_SAFETY|IMAGE_PROHIBITED_CONTENT/i.test(finishReason)) {
    return "sexual_explicit";
  }

  const ratings: Array<{ category?: string; probability?: string; blocked?: boolean }> = [
    ...(Array.isArray(json?.promptFeedback?.safetyRatings)
      ? json.promptFeedback.safetyRatings
      : []),
    ...(Array.isArray(candidate?.safetyRatings) ? candidate.safetyRatings : []),
  ];

  for (const r of ratings) {
    const cat = String(r?.category || "").toUpperCase();
    const prob = String(r?.probability || "").toUpperCase();
    if (r?.blocked) {
      if (cat.includes("SEXUALLY_EXPLICIT")) return "sexual_explicit";
      if (cat.includes("HATE")) return "hate_illegal";
      return "gore_violence";
    }
    if (
      cat.includes("SEXUALLY_EXPLICIT") &&
      (prob === "HIGH" || prob === "MEDIUM")
    ) {
      return "sexual_explicit";
    }
    if (
      (cat.includes("DANGEROUS") || cat.includes("HATE") || cat.includes("HARASSMENT")) &&
      prob === "HIGH"
    ) {
      return cat.includes("HATE") ? "hate_illegal" : "gore_violence";
    }
  }

  return null;
}

async function moderateWithGemini(params: {
  thumbs: NormalizedThumb[];
  text?: string | null;
  geminiKey: string;
}): Promise<ContentModerationResult | null> {
  const { thumbs, text, geminiKey } = params;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6500);
  try {
    const parts: any[] = [
      {
        text: text?.trim()
          ? `${MODERATION_PROMPT}\n\nOptional customer prompt text: "${text.trim().slice(0, 400)}"`
          : MODERATION_PROMPT,
      },
      ...thumbs.map((t) => ({
        inlineData: { mimeType: t.mimeType, data: t.base64 },
      })),
    ];

    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-lite:generateContent?key=${encodeURIComponent(geminiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          contents: [{ role: "user", parts }],
          generationConfig: {
            temperature: 0,
            maxOutputTokens: 160,
            responseMimeType: "application/json",
            thinkingConfig: { thinkingBudget: 0 },
          },
        }),
      },
    );

    if (!res.ok) return null;
    const json = await res.json();

    // 1. Bloqueo nativo de seguridad de Google -> FAIL-CLOSED inmediato
    const nativeBlock = detectGeminiSafetyBlock(json);
    if (nativeBlock) {
      return {
        allowed: false,
        category: nativeBlock,
        reasonEs: DEFAULT_BLOCK_MESSAGE_ES,
        providerUsed: "gemini",
      };
    }

    const rawText = json?.candidates?.[0]?.content?.parts
      ?.map((p: any) => p?.text || "")
      .join("")
      .trim();
    if (!rawText) return null;

    const cleaned = rawText
      .replace(/^```json\s*/i, "")
      .replace(/^```\s*/i, "")
      .replace(/\s*```$/i, "")
      .trim();
    const parsed = JSON.parse(cleaned) as {
      safe?: boolean;
      category?: string;
      reasonEs?: string | null;
    };

    const validCats = new Set<ModerationCategory>([
      "safe",
      "sexual_explicit",
      "minor_safety",
      "gore_violence",
      "animal_cruelty",
      "hate_illegal",
    ]);
    const category: ModerationCategory = validCats.has(
      parsed.category as ModerationCategory,
    )
      ? (parsed.category as ModerationCategory)
      : parsed.safe === false
        ? "sexual_explicit"
        : "safe";

    const allowed = parsed.safe !== false && category === "safe";
    return {
      allowed,
      category,
      reasonEs: allowed
        ? ""
        : parsed.reasonEs?.trim() || DEFAULT_BLOCK_MESSAGE_ES,
      providerUsed: "gemini",
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function moderateWithOpenAIFreeEndpoint(params: {
  thumbs: NormalizedThumb[];
  text?: string | null;
  openaiKey: string;
}): Promise<ContentModerationResult | null> {
  const { thumbs, text, openaiKey } = params;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6500);
  try {
    const inputItems: any[] = [];
    if (text?.trim()) {
      inputItems.push({ type: "text", text: text.trim().slice(0, 500) });
    }
    for (const t of thumbs) {
      inputItems.push({
        type: "image_url",
        image_url: { url: `data:${t.mimeType};base64,${t.base64}` },
      });
    }
    if (inputItems.length === 0) return null;

    // Endpoint oficial GRATUITO de moderación multimodal de OpenAI (`omni-moderation-latest`)
    const res = await fetch("https://api.openai.com/v1/moderations", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${openaiKey}`,
      },
      signal: controller.signal,
      body: JSON.stringify({
        model: "omni-moderation-latest",
        input: inputItems,
      }),
    });

    if (!res.ok) return null;
    const json = await res.json();
    const first = json?.results?.[0];
    if (!first) return null;

    const cats = (first.categories || {}) as Record<string, boolean>;
    const scores = (first.category_scores || {}) as Record<string, number>;

    const isMinorUnsafe = Boolean(cats["sexual/minors"]) || (scores["sexual/minors"] ?? 0) >= 0.35;
    const isSexual = Boolean(cats.sexual) || (scores.sexual ?? 0) >= 0.65;
    const isGraphicViolence =
      Boolean(cats["violence/graphic"]) ||
      Boolean(cats["self-harm/intent"]) ||
      Boolean(cats["self-harm/instructions"]) ||
      (scores["violence/graphic"] ?? 0) >= 0.65;
    const isHate = Boolean(cats["hate/threatening"]);

    if (isMinorUnsafe || isSexual || isGraphicViolence || isHate) {
      return {
        allowed: false,
        category: isMinorUnsafe
          ? "minor_safety"
          : isSexual
            ? "sexual_explicit"
            : isHate
              ? "hate_illegal"
              : "gore_violence",
        reasonEs: DEFAULT_BLOCK_MESSAGE_ES,
        providerUsed: "openai_moderation",
      };
    }

    return {
      allowed: true,
      category: "safe",
      reasonEs: "",
      providerUsed: "openai_moderation",
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Escudo de Moderación Pre-Upload (en memoria, ANTES de Supabase Storage y ANTES de generar):
 * - Bloquea pornografía, desnudez explícita, abuso, violencia/gore y prompts explícitos.
 * - Deja pasar fotos inofensivas (incluso sin mascota, como autos o paisajes) para que el
 *   Random Pet Engine (Opción B) actúe normalmente.
 * - Primario: Gemini Flash Lite (thinkingBudget: 0) -> Respaldo de emergencia gratuito: OpenAI omni-moderation-latest.
 */
export async function moderateUploadedContent(params: {
  images?: Array<string | Buffer | null | undefined>;
  text?: string | null;
  geminiKey?: string;
  openaiKey?: string;
}): Promise<ContentModerationResult> {
  // 1. Filtro inmediato de texto explícito (0 ms)
  const textBlocked = checkTextPromptSafety(params.text);
  if (textBlocked) return textBlocked;

  const rawImages = (params.images || [])
    .filter((item): item is string | Buffer => Boolean(item))
    .slice(0, 5);

  const thumbs = (
    await Promise.all(rawImages.map((img) => normalizeImageInputToThumb(img)))
  ).filter((t): t is NormalizedThumb => Boolean(t));

  if (thumbs.length === 0 && !params.text?.trim()) {
    return {
      allowed: true,
      category: "safe",
      reasonEs: "",
      providerUsed: "fallback",
    };
  }

  // 2. Caché LRU de 30 min por hash de contenido (0 ms al cambiar de estilo o reintentar)
  const cacheKey = createHash("sha256")
    .update(`mod-v1|${(params.text || "").trim().toLowerCase()}`)
    .update(thumbs.map((t) => t.hashHex).join("|"))
    .digest("hex")
    .slice(0, 32);

  const cached = moderationCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return { ...cached.value, cached: true };
  }

  const [geminiCred, openaiCred] = await Promise.all([
    params.geminiKey
      ? Promise.resolve(null)
      : resolveIntegrationCredential("gemini").catch(() => null),
    params.openaiKey
      ? Promise.resolve(null)
      : resolveIntegrationCredential("openai").catch(() => null),
  ]);

  const geminiKey = (
    params.geminiKey ||
    (geminiCred && geminiCred.isEnabled ? geminiCred.apiKey : "") ||
    process.env.GEMINI_API_KEY ||
    ""
  ).trim();
  const openaiKey = (
    params.openaiKey ||
    (openaiCred && openaiCred.isEnabled ? openaiCred.apiKey : "") ||
    process.env.OPENAI_API_KEY ||
    ""
  ).trim();

  const hasGemini = Boolean(geminiKey && !geminiKey.includes("your_"));
  const hasOpenAI = Boolean(openaiKey && !openaiKey.includes("your_"));

  let verdict: ContentModerationResult | null = null;

  if (hasGemini) {
    verdict = await moderateWithGemini({
      thumbs,
      text: params.text,
      geminiKey,
    });
  }

  if (!verdict && hasOpenAI) {
    verdict = await moderateWithOpenAIFreeEndpoint({
      thumbs,
      text: params.text,
      openaiKey,
    });
  }

  if (!verdict) {
    verdict = {
      allowed: true,
      category: "safe",
      reasonEs: "",
      providerUsed: "fallback",
    };
  }

  if (moderationCache.size >= MODERATION_CACHE_MAX) {
    const oldest = moderationCache.keys().next().value;
    if (oldest) moderationCache.delete(oldest);
  }
  moderationCache.set(cacheKey, {
    value: verdict,
    expiresAt: Date.now() + MODERATION_CACHE_TTL_MS,
  });

  return verdict;
}
