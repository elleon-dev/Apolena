import { NextResponse } from "next/server";
import { isAdminRole } from "@/lib/auth";
import { getAuthoritativeSessionUser } from "@/lib/db-service";
import {
  getLearnedDesignProfile,
  listDesignLearningSummaries,
  recordAdminDesignFeedback,
  resetDesignLearnedRules,
  type AdminFeedbackTag,
} from "@/lib/design-learning-engine";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const user = await getAuthoritativeSessionUser(request);
    if (!user || !isAdminRole(user.role)) {
      return NextResponse.json(
        { error: "Acceso denegado. Solo administradores." },
        { status: 403 },
      );
    }

    const url = new URL(request.url);
    const slug = url.searchParams.get("slug")?.trim();
    if (slug) {
      const profile = await getLearnedDesignProfile(slug);
      return NextResponse.json({ success: true, profile });
    }

    const profiles = await listDesignLearningSummaries();
    return NextResponse.json({ success: true, profiles });
  } catch (err: any) {
    console.error("[GET /api/admin/design-learning] error:", err);
    return NextResponse.json(
      { error: err?.message || "No se pudo consultar el aprendizaje IA." },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  try {
    const user = await getAuthoritativeSessionUser(request);
    if (!user || !isAdminRole(user.role)) {
      return NextResponse.json(
        { error: "Acceso denegado. Solo administradores." },
        { status: 403 },
      );
    }

    const body = await request.json().catch(() => ({}));
    const templateSlug =
      typeof body.templateSlug === "string" ? body.templateSlug.trim() : "";
    const verdict =
      body.verdict === "approve" || body.verdict === "improve"
        ? (body.verdict as "approve" | "improve")
        : null;

    if (!templateSlug || !verdict) {
      return NextResponse.json(
        { error: "Faltan datos válidos (templateSlug y verdict)." },
        { status: 400 },
      );
    }

    const tags = Array.isArray(body.tags)
      ? (body.tags as AdminFeedbackTag[])
      : [];
    const adminNote =
      typeof body.adminNote === "string" ? body.adminNote.trim() : null;
    const lastScore =
      typeof body.lastScore === "number" && Number.isFinite(body.lastScore)
        ? body.lastScore
        : null;

    const profile = await recordAdminDesignFeedback({
      templateSlug,
      verdict,
      tags,
      adminNote,
      lastScore,
    });

    if (!profile) {
      return NextResponse.json(
        {
          error:
            "No se pudo guardar el aprendizaje en la base de datos. Verifica la conexión.",
        },
        { status: 503 },
      );
    }

    return NextResponse.json({ success: true, profile });
  } catch (err: any) {
    console.error("[POST /api/admin/design-learning] error:", err);
    return NextResponse.json(
      { error: err?.message || "No se pudo guardar el aprendizaje del diseño." },
      { status: 500 },
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const user = await getAuthoritativeSessionUser(request);
    if (!user || !isAdminRole(user.role)) {
      return NextResponse.json(
        { error: "Acceso denegado. Solo administradores." },
        { status: 403 },
      );
    }

    const url = new URL(request.url);
    const slug = url.searchParams.get("slug")?.trim();
    if (!slug) {
      return NextResponse.json(
        { error: "Falta el parámetro slug." },
        { status: 400 },
      );
    }

    const profile = await resetDesignLearnedRules(slug);
    return NextResponse.json({ success: true, profile });
  } catch (err: any) {
    console.error("[DELETE /api/admin/design-learning] error:", err);
    return NextResponse.json(
      { error: err?.message || "No se pudo reiniciar el aprendizaje IA." },
      { status: 500 },
    );
  }
}
