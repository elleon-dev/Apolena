import { NextResponse } from "next/server";
import { resolveIntegrationCredential } from "@/lib/integrations-service";
import { isAdminRole } from "@/lib/auth";
import { getAuthoritativeSessionUser } from "@/lib/db-service";
import { sanitizeCharacterPromptToSpeciesNeutral } from "@/lib/ai-providers";
import {
  formatTemplateVisualSpec,
  type TemplateVisualSpec,
} from "@/lib/template-visual-spec";
import {
  buildManifestFromVisualSpecV3,
  TEMPLATE_MANIFEST_VERSION,
  type TemplateManifestV2,
} from "@/lib/ai-engine/manifest-schema";
import fs from "fs";
import path from "path";

function sanitizeSpanishDescriptionToSpeciesNeutral(desc: string): string {
  if (!desc) return "";
  return desc
    .replace(
      /\bun\s+majestuoso\s+(?:felino|gato|canino|perro)\b/gi,
      "Tu mascota majestuosamente",
    )
    .replace(
      /\b(?:realeza\s+felina|realeza\s+canina)\b/gi,
      "realeza de tu mascota",
    )
    .replace(
      /\b(?:el\s+felino|el\s+gato|el\s+perro|el\s+canino)\b/gi,
      "tu mascota",
    )
    .replace(/\b(?:felino|gato|perro|canino)\b/gi, "mascota");
}

import {
  resolveTemplateMeta,
  subjectModeAllowsHumans,
  type ArtTechniqueMode,
  type AudienceCategoryId,
  type PriceTier,
  type SubjectMode,
} from "@/lib/studio-templates";

interface CharacterAnalysisResult {
  name: string;
  characterTitle: string;
  universe: string;
  category?: string;
  description: string;
  prompt: string;
  negativePrompt: string;
  subjectMode?: SubjectMode;
  artMode?: ArtTechniqueMode;
  audienceTags?: AudienceCategoryId[];
  supportsDedication?: boolean;
  supportsPetName?: boolean;
  priceTier?: PriceTier;
  styleBlueprint?: string;
  templateManifest?: TemplateManifestV2;
  manifestVersion?: number;
  visualSpec?: Partial<TemplateVisualSpec>;
  slotLabels?: { left: string; right: string };
}

function normalizeAnalyzedResult(
  raw: Partial<CharacterAnalysisResult>,
): CharacterAnalysisResult {
  const meta = resolveTemplateMeta({
    id: raw.name || "design",
    subjectMode: raw.subjectMode,
    artMode: raw.artMode,
    audienceTags: raw.audienceTags,
    supportsDedication: raw.supportsDedication,
    supportsPetName: raw.supportsPetName,
    priceTier: raw.priceTier,
    styleBlueprint: raw.styleBlueprint,
    slotLabels: raw.slotLabels,
  });
  const allowsHumans = subjectModeAllowsHumans(meta.subjectMode);
  const rawDesc = raw.description || "";
  const rawPrompt = raw.prompt || "";
  const resolvedStyleBlueprint =
    raw.visualSpec &&
    (raw.visualSpec.layout ||
      raw.visualSpec.medium ||
      raw.visualSpec.wardrobeAccessories)
      ? formatTemplateVisualSpec({
          layout: String(raw.visualSpec.layout || ""),
          cameraPose: String(raw.visualSpec.cameraPose || ""),
          medium: String(raw.visualSpec.medium || ""),
          background: String(raw.visualSpec.background || ""),
          wardrobeAccessories: String(raw.visualSpec.wardrobeAccessories || ""),
          sampleText: String(raw.visualSpec.sampleText || "None."),
        })
      : (raw.styleBlueprint || "").trim() ||
        (allowsHumans
          ? rawPrompt
          : sanitizeCharacterPromptToSpeciesNeutral(
              rawPrompt,
              meta.subjectMode === "duo_pets",
            ));

  const resolvedManifest = buildManifestFromVisualSpecV3({
    name: raw.name?.trim() || "Diseño de Colección",
    styleBlueprint: resolvedStyleBlueprint,
    prompt: rawPrompt,
    subjectMode: meta.subjectMode,
  });

  return {
    name: raw.name?.trim() || "Diseño de Colección",
    characterTitle: raw.characterTitle?.trim() || "Retrato de Galería",
    universe: raw.universe?.trim() || "Colección Apolena",
    category: raw.category?.trim() || undefined,
    description: allowsHumans
      ? rawDesc
      : sanitizeSpanishDescriptionToSpeciesNeutral(rawDesc),
    prompt: allowsHumans
      ? rawPrompt
      : sanitizeCharacterPromptToSpeciesNeutral(rawPrompt, meta.subjectMode === "duo_pets"),
    negativePrompt:
      raw.negativePrompt ||
      (allowsHumans
        ? "cartoon, 3d render, deformed faces, extra limbs, frame, watermark, text, blurry"
        : "human face, human hands, cartoon, illustration, low quality, blurry, deformed eyes, frame, watermark"),
    subjectMode: meta.subjectMode,
    artMode: meta.artMode,
    audienceTags: meta.audienceTags,
    supportsDedication: meta.supportsDedication,
    supportsPetName: meta.supportsPetName,
    priceTier: meta.priceTier,
    styleBlueprint: resolvedStyleBlueprint,
    templateManifest: resolvedManifest,
    manifestVersion: TEMPLATE_MANIFEST_VERSION,
    slotLabels: meta.slotLabels,
  };
}

