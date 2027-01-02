import type {
  ComplexityTier,
  SafetyProfile,
  TemplateManifestV2,
} from "@/lib/ai-engine/manifest-schema";
import {
  resolveAspectRatioFromDimensions,
  type EngineAspectRatio,
} from "@/lib/ai-engine/providers/types";
import type { RandomPetFallbackPayload } from "@/lib/ai-engine/random-pet-engine";
import type { SubjectAnalysisResult } from "@/lib/ai-engine/subject-intelligence";

export interface CompositionPlan {
  prompt: string;
  aspectRatio: EngineAspectRatio;
  includeCustomerPhotos: boolean;
  complexityTier: ComplexityTier;
  safetyProfile: SafetyProfile;
  effectivePetsCount: number;
  effectiveHumansCount: number;
  isRandomPetFallback: boolean;
  speciesAdaptationNote: string;
}

function buildSpeciesAdaptationNote(params: {
  speciesList: string[];
  allowsHumans: boolean;
}): string {
  const normalized = params.speciesList.map((s) => s.toLowerCase());
  const hasBird = normalized.some((s) =>
    /\b(bird|parrot|cockatiel|parakeet|macaw|owl|budgie|ave|loro)\b/.test(s),
  );
  const hasTurtleOrReptile = normalized.some((s) =>
    /\b(turtle|tortoise|reptile|lizard|iguana|gecko|chameleon|snake)\b/.test(s),
  );
  const hasSmallMammal = normalized.some((s) =>
    /\b(rabbit|bunny|guinea|hamster|ferret|chinchilla|hedgehog)\b/.test(s),
  );
  const hasCat = normalized.some((s) => s.includes("cat"));
  const hasDog = normalized.some((s) => s.includes("dog"));

  const notes: string[] = [];
  if (hasBird) {
    notes.push(
      "Avian anatomical adaptation: render natural feathers, beak, wings, and perched/standing avian posture fitting IMAGE 1's scene naturally — NEVER graft mammalian fur, snouts, or dog paws onto a bird.",
    );
  }
  if (hasTurtleOrReptile) {
    notes.push(
      "Reptilian anatomical adaptation: render authentic shell/scales, head shape, and natural reptile posture/scale fitting IMAGE 1's scene harmoniously without forcing incompatible mammalian poses.",
    );
  }
  if (hasSmallMammal) {
    notes.push(
      "Small-mammal anatomical adaptation: preserve authentic species anatomy (ears, nose, body proportion, dainty paws) adapted naturally to IMAGE 1's focal area and props.",
    );
  }
  if (hasCat && !hasDog) {
    notes.push(
      "Feline anatomy lock: all visible head, ears, muzzle, whiskers, neck, legs, and dainty paws MUST be 100% FELINE (discard any dog paws or canine snouts from IMAGE 1).",
    );
  } else if (hasDog && !hasCat) {
    notes.push(
      "Canine anatomy lock: every visible head, ear, snout, neck, and paw MUST match the exact dog breed naturally.",
    );
  }

  if (params.allowsHumans) {
    notes.push(
      "Preserve 100% realistic human facial likeness and anatomy alongside species-accurate pet anatomy.",
    );
  }

  return (
    notes.join(" ") ||
    "Adapt posture, scale, and anatomy naturally to each customer pet's exact species and breed while preserving IMAGE 1's artistic intent."
  );
}

function resolveVariationDirective(variationIndex: number): string | null {
  if (variationIndex <= 1) return null;
  if (variationIndex === 2) {
    return "VARIATION #2 DIRECTION: Keep 100% locked to IMAGE 1's exact camera lens, perspective, layout, and artistic medium while delivering a freshly painted execution with crisp luminous eye catchlights and refined brushwork.";
  }
  return `VARIATION #${variationIndex} DIRECTION: Keep 100% locked to IMAGE 1's exact camera lens, perspective distortion, pose choreography, layout/panels, and artistic brushwork while refreshing micro-details, warm studio catchlights, and natural facial balance.`;
}

/**
 * Composition Planner v2.0:
 * Traduce deterministamente `TemplateManifestV2` + `SubjectAnalysisResult` (o `RandomPetFallbackPayload`)
 * en un `CompositionPlan` quirúrgico, libre de contradicciones y 100% genérico para miles de plantillas.
 */
