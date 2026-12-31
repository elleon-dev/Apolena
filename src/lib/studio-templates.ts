import type { FamousCharacter } from "@/data/characters";
import { isDuoCharacter, isDuoCharacterId } from "@/lib/duo-wall-art";
import {
  isPencilPortraitTemplate,
  PENCIL_PORTRAIT_TEMPLATE_ID,
} from "@/lib/pencil-portrait";

/**
 * Quién protagoniza el cuadro — controla automáticamente el cargador de fotos,
 * el validador visual, la huella de identidad y las reglas espaciales del motor IA.
 */
export type SubjectMode =
  | "adaptive"
  | "single_pet"
  | "duo_pets"
  | "multi_pets"
  | "owner_pet"
  | "couple_pet";

/**
 * Técnica artística de generación — permite escalar a cientos de formatos
 * (disfraces/escenas, lápiz, acuarela, óleo minimalista, pop art, name drop,
 * editorial dueño+mascota) desde el Dashboard sin programar páginas nuevas.
 */
export type ArtTechniqueMode =
  | "scene_fusion"
  | "pencil_graphite"
  | "watercolor"
  | "oil_classic"
  | "pop_art"
  | "name_drop"
  | "editorial_portrait";

/**
 * Categorías orientadas al comprador ("¿Quién sale en el cuadro?"),
 * inspiradas en la navegación simple de Frame & Tail.
 */
export type AudienceCategoryId =
  | "dogs"
  | "cats"
  | "multi_pets"
  | "man_pet"
  | "woman_pet"
  | "couple_pet"
  | "other_pets"
  | "duo_pets"
  | "owner_pet"
  | "fine_art"
  | (string & {});

export type PriceTier = "standard" | "duo" | "owner_pet";

export type TemplatePublishStatus = "published" | "draft";

export interface DesignTemplateMeta {
  subjectMode: SubjectMode;
  artMode: ArtTechniqueMode;
  audienceTags: AudienceCategoryId[];
  supportsPetName: boolean;
  supportsDedication: boolean;
  priceTier: PriceTier;
  styleBlueprint: string;
  isFeatured: boolean;
  isNew: boolean;
  status: TemplatePublishStatus;
  slotLabels: { left: string; right: string };
}

export interface SubjectModeOption {
  id: SubjectMode;
  label: string;
  shortLabel: string;
  description: string;
  allowsHumans: boolean;
  usesDualSlots: boolean;
  defaultPriceTier: PriceTier;
  defaultSlotLabels: { left: string; right: string };
  defaultAudienceTags: AudienceCategoryId[];
}

export const SUBJECT_MODE_OPTIONS: readonly SubjectModeOption[] = [
  {
    id: "adaptive",
    label: "Universal / Adaptativo (Recomendado · Cualquier foto)",
    shortLabel: "Universal",
    description:
      "Un solo diseño se adapta automáticamente a quien aparezca en la foto: 1 mascota, varias mascotas o dueño/pareja + mascota.",
    allowsHumans: true,
    usesDualSlots: false,
    defaultPriceTier: "standard",
    defaultSlotLabels: { left: "Foto", right: "Foto" },
    defaultAudienceTags: [
      "dogs",
      "cats",
      "multi_pets",
      "man_pet",
      "woman_pet",
      "couple_pet",
      "owner_pet",
      "duo_pets",
    ],
  },
  {
    id: "single_pet",
    label: "Solo 1 Mascota",
    shortLabel: "1 Mascota",
    description: "Perro, gato u otra mascota como protagonista individual.",
    allowsHumans: false,
    usesDualSlots: false,
    defaultPriceTier: "standard",
    defaultSlotLabels: { left: "Mascota", right: "Mascota" },
    defaultAudienceTags: ["dogs", "cats"],
  },
  {
    id: "duo_pets",
    label: "2 Mascotas · Posiciones Izq/Der (Dúo)",
    shortLabel: "2 Mascotas",
    description:
      "Dos mascotas juntas con carga flexible (2 fotos o 1 grupal) y asignación Izquierda/Derecha.",
    allowsHumans: false,
    usesDualSlots: true,
    defaultPriceTier: "duo",
    defaultSlotLabels: { left: "Izquierda", right: "Derecha" },
    defaultAudienceTags: ["multi_pets", "duo_pets", "dogs", "cats"],
  },
  {
    id: "multi_pets",
    label: "Varias Mascotas (1 sola foto grupal)",
    shortLabel: "Varias Mascotas",
    description:
      "Admite 1, 2 o más mascotas en una sola fotografía respetando su pose natural.",
    allowsHumans: false,
    usesDualSlots: false,
    defaultPriceTier: "standard",
    defaultSlotLabels: { left: "Mascotas", right: "Mascotas" },
    defaultAudienceTags: ["dogs", "cats", "multi_pets"],
  },
  {
    id: "owner_pet",
    label: "Hombre / Mujer + Mascota",
    shortLabel: "Dueño + Mascota",
    description:
      "Retrato artístico de una persona junto a su mascota (1 foto juntos o 2 fotos separadas).",
    allowsHumans: true,
    usesDualSlots: true,
    defaultPriceTier: "owner_pet",
    defaultSlotLabels: { left: "Persona", right: "Mascota" },
    defaultAudienceTags: ["man_pet", "woman_pet", "owner_pet", "dogs", "cats"],
  },
  {
    id: "couple_pet",
    label: "Pareja + Mascota",
    shortLabel: "Pareja + Mascota",
    description:
      "Pareja o familia junto a su mascota en una composición artística unificada.",
    allowsHumans: true,
    usesDualSlots: true,
    defaultPriceTier: "owner_pet",
    defaultSlotLabels: { left: "Pareja", right: "Mascota" },
    defaultAudienceTags: [
      "couple_pet",
      "man_pet",
      "woman_pet",
      "owner_pet",
      "dogs",
      "cats",
    ],
  },
] as const;

