import type { FamousCharacter } from "@/data/characters";
import { inferCharacterCategory } from "@/lib/character-categories";
import { resolveHomeCarouselVariantGallery } from "@/lib/character-variants";
import {
  resolveTemplateMeta,
  type ArtTechniqueMode,
  type AudienceCategoryId,
  type SubjectMode,
} from "@/lib/studio-templates";

export type HomeUnifiedItemKind =
  | "cuadros_personalizados"
  | "cuadros_duo"
  | "retrato_lapiz"
  | "fotolienzo";

export type CatalogPetCountOption = "1" | "2" | "3+";

export type CatalogCollectionPreset = "all" | "bestsellers" | "new";

export type CatalogSortOption =
  | "featured"
  | "popular"
  | "price_asc"
  | "price_desc"
  | "name_asc"
  | "name_desc";

export interface HomeProductPriceSpec {
  fromPricePen: number;
  originalFromPricePen?: number | null;
}

export interface HomeUnifiedCatalogItem {
  id: string;
  kind: HomeUnifiedItemKind;
  title: string;
  subtitle: string;
  category: string;
  href: string;
  primaryImage: string;
  extraVariantImages: string[];
  fromPricePen: number;
  originalFromPricePen: number | null;
  badgeText: string | null;
  badgeTone: "popular" | "duo" | "new" | "classic" | null;
  imageObjectPosition: "object-top" | "object-center";
  petCounts: CatalogPetCountOption[];
  subjectMode?: SubjectMode;
  artMode?: ArtTechniqueMode;
  audienceTags?: AudienceCategoryId[];
  isNew: boolean;
  isPopular: boolean;
  popularityOrder: number;
  searchText: string;
}

export interface BuildCombinedHomeCatalogInput {
  wallArtCharacters: FamousCharacter[];
  duoCharacters?: FamousCharacter[];
  wallArtPrice: HomeProductPriceSpec;
  duoPrice?: HomeProductPriceSpec;
  pencilPrice?: HomeProductPriceSpec;
  fotolienzoPrice?: HomeProductPriceSpec;
  includeStandaloneProducts?: boolean;
}

export interface CatalogFilterCriteria {
  query?: string;
  collection?: CatalogCollectionPreset;
  petCounts?: CatalogPetCountOption[];
  productKinds?: HomeUnifiedItemKind[];
  categories?: string[];
  audiences?: AudienceCategoryId[];
  subcategory?: string | null;
  onlyDiscounted?: boolean;
  sortBy?: CatalogSortOption;
}

export function normalizeCatalogSearchText(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
}

function normalizeOriginalPrice(spec?: HomeProductPriceSpec): number | null {
  if (!spec) return null;
  if (
    typeof spec.originalFromPricePen === "number" &&
    spec.originalFromPricePen > spec.fromPricePen
  ) {
    return spec.originalFromPricePen;
  }
  return null;
}

function toWallArtItem(
  char: FamousCharacter,
  idx: number,
  price: HomeProductPriceSpec,
): HomeUnifiedCatalogItem {
  const { primaryImage, extraVariantImages } =
    resolveHomeCarouselVariantGallery(char);
  const category = inferCharacterCategory({
    category: char.category,
    slug: char.id,
    name: char.name,
    universe: char.universe,
  });
  const meta = resolveTemplateMeta(char);
  const subtitleSubject =
    meta.subjectMode === "adaptive"
      ? "Cualquier foto (1+ mascotas o dueño)"
      : meta.subjectMode === "owner_pet"
        ? "Dueño + mascota"
        : meta.subjectMode === "couple_pet"
          ? "Pareja + mascota"
          : meta.subjectMode === "multi_pets"
            ? "1 o más mascotas"
            : "1 mascota";
  const computedPetCounts: CatalogPetCountOption[] =
    meta.subjectMode === "adaptive" || meta.subjectMode === "multi_pets"
      ? ["1", "2", "3+"]
      : meta.subjectMode === "duo_pets"
        ? ["2"]
        : ["1"];
  return {
    id: `wallart:${char.id}`,
    kind: "cuadros_personalizados",
    title: char.name,
    subtitle: `${subtitleSubject} · ${category}`,
    category,
    href: `/producto/${encodeURIComponent(char.id)}`,
    primaryImage,
    extraVariantImages,
    fromPricePen: price.fromPricePen,
    originalFromPricePen: normalizeOriginalPrice(price),
    badgeText: meta.isNew
      ? "Nuevo"
      : meta.subjectMode === "owner_pet"
        ? "Dueño + Mascota"
        : meta.subjectMode === "couple_pet"
          ? "Pareja + Mascota"
          : idx < 3 || meta.isFeatured
            ? "Más pedido"
            : null,
    badgeTone: meta.isNew
      ? "new"
      : meta.subjectMode === "owner_pet" || meta.subjectMode === "couple_pet"
        ? "duo"
        : idx < 3 || meta.isFeatured
          ? "popular"
          : null,
    imageObjectPosition: "object-top",
    petCounts: computedPetCounts,
    subjectMode: meta.subjectMode,
    artMode: meta.artMode,
    audienceTags: meta.audienceTags,
    isNew: meta.isNew,
    isPopular: idx < 6 || meta.isFeatured,
    popularityOrder: idx,
    searchText: normalizeCatalogSearchText(
      [
        char.name,
        category,
        char.characterTitle,
        char.universe,
        char.description,
        meta.subjectMode,
        meta.artMode,
        meta.audienceTags.join(" "),
        subtitleSubject,
        "estilos personalizados cuadro lienzo mascota",
      ]
        .filter(Boolean)
        .join(" "),
    ),
  };
}

