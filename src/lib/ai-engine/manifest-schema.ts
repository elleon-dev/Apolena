import { z } from "zod";
import {
  formatTemplateVisualSpec,
  parseTemplateVisualSpec,
  requiresDynamicReposing,
  sanitizeVisualSpecField,
} from "@/lib/template-visual-spec";
import type { SubjectMode } from "@/lib/studio-templates";

export const TEMPLATE_MANIFEST_VERSION = 2;
export const TEMPLATE_MANIFEST_SCHEMA_VERSION = "2.0" as const;

export const ComplexityTierSchema = z.union([
  z.literal(1),
  z.literal(2),
  z.literal(3),
]);
export type ComplexityTier = z.infer<typeof ComplexityTierSchema>;

export const CompositionModeSchema = z.enum([
  "single_scene_adapt",
  "multi_panel_repeat",
  "strict_slots",
]);
export type CompositionMode = z.infer<typeof CompositionModeSchema>;

export const StyleFamilySchema = z.enum([
  "classical_oil",
  "illustration_painterly",
  "watercolor_gouache",
  "photography_editorial",
  "pop_art_graphic",
  "pencil_charcoal",
  "vintage_retro",
  "cartoon_stylized",
  "mixed_fine_art",
]);
export type StyleFamily = z.infer<typeof StyleFamilySchema>;

export const StyleUnificationModeSchema = z.enum([
  "full_re_render_no_photo_cutout",
  "cinematic_relight",
]);
export type StyleUnificationMode = z.infer<typeof StyleUnificationModeSchema>;

export const CameraLensTypeSchema = z.enum([
  "standard",
  "ultra_wide_fisheye",
  "macro_closeup",
  "low_angle",
  "overhead",
  "peeking_dynamic",
]);
export type CameraLensType = z.infer<typeof CameraLensTypeSchema>;

export const FramingTypeSchema = z.enum([
  "chest_up",
  "full_body",
  "extreme_closeup",
  "multi_panel_grid",
  "narrative_scene",
  "half_body",
]);
export type FramingType = z.infer<typeof FramingTypeSchema>;

export const ExpressionPolicySchema = z.enum([
  "template_first",
  "preserve_subject",
]);
export type ExpressionPolicy = z.infer<typeof ExpressionPolicySchema>;

export const PoseTransferPolicySchema = z.enum(["strict", "adaptive"]);
export type PoseTransferPolicy = z.infer<typeof PoseTransferPolicySchema>;

export const SafetyProfileSchema = z.enum([
  "standard",
  "classical_drapery",
  "wholesome_bath",
]);
export type SafetyProfile = z.infer<typeof SafetyProfileSchema>;

export const TypographyModeSchema = z.enum([
  "none",
  "fixed_slogan",
  "replaceable_sample_name",
]);
export type TypographyMode = z.infer<typeof TypographyModeSchema>;

export const TemplateSlotSpecSchema = z.object({
  id: z.string().min(1).max(60),
  role: z.enum(["primary", "secondary", "owner", "companion"]),
  position: z.string().min(1).max(80),
  scale: z.enum(["large", "medium", "small"]).default("medium"),
  accessories: z.array(z.string().max(120)).max(8).default([]),
});
export type TemplateSlotSpec = z.infer<typeof TemplateSlotSpecSchema>;

export const DecorativeFigureSpecSchema = z.object({
  kind: z.string().min(1).max(80),
  position: z.string().min(1).max(80),
  action_or_props: z.string().min(1).max(160),
  requires_modest_drapery: z.boolean().default(false),
});
export type DecorativeFigureSpec = z.infer<typeof DecorativeFigureSpecSchema>;

