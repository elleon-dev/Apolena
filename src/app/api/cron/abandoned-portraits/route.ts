import { NextResponse } from "next/server";
import { isAdminRole } from "@/lib/auth";
import { getRequestOrigin, resolveAppUrl } from "@/lib/app-url";
import { getAuthoritativeSessionUser } from "@/lib/db-service";
import { runAbandonedPortraitRecovery } from "@/lib/abandoned-portrait-recovery";

export const dynamic = "force-dynamic";

async function authorizeCronOrAdmin(req: Request, url: URL) {
  const cronSecret = process.env.CRON_SECRET?.trim();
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

  if (hasValidCronSecret) {
    return { authorized: true, isAdminCaller: false };
  }

  const adminUser = await getAuthoritativeSessionUser(req).catch(() => null);
  if (adminUser && isAdminRole(adminUser.role)) {
    return { authorized: true, isAdminCaller: true };
  }

  return { authorized: false, isAdminCaller: false };
}

function parseOptionalNumber(raw: unknown): number | undefined {
  if (raw === null || raw === undefined || raw === "") return undefined;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : undefined;
}

/**
 * Cron y endpoint administrativo de Recuperación Automática de Retratos Abandonados.
 * - GET: invocable por Vercel Cron (Authorization: Bearer <CRON_SECRET>) o Admin (?dryRun=1 para auditar).
 * - POST: disparo manual desde el Dashboard Admin (Notificaciones) o webhook autenticado.
 */
export async function GET(req: Request) {
  return handleRequest(req, false);
}

export async function POST(req: Request) {
  return handleRequest(req, true);
}

async function handleRequest(req: Request, readJsonBody: boolean) {
  try {
    const url = new URL(req.url);
    const { authorized, isAdminCaller } = await authorizeCronOrAdmin(req, url);

    if (!authorized) {
      return NextResponse.json(
        { error: "No autorizado. Se requiere CRON_SECRET o sesión Admin." },
        { status: 401 },
      );
    }

    let body: Record<string, unknown> = {};
    if (readJsonBody) {
      try {
        const parsed = await req.json();
        if (parsed && typeof parsed === "object") {
          body = parsed as Record<string, unknown>;
        }
      } catch {
        body = {};
      }
    }

    const dryRun =
      url.searchParams.get("dryRun") === "1" ||
      url.searchParams.get("dryRun") === "true" ||
      body.dryRun === true;

    const minAgeHours =
      parseOptionalNumber(body.minAgeHours) ??
      parseOptionalNumber(url.searchParams.get("minAgeHours"));
    const maxAgeHours =
      parseOptionalNumber(body.maxAgeHours) ??
      parseOptionalNumber(url.searchParams.get("maxAgeHours"));
    const cooldownHours =
      parseOptionalNumber(body.cooldownHours) ??
      parseOptionalNumber(url.searchParams.get("cooldownHours"));
    const limit =
      parseOptionalNumber(body.limit) ??
      parseOptionalNumber(url.searchParams.get("limit"));

    const effectiveAppUrl = req.headers.get("x-forwarded-host")
      ? getRequestOrigin(req)
      : resolveAppUrl();

    const result = await runAbandonedPortraitRecovery({
      minAgeHours,
      maxAgeHours,
      cooldownHours,
      limit,
      dryRun,
      allowImmediateTesting: isAdminCaller,
      appUrl: effectiveAppUrl,
    });

    return NextResponse.json({
      success: true,
      timestamp: new Date().toISOString(),
      ...result,
    });
  } catch (error: any) {
    console.error("[cron/abandoned-portraits] Error:", error);
    return NextResponse.json(
      {
        error:
          error?.message ||
          "Error interno en recuperación de retratos abandonados.",
      },
      { status: 500 },
    );
  }
}
