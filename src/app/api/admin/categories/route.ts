import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { getSessionUser, isAdminRole } from "@/lib/auth";
import {
  getCatalogCategories,
  updateCatalogCategoryMeta,
} from "@/lib/db-service";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const user = await getSessionUser(req);
    if (!user || !isAdminRole(user.role)) {
      return NextResponse.json({ error: "No autorizado" }, { status: 403 });
    }
    const categories = await getCatalogCategories();
    return NextResponse.json({ categories });
  } catch (err: any) {
    console.error("[GET /api/admin/categories] Error:", err);
    return NextResponse.json(
      { error: err?.message || "No se pudieron cargar las categorías." },
      { status: 500 },
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const user = await getSessionUser(req);
    if (!user || !isAdminRole(user.role)) {
      return NextResponse.json({ error: "No autorizado" }, { status: 403 });
    }

    const body = await req.json();
    const name = typeof body?.name === "string" ? body.name.trim() : "";
    if (!name) {
      return NextResponse.json(
        { error: "El nombre de la categoría es obligatorio." },
        { status: 400 },
      );
    }

    const updated = await updateCatalogCategoryMeta({
      name,
      description:
        body.description !== undefined ? body.description : undefined,
      cover_image_url:
        body.cover_image_url !== undefined ? body.cover_image_url : undefined,
      show_on_home:
        typeof body.show_on_home === "boolean" ? body.show_on_home : undefined,
    });

    if (!updated) {
      return NextResponse.json(
        { error: "No se pudo actualizar la categoría." },
        { status: 400 },
      );
    }

    try {
      revalidatePath("/");
      revalidatePath("/products");
    } catch {}

    return NextResponse.json({ success: true, category: updated });
  } catch (err: any) {
    console.error("[PATCH /api/admin/categories] Error:", err);
    return NextResponse.json(
      { error: err?.message || "Error al guardar la categoría." },
      { status: 500 },
    );
  }
}