export const TemplateManifestV2Schema = z.object({
  schema_version: z.literal(TEMPLATE_MANIFEST_SCHEMA_VERSION).default("2.0"),
  complexity_tier: ComplexityTierSchema,
  composition_mode: CompositionModeSchema,
  art_direction: z.object({
    style_family: StyleFamilySchema,
    medium_description: z.string().min(4).max(260),
    lighting: z.string().min(3).max(180),
    color_palette: z.string().min(3).max(180),
    style_unification: StyleUnificationModeSchema,
  }),
  camera_signature: z.object({
    lens: CameraLensTypeSchema,
    framing: FramingTypeSchema,
    perspective_description: z.string().min(4).max(280),
    expression_policy: ExpressionPolicySchema,
    pose_transfer: PoseTransferPolicySchema,
  }),
  subjects: z.object({
    expected_slots: z.number().int().min(1).max(6),
    min_count: z.number().int().min(1).max(6).default(1),
    max_count: z.number().int().min(1).max(6).default(4),
    allows_humans: z.boolean().default(false),
    species: z.literal("any").default("any"),
    slots: z.array(TemplateSlotSpecSchema).min(1).max(6),
  }),
  decorative_figures: z.array(DecorativeFigureSpecSchema).max(6).default([]),
  layout: z.object({
    panel_count: z.number().int().min(1).max(9).default(1),
    panel_structure: z.string().min(3).max(180),
    has_white_dividers: z.boolean().default(false),
    background_description: z.string().min(3).max(260),
  }),
  wardrobe_policy: z.object({
    is_bare_fur_default: z.boolean(),
    visible_items: z.array(z.string().max(180)).max(10).default([]),
    strip_customer_collars: z.boolean().default(true),
  }),
  typography: z.object({
    mode: TypographyModeSchema,
    text: z.string().max(80).nullable().default(null),
    placement: z.string().max(160).nullable().default(null),
  }),
  safety_profile: SafetyProfileSchema.default("standard"),
  print_output: z.object({
    aspect_ratio: z.enum(["2:3", "3:2", "4:5", "1:1"]).default("2:3"),
    full_bleed: z.boolean().default(true),
  }),
});

export type TemplateManifestV2 = z.infer<typeof TemplateManifestV2Schema>;

/**
 * Clasifica deterministamente el Nivel de Complejidad (1, 2 o 3) a partir de las
 * propiedades estructurales del manifiesto para alimentar al Model Router:
 * - Nivel 1 (Estándar): retrato simple de 1 mascota, lente normal, 1 panel, sin figuras decorativas.
 * - Nivel 2 (Complejo): múltiples mascotas, humano+mascota, vestuario/accesorios o props elaborados.
 * - Nivel 3 (Especial): lente extremo/fisheye, collage multi-panel, figuras decorativas (querubines/estatuas)
 *   o perfil de seguridad especial.
 */
export function classifyComplexityTier(
  manifest: Pick<
    TemplateManifestV2,
    | "camera_signature"
    | "layout"
    | "subjects"
    | "decorative_figures"
    | "wardrobe_policy"
    | "safety_profile"
    | "composition_mode"
  >,
): ComplexityTier {
  const isExtremeLens =
    manifest.camera_signature.lens === "ultra_wide_fisheye" ||
    manifest.camera_signature.lens === "macro_closeup" ||
    manifest.camera_signature.lens === "peeking_dynamic";
  const isMultiPanel =
    manifest.layout.panel_count >= 2 ||
    manifest.composition_mode === "multi_panel_repeat";
  const hasDecorativeFigures = manifest.decorative_figures.length > 0;
  const hasSpecialSafety = manifest.safety_profile !== "standard";
  const hasManySubjects = manifest.subjects.expected_slots >= 3;

  if (
    isExtremeLens ||
    isMultiPanel ||
    hasDecorativeFigures ||
    hasSpecialSafety ||
    hasManySubjects
  ) {
    return 3;
  }

  const isMultiOrHuman =
    manifest.subjects.expected_slots >= 2 || manifest.subjects.allows_humans;
  const hasWardrobeOrProps =
    !manifest.wardrobe_policy.is_bare_fur_default &&
    manifest.wardrobe_policy.visible_items.length > 0;
  const isNonStandardFraming =
    manifest.camera_signature.framing === "narrative_scene" ||
    manifest.camera_signature.framing === "extreme_closeup" ||
    manifest.camera_signature.lens !== "standard";

  if (isMultiOrHuman || hasWardrobeOrProps || isNonStandardFraming) {
    return 2;
  }

  return 1;
}

