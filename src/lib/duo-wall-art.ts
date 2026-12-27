import type { FamousCharacter } from "@/data/characters";

export const DUO_WALL_ART_PRODUCT_SLUG = "cuadros-duo";
export const DUO_WALL_ART_PRODUCT_TYPE = "cuadros_duo" as const;
export const DEFAULT_DUO_WALL_ART_PRODUCT_ID =
  "00000000-0000-4000-8000-000000000104";

export const DEFAULT_DUO_CHARACTERS: FamousCharacter[] = [
  {
    id: "duo-dinastia-inca",
    name: "Dinastía Inca",
    characterTitle: "Dúo Imperial Andino",
    category: "Tradición",
    universe: "Colección Dúo Perú",
    description:
      "Dos mascotas lado a lado con textiles andinos bordados, vincha imperial inca (izquierda) y aretes dorados de ñusta (derecha) frente a terrazas de Machu Picchu al amanecer.",
    characterImageUrl: "/images/characters/duo/duo-dinastia-inca.webp",
    fusionSampleUrl: "/images/characters/duo/duo-dinastia-inca.webp",
    lifestylePreviewUrl: "/images/characters/duo/duo-dinastia-inca.webp",
    variantPreviewUrls: ["/images/characters/duo/duo-dinastia-inca.webp"],
    maskUrl: "/masks/default-mask.png",
    accentColor: "bg-amber-700",
    tagColor: "bg-white/95 text-stone-900 border-amber-200",
    prompt: "",
    negativePrompt: "cropped ears, frame, watermark, text, single pet",
    isAvailable: true,
    petSlots: 2,
    slotLabels: { left: "Izquierda · Inca", right: "Derecha · Ñusta" },
  },
  {
    id: "duo-coraje-andino",
    name: "Coraje Andino",
    characterTitle: "Dúo Épico Colonial",
    category: "Tradición",
    universe: "Colección Dúo Perú",
    description:
      "Dos mascotas posando en un retrato pictórico clásico con montañas y cúpulas andinas de fondo: chal burdeos con broche plateado (izquierda) y casaca verde oliva bordada (derecha).",
    characterImageUrl: "/images/characters/duo/duo-coraje-andino.webp",
    fusionSampleUrl: "/images/characters/duo/duo-coraje-andino.webp",
    lifestylePreviewUrl: "/images/characters/duo/duo-coraje-andino.webp",
    variantPreviewUrls: ["/images/characters/duo/duo-coraje-andino.webp"],
    maskUrl: "/masks/default-mask.png",
    accentColor: "bg-rose-900",
    tagColor: "bg-white/95 text-stone-900 border-stone-200",
    prompt: "",
    negativePrompt: "cropped ears, frame, watermark, text, single pet",
    isAvailable: true,
    petSlots: 2,
    slotLabels: { left: "Izquierda · Chal Rojo", right: "Derecha · Casaca" },
  },
  {
    id: "duo-policia-halcones",
    name: "Dúo Policía Halcones",
    characterTitle: "Escuadrón Halcones PNP",
    category: "Profesiones",
    universe: "Colección Dúo Perú",
    description:
      "Dos mascotas vestidas con uniforme táctico negro de los Halcones de la Policía Nacional del Perú y boina guinda reglamentaria sobre fondo urbano.",
    characterImageUrl: "/images/characters/duo/duo-policia-halcones.webp",
    fusionSampleUrl: "/images/characters/duo/duo-policia-halcones.webp",
    lifestylePreviewUrl: "/images/characters/duo/duo-policia-halcones.webp",
    variantPreviewUrls: ["/images/characters/duo/duo-policia-halcones.webp"],
    maskUrl: "/masks/default-mask.png",
    accentColor: "bg-stone-900",
    tagColor: "bg-white/95 text-stone-900 border-stone-300",
    prompt: "",
    negativePrompt: "cropped ears, frame, watermark, text, single pet",
    isAvailable: true,
    petSlots: 2,
    slotLabels: { left: "Izquierda", right: "Derecha" },
  },
  {
    id: "duo-alianza",
    name: "Dúo Alianza Lima",
    characterTitle: "Hinchas Blanquiazules",
    category: "Deportes",
    universe: "Colección Dúo Fútbol",
    description:
      "Dos mascotas juntas vistiendo la camiseta blanquiazul a rayas de Alianza Lima dentro del estadio iluminado de noche con la hinchada de fondo.",
    characterImageUrl: "/images/characters/duo/duo-alianza.webp",
    fusionSampleUrl: "/images/characters/duo/duo-alianza.webp",
    lifestylePreviewUrl: "/images/characters/duo/duo-alianza.webp",
    variantPreviewUrls: ["/images/characters/duo/duo-alianza.webp"],
    maskUrl: "/masks/default-mask.png",
    accentColor: "bg-blue-950",
    tagColor: "bg-white/95 text-stone-900 border-blue-200",
    prompt: "",
    negativePrompt: "cropped ears, frame, watermark, text, single pet",
    isAvailable: true,
    petSlots: 2,
    slotLabels: { left: "Izquierda", right: "Derecha" },
  },
  {
    id: "duo-u",
    name: "Dúo Universitario",
    characterTitle: "Hinchas Cremas",
    category: "Deportes",
    universe: "Colección Dúo Fútbol",
    description:
      "Dos mascotas juntas vistiendo la camiseta crema con cuello guinda de Universitario de Deportes dentro del Estadio Monumental al atardecer.",
    characterImageUrl: "/images/characters/duo/duo-u.webp",
    fusionSampleUrl: "/images/characters/duo/duo-u.webp",
    lifestylePreviewUrl: "/images/characters/duo/duo-u.webp",
    variantPreviewUrls: ["/images/characters/duo/duo-u.webp"],
    maskUrl: "/masks/default-mask.png",
    accentColor: "bg-red-900",
    tagColor: "bg-white/95 text-stone-900 border-red-200",
    prompt: "",
    negativePrompt: "cropped ears, frame, watermark, text, single pet",
    isAvailable: true,
    petSlots: 2,
    slotLabels: { left: "Izquierda", right: "Derecha" },
  },
  {
    id: "duo-starwars",
    name: "Dúo Galáctico",
    characterTitle: "Jedi y Piloto Rebelde",
    category: "Cine y Series",
    universe: "Colección Dúo Cine",
    description:
      "Dos mascotas en un hangar galáctico con nave espacial de fondo: túnica Jedi con sable de luz azul (izquierda) y traje naranja de piloto rebelde (derecha).",
    characterImageUrl: "/images/characters/duo/duo-starwars.webp",
    fusionSampleUrl: "/images/characters/duo/duo-starwars.webp",
    lifestylePreviewUrl: "/images/characters/duo/duo-starwars.webp",
    variantPreviewUrls: ["/images/characters/duo/duo-starwars.webp"],
    maskUrl: "/masks/default-mask.png",
    accentColor: "bg-sky-700",
    tagColor: "bg-white/95 text-stone-900 border-sky-200",
    prompt: "",
    negativePrompt: "cropped ears, frame, watermark, text, single pet",
    isAvailable: true,
    petSlots: 2,
    slotLabels: { left: "Izquierda · Jedi", right: "Derecha · Piloto" },
  },
  {
    id: "duo-magos-biblioteca",
    name: "Magos en Biblioteca",
    characterTitle: "Aprendices de Magia",
    category: "Fantasía",
    universe: "Colección Dúo Magia",
    description:
      "Dos mascotas con capas estrelladas y bufandas mágicas (azul/guinda a la izquierda y púrpura/dorado a la derecha) frente a un libro encantado con chispas doradas en una biblioteca con velas flotantes.",
    characterImageUrl: "/images/characters/duo/duo-magos-biblioteca.webp",
    fusionSampleUrl: "/images/characters/duo/duo-magos-biblioteca.webp",
    lifestylePreviewUrl: "/images/characters/duo/duo-magos-biblioteca.webp",
    variantPreviewUrls: ["/images/characters/duo/duo-magos-biblioteca.webp"],
    maskUrl: "/masks/default-mask.png",
    accentColor: "bg-indigo-900",
    tagColor: "bg-white/95 text-stone-900 border-indigo-200",
    prompt: "",
    negativePrompt: "cropped ears, frame, watermark, text, single pet",
    isAvailable: true,
    petSlots: 2,
    slotLabels: { left: "Izquierda · Capa Azul", right: "Derecha · Capa Púrpura" },
  },
  {
    id: "duo-irish-gangster",
    name: "Hermanos Irish Gangster",
    characterTitle: "Clásicos de Época",
    category: "Cine y Series",
    universe: "Colección Dúo Cine",
    description:
      "Dos mascotas elegantes con trajes tweed vintage, boinas inglesas y reloj de bolsillo sentadas en un pub clásico con lluvia en la ventana: traje gris/corbata guinda (izquierda) y traje verde/corbata mostaza (derecha).",
    characterImageUrl: "/images/characters/duo/duo-irish-gangster.webp",
    fusionSampleUrl: "/images/characters/duo/duo-irish-gangster.webp",
    lifestylePreviewUrl: "/images/characters/duo/duo-irish-gangster.webp",
    variantPreviewUrls: ["/images/characters/duo/duo-irish-gangster.webp"],
    maskUrl: "/masks/default-mask.png",
    accentColor: "bg-emerald-950",
    tagColor: "bg-white/95 text-stone-900 border-stone-300",
    prompt: "",
    negativePrompt: "cropped ears, frame, watermark, text, single pet",
    isAvailable: true,
    petSlots: 2,
    slotLabels: { left: "Izquierda · Traje Gris", right: "Derecha · Traje Verde" },
  },
];