// Heurísticas locales de respaldo inteligente (100% gratuitas, sin llamadas de red)
function getLocalHeuristicAnalysis(fileName?: string): CharacterAnalysisResult {
  const cleanName = (fileName || "").toLowerCase().replace(/[-_.]+/g, " ");

  if (
    cleanName.includes("inca") ||
    cleanName.includes("cusco") ||
    cleanName.includes("andes") ||
    cleanName.includes("sol")
  ) {
    return {
      name: "Sapa Inca Imperial",
      characterTitle: "Gobernante Supremo del Tahuantinsuyo",
      universe: "Colección Andina · Cusco Imperial",
      description:
        "Corona solar de oro macizo, túnica unku de alpaca con bordados tocapus sagrados y manto real tejido con hilos ceremoniales.",
      prompt:
        "Museum-grade oil portrait of the pet dressed in authentic royal Inca emperor regalia, solid gold mascapaicha crown, finely woven alpaca unku tunic with geometric tocapu patterns, bathed in warm Andean sunset light. 8k photorealistic masterpiece.",
      negativePrompt:
        "human face, human hands, cartoon, 3d render, deformed eyes, extra limbs, modern elements, low quality",
    };
  }

  if (
    cleanName.includes("militar") ||
    cleanName.includes("general") ||
    cleanName.includes("soldier") ||
    cleanName.includes("capitan") ||
    cleanName.includes("almirante")
  ) {
    return {
      name: "General Libertador",
      characterTitle: "Comandante en Jefe de las Fuerzas Reales",
      universe: "Época Independentista · Siglo XIX",
      description:
        "Chaqueta militar de paño azul noche con charreteras de oro bruñido, cordones ceremoniales y banda de honor sobre fondo de biblioteca clásica.",
      prompt:
        "Photorealistic fine art portrait of the pet wearing an authentic 19th-century military general uniform, velvet navy coat, gleaming golden braided epaulettes, brass buttons, and ceremonial sash. Dramatic Rembrandt studio lighting, 8k resolution, oil canvas texture.",
      negativePrompt:
        "human face, human hands, cartoon, illustration, low quality, blurry, deformed eyes, modern clothing",
    };
  }

  if (
    cleanName.includes("rey") ||
    cleanName.includes("king") ||
    cleanName.includes("corona") ||
    cleanName.includes("principe") ||
    cleanName.includes("realeza") ||
    cleanName.includes("queen") ||
    cleanName.includes("reina")
  ) {
    return {
      name: "Monarca de la Alta Corte",
      characterTitle: "Soberano de la Corona Real",
      universe: "Realeza Europea Clásica",
      description:
        "Capa de armiño blanco con motas negras, jubón de terciopelo carmesí con filigranas doradas y corona enjoyada con rubíes y zafiros.",
      prompt:
        "Majestic regal portrait of the pet as a royal monarch, wearing a crimson velvet coronation robe lined with ermine fur, intricate golden embroidery, and a jeweled crown. Warm palace interior ambient lighting, hyperrealistic 8k oil painting.",
      negativePrompt:
        "human face, human hands, cartoon, distorted body, blurry, extra ears, plastic texture, low quality",
    };
  }

  if (
    cleanName.includes("cyber") ||
    cleanName.includes("neon") ||
    cleanName.includes("futuro") ||
    cleanName.includes("robot") ||
    cleanName.includes("sci-fi")
  ) {
    return {
      name: "Comandante Cyberpunk",
      characterTitle: "Operativo Táctico del Año 2099",
      universe: "Neo-Metrópolis Futurista",
      description:
        "Armadura ligera de fibra de carbono con circuitos luminosos en cian y magenta, cuello alto aerodinámico y reflejos holográficos.",
      prompt:
        "Cinematic portrait of the pet wearing high-tech sleek cyberpunk carbon armor with glowing cyan and magenta optical fiber accents, high collar, rainy futuristic cityscape neon background, hyper-detailed photorealistic render.",
      negativePrompt:
        "human face, human hands, cartoon, lowres, blurry, distorted anatomy, ancient clothing",
    };
  }

  if (
    cleanName.includes("samurai") ||
    cleanName.includes("japon") ||
    cleanName.includes("ninja") ||
    cleanName.includes("bushido")
  ) {
    return {
      name: "Guerrero Samurái",
      characterTitle: "Maestro del Código Bushido",
      universe: "Japón Feudal · Era Edo",
      description:
        "Armadura tradicional lacada en negro y rojo con cordones de seda, hombreras sode ornamentadas y fondo de cerezos en flor.",
      prompt:
        "Authentic feudal Japanese portrait of the pet wearing traditional lacquered samurai armor, silk cords, ornamented kabuto details, cherry blossom petals gently floating in background, cinematic warm lighting, photorealistic 8k.",
      negativePrompt:
        "human face, human hands, cartoon, distorted eyes, blurry, plastic armor, low quality",
    };
  }

  if (
    cleanName.includes("mago") ||
    cleanName.includes("wizard") ||
    cleanName.includes("brujo") ||
    cleanName.includes("magia") ||
    cleanName.includes("fantasia")
  ) {
    return {
      name: "Archimago del Oráculo",
      characterTitle: "Guardián de los Arcanos Antiguos",
      universe: "Fantasía Arcana & Magia Medieval",
      description:
        "Túnica de terciopelo azul medianoche bordada con constelaciones plateadas, amuleto rúnico brillante y tomo místico abierto.",
      prompt:
        "Ethereal mystical fantasy portrait of the pet as a grand sorcerer wearing celestial midnight blue robes embroidered with glowing silver constellations, arcane crystal amulet, magical library background with floating motes of light, 8k masterpiece.",
      negativePrompt:
        "human face, human hands, cartoon, low quality, deformed, blurry, extra limbs",
    };
  }

  // Fallback elegante universal
  return {
    name: "Retrato Aristócrata Ilustrado",
    characterTitle: "Noble de la Casa de Galería",
    universe: "Colección Clásica Apolena",
    description:
      "Vestimenta distinguida de época con gorguera de encaje holandés, chaqueta de terciopelo bordada a mano y atmósfera cálida de claroscuro.",
    prompt:
      "Exquisite fine art oil portrait of the pet dressed in opulent classical aristocratic attire, velvet embroidered coat, intricate lace collar, and antique gold jewelry. Rembrandt chiaroscuro lighting, rich atmospheric tones, museum exhibition quality, 8k photorealistic.",
    negativePrompt:
      "human face, human hands, cartoon, illustration, low quality, blurry, distorted eyes, modern casual clothes",
  };
}