export interface ArtTechniqueOption {
  id: ArtTechniqueMode;
  label: string;
  shortLabel: string;
  description: string;
  usesReferenceScene: boolean;
  defaultSupportsDedication: boolean;
  defaultSupportsPetName: boolean;
}

export const ART_TECHNIQUE_OPTIONS: readonly ArtTechniqueOption[] = [
  {
    id: "scene_fusion",
    label: "Escena y Vestuario (Referencia)",
    shortLabel: "Escena / Vestuario",
    description:
      "Integra al sujeto en el vestuario, iluminación y escenario exactos de la imagen de ejemplo.",
    usesReferenceScene: true,
    defaultSupportsDedication: false,
    defaultSupportsPetName: true,
  },
  {
    id: "editorial_portrait",
    label: "Editorial / Fotográfico de Estudio",
    shortLabel: "Editorial",
    description:
      "Composición editorial o cinematográfica (ideal para Dueño+Mascota, Moda, Urbano o Divertidos).",
    usesReferenceScene: true,
    defaultSupportsDedication: false,
    defaultSupportsPetName: true,
  },
  {
    id: "pencil_graphite",
    label: "Retrato a Lápiz (Grafito / Carboncillo)",
    shortLabel: "Lápiz Grafito",
    description:
      "Dibujo hiperrealista en grafito sobre papel algodón blanco, 100% fiel a la foto real (sin disfraz).",
    usesReferenceScene: false,
    defaultSupportsDedication: true,
    defaultSupportsPetName: true,
  },
  {
    id: "watercolor",
    label: "Acuarela Fine Art",
    shortLabel: "Acuarela",
    description:
      "Acuarela botánica/artística sobre papel blanco texturizado, fiel a la pose real sin disfraz.",
    usesReferenceScene: false,
    defaultSupportsDedication: true,
    defaultSupportsPetName: true,
  },
  {
    id: "oil_classic",
    label: "Óleo Clásico de Galería",
    shortLabel: "Óleo Clásico",
    description:
      "Pintura al óleo atemporal sobre fondo de estudio neutro, fiel a la pose real de tu foto.",
    usesReferenceScene: false,
    defaultSupportsDedication: false,
    defaultSupportsPetName: true,
  },
  {
    id: "pop_art",
    label: "Pop Art Contemporáneo",
    shortLabel: "Pop Art",
    description:
      "Ilustración editorial vibrante de alto contraste con paleta moderna lista para galería.",
    usesReferenceScene: false,
    defaultSupportsDedication: false,
    defaultSupportsPetName: true,
  },
  {
    id: "name_drop",
    label: "Name Drop (Minimalista + Nombre)",
    shortLabel: "Name Drop",
    description:
      "Retrato editorial minimalista sobre fondo limpio diseñado para lucir el nombre en caligrafía.",
    usesReferenceScene: false,
    defaultSupportsDedication: false,
    defaultSupportsPetName: true,
  },
] as const;

