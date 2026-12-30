import { describe, expect, it } from "vitest";
import {
  deriveAudienceFromDetection,
  pickBestAutoDesign,
  type AutoDesignCandidate,
} from "../auto-design-selector";

const MOCK_CANDIDATES: AutoDesignCandidate[] = [
  {
    id: "retrato-a-lapiz",
    name: "Retrato a Lápiz",
    category: "Fine Art",
    subjectMode: "adaptive",
    audienceTags: ["dogs", "cats", "multi_pets", "other_pets", "man_pet", "woman_pet", "couple_pet"],
    isFeatured: true,
    position: 0,
  },
  {
    id: "rey-perro",
    name: "Rey Real",
    category: "Realeza",
    subjectMode: "single_pet",
    audienceTags: ["dogs"],
    isFeatured: true,
    position: 1,
    promptHint: "Royal oil painting portrait with velvet cape",
  },
  {
    id: "reina-gato",
    name: "Reina Felina",
    category: "Realeza",
    subjectMode: "single_pet",
    audienceTags: ["cats"],
    isFeatured: true,
    position: 2,
    promptHint: "Aristocratic feline queen portrait",
  },
  {
    id: "duo-aventureros",
    name: "Dúo Aventureros",
    category: "Aventura",
    subjectMode: "duo_pets",
    audienceTags: ["multi_pets", "duo_pets", "dogs", "cats"],
    isFeatured: true,
    position: 3,
  },
  {
    id: "piloto-vintage-hombre",
    name: "Copiloto Clásico",
    category: "Lifestyle",
    subjectMode: "owner_pet",
    audienceTags: ["man_pet", "owner_pet"],
    isFeatured: true,
    position: 4,
    promptHint: "Classic convertible car portrait with man and dog",
  },
  {
    id: "jardin-editorial-mujer",
    name: "Jardín Editorial",
    category: "Fine Art",
    subjectMode: "owner_pet",
    audienceTags: ["woman_pet", "owner_pet"],
    isFeatured: true,
    position: 5,
  },
  {
    id: "pareja-en-paris",
    name: "Atardecer en París",
    category: "Romántico",
    subjectMode: "couple_pet",
    audienceTags: ["couple_pet", "owner_pet"],
    isFeatured: true,
    position: 6,
  },
  {
    id: "conejo-explorador",
    name: "Pequeño Explorador",
    category: "Aventura",
    subjectMode: "single_pet",
    audienceTags: ["other_pets"],
    isFeatured: false,
    position: 7,
  },
];

describe("deriveAudienceFromDetection", () => {
  it("clasifica 1 perro como dogs", () => {
    const res = deriveAudienceFromDetection({
      petCount: 1,
      species: "dog",
      humanCount: 0,
      humanComposition: "none",
    });
    expect(res.primaryAudience).toBe("dogs");
    expect(res.detectedSpeciesForJob).toBe("dog");
  });

  it("clasifica 1 gato como cats", () => {
    const res = deriveAudienceFromDetection({
      petCount: 1,
      species: "cat",
      humanCount: 0,
      humanComposition: "none",
    });
    expect(res.primaryAudience).toBe("cats");
    expect(res.detectedSpeciesForJob).toBe("cat");
  });

  it("clasifica 2 o más mascotas como multi_pets", () => {
    const res = deriveAudienceFromDetection({
      petCount: 2,
      species: "both",
      humanCount: 0,
      humanComposition: "none",
    });
    expect(res.primaryAudience).toBe("multi_pets");
    expect(res.detectedSpeciesForJob).toBe("both");
  });

  it("clasifica un hombre solo (sin mascota en la foto) en man_pet para elegir diseños masculinos con mascota", () => {
    const res = deriveAudienceFromDetection({
      petCount: 0,
      species: "none",
      humanCount: 1,
      humanComposition: "man",
    });
    expect(res.primaryAudience).toBe("man_pet");
    expect(res.detectedSpeciesForJob).toBe("dog");
    expect(res.fallbackAudiences).toContain("owner_pet");
  });

  it("clasifica mujer + mascota en woman_pet", () => {
    const res = deriveAudienceFromDetection({
      petCount: 1,
      species: "cat",
      humanCount: 1,
      humanComposition: "woman",
    });
    expect(res.primaryAudience).toBe("woman_pet");
    expect(res.detectedSpeciesForJob).toBe("cat");
  });

  it("clasifica pareja o grupo en couple_pet", () => {
    const res = deriveAudienceFromDetection({
      petCount: 1,
      species: "dog",
      humanCount: 2,
      humanComposition: "couple",
    });
    expect(res.primaryAudience).toBe("couple_pet");
    expect(res.fallbackAudiences).toContain("owner_pet");
  });

  it("clasifica conejo/ave/hamster en other_pets", () => {
    const res = deriveAudienceFromDetection({
      petCount: 1,
      species: "other",
      humanCount: 0,
      humanComposition: "none",
    });
    expect(res.primaryAudience).toBe("other_pets");
    expect(res.detectedSpeciesForJob).toBe("other");
  });
});

