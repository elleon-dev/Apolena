import { createHash } from "crypto";

export interface SubjectBiologicalProfile {
  species: string;
  breedOrMix: string;
  coatColors: string[];
  uniqueMarkings: string;
  furLength: string;
  eyeColor: string;
  noseColor: string;
  earShape: string;
}

export interface RandomPetFallbackPayload {
  triggered: true;
  seed: string;
  reason: string;
  pets: SubjectBiologicalProfile[];
  compactSwatch: string;
}

const RANDOM_PET_POOL: SubjectBiologicalProfile[] = [
  {
    species: "dog",
    breedOrMix: "Golden Retriever",
    coatColors: ["warm golden", "cream"],
    uniqueMarkings: "soft lighter cream muzzle and feathered chest",
    furLength: "medium-long silky feathered coat",
    eyeColor: "warm dark brown",
    noseColor: "black",
    earShape: "soft folded triangular ears",
  },
  {
    species: "cat",
    breedOrMix: "Orange Ginger Tabby Domestic Shorthair",
    coatColors: ["warm orange", "ginger gold", "cream"],
    uniqueMarkings: "classic tabby M on forehead, cream chin and muzzle",
    furLength: "short plush coat",
    eyeColor: "bright amber-gold",
    noseColor: "soft terracotta pink",
    earShape: "upright pointed ears",
  },
  {
    species: "dog",
    breedOrMix: "Pembroke Welsh Corgi",
    coatColors: ["red-fawn", "crisp white"],
    uniqueMarkings: "white forehead blaze, white muzzle, white chest ruff",
    furLength: "medium dense double coat",
    eyeColor: "dark warm brown",
    noseColor: "black",
    earShape: "large upright rounded-tip ears",
  },
  {
    species: "cat",
    breedOrMix: "British Shorthair Blue-Grey",
    coatColors: ["velvety blue-grey"],
    uniqueMarkings: "plush round cheeks and solid silver-grey coat",
    furLength: "short dense plush coat",
    eyeColor: "vivid copper-amber",
    noseColor: "slate grey",
    earShape: "small neat upright ears",
  },
  {
    species: "dog",
    breedOrMix: "French Bulldog",
    coatColors: ["warm fawn", "black mask"],
    uniqueMarkings: "dark velvety muzzle mask and light cream chest",
    furLength: "short sleek smooth coat",
    eyeColor: "dark expressive brown",
    noseColor: "black",
    earShape: "large upright bat-shaped ears",
  },
  {
    species: "cat",
    breedOrMix: "Tuxedo Domestic Shorthair",
    coatColors: ["jet black", "pure white"],
    uniqueMarkings: "symmetrical white chin, white whisker pads, white chest bib",
    furLength: "short glossy smooth coat",
    eyeColor: "luminous emerald green",
    noseColor: "black and pink",
    earShape: "upright pointed ears",
  },
  {
    species: "dog",
    breedOrMix: "Cavalier King Charles Spaniel",
    coatColors: ["rich chestnut", "pearly white"],
    uniqueMarkings: "chestnut ear and eye patches with white blaze between eyes",
    furLength: "medium-long silky wavy coat",
    eyeColor: "large soulful dark brown",
    noseColor: "black",
    earShape: "long silky feathered drooping ears",
  },
  {
    species: "cat",
    breedOrMix: "Brown-Grey Mackerel Tabby",
    coatColors: ["silver-brown", "charcoal stripes", "white"],
    uniqueMarkings: "white nose bridge blaze, crisp white chin and chest, fine dark cheek stripes",
    furLength: "short soft coat",
    eyeColor: "bright yellow-green",
    noseColor: "terracotta pink with dark outline",
    earShape: "upright pointed ears",
  },
  {
    species: "dog",
    breedOrMix: "Beagle",
    coatColors: ["tricolor black", "warm tan", "white"],
    uniqueMarkings: "white muzzle and forehead stripe, tan cheeks, black saddle",
    furLength: "short smooth dense coat",
    eyeColor: "warm hazel-brown",
    noseColor: "black",
    earShape: "long soft velvety drooping ears",
  },
  {
    species: "dog",
    breedOrMix: "Toy Poodle",
    coatColors: ["warm apricot", "honey caramel"],
    uniqueMarkings: "fluffy curly rounded muzzle and cloud-like crown fur",
    furLength: "tightly curled fluffy coat",
    eyeColor: "dark glossy brown",
    noseColor: "deep chocolate-brown",
    earShape: "curly floppy ears",
  },
  {
    species: "rabbit",
    breedOrMix: "Holland Lop Bunny",
    coatColors: ["soft cream-fawn", "white"],
    uniqueMarkings: "creamy white belly and velvety nose",
    furLength: "soft plush velvety fur",
    eyeColor: "dark glossy brown",
    noseColor: "soft pink",
    earShape: "soft rounded drooping lop ears",
  },
  {
    species: "cat",
    breedOrMix: "Ragdoll",
    coatColors: ["ivory cream", "soft seal-brown points"],
    uniqueMarkings: "velvety brown mask on muzzle and ears with snowy white chin",
    furLength: "medium-long silky plush coat",
    eyeColor: "bright sapphire blue",
    noseColor: "dark brown",
    earShape: "medium upright feathered ears",
  },
  {
    species: "dog",
    breedOrMix: "Dachshund",
    coatColors: ["glossy black", "rich tan"],
    uniqueMarkings: "distinct tan eyebrow pips, tan muzzle cheeks and chest",
    furLength: "short sleek glossy coat",
    eyeColor: "dark warm brown",
    noseColor: "black",
    earShape: "long smooth drooping ears",
  },
  {
    species: "dog",
    breedOrMix: "Shiba Inu",
    coatColors: ["warm red-sesame", "cream white"],
    uniqueMarkings: "cream urajiro cheek markings, white muzzle and chest",
    furLength: "medium plush double coat",
    eyeColor: "almond dark brown",
    noseColor: "black",
    earShape: "small triangular upright ears",
  },
];

