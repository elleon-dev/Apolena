import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { isAdminRole } from "@/lib/auth";
import {
  getAuthoritativeSessionUser,
  invalidateProductsCache,
} from "@/lib/db-service";
import {
  getCharacterShowcaseMap,
  toggleCharacterShowcaseItem,
} from "@/lib/character-showcase";

export const dynamic = "force-dynamic";

const toggleSchema = z.object({
  characterSlug: z.string().trim().min(1),
  itemKey: z.string().trim().min(1),
  orderCode: z.string().trim().optional().default(""),
  imageUrl: z.string().trim().min(1),
  petName: z.string().trim().max(40).nullable().optional(),
  themeName: z.string().trim().max(80).nullable().optional(),
});

export async function GET(request: Request) {
  const user = await getAuthoritativeSessionUser(request);
  if (!user || !isAdminRole(user.role)) {
    return NextResponse.json({ error: "Acceso denegado." }, { status: 403 });
  }
  const map = await getCharacterShowcaseMap();
  return NextResponse.json({ map });
}

export async function POST(request: Request) {
  try {
    const user = await getAuthoritativeSessionUser(request);
    if (!user || !isAdminRole(user.role)) {
      return NextResponse.json({ error: "Acceso denegado." }, { status: 403 });
    }

    const body = await request.json().catch(() => null);
    const parsed = toggleSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Parámetros inválidos para galería de estilo." },
        { status: 400 },
      );
    }

    const result = await toggleCharacterShowcaseItem({
      ...parsed.data,
      updatedBy: user.id,
    });

    invalidateProductsCache();
    try {
      revalidatePath("/");
      revalidatePath("/products");
      revalidatePath("/products/cuadros-personalizados");
      revalidatePath("/products/cuadros-duo");
    } catch {}

    return NextResponse.json({
      ok: true,
      isFeatured: result.isFeatured,
      entries: result.entries,
      map: result.map,
      syncedVariantUrls: result.syncedVariantUrls,
      variantsLimitReached: result.variantsLimitReached,
    });
  } catch (error: any) {
    return NextResponse.json(
      { error: error?.message || "No se pudo actualizar la galería." },
      { status: 400 },
    );
  }
}
