import { NextRequest, NextResponse } from "next/server";
import {
  getCharacterEngagementStats,
  normalizeCharacterSlug,
  recordCharacterEngagement,
} from "@/lib/character-engagement";
import { invalidateProductsCache } from "@/lib/db-service";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const stats = await getCharacterEngagementStats();
    return NextResponse.json({ stats });
  } catch (err) {
    console.error("[GET /api/characters/engagement] Error:", err);
    return NextResponse.json({ stats: {} }, { status: 200 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const slug = normalizeCharacterSlug(body?.slug || "");
    const action = body?.action;

    if (!slug) {
      return NextResponse.json(
        { error: "Personaje inválido." },
        { status: 400 },
      );
    }

    if (action !== "like" && action !== "unlike" && action !== "share") {
      return NextResponse.json(
        { error: "Acción inválida." },
        { status: 400 },
      );
    }

    const updated = await recordCharacterEngagement(slug, action);
    if (action === "like" || action === "unlike") {
      invalidateProductsCache();
    }
    return NextResponse.json({
      success: true,
      slug,
      likes: updated.likes,
      shares: updated.shares,
    });
  } catch (err) {
    console.error("[POST /api/characters/engagement] Error:", err);
    return NextResponse.json(
      { error: "No se pudo registrar la interacción." },
      { status: 500 },
    );
  }
}