function cleanText(raw: string | null | undefined, fallback: string): string {
  const sanitized = sanitizeVisualSpecField(raw || "");
  return sanitized.length >= 3 ? sanitized : fallback;
}

/**
 * Sanitiza todos los campos textuales del manifiesto para garantizar 100% neutralidad
 * de especie/raza/pelaje y recalcula `complexity_tier` de forma consistente.
 */
export function normalizeTemplateManifest(
  raw: TemplateManifestV2,
): TemplateManifestV2 {
  const sanitized: TemplateManifestV2 = {
    ...raw,
    schema_version: TEMPLATE_MANIFEST_SCHEMA_VERSION,
    art_direction: {
      ...raw.art_direction,
      medium_description: cleanText(
        raw.art_direction.medium_description,
        "Faithfully mirror the exact artistic medium and brushwork of the design template.",
      ),
      lighting: cleanText(
        raw.art_direction.lighting,
        "Match the exact ambient lighting and brightness of the design template.",
      ),
      color_palette: cleanText(
        raw.art_direction.color_palette,
        "Preserve the exact color palette of the design template.",
      ),
    },
    camera_signature: {
      ...raw.camera_signature,
      perspective_description: cleanText(
        raw.camera_signature.perspective_description,
        "Match the exact camera lens, angle, and subject pose shown in the design template.",
      ),
    },
    subjects: {
      ...raw.subjects,
      slots: raw.subjects.slots.map((s) => ({
        ...s,
        position: cleanText(s.position, "center"),
        accessories: s.accessories
          .map((a) => sanitizeVisualSpecField(a))
          .filter((a) => a.length >= 2),
      })),
    },
    decorative_figures: raw.decorative_figures.map((df) => ({
      ...df,
      kind: df.kind.trim(),
      position: df.position.trim(),
      action_or_props: df.action_or_props.trim(),
    })),
    layout: {
      ...raw.layout,
      panel_structure: cleanText(
        raw.layout.panel_structure,
        "Single full-bleed portrait",
      ),
      background_description: cleanText(
        raw.layout.background_description,
        "Mirror the exact background scenery and tones of the design template.",
      ),
    },
    wardrobe_policy: {
      ...raw.wardrobe_policy,
      visible_items: raw.wardrobe_policy.visible_items
        .map((item) => sanitizeVisualSpecField(item))
        .filter((item) => item.length >= 2),
    },
    typography: {
      mode: raw.typography.mode,
      text: raw.typography.text?.trim() || null,
      placement: raw.typography.placement?.trim() || null,
    },
  };

  sanitized.complexity_tier = classifyComplexityTier(sanitized);
  return sanitized;
}

/**
 * Valida de forma segura un objeto JSON desconocido proveniente de PostgreSQL o API.
 */
export function parseTemplateManifest(raw: unknown): TemplateManifestV2 | null {
  if (!raw || typeof raw !== "object") return null;
  const parsed = TemplateManifestV2Schema.safeParse(raw);
  if (!parsed.success) return null;
  return normalizeTemplateManifest(parsed.data);
}

/**
 * Convierte un `TemplateManifestV2` al formato de texto compacto `[VISUAL_SPEC_V3]`
 * para retrocompatibilidad con cualquier consumidor legado (`style_blueprint`).
 */
