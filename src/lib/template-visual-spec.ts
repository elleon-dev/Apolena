import { createHash } from "crypto";
import sharp from "sharp";
import { isDatabaseConfigured, prisma } from "@/lib/prisma";

export const VISUAL_SPEC_PREFIX = "[VISUAL_SPEC_V3]";
const LEGACY_VISUAL_SPEC_PREFIXES = ["[VISUAL_SPEC_V3]", "[VISUAL_SPEC_V2]"];

export interface TemplateVisualSpec {
  layout: string;
  cameraPose?: string;
  medium: string;
  background: string;
  wardrobeAccessories: string;
  sampleText: string;
}

const VISUAL_SPEC_CACHE_TTL_MS = 2 * 60 * 60 * 1000;
const VISUAL_SPEC_CACHE_MAX = 400;
const visualSpecCache = new Map<string, { value: string; expiresAt: number }>();

export function invalidateTemplateVisualSpecCache(slug?: string): void {
  if (!slug) {
    visualSpecCache.clear();
    return;
  }
  const prefix = `${slug.trim().toLowerCase()}:`;
  for (const key of Array.from(visualSpecCache.keys())) {
    if (key.startsWith(prefix)) {
      visualSpecCache.delete(key);
    }
  }
}

export function isStructuredVisualSpec(raw?: string | null): boolean {
  const trimmed = raw?.trim() || "";
  return LEGACY_VISUAL_SPEC_PREFIXES.some((p) => trimmed.startsWith(p));
}

export function isLatestVisualSpec(raw?: string | null): boolean {
  return Boolean(raw && raw.trim().startsWith(VISUAL_SPEC_PREFIX));
}

/**
 * Detecta de forma 100% genérica si el diseño requiere re-posar activamente
 * al sujeto o aplicar una perspectiva/lente de cámara marcada (ej. fisheye / gran angular
 * con hocico cerca al lente tipo BOOP!, multi-panel 2x2 / tríptico, asomándose por papel
 * rasgado, cabezas apiladas, acción en piscina/surf, inclinación marcada de cabeza).
 * Cuando devuelve `true`, liberamos `input_fidelity="high"` en modelos legacy gpt-image-1.x
 * para evitar que congelen la pose estática de la foto original del cliente.
 */
