import { NextResponse } from "next/server";
import { isDatabaseConfigured, prisma } from "@/lib/prisma";
import { verifyUnsubscribeToken } from "@/lib/email-unsubscribe";
import { resolveAppUrl } from "@/lib/app-url";

export const dynamic = "force-dynamic";

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function renderHtmlPage(params: {
  title: string;
  heading: string;
  body: string;
  homeUrl: string;
  ok: boolean;
}) {
  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="robots" content="noindex, nofollow" />
  <title>${escapeHtml(params.title)} · Apolena</title>
</head>
<body style="margin:0;padding:24px;min-height:100vh;background:#FFFBF2;color:#141414;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;display:flex;align-items:center;justify-content:center;">
  <main style="max-width:460px;width:100%;background:#ffffff;border:1px solid #E8DEC8;border-radius:24px;padding:32px 28px;text-align:center;box-shadow:0 12px 32px rgba(23,75,61,0.08);">
    <div style="width:48px;height:48px;margin:0 auto 16px;border-radius:999px;background:${params.ok ? "#EBF5F0" : "#FEF2F2"};color:${params.ok ? "#174B3D" : "#B91C1C"};display:flex;align-items:center;justify-content:center;font-size:22px;font-weight:700;">
      ${params.ok ? "✓" : "!"}
    </div>
    <h1 style="margin:0 0 10px;font-family:Georgia,serif;font-size:24px;color:#174B3D;line-height:1.2;">
      ${escapeHtml(params.heading)}
    </h1>
    <p style="margin:0 0 24px;font-size:14px;line-height:1.6;color:#57534e;">
      ${params.body}
    </p>
    <a href="${escapeHtml(params.homeUrl)}" style="display:inline-block;padding:12px 24px;border-radius:999px;background:#174B3D;color:#ffffff;text-decoration:none;font-size:13px;font-weight:700;">
      Volver a Apolena
    </a>
  </main>
</body>
</html>`;
}

async function processUnsubscribe(email: string) {
  if (!isDatabaseConfigured()) return;
  const normalized = email.trim().toLowerCase();
  await prisma.newsletterSubscriber
    .upsert({
      where: { email: normalized },
      update: { is_active: false },
      create: {
        email: normalized,
        source: "unsubscribe",
        is_active: false,
      },
    })
    .catch(() => {});

  // También marcar cualquier carrito de recuperación pendiente como cerrado para no volver a contactar
  await prisma.leadRecoveryCart
    .updateMany({
      where: { email: normalized, converted_at: null },
      data: { converted_at: new Date() },
    })
    .catch(() => {});
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const email = (url.searchParams.get("email") || "").trim().toLowerCase();
  const token = (url.searchParams.get("token") || "").trim();
  const homeUrl = resolveAppUrl(url.origin);

  if (!email || !verifyUnsubscribeToken(email, token)) {
    const html = renderHtmlPage({
      title: "Enlace inválido",
      heading: "Enlace de baja inválido",
      body: "No pudimos verificar tu solicitud de baja. Si deseas dejar de recibir correos, escríbenos o intenta desde el enlace más reciente de tu bandeja.",
      homeUrl,
      ok: false,
    });
    return new NextResponse(html, {
      status: 400,
      headers: { "Content-Type": "text/html; charset=utf-8" },
    });
  }

  await processUnsubscribe(email);

  const html = renderHtmlPage({
    title: "Suscripción cancelada",
    heading: "Has sido dado de baja",
    body: `Hemos actualizado tus preferencias para <strong>${escapeHtml(email)}</strong>. Ya no recibirás correos promocionales ni recordatorios de Apolena.`,
    homeUrl,
    ok: true,
  });

  return new NextResponse(html, {
    status: 200,
    headers: { "Content-Type": "text/html; charset=utf-8" },
  });
}

// Soporte RFC 8058 (List-Unsubscribe-Post: List-Unsubscribe=One-Click en Gmail / Apple Mail)
export async function POST(request: Request) {
  const url = new URL(request.url);
  const email = (url.searchParams.get("email") || "").trim().toLowerCase();
  const token = (url.searchParams.get("token") || "").trim();

  if (!email || !verifyUnsubscribeToken(email, token)) {
    return NextResponse.json({ error: "Token inválido." }, { status: 400 });
  }

  await processUnsubscribe(email);
  return NextResponse.json({ ok: true, unsubscribed: email });
}