function toDuoItem(
  char: FamousCharacter,
  idx: number,
  price: HomeProductPriceSpec,
): HomeUnifiedCatalogItem {
  const meta = resolveTemplateMeta(char);
  const { primaryImage, extraVariantImages } =
    resolveHomeCarouselVariantGallery(char);
  const category = (char.category || "Colección Dúo").trim();
  const resolvedAudienceTags: AudienceCategoryId[] =
    Array.isArray(char.audienceTags) && char.audienceTags.length > 0
      ? meta.audienceTags
      : ["multi_pets", "duo_pets"];
  return {
    id: `duo:${char.id}`,
    kind: "cuadros_duo",
    title: char.name,
    subtitle: `2 mascotas juntas · ${category}`,
    category,
    href: `/producto/${encodeURIComponent(char.id)}`,
    primaryImage,
    extraVariantImages,
    fromPricePen: price.fromPricePen,
    originalFromPricePen: normalizeOriginalPrice(price),
    badgeText: "2 Mascotas",
    badgeTone: "duo",
    imageObjectPosition: "object-top",
    petCounts: ["2"],
    subjectMode: meta.subjectMode,
    audienceTags: resolvedAudienceTags,
    isNew: meta.isNew,
    isPopular: meta.isFeatured || idx < 3,
    popularityOrder: 100 + idx,
    searchText: normalizeCatalogSearchText(
      [
        char.name,
        category,
        char.characterTitle,
        char.universe,
        char.description,
        "cuadros duo 2 mascotas dos mascotas pareja hermanos",
      ]
        .filter(Boolean)
        .join(" "),
    ),
  };
}

function buildStandalonePencilItem(
  price: HomeProductPriceSpec,
): HomeUnifiedCatalogItem {
  return {
    id: "product:retrato-a-lapiz",
    kind: "retrato_lapiz",
    title: "Retrato a Lápiz",
    subtitle: "1 o más mascotas · Grafito + dedicatoria",
    category: "Retrato a Lápiz",
    href: "/producto/retrato-a-lapiz",
    primaryImage: "/images/services/retrato-a-lapiz.webp",
    extraVariantImages: [],
    fromPricePen: price.fromPricePen,
    originalFromPricePen: normalizeOriginalPrice(price),
    badgeText: "Nuevo",
    badgeTone: "new",
    imageObjectPosition: "object-center",
    petCounts: ["1", "2", "3+"],
    subjectMode: "multi_pets",
    artMode: "pencil_graphite",
    audienceTags: ["dogs", "cats", "duo_pets", "multi_pets", "fine_art"],
    isNew: true,
    isPopular: true,
    popularityOrder: -2,
    searchText: normalizeCatalogSearchText(
      "Retrato a Lapiz grafito carboncillo dibujo fiel foto real dedicatoria nombre 1 mascota 2 mascotas 3 mascotas",
    ),
  };
}

