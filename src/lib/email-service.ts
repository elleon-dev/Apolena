/**
 * Servicio de Envío de Correos con Resend API + Plantillas Oficiales de React Email
 * (Basado en https://react.email/templates adaptado para la identidad de Apolena Atelier)
 */

import * as React from "react";
import { render } from "@react-email/render";
import { resolveAppUrl } from "@/lib/app-url";
import {
  recordIntegrationSuccess,
  resolveIntegrationCredential,
} from "@/lib/integrations-service";
import {
  buildUnsubscribeUrl,
  injectUnsubscribeFooter,
} from "@/lib/email-unsubscribe";
import OrderCreatedBuyerEmail from "@/emails/OrderCreatedBuyerEmail";
import OrderCreatedAdminEmail from "@/emails/OrderCreatedAdminEmail";
import OrderStatusUpdatedEmail from "@/emails/OrderStatusUpdatedEmail";
import PasswordResetEmail from "@/emails/PasswordResetEmail";
import ClaimRegisteredConsumerEmail from "@/emails/ClaimRegisteredConsumerEmail";
import ClaimRegisteredAdminEmail from "@/emails/ClaimRegisteredAdminEmail";
import ContactInquiryEmail from "@/emails/ContactInquiryEmail";
import AbandonedPortraitRecoveryEmail from "@/emails/AbandonedPortraitRecoveryEmail";

export interface EmailAttachmentPayload {
  filename: string;
  content?: string; // Base64 sin prefijo data:
  path?: string; // URL pública HTTPS (Resend descarga el archivo directamente sin límite serverless)
}

export interface SendEmailPayload {
  to: string;
  cc?: string[];
  subject: string;
  template: string;
  data: Record<string, any>;
  attachments?: EmailAttachmentPayload[];
}

export function isResendConfigured(): boolean {
  const key = process.env.RESEND_API_KEY?.trim();
  return Boolean(
    key && key.startsWith("re_") && !key.includes("YOUR_") && !key.includes("..."),
  );
}

export async function isResendConfiguredAsync(): Promise<boolean> {
  const cred = await resolveIntegrationCredential("resend").catch(() => null);
  const key = (
    cred ? cred.apiKey : process.env.RESEND_API_KEY?.trim() || ""
  ).trim();
  return Boolean(
    key && key.startsWith("re_") && !key.includes("YOUR_") && !key.includes("..."),
  );
}

