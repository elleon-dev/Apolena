import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAuthoritativeSessionUser } from "@/lib/db-service";
import {
  deleteCustomApiIntegration,
  invalidateIntegrationCache,
  listApiIntegrations,
  resolveIntegrationCredential,
  testIntegrationConnection,
  upsertApiIntegration,
  type IntegrationCategory,
} from "@/lib/integrations-service";
import {
  discoverGeminiImageModels,
  discoverOpenAIImageModels,
  getCachedImageModelsSnapshot,
  invalidateAiModelCache,
  resolveOrderedImageModels,
} from "@/lib/ai-model-registry";
import { updateAiProviderBudget } from "@/lib/ai-balance-monitor";
import { prisma, isDatabaseConfigured } from "@/lib/prisma";

export const dynamic = "force-dynamic";

const VALID_CATEGORIES = [
  "ai_image",
  "email",
  "marketing",
  "auth",
  "payments",
  "logistics",
  "messaging",
  "other",
] as const;

const upsertIntegrationSchema = z.object({
  id: z.string().uuid().optional(),
  slug: z
    .string()
    .trim()
    .min(2, "El identificador debe tener al menos 2 caracteres.")
    .max(48, "Máximo 48 caracteres.")
    .regex(
      /^[a-zA-Z0-9_-]+$/,
      "Solo letras, números, guion y guion bajo (sin espacios).",
    ),
  name: z
    .string()
    .trim()
    .min(2, "El nombre debe tener al menos 2 caracteres.")
    .max(80, "Máximo 80 caracteres."),
  category: z.enum(VALID_CATEGORIES),
  description: z.string().trim().max(260).optional().nullable(),
  isEnabled: z.boolean().optional(),
  priority: z.number().int().min(0).max(999).optional(),
  apiKey: z.string().trim().max(500).optional(),
  clearDatabaseKey: z.boolean().optional(),
  envVarName: z
    .string()
    .trim()
    .max(80)
    .regex(/^[A-Z0-9_]*$/, "Usa formato de variable de entorno (ej. MY_API_KEY).")
    .optional()
    .nullable(),
  modelMode: z.enum(["auto", "pinned"]).optional(),
  pinnedModel: z.string().trim().max(120).optional().nullable(),
  billingUrl: z.string().trim().max(300).optional().nullable(),
  docsUrl: z.string().trim().max(300).optional().nullable(),
  config: z.record(z.string(), z.unknown()).optional(),
});

async function requireSuperAdmin(request: NextRequest) {
  const user = await getAuthoritativeSessionUser(request);
  if (!user || user.role !== "super_admin") {
    return null;
  }
  return user;
}

