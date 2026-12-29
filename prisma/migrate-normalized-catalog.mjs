import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

function round2(n) {
  return Math.round((Number(n) + Number.EPSILON) * 100) / 100;
}

function serializeVariantUrls(lifestyleUrl, variantUrls) {
  const arr = [];
  const pushUnique = (u) => {
    if (typeof u === "string" && u.trim() && !arr.includes(u.trim())) {
      arr.push(u.trim());
    }
  };
  if (Array.isArray(variantUrls)) {
    for (const v of variantUrls) pushUnique(v);
  }
  if (typeof lifestyleUrl === "string" && lifestyleUrl.trim()) {
    const trimmed = lifestyleUrl.trim();
    if (trimmed.startsWith("[")) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) {
          for (const v of parsed) pushUnique(v);
        }
      } catch {
        pushUnique(trimmed);
      }
    } else {
      pushUnique(trimmed);
    }
  }
  if (arr.length === 0) return null;
  if (arr.length === 1) return arr[0];
  return JSON.stringify(arr);
}

async function main() {
  console.log("=== Apolena Normalized Catalog Migration ===");

  const products = await prisma.product.findMany();
  const wallArt = products.find(
    (p) =>
      p.slug === "cuadros-personalizados" ||
      p.slug === "personalized-wall-art",
  );
  const duoProd = products.find(
    (p) => p.slug === "cuadros-duo" || p.product_type === "cuadros_duo",
  );

  if (!wallArt) {
    throw new Error("Base product cuadros-personalizados not found.");
  }

  const baseCfg =
    wallArt.customization_config &&
    typeof wallArt.customization_config === "object"
      ? wallArt.customization_config
      : {};

  // 1. Seed / upsert catalog_sizes from base product (if not already empty)
  const existingSizesCount = await prisma.catalogSize.count();
  const sourceSizes = Array.isArray(baseCfg.sizes) ? baseCfg.sizes : [];
  if (sourceSizes.length > 0) {
    for (let idx = 0; idx < sourceSizes.length; idx++) {
      const s = sourceSizes[idx];
      if (!s || !s.id) continue;
      await prisma.catalogSize.upsert({
        where: { id: String(s.id) },
        update: {
          tier: String(s.tier || s.label || "Estándar"),
          label: String(s.label || s.cmDimensions || s.id),
          cm_dimensions: String(s.cmDimensions || ""),
          inch_dimensions: String(s.inchDimensions || ""),
          width_px: Number(s.baseWidthPx ?? s.widthPx) || 2362,
          height_px: Number(s.baseHeightPx ?? s.heightPx) || 3543,
          dpi: Number(s.dpi) || 300,
          recommended_use: String(s.recommendedUse || ""),
          price_pen: round2(s.pricePen ?? 160),
          compare_at_price_pen:
            typeof s.compareAtPricePen === "number"
              ? round2(s.compareAtPricePen)
              : null,
          is_available: s.isAvailable !== false,
          position: idx,
        },
        create: {
          id: String(s.id),
          tier: String(s.tier || s.label || "Estándar"),
          label: String(s.label || s.cmDimensions || s.id),
          cm_dimensions: String(s.cmDimensions || ""),
          inch_dimensions: String(s.inchDimensions || ""),
          width_px: Number(s.baseWidthPx ?? s.widthPx) || 2362,
          height_px: Number(s.baseHeightPx ?? s.heightPx) || 3543,
          dpi: Number(s.dpi) || 300,
          recommended_use: String(s.recommendedUse || ""),
          price_pen: round2(s.pricePen ?? 160),
          compare_at_price_pen:
            typeof s.compareAtPricePen === "number"
              ? round2(s.compareAtPricePen)
              : null,
          is_available: s.isAvailable !== false,
          position: idx,
        },
      });
    }
    console.log(`Migrated ${sourceSizes.length} sizes -> catalog_sizes`);
  } else {
    console.log(
      `catalog_sizes already populated (${existingSizesCount} rows); skipping size seed.`,
    );
  }

  // 2. Seed / upsert catalog_frames from base product
  const sourceFrames = Array.isArray(baseCfg.frames) ? baseCfg.frames : [];
  if (sourceFrames.length > 0) {
    for (let idx = 0; idx < sourceFrames.length; idx++) {
      const f = sourceFrames[idx];
      if (!f || !f.id) continue;
      const imgs = Array.isArray(f.images)
        ? f.images.filter((u) => typeof u === "string" && u.trim())
        : f.imageUrl
          ? [f.imageUrl]
          : [];
      await prisma.catalogFrame.upsert({
        where: { id: String(f.id) },
        update: {
          name: String(f.name || f.id),
          description: f.description ? String(f.description) : null,
          price_modifier_pen: round2(f.priceModifierPen ?? 0),
          color_hex: String(f.colorHex || "#1C1917"),
          image_url: f.imageUrl || imgs[0] || null,
          images: imgs,
          is_available: f.isAvailable !== false,
          position: idx,
        },
        create: {
          id: String(f.id),
          name: String(f.name || f.id),
          description: f.description ? String(f.description) : null,
          price_modifier_pen: round2(f.priceModifierPen ?? 0),
          color_hex: String(f.colorHex || "#1C1917"),
          image_url: f.imageUrl || imgs[0] || null,
          images: imgs,
          is_available: f.isAvailable !== false,
          position: idx,
        },
      });
    }
    console.log(`Migrated ${sourceFrames.length} frames -> catalog_frames`);
  }

  // 3. Seed / upsert catalog_finishes from base product
  const sourceFinishes = Array.isArray(baseCfg.finishes)
    ? baseCfg.finishes
    : [];
  if (sourceFinishes.length > 0) {
    for (let idx = 0; idx < sourceFinishes.length; idx++) {
      const fin = sourceFinishes[idx];
      if (!fin || !fin.id) continue;
      await prisma.catalogFinish.upsert({
        where: { id: String(fin.id) },
        update: {
          name: String(fin.name || fin.id),
          description: fin.description ? String(fin.description) : null,
          price_modifier_pen: round2(fin.priceModifierPen ?? 0),
          is_available: fin.isAvailable !== false,
          position: idx,
        },
        create: {
          id: String(fin.id),
          name: String(fin.name || fin.id),
          description: fin.description ? String(fin.description) : null,
          price_modifier_pen: round2(fin.priceModifierPen ?? 0),
          is_available: fin.isAvailable !== false,
          position: idx,
        },
      });
    }
    console.log(`Migrated ${sourceFinishes.length} finishes -> catalog_finishes`);
  }

  // 4. Migrate Duo characters from products[cuadros-duo].customization_config.characters -> character_templates
  const duoCfg =
    duoProd?.customization_config &&
    typeof duoProd.customization_config === "object"
      ? duoProd.customization_config
      : {};
  const duoChars = Array.isArray(duoCfg.characters) ? duoCfg.characters : [];
  if (duoChars.length > 0) {
    for (let idx = 0; idx < duoChars.length; idx++) {
      const ch = duoChars[idx];
      if (!ch || !ch.id) continue;
      const slug = String(ch.id).trim();
      const lifestyleVal =
        serializeVariantUrls(ch.lifestylePreviewUrl, ch.variantPreviewUrls) ||
        ch.characterImageUrl ||
        null;
      await prisma.characterTemplate.upsert({
        where: { slug },
        update: {
          name: String(ch.name || slug),
          character_title: ch.characterTitle || null,
          category: String(ch.category || "Tradición"),
          universe: String(ch.universe || "Colección Dúo Perú"),
          description: ch.description || null,
          character_image_url: String(
            ch.characterImageUrl || ch.fusionSampleUrl || "",
          ),
          mask_url: ch.maskUrl || "/masks/default-mask.png",
          fusion_sample_url: ch.fusionSampleUrl || ch.characterImageUrl || null,
          lifestyle_preview_url: lifestyleVal,
          accent_color: ch.accentColor || "bg-amber-700",
          tag_color:
            ch.tagColor || "bg-white/95 text-stone-900 border-amber-200",
          prompt: ch.prompt || "",
          negative_prompt:
            ch.negativePrompt ||
            "cropped ears, frame, watermark, text, single pet",
          subject_mode: "duo_pets",
          art_mode: ch.artMode || "scene_fusion",
          audience_tags:
            Array.isArray(ch.audienceTags) && ch.audienceTags.length > 0
              ? ch.audienceTags
              : ["duo_pets", "dogs", "cats"],
          price_tier: "duo",
          supports_pet_name: ch.supportsPetName !== false,
          supports_dedication: Boolean(ch.supportsDedication),
          slot_labels: ch.slotLabels || {
            left: "Izquierda",
            right: "Derecha",
          },
          style_blueprint: ch.styleBlueprint || null,
          is_featured: Boolean(ch.isFeatured),
          is_new: ch.isNew !== false,
          is_available: ch.isAvailable !== false,
          position: idx,
        },
        create: {
          slug,
          name: String(ch.name || slug),
          character_title: ch.characterTitle || null,
          category: String(ch.category || "Tradición"),
          universe: String(ch.universe || "Colección Dúo Perú"),
          description: ch.description || null,
          character_image_url: String(
            ch.characterImageUrl || ch.fusionSampleUrl || "",
          ),
          mask_url: ch.maskUrl || "/masks/default-mask.png",
          fusion_sample_url: ch.fusionSampleUrl || ch.characterImageUrl || null,
          lifestyle_preview_url: lifestyleVal,
          accent_color: ch.accentColor || "bg-amber-700",
          tag_color:
            ch.tagColor || "bg-white/95 text-stone-900 border-amber-200",
          prompt: ch.prompt || "",
          negative_prompt:
            ch.negativePrompt ||
            "cropped ears, frame, watermark, text, single pet",
          subject_mode: "duo_pets",
          art_mode: ch.artMode || "scene_fusion",
          audience_tags:
            Array.isArray(ch.audienceTags) && ch.audienceTags.length > 0
              ? ch.audienceTags
              : ["duo_pets", "dogs", "cats"],
          price_tier: "duo",
          supports_pet_name: ch.supportsPetName !== false,
          supports_dedication: Boolean(ch.supportsDedication),
          slot_labels: ch.slotLabels || {
            left: "Izquierda",
            right: "Derecha",
          },
          style_blueprint: ch.styleBlueprint || null,
          is_featured: Boolean(ch.isFeatured),
          is_new: ch.isNew !== false,
          is_available: ch.isAvailable !== false,
          position: idx,
        },
      });
    }
    console.log(
      `Migrated ${duoChars.length} Duo designs -> character_templates`,
    );
  }

  // 5. Merge any temporary platform_settings["CHARACTER_TEMPLATE_METADATA"] into native columns, then remove sidecar key
  const metaSetting = await prisma.platformSetting
    .findUnique({ where: { key: "CHARACTER_TEMPLATE_METADATA" } })
    .catch(() => null);
  if (
    metaSetting?.value &&
    typeof metaSetting.value === "object" &&
    !Array.isArray(metaSetting.value)
  ) {
    for (const [slug, m] of Object.entries(metaSetting.value)) {
      if (!m || typeof m !== "object") continue;
      await prisma.characterTemplate
        .updateMany({
          where: { slug },
          data: {
            ...(m.subjectMode ? { subject_mode: String(m.subjectMode) } : {}),
            ...(m.artMode ? { art_mode: String(m.artMode) } : {}),
            ...(Array.isArray(m.audienceTags)
              ? { audience_tags: m.audienceTags }
              : {}),
            ...(m.priceTier ? { price_tier: String(m.priceTier) } : {}),
            ...(typeof m.supportsPetName === "boolean"
              ? { supports_pet_name: m.supportsPetName }
              : {}),
            ...(typeof m.supportsDedication === "boolean"
              ? { supports_dedication: m.supportsDedication }
              : {}),
            ...(m.slotLabels ? { slot_labels: m.slotLabels } : {}),
            ...(typeof m.styleBlueprint === "string"
              ? { style_blueprint: m.styleBlueprint || null }
              : {}),
            ...(typeof m.isFeatured === "boolean"
              ? { is_featured: m.isFeatured }
              : {}),
            ...(typeof m.isNew === "boolean" ? { is_new: m.isNew } : {}),
          },
        })
        .catch(() => {});
    }
    await prisma.platformSetting
      .delete({ where: { key: "CHARACTER_TEMPLATE_METADATA" } })
      .catch(() => {});
    console.log("Removed temporary CHARACTER_TEMPLATE_METADATA sidecar key.");
  }

  // 6. Migrate design categories into relational `catalog_categories` table (zero JSONB duplication)
  const slugifyCategory = (label) =>
    String(label || "")
      .trim()
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "") || "general";

  const seenCatNames = new Map(); // lower -> displayName
  const addCat = (raw) => {
    const clean = String(raw || "").trim();
    if (!clean) return;
    const key = clean.toLowerCase();
    if (!seenCatNames.has(key)) {
      seenCatNames.set(key, clean);
    }
  };

  for (const prod of products) {
    const cfg =
      prod.customization_config && typeof prod.customization_config === "object"
        ? prod.customization_config
        : {};
    if (Array.isArray(cfg.categories)) {
      for (const c of cfg.categories) addCat(c);
    }
  }
  const allTemplates = await prisma.characterTemplate.findMany({
    select: { id: true, category: true, compatible_categories: true },
    orderBy: { position: "asc" },
  });
  for (const tpl of allTemplates) {
    addCat(tpl.category);
    if (!Array.isArray(tpl.compatible_categories) || tpl.compatible_categories.length === 0) {
      await prisma.characterTemplate.update({
        where: { id: tpl.id },
        data: { compatible_categories: ["wall_art"] },
      });
    }
  }
  if (seenCatNames.size === 0) {
    ["Navidad", "Culturas", "Personajes", "Realeza", "Profesiones", "Tendencias"].forEach(addCat);
  }
  const existingCatCount = await prisma.catalogCategory.count();
  if (existingCatCount === 0) {
    const orderedCats = Array.from(seenCatNames.values());
    for (let idx = 0; idx < orderedCats.length; idx++) {
      const name = orderedCats[idx];
      const id = slugifyCategory(name);
      await prisma.catalogCategory.upsert({
        where: { id },
        update: { name, position: idx, is_active: true },
        create: { id, name, position: idx, is_active: true },
      });
    }
    console.log(`Migrated ${orderedCats.length} categories -> catalog_categories`);
  } else {
    console.log(`catalog_categories already populated (${existingCatCount} rows).`);
  }

  // 7. Deduplicate products.customization_config.pricingDiscount -> normalized `promotional_campaigns`
  const existingCampaignsCount = await prisma.promotionalCampaign.count();
  if (existingCampaignsCount === 0) {
    // Agrupar descuentos idénticos entre productos por firma
    const buckets = new Map();
    for (const prod of products) {
      const cfg =
        prod.customization_config && typeof prod.customization_config === "object"
          ? prod.customization_config
          : {};
      const disc = cfg.pricingDiscount;
      if (!disc || typeof disc !== "object" || !(Number(disc.value) > 0)) continue;
      const sig = JSON.stringify({
        label: String(disc.label || "Promoción").trim(),
        type: disc.type === "fixed" ? "fixed" : "percentage",
        value: round2(disc.value),
        scope: disc.scope === "selected" ? "selected" : "all",
        sizeIds: Array.isArray(disc.sizeIds) ? [...disc.sizeIds].sort() : [],
        endsAt: disc.endsAt ? String(disc.endsAt).slice(0, 10) : null,
        allowCouponStacking: Boolean(disc.allowCouponStacking),
        enabled: Boolean(disc.enabled),
      });
      if (!buckets.has(sig)) {
        buckets.set(sig, { disc, products: [] });
      }
      buckets.get(sig).products.push(prod);
    }

    const totalByFamily = new Map();
    for (const prod of products) {
      const fam = prod.category || "wall_art";
      totalByFamily.set(fam, (totalByFamily.get(fam) || 0) + 1);
    }

    for (const { disc, products: groupProds } of buckets.values()) {
      const matchedFamilies = Array.from(
        new Set(groupProds.map((p) => p.category || "wall_art")),
      );
      const coversFullFamilies = matchedFamilies.every(
        (fam) =>
          groupProds.filter((p) => (p.category || "wall_art") === fam).length ===
          (totalByFamily.get(fam) || 0),
      );
      const targetScope = coversFullFamilies ? "family" : "products";
      await prisma.promotionalCampaign.create({
        data: {
          name: String(disc.label || "Promoción de Temporada").trim(),
          type: disc.type === "fixed" ? "fixed" : "percentage",
          value: round2(disc.value),
          target_scope: targetScope,
          target_families: coversFullFamilies ? matchedFamilies : [],
          target_product_ids: coversFullFamilies
            ? []
            : groupProds.map((p) => p.id),
          size_scope: disc.scope === "selected" ? "selected" : "all",
          size_ids: Array.isArray(disc.sizeIds) ? disc.sizeIds : [],
          ends_at: disc.endsAt ? String(disc.endsAt).slice(0, 10) : null,
          allow_coupon_stacking: Boolean(disc.allowCouponStacking),
          is_active: Boolean(disc.enabled),
          priority: 10,
        },
      });
      console.log(
        `Migrated ${groupProds.length} product promos -> 1 PromotionalCampaign (${disc.label || "Promo"} -${disc.value}${disc.type === "fixed" ? " S/" : "%"}, scope=${targetScope}, families=${matchedFamilies.join(",")})`,
      );
    }
  } else {
    console.log(
      `promotional_campaigns already populated (${existingCampaignsCount} rows).`,
    );
  }

  // 8. Clean redundant JSONB arrays (and migrated pricingDiscount) from products.customization_config & stamp family capabilities
  const canonicalSizes = await prisma.catalogSize.findMany({
    orderBy: { position: "asc" },
  });
  const baseSizeMap = new Map(
    canonicalSizes.map((s) => [s.id, Number(s.price_pen)]),
  );

  for (const prod of products) {
    const cfg =
      prod.customization_config &&
      typeof prod.customization_config === "object"
        ? prod.customization_config
        : {};
    const prodSizes = Array.isArray(cfg.sizes) ? cfg.sizes : [];

    // Compute exact priceDeltaPen from active sizes if not already normalized
    let priceDeltaPen =
      typeof cfg.priceDeltaPen === "number" ? cfg.priceDeltaPen : 0;
    const sizePriceOverrides =
      cfg.sizePriceOverrides && typeof cfg.sizePriceOverrides === "object"
        ? { ...cfg.sizePriceOverrides }
        : {};

    if (prodSizes.length > 0) {
      const activeDeltas = [];
      for (const ps of prodSizes) {
        const basePrice = baseSizeMap.get(ps.id);
        if (typeof basePrice === "number" && ps.isAvailable !== false) {
          activeDeltas.push(round2(Number(ps.pricePen) - basePrice));
        }
      }
      if (activeDeltas.length > 0) {
        const counts = new Map();
        for (const d of activeDeltas) {
          counts.set(d, (counts.get(d) || 0) + 1);
        }
        priceDeltaPen = Array.from(counts.entries()).sort(
          (a, b) => b[1] - a[1],
        )[0][0];
      }

      for (const ps of prodSizes) {
        const baseRow = canonicalSizes.find((cs) => cs.id === ps.id);
        if (!baseRow) continue;
        const expectedPrice = round2(Number(baseRow.price_pen) + priceDeltaPen);
        const actualPrice = round2(Number(ps.pricePen));
        const expectedCompare =
          baseRow.compare_at_price_pen != null
            ? round2(Number(baseRow.compare_at_price_pen) + priceDeltaPen)
            : null;
        const actualCompare =
          typeof ps.compareAtPricePen === "number"
            ? round2(ps.compareAtPricePen)
            : null;
        const override = {};
        if (actualPrice !== expectedPrice) override.pricePen = actualPrice;
        if (
          actualCompare !== null &&
          expectedCompare !== null &&
          actualCompare !== expectedCompare
        ) {
          override.compareAtPricePen = actualCompare;
        }
        if ((ps.isAvailable !== false) !== baseRow.is_available) {
          override.isAvailable = ps.isAvailable !== false;
        }
        if (Object.keys(override).length > 0) {
          sizePriceOverrides[ps.id] = override;
        }
      }
    }

    const isWallArt = prod.category === "wall_art";
    const resolvedCreationMode =
      prod.slug === "fotolienzo"
        ? "photo_direct"
        : prod.slug === "retrato-a-lapiz"
          ? "ai_direct"
          : isWallArt
            ? "ai_templates"
            : prod.creation_mode || "artwork_reuse";
    const resolvedVariantSchema = isWallArt
      ? "wall_art_canvas"
      : prod.variant_schema || "option_groups";
    const resolvedFulfillmentType = isWallArt
      ? "physical_wall_art"
      : prod.category === "digital"
        ? "digital_only"
        : prod.fulfillment_type || "physical_merch";

    const leanConfig = {
      ...(isWallArt ? { priceDeltaPen } : {}),
      ...(isWallArt && Object.keys(sizePriceOverrides).length > 0
        ? { sizePriceOverrides }
        : {}),
    };

    await prisma.product.update({
      where: { id: prod.id },
      data: {
        variant_schema: resolvedVariantSchema,
        creation_mode: resolvedCreationMode,
        fulfillment_type: resolvedFulfillmentType,
        customization_config: leanConfig,
      },
    });
    console.log(
      `Normalized product ${prod.slug}: family=${prod.category}, variant_schema=${resolvedVariantSchema}, creation_mode=${resolvedCreationMode}, fulfillment=${resolvedFulfillmentType}, priceDeltaPen=${priceDeltaPen}`,
    );
  }

  // Final verification counts
  const [szCount, frCount, fnCount, catCount, chCount, duoChCount, grpCount, campCount] =
    await Promise.all([
      prisma.catalogSize.count(),
      prisma.catalogFrame.count(),
      prisma.catalogFinish.count(),
      prisma.catalogCategory.count(),
      prisma.characterTemplate.count(),
      prisma.characterTemplate.count({ where: { subject_mode: "duo_pets" } }),
      prisma.productOptionGroup.count(),
      prisma.promotionalCampaign.count(),
    ]);

  console.log("=== Migration Complete ===");
  console.log({
    catalog_sizes: szCount,
    catalog_frames: frCount,
    catalog_finishes: fnCount,
    catalog_categories: catCount,
    character_templates_total: chCount,
    character_templates_duo: duoChCount,
    product_option_groups: grpCount,
    promotional_campaigns: campCount,
  });
}

main()
  .catch((err) => {
    console.error("Migration error:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