export const AUDIENCE_CATEGORY_CHIPS: ReadonlyArray<{
  id: AudienceCategoryId;
  label: string;
  shortLabel: string;
}> = [
  { id: "dogs", label: "Perros", shortLabel: "Perros" },
  { id: "cats", label: "Gatos", shortLabel: "Gatos" },
  { id: "multi_pets", label: "Múltiples mascotas", shortLabel: "Múltiples mascotas" },
  { id: "man_pet", label: "Hombre y mascota", shortLabel: "Hombre y mascota" },
  { id: "woman_pet", label: "Mujer y mascota", shortLabel: "Mujer y mascota" },
  { id: "couple_pet", label: "Pareja y mascota", shortLabel: "Pareja y mascota" },
  { id: "other_pets", label: "Otras mascotas", shortLabel: "Otras mascotas" },
] as const;

/**
 * Fuente única de verdad para la navegación "¿Quién sale en el cuadro?"
 * (estilo limpio Frame & Tail): compartida por Header (desktop + drawer móvil),
 * Home y `/products` para evitar duplicación de categorías.
 */
export interface PortraitAudienceNavItem {
  id: AudienceCategoryId;
  label: string;
  href: string;
  imageSrc: string;
  imageAlt: string;
  imagePosition?: string;
}

export const PORTRAIT_AUDIENCE_NAV_ITEMS: readonly PortraitAudienceNavItem[] = [
  {
    id: "dogs",
    label: "Perros",
    href: "/productos/perros",
    imageSrc: "/samples/dog-sample.jpg",
    imageAlt: "Retratos personalizados de perros",
    imagePosition: "object-center",
  },
  {
    id: "cats",
    label: "Gatos",
    href: "/productos/gatos",
    imageSrc: "/samples/cat-sample.jpg",
    imageAlt: "Retratos personalizados de gatos",
    imagePosition: "object-center",
  },
  {
    id: "multi_pets",
    label: "Múltiples mascotas",
    href: "/productos/multiples-mascotas",
    imageSrc: "/images/services/cuadros-duo.webp",
    imageAlt: "Cuadros personalizados de 2 o más mascotas juntas",
    imagePosition: "object-top",
  },
  {
    id: "man_pet",
    label: "Hombre y mascota",
    href: "/productos/hombre-y-mascota",
    imageSrc: "/gallery/entregas/entrega-2.webp",
    imageAlt: "Retratos personalizados de hombre y su mascota",
    imagePosition: "object-top",
  },
  {
    id: "woman_pet",
    label: "Mujer y mascota",
    href: "/productos/mujer-y-mascota",
    imageSrc: "/gallery/entregas/entrega-1.webp",
    imageAlt: "Retratos personalizados de mujer y su mascota",
    imagePosition: "object-top",
  },
  {
    id: "couple_pet",
    label: "Pareja y mascota",
    href: "/productos/pareja-y-mascota",
    imageSrc: "/gallery/entregas/entrega-6.webp",
    imageAlt: "Retratos personalizados de pareja y mascota",
    imagePosition: "object-top",
  },
  {
    id: "other_pets",
    label: "Otras mascotas",
    href: "/productos/otras-mascotas",
    imageSrc: "/images/characters/realeza-monarca-real-2.webp",
    imageAlt: "Retratos personalizados de conejos, aves y otras mascotas",
    imagePosition: "object-top",
  },
] as const;

export const DESIGN_COLLECTION_SUGGESTIONS: readonly string[] = [
  "Fine Art",
  "Tradición",
  "Culturas",
  "Personajes",
  "Cine y Series",
  "Realeza",
  "Profesiones",
  "Deportes",
  "Divertidos",
  "Moda y Editorial",
  "Fantasía",
  "Navidad",
  "Tendencias",
] as const;

const VALID_SUBJECT_MODES = new Set<SubjectMode>([
  "adaptive",
  "single_pet",
  "duo_pets",
  "multi_pets",
  "owner_pet",
  "couple_pet",
]);

const VALID_ART_MODES = new Set<ArtTechniqueMode>([
  "scene_fusion",
  "pencil_graphite",
  "watercolor",
  "oil_classic",
  "pop_art",
  "name_drop",
  "editorial_portrait",
]);