export function requiresDynamicReposing(visualSpec?: string | null): boolean {
  const text = String(visualSpec || "").toLowerCase();
  if (!text) return false;
  return /\b(fisheye|wide[- ]?angle|0\.5x|foreshorten|exaggerated\s+(?:nose|snout|muzzle)|nose\s+(?:close|pushed|pressed|right\s+up|toward|into)\s+(?:the\s+)?(?:camera|lens)|snout\s+(?:close|pushed|pressed|toward|into)|extreme\s+close[- ]?up|macro\s+close[- ]?up|boop|2x2|4[- ]?panel|3[- ]?panel|four[- ]?panel|three[- ]?panel|photobooth|photo[- ]?booth|collage\s+grid|triptych|torn[- ]?paper|peek(?:ing)?\s+(?:through|over|out)|stacked\s+vertically|leaning\s+(?:forward|inward|closely|toward)|worm['’]?s[- ]?eye|top[- ]?down|overhead\s+view|low[- ]?angle|high[- ]?angle|side\s+profile|floating|surf(?:ing|board)|bathtub|jumping|lying\s+down|hugging|covering\s+eyes|paw\s+raised|tongue\s+out)\b/i.test(
    text,
  );
}

/**
 * Limpia cualquier mención accidental a razas, especies, colores de pelaje o color de ojos
 * del animal de muestra sin tocar colores de vestuario, accesorios o fondos.
 */
export function sanitizeVisualSpecField(raw: string): string {
  let text = String(raw || "")
    .replace(/\r?\n+/g, " ")
    .replace(/\s{2,}/g, " ")
    .trim();
  if (!text) return "";

  // Strip sample animal fur/coat/eye color descriptors (never strip garment/background colors)
  text = text.replace(
    /\b(?:with\s+|featuring\s+|showing\s+|having\s+)?(?:long[- ]haired\s+|short[- ]haired\s+|curly[- ]haired\s+|fluffy\s+|silky\s+|wiry\s+|smooth\s+|thick\s+|soft\s+|glossy\s+|vibrant\s+)*(?:(?:orange|black|white|brown|golden|ginger|grey|gray|cream|tan|yellow|amber|blue|green|hazel|dark|light|spotted|striped|calico|tortoiseshell|tabby|brindle|fawn|tricolor|bicolor)(?:\s+(?:and|&)\s+(?:orange|black|white|brown|golden|ginger|grey|gray|cream|tan|yellow))?\s+)+(?:fur|coat|pelage|feathers|plumage|ears)\b/gi,
    "natural coat",
  );
  text = text.replace(
    /\b(?:striking\s+|bright\s+|piercing\s+|vivid\s+|soft\s+)*(?:blue|green|amber|hazel|yellow|brown|golden)\s+eyes\b/gi,
    "expressive eyes",
  );

  // Replace specific animal species & breed names with neutral "subject" / "subjects"
  text = text.replace(
    /\b(?:golden\s+retrievers?|french\s+bulldogs?|english\s+bulldogs?|german\s+shepherds?|border\s+collies?|boston\s+terriers?|yorkshire\s+terriers?|cocker\s+spaniels?|shih\s+tzus?|bernese\s+mountain\s+dogs?|australian\s+shepherds?|cavalier\s+king\s+charles|dachshunds?|rottweilers?|chihuahuas?|pomeranians?|labradors?|schnauzers?|dalmatians?|poodles?|beagles?|corgis?|huskies|husky|boxers?|pugs?|shibas?|maltese|terriers?|spaniels?|persians?|siamese|tabbies|tabby|sphynx|ragdolls?|maine\s+coons?|bunnies|rabbits?|hamsters?|guinea\s+pigs?|parrots?|cockatiels?|budgies?|turtles?|tortoises?|goats?|chameleons?|horses?|ponies|ferrets?|hedgehogs?)\b/gi,
    "subject",
  );
  text = text.replace(
    /\b(?:kittens|puppies|felines|canines|cats|dogs)\b/gi,
    "subjects",
  );
  text = text.replace(
    /\b(?:kitten|puppy|feline|canine|cat|dog)\b/gi,
    "subject",
  );

  // Clean up repetitive "the subject subject" or stray punctuation
  text = text
    .replace(/\b(subject|subjects)\s+\1\b/gi, "$1")
    .replace(/\b(natural coat)\s+and\s+\1\b/gi, "$1")
    .replace(/\s+,/g, ",")
    .replace(/\s+\./g, ".")
    .replace(/\s{2,}/g, " ")
    .trim();

  return text;
}

export function formatTemplateVisualSpec(spec: TemplateVisualSpec): string {
  const layout =
    sanitizeVisualSpecField(spec.layout) ||
    "Single vertical studio portrait matching the reference framing.";
  const cameraPose =
    sanitizeVisualSpecField(spec.cameraPose || "") ||
    "Match the exact camera angle, lens perspective, head tilt, facial expression, and foreground/background slot placement shown in the reference image.";
  const medium =
    sanitizeVisualSpecField(spec.medium) ||
    "Faithfully mirror the exact artistic medium, brushwork, grain, and lighting of the reference image.";
  const background =
    sanitizeVisualSpecField(spec.background) ||
    "Mirror the exact background colors, scenery, and ambient lighting of the reference image.";
  let wardrobeAccessories =
    sanitizeVisualSpecField(spec.wardrobeAccessories) ||
    "None — completely natural bare-fur subject(s) with zero clothing, collars, medallions, or props.";
  // Prevent accidental contradiction where concrete accessories + "None — completely bare-fur..." appear together
  if (
    wardrobeAccessories.length > 95 &&
    !/^none\b/i.test(wardrobeAccessories) &&
    /\bnone\s*[—-]\s*completely\s+bare-fur/i.test(wardrobeAccessories)
  ) {
    wardrobeAccessories = wardrobeAccessories
      .replace(/\s*none\s*[—-]\s*completely\s+bare-fur[^.]*\.?/gi, "")
      .trim();
  }
  const sampleText =
    sanitizeVisualSpecField(spec.sampleText) || "None.";

  return [
    VISUAL_SPEC_PREFIX,
    `LAYOUT: ${layout}`,
    `CAMERA_POSE: ${cameraPose}`,
    `MEDIUM: ${medium}`,
    `BACKGROUND: ${background}`,
    `WARDROBE_ACCESSORIES: ${wardrobeAccessories}`,
    `SAMPLE_TEXT: ${sampleText}`,
  ].join("\n");
}

export function parseTemplateVisualSpec(
  raw?: string | null,
): TemplateVisualSpec | null {
  if (!isStructuredVisualSpec(raw)) return null;
  const lines = String(raw).split(/\r?\n/);
  const map: Record<string, string> = {};
  for (const line of lines) {
    const match = line.match(
      /^(LAYOUT|CAMERA_POSE|MEDIUM|BACKGROUND|WARDROBE_ACCESSORIES|SAMPLE_TEXT)\s*:\s*(.+)$/i,
    );
    if (match) {
      map[match[1].toUpperCase()] = match[2].trim();
    }
  }
  if (!map.LAYOUT && !map.MEDIUM && !map.WARDROBE_ACCESSORIES) return null;
  return {
    layout: map.LAYOUT || "",
    cameraPose: map.CAMERA_POSE || "",
    medium: map.MEDIUM || "",
    background: map.BACKGROUND || "",
    wardrobeAccessories: map.WARDROBE_ACCESSORIES || "",
    sampleText: map.SAMPLE_TEXT || "None.",
  };
}

const VISUAL_SPEC_EXTRACTION_PROMPT = `You are a precision visual design & cinematography analyst for a fine-art custom portrait studio.
Inspect this design reference image carefully and output STRICT JSON with 6 purely structural, species-neutral English fields so an image generator can recreate THIS EXACT DESIGN (including its exact camera lens, foreshortening, and poses) for ANY customer pet(s) or person(s):

{
  "layout": "Exact framing, subject count/arrangement, and multi-panel structure. Explicitly state if it is a single portrait, a 2x2 4-panel photobooth collage grid with rounded corners and crisp white dividers, a 3-panel vertical triptych/strip with dividers, a torn-paper peek-through effect, a magazine cover, a polaroid frame, etc. Use neutral labels ('subject', 'left subject', 'center subject', 'right subject', 'owner and pet').",
  "cameraPose": "Exact camera lens, perspective distortion, head/body posture, spatial depth, and playful action. CRITICAL: Explicitly detect and describe signature visual hooks such as: ultra-wide-angle / fisheye 0.5x macro close-up pushing exaggerated foreshortened noses/snouts right up into the camera lens, peeking through torn paper or over a wall, stacked heads vertically, side-by-side leaning tightly inward into the lens, head tilt, paw raised/covering eyes, looking up from low angle, sitting in pool/tub, or 4 distinct candid poses. State exact foreground/midground depth per slot (e.g. 'ultra-wide-angle fisheye close-up lens; center subject pushed closest to camera with giant foreshortened nose filling foreground; left and right subjects tucked tightly on either side leaning noses inward toward the lens').",
  "medium": "Exact artistic rendering technique, brushwork/grain, color mode, and lighting finish (e.g. 'high-contrast black-and-white studio photography with soft flash', 'contemporary painterly oil painting with visible brushstrokes', 'flat graphic pop-art poster illustration', 'delicate watercolor wash on textured paper', 'crisp editorial studio photography'). NEVER write 'oil painting' unless the image is genuinely painted in oil.",
  "background": "Exact background color(s), stripes/patterns, scenery, furniture, studio curtain, or environment and overall lighting brightness.",
  "wardrobeAccessories": "List EVERY visible garment, costume, headwear, hat, crown, bow, eyewear/sunglasses, bandana/scarf, collar, necklace, drink, float, or prop with exact colors and placement (e.g. 'Right subject wears a pink ribbon bow on top of the head and a denim collar; left and center subjects are bare-fur'). ONLY if ALL subjects are completely bare-fur with ZERO clothing/accessories, write EXACTLY: 'None — completely bare-fur subject(s) with zero clothing, collars, medallions, or props.' Never mix both.",
  "sampleText": "If decorative text appears, specify exact color, font style, placement, and whether it is a FIXED playful theme slogan/sign to KEEP (e.g. 'BOOP!', 'KISSES', 'VOGUE') OR a sample pet name to remove/replace (e.g. 'COOKIE', 'OLIVER', 'LUNA'). If no text appears, write 'None.'"
}

STRICT RULES:
- NEVER mention any animal species, breed, fur color, coat length, eye color, or a featured portrait owner's hair/skin/gender.
- HOWEVER, if the scene contains decorative classical/mythological background figures (such as winged Renaissance cherubs/angels holding a crown or pouring milk, or marble statues), ALWAYS name them explicitly as decorative scene elements in "background"/"wardrobeAccessories" (e.g., "three winged Renaissance cherubs in classical drapery lowering a golden crown and pouring milk from a terracotta pitcher into a golden basin") — NEVER call decorative cherubs or statues "smaller subjects" or "bare".
- Be 100% visually truthful to the pixels — NEVER gloss over fisheye/wide-angle snout distortion or dynamic poses as a generic 'close-up portrait'.
- Keep each field concise (10 to 38 words). Return ONLY valid JSON.`;

async function downscaleTemplateForVision(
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

export async function extractTemplateVisualSpecFromImage(params: {
  imageBuffer: Buffer;
  mimeType: string;
  openaiKey?: string;
  geminiKey?: string;
}): Promise<string | null> {
  const { imageBuffer, mimeType, openaiKey, geminiKey } = params;
  const img = await downscaleTemplateForVision(imageBuffer, mimeType);

  // 1. Primary: OpenAI gpt-4o-mini Vision with detail: "auto" (accurate for sunglasses, grids, subtle props)
  if (openaiKey && !openaiKey.includes("your_")) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 9000);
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
          max_tokens: 420,
          response_format: { type: "json_object" },
          messages: [
            {
              role: "user",
              content: [
                { type: "text", text: VISUAL_SPEC_EXTRACTION_PROMPT },
                {
                  type: "image_url",
                  image_url: {
                    url: `data:${img.mimeType};base64,${img.base64}`,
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
        const content = json?.choices?.[0]?.message?.content?.trim();
        if (content) {
          const parsed = JSON.parse(content) as Partial<TemplateVisualSpec>;
          if (parsed.layout || parsed.medium || parsed.wardrobeAccessories) {
            return formatTemplateVisualSpec({
              layout: String(parsed.layout || ""),
              cameraPose: String(parsed.cameraPose || ""),
              medium: String(parsed.medium || ""),
              background: String(parsed.background || ""),
              wardrobeAccessories: String(parsed.wardrobeAccessories || ""),
              sampleText: String(parsed.sampleText || "None."),
            });
          }
        }
      }
    } catch (err) {
      console.warn("[TemplateVisualSpec OpenAI warning]:", err);
    } finally {
      clearTimeout(timer);
    }
  }

  // 2. Fallback: Google Gemini Flash Vision
  if (geminiKey && !geminiKey.includes("your_")) {
    const models = ["gemini-flash-latest", "gemini-2.5-flash"];
    for (const modelId of models) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 9000);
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
                  {
                    inlineData: {
                      mimeType: img.mimeType,
                      data: img.base64,
                    },
                  },
                  { text: VISUAL_SPEC_EXTRACTION_PROMPT },
                ],
              },
            ],
            generationConfig: {
              temperature: 0.1,
              maxOutputTokens: 460,
              responseMimeType: "application/json",
              thinkingConfig: { thinkingBudget: 0 },
            },
          }),
        });
        if (res.ok) {
          const json = await res.json();
          const text = json?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
          if (text) {
            const clean = text
              .replace(/^```json\s*/i, "")
              .replace(/^```\s*/i, "")
              .replace(/\s*```$/i, "")
              .trim();
            const parsed = JSON.parse(clean) as Partial<TemplateVisualSpec>;
            if (parsed.layout || parsed.medium || parsed.wardrobeAccessories) {
              return formatTemplateVisualSpec({
                layout: String(parsed.layout || ""),
                cameraPose: String(parsed.cameraPose || ""),
                medium: String(parsed.medium || ""),
                background: String(parsed.background || ""),
                wardrobeAccessories: String(parsed.wardrobeAccessories || ""),
                sampleText: String(parsed.sampleText || "None."),
              });
            }
          }
        }
      } catch (err) {
        console.warn(`[TemplateVisualSpec Gemini ${modelId} warning]:`, err);
      } finally {
        clearTimeout(timer);
      }
    }
  }

  return null;
}

function rememberVisualSpec(cacheKey: string, spec: string): string {
  if (visualSpecCache.size >= VISUAL_SPEC_CACHE_MAX) {
    const oldest = visualSpecCache.keys().next().value;
    if (oldest) visualSpecCache.delete(oldest);
  }
  visualSpecCache.set(cacheKey, {
    value: spec,
    expiresAt: Date.now() + VISUAL_SPEC_CACHE_TTL_MS,
  });
  return spec;
}

/**
 * Resuelve la ficha estructural `[VISUAL_SPEC_V2]` de cualquier diseño:
 * 1) Si el diseño ya tiene `[VISUAL_SPEC_V2]` guardado en `styleBlueprint` o caché -> 0 ms, $0.
 * 2) Si aún no lo tiene (diseño nuevo, importado o referencia personalizada del cliente) ->
 *    extrae automáticamente desde la imagen con Vision `detail: "auto"` y lo persiste
 *    en `character_templates.style_blueprint` en segundo plano para todas las futuras generaciones.
 */
export async function resolveOrExtractTemplateVisualSpec(params: {
  templateSlug: string;
  existingStyleBlueprint?: string | null;
  imageBuffer: Buffer;
  mimeType: string;
  isCustomReference?: boolean;
  openaiKey?: string;
  geminiKey?: string;
}): Promise<string | null> {
  const slug = String(params.templateSlug || "").trim().toLowerCase();
  const imgHash = createHash("sha256")
    .update(params.imageBuffer.subarray(0, Math.min(params.imageBuffer.length, 32768)))
    .update(`:${params.imageBuffer.length}`)
    .digest("hex")
    .slice(0, 16);
  const cacheKey = `${slug || "custom"}:${imgHash}`;

  // 1. Check in-memory cache first (0 ms)
  const cached = visualSpecCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.value;
  }

  // 2. Use persisted `[VISUAL_SPEC_V3]` on template if available (0 ms, $0)
  if (
    !params.isCustomReference &&
    isLatestVisualSpec(params.existingStyleBlueprint)
  ) {
    return rememberVisualSpec(cacheKey, params.existingStyleBlueprint!.trim());
  }

  // 3. Check DB directly in case the client sent a stale character payload while DB already has `[VISUAL_SPEC_V3]`
  if (
    !params.isCustomReference &&
    slug &&
    slug !== "custom-reference" &&
    isDatabaseConfigured()
  ) {
    try {
      const rows = await prisma.$queryRaw<
        Array<{ style_blueprint: string | null }>
      >`
        SELECT "style_blueprint"
        FROM "character_templates"
        WHERE "slug" = ${slug}
        LIMIT 1
      `;
      const dbSpec = rows[0]?.style_blueprint;
      if (isLatestVisualSpec(dbSpec)) {
        return rememberVisualSpec(cacheKey, dbSpec!.trim());
      }
    } catch {
      // Non-blocking lookup
    }
  }

  // 4. Extract fresh structural Visual Spec directly from the template image
  const extracted = await extractTemplateVisualSpecFromImage({
    imageBuffer: params.imageBuffer,
    mimeType: params.mimeType,
    openaiKey: params.openaiKey,
    geminiKey: params.geminiKey,
  });

  if (!extracted) return null;

  rememberVisualSpec(cacheKey, extracted);

  // 5. Persist lazily into PostgreSQL so every future run is 0 ms & $0
  if (
    !params.isCustomReference &&
    slug &&
    slug !== "custom-reference" &&
    isDatabaseConfigured()
  ) {
    void prisma.$executeRaw`
      UPDATE "character_templates"
      SET "style_blueprint" = ${extracted}, "updated_at" = NOW()
      WHERE "slug" = ${slug}
    `.catch((err) => {
      console.warn("[TemplateVisualSpec DB cache write warning]:", err);
    });
  }

  return extracted;
}