function deterministicIndex(seed: string, salt: string, modulo: number): number {
  const digest = createHash("sha256").update(`${seed}|${salt}`).digest();
  const num = digest.readUInt32BE(0);
  return num % Math.max(1, modulo);
}

/**
 * Genera de forma 100% determinista (semilla = `jobId`) un perfil de mascota(s) aleatorio
 * cuando la foto subida por el usuario no contiene ninguna mascota (Opción B).
 * Permite reproducibilidad exacta del resultado y nunca introduce objetos/autos de la foto inválida.
 */
export function buildDeterministicRandomPetFallback(params: {
  seed: string;
  desiredPetCount?: number;
  preferredSpecies?: "dog" | "cat" | "other" | "any";
  reason?: string;
}): RandomPetFallbackPayload {
  const cleanSeed = (params.seed || "apolena-sample").trim();
  const count = Math.max(1, Math.min(3, Math.floor(params.desiredPetCount || 1)));

  let candidatePool = RANDOM_PET_POOL;
  if (params.preferredSpecies === "dog") {
    candidatePool = RANDOM_PET_POOL.filter((p) => p.species === "dog");
  } else if (params.preferredSpecies === "cat") {
    candidatePool = RANDOM_PET_POOL.filter((p) => p.species === "cat");
  }
  if (candidatePool.length === 0) candidatePool = RANDOM_PET_POOL;

  const chosen: SubjectBiologicalProfile[] = [];
  const usedBreeds = new Set<string>();
  for (let i = 0; i < count; i++) {
    let pickIdx = deterministicIndex(cleanSeed, `pet-${i}`, candidatePool.length);
    for (let step = 0; step < candidatePool.length; step++) {
      const candidate = candidatePool[(pickIdx + step) % candidatePool.length];
      if (!usedBreeds.has(candidate.breedOrMix) || usedBreeds.size >= candidatePool.length) {
        usedBreeds.add(candidate.breedOrMix);
        chosen.push(candidate);
        break;
      }
    }
  }

  const lines = [
    `SUBJECT COUNT: 0 human(s), ${chosen.length} pet(s). NO HUMANS IN PHOTO.`,
    ...chosen.map(
      (p, idx) =>
        `${idx + 1}) ${p.species.toUpperCase()}, ${p.breedOrMix} (${p.coatColors.join("/")} ${p.furLength}; markings: ${p.uniqueMarkings}; ${p.eyeColor} eyes; ${p.noseColor} nose; ${p.earShape}).`,
    ),
  ];

  return {
    triggered: true,
    seed: cleanSeed,
    reason:
      params.reason?.trim() ||
      "No detectamos una mascota en tu foto, así que creamos una muestra aleatoria para que veas este estilo.",
    pets: chosen,
    compactSwatch: lines.join("\n"),
  };
}