const VALID_AUDIENCE_TAGS = new Set<AudienceCategoryId>([
  "dogs",
  "cats",
  "multi_pets",
  "man_pet",
  "woman_pet",
  "couple_pet",
  "duo_pets",
  "owner_pet",
  "fine_art",
]);

const VALID_PRICE_TIERS = new Set<PriceTier>(["standard", "duo", "owner_pet"]);

export function getSubjectModeOption(mode: SubjectMode): SubjectModeOption {
  return (
    SUBJECT_MODE_OPTIONS.find((o) => o.id === mode) || SUBJECT_MODE_OPTIONS[0]
  );
}

export function getArtTechniqueOption(mode: ArtTechniqueMode): ArtTechniqueOption {
  return (
    ART_TECHNIQUE_OPTIONS.find((o) => o.id === mode) || ART_TECHNIQUE_OPTIONS[0]
  );
}

export function subjectModeAllowsHumans(mode: SubjectMode): boolean {
  return mode === "adaptive" || mode === "owner_pet" || mode === "couple_pet";
}

export function isAdaptiveSubjectMode(mode: SubjectMode): boolean {
  return mode === "adaptive";
}

export function subjectModeUsesDualSlots(mode: SubjectMode): boolean {
  return mode === "duo_pets" || mode === "owner_pet" || mode === "couple_pet";
}

export function artModeUsesReferenceScene(mode: ArtTechniqueMode): boolean {
  return mode === "scene_fusion" || mode === "editorial_portrait";
}

/**
 * Resuelve de forma determinística y retrocompatible los metadatos universales
 * de cualquier diseño (tanto nuevos creados en el Dashboard como los heredados).
 */
export function resolveTemplateMeta(
  character?: Partial<FamousCharacter> | null,
): DesignTemplateMeta {
  const id = (character?.id || "").trim().toLowerCase();
  const isPencil =
    isPencilPortraitTemplate(id) || character?.artMode === "pencil_graphite";
  const isDuo = !isPencil && isDuoCharacter(character as FamousCharacter);

  const subjectMode: SubjectMode =
    character?.subjectMode && VALID_SUBJECT_MODES.has(character.subjectMode)
      ? character.subjectMode
      : isPencil
        ? "multi_pets"
        : isDuo
          ? "duo_pets"
          : "single_pet";

  const artMode: ArtTechniqueMode =
    character?.artMode && VALID_ART_MODES.has(character.artMode)
      ? character.artMode
      : isPencil
        ? "pencil_graphite"
        : subjectMode === "owner_pet" || subjectMode === "couple_pet"
          ? "editorial_portrait"
          : "scene_fusion";

  const subjectOpt = getSubjectModeOption(subjectMode);
  const artOpt = getArtTechniqueOption(artMode);

  const rawTags = Array.isArray(character?.audienceTags)
    ? character.audienceTags
        .map((t) => (typeof t === "string" ? t.trim().toLowerCase() : ""))
        .filter((t): t is AudienceCategoryId =>
          /^[a-z0-9_-]{2,64}$/.test(t),
        )
    : [];

  const defaultTags = new Set<AudienceCategoryId>(subjectOpt.defaultAudienceTags);
  if (!artOpt.usesReferenceScene) {
    defaultTags.add("fine_art");
  }
  const audienceTags =
    rawTags.length > 0 ? Array.from(new Set(rawTags)) : Array.from(defaultTags);

  const priceTier: PriceTier =
    character?.priceTier && VALID_PRICE_TIERS.has(character.priceTier)
      ? character.priceTier
      : subjectOpt.defaultPriceTier;

  const supportsPetName =
    typeof character?.supportsPetName === "boolean"
      ? character.supportsPetName
      : artOpt.defaultSupportsPetName;

  const supportsDedication =
    typeof character?.supportsDedication === "boolean"
      ? character.supportsDedication
      : artOpt.defaultSupportsDedication;

  const status: TemplatePublishStatus =
    character?.status === "draft" || character?.isAvailable === false
      ? "draft"
      : "published";

  const slotLabels = {
    left:
      character?.slotLabels?.left?.trim() || subjectOpt.defaultSlotLabels.left,
    right:
      character?.slotLabels?.right?.trim() ||
      subjectOpt.defaultSlotLabels.right,
  };

  return {
    subjectMode,
    artMode,
    audienceTags,
    supportsPetName,
    supportsDedication,
    priceTier,
    styleBlueprint: (character?.styleBlueprint || "").trim(),
    isFeatured: Boolean(character?.isFeatured),
    isNew: Boolean(character?.isNew || isDuo || isPencil),
    status,
    slotLabels,
  };
}