export function buildCompositionPlan(params: {
  templateName: string;
  manifest: TemplateManifestV2;
  subjectAnalysis: SubjectAnalysisResult;
  randomPetFallback?: RandomPetFallbackPayload | null;
  customerPhotoCount: number;
  hasExplicitSecondSlot?: boolean;
  isDualSlotHorizontal?: boolean;
  /** Dimensiones reales en píxeles de IMAGE 1 para respetar su proporción exacta (4:5, 3:4, 2:3, 1:1, etc.) sin estirar sujetos */
  templateDimensions?: { width: number; height: number } | null;
  customPrompt?: string | null;
  learnedDirectives?: string | null;
  qualityCorrectionNote?: string | null;
  variationIndex?: number;
  /** Si el proveedor actual es OpenAI, aplica túnicas clásicas proactivas a querubines para evitar moderation_blocked */
  applyProactiveClassicalDrapery?: boolean;
}): CompositionPlan {
  const {
    templateName,
    manifest,
    subjectAnalysis,
    randomPetFallback,
    customerPhotoCount,
    hasExplicitSecondSlot = false,
    isDualSlotHorizontal = false,
    templateDimensions = null,
    customPrompt,
    learnedDirectives,
    qualityCorrectionNote,
    variationIndex = 1,
    applyProactiveClassicalDrapery = false,
  } = params;

  const isRandomFallback = Boolean(randomPetFallback?.triggered);
  const includeCustomerPhotos = !isRandomFallback && customerPhotoCount > 0;

  const effectivePetsCount = isRandomFallback
    ? randomPetFallback!.pets.length
    : Math.max(1, subjectAnalysis.uniquePetsCount || customerPhotoCount);
  const effectiveHumansCount = isRandomFallback
    ? 0
    : subjectAnalysis.uniqueHumansCount;
  const effectiveAllowsHumans =
    manifest.subjects.allows_humans || effectiveHumansCount > 0;

  // Escalado dinámico de complejidad: si el usuario sube >= 3 mascotas o humano+mascota sobre una plantilla Nivel 1,
  // promovemos la complejidad automáticamente para que el Model Router use el modelo flagship.
  let complexityTier: ComplexityTier = manifest.complexity_tier;
  if (effectivePetsCount >= 3 || (effectiveHumansCount > 0 && effectivePetsCount >= 2)) {
    complexityTier = 3;
  } else if (
    complexityTier === 1 &&
    (effectivePetsCount >= 2 || effectiveHumansCount >= 1)
  ) {
    complexityTier = 2;
  }

  const speciesList = isRandomFallback
    ? randomPetFallback!.pets.map((p) => p.species)
    : subjectAnalysis.pets.length > 0
      ? subjectAnalysis.pets.map((p) => p.species)
      : [subjectAnalysis.primarySpecies];

  const speciesAdaptationNote = buildSpeciesAdaptationNote({
    speciesList,
    allowsHumans: effectiveAllowsHumans,
  });

  const customerImagesLabel = includeCustomerPhotos
    ? customerPhotoCount > 1
      ? `IMAGES 2 through ${1 + customerPhotoCount}`
      : "IMAGE 2"
    : "the SUBJECT PROFILE below";

  const isMultiPanel =
    manifest.composition_mode === "multi_panel_repeat" ||
    manifest.layout.panel_count >= 2;

  // 1. Asignación clara de sujetos y prevención de clonado vs repetición multi-panel
  const hasFewerPetsThanSlots =
    !isMultiPanel &&
    manifest.composition_mode === "single_scene_adapt" &&
    effectiveHumansCount === 0 &&
    effectivePetsCount < manifest.subjects.expected_slots;
  const extraSlotsToErase = hasFewerPetsThanSlots
    ? manifest.subjects.expected_slots - effectivePetsCount
    : 0;

  let subjectAssignment: string;
  if (isRandomFallback) {
    subjectAssignment = `the exact sample pet(s) described in the SUBJECT PROFILE below (${effectivePetsCount} pet(s), ZERO portrait owners${isMultiPanel ? ` — repeat across all ${manifest.layout.panel_count} panels in distinct poses` : ` — render EXACTLY ${effectivePetsCount} pet(s) total with zero extra clones`})`;
  } else if (hasExplicitSecondSlot && manifest.composition_mode === "strict_slots") {
    subjectAssignment = manifest.subjects.allows_humans
      ? "IMAGE 2 (customer person(s)) and IMAGE 3 (customer pet(s)) mapped cleanly into IMAGE 1's exact human and pet slots"
      : "IMAGE 2 (LEFT pet) and IMAGE 3 (RIGHT pet) mapped into IMAGE 1's exact LEFT and RIGHT subject slots without blending traits";
  } else if (effectiveHumansCount === 0) {
    const countRule = isMultiPanel
      ? `repeat ONLY the customer's ${effectivePetsCount} unique pet(s) across ALL ${manifest.layout.panel_count} panels in distinct playful poses matching each panel`
      : hasFewerPetsThanSlots
        ? `CRITICAL COUNT ADAPTATION: IMAGE 1 shows ${manifest.subjects.expected_slots} sample animals, but this artwork MUST depict ONLY ${effectivePetsCount} animal(s) total! COMPLETELY ERASE the other ${extraSlotsToErase} sample animal(s) from IMAGE 1 and seamlessly paint over their space with IMAGE 1's background scenery so ONLY the customer's ${effectivePetsCount} pet(s) appear as the central hero(es) — NEVER leave extra sample pets and NEVER clone the customer's pet`
        : `render EXACTLY ${effectivePetsCount} pet(s) total in the scene — NEVER clone/duplicate a single pet into extra copies and NEVER leave extra sample pets or portrait owners from IMAGE 1`;
    subjectAssignment = `${customerImagesLabel} (EXACTLY ${effectivePetsCount} customer pet(s), ZERO portrait owners — ${countRule})`;
  } else {
    subjectAssignment = `${customerImagesLabel} (EXACTLY ${effectiveHumansCount} customer human(s) and ${effectivePetsCount} customer pet(s) — include ALL of them cleanly with ZERO sample people or sample animals left from IMAGE 1)`;
  }

  const multiAngleNote =
    includeCustomerPhotos && !hasExplicitSecondSlot && customerPhotoCount > 1
      ? ` Multi-photo guidance: if ${customerImagesLabel} show multiple angles of the same subject, synthesize them for facial accuracy; if they show distinct individuals, map each unique subject into its own slot in IMAGE 1.`
      : "";

  // 2. Regla de unificación de estilo y pincelada (cero recortes fotográficos)
  const styleUnificationRule =
    manifest.art_direction.style_unification === "cinematic_relight"
      ? `1. SEAMLESS PHOTOGRAPHIC & LIGHTING UNIFICATION: Seamlessly relight, color-grade, and lens-match every subject directly into IMAGE 1's exact visual pixels, lighting, film grain, and color palette so the whole image looks captured in one real camera shot.`
      : `1. COMPLETE ARTISTIC STYLE & BRUSHWORK UNIFICATION (ZERO PHOTO CUT-OUTS): Re-render EVERY subject FROM SCRATCH matching IMAGE 1's exact visible pixels, brushwork smoothness, paint texture, lighting, and color palette (IMAGE 1's actual pixels always take visual priority over text descriptions — never switch IMAGE 1's finish into another medium). EVERY pixel of every subject MUST be 100% painted/illustrated — NEVER paste raw photographic fur, camera noise, or real-photo faces onto painted art!`;

  // 3. Regla de lente, perspectiva, pose y expresión
  const cameraPoseRule = `2. EXACT CAMERA LENS, PERSPECTIVE & EXPRESSION SWAP (${manifest.camera_signature.lens.toUpperCase()} / ${manifest.camera_signature.pose_transfer.toUpperCase()}): Mirror IMAGE 1's exact framing (${manifest.camera_signature.framing}) and camera perspective: ${manifest.camera_signature.perspective_description}. ${
    manifest.camera_signature.expression_policy === "template_first"
      ? "Adopt IMAGE 1's playful expression/mouth state (e.g., closed mouth, upward soulful gaze, or candid panel expressions) — COMPLETELY DISCARD the customer photo(s)' original static posture, open mouth / panting tongue / slobber, camera distance, background, and everyday collars/harnesses/leashes."
      : "Preserve natural subject expression while adapting head angle, scale, and lighting into IMAGE 1 and stripping everyday leashes/harnesses."
  }`;

  // 4. Regla de identidad y adaptación anatómica por especie
  const identityAnatomyRule = `3. EXACT IDENTITY, NATURAL PROPORTIONS & SPECIES ADAPTATION (ZERO SAMPLE BLEED / ZERO STRETCHING): Replace ONLY IMAGE 1's sample editable subject(s) with ${includeCustomerPhotos ? `the exact subject(s) from ${customerImagesLabel}` : "the exact subject(s) specified below"} — ZERO trace of IMAGE 1's sample animal face, breed, or fur coat may remain. Preserve natural, unstretched facial and body proportions matching IMAGE 1's scale (NEVER horizontally squish, elongate, or make pets or people look artificially skinny or vertically stretched). ${speciesAdaptationNote}`;

  // 5. Regla de layout, figuras decorativas, vestuario, tipografía e imprenta full-bleed
  const panelRule = isMultiPanel
    ? `Preserve IMAGE 1's EXACT ${manifest.layout.panel_count}-panel structure (${manifest.layout.panel_structure}${manifest.layout.has_white_dividers ? ", keeping crisp white panel dividers intact" : ""}) — NEVER collapse a multi-panel collage into a single portrait!`
    : `Preserve IMAGE 1's exact background (${manifest.layout.background_description}) and single-canvas layout (${manifest.layout.panel_structure}).`;

  const decorativeRule =
    manifest.decorative_figures.length > 0
      ? ` PRESERVE ALL DECORATIVE THEME FIGURES: ${manifest.decorative_figures
          .map(
            (df) =>
              `${df.kind} (${df.position}: ${df.action_or_props})${
                applyProactiveClassicalDrapery && df.requires_modest_drapery
                  ? " — dressed modestly in flowing cream-white classical silk robes/tunics covering shoulders to ankles"
                  : ""
              }`,
          )
          .join("; ")} — NEVER delete decorative theme figures or confuse them with extra pets!`
      : "";

  const wardrobeRule =
    manifest.wardrobe_policy.is_bare_fur_default ||
    manifest.wardrobe_policy.visible_items.length === 0
      ? "Keep subjects 100% bare-fur matching IMAGE 1 — NEVER invent unshown collars, medallions, hats, or outfits."
      : `Keep EVERY visible outfit/accessory/prop from IMAGE 1 in matching colors and slots (${manifest.wardrobe_policy.visible_items.join("; ")}) — NEVER omit visible accessories and NEVER invent unshown ones.`;

  const typographyRule =
    manifest.typography.mode === "fixed_slogan"
      ? `Keep ONLY the fixed theme slogan "${manifest.typography.text || ""}" cleanly (${manifest.typography.placement || "same placement & style as IMAGE 1"}). Never add any extra text, title bar, or caption.`
      : manifest.typography.mode === "replaceable_sample_name"
        ? `Cleanly paint over and REMOVE IMAGE 1's sample pet name ("${manifest.typography.text || "sample name"}") using matching background color/texture unless the customer explicitly requested a name below. Never add any bottom title bar or caption.`
        : "Remove any sample pet name headline (such as 'COOKIE', 'OLIVER', or 'LUNA') cleanly with matching background unless requested, and NEVER add any text, caption, or bottom title bar.";

  const layoutWardrobeRule = `4. LAYOUT, DECORATIVE ELEMENTS, WARDROBE & PRINT-READY FINISH: ${panelRule}${decorativeRule} ${wardrobeRule} ${typographyRule} Output flat full-bleed 2D artwork matching IMAGE 1's exact crop (NO picture frame, NO rounded border corners, NO wall mockup, NO watermark).`;

  const swatchText = isRandomFallback
    ? randomPetFallback!.compactSwatch
    : subjectAnalysis.compactSwatch;

  const extraBlocks: string[] = [];
  if (swatchText) {
    extraBlocks.push(
      `SUBJECT BIOLOGICAL IDENTITY SWATCH (IGNORE ORIGINAL PHOTO POSE, EXPRESSION & COLLARS):\n${swatchText}`,
    );
  }
  if (learnedDirectives?.trim()) {
    extraBlocks.push(learnedDirectives.trim());
  }
  const variationNote = resolveVariationDirective(variationIndex);
  if (variationNote) {
    extraBlocks.push(variationNote);
  }
  if (customPrompt?.trim()) {
    extraBlocks.push(
      `USER EXPLICIT CUSTOMIZATION REQUEST (HIGH PRIORITY — MUST BE CLEARLY VISIBLE):\n"${customPrompt.trim()}"\nApply cleanly inside IMAGE 1's exact artistic style while preserving 100% subject likeness.`,
    );
  }
  if (qualityCorrectionNote?.trim()) {
    extraBlocks.push(
      `QUALITY CONTROL REFINEMENT (HIGH PRIORITY — FIX THIS SPECIFIC ISSUE):\n${qualityCorrectionNote.trim()}`,
    );
  }

  const prompt = [
    `Re-create IMAGE 1 by rendering ${subjectAssignment} directly into IMAGE 1's EXACT artistic style, silhouette, camera lens, perspective distortion, pose, expressions, layout/panels, lighting, background, and accessories.${multiAngleNote}`,
    "",
    "CRITICAL EXECUTION RULES:",
    styleUnificationRule,
    cameraPoseRule,
    identityAnatomyRule,
    layoutWardrobeRule,
    ...(extraBlocks.length > 0 ? ["", ...extraBlocks] : []),
  ].join("\n");

  const aspectRatio: EngineAspectRatio = isDualSlotHorizontal
    ? "3:2"
    : templateDimensions
      ? resolveAspectRatioFromDimensions(
          templateDimensions.width,
          templateDimensions.height,
          manifest.print_output.aspect_ratio === "3:2" ? "3:2" : "4:5",
        )
      : manifest.print_output.aspect_ratio === "3:2"
        ? "3:2"
        : "4:5";

  return {
    prompt,
    aspectRatio,
    includeCustomerPhotos,
    complexityTier,
    safetyProfile: manifest.safety_profile,
    effectivePetsCount,
    effectiveHumansCount,
    isRandomPetFallback: isRandomFallback,
    speciesAdaptationNote,
  };
}
