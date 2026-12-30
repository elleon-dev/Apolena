import type { CatalogCollectionPreset } from "@/lib/home-catalog-mix";

const ID_TO_SLUG: Record<string, string> = {
  bestsellers: "mas-vendidos",
  dogs: "perros",
  cats: "gatos",
  multi_pets: "multiples-mascotas",
  multi_mixed: "mascotas-mixtas",
  multi_dogs: "varios-perros",
  multi_cats: "varios-gatos",
  man_pet: "hombre-y-mascota",
  man_dog: "hombre-y-perro",
  man_cat: "hombre-y-gato",
  man_multi: "hombre-y-varias-mascotas",
  woman_pet: "mujer-y-mascota",
  woman_dog: "mujer-y-perro",
  woman_cat: "mujer-y-gato",
  woman_multi: "mujer-y-varias-mascotas",
  couple_pet: "pareja-y-mascota",
  couple_dog: "pareja-y-perro",
  couple_cat: "pareja-y-gato",
  couple_multi: "pareja-y-varias-mascotas",
  other_pets: "otras-mascotas",
};

const SLUG_TO_ID: Record<string, string> = Object.fromEntries(
  Object.entries(ID_TO_SLUG).map(([id, slug]) => [slug, id]),
);

export function toCatalogSlug(id: string): string {
  const clean = String(id || "").trim().toLowerCase();
  if (!clean) return "";
  return ID_TO_SLUG[clean] || clean.replace(/_/g, "-");
}

export function fromCatalogSlug(
  slug: string,
  knownIds?: Set<string>,
): string | null {
  const clean = String(slug || "").trim().toLowerCase();
  if (!clean) return null;
  if (SLUG_TO_ID[clean]) return SLUG_TO_ID[clean];
  if (ID_TO_SLUG[clean]) return clean;
  const underscored = clean.replace(/-/g, "_");
  if (knownIds?.has(clean)) return clean;
  if (knownIds?.has(underscored)) return underscored;
  return null;
}

export function buildCatalogCategoryHref(
  categoryId?: string | null,
  subcategoryId?: string | null,
): string {
  if (!categoryId || categoryId === "all") {
    return "/productos";
  }
  const catSlug = toCatalogSlug(categoryId);
  if (!catSlug) return "/productos";
  if (subcategoryId) {
    const subSlug = toCatalogSlug(subcategoryId);
    if (subSlug) return `/productos/${catSlug}/${subSlug}`;
  }
  return `/productos/${catSlug}`;
}

export interface ResolvedCatalogRoute {
  valid: boolean;
  collection: CatalogCollectionPreset;
  audience: string | null;
  subcategory: string | null;
  themeCategory: string | null;
}

export function resolveCatalogRouteFromSegments(
  segments: string[],
  dbCategories: Array<{ id: string; parent_id: string | null; name: string }>,
): ResolvedCatalogRoute {
  const knownIds = new Set(dbCategories.map((c) => c.id));
  const cleanSegs = segments.map((s) => decodeURIComponent(s).trim()).filter(Boolean);

  if (cleanSegs.length === 0) {
    return {
      valid: true,
      collection: "all",
      audience: null,
      subcategory: null,
      themeCategory: null,
    };
  }

  const first = cleanSegs[0].toLowerCase();

  // /products/mas-vendidos[/<category>[/<subcategory>]]
  if (first === "mas-vendidos" || first === "best-sellers") {
    if (cleanSegs.length === 1) {
      return {
        valid: true,
        collection: "bestsellers",
        audience: null,
        subcategory: null,
        themeCategory: null,
      };
    }
    const catId = fromCatalogSlug(cleanSegs[1], knownIds);
    if (!catId) {
      return {
        valid: false,
        collection: "all",
        audience: null,
        subcategory: null,
        themeCategory: null,
      };
    }
    const subId =
      cleanSegs.length >= 3 ? fromCatalogSlug(cleanSegs[2], knownIds) : null;
    if (cleanSegs.length >= 3 && !subId) {
      return {
        valid: false,
        collection: "all",
        audience: null,
        subcategory: null,
        themeCategory: null,
      };
    }
    return {
      valid: true,
      collection: "bestsellers",
      audience: catId,
      subcategory: subId,
      themeCategory: null,
    };
  }

  // /products/recien-anadido
  if (first === "recien-anadido" || first === "nuevos") {
    return {
      valid: true,
      collection: "new",
      audience: null,
      subcategory: null,
      themeCategory: null,
    };
  }

  // /productos/colecciones o /productos/coleccion/<nombre>
  if (first === "colecciones" || first === "coleccion") {
    return {
      valid: true,
      collection: "all",
      audience: null,
      subcategory: null,
      themeCategory: cleanSegs.length >= 2 ? cleanSegs[1] : "__collections__",
    };
  }

  // /products/<category>[/<subcategory>]
  const catId = fromCatalogSlug(cleanSegs[0], knownIds);
  if (!catId) {
    return {
      valid: false,
      collection: "all",
      audience: null,
      subcategory: null,
      themeCategory: null,
    };
  }

  if (cleanSegs.length === 1) {
    return {
      valid: true,
      collection: "all",
      audience: catId,
      subcategory: null,
      themeCategory: null,
    };
  }

  const subId = fromCatalogSlug(cleanSegs[1], knownIds);
  if (!subId) {
    return {
      valid: false,
      collection: "all",
      audience: null,
      subcategory: null,
      themeCategory: null,
    };
  }

  return {
    valid: true,
    collection: "all",
    audience: catId,
    subcategory: subId,
    themeCategory: null,
  };
}