/**
 * Normaliza un objeto de metadatos crudo proveniente de Prisma (`character_templates.metadata`)
 * o del formulario del Dashboard.
 */
export function parseRawTemplateMetadata(
  raw: unknown,
): Partial<FamousCharacter> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const obj = raw as Record<string, unknown>;
  const out: Partial<FamousCharacter> = {};

  if (
    typeof obj.subjectMode === "string" &&
    VALID_SUBJECT_MODES.has(obj.subjectMode as SubjectMode)
  ) {
    out.subjectMode = obj.subjectMode as SubjectMode;
  }
  if (
    typeof obj.artMode === "string" &&
    VALID_ART_MODES.has(obj.artMode as ArtTechniqueMode)
  ) {
    out.artMode = obj.artMode as ArtTechniqueMode;
  }
  if (Array.isArray(obj.audienceTags)) {
    const valid = obj.audienceTags.filter(
      (t): t is AudienceCategoryId =>
        typeof t === "string" &&
        VALID_AUDIENCE_TAGS.has(t as AudienceCategoryId),
    );
    if (valid.length > 0) out.audienceTags = Array.from(new Set(valid));
  }
  if (typeof obj.supportsPetName === "boolean") {
    out.supportsPetName = obj.supportsPetName;
  }
  if (typeof obj.supportsDedication === "boolean") {
    out.supportsDedication = obj.supportsDedication;
  }
  if (
    typeof obj.priceTier === "string" &&
    VALID_PRICE_TIERS.has(obj.priceTier as PriceTier)
  ) {
    out.priceTier = obj.priceTier as PriceTier;
  }
  if (typeof obj.styleBlueprint === "string") {
    out.styleBlueprint = obj.styleBlueprint.trim();
  }
  if (typeof obj.isFeatured === "boolean") {
    out.isFeatured = obj.isFeatured;
  }
  if (typeof obj.isNew === "boolean") {
    out.isNew = obj.isNew;
  }
  if (obj.status === "draft" || obj.status === "published") {
    out.status = obj.status;
  }
  if (obj.petSlots === 1 || obj.petSlots === 2) {
    out.petSlots = obj.petSlots;
  }
  if (obj.slotLabels && typeof obj.slotLabels === "object") {
    const sl = obj.slotLabels as Record<string, unknown>;
    if (typeof sl.left === "string" || typeof sl.right === "string") {
      out.slotLabels = {
        left: typeof sl.left === "string" ? sl.left.trim() : "Izquierda",
        right: typeof sl.right === "string" ? sl.right.trim() : "Derecha",
      };
    }
  }

  return out;
}

export function serializeTemplateMetadata(
  character: Partial<FamousCharacter>,
): Record<string, unknown> {
  const resolved = resolveTemplateMeta(character);
  return {
    subjectMode: resolved.subjectMode,
    artMode: resolved.artMode,
    audienceTags: resolved.audienceTags,
    supportsPetName: resolved.supportsPetName,
    supportsDedication: resolved.supportsDedication,
    priceTier: resolved.priceTier,
    styleBlueprint: resolved.styleBlueprint,
    isFeatured: resolved.isFeatured,
    isNew: resolved.isNew,
    status: resolved.status,
    petSlots: subjectModeUsesDualSlots(resolved.subjectMode) ? 2 : 1,
    slotLabels: resolved.slotLabels,
  };
}

/**
 * Devuelve el product_type canónico de la orden/carrito para mantener 100%
 * compatibilidad con reportes, dashboard de órdenes y precios vigentes.
 */
export function resolveOrderProductTypeForTemplate(
  character?: Partial<FamousCharacter> | null,
): "cuadros_personalizados" | "cuadros_duo" | "retrato_lapiz" {
  const meta = resolveTemplateMeta(character);
  if (
    meta.artMode === "pencil_graphite" ||
    isPencilPortraitTemplate(character?.id)
  ) {
    return "retrato_lapiz";
  }
  if (meta.subjectMode === "duo_pets" || isDuoCharacterId(character?.id)) {
    return "cuadros_duo";
  }
  return "cuadros_personalizados";
}