describe("pickBestAutoDesign", () => {
  it("elige el diseño especializado de perro antes que retrato a lápiz genérico", () => {
    const analysis = deriveAudienceFromDetection({
      petCount: 1,
      species: "dog",
      humanCount: 0,
      humanComposition: "none",
      vibe: "elegant",
    });
    const picked = pickBestAutoDesign({
      candidates: MOCK_CANDIDATES,
      analysis,
      pickIndex: 0,
    });
    expect(picked?.id).toBe("rey-perro");
  });

  it("elige el diseño de gato cuando detecta un gato", () => {
    const analysis = deriveAudienceFromDetection({
      petCount: 1,
      species: "cat",
      humanCount: 0,
      humanComposition: "none",
    });
    const picked = pickBestAutoDesign({
      candidates: MOCK_CANDIDATES,
      analysis,
      pickIndex: 0,
    });
    expect(picked?.id).toBe("reina-gato");
  });

  it("elige el diseño dúo/multi cuando detecta 2 mascotas", () => {
    const analysis = deriveAudienceFromDetection({
      petCount: 2,
      species: "dog",
      humanCount: 0,
      humanComposition: "none",
    });
    const picked = pickBestAutoDesign({
      candidates: MOCK_CANDIDATES,
      analysis,
      pickIndex: 0,
    });
    expect(picked?.id).toBe("duo-aventureros");
  });

  it("elige un diseño de hombre con mascota cuando el usuario sube una foto de un hombre solo", () => {
    const analysis = deriveAudienceFromDetection({
      petCount: 0,
      species: "none",
      humanCount: 1,
      humanComposition: "man",
    });
    const picked = pickBestAutoDesign({
      candidates: MOCK_CANDIDATES,
      analysis,
      pickIndex: 0,
    });
    expect(picked?.id).toBe("piloto-vintage-hombre");
  });

  it("elige un diseño de mujer con mascota cuando detecta mujer + gato", () => {
    const analysis = deriveAudienceFromDetection({
      petCount: 1,
      species: "cat",
      humanCount: 1,
      humanComposition: "woman",
    });
    const picked = pickBestAutoDesign({
      candidates: MOCK_CANDIDATES,
      analysis,
      pickIndex: 0,
    });
    expect(picked?.id).toBe("jardin-editorial-mujer");
  });

  it("elige un diseño de pareja cuando detecta pareja", () => {
    const analysis = deriveAudienceFromDetection({
      petCount: 1,
      species: "dog",
      humanCount: 2,
      humanComposition: "couple",
    });
    const picked = pickBestAutoDesign({
      candidates: MOCK_CANDIDATES,
      analysis,
      pickIndex: 0,
    });
    expect(picked?.id).toBe("pareja-en-paris");
  });

  it("rota a otro diseño cuando el ganador principal está en excludeTemplateIds", () => {
    const analysis = deriveAudienceFromDetection({
      petCount: 1,
      species: "dog",
      humanCount: 0,
      humanComposition: "none",
    });
    const picked = pickBestAutoDesign({
      candidates: [
        ...MOCK_CANDIDATES,
        {
          id: "chef-perro",
          name: "Chef Canino",
          category: "Profesiones",
          subjectMode: "single_pet",
          audienceTags: ["dogs"],
          isFeatured: true,
          position: 8,
        },
      ],
      analysis,
      excludeTemplateIds: ["rey-perro"],
      pickIndex: 0,
    });
    expect(picked?.id).toBe("chef-perro");
  });
});