export function manifestToVisualSpecV3(manifest: TemplateManifestV2): string {
  const decorativeSummary =
    manifest.decorative_figures.length > 0
      ? ` Decorative scene figures: ${manifest.decorative_figures
          .map((f) => `${f.kind} (${f.position}: ${f.action_or_props})`)
          .join("; ")}.`
      : "";
  const wardrobeText =
    manifest.wardrobe_policy.is_bare_fur_default ||
    manifest.wardrobe_policy.visible_items.length === 0
      ? "None — completely bare-fur subject(s) with zero clothing, collars, medallions, or props."
      : manifest.wardrobe_policy.visible_items.join("; ");
  const sampleText =
    manifest.typography.mode === "none"
      ? "None."
      : manifest.typography.mode === "fixed_slogan"
        ? `Fixed playful theme slogan "${manifest.typography.text || ""}" (${manifest.typography.placement || "preserve exact placement and style"}).`
        : `Sample pet name "${manifest.typography.text || ""}" (${manifest.typography.placement || "replace with customer pet name or remove cleanly"}).`;

  return formatTemplateVisualSpec({
    layout: `${manifest.layout.panel_structure} (${manifest.subjects.expected_slots} expected subject slot(s)).`,
    cameraPose: manifest.camera_signature.perspective_description,
    medium: `${manifest.art_direction.medium_description}. Lighting: ${manifest.art_direction.lighting}.`,
    background: `${manifest.layout.background_description}.${decorativeSummary}`,
    wardrobeAccessories: wardrobeText,
    sampleText,
  });
}

function inferStyleFamily(text: string): StyleFamily {
  const lower = text.toLowerCase();
  if (/\b(graphite|charcoal|pencil\s+drawing|sketch)\b/.test(lower)) {
    return "pencil_charcoal";
  }
  if (/\b(photo(?:graph(?:y|ic)?)?|studio\s+flash|photobooth|editorial\s+photo)\b/.test(lower)) {
    return "photography_editorial";
  }
  if (/\b(watercolor|watercolour|gouache)\b/.test(lower)) {
    return "watercolor_gouache";
  }
  if (/\b(pop\s*art|graphic\s+poster|screenprint|halftone|andy\s+warhol)\b/.test(lower)) {
    return "pop_art_graphic";
  }
  if (/\b(cartoon|pixar|disney|comic|anime|caricature)\b/.test(lower)) {
    return "cartoon_stylized";
  }
  if (/\b(vintage|retro|polaroid|sepia|1970s|1980s|magazine\s+cover)\b/.test(lower)) {
    return "vintage_retro";
  }
  if (/\b(renaissance|baroque|classical\s+oil|old\s+master|oil\s+painting)\b/.test(lower)) {
    return "classical_oil";
  }
  if (/\b(illustration|illustrated|painterly|acrylic|brushstroke|digital\s+painting)\b/.test(lower)) {
    return "illustration_painterly";
  }
  return "mixed_fine_art";
}