export function resolveStudioHrefForTemplate(
  character: Pick<
    FamousCharacter,
    "id" | "subjectMode" | "artMode" | "petSlots"
  >,
): string {
  const id = (character.id || "").trim();
  if (isPencilPortraitTemplate(id)) {
    return "/products/retrato-a-lapiz";
  }
  const meta = resolveTemplateMeta(character);
  if (meta.subjectMode === "duo_pets" || isDuoCharacterId(id)) {
    return `/products/cuadros-duo?character=${encodeURIComponent(id)}`;
  }
  return `/products/cuadros-personalizados?character=${encodeURIComponent(id)}&step=2`;
}

/**
 * Construye el prompt maestro especializado para técnicas artísticas puras
 * (`watercolor`, `oil_classic`, `pop_art`, `name_drop`) que respetan la foto real
 * del cliente sin contaminarla con animales de muestra ni disfraces.
 */
export function buildPureMediumPrompt(options: {
  artMode: Exclude<ArtTechniqueMode, "scene_fusion" | "editorial_portrait" | "pencil_graphite">;
  subjectMode: SubjectMode;
  hasSecondImage: boolean;
  identityFingerprint?: string | null;
  styleBlueprint?: string | null;
  customPrompt?: string | null;
}): string {
  const {
    artMode,
    subjectMode,
    hasSecondImage,
    identityFingerprint,
    styleBlueprint,
    customPrompt,
  } = options;

  const subjectLine = subjectModeAllowsHumans(subjectMode)
    ? hasSecondImage
      ? "BOTH the person(s) from Image 1 AND the exact pet from Image 2 harmoniously composed together side-by-side"
      : "ALL person(s) and pet(s) visible in Image 1 faithfully together in their natural affectionate pose"
    : hasSecondImage
      ? "BOTH uploaded pets (Pet #1 from Image 1 on the left and Pet #2 from Image 2 on the right) harmoniously composed together"
      : "ALL pet(s) shown in Image 1 faithfully in their exact natural pose and expression";

  const identityBlock = identityFingerprint?.trim()
    ? `\nIDENTITY LOCK (MANDATORY): ${identityFingerprint.trim()}\n`
    : "";

  const blueprintBlock = styleBlueprint?.trim()
    ? `\nSTYLE BLUEPRINT: ${styleBlueprint.trim()}\n`
    : "";

  const extraDirection = customPrompt?.trim()
    ? `\nUSER EXPLICIT EDIT / CUSTOMIZATION REQUEST (HIGH PRIORITY — MUST BE CLEARLY VISIBLE):\n"${customPrompt.trim()}"\nApply this exact customer edit naturally in the same artistic medium while keeping 100% of the subject(s)' recognizable facial likeness.\n`
    : "";

  const commonStrictRules = `
STRICT FIDELITY & GALLERY FRAMING RULES:
- Preserve 100% of the subject's EXACT facial structure, eyes (with natural luminous catchlights), nose/muzzle, ears, fur markings and colors (and exact human face/hair/skin tone if a person is present).
- STRICTLY DO NOT add costumes, hats, crowns, glasses, or props that are not in the original photograph.
- Leave generous headroom above the ears/head (NEVER crop ears or head).
- FULL-BLEED ARTWORK ONLY: STRICTLY NO picture frame, NO border, NO wooden table, NO mockup room, NO hands, NO brushes, NO text, NO letters, NO signature, NO watermark.`;

  if (artMode === "watercolor") {
    return `MASTER MUSEUM FINE-ART WATERCOLOR PORTRAIT:
Paint ${subjectLine} as a luminous, hand-painted museum-grade watercolor portrait on pure bright cold-pressed white cotton Arches watercolor paper (#FAF9F6).
${identityBlock}${blueprintBlock}
TECHNIQUE & AESTHETIC:
- Delicate transparent watercolor washes, expressive fine-brush fur details, crisp lifelike eyes, subtle wet-on-wet blooms and soft pastel watercolor splashes fading gracefully into clean white paper around the edges.
- Keep colors true to the subject's natural coat/skin with tasteful artistic luminosity (never muddy or digital-filter looking).
- Position the subject slightly above vertical center leaving a clean, bright blank white paper margin (~16% height) at the bottom.${commonStrictRules}${extraDirection}`;
  }

  if (artMode === "oil_classic") {
    return `MASTER GALLERY CLASSIC OIL PAINTING PORTRAIT:
Paint ${subjectLine} as a timeless fine-art museum oil portrait on linen canvas with rich painterly brushstrokes, warm Rembrandt-inspired studio lighting, and lifelike depth.
${identityBlock}${blueprintBlock}
TECHNIQUE & AESTHETIC:
- Clean, elegant neutral painterly studio backdrop (warm taupe, soft olive-umber, or cream-linen vignette) with ZERO clutter or background objects from the snapshot.
- Visible artisanal oil brushwork in the fur and soft natural blending around the shoulders/chest, with ultra-crisp luminous eyes and wet nose highlights.${commonStrictRules}${extraDirection}`;
  }

  if (artMode === "pop_art") {
    return `MODERN GALLERY POP ART EDITORIAL PORTRAIT:
Illustrate ${subjectLine} as a vibrant, crisp contemporary pop-art silkscreen / editorial gallery portrait.
${identityBlock}${blueprintBlock}
TECHNIQUE & AESTHETIC:
- Bold clean color-blocking, punchy modern editorial background color, crisp graphic shadows and luminous highlights while keeping the subject's exact recognizable face, markings, eyes, and expression unmistakable (NOT a generic cartoon).
- Museum-grade flat poster/canvas print finish ready to hang.${commonStrictRules}${extraDirection}`;
  }

  // name_drop
  return `MINIMALIST GALLERY EDITORIAL PORTRAIT ("NAME DROP" COMPOSITION):
Create a clean, ultra-refined fine-art studio portrait of ${subjectLine} centered gracefully on a minimalist, airy warm-ivory / soft gallery neutral studio background (#F6F2EA).
${identityBlock}${blueprintBlock}
TECHNIQUE & AESTHETIC:
- Crisp, natural editorial portrait quality (soft fine-art painterly realism, ultra-sharp eyes, clean soft studio daylight, completely clean background removing all original snapshot clutter).
- Position the subject cleanly in the upper-middle 76% of the vertical 2:3 canvas, leaving a clean, completely blank minimalist lower margin (~20% height) so a calligraphic name can be printed neatly below without overlapping the portrait.${commonStrictRules}${extraDirection}`;
}

