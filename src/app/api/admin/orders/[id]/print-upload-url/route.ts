import { NextRequest, NextResponse } from "next/server";
import { isAdminRole } from "@/lib/auth";
import { findOrderById, getAuthoritativeSessionUser } from "@/lib/db-service";
import { isSupabaseConfigured, supabase } from "@/lib/supabase";
import { SUPABASE_MEDIA_BUCKET } from "@/lib/image-storage";

export const dynamic = "force-dynamic";

/**
 * Genera una URL firmada de Supabase Storage para subir archivos de imprenta HD (+4 cm)
 * directamente desde el navegador del Admin sin pasar por el límite de 4.5 MB de Vercel Serverless.
 */
export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } },
) {
  try {
    const admin = await getAuthoritativeSessionUser(request);
    if (!admin || !isAdminRole(admin.role)) {
      return NextResponse.json(
        { error: "Acceso denegado. Exclusivo para administradores." },
        { status: 403 },
      );
    }

    const order = await findOrderById(params.id);
    if (!order) {
      return NextResponse.json(
        { error: "Orden no encontrada." },
        { status: 404 },
      );
    }

    if (!isSupabaseConfigured || !supabase) {
      return NextResponse.json(
        { configured: false, error: "Supabase Storage no configurado." },
        { status: 200 },
      );
    }

    const body = await request.json().catch(() => ({}));
    const rawName = String(body.filename || "arte-imprenta-300dpi.jpg").trim();
    const safeName = rawName
      .replace(/[^a-zA-Z0-9._-]/g, "-")
      .replace(/-+/g, "-")
      .slice(0, 120);
    const cleanOrderId = order.id.replace(/[^a-zA-Z0-9_-]/g, "");
    const objectPath = `orders/${cleanOrderId}/print-ready/${Date.now()}-${safeName}`;

    const { data, error } = await supabase.storage
      .from(SUPABASE_MEDIA_BUCKET)
      .createSignedUploadUrl(objectPath);

    if (error || !data?.signedUrl) {
      return NextResponse.json(
        {
          configured: false,
          error: error?.message || "No se pudo crear URL firmada de subida.",
        },
        { status: 500 },
      );
    }

    const { data: pubData } = supabase.storage
      .from(SUPABASE_MEDIA_BUCKET)
      .getPublicUrl(objectPath);

    return NextResponse.json({
      configured: true,
      signedUrl: data.signedUrl,
      token: data.token,
      path: objectPath,
      publicUrl: pubData?.publicUrl || null,
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Error al preparar subida de archivo maestro." },
      { status: 500 },
    );
  }
}