function inferCameraLens(text: string): CameraLensType {
  const lower = text.toLowerCase();
  if (/\b(fisheye|ultra[- ]wide|0\.5x|foreshortened\s+nose|huge\s+nose|big\s+nose|boop)\b/.test(lower)) {
    return "ultra_wide_fisheye";
  }
  if (/\b(peek|peeking|torn\s+paper|ripped\s+paper|looking\s+over)\b/.test(lower)) {
    return "peeking_dynamic";
  }
  if (/\b(macro|extreme\s+close[- ]?up)\b/.test(lower)) {
    return "macro_closeup";
  }
  if (/\b(overhead|top[- ]down|bird['’]?s\s+eye|looking\s+up\s+from\s+above)\b/.test(lower)) {
    return "overhead";
  }
  if (/\b(low\s+angle|upward\s+angle|worm['’]?s\s+eye)\b/.test(lower)) {
    return "low_angle";
  }
  return "standard";
}

/**
 * Puente instantáneo (0 ms, $0) que convierte cualquier plantilla con `[VISUAL_SPEC_V3]`
 * o metadatos legados en un `TemplateManifestV2` válido mientras se hidrata el JSON nativo.
 */
export function buildManifestFromVisualSpecV3(params: {
  name: string;
  styleBlueprint?: string | null;
  prompt?: string | null;
  subjectMode?: SubjectMode;
  petSlots?: 1 | 2;
}): TemplateManifestV2 {
  const parsed = parseTemplateVisualSpec(params.styleBlueprint);
  const combined = [
    params.name,
    params.styleBlueprint || "",
    params.prompt || "",
  ].join(" ");
  const lower = combined.toLowerCase();

  const panelMatch = combined.match(/\b(2x2|4-panel|3-panel|triptych|photobooth|photo\s+booth|collage|panel\s+grid|white\s+dividers)\b/i);
  const isMultiPanel = Boolean(panelMatch);
  const panelCount = /\b(2x2|4-panel|four[- ]panel)\b/i.test(combined)
    ? 4
    : /\b(3-panel|three[- ]panel|triptych)\b/i.test(combined)
      ? 3
      : isMultiPanel
        ? 4
        : 1;

  const allowsHumans =
    params.subjectMode === "owner_pet" || params.subjectMode === "couple_pet";
  const isStrictDuo =
    params.subjectMode === "duo_pets" ||
    allowsHumans ||
    params.petSlots === 2;

  const expectedSlots = isStrictDuo
    ? 2
    : /\b(4\s+subjects|four\s+subjects|4\s+dogs|4\s+pets)\b/i.test(combined)
      ? 4
      : /\b(3\s+subjects|three\s+subjects|3\s+pets)\b/i.test(combined)
        ? 3
        : /\b(2\s+subjects|two\s+subjects|pair\s+of)\b/i.test(combined) ||
            params.subjectMode === "multi_pets"
          ? 2
          : 1;

  const compositionMode: CompositionMode = isMultiPanel
    ? "multi_panel_repeat"
    : isStrictDuo
      ? "strict_slots"
      : "single_scene_adapt";

  const styleFamily = inferStyleFamily(parsed?.medium || combined);
  const styleUnification: StyleUnificationMode =
    styleFamily === "photography_editorial"
      ? "cinematic_relight"
      : "full_re_render_no_photo_cutout";

  const lens = inferCameraLens(parsed?.cameraPose || combined);
  const hasCherubs = /\b(cherub(?:s|ic)?|querub[ií]n(?:es)?|putti|cupid(?:s)?)\b/i.test(
    combined,
  );
  const hasBath = /\b(bath|bathtub|bubble\s+bath|shower|tina|bañera|spa)\b/i.test(
    combined,
  );
  const safetyProfile: SafetyProfile = hasCherubs
    ? "classical_drapery"
    : hasBath
      ? "wholesome_bath"
      : "standard";

  const decorativeFigures: DecorativeFigureSpec[] = hasCherubs
    ? [
        {
          kind: "winged Renaissance cherubs/angels",
          position: "surrounding the central subject",
          action_or_props:
            "holding classical royal props (crown, pitcher, basin) from the template",
          requires_modest_drapery: true,
        },
      ]
    : [];

  const rawWardrobe = parsed?.wardrobeAccessories || "";
  const isBareFur =
    !rawWardrobe ||
    /^none\b/i.test(rawWardrobe.trim()) ||
    /\bcompletely\s+bare-fur\b/i.test(rawWardrobe);
  const visibleItems = isBareFur
    ? []
    : [sanitizeVisualSpecField(rawWardrobe)].filter(Boolean);

  const rawText = (parsed?.sampleText || "").trim();
  let typographyMode: TypographyMode = "none";
  let typographyText: string | null = null;
  if (rawText && !/^none\.?$/i.test(rawText)) {
    const quoted = rawText.match(/['"“]([^'"”]{1,40})['"”]/);
    typographyText = quoted ? quoted[1].trim() : null;
    const isLikelySamplePetName =
      /\b(sample\s+pet\s+name|pet\s+name|replace\s+with|remove\s+if\s+no\s+name|cookie|oliver|luna|milo|bella|charlie|max|coco|rocky|daisy|lucy|buddy|simba|nala|leo|toby|lola)\b/i.test(
        `${rawText} ${typographyText || ""}`,
      );
    const isClearlyFixedSlogan =
      !isLikelySamplePetName &&
      (/\b(fixed|slogan|sign|boop|kisses|vogue|dogue|catue|woof|meow|love|home|paws|news|times|daily|royal|king|queen|spa|relax|club|studio|cafe|bar|cocktail|beach|summer|party|hollywood|wanted|guilty|best|good\s+boy|good\s+girl)\b/i.test(
        `${rawText} ${typographyText || ""}`,
      ) ||
        Boolean(typographyText && /[!?.]/.test(typographyText)));

    if (isLikelySamplePetName) {
      typographyMode = "replaceable_sample_name";
    } else if (isClearlyFixedSlogan) {
      typographyMode = "fixed_slogan";
    } else if (typographyText) {
      typographyMode = "replaceable_sample_name";
    }
  }

  const slots: TemplateSlotSpec[] = [];
  if (allowsHumans) {
    slots.push(
      {
        id: "owner_primary",
        role: "owner",
        position: "left or upper framing",
        scale: "large",
        accessories: [],
      },
      {
        id: "pet_companion",
        role: "primary",
        position: "right or foreground alongside owner",
        scale: "medium",
        accessories: [],
      },
    );
  } else {
    for (let i = 0; i < expectedSlots; i++) {
      slots.push({
        id: i === 0 ? "main_subject" : `companion_${i}`,
        role: i === 0 ? "primary" : "secondary",
        position:
          expectedSlots === 1
            ? "center"
            : i === 0
              ? "center_or_left"
              : i === 1
                ? "right"
                : `side_slot_${i}`,
        scale: i === 0 ? "large" : "medium",
        accessories: [],
      });
    }
  }

  const isDynamicPose = requiresDynamicReposing(params.styleBlueprint);

  return normalizeTemplateManifest({
    schema_version: TEMPLATE_MANIFEST_SCHEMA_VERSION,
    complexity_tier: 1,
    composition_mode: compositionMode,
    art_direction: {
      style_family: styleFamily,
      medium_description:
        parsed?.medium ||
        "Mirror the exact artistic medium, brushwork, and surface finish of the design template.",
      lighting:
        /\b(warm|soft|bright|dramatic|golden|studio)\b/i.test(combined)
          ? cleanText(parsed?.medium || parsed?.background || "", "Match template lighting exactly.")
          : "Match the exact ambient lighting and brightness of the design template.",
      color_palette: cleanText(
        parsed?.background || "",
        "Match the exact vibrant color palette of the design template.",
      ),
      style_unification: styleUnification,
    },
    camera_signature: {
      lens,
      framing: isMultiPanel
        ? "multi_panel_grid"
        : lens === "ultra_wide_fisheye" || lens === "macro_closeup"
          ? "extreme_closeup"
          : hasCherubs
            ? "narrative_scene"
            : "chest_up",
      perspective_description:
        parsed?.cameraPose ||
        "Match the exact camera lens, framing, head angle, and subject pose of the design template.",
      expression_policy:
        isDynamicPose || lens !== "standard" || isMultiPanel
          ? "template_first"
          : "template_first",
      pose_transfer: isDynamicPose || isMultiPanel ? "strict" : "adaptive",
    },
    subjects: {
      expected_slots: expectedSlots,
      min_count: 1,
      max_count: Math.max(expectedSlots, 4),
      allows_humans: allowsHumans,
      species: "any",
      slots,
    },
    decorative_figures: decorativeFigures,
    layout: {
      panel_count: panelCount,
      panel_structure:
        parsed?.layout ||
        (isMultiPanel
          ? `${panelCount}-panel collage grid with crisp white dividers`
          : "Single full-bleed portrait"),
      has_white_dividers:
        isMultiPanel || /\bwhite\s+dividers|white\s+gutters\b/i.test(lower),
      background_description:
        parsed?.background ||
        "Match the exact background scenery, colors, and atmosphere of the design template.",
    },
    wardrobe_policy: {
      is_bare_fur_default: isBareFur,
      visible_items: visibleItems,
      strip_customer_collars: true,
    },
    typography: {
      mode: typographyMode,
      text: typographyText,
      placement: rawText && typographyMode !== "none" ? rawText : null,
    },
    safety_profile: safetyProfile,
    print_output: {
      aspect_ratio: "2:3",
      full_bleed: true,
    },
  });
}