/**
 * Construye directivas espaciales para formatos de Persona + Mascota o Pareja + Mascota.
 */
export function buildHumanPetSpatialDirective(options: {
  subjectMode: "owner_pet" | "couple_pet";
  mode: "two-photos" | "single-group-photo";
  swapSides?: boolean;
  leftLabel?: string;
  rightLabel?: string;
}): string {
  const leftRole = options.leftLabel?.trim() || "LEFT subject";
  const rightRole = options.rightLabel?.trim() || "RIGHT subject";

  if (options.mode === "two-photos") {
    return [
      `STRICT ${options.subjectMode === "couple_pet" ? "COUPLE & PET" : "OWNER & PET"} IDENTITY & SPATIAL PLACEMENT (VERTICAL 2:3 PORTRAIT):`,
      `- ${leftRole}: Must preserve 100% of the EXACT human face(s), skin tone, hair, age, expression, and identity from PHOTO 1 — NEVER replace the human with a stock model or alter their facial features.`,
      `- ${rightRole}: Must preserve 100% of the EXACT pet species, breed, face, eyes, ears, and fur markings from PHOTO 2.`,
      "- Harmonize lighting, painterly/editorial texture, and natural affectionate interaction between person and pet seamlessly in the scene.",
    ].join("\n");
  }

  return [
    `STRICT ${options.subjectMode === "couple_pet" ? "COUPLE & PET" : "OWNER & PET"} GROUP PHOTO FIDELITY (VERTICAL 2:3 PORTRAIT):`,
    `- Preserve BOTH the exact human(s) AND the exact pet(s) from the uploaded photograph with 100% recognizable facial likeness (exact hair, skin tone, glasses/facial hair, smile, and exact pet species/breed/fur markings).`,
    options.swapSides
      ? `- Place the subjects cleanly swapping left/right balance (${leftRole} / ${rightRole}) to match the template composition naturally.`
      : `- Match the natural positioning and editorial framing of the template (${leftRole} / ${rightRole}) seamlessly.`,
  ].join("\n");
}

export interface DetectedPhotoSubjects {
  petsCount?: number | null;
  humansCount?: number | null;
  subjectsSummary?: string | null;
}