export async function renderEmailHtml(
  template: string,
  data: Record<string, any>,
): Promise<string> {
  const appUrl = resolveAppUrl(data.app_url);

  switch (template) {
    case "order_created_buyer":
      return await render(
        React.createElement(OrderCreatedBuyerEmail, {
          order_code: data.order_code,
          tracking_id: data.tracking_id,
          buyer_name: data.buyer_name,
          total_amount: Number(data.total_amount || 0),
          advance_amount: Number(data.advance_amount || 0),
          remaining_amount: Number(data.remaining_amount || 0),
          payment_method: data.payment_method,
          shipping_address:
            data.shipping_address ||
            (data.shipping ? `${data.shipping.address}, ${data.shipping.district || ""}` : ""),
          product_type: data.product_type || data.customizations?.product_type,
          items: Array.isArray(data.items) ? data.items : undefined,
          customizations: data.customizations,
          app_url: appUrl,
        }),
      );

    case "order_created_admin":
      return await render(
        React.createElement(OrderCreatedAdminEmail, {
          order_code: data.order_code,
          tracking_id: data.tracking_id,
          buyer_name: data.buyer_name,
          buyer_phone: data.buyer_phone,
          buyer_email: data.buyer_email,
          shipping_address: data.shipping_address,
          payment_method: data.payment_method,
          operation_number: data.operation_number,
          advance_amount: Number(data.advance_amount || 0),
          remaining_amount: Number(data.remaining_amount || 0),
          product_type: data.product_type || data.customizations?.product_type,
          items: Array.isArray(data.items) ? data.items : undefined,
          customizations: data.customizations,
          app_url: appUrl,
        }),
      );

    case "order_status_updated":
      return await render(
        React.createElement(OrderStatusUpdatedEmail, {
          order_code: data.order_code,
          tracking_id: data.tracking_id,
          status: data.status,
          status_label: data.status_label || data.status,
          courier: data.courier || null,
          tracking_number: data.tracking_number || null,
          courier_tracking_url: data.courier_tracking_url || null,
          carrier_phone: data.carrier_phone || null,
          product_type: data.product_type,
          app_url: appUrl,
        }),
      );

    case "password_reset":
      return await render(
        React.createElement(PasswordResetEmail, {
          name: data.name,
          reset_url: data.reset_url,
          app_url: appUrl,
        }),
      );

    case "claim_registered_consumer":
      return await render(
        React.createElement(ClaimRegisteredConsumerEmail, {
          claim_code: data.claim_code,
          consumer: data.consumer,
          contracted_good: data.contracted_good,
          claim_detail: data.claim_detail,
          app_url: appUrl,
        }),
      );

    case "claim_registered_admin":
      return await render(
        React.createElement(ClaimRegisteredAdminEmail, {
          claim_code: data.claim_code,
          consumer: data.consumer,
          contracted_good: data.contracted_good,
          claim_detail: data.claim_detail,
        }),
      );

    case "contact_inquiry":
      return await render(
        React.createElement(ContactInquiryEmail, {
          name: data.name,
          email: data.email,
          phone: data.phone,
          subject: data.subject,
          message: data.message,
        }),
      );

    case "abandoned_portrait_recovery":
      return await render(
        React.createElement(AbandonedPortraitRecoveryEmail, {
          recipient_name: data.recipient_name,
          pet_name: data.pet_name,
          theme_name: data.theme_name,
          preview_image_url: data.preview_image_url || null,
          resume_url: data.resume_url,
          promo_badge: data.promo_badge || null,
          starting_price_pen:
            typeof data.starting_price_pen === "number"
              ? data.starting_price_pen
              : null,
          original_price_pen:
            typeof data.original_price_pen === "number"
              ? data.original_price_pen
              : null,
          promo_ends_label: data.promo_ends_label || null,
          whatsapp_url: data.whatsapp_url || null,
          app_url: appUrl,
        }),
      );

    case "ai_low_balance_alert": {
      const providerName = String(data.provider_name || "Motor IA")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");
      const severity = String(data.severity || "low");
      const isCritical = severity === "critical";
      const remainingFormatted = String(data.remaining_formatted || "0.00");
      const thresholdFormatted = String(data.threshold_formatted || "0.00");
      const costPerImageFormatted = String(
        data.cost_per_image_formatted || "0.00",
      );
      const remainingImages = Number(data.remaining_images_estimate || 0);
      const imagesSinceRecharge = Number(data.images_since_recharge || 0);
      const billingUrl =
        typeof data.billing_url === "string" &&
        data.billing_url.startsWith("http")
          ? data.billing_url
          : null;
      const targetUrl = String(data.app_url || appUrl);
      const borderColor = isCritical ? "#DC2626" : "#D97706";
      const badgeColor = isCritical ? "#DC2626" : "#B45309";
      const kickerText = isCritical
        ? "ALERTA CRITICA · SALDO IA CASI AGOTADO"
        : "ALERTA PREVENTIVA · SALDO BAJO EN MOTOR IA";

      return `
        <div style="font-family: Georgia, serif; max-width: 600px; margin: 0 auto; background: #FFFBF2; padding: 30px; border-radius: 22px; color: #141414; border: 2px solid ${borderColor};">
          <p style="font-family: sans-serif; font-size: 11px; font-weight: 800; letter-spacing: 0.14em; text-transform: uppercase; color: ${badgeColor}; margin: 0 0 10px;">
            ${kickerText}
          </p>
          <h1 style="color: #174B3D; font-size: 24px; margin: 0 0 14px; line-height: 1.3;">
            Es momento de recargar ${providerName}
          </h1>
          <p style="font-family: sans-serif; font-size: 14px; color: #3E3C37; line-height: 1.6; margin: 0 0 18px;">
            El saldo estimado de <strong>${providerName}</strong> bajó del mínimo configurado (<strong>${thresholdFormatted}</strong>). Recarga a tiempo para evitar que los clientes dejen de ver sus retratos personalizados.
          </p>
          <table width="100%" cellpadding="0" cellspacing="0" style="background: #FFFFFF; border: 1px solid #E8DEC8; border-radius: 16px; margin-bottom: 20px; font-family: sans-serif; font-size: 13px;">
            <tr>
              <td style="padding: 12px 16px; color: #57534E; border-bottom: 1px solid #F3ECE0;">Saldo estimado restante</td>
              <td style="padding: 12px 16px; text-align: right; font-weight: 800; color: ${badgeColor}; font-size: 16px; border-bottom: 1px solid #F3ECE0;">${remainingFormatted}</td>
            </tr>
            <tr>
              <td style="padding: 12px 16px; color: #57534E; border-bottom: 1px solid #F3ECE0;">Imágenes restantes aprox.</td>
              <td style="padding: 12px 16px; text-align: right; font-weight: 700; color: #174B3D; border-bottom: 1px solid #F3ECE0;">~${remainingImages} imágenes (${costPerImageFormatted}/img)</td>
            </tr>
            <tr>
              <td style="padding: 12px 16px; color: #57534E; border-bottom: 1px solid #F3ECE0;">Umbral de alerta configurado</td>
              <td style="padding: 12px 16px; text-align: right; font-weight: 600; color: #141414; border-bottom: 1px solid #F3ECE0;">${thresholdFormatted}</td>
            </tr>
            <tr>
              <td style="padding: 12px 16px; color: #57534E;">Imágenes generadas desde última recarga</td>
              <td style="padding: 12px 16px; text-align: right; font-weight: 600; color: #141414;">${imagesSinceRecharge}</td>
            </tr>
          </table>
          <div style="margin: 22px 0;">
            ${
              billingUrl
                ? `<a href="${billingUrl}" style="display: inline-block; background: #174B3D; color: #FFFFFF; text-decoration: none; padding: 12px 24px; border-radius: 999px; font-family: sans-serif; font-size: 13px; font-weight: 700; margin-right: 10px; margin-bottom: 8px;">Recargar ${providerName}</a>`
                : ""
            }
            <a href="${targetUrl}/dashboard" style="display: inline-block; background: #c6a26c; color: #174B3D; text-decoration: none; padding: 12px 20px; border-radius: 999px; font-family: sans-serif; font-size: 13px; font-weight: 700;">
              Actualizar saldo en Dashboard
            </a>
          </div>
          <p style="font-family: sans-serif; font-size: 11px; color: #78716C; margin: 0;">
            No enviaremos correos repetidos por este mismo umbral hasta que registres tu nueva recarga en Integraciones &amp; APIs.
          </p>
        </div>
      `;
    }

    case "ai_quota_alert": {
      const providerLabel = String(data.provider || "OpenAI / Gemini").toUpperCase();
      const alertReason = String(
        data.reason || "Límite de créditos o cuota alcanzado (Error 429).",
      );
      const alertCount = Number(data.alert_count || 1);
      const reporter = String(data.reporter || "Visitante");
      const targetUrl = String(data.app_url || appUrl);
      return `
        <div style="font-family: Georgia, serif; max-width: 600px; margin: 0 auto; background: #FFFBF2; padding: 30px; border-radius: 22px; color: #141414; border: 2px solid #DC2626;">
          <p style="font-family: sans-serif; font-size: 11px; font-weight: 800; letter-spacing: 0.14em; text-transform: uppercase; color: #DC2626; margin: 0 0 10px;">
            ALERTA OPERATIVA · CRÉDITOS IA AGOTADOS
          </p>
          <h1 style="color: #174B3D; font-size: 24px; margin: 0 0 14px; line-height: 1.3;">
            Un usuario reportó falta de créditos en ${providerLabel}
          </h1>
          <p style="font-family: sans-serif; font-size: 14px; color: #3E3C37; line-height: 1.6; margin: 0 0 14px;">
            <strong>Detalle:</strong> ${alertReason}<br/>
            <strong>Reportado por:</strong> ${reporter}<br/>
            <strong>Total de reportes acumulados:</strong> ${alertCount}
          </p>
          <div style="margin: 22px 0;">
            <a href="${targetUrl}/dashboard" style="display: inline-block; background: #174B3D; color: #FFFFFF; text-decoration: none; padding: 12px 24px; border-radius: 999px; font-family: sans-serif; font-size: 13px; font-weight: 700; margin-right: 10px;">
              Abrir Dashboard Apolena
            </a>
            <a href="https://platform.openai.com/settings/organization/billing/overview" style="display: inline-block; background: #c6a26c; color: #174B3D; text-decoration: none; padding: 12px 20px; border-radius: 999px; font-family: sans-serif; font-size: 13px; font-weight: 700;">
              Recargar OpenAI
            </a>
          </div>
        </div>
      `;
    }

    case "supplier_production_order": {
      const orderCode = String(data.order_code || "");
      const trackingId = String(data.tracking_id || "");
      const rawMessage = String(data.message || "");
      const escapedMessage = rawMessage
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/\n/g, "<br/>");
      const attachmentName = data.attachment_filename
        ? String(data.attachment_filename)
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
        : null;
      const masterUrl =
        typeof data.master_art_url === "string" &&
        data.master_art_url.startsWith("http")
          ? data.master_art_url
          : null;

      const attachmentLinks: Array<{
        filename: string;
        url: string;
        itemLabel?: string;
      }> = Array.isArray(data.attachment_links)
        ? data.attachment_links.filter(
            (a: any) =>
              a &&
              typeof a.url === "string" &&
              a.url.startsWith("http") &&
              typeof a.filename === "string",
          )
        : [];
      const attachmentNamesList: string[] = Array.isArray(data.attachment_filenames)
        ? data.attachment_filenames.map((n: unknown) =>
            String(n)
              .replace(/&/g, "&amp;")
              .replace(/</g, "&lt;")
              .replace(/>/g, "&gt;"),
          )
        : attachmentName
          ? [attachmentName]
          : [];

      return `
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 660px; margin: 0 auto; background: #FFFBF2; padding: 28px; border-radius: 20px; color: #141414; border: 1px solid #E8DEC8;">
          <div style="border-bottom: 2px solid #174B3D; padding-bottom: 14px; margin-bottom: 18px;">
            <p style="font-size: 11px; font-weight: 800; letter-spacing: 0.14em; text-transform: uppercase; color: #94713F; margin: 0 0 6px;">
              APOLENA · ORDEN DE FABRICACIÓN PARA TALLER
            </p>
            <h1 style="font-family: Georgia, serif; color: #174B3D; font-size: 24px; margin: 0;">
              Orden ${orderCode}
            </h1>
          </div>

          <div style="background: #FFFFFF; border: 1px solid #E8DEC8; border-radius: 14px; padding: 18px 20px; font-size: 14px; line-height: 1.65; color: #1C1917;">
            ${escapedMessage}
          </div>

          ${
            attachmentLinks.length > 0
              ? `<div style="margin-top: 16px; padding: 16px 18px; background: #FFFFFF; border: 1px solid #E8DEC8; border-radius: 14px;">
                  <p style="font-size: 12px; font-weight: 700; color: #174B3D; margin: 0 0 4px;">
                    Archivos maestros HD para imprenta (300 DPI · +4 cm por lado):
                  </p>
                  <p style="font-size: 11px; color: #57534E; margin: 0 0 12px;">
                    Haz clic en cada botón para descargar el archivo en máxima resolución sin compresión.
                  </p>
                  ${attachmentLinks
                    .map((link) => {
                      const safeName = link.filename
                        .replace(/&/g, "&amp;")
                        .replace(/</g, "&lt;")
                        .replace(/>/g, "&gt;");
                      const safePrefix = link.itemLabel
                        ? `${link.itemLabel
                            .replace(/&/g, "&amp;")
                            .replace(/</g, "&lt;")
                            .replace(/>/g, "&gt;")} · `
                        : "";
                      return `<div style="margin-bottom: 8px;">
                          <a href="${link.url}" style="display: inline-block; background: #174B3D; color: #FFFFFF; text-decoration: none; padding: 10px 18px; border-radius: 999px; font-size: 12px; font-weight: 700;">
                            ${safePrefix}Descargar ${safeName}
                          </a>
                        </div>`;
                    })
                    .join("")}
                </div>`
              : attachmentNamesList.length > 0
                ? `<div style="margin-top: 16px; padding: 12px 16px; background: #ECFDF5; border: 1px solid #A7F3D0; border-radius: 12px; font-size: 13px; color: #065F46;">
                    <strong>${attachmentNamesList.length === 1 ? "Archivo adjunto incluido:" : `Archivos adjuntos incluidos (${attachmentNamesList.length}):`}</strong><br/>
                    ${attachmentNamesList.map((name) => `• ${name}`).join("<br/>")}
                    <div style="font-size: 11px; margin-top: 6px; color: #047857;">Listos para impresión a 300 DPI con margen de +4 cm por lado.</div>
                  </div>`
                : masterUrl
                  ? `<div style="margin-top: 16px;">
                      <a href="${masterUrl}" style="display: inline-block; background: #174B3D; color: #FFFFFF; text-decoration: none; padding: 11px 22px; border-radius: 999px; font-size: 13px; font-weight: 700;">
                        Descargar arte base HD de respaldo
                      </a>
                    </div>`
                  : ""
          }

          <p style="font-size: 11px; color: #78716C; margin: 22px 0 0; border-top: 1px solid #E8DEC8; padding-top: 12px;">
            Enviado desde el Dashboard Administrativo de Apolena (${appUrl}). Por favor confirmar recepción respondiendo a este correo.
          </p>
        </div>
      `;
    }

    case "country_launch_notification": {
      const countryName = String(data.country_name || "tu país");
      const targetUrl = String(data.app_url || appUrl);
      return `
        <div style="font-family: Georgia, serif; max-width: 600px; margin: 0 auto; background: #FFFBF2; padding: 32px; border-radius: 24px; color: #141414; border: 1px solid #E8DEC8;">
          <p style="font-family: sans-serif; font-size: 11px; font-weight: 700; letter-spacing: 0.14em; text-transform: uppercase; color: #94713F; margin: 0 0 12px;">
            APOLENA · EXPANSIÓN INTERNACIONAL
          </p>
          <h1 style="color: #174B3D; font-size: 28px; margin: 0 0 16px; line-height: 1.25;">
            ¡Ya estamos operando en ${countryName}!
          </h1>
          <p style="font-family: sans-serif; font-size: 15px; color: #3E3C37; line-height: 1.65; margin: 0 0 16px;">
            Nos dejaste tu correo para avisarte apenas llegáramos a <strong>${countryName}</strong>. Hoy nos alegra contarte que ya puedes crear el retrato personalizado de tu mascota y pedir tu cuadro Fine Art en lienzo con entrega en tu país.
          </p>
          <div style="margin: 26px 0;">
            <a href="${targetUrl}/products/cuadros-personalizados?step=1" style="display: inline-block; background: #174B3D; color: #FFFFFF; text-decoration: none; padding: 14px 28px; border-radius: 999px; font-family: sans-serif; font-size: 14px; font-weight: 700;">
              Crear el retrato de mi mascota
            </a>
          </div>
          <p style="font-family: sans-serif; font-size: 12px; color: #78716C; margin: 20px 0 0; border-top: 1px solid #E8DEC8; padding-top: 16px;">
            Apolena · Retratos personalizados para mascotas en lienzo Fine Art · <a href="${targetUrl}" style="color: #174B3D;">${targetUrl}</a>
          </p>
        </div>
      `;
    }

    default:
      return `
        <div style="font-family: Georgia, serif; max-width: 580px; margin: 0 auto; background: #FFFBF2; padding: 28px; border-radius: 20px; color: #141414; border: 1px solid #c6a26c;">
          <h2 style="color: #174B3D;">Notificación de Apolena</h2>
          <p style="font-family: sans-serif; font-size: 14px; color: #3E3C37;">
            ${data.message || JSON.stringify(data)}
          </p>
          <a href="${appUrl}" style="display: inline-block; background: #c6a26c; color: #174B3D; text-decoration: none; padding: 10px 20px; border-radius: 999px; font-size: 13px; font-weight: 700; margin-top: 12px;">
            Ir a Apolena
          </a>
        </div>
      `;
  }
}