export async function POST(request: Request) {
  try {
    const user = await getAuthoritativeSessionUser(request);
    if (!user || !isAdminRole(user.role)) {
      return NextResponse.json(
        { error: "Acceso denegado. Se requiere rol de Administrador." },
        { status: 403 },
      );
    }

    const body = await request.json();
    const { image, fileName } = body;

    if (!image) {
      return NextResponse.json(
        { error: "Se requiere la imagen para realizar el análisis." },
        { status: 400 },
      );
    }

    const [geminiCred, openaiCred] = await Promise.all([
      resolveIntegrationCredential("gemini").catch(() => null),
      resolveIntegrationCredential("openai").catch(() => null),
    ]);
    const geminiKey = (
      geminiCred ? geminiCred.apiKey : process.env.GEMINI_API_KEY?.trim() || ""
    ).trim();
    const openAiKey = (
      openaiCred ? openaiCred.apiKey : process.env.OPENAI_API_KEY?.trim() || ""
    ).trim();

    let mimeType = "image/jpeg";
    let base64Data = "";

    if (image.startsWith("data:")) {
      const match = image.match(/^data:([^;]+);base64,(.+)$/);
      if (match) {
        mimeType = match[1];
        base64Data = match[2];
      }
    } else if (image.startsWith("http://") || image.startsWith("https://")) {
      const fetchImg = await fetch(image);
      if (fetchImg.ok) {
        const buffer = await fetchImg.arrayBuffer();
        base64Data = Buffer.from(buffer).toString("base64");
        mimeType = fetchImg.headers.get("content-type") || "image/jpeg";
      }
    } else {
      // Ruta relativa local en public/ (ej. /characters/jack-sparrow.webp, /samples/..., /fusions/...)
      const cleanPath = image
        .replace(/^https?:\/\/[^\/]+/, "")
        .replace(/^\/+/, "");
      const fullPath = path.join(process.cwd(), "public", cleanPath);
      if (fs.existsSync(fullPath)) {
        const buffer = fs.readFileSync(fullPath);
        base64Data = buffer.toString("base64");
        const ext = path.extname(fullPath).toLowerCase();
        const mimeMap: Record<string, string> = {
          ".png": "image/png",
          ".jpg": "image/jpeg",
          ".jpeg": "image/jpeg",
          ".webp": "image/webp",
        };
        mimeType = mimeMap[ext] || "image/jpeg";
      }
    }

    const systemInstruction = `Eres un experto director de arte para Apolena, un estudio de retratos personalizados de lujo para mascotas y sus dueños (perros, gatos, 2 mascotas dúo, dueño + mascota, pareja + mascota, fine art a lápiz, acuarela, óleo, editorial, moda, cine, cultura, humor).
Examina la imagen de referencia con precisión visual total:
1. DETECTA EL MODO DE FOTO / SUJETO ("subjectMode"):
   - "adaptive": estilo artístico/editorial/minimalista/fine-art adaptable a cualquier foto (1 mascota, varias mascotas o dueño/pareja + mascota) — PREFERIDO cuando el estilo no depende de un disfraz rígido único
   - "single_pet": disfraz o escena rígida para 1 sola mascota (perro, gato, etc.)
   - "duo_pets": exactamente 2 mascotas lado a lado con roles izquierda/derecha
   - "multi_pets": 3+ mascotas o composición libre de varias mascotas
   - "owner_pet": 1 persona (hombre o mujer) junto a 1 mascota
   - "couple_pet": 2 personas / pareja junto a 1 o más mascotas
2. DETECTA LA TÉCNICA ARTÍSTICA ("artMode"):
   - "pencil_graphite": dibujo monocromático a lápiz grafito/carboncillo sobre papel blanco
   - "watercolor": acuarela sobre papel blanco
   - "oil_classic": óleo clásico minimalista sobre fondo neutro (sin disfraz)
   - "pop_art": pop art gráfico vibrante
   - "name_drop": retrato limpio minimalista diseñado para mostrar nombre caligráfico debajo
   - "editorial_portrait": retrato editorial / moda / dueño+mascota / cinematográfico
   - "scene_fusion": mascota(s) con vestuario, disfraz o escenario icónico (realeza, cine, profesiones, culturas, navidad, deportes)
3. NEUTRALIDAD DE ESPECIE: En diseños solo de mascotas ("single_pet", "duo_pets", "multi_pets"), NUNCA escribas especies específicas ("cat", "dog", "gato", "perro", "felino", "canino") en "description", "prompt" ni "styleBlueprint" porque cualquier mascota podrá usar este estilo.
4. "styleBlueprint": En inglés (50-85 palabras), describe EXCLUSIVAMENTE la técnica artística/pincelada, iluminación, paleta cromática, fondo y ÚNICAMENTE el vestuario/accesorios que SÍ aparezcan en la imagen (si la mascota está al natural sin ropa, indica "natural bare-fur portrait with no clothing or collar"). PROHIBIDO mencionar raza, especie, color de ojos, color de pelaje ni largo de pelo ("fluffy", "white fur", "orange fur") del animal de muestra.
5. COMPOSICIÓN MULTI-PANEL / COLLAGE: Si la imagen de referencia es un collage multi-panel (ej. cabina de fotos 2x2 de 4 recuadros con bordes blancos, tríptico vertical de 3 paneles, tira fotográfica o primeros planos divididos), tanto "prompt" como "styleBlueprint" DEBEN especificar explícitamente el número exacto de paneles, su disposición geométrica y separadores blancos (ej. "A 2x2 4-panel black-and-white photo-booth collage grid with 4 rounded frames separated by clean white dividers, showing the subject(s) in 4 distinct playful poses").

Devuelve EXCLUSIVAMENTE un objeto JSON válido con estas claves:
{
  "name": "Nombre comercial conciso en español (ej. 'Sapa Inca Imperial', 'Noir Companions', 'Acuarela Botánica')",
  "characterTitle": "Subtítulo breve en español",
  "universe": "Colección o universo editorial en español",
  "category": "Una colección exacta entre: Navidad | Culturas | Personajes | Realeza | Profesiones | Tradición | Deportes | Cine y Series | Fantasía | Baño | Naturaleza | Clásico | Moda | Urbano | Barra | Bellas artes | Lindo | Divertido | Acogedor | Fine Art",
  "description": "1 o 2 oraciones atractivas en español describiendo vestuario/estilo/atmósfera.",
  "subjectMode": "adaptive | single_pet | duo_pets | multi_pets | owner_pet | couple_pet",
  "artMode": "scene_fusion (por defecto para TODO diseño de galería con escena, vestuario, accesorios o composición propia que deba usarse como imagen de referencia) | editorial_portrait (cuando aparecen personas + mascota o retrato editorial de estudio con imagen de referencia) | pencil_graphite (SOLO para dibujo puro a lápiz grafito blanco y negro sin escena ni disfraz)",
  "audienceTags": ["Solo las categorías y subcategorías que correspondan VISUALMENTE a la imagen: si es 1 perro -> ['dogs']; si es 1 gato -> ['cats']; si son 2+ perros -> ['multi_pets','multi_dogs']; si son 2+ gatos -> ['multi_pets','multi_cats']; si son perro+gato -> ['multi_pets','multi_mixed']; si es hombre+perro -> ['man_pet','man_dog']; hombre+gato -> ['man_pet','man_cat']; hombre+varias mascotas -> ['man_pet','man_multi']; mujer+perro -> ['woman_pet','woman_dog']; mujer+gato -> ['woman_pet','woman_cat']; mujer+varias mascotas -> ['woman_pet','woman_multi']; pareja+perro -> ['couple_pet','couple_dog']; pareja+gato -> ['couple_pet','couple_cat']; pareja+varias mascotas -> ['couple_pet','couple_multi']; otra mascota -> ['other_pets']"],
  "supportsDedication": false,
  "supportsPetName": true,
  "priceTier": "standard | duo | owner_pet",
  "slotLabels": { "left": "Etiqueta lado izquierdo (ej. Izquierda / Persona)", "right": "Etiqueta lado derecho (ej. Derecha / Mascota)" },
  "styleBlueprint": "Concise English lighting, art medium, color palette, background, and ONLY actual clothing/props visible (NEVER describe the sample pet's breed, fur color, eye color, or coat length).",
  "visualSpec": {
    "layout": "Exact framing, subject count/arrangement, and multi-panel structure (explicitly state if single portrait, 2x2 4-panel photobooth collage with white dividers, 3-panel vertical triptych, torn-paper peek-through, magazine cover, etc.).",
    "cameraPose": "Exact camera lens, perspective distortion, head/body posture, spatial depth, and playful action (explicitly detect ultra-wide-angle / fisheye 0.5x close-ups with exaggerated foreshortened noses/snouts pushed into the lens, peeking poses, stacked heads, foreground/midground slot order, head tilt, paw raised, etc.).",
    "medium": "Exact artistic rendering technique, brushwork/grain, color mode, and lighting finish (NEVER say 'oil painting' unless genuinely painted in oil).",
    "background": "Exact background color(s), stripes/patterns, scenery, studio curtain, decorative Renaissance cherubs/statues if present (never call decorative cherubs 'smaller subjects'), and brightness.",
    "wardrobeAccessories": "EVERY visible garment, sunglasses/eyewear, bow, bandana, hat, or prop with exact colors and placement — OR write 'None — completely bare-fur subject(s) with zero clothing, collars, medallions, or props.' if bare-fur.",
    "sampleText": "Specify if text is a FIXED playful theme slogan/sign to KEEP (e.g. 'BOOP!', 'KISSES') or a sample pet name to remove/replace (e.g. 'COOKIE', 'OLIVER'), or write 'None.' if no text."
  },
  "prompt": "Master synthesis prompt in English using 'the pet' (NEVER describe the sample pet's breed, fur color, eye color, or coat length).",
  "negativePrompt": "Negative constraints in English (if owner_pet/couple_pet do NOT ban human faces)."
}
Devuelve SOLO el JSON sin explicaciones adicionales.`;

    const hasOpenAI = Boolean(
      openAiKey &&
        openAiKey.length > 5 &&
        !openAiKey.includes("your_") &&
        (openaiCred ? openaiCred.isEnabled : true),
    );
    const hasGemini = Boolean(
      geminiKey &&
        geminiKey.length > 5 &&
        !geminiKey.includes("your_") &&
        (geminiCred ? geminiCred.isEnabled : true),
    );

    // 1. Primario: OpenAI gpt-4o-mini Vision (con timeout de 15 s)
    if (hasOpenAI && base64Data) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 15000);
      try {
        const oRes = await fetch("https://api.openai.com/v1/chat/completions", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${openAiKey}`,
          },
          signal: controller.signal,
          body: JSON.stringify({
            model: "gpt-4o-mini",
            response_format: { type: "json_object" },
            messages: [
              {
                role: "system",
                content: systemInstruction,
              },
              {
                role: "user",
                content: [
                  {
                    type: "text",
                    text: "Analiza esta imagen y responde con el JSON requerido.",
                  },
                  {
                    type: "image_url",
                    image_url: {
                      url: `data:${mimeType};base64,${base64Data}`,
                      detail: "auto",
                    },
                  },
                ],
              },
            ],
            max_tokens: 950,
          }),
        });
        clearTimeout(timer);

        if (oRes.ok) {
          const oJson = await oRes.json();
          const content = oJson.choices?.[0]?.message?.content;
          if (content) {
            const parsedData: CharacterAnalysisResult = JSON.parse(content);
            if (parsedData.name) {
              return NextResponse.json({
                success: true,
                data: normalizeAnalyzedResult(parsedData),
                source: "openai-mini-vision",
              });
            }
          }
        }
      } catch (oErr) {
        clearTimeout(timer);
        console.warn("Error probando OpenAI analyze-character:", oErr);
      }
    }

    // 2. Respaldo automático con Google Gemini Flash
    if (hasGemini && base64Data) {
      const geminiCandidateModels = [
        "gemini-flash-lite-latest",
        "gemini-flash-latest",
        "gemini-2.5-flash",
      ];

      for (const modelId of geminiCandidateModels) {
        try {
          const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${modelId}:generateContent?key=${encodeURIComponent(geminiKey)}`;

          const apiRes = await fetch(endpoint, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              contents: [
                {
                  role: "user",
                  parts: [
                    {
                      inlineData: {
                        mimeType,
                        data: base64Data,
                      },
                    },
                    {
                      text: systemInstruction,
                    },
                  ],
                },
              ],
              generationConfig: {
                temperature: 0.2,
                maxOutputTokens: 1100,
                responseMimeType: "application/json",
                thinkingConfig: { thinkingBudget: 0 },
              },
            }),
          });

          if (apiRes.ok) {
            const apiJson = await apiRes.json();
            const textResponse =
              apiJson?.candidates?.[0]?.content?.parts?.[0]?.text;

            if (textResponse) {
              const cleanedText = textResponse
                .replace(/^```json\s*/i, "")
                .replace(/^```\s*/i, "")
                .replace(/\s*```$/i, "")
                .trim();

              const parsedData: CharacterAnalysisResult =
                JSON.parse(cleanedText);

              if (parsedData.name) {
                return NextResponse.json({
                  success: true,
                  data: normalizeAnalyzedResult(parsedData),
                  source: "gemini-flash-free",
                });
              }
            }
          }
        } catch (mErr) {
          console.warn(`Error probando modelo ${modelId}:`, mErr);
        }
      }
    }

    // 3. Respaldo Inteligente Local (Costo $0 garantizado)
    const fallback = normalizeAnalyzedResult(getLocalHeuristicAnalysis(fileName));
    return NextResponse.json({
      success: true,
      data: fallback,
      source: "local-heuristic-zero-cost",
    });
  } catch (error: any) {
    return NextResponse.json(
      { error: error?.message || "Error al procesar la imagen." },
      { status: 500 },
    );
  }
}
