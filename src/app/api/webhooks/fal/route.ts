import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { getJobById, saveJob } from "@/lib/supabase";

function safeCompareSecret(provided: string, expected: string): boolean {
  const a = Buffer.from(provided, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function isSafeHttpsImageUrl(url: unknown): url is string {
  if (typeof url !== "string" || !url.trim()) return false;
  try {
    const parsed = new URL(url.trim());
    if (parsed.protocol !== "https:") return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === "localhost" ||
      host === "127.0.0.1" ||
      host === "0.0.0.0" ||
      host.endsWith(".local")
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export async function POST(req: NextRequest) {
  try {
    const configuredSecret = process.env.FAL_WEBHOOK_SECRET?.trim();
    if (!configuredSecret) {
      return NextResponse.json(
        { success: false, error: "Webhook no habilitado." },
        { status: 503 },
      );
    }

    const authHeader = req.headers.get("authorization");
    const bearer = authHeader?.startsWith("Bearer ")
      ? authHeader.slice(7).trim()
      : "";
    const headerSecret = req.headers.get("x-fal-webhook-secret")?.trim() || "";
    const querySecret = req.nextUrl.searchParams.get("token")?.trim() || "";
    const providedSecret = bearer || headerSecret || querySecret;

    if (!providedSecret || !safeCompareSecret(providedSecret, configuredSecret)) {
      return NextResponse.json(
        { success: false, error: "Firma de webhook inválida." },
        { status: 401 },
      );
    }

    const payload = await req.json();

    const requestId =
      typeof payload.request_id === "string"
        ? payload.request_id
        : typeof payload.requestId === "string"
          ? payload.requestId
          : undefined;
    const status = payload.status; // 'OK' | 'ERROR'
    const imageUrl =
      payload.payload?.images?.[0]?.url || payload.payload?.image?.url;
    const customJobId =
      payload.custom_id || req.nextUrl.searchParams.get("jobId");

    if (!customJobId || typeof customJobId !== "string") {
      return NextResponse.json(
        { success: false, error: "JobId missing in webhook" },
        { status: 400 },
      );
    }

    const job = await getJobById(customJobId);
    if (!job) {
      return NextResponse.json(
        { success: false, error: "Job not found" },
        { status: 404 },
      );
    }

    // Validar que el requestId coincida si el job ya tenía uno vinculado
    if (job.falRequestId && requestId && job.falRequestId !== requestId) {
      return NextResponse.json(
        { success: false, error: "RequestId mismatch" },
        { status: 403 },
      );
    }

    if (status === "OK" && isSafeHttpsImageUrl(imageUrl)) {
      await saveJob({
        ...job,
        status: "completed",
        progress: 100,
        currentStep: "Completado vía webhook de fal.ai",
        outputImageUrl: imageUrl,
        hdOutputImageUrl: imageUrl,
        falRequestId: requestId || job.falRequestId,
      });
    } else if (status === "ERROR") {
      await saveJob({
        ...job,
        status: "failed",
        errorMessage:
          typeof payload.error === "string"
            ? payload.error.slice(0, 300)
            : "Error reportado por fal.ai",
        currentStep: "Fallo en fal.ai",
      });
    }

    return NextResponse.json({ success: true, processed: true });
  } catch (error: any) {
    console.error("[FalWebhook] Error processing webhook:", error);
    return NextResponse.json(
      { success: false, error: error?.message || "Error parsing webhook" },
      { status: 500 },
    );
  }
}
