import { NextRequest, NextResponse } from "next/server";
import { prisma, isDatabaseConfigured } from "@/lib/prisma";
import { isAdminRole } from "@/lib/auth";
import {
  getAuthoritativeSessionUser,
  getPlatformSettings,
} from "@/lib/db-service";
import { dispatchEmailWithResend } from "@/lib/email-service";
import { resolveAppUrl } from "@/lib/app-url";

export const dynamic = "force-dynamic";

const ALLOWED_PROVIDERS = new Set(["openai", "gemini", "google", "fal"]);
const IP_RATE_WINDOW_MS = 15 * 60 * 1000;
const MAX_REPORTS_PER_IP_WINDOW = 2;
const RECENT_FAILURE_LOOKBACK_MS = 15 * 60 * 1000;
const ipReportHistory = new Map<string, number[]>();

function extractClientIp(request: NextRequest): string {
  const fwd = request.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0]?.trim() || "unknown";
  return request.headers.get("x-real-ip")?.trim() || "unknown";
}

function isSameOriginBrowserRequest(request: NextRequest): boolean {
  const expectedHost = (
    request.headers.get("x-forwarded-host") ||
    request.headers.get("host") ||
    ""
  )
    .split(",")[0]
    ?.trim()
    .toLowerCase();
  if (!expectedHost) return false;

  const origin = request.headers.get("origin");
  const referer = request.headers.get("referer");
  const source = origin || referer;
  if (!source) return false;

  try {
    return new URL(source).host.toLowerCase() === expectedHost;
  } catch {
    return false;
  }
}

function isIpRateLimited(ip: string): boolean {
  const now = Date.now();
  const recent = (ipReportHistory.get(ip) || []).filter(
    (ts) => now - ts < IP_RATE_WINDOW_MS,
  );
  if (recent.length >= MAX_REPORTS_PER_IP_WINDOW) {
    ipReportHistory.set(ip, recent);
    return true;
  }
  recent.push(now);
  ipReportHistory.set(ip, recent);
  if (ipReportHistory.size > 500) {
    Array.from(ipReportHistory.entries()).forEach(([key, timestamps]) => {
      const alive = timestamps.filter((ts) => now - ts < IP_RATE_WINDOW_MS);
      if (alive.length === 0) ipReportHistory.delete(key);
    });
  }
  return false;
}

export interface AiProviderHealthState {
  activeAlert: boolean;
  alertCount: number;
  lastAlertAt: string | null;
  lastEmailSentAt: string | null;
  lastProvider: string;
  lastReason: string;
  lastReporterEmail: string | null;
  resolvedAt: string | null;
  resolvedBy: string | null;
}

const DEFAULT_HEALTH_STATE: AiProviderHealthState = {
  activeAlert: false,
  alertCount: 0,
  lastAlertAt: null,
  lastEmailSentAt: null,
  lastProvider: "openai",
  lastReason: "",
  lastReporterEmail: null,
  resolvedAt: null,
  resolvedBy: null,
};

const EMAIL_COOLDOWN_MS = 15 * 60 * 1000; // 15 minutos entre correos para evitar spam