export async function GET(request: NextRequest) {
  try {
    const superAdmin = await requireSuperAdmin(request);
    if (!superAdmin) {
      return NextResponse.json(
        {
          error:
            "Acceso denegado. El módulo de Integraciones & APIs es exclusivo para Super Admin.",
        },
        { status: 403 },
      );
    }

    const forceRefreshModels =
      request.nextUrl.searchParams.get("refreshModels") === "1";
    const modelsOnly =
      request.nextUrl.searchParams.get("modelsOnly") === "1";

    // Modo asíncrono solo-modelos (?modelsOnly=1): hidrata el catálogo live de OpenAI y Gemini
    // en segundo plano sin bloquear el primer render del módulo.
    if (modelsOnly) {
      const [openaiCred, geminiCred] = await Promise.all([
        resolveIntegrationCredential("openai", {
          forceRefresh: forceRefreshModels,
        }),
        resolveIntegrationCredential("gemini", {
          forceRefresh: forceRefreshModels,
        }),
      ]);

      const [openaiDiscovered, geminiDiscovered] = await Promise.all([
        discoverOpenAIImageModels(openaiCred.apiKey, {
          forceRefresh: forceRefreshModels,
        }),
        discoverGeminiImageModels(geminiCred.apiKey, {
          forceRefresh: forceRefreshModels,
        }),
      ]);

      const [openaiOrdered, geminiOrdered] = await Promise.all([
        resolveOrderedImageModels("openai", openaiCred.apiKey, {
          forceRefresh: false,
        }),
        resolveOrderedImageModels("gemini", geminiCred.apiKey, {
          forceRefresh: false,
        }),
      ]);

      return NextResponse.json({
        aiModelsLive: true,
        aiModels: {
          openai: {
            activeModel: openaiOrdered[0] || null,
            orderedModels: openaiOrdered,
            discovered: openaiDiscovered,
          },
          gemini: {
            activeModel: geminiOrdered[0] || null,
            orderedModels: geminiOrdered,
            discovered: geminiDiscovered,
          },
        },
      });
    }

    const integrations = await listApiIntegrations();

    // Ruta ultrarrápida por defecto (sin ?refreshModels=1):
    // responde al instante desde PostgreSQL + caché en memoria sin esperar APIs externas de OpenAI/Gemini.
    if (!forceRefreshModels) {
      const openaiSnap = getCachedImageModelsSnapshot("openai");
      const geminiSnap = getCachedImageModelsSnapshot("gemini");

      const resolveFastOrdered = (
        slug: "openai" | "gemini",
        baseOrdered: string[],
      ) => {
        const row = integrations.find((i) => i.slug === slug);
        const pinned =
          row?.modelMode === "pinned" && row.pinnedModel?.trim()
            ? row.pinnedModel.trim()
            : null;
        if (pinned) {
          return [pinned, ...baseOrdered.filter((m) => m !== pinned)];
        }
        return baseOrdered;
      };

      const openaiOrdered = resolveFastOrdered(
        "openai",
        openaiSnap.orderedModels,
      );
      const geminiOrdered = resolveFastOrdered(
        "gemini",
        geminiSnap.orderedModels,
      );

      const enriched = integrations.map((item) => {
        if (item.slug === "openai") {
          return {
            ...item,
            activeModel: openaiOrdered[0] || item.activeModel,
          };
        }
        if (item.slug === "gemini") {
          return {
            ...item,
            activeModel: geminiOrdered[0] || item.activeModel,
          };
        }
        return item;
      });

      return NextResponse.json({
        integrations: enriched,
        aiModelsLive: openaiSnap.fromLiveCache && geminiSnap.fromLiveCache,
        aiModels: {
          openai: {
            activeModel: openaiOrdered[0] || null,
            orderedModels: openaiOrdered,
            discovered: openaiSnap.discovered,
          },
          gemini: {
            activeModel: geminiOrdered[0] || null,
            orderedModels: geminiOrdered,
            discovered: geminiSnap.discovered,
          },
        },
      });
    }

    // Ruta explícita de refresco live (?refreshModels=1): consulta OpenAI y Gemini en paralelo
    const [openaiCred, geminiCred] = await Promise.all([
      resolveIntegrationCredential("openai", { forceRefresh: true }),
      resolveIntegrationCredential("gemini", { forceRefresh: true }),
    ]);

    const [openaiDiscovered, geminiDiscovered] = await Promise.all([
      discoverOpenAIImageModels(openaiCred.apiKey, { forceRefresh: true }),
      discoverGeminiImageModels(geminiCred.apiKey, { forceRefresh: true }),
    ]);

    const [openaiOrdered, geminiOrdered] = await Promise.all([
      resolveOrderedImageModels("openai", openaiCred.apiKey, {
        forceRefresh: false,
      }),
      resolveOrderedImageModels("gemini", geminiCred.apiKey, {
        forceRefresh: false,
      }),
    ]);

    const enriched = integrations.map((item) => {
      if (item.slug === "openai") {
        return {
          ...item,
          activeModel: openaiOrdered[0] || item.activeModel,
        };
      }
      if (item.slug === "gemini") {
        return {
          ...item,
          activeModel: geminiOrdered[0] || item.activeModel,
        };
      }
      return item;
    });

    return NextResponse.json({
      integrations: enriched,
      aiModelsLive: true,
      aiModels: {
        openai: {
          activeModel: openaiOrdered[0] || null,
          orderedModels: openaiOrdered,
          discovered: openaiDiscovered,
        },
        gemini: {
          activeModel: geminiOrdered[0] || null,
          orderedModels: geminiOrdered,
          discovered: geminiDiscovered,
        },
      },
    });
  } catch (err: any) {
    console.error("[admin/integrations GET] Error:", err);
    return NextResponse.json(
      { error: "No se pudieron cargar las integraciones." },
      { status: 500 },
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const superAdmin = await requireSuperAdmin(request);
    if (!superAdmin) {
      return NextResponse.json(
        { error: "Acceso exclusivo para Super Admin." },
        { status: 403 },
      );
    }

    const body = await request.json().catch(() => null);
    const parsed = upsertIntegrationSchema.safeParse(body);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      return NextResponse.json(
        { error: firstIssue?.message || "Datos inválidos para la integración." },
        { status: 400 },
      );
    }

    const saved = await upsertApiIntegration(
      {
        ...parsed.data,
        category: parsed.data.category as IntegrationCategory,
      },
      superAdmin.email,
    );

    if (saved.slug === "openai" || saved.slug === "gemini") {
      invalidateAiModelCache(saved.slug);
    }

    return NextResponse.json({ ok: true, integration: saved });
  } catch (err: any) {
    console.error("[admin/integrations POST] Error:", err);
    const msg = err?.message || "No se pudo guardar la integración.";
    const status = msg.includes("Ya existe una integración") ? 409 : 400;
    return NextResponse.json({ error: msg }, { status });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const superAdmin = await requireSuperAdmin(request);
    if (!superAdmin) {
      return NextResponse.json(
        { error: "Acceso exclusivo para Super Admin." },
        { status: 403 },
      );
    }

    const body = await request.json().catch(() => ({}));
    const action = String(body?.action || "");
    const slug = String(body?.slug || "").trim().toLowerCase();

    if (!slug) {
      return NextResponse.json(
        { error: "Falta el identificador (slug) de la integración." },
        { status: 400 },
      );
    }

    if (action === "test") {
      const result = await testIntegrationConnection(slug);
      return NextResponse.json(result);
    }

    if (!isDatabaseConfigured()) {
      return NextResponse.json(
        { error: "Base de datos no configurada." },
        { status: 503 },
      );
    }

    if (action === "toggle") {
      const isEnabled = Boolean(body?.isEnabled);
      const updated = await prisma.apiIntegration.update({
        where: { slug },
        data: { is_enabled: isEnabled, updated_by: superAdmin.email },
      });
      invalidateIntegrationCache(slug);
      return NextResponse.json({ ok: true, isEnabled: updated.is_enabled });
    }

    if (action === "update_model") {
      const rawModel =
        typeof body?.model === "string" ? body.model.trim() : "auto";
      const isAuto = !rawModel || rawModel === "auto";
      await prisma.apiIntegration.update({
        where: { slug },
        data: {
          model_mode: isAuto ? "auto" : "pinned",
          pinned_model: isAuto ? null : rawModel,
          updated_by: superAdmin.email,
        },
      });
      invalidateIntegrationCache(slug);
      if (slug === "openai" || slug === "gemini") {
        invalidateAiModelCache(slug);
      }
      return NextResponse.json({
        ok: true,
        modelMode: isAuto ? "auto" : "pinned",
        pinnedModel: isAuto ? null : rawModel,
      });
    }

    if (action === "update_budget") {
      const budgetSchema = z.object({
        mode: z.enum(["configure", "recharge_add", "sync_exact"]),
        enabled: z.boolean().optional(),
        currency: z.enum(["USD", "PEN"]).optional(),
        amount: z.number().min(0).max(1000000).optional(),
        costPerImage: z.number().gt(0).max(1000).optional(),
        lowBalanceThreshold: z.number().min(0).max(1000000).optional(),
        resetBalance: z.boolean().optional(),
      });
      const parsedBudget = budgetSchema.safeParse(body?.budget);
      if (!parsedBudget.success) {
        return NextResponse.json(
          {
            error:
              parsedBudget.error.issues[0]?.message ||
              "Datos inválidos para el presupuesto de saldo.",
          },
          { status: 400 },
        );
      }
      const snapshot = await updateAiProviderBudget(
        slug,
        parsedBudget.data,
        superAdmin.email,
      );
      return NextResponse.json({ ok: true, budgetSnapshot: snapshot });
    }

    return NextResponse.json({ error: "Acción no válida." }, { status: 400 });
  } catch (err: any) {
    console.error("[admin/integrations PATCH] Error:", err);
    return NextResponse.json(
      { error: err?.message || "No se pudo actualizar la integración." },
      { status: 500 },
    );
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const superAdmin = await requireSuperAdmin(request);
    if (!superAdmin) {
      return NextResponse.json(
        { error: "Acceso exclusivo para Super Admin." },
        { status: 403 },
      );
    }

    const id = request.nextUrl.searchParams.get("id")?.trim();
    if (!id) {
      return NextResponse.json(
        { error: "Falta el ID de la integración a eliminar." },
        { status: 400 },
      );
    }

    await deleteCustomApiIntegration(id);
    return NextResponse.json({ ok: true });
  } catch (err: any) {
    console.error("[admin/integrations DELETE] Error:", err);
    return NextResponse.json(
      { error: err?.message || "No se pudo eliminar la integración." },
      { status: 400 },
    );
  }
}