function buildStandaloneFotolienzoItem(
  price: HomeProductPriceSpec,
): HomeUnifiedCatalogItem {
  return {
    id: "product:fotolienzo",
    kind: "fotolienzo",
    title: "Fotolienzo Personalizado",
    subtitle: "Tu foto original en lienzo 300 DPI",
    category: "Fotolienzo",
    href: "/productos/fotolienzo",
    primaryImage: "/images/services/fotolienzo.jpg",
    extraVariantImages: ["/images/fotolienzo/fotolienzo-home.webp"],
    fromPricePen: price.fromPricePen,
    originalFromPricePen: normalizeOriginalPrice(price),
    badgeText: "Tu foto",
    badgeTone: "classic",
    imageObjectPosition: "object-top",
    petCounts: ["1", "2", "3+"],
    subjectMode: "adaptive",
    audienceTags: [
      "dogs",
      "cats",
      "multi_pets",
      "man_pet",
      "woman_pet",
      "couple_pet",
      "owner_pet",
      "duo_pets",
    ],
    isNew: false,
    isPopular: true,
    popularityOrder: -1,
    searchText: normalizeCatalogSearchText(
      "Fotolienzo personalizado foto original fotografia real canvas 300 dpi humanos familia 1 mascota 2 mascotas 3 mascotas",
    ),
  };
}

/**
 * Combina de forma editorial (estilo Crown & Paw) los 4 productos de Apolena en una
 * única grilla 4×2+ para la vista "Todos" de la Home page y del catálogo `/products`:
 *
 * Fila 1 (4 tarjetas):
 *   1. Retrato a Lápiz
 *   2. Estilo Personalizado #1
 *   3. Estilo Personalizado #2
 *   4. Cuadro Dúo (2 Mascotas) #1
 *
 * Fila 2 (4 tarjetas):
 *   5. Estilo Personalizado #3
 *   6. Estilo Personalizado #4
 *   7. Fotolienzo Personalizado
 *   8. Cuadro Dúo (2 Mascotas) #2
 *
 * Filas 3+:
 *   Intercala los Estilos Personalizados y Cuadros Dúo restantes (3:1) hasta agotarlos.
 */
export function buildCombinedHomeCatalogItems(
  input: BuildCombinedHomeCatalogInput,
): {
  combinedAll: HomeUnifiedCatalogItem[];
  wallArtItems: HomeUnifiedCatalogItem[];
  duoItems: HomeUnifiedCatalogItem[];
  standaloneItems: HomeUnifiedCatalogItem[];
} {
  const wallArtItems = input.wallArtCharacters
    .filter((c) => c.isAvailable !== false)
    .map((c, idx) => toWallArtItem(c, idx, input.wallArtPrice));

  const duoPrice = input.duoPrice ?? { fromPricePen: 190 };
  const duoItems = (input.duoCharacters ?? [])
    .filter((c) => c.isAvailable !== false)
    .map((c, idx) => toDuoItem(c, idx, duoPrice));

  // Si Retrato a Lápiz ya existe como diseño administrable en `wallArtItems` (artMode: "pencil_graphite" o slug "retrato-a-lapiz"),
  // no inyectar tarjeta standalone duplicada.
  const hasPencilInWallArt = wallArtItems.some(
    (item) =>
      item.artMode === "pencil_graphite" || item.id === "wallart:retrato-a-lapiz",
  );
  const standalonePencil =
    input.includeStandaloneProducts !== false && !hasPencilInWallArt
      ? buildStandalonePencilItem(input.pencilPrice ?? input.wallArtPrice)
      : null;
  const standaloneFotolienzo =
    input.includeStandaloneProducts !== false
      ? buildStandaloneFotolienzoItem(
          input.fotolienzoPrice ?? input.wallArtPrice,
        )
      : null;
  const standaloneItems: HomeUnifiedCatalogItem[] = [
    ...(standalonePencil ? [standalonePencil] : []),
    ...(standaloneFotolienzo ? [standaloneFotolienzo] : []),
  ];

  const combinedAll: HomeUnifiedCatalogItem[] = [];
  let wIdx = 0;
  let dIdx = 0;

  const pushNextWallArt = () => {
    if (wIdx < wallArtItems.length) {
      combinedAll.push(wallArtItems[wIdx++]);
      return true;
    }
    return false;
  };
  const pushNextDuo = () => {
    if (dIdx < duoItems.length) {
      combinedAll.push(duoItems[dIdx++]);
      return true;
    }
    return false;
  };

  // Fila 1: Retrato a Lápiz (si aún no está como diseño en catálogo), Estilo #1, Estilo #2, Dúo #1
  if (standalonePencil) {
    combinedAll.push(standalonePencil);
  } else {
    pushNextWallArt();
  }
  pushNextWallArt();
  pushNextWallArt();
  if (!pushNextDuo()) pushNextWallArt();

  // Fila 2: Estilo #3, Estilo #4, Fotolienzo, Dúo #2
  pushNextWallArt();
  pushNextWallArt();
  if (standaloneFotolienzo) combinedAll.push(standaloneFotolienzo);
  if (!pushNextDuo()) pushNextWallArt();

  // Filas 3+: 3 Estilos Personalizados por cada 1 Cuadro Dúo restante
  while (wIdx < wallArtItems.length || dIdx < duoItems.length) {
    pushNextWallArt();
    pushNextWallArt();
    pushNextWallArt();
    pushNextDuo();
  }

  return {
    combinedAll,
    wallArtItems,
    duoItems,
    standaloneItems,
  };
}

