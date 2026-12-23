import crypto from "crypto";
import { resolveAppUrl } from "@/lib/app-url";

function getUnsubscribeSecret(): string {
  return (
    process.env.EMAIL_UNSUBSCRIBE_SECRET?.trim() ||
    process.env.AUTH_SECRET?.trim() ||
    process.env.JWT_SECRET?.trim() ||
    process.env.NEXTAUTH_SECRET?.trim() ||
    "apolena-unsubscribe-default-key-v1"
  );
}

export function createUnsubscribeToken(email: string): string {
  const normalized = email.trim().toLowerCase();
  return crypto
    .createHmac("sha256", getUnsubscribeSecret())
    .update(`unsubscribe:${normalized}`)
    .digest("hex")
    .slice(0, 32);
}

export function verifyUnsubscribeToken(email: string, token: string): boolean {
  if (!email || !token) return false;
  const expected = createUnsubscribeToken(email);
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(token.trim(), "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function buildUnsubscribeUrl(email: string, appUrl?: string): string {
  const baseUrl = resolveAppUrl(appUrl);
  const normalized = email.trim().toLowerCase();
  const token = createUnsubscribeToken(normalized);
  return `${baseUrl}/api/unsubscribe?email=${encodeURIComponent(normalized)}&token=${encodeURIComponent(token)}`;
}

/**
 * Inyecta de forma uniforme el aviso legal de baja al final de cualquier correo HTML de Apolena.
 */
export function injectUnsubscribeFooter(
  html: string,
  unsubscribeUrl: string,
): string {
  if (!html || html.includes("/api/unsubscribe?")) {
    return html;
  }

  const footerBlock = `
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#FFFBF2;padding:12px 16px 28px 16px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
  <tr>
    <td align="center">
      <div style="max-width:560px;margin:0 auto;border-top:1px solid #E8DEC8;padding-top:14px;text-align:center;font-size:11px;line-height:1.6;color:#78716c;">
        <p style="margin:0 0 4px 0;">
          Recibes este correo de <strong>Apolena Studio</strong> (Lima, Perú).
        </p>
        <p style="margin:0;">
          ¿No deseas seguir recibiendo correos de Apolena?
          <a href="${unsubscribeUrl}" target="_blank" rel="noopener noreferrer" style="color:#174B3D;font-weight:600;text-decoration:underline;">
            Haz clic aquí para darte de baja
          </a>.
        </p>
      </div>
    </td>
  </tr>
</table>`;

  if (/<\/body>/i.test(html)) {
    return html.replace(/<\/body>/i, `${footerBlock}</body>`);
  }
  return `${html}${footerBlock}`;
}
