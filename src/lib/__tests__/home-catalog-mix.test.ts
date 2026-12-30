import { describe, expect, it } from "vitest";
import type { FamousCharacter } from "@/data/characters";
import {
  buildCombinedHomeCatalogItems,
  filterAndSortCatalogItems,
} from "@/lib/home-catalog-mix";

function makeChar(id: string, name: string, category: string): FamousCharacter {
  return {
    id,
    name,
    characterTitle: name,
    category,
    universe: "Apolena",
    description: "",
    characterImageUrl: `https://cdn/${id}-ref.jpg`,
    maskUrl: "",
    fusionSampleUrl: `https://cdn/${id}-ref.jpg`,
    lifestylePreviewUrl: `https://cdn/${id}-v1.jpg`,
    variantPreviewUrls: [`https://cdn/${id}-v1.jpg`, `https://cdn/${id}-v2.jpg`],
    accentColor: "",
    tagColor: "",
    prompt: "",
    negativePrompt: "",
    isAvailable: true,
  };
}

describe("home-catalog-mix (Combined 4-product Home showcase grid & /products filters)", () => {
  it("interleaves all 4 products across the first 8 cards (2 rows of 4) and appends remaining styles cleanly", () => {
    const wallArt = [
      makeChar("chef", "Chef", "Profesiones"),
      makeChar("policia", "Oficial de Policia", "Profesiones"),
      makeChar("papa-noel", "Papá Noel", "Navidad"),
      makeChar("navidad-andina", "Navidad Andina", "Navidad"),
      makeChar("el-rey", "El Rey", "Realeza"),
      makeChar("sapa-inca", "Sapa Inca", "Culturas"),
    ];
    const duo = [
      makeChar("duo-inca", "Dinastía Inca Dúo", "Culturas"),
      makeChar("duo-realeza", "Reyes del Hogar", "Realeza"),
      makeChar("duo-navidad", "Navidad Dúo", "Navidad"),
    ];

    const { combinedAll, wallArtItems, duoItems, standaloneItems } =
      buildCombinedHomeCatalogItems({
        wallArtCharacters: wallArt,
        duoCharacters: duo,
        wallArtPrice: { fromPricePen: 112, originalFromPricePen: 160 },
        duoPrice: { fromPricePen: 133, originalFromPricePen: 190 },
        pencilPrice: { fromPricePen: 112, originalFromPricePen: 160 },
        fotolienzoPrice: { fromPricePen: 112, originalFromPricePen: 160 },
      });

    expect(wallArtItems).toHaveLength(6);
    expect(duoItems).toHaveLength(3);
    expect(standaloneItems).toHaveLength(2);
    expect(combinedAll).toHaveLength(11);

    // First 8 cards contain all 4 product kinds in balanced editorial order
    const first8Kinds = combinedAll.slice(0, 8).map((item) => item.kind);
    expect(first8Kinds).toEqual([
      "retrato_lapiz",
      "cuadros_personalizados",
      "cuadros_personalizados",
      "cuadros_duo",
      "cuadros_personalizados",
      "cuadros_personalizados",
      "fotolienzo",
      "cuadros_duo",
    ]);

    // Uses primary variant #1 (never reference image) and preserves ascending extra variants
    const chefCard = combinedAll.find((i) => i.id === "wallart:chef");
    expect(chefCard?.primaryImage).toBe("https://cdn/chef-v1.jpg");
    expect(chefCard?.extraVariantImages).toEqual(["https://cdn/chef-v2.jpg"]);
    expect(chefCard?.fromPricePen).toBe(112);
    expect(chefCard?.originalFromPricePen).toBe(160);

    // Wall-art & Duo cards route directly to /producto/[slug], while Fotolienzo uses /productos/fotolienzo
    expect(chefCard?.href).toBe("/producto/chef");
    const duoCard = combinedAll.find((i) => i.id === "duo:duo-inca");
    expect(duoCard?.href).toBe("/producto/duo-inca");
    expect(duoCard?.fromPricePen).toBe(133);
    expect(duoCard?.originalFromPricePen).toBe(190);
    expect(duoCard?.badgeText).toBe("2 Mascotas");
    const fotoCard = combinedAll.find((i) => i.id === "product:fotolienzo");
    expect(fotoCard?.href).toBe("/productos/fotolienzo");
  });

  it("handles empty duo characters gracefully without gaps or duplicates", () => {
    const wallArt = [
      makeChar("c1", "Uno", "Navidad"),
      makeChar("c2", "Dos", "Navidad"),
      makeChar("c3", "Tres", "Realeza"),
      makeChar("c4", "Cuatro", "Realeza"),
      makeChar("c5", "Cinco", "Culturas"),
      makeChar("c6", "Seis", "Culturas"),
    ];

    const { combinedAll } = buildCombinedHomeCatalogItems({
      wallArtCharacters: wallArt,
      duoCharacters: [],
      wallArtPrice: { fromPricePen: 160 },
    });

    expect(combinedAll).toHaveLength(8);
    expect(new Set(combinedAll.map((i) => i.id)).size).toBe(8);
  });

  it("filters by pet count, product kind, category, collection, accent-insensitive search, and sorts cleanly", () => {
    const wallArt = [
      makeChar("chef", "Chef", "Profesiones"),
      makeChar("papa-noel", "Papá Noel", "Navidad"),
    ];
    const duo = [
      makeChar("duo-inca", "Dinastía Inca Dúo", "Culturas"),
      makeChar("duo-navidad", "Navidad Dúo", "Navidad"),
    ];

    const { combinedAll } = buildCombinedHomeCatalogItems({
      wallArtCharacters: wallArt,
      duoCharacters: duo,
      wallArtPrice: { fromPricePen: 112, originalFromPricePen: 160 },
      duoPrice: { fromPricePen: 190 },
      pencilPrice: { fromPricePen: 150 },
      fotolienzoPrice: { fromPricePen: 160 },
    });

    // Pet count "2" includes Duo + Pencil + Fotolienzo (excludes 1-pet Wall Art)
    const twoPets = filterAndSortCatalogItems(combinedAll, {
      petCounts: ["2"],
    });
    expect(twoPets.map((i) => i.kind).sort()).toEqual([
      "cuadros_duo",
      "cuadros_duo",
      "fotolienzo",
      "retrato_lapiz",
    ]);

    // Pet count "3+" includes only Pencil + Fotolienzo
    const threePlus = filterAndSortCatalogItems(combinedAll, {
      petCounts: ["3+"],
    });
    expect(threePlus.map((i) => i.kind).sort()).toEqual([
      "fotolienzo",
      "retrato_lapiz",
    ]);

    // Category "Navidad" matches BOTH Wall Art and Duo characters
    const navidad = filterAndSortCatalogItems(combinedAll, {
      categories: ["Navidad"],
    });
    expect(navidad.map((i) => i.id).sort()).toEqual([
      "duo:duo-navidad",
      "wallart:papa-noel",
    ]);

    // Accent-insensitive search ("papa" matches "Papá Noel")
    const searched = filterAndSortCatalogItems(combinedAll, {
      query: "papa noel",
    });
    expect(searched.map((i) => i.id)).toEqual(["wallart:papa-noel"]);

    // Collection "new" returns Duo + Retrato a Lápiz
    const onlyNew = filterAndSortCatalogItems(combinedAll, {
      collection: "new",
    });
    expect(onlyNew.every((i) => i.isNew)).toBe(true);
    expect(onlyNew).toHaveLength(3);

    // Discount filter returns only discounted Wall Art items
    const discounted = filterAndSortCatalogItems(combinedAll, {
      onlyDiscounted: true,
    });
    expect(discounted.map((i) => i.kind)).toEqual([
      "cuadros_personalizados",
      "cuadros_personalizados",
    ]);

    // Sort by price ascending & descending
    const priceAsc = filterAndSortCatalogItems(combinedAll, {
      sortBy: "price_asc",
    });
    expect(priceAsc[0].fromPricePen).toBe(112);
    expect(priceAsc[priceAsc.length - 1].fromPricePen).toBe(190);

    const priceDesc = filterAndSortCatalogItems(combinedAll, {
      sortBy: "price_desc",
    });
    expect(priceDesc[0].fromPricePen).toBe(190);
    expect(priceDesc[priceDesc.length - 1].fromPricePen).toBe(112);

    // Sort by name A-Z
    const nameAsc = filterAndSortCatalogItems(combinedAll, {
      sortBy: "name_asc",
    });
    expect(nameAsc[0].title).toBe("Chef");
  });

  it("supports adaptive designs across 1/2/3+ pet counts and filters cleanly by audience tags", () => {
    const adaptiveChar: FamousCharacter = {
      ...makeChar("lleno-de-amor", "Lleno de Amor", "Tendencias"),
      subjectMode: "adaptive",
      audienceTags: ["dogs", "cats", "duo_pets", "multi_pets", "owner_pet", "couple_pet"],
    };
    const singleChar = makeChar("chef", "Chef", "Profesiones");

    const { combinedAll } = buildCombinedHomeCatalogItems({
      wallArtCharacters: [adaptiveChar, singleChar],
      duoCharacters: [makeChar("duo-inca", "Dinastía Inca", "Culturas")],
      wallArtPrice: { fromPricePen: 112 },
      duoPrice: { fromPricePen: 133 },
    });

    const adaptiveItem = combinedAll.find((i) => i.id === "wallart:lleno-de-amor");
    expect(adaptiveItem?.petCounts).toEqual(["1", "2", "3+"]);

    // Audience "owner_pet" matches adaptive design + Fotolienzo, excluding fixed 1-pet & Duo
    const ownerPetItems = filterAndSortCatalogItems(combinedAll, {
      audiences: ["owner_pet"],
    });
    expect(ownerPetItems.map((i) => i.id).sort()).toEqual([
      "product:fotolienzo",
      "wallart:lleno-de-amor",
    ]);

    // Audience "fine_art" matches Retrato a Lápiz
    const fineArtItems = filterAndSortCatalogItems(combinedAll, {
      audiences: ["fine_art"],
    });
    expect(fineArtItems.map((i) => i.id)).toEqual(["product:retrato-a-lapiz"]);
  });

  it("omits standalone Retrato a Lápiz when a pencil_graphite design already exists in wallArtCharacters", () => {
    const pencilDesign: FamousCharacter = {
      ...makeChar("retrato-a-lapiz", "Retrato a Lápiz", "Fine Art"),
      subjectMode: "adaptive",
      artMode: "pencil_graphite",
    };
    const { combinedAll, standaloneItems } = buildCombinedHomeCatalogItems({
      wallArtCharacters: [pencilDesign, makeChar("chef", "Chef", "Profesiones")],
      duoCharacters: [],
      wallArtPrice: { fromPricePen: 112 },
    });

    expect(standaloneItems.map((i) => i.id)).toEqual(["product:fotolienzo"]);
    expect(combinedAll.some((i) => i.id === "product:retrato-a-lapiz")).toBe(false);
    expect(combinedAll.some((i) => i.id === "wallart:retrato-a-lapiz")).toBe(true);
  });
});