/**
 * Filtra y ordena los ítems del catálogo unificado para la página `/products`.
 * Soporta búsqueda sin tildes, colecciones destacadas, número de mascotas,
 * tipo de producto, múltiples temas/categorías, promociones y ordenamiento.
 */
export function filterAndSortCatalogItems(
  items: HomeUnifiedCatalogItem[],
  criteria: CatalogFilterCriteria,
): HomeUnifiedCatalogItem[] {
  const cleanQuery = normalizeCatalogSearchText(criteria.query || "");
  const queryTokens = cleanQuery ? cleanQuery.split(/\s+/).filter(Boolean) : [];
  const selectedKinds = criteria.productKinds ?? [];
  const selectedPets = criteria.petCounts ?? [];
  const selectedCategories = (criteria.categories ?? []).map((c) =>
    normalizeCatalogSearchText(c),
  );
  const selectedAudiences = criteria.audiences ?? [];
  const collection = criteria.collection ?? "all";

  const filtered = items.filter((item) => {
    if (collection === "bestsellers" && !item.isPopular) {
      return false;
    }
    if (collection === "new" && !item.isNew) {
      return false;
    }
    if (selectedKinds.length > 0 && !selectedKinds.includes(item.kind)) {
      return false;
    }
    if (
      selectedPets.length > 0 &&
      !selectedPets.some((p) => item.petCounts.includes(p))
    ) {
      return false;
    }
    if (selectedCategories.length > 0) {
      const itemCat = normalizeCatalogSearchText(item.category);
      if (!selectedCategories.includes(itemCat)) {
        return false;
      }
    }
    if (selectedAudiences.length > 0) {
      const tags = item.audienceTags ?? [];
      const matchesAudience = selectedAudiences.some((aud) => {
        if (tags.includes(aud)) return true;
        if (aud === "multi_pets" && tags.includes("duo_pets")) return true;
        if (
          (aud === "man_pet" || aud === "woman_pet") &&
          tags.includes("owner_pet")
        ) {
          return true;
        }
        return false;
      });
      if (!matchesAudience) {
        return false;
      }
    }
    if (criteria.subcategory && criteria.subcategory.trim()) {
      const targetSub = criteria.subcategory.trim().toLowerCase();
      const tags = (item.audienceTags ?? []).map((t) => String(t).toLowerCase());
      if (!tags.includes(targetSub)) {
        return false;
      }
    }
    if (criteria.onlyDiscounted) {
      const hasDiscount = Boolean(
        item.originalFromPricePen &&
          item.originalFromPricePen > item.fromPricePen,
      );
      if (!hasDiscount) return false;
    }
    if (queryTokens.length > 0) {
      const matchesAllTokens = queryTokens.every((token) =>
        item.searchText.includes(token),
      );
      if (!matchesAllTokens) return false;
    }
    return true;
  });

  const sortBy = criteria.sortBy ?? "featured";
  if (sortBy === "featured") {
    return filtered;
  }

  const copy = [...filtered];
  switch (sortBy) {
    case "popular":
      copy.sort((a, b) => {
        if (a.isPopular !== b.isPopular) return a.isPopular ? -1 : 1;
        return a.popularityOrder - b.popularityOrder;
      });
      break;
    case "price_asc":
      copy.sort(
        (a, b) =>
          a.fromPricePen - b.fromPricePen ||
          a.popularityOrder - b.popularityOrder,
      );
      break;
    case "price_desc":
      copy.sort(
        (a, b) =>
          b.fromPricePen - a.fromPricePen ||
          a.popularityOrder - b.popularityOrder,
      );
      break;
    case "name_asc":
      copy.sort((a, b) => a.title.localeCompare(b.title, "es"));
      break;
    case "name_desc":
      copy.sort((a, b) => b.title.localeCompare(a.title, "es"));
      break;
  }

  return copy;
}
