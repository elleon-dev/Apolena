import {
  AIProviderId,
  ApiKeysOverride,
  GenerationJob,
  GenerationJobSettings,
} from "./types";
import { FAMOUS_CHARACTERS, FamousCharacter } from "@/data/characters";
import { getWallArtCharacterById } from "./db-service";
import {
  isPencilPortraitTemplate,
  PENCIL_PORTRAIT_VIRTUAL_CHARACTER,
} from "./pencil-portrait";
import { runMultiModelFusionPipeline } from "./ai-providers";
import { saveJob, localJobs } from "./supabase";
import { protectAndStoreJobVariants } from "./server-watermark";
import { runInBackground } from "./vercel-wait-until";

export interface EnqueueJobParams {
  jobId: string;
  userId?: string | null;
  guestEmail?: string | null;
  characterId: string;
  petImageUrl: string;
  extraPetImageUrls?: string[];
  secondPetImageUrl?: string | null;
  customThemeImageUrl?: string | null;
  customPrompt?: string | null;
  provider?: AIProviderId;
  apiKeys?: ApiKeysOverride;
  petName?: string;
  species?: "dog" | "cat" | "both" | "other";
  settings?: GenerationJobSettings;
}

// Store transient API keys & extra reference angles in memory per job (never persisted to database)
const jobApiKeysMap = new Map<string, ApiKeysOverride>();
const jobExtraPetImagesMap = new Map<string, string[]>();