export async function dispatchEmailWithResend(
  payload: SendEmailPayload,
): Promise<{ sent: boolean; error?: string; simulated?: boolean }> {
  const resendCred = await resolveIntegrationCredential("resend").catch(
    () => null,
  );
  const apiKey = (
    resendCred ? resendCred.apiKey : process.env.RESEND_API_KEY?.trim() || ""
  ).trim();

  if (
    !apiKey ||
    !apiKey.startsWith("re_") ||
    apiKey.includes("YOUR_") ||
    apiKey.includes("...")
  ) {
    return {
      sent: false,
      simulated: true,
      error: resendCred && !resendCred.isEnabled
        ? "Integración Resend pausada desde Integraciones & APIs"
        : "RESEND_API_KEY no configurada (modo simulación)",
    };
  }
  let fromEmail =
    (typeof resendCred?.config?.fromEmail === "string" &&
      resendCred.config.fromEmail.trim()) ||
    process.env.RESEND_FROM_EMAIL?.trim() ||
    "Apolena <onboarding@resend.dev>";

  if (fromEmail.includes("tudominio.com") || fromEmail.includes("example.com")) {
    fromEmail = "Apolena <onboarding@resend.dev>";
  }

  try {
    const rawHtml = await renderEmailHtml(payload.template, payload.data);
    const unsubscribeUrl = buildUnsubscribeUrl(payload.to);
    const html = injectUnsubscribeFooter(rawHtml, unsubscribeUrl);
    const unsubscribeHeaders = {
      "List-Unsubscribe": `<${unsubscribeUrl}>`,
      "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
    };

    let response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [payload.to],
        cc: payload.cc && payload.cc.length > 0 ? payload.cc : undefined,
        subject: payload.subject,
        html,
        headers: unsubscribeHeaders,
        attachments:
          payload.attachments && payload.attachments.length > 0
            ? payload.attachments
            : undefined,
      }),
    });

    if (!response.ok) {
      const errText = await response.text();
      // Si el dominio personalizado no está verificado aún en Resend, fallback automático a onboarding@resend.dev
      if (errText.includes("domain is not verified") && !fromEmail.includes("resend.dev")) {
        console.warn("[email-service] Dominio no verificado en Resend. Reintentando con onboarding@resend.dev...");
        const fallbackRes = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${apiKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            from: "Apolena <onboarding@resend.dev>",
            to: [payload.to],
            cc: payload.cc && payload.cc.length > 0 ? payload.cc : undefined,
            subject: payload.subject,
            html,
            headers: unsubscribeHeaders,
            attachments:
              payload.attachments && payload.attachments.length > 0
                ? payload.attachments
                : undefined,
          }),
        });

        if (fallbackRes.ok) {
          void recordIntegrationSuccess("resend");
          return { sent: true };
        }
      }

      let parsedMessage = errText;
      try {
        const json = JSON.parse(errText);
        parsedMessage = json.message || errText;
      } catch {}

      if (parsedMessage.includes("only send testing emails to your own email address")) {
        parsedMessage =
          "Resend (Modo Prueba): Solo permite enviar a tu propio correo de registro en Resend hasta verificar tu dominio en resend.com/domains.";
      }

      return {
        sent: false,
        error: parsedMessage,
      };
    }

    void recordIntegrationSuccess("resend");
    return { sent: true };
  } catch (err: any) {
    return { sent: false, error: err?.message || "Error de red con Resend" };
  }
}