export function isDuoCharacterId(templateId?: string | null): boolean {
  const id = (templateId || "").trim().toLowerCase();
  if (!id) return false;
  if (id.startsWith("duo-")) return true;
  return DEFAULT_DUO_CHARACTERS.some((c) => c.id.toLowerCase() === id);
}

export function isDuoCharacter(
  character?: Pick<FamousCharacter, "id" | "petSlots"> | null,
): boolean {
  if (!character) return false;
  return character.petSlots === 2 || isDuoCharacterId(character.id);
}

/**
 * Genera la directiva espacial estricta para retratos de 2 mascotas (Dúo),
 * asegurando que la mascota asignada a la izquierda ocupe exactamente el cuerpo/vestuario izquierdo
 * y la mascota asignada a la derecha ocupe exactamente el cuerpo/vestuario derecho.
 */
export function buildDuoSpatialDirective(options: {
  mode: "two-photos" | "single-group-photo";
  swapSinglePhotoSides?: boolean;
  leftLabel?: string;
  rightLabel?: string;
}): string {
  const leftRole = options.leftLabel?.trim() || "LEFT character";
  const rightRole = options.rightLabel?.trim() || "RIGHT character";

  if (options.mode === "two-photos") {
    return [
      "STRICT DUO SPATIAL PLACEMENT (2 PETS SIDE-BY-SIDE, VERTICAL 2:3 PORTRAIT):",
      `- LEFT POSITION (${leftRole}): Must be 100% the EXACT pet from PET IMAGE 1 (preserve its exact species, breed, face, eyes, ears, and fur colors).`,
      `- RIGHT POSITION (${rightRole}): Must be 100% the EXACT pet from PET IMAGE 2 (preserve its exact species, breed, face, eyes, ears, and fur colors).`,
      "- NEVER swap left and right pets, NEVER merge their features, and keep BOTH pets in the exact vertical 2:3 composition side-by-side.",
    ].join("\n");
  }

  return options.swapSinglePhotoSides
    ? [
        "STRICT DUO SPATIAL PLACEMENT FROM SINGLE GROUP PHOTO (SWAP SIDES, VERTICAL 2:3 PORTRAIT):",
        `- Take the RIGHTMOST pet from the uploaded group photo and place it on the LEFT POSITION (${leftRole}) of the reference template.`,
        `- Take the LEFTMOST pet from the uploaded group photo and place it on the RIGHT POSITION (${rightRole}) of the reference template.`,
        "- Preserve each pet's exact individual species, breed, face, eyes, ears, and fur colors without mixing them. Keep the exact vertical 2:3 composition.",
      ].join("\n")
    : [
        "STRICT DUO SPATIAL PLACEMENT FROM SINGLE GROUP PHOTO (KEEP NATURAL ORDER, VERTICAL 2:3 PORTRAIT):",
        `- Take the LEFTMOST pet from the uploaded group photo and place it on the LEFT POSITION (${leftRole}) of the reference template.`,
        `- Take the RIGHTMOST pet from the uploaded group photo and place it on the RIGHT POSITION (${rightRole}) of the reference template.`,
        "- Preserve each pet's exact individual species, breed, face, eyes, ears, and fur colors without mixing them. Keep the exact vertical 2:3 composition.",
      ].join("\n");
}