export async function processGenerationJob(jobId: string): Promise<void> {
  const job = localJobs.get(jobId);
  if (!job) {
    console.error(`[QueueWorker] Job ${jobId} not found`);
    return;
  }

  const isPencilPortrait = isPencilPortraitTemplate(job.templateId);
  const isCustomReference =
    !isPencilPortrait &&
    (Boolean(job.customThemeImageUrl) || job.templateId === "custom-reference");
  const character: FamousCharacter = isPencilPortrait
    ? (await getWallArtCharacterById(job.templateId)) ||
      PENCIL_PORTRAIT_VIRTUAL_CHARACTER
    : isCustomReference
      ? {
          id: "custom-reference",
          name: "Referencia Personalizada",
          characterTitle: "Vestuario y Escenario a Medida",
          universe: "Referencia del Usuario",
          description:
            job.customPrompt?.trim() ||
            "Vestuario, atuendo, accesorios, iluminación y escenario exactos de la imagen de referencia subida por el usuario.",
          prompt: "",
          negativePrompt:
            "pirate hat, tricorn hat, unrelated costume, wrong background, cropped head, cut off ears",
          characterImageUrl: job.customThemeImageUrl || "",
          fusionSampleUrl: job.customThemeImageUrl || "",
          maskUrl: "/masks/default-mask.png",
          accentColor: "bg-terracotta-500",
          tagColor: "bg-white/90 text-stone-800 border-stone-200/80",
        }
      : (await getWallArtCharacterById(job.templateId)) || FAMOUS_CHARACTERS[0];
  const apiKeys = jobApiKeysMap.get(jobId);

  let isFinished = false;

  try {
    // 1. Processing
    await saveJob({
      ...job,
      status: "processing",
      progress: 10,
      currentStep: `Iniciando composición artística con ${character.name}...`,
    });

    // 2. Execute multi-model pipeline with callbacks
    const extraPetImageUrls = jobExtraPetImagesMap.get(jobId) || [];
    const result = await runMultiModelFusionPipeline({
      jobId: job.id,
      petImageUrl: job.petImageUrl,
      extraPetImageUrls,
      secondPetImageUrl: job.secondPetImageUrl,
      characterInput: character,
      customThemeImageUrl: job.customThemeImageUrl,
      customPrompt: job.customPrompt,
      provider: job.provider,
      preferredProvider: job.provider === "openai" ? "openai" : "gemini",
      species: job.species,
      apiKeys,
      generationMode: "fast_single",
      onProgress: async (progress, stepLabel, stage) => {
        if (isFinished) return;
        const currentJob = localJobs.get(jobId) || job;
        if (
          currentJob.status === "completed" ||
          currentJob.status === "failed"
        ) {
          return;
        }
        const statusMap: Record<string, GenerationJob["status"]> = {
          analyzing: "processing",
          lighting: "processing",
          inpainting: "inpainting",
          upscaling: "upscaling",
          finishing: "processing",
        };
        const cappedProgress = Math.min(92, Math.max(currentJob.progress || 10, progress));

        await saveJob({
          ...currentJob,
          status: statusMap[stage] || "processing",
          progress: cappedProgress,
          currentStep: stepLabel,
        });
      },
    });

    // 3. Burn server-side Apolena watermark onto client previews and lock clean HD masters in server vault (in parallel)
    const preWatermarkJob = localJobs.get(jobId) || job;
    await saveJob({
      ...preWatermarkJob,
      status: "processing",
      progress: 94,
      currentStep: "Aplicando acabado de galería a tus propuestas...",
    });

    const protectedArt = await protectAndStoreJobVariants(
      jobId,
      result.variants,
      {
        templateId: job.templateId,
        petName: job.petName,
        species: job.species,
        petImageUrl: job.petImageUrl,
        provider: job.provider,
        modelUsed: result.modelUsed,
      },
    );

    // 4. Completed (client receives only watermarked previews; hdOutputImageUrl is stored in DB/vault for workshop & post-payment unlock)
    isFinished = true;
    const currentJob = localJobs.get(jobId) || job;
    const mergedSettings = {
      ...(currentJob.settings || {}),
      master_variants: protectedArt.masterVariants,
      ...(result.randomPetFallback?.triggered
        ? { random_pet_fallback: result.randomPetFallback }
        : {}),
    };
    await saveJob({
      ...currentJob,
      status: "completed",
      progress: 100,
      currentStep: "¡Retrato revelado con éxito!",
      outputImageUrl: protectedArt.watermarkedOutputUrl,
      hdOutputImageUrl: protectedArt.masterOutputUrl,
      variants: protectedArt.watermarkedVariants,
      settings: mergedSettings as GenerationJobSettings,
      modelUsed: result.modelUsed,
      executionSeconds: result.executionSeconds,
      isSimulation: result.isSimulation ?? false,
      simulationReason: result.simulationReason || null,
    });

    jobApiKeysMap.delete(jobId);
    jobExtraPetImagesMap.delete(jobId);
    console.log(
      `[QueueWorker] Job ${jobId} (${result.modelUsed}) finished in ${result.executionSeconds}s`,
    );
  } catch (error: any) {
    isFinished = true;
    jobApiKeysMap.delete(jobId);
    jobExtraPetImagesMap.delete(jobId);
    console.error(`[QueueWorker] Job ${jobId} failed:`, error);
    const currentJob = localJobs.get(jobId) || job;
    await saveJob({
      ...currentJob,
      status: "failed",
      progress: 0,
      currentStep: "Error durante la fusión",
      errorMessage:
        error?.message || "Ocurrió un error al fusionar las imágenes",
    });
  }
}

export async function enqueueJob(
  params: EnqueueJobParams,
): Promise<GenerationJob> {
  const newJob: GenerationJob = {
    id: params.jobId,
    userId: params.userId || null,
    guestEmail: params.guestEmail || null,
    templateId: params.characterId,
    petName: params.petName || "Mi Mascota",
    species: params.species || "cat",
    petImageUrl: params.petImageUrl,
    secondPetImageUrl: params.secondPetImageUrl || null,
    customThemeImageUrl: params.customThemeImageUrl || null,
    customPrompt: params.customPrompt || null,
    provider: params.provider || "gemini",
    status: "pending",
    progress: 5,
    currentStep: "Encolando fusión multimodal de imágenes...",
    settings: params.settings,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  if (params.apiKeys) {
    jobApiKeysMap.set(params.jobId, params.apiKeys);
  }
  if (params.extraPetImageUrls && params.extraPetImageUrls.length > 0) {
    jobExtraPetImagesMap.set(params.jobId, params.extraPetImageUrls.slice(0, 3));
  }

  await saveJob(newJob);

  // Register background execution with Vercel waitUntil so Serverless never freezes
  // the pipeline after HTTP 202 is sent.
  runInBackground(processGenerationJob(params.jobId));

  return newJob;
}