export async function POST(request: NextRequest) {
  try {
    const sessionUser = await getAuthoritativeSessionUser(request).catch(
      () => null,
    );
    const isAdmin = Boolean(sessionUser && isAdminRole(sessionUser.role));

    if (!isAdmin) {
      if (!isSameOriginBrowserRequest(request)) {
        return NextResponse.json(
          { error: "Solicitud no permitida desde origen externo." },
          { status: 403 },
        );
      }
      const clientIp = extractClientIp(request);
      if (isIpRateLimited(clientIp)) {
        return NextResponse.json(
          {
            error:
              "Ya recibimos tu reporte hace unos minutos. Nuestro equipo lo está revisando.",
          },
          { status: 429 },
        );
      }
    }

    const body = await request.json().catch(() => ({}));
    const rawProvider =
      typeof body?.provider === "string"
        ? body.provider.trim().toLowerCase()
        : "openai";
    const provider = ALLOWED_PROVIDERS.has(rawProvider)
      ? rawProvider
      : "openai";
    const reason =
      typeof body?.reason === "string" && body.reason.trim()
        ? body.reason.trim().slice(0, 300)
        : "Un usuario reportó que el servicio de generación alcanzó el límite de créditos (Error 429).";

    // Si el reporte no proviene de un Admin, verificamos en BD que realmente haya ocurrido
    // un fallo reciente en generación para impedir falsas alertas o spam externo.
    if (!isAdmin && isDatabaseConfigured()) {
      const cutoff = new Date(Date.now() - RECENT_FAILURE_LOOKBACK_MS);
      const recentFailedJob = await prisma.generationJob
        .findFirst({
          where: {
            status: "failed",
            updated_at: { gte: cutoff },
          },
          select: { id: true },
        })
        .catch(() => null);

      if (!recentFailedJob) {
        return NextResponse.json({
          ok: true,
          emailDispatched: false,
          verified: false,
          message:
            "Gracias por avisarnos. Nuestro equipo revisará el estado del servicio.",
        });
      }
    }

    const nowIso = new Date().toISOString();

    let currentState: AiProviderHealthState = { ...DEFAULT_HEALTH_STATE };
    if (isDatabaseConfigured()) {
      const existing = await prisma.platformSetting
        .findUnique({ where: { key: "AI_PROVIDER_HEALTH" } })
        .catch(() => null);
      if (existing?.value && typeof existing.value === "object") {
        currentState = {
          ...DEFAULT_HEALTH_STATE,
          ...(existing.value as Partial<AiProviderHealthState>),
        };
      }
    }

    const lastEmailTime = currentState.lastEmailSentAt
      ? new Date(currentState.lastEmailSentAt).getTime()
      : 0;
    const shouldSendEmail =
      !lastEmailTime || Date.now() - lastEmailTime >= EMAIL_COOLDOWN_MS;

    const nextState: AiProviderHealthState = {
      ...currentState,
      activeAlert: true,
      alertCount: (currentState.alertCount || 0) + 1,
      lastAlertAt: nowIso,
      lastEmailSentAt: shouldSendEmail ? nowIso : currentState.lastEmailSentAt,
      lastProvider: provider,
      lastReason: reason,
      lastReporterEmail: sessionUser?.email || "Visitante anónimo",
    };

    if (isDatabaseConfigured()) {
      await prisma.platformSetting.upsert({
        where: { key: "AI_PROVIDER_HEALTH" },
        update: {
          value: nextState as any,
          category: "notifications",
          description:
            "Estado y alertas de créditos/cuota de los motores de IA (OpenAI / Gemini)",
        },
        create: {
          key: "AI_PROVIDER_HEALTH",
          value: nextState as any,
          category: "notifications",
          description:
            "Estado y alertas de créditos/cuota de los motores de IA (OpenAI / Gemini)",
        },
      });
    }

    let emailDispatched = false;
    if (shouldSendEmail) {
      const settings = await getPlatformSettings();
      const adminEmails =
        settings.ADMIN_NOTIFICATION_EMAILS.emails?.filter((e) =>
          e.includes("@"),
        ) || [];
      const adminEmail = adminEmails[0] || "apolenaperu@gmail.com";
      const ccEmails = adminEmails.slice(1);
      const appUrl = resolveAppUrl();
      const subject = `[ALERTA CRÉDITOS IA] Límite alcanzado en ${provider.toUpperCase()} — Apolena`;
      const emailData = {
        provider,
        reason,
        alert_count: nextState.alertCount,
        reporter: nextState.lastReporterEmail,
        reported_at: nowIso,
        app_url: appUrl,
      };

      if (isDatabaseConfigured()) {
        const queueRow = await prisma.emailQueue.create({
          data: {
            to_email: adminEmail,
            cc: ccEmails,
            subject,
            template: "ai_quota_alert",
            data: emailData,
            status: "pending",
          },
        });

        const dispatch = await dispatchEmailWithResend({
          to: adminEmail,
          cc: ccEmails,
          subject,
          template: "ai_quota_alert",
          data: emailData,
        });

        emailDispatched = dispatch.sent;
        await prisma.emailQueue.update({
          where: { id: queueRow.id },
          data: dispatch.sent
            ? { status: "sent", attempts: 1 }
            : {
                attempts: 1,
                last_error: dispatch.error || "Pendiente de despacho",
              },
        });
      }
    }

    return NextResponse.json({
      ok: true,
      emailDispatched,
      message:
        "Gracias por avisarnos. Nuestro equipo ya recibió la alerta y recargará el servicio en breve.",
    });
  } catch (err) {
    console.error("[ai-quota-alert] Error:", err);
    return NextResponse.json(
      { error: "No se pudo enviar la alerta en este momento." },
      { status: 500 },
    );
  }
}
