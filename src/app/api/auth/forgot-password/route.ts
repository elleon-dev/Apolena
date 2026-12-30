import { NextRequest, NextResponse } from "next/server";
import { findProfileByEmail, enqueueEmail } from "@/lib/db-service";
import { signPasswordResetToken } from "@/lib/auth";
import { getRequestOrigin } from "@/lib/app-url";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";

    if (!email || !email.includes("@")) {
      return NextResponse.json(
        { success: false, error: "Ingresa un correo electrónico válido" },
        { status: 400 },
      );
    }

    const profile = await findProfileByEmail(email);

    if (!profile) {
      return NextResponse.json(
        {
          success: false,
          code: "USER_NOT_FOUND",
          error:
            "No encontramos una cuenta registrada con ese correo electrónico. Verifica que esté bien escrito o crea una cuenta nueva.",
        },
        { status: 404 },
      );
    }

    if (profile.is_active === false) {
      return NextResponse.json(
        {
          success: false,
          code: "ACCOUNT_INACTIVE",
          error:
            "Esta cuenta se encuentra desactivada. Contáctanos si necesitas ayuda para reactivarla.",
        },
        { status: 403 },
      );
    }

    const token = await signPasswordResetToken(profile.email, profile.id);
    const appUrl = getRequestOrigin(req);
    const resetUrl = `${appUrl}/auth/reset-password?token=${encodeURIComponent(token)}`;

    await enqueueEmail({
      to_email: profile.email,
      subject: "Recupera tu contraseña en Apolena",
      template: "password_reset",
      data: {
        name: profile.name || "Cliente",
        reset_url: resetUrl,
      },
    });

    return NextResponse.json({
      success: true,
      message:
        "Te enviamos un enlace seguro a tu correo para restablecer tu contraseña. Revisa tu bandeja de entrada o carpeta de spam.",
    });
  } catch (error: any) {
    console.error("[forgot-password error]:", error);
    return NextResponse.json(
      { success: false, error: "Ocurrió un error al procesar tu solicitud" },
      { status: 500 },
    );
  }
}
