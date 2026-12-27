import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { isAdminRole } from "@/lib/auth";
import {
  getAuthoritativeSessionUser,
  reorderWallArtCharacters,
} from "@/lib/db-service";
import { getCharacterManualOrder } from "@/lib/character-engagement";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const admin = await getAuthoritativeSessionUser(request);
    if (!admin || !isAdminRole(admin.role)) {
      return NextResponse.json({ error: "No autorizado." }, { status: 403 });
    }
    const pinnedIds = await getCharacterManualOrder();
    return NextResponse.json({ pinnedIds });
  } catch (err) {
    console.error("[GET /api/admin/characters/reorder] Error:", err);
    return NextResponse.json({ pinnedIds: [] });
  }
}

export async function POST(request: NextRequest) {
  try {
    const admin = await getAuthoritativeSessionUser(request);
    if (!admin || !isAdminRole(admin.role)) {
      return NextResponse.json({ error: "No autorizado." }, { status: 403 });
    }

    const body = await request.json().catch(() => ({}));
    const orderedIds = Array.isArray(body?.orderedIds)
      ? body.orderedIds
          .map((id: unknown) => String(id || "").trim())
          .filter(Boolean)
      : [];
    const pinnedIds = Array.isArray(body?.pinnedIds)
      ? body.pinnedIds
          .map((id: unknown) => String(id || "").trim())
          .filter(Boolean)
      : undefined;

    if (orderedIds.length === 0 && pinnedIds === undefined) {
      return NextResponse.json(
        { error: "Se requiere una lista válida de personajes para reordenar." },
        { status: 400 },
      );
    }

    const result = await reorderWallArtCharacters(orderedIds, pinnedIds);

    try {
      revalidatePath("/");
      revalidatePath("/products");
      revalidatePath("/products/cuadros-personalizados");
    } catch {}

    return NextResponse.json({
      success: true,
      orderedIds: result.orderedIds,
      pinnedIds: result.pinnedIds,
    });
  } catch (err) {
    console.error("[POST /api/admin/characters/reorder] Error:", err);
    return NextResponse.json(
      { error: "No se pudo guardar el orden de los personajes." },
      { status: 500 },
    );
  }
}
