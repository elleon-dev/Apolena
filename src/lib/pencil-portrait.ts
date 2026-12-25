import type { FamousCharacter } from "@/data/characters";

export const PENCIL_PORTRAIT_TEMPLATE_ID = "retrato-a-lapiz";
export const PENCIL_PORTRAIT_PRODUCT_SLUG = "retrato-a-lapiz";
export const PENCIL_PORTRAIT_PRODUCT_TYPE = "retrato_lapiz" as const;
export const DEFAULT_PENCIL_PORTRAIT_PRODUCT_ID =
  "00000000-0000-4000-8000-000000000103";

export const MAX_DEDICATION_QUOTE_LENGTH = 110;

export interface DedicationQuotePreset {
  id: string;
  label: string;
  quote: string;
}

export const PENCIL_DEDICATION_PRESETS: readonly DedicationQuotePreset[] = [
  {
    id: "noble-fiel",
    label: "Homenaje fiel",
    quote: "“Perro noble y fiel, estarás siempre con nosotros”",
  },
  {
    id: "corazon",
    label: "Para siempre",
    quote: "“Gracias por tantos años de amor, tu huella quedará por siempre en el corazón”",
  },
  {
    id: "mejor-amigo",
    label: "Mejor amigo",
    quote: "“El amor más puro tiene cuatro patitas”",
  },
  {
    id: "familia",
    label: "Familia",
    quote: "“No eres solo una mascota, eres parte de nuestra familia”",
  },
];

export const PENCIL_PORTRAIT_VIRTUAL_CHARACTER: FamousCharacter = {
  id: PENCIL_PORTRAIT_TEMPLATE_ID,
  name: "Retrato a Lápiz",
  characterTitle: "Dibujo Hiperrealista a Grafito",
  category: "Fine Art",
  universe: "Colección Grafito Apolena",
  description:
    "Dibujo hiperrealista hecho a mano en lápiz grafito y carboncillo fino sobre papel de algodón blanco texturizado, preservando fielmente la pose, mirada, pelaje y accesorios reales de la mascota.",
  characterImageUrl: "/images/services/retrato-a-lapiz.webp",
  maskUrl: "/masks/default-mask.png",
  fusionSampleUrl: "/images/services/retrato-a-lapiz.webp",
  accentColor: "bg-stone-900",
  tagColor: "bg-white/95 text-stone-900 border-stone-300",
  prompt: "",
  negativePrompt:
    "color, colored fur, colored background, costume, hat, clothes, frame, picture frame, wooden desk, pencils on table, hands holding paper, text, watermark, signature, letters, words, cartoon, anime, digital filter, harsh black outline",
  isAvailable: true,
};

export function isPencilPortraitTemplate(templateId?: string | null): boolean {
  return (templateId || "").trim().toLowerCase() === PENCIL_PORTRAIT_TEMPLATE_ID;
}

/**
 * Prompt especializado de nivel galería para Retrato a Lápiz (grafito / carboncillo hiperrealista).
 * - Preserva 100% la pose, anatomía, expresión, pelaje y collar/arnés real de la foto del usuario.
 * - Fondo papel de algodón blanco puro con margen inferior limpio reservado para nombre + dedicatoria 300 DPI.
 * - Estrictamente CERO texto, CERO marco, CERO lápices/mesa en la imagen generada.
 */
export function buildPencilPortraitPrompt(options: {
  hasSecondPet: boolean;
  petIdentityFingerprint?: string | null;
  customPrompt?: string | null;
}): string {
  const { hasSecondPet, petIdentityFingerprint, customPrompt } = options;
  const petSubject = hasSecondPet
    ? "BOTH uploaded pets (Pet #1 from Image 1 and Pet #2 from Image 2) drawn together harmoniously side by side"
    : "ALL pet(s) shown in Image 1 (whether 1 single pet or multiple pets together in the same photo — draw EVERY pet visible in Image 1 faithfully together in their exact natural pose)";

  const fingerprintBlock = petIdentityFingerprint?.trim()
    ? `\nIDENTITY LOCK (MANDATORY): ${petIdentityFingerprint.trim()}\n`
    : "";

  const extraDirection = customPrompt?.trim()
    ? `\nADDITIONAL ART DIRECTION:\n${customPrompt.trim()}\n`
    : "";

  return `MASTER FINE-ART GRAPHITE PENCIL PET PORTRAIT (MUSEUM QUALITY):
Draw ${petSubject} as a breathtaking, hand-drawn hyper-realistic graphite and fine charcoal pencil portrait on pure white, subtly textured cold-pressed cotton drawing paper.
${fingerprintBlock}
STRICT FIDELITY TO THE UPLOADED PHOTOGRAPH:
- Preserve 100% of the pet's EXACT face, breed, eye shape, luminous soulful catchlights in the eyes, wet nose texture, ears, muzzle, fur markings, natural pose, paws, and any real collar or harness worn in the original photo (rendered naturally in monochrome graphite tones).
- ISOLATE ONLY THE PET(S): Completely omit any people, human hands, arms, grass, furniture, walls, frames, or background clutter visible in the original photo. Draw ONLY the pet(s) cleanly on pure white paper.
- STRICTLY DO NOT add costumes, hats, crowns, clothes, or props that are not in the original photo.
- TONAL RANGE & HYPER-REALISM: Render every strand of fur with meticulous, delicate pencil hatching, cross-hatching, and soft blended graphite shading across the full tonal scale — crisp deep velvety blacks in the pupils, nostrils, and inner shadows (5B–6B), rich midtone fur strokes (2B–3B), and luminous pure-white highlights in the eyes and bright fur so it looks unmistakably hand-drawn by a master portrait artist (NEVER washed-out, muddy, or a cheap grayscale photo filter).

COMPOSITION & PAPER BACKGROUND (CRITICAL FOR GALLERY FRAMING):
- Pure, bright, clean off-white / white textured drawing paper background (#FAFAFA) extending seamlessly edge-to-edge (full-bleed paper).
- Soft, airy graphite vignette shadow beneath the paws/body fading smoothly into clean white paper around all edges.
- Center the pet slightly above vertical center, leaving a generous, clean, completely blank white paper margin (~18% of the height) at the bottom so a calligraphic name and dedication can be printed cleanly underneath.
- Leave clean breathing space around the ears and head (NEVER crop the ears or top of the head).

STRICT NEGATIVE CONSTRAINTS (ZERO TOLERANCE):
- 100% MONOCHROME GRAPHITE / BLACK-AND-WHITE ONLY — strictly NO color anywhere.
- STRICTLY NO TEXT, NO LETTERS, NO PET NAME, NO SIGNATURE, NO WATERMARK, NO PAW ICONS.
- STRICTLY NO PICTURE FRAME, NO BORDER, NO TABLE, NO WOODEN DESK, NO PENCILS, NO ERASERS, NO HANDS, NO MOCKUP SCENE — output ONLY the flat, full-bleed scanned fine-art drawing itself.${extraDirection}`;
}