/**
 * Directiva maestra para diseños Universales / Adaptativos (estilo Frame & Tail):
 * el diseño de referencia aporta el estilo pictórico, iluminación, paleta y concepto
 * compositivo, mientras que los sujetos provienen 100% de la foto subida por el cliente
 * (1 mascota, 2, 3+, dueño + mascota o pareja + mascota) sin inventar ni omitir nadie.
 */
export function buildAdaptiveUniversalDirective(options: {
  detected?: DetectedPhotoSubjects | null;
  styleBlueprint?: string | null;
  conceptDescription?: string | null;
}): string {
  const petsCount =
    typeof options.detected?.petsCount === "number" &&
    options.detected.petsCount >= 0
      ? Math.floor(options.detected.petsCount)
      : null;
  const humansCount =
    typeof options.detected?.humansCount === "number" &&
    options.detected.humansCount >= 0
      ? Math.floor(options.detected.humansCount)
      : null;
  const summary = options.detected?.subjectsSummary?.trim() || "";

  let manifestLine: string;
  if (petsCount !== null && humansCount !== null) {
    if (humansCount === 0) {
      manifestLine = `EXACT SUBJECT COUNT FROM USER PHOTO: ${petsCount} pet(s) and ZERO (0) humans.${summary ? ` Subjects: ${summary}.` : ""} STRICTLY DO NOT draw any human, person, hand, or face from the reference image — compose ONLY the ${petsCount} uploaded pet(s) harmoniously using the template's artistic style and layout concept.`;
    } else {
      manifestLine = `EXACT SUBJECT COUNT FROM USER PHOTO: ${humansCount} human(s) and ${petsCount} pet(s).${summary ? ` Subjects: ${summary}.` : ""} Preserve EVERY uploaded human's EXACT face, hair, skin tone, age, and expression AND EVERY uploaded pet's EXACT breed, eyes, ears, and fur markings — NEVER copy any person or animal from the reference image.`;
    }
  } else {
    manifestLine =
      "AUTOMATIC SUBJECT ADAPTATION: Carefully count EVERY pet and EVERY human visible in the user's uploaded photo(s). Include ALL of them and ONLY them in the final portrait. If the user's photo has ONLY pets (no humans), DO NOT include any human from the reference image. If the user's photo has humans + pets, preserve 100% of the exact human faces and pet faces from the user's photo.";
  }

  const lines = [
    "UNIVERSAL ADAPTIVE COMPOSITION (STRICT DESIGN REFERENCE + EXACT CUSTOMER SUBJECTS):",
    `- ${manifestLine}`,
    "- EXACT LAYOUT & MULTI-PANEL STRUCTURE LOCK (CRITICAL): If the template reference image is a multi-panel collage, 2x2 photobooth grid (4 panels with white gutters/dividers), 3-panel triptych/strip, or magazine/poster layout, you MUST faithfully reproduce that EXACT multi-panel grid count, white panel dividers, and distinct playful pose in EACH panel — depicting the EXACT SAME customer subject(s) across every panel! NEVER collapse a multi-panel collage into a single portrait.",
    "- FAITHFULLY RECREATE the template reference image's EXACT artistic medium/technique (oil painting, B&W photobooth photography, editorial photography, watercolor, pop art, or vintage illustration — match its exact medium!), exact background scenery, wardrobe/outfit, headwear, eyewear/sunglasses, props, accessories, lighting mood, color palette, and compositional layout.",
    "- NEVER copy, blend, or hallucinate the sample human(s), sample pet(s), or sample animal breed from the template reference image — replace ONLY the sample subject(s) with the customer's exact subject(s).",
    "- Leave generous headroom above all heads/ears and produce flat 2D artwork with NO external 3D picture frame, NO room wall, NO mockup, and NO watermark (keep internal white grid gutters ONLY when the reference design itself is a multi-panel collage).",
  ];

  if (options.styleBlueprint?.trim()) {
    lines.push(`- STYLE BLUEPRINT: ${options.styleBlueprint.trim()}`);
  }
  if (options.conceptDescription?.trim()) {
    lines.push(`- SCENE CONCEPT: ${options.conceptDescription.trim()}`);
  }

  return lines.join("\n");
}

export const PENCIL_TEMPLATE_PRESET_ID = PENCIL_PORTRAIT_TEMPLATE_ID;
