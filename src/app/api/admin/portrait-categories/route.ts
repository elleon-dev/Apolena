import { NextRequest, NextResponse } from "next/server";
import { getSessionUser, isAdminRole } from "@/lib/auth";
import {
  deletePortraitCategory,
  getPortraitCategories,
  reorderPortraitCategories,
  upsertPortraitCategory,
} from "@/lib/db-service";
import { revalidateStorefrontCatalog } from "@/lib/revalidate-storefront";

export const dynamic = "force-dynamic";

function revalidateStorefront() {
  revalidateStorefrontCatalog();
}

export async function GET(req: NextRequest) {
  try {
    const user = await getSessionUser(req);
    if (!user || !isAdminRole(user.role)) {
      return NextResponse.json({ error: "No autorizado" }, { status: 403 });
    }
    const categories = await getPortraitCategories(false, {
      includeSubcategories: true,
    });
    return NextResponse.json({ categories });
  } catch (err: any) {
    console.error("[GET /api/admin/portrait-categories] Error:", err);
    return NextResponse.json(
      { error: err?.message || "No se pudieron cargar las categorías." },
      { status: 500 },
    );
  }
}

export async function POST(req: NextRequest) {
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

    const saved = await upsertPortraitCategory({
      id: typeof body.id === "string" ? body.id.trim() : undefined,
      parent_id:
        body.parent_id !== undefined
          ? typeof body.parent_id === "string" && body.parent_id.trim()
            ? body.parent_id.trim()
            : null
          : undefined,
      name,
      description:
        body.description !== undefined ? body.description : undefined,
      image_url: body.image_url !== undefined ? body.image_url : undefined,
      image_position:
        typeof body.image_position === "string"
          ? body.image_position
          : "object-top",
      show_on_home:
        typeof body.show_on_home === "boolean"
          ? body.show_on_home
          : body.parent_id
            ? false
            : true,
      is_active: typeof body.is_active === "boolean" ? body.is_active : true,
    });

    if (!saved) {
      return NextResponse.json(
        { error: "No se pudo guardar la categoría." },
        { status: 400 },
      );
    }

    revalidateStorefront();
    const categories = await getPortraitCategories(false, {
      includeSubcategories: true,
    });
    return NextResponse.json({ success: true, category: saved, categories });
  } catch (err: any) {
    console.error("[POST /api/admin/portrait-categories] Error:", err);
    return NextResponse.json(
      { error: err?.message || "Error al crear la categoría." },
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

    if (Array.isArray(body?.orderedIds) && body.orderedIds.length > 0) {
      const categories = await reorderPortraitCategories(body.orderedIds);
      revalidateStorefront();
      return NextResponse.json({ success: true, categories });
    }

    const name = typeof body?.name === "string" ? body.name.trim() : "";
    const id = typeof body?.id === "string" ? body.id.trim() : "";
    if (!id || !name) {
      return NextResponse.json(
        { error: "ID y nombre de la categoría son obligatorios." },
        { status: 400 },
      );
    }

    const updated = await upsertPortraitCategory({
      id,
      parent_id:
        body.parent_id !== undefined
          ? typeof body.parent_id === "string" && body.parent_id.trim()
            ? body.parent_id.trim()
            : null
          : undefined,
      name,
      description:
        body.description !== undefined ? body.description : undefined,
      image_url: body.image_url !== undefined ? body.image_url : undefined,
      image_position:
        typeof body.image_position === "string"
          ? body.image_position
          : undefined,
      show_on_home:
        typeof body.show_on_home === "boolean" ? body.show_on_home : undefined,
      is_active:
        typeof body.is_active === "boolean" ? body.is_active : undefined,
    });

    if (!updated) {
      return NextResponse.json(
        { error: "No se pudo actualizar la categoría." },
        { status: 400 },
      );
    }

    revalidateStorefront();
    const categories = await getPortraitCategories(false, {
      includeSubcategories: true,
    });
    return NextResponse.json({ success: true, category: updated, categories });
  } catch (err: any) {
    console.error("[PATCH /api/admin/portrait-categories] Error:", err);
    return NextResponse.json(
      { error: err?.message || "Error al actualizar la categoría." },
      { status: 500 },
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const user = await getSessionUser(req);
    if (!user || !isAdminRole(user.role)) {
      return NextResponse.json({ error: "No autorizado" }, { status: 403 });
    }
    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id")?.trim() || "";
    if (!id) {
      return NextResponse.json(
        { error: "Falta el ID de la categoría." },
        { status: 400 },
      );
    }
    await deletePortraitCategory(id);
    revalidateStorefront();
    const categories = await getPortraitCategories(false, {
      includeSubcategories: true,
    });
    return NextResponse.json({ success: true, categories });
  } catch (err: any) {
    console.error("[DELETE /api/admin/portrait-categories] Error:", err);
    return NextResponse.json(
      { error: err?.message || "No se pudo eliminar la categoría." },
      { status: 500 },
    );
  }
}
