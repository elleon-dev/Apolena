import { NextResponse } from "next/server";
import { processEmailQueue } from "@/lib/email-worker";
import { isAdminRole } from "@/lib/auth";
import { getAuthoritativeSessionUser } from "@/lib/db-service";

export const dynamic = "force-dynamic";

/**
 * Worker Cron para procesamiento de email_queue.
 * Invocable periódicamente por Vercel Cron (Authorization: Bearer <CRON_SECRET>)
 * o manualmente por un Administrador autenticado.
 */
export async function GET(req: Request) {
  return handleWorkerExecution(req);
}

export async function POST(req: Request) {
  return handleWorkerExecution(req);
}

async function handleWorkerExecution(req: Request) {
  try {
    const cronSecret = process.env.CRON_SECRET?.trim();
    const url = new URL(req.url);
    const querySecret = url.searchParams.get("secret");
    const authHeader = req.headers.get("authorization");
    const bearerSecret = authHeader?.startsWith("Bearer ")
      ? authHeader.slice(7).trim()
      : null;

    const hasValidCronSecret = Boolean(
      cronSecret &&
        cronSecret !== "your-cron-secret-change-me" &&
        (bearerSecret === cronSecret || querySecret === cronSecret),
    );

    if (!hasValidCronSecret) {
      const adminUser = await getAuthoritativeSessionUser(req).catch(
        () => null,
      );
      if (!adminUser || !isAdminRole(adminUser.role)) {
        return NextResponse.json(
          { error: "No autorizado. Se requiere CRON_SECRET o sesión Admin." },
          { status: 401 },
        );
      }
    }

    const limitParam = url.searchParams.get("limit");
    const parsedLimit = limitParam ? parseInt(limitParam, 10) : 25;
    const limit = Number.isFinite(parsedLimit)
      ? Math.min(Math.max(parsedLimit, 1), 100)
      : 25;

    const summary = await processEmailQueue({ limit });

    return NextResponse.json({
      success: true,
      timestamp: new Date().toISOString(),
      summary,
    });
  } catch (error: any) {
    console.error("Error en cron email-worker:", error);
    return NextResponse.json(
      { error: error?.message || "Error interno al ejecutar email-worker" },
      { status: 500 },
    );
  }
}
