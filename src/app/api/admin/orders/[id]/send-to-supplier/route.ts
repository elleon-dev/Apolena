import { NextRequest, NextResponse } from "next/server";
import { isAdminRole } from "@/lib/auth";
import {
  findOrderById,
  getAuthoritativeSessionUser,
  updateOrderAdminLifecycle,
} from "@/lib/db-service";
import { prisma, isDatabaseConfigured } from "@/lib/prisma";
import {
  dispatchEmailWithResend,
  type EmailAttachmentPayload,
} from "@/lib/email-service";
import { broadcastAdminOrderEvent } from "@/lib/realtime-broadcast";

export const dynamic = "force-dynamic";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface IncomingAttachment {
  filename?: string;
  url?: string;
  base64?: string;
  itemId?: string;
  itemLabel?: string;
  sizeKb?: number;
}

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

    if (order.payment_status !== "paid_full") {
      return NextResponse.json(
        {
          error:
            "Debes confirmar primero el pago del 100% antes de enviar esta orden al proveedor de fabricación.",
        },
        { status: 400 },
      );
    }

    const body = await request.json().catch(() => ({}));
    const toEmail = String(body.toEmail || "")
      .trim()
      .toLowerCase();
    const subject = String(body.subject || "").trim();
    const message = String(body.message || "").trim();

    if (!toEmail || !EMAIL_REGEX.test(toEmail)) {
      return NextResponse.json(
        { error: "Ingresa un correo electrónico válido del proveedor." },
        { status: 400 },
      );
    }

    if (!subject || !message) {
      return NextResponse.json(
        { error: "El asunto y el mensaje detallado son obligatorios." },
        { status: 400 },
      );
    }

    const allOrderItems = (order.packages || []).flatMap((p) => p.items || []);

    // Resolver ítems seleccionados (soporta itemIds[], itemId individual o primer ítem por defecto)
    let requestedIds: string[] = [];
    if (Array.isArray(body.itemIds) && body.itemIds.length > 0) {
      requestedIds = body.itemIds
        .filter((v: unknown): v is string => typeof v === "string" && v.trim().length > 0)
        .map((v: string) => v.trim());
    } else if (typeof body.itemId === "string" && body.itemId.trim()) {
      requestedIds = [body.itemId.trim()];
    }

    const targetItems =
      requestedIds.length > 0
        ? allOrderItems.filter((it) => requestedIds.includes(it.id))
        : allOrderItems.length > 0
          ? [allOrderItems[0]]
          : [];

    if (targetItems.length === 0) {
      return NextResponse.json(
        { error: "Selecciona al menos un producto válido para despachar a taller." },
        { status: 400 },
      );
    }

    // Normalizar adjuntos múltiples (preferencia por URL pública HTTPS sin límite serverless)
    const rawAttachments: IncomingAttachment[] = Array.isArray(body.attachments)
      ? body.attachments
      : body.attachment
        ? [body.attachment]
        : [];

    // Si los archivos ya tienen URL pública en Supabase Storage, enviar solo enlaces directos HD
    // (correo instantáneo, sin duplicar adjuntos ni límites de peso). Usar MIME solo como fallback local.
    const resendAttachments: EmailAttachmentPayload[] = [];
    const attachmentLinks: Array<{
      filename: string;
      url: string;
      itemLabel?: string;
    }> = [];
    const attachmentFilenames: string[] = [];
    let cumulativeBase64Bytes = 0;
    const MAX_BASE64_ATTACH_BYTES = 4_000_000;

    for (const att of rawAttachments) {
      const filename =
        typeof att?.filename === "string" && att.filename.trim()
          ? att.filename.trim()
          : null;
      if (!filename) continue;

      const remoteUrl =
        typeof att.url === "string" && att.url.trim().startsWith("http")
          ? att.url.trim()
          : null;
      const rawBase64 =
        typeof att.base64 === "string"
          ? att.base64.replace(/^data:[^;]+;base64,/, "").trim()
          : "";
      const itemLabel =
        typeof att.itemLabel === "string" && att.itemLabel.trim()
          ? att.itemLabel.trim()
          : undefined;

      if (remoteUrl) {
        const downloadUrl = remoteUrl.includes("?")
          ? `${remoteUrl}&download=${encodeURIComponent(filename)}`
          : `${remoteUrl}?download=${encodeURIComponent(filename)}`;
        attachmentLinks.push({ filename, url: downloadUrl, itemLabel });
        attachmentFilenames.push(filename);
      } else if (rawBase64) {
        if (cumulativeBase64Bytes + rawBase64.length <= MAX_BASE64_ATTACH_BYTES) {
          resendAttachments.push({ filename, content: rawBase64 });
          cumulativeBase64Bytes += rawBase64.length;
        }
        attachmentFilenames.push(filename);
      }
    }

    const primaryItem = targetItems[0];
    const fallbackMasterUrl =
      primaryItem?.customizations?.master_art_url ||
      primaryItem?.generated_art_url ||
      null;

    const emailData = {
      order_id: order.id,
      order_code: order.order_code,
      tracking_id: order.tracking_id,
      item_ids: targetItems.map((it) => it.id),
      message,
      attachment_filename: attachmentFilenames[0] || null,
      attachment_filenames: attachmentFilenames,
      attachment_links: attachmentLinks,
      master_art_url:
        typeof fallbackMasterUrl === "string" &&
        fallbackMasterUrl.startsWith("http")
          ? fallbackMasterUrl
          : null,
    };

    let queueRowId: string | null = null;
    if (isDatabaseConfigured()) {
      const queueRow = await prisma.emailQueue.create({
        data: {
          to_email: toEmail,
          subject,
          template: "supplier_production_order",
          data: emailData,
          status: "pending",
        },
      });
      queueRowId = queueRow.id;
    }

    let dispatch = await dispatchEmailWithResend({
      to: toEmail,
      subject,
      template: "supplier_production_order",
      data: emailData,
      attachments: resendAttachments.length > 0 ? resendAttachments : undefined,
    });

    // Si Resend/Cloudflare responde 413 (Payload Too Large) pero tenemos enlaces directos HD en Storage,
    // reintentar enviando el correo con los botones de descarga directa HD sin adjuntos MIME pesados.
    if (
      !dispatch.sent &&
      !dispatch.simulated &&
      attachmentLinks.length > 0 &&
      /413|payload too large|too large|size/i.test(dispatch.error || "")
    ) {
      dispatch = await dispatchEmailWithResend({
        to: toEmail,
        subject,
        template: "supplier_production_order",
        data: emailData,
        attachments: undefined,
      });
    }

    if (isDatabaseConfigured() && queueRowId) {
      await prisma.emailQueue.update({
        where: { id: queueRowId },
        data: dispatch.sent
          ? { status: "sent", attempts: 1 }
          : {
              status: dispatch.simulated ? "pending" : "failed",
              attempts: 1,
              last_error: dispatch.error || "Error al despachar correo",
            },
      });
    }

    // Registrar historial de envío a proveedor en cada ítem seleccionado
    const nowIso = new Date().toISOString();
    const dispatchRecord = {
      sent_at: nowIso,
      sent_by: admin.email,
      supplier_email: toEmail,
      subject,
      attachment_filename: attachmentFilenames.join(", ") || null,
      email_sent: dispatch.sent,
      batched_items_count: targetItems.length,
    };

    // Mapear URL de archivo HD generado por itemId para reutilización instantánea en reenvíos
    const attachmentByItemId = new Map<
      string,
      {
        url?: string;
        filename: string;
        sizeKb?: number;
        dimensionsLabel?: string;
        fingerprint?: string;
      }
    >();
    for (const att of rawAttachments as Array<
      IncomingAttachment & {
        dimensionsLabel?: string;
        fingerprint?: string;
      }
    >) {
      if (att?.itemId && att?.filename) {
        attachmentByItemId.set(att.itemId, {
          url:
            typeof att.url === "string" && att.url.startsWith("http")
              ? att.url.trim()
              : undefined,
          filename: att.filename.trim(),
          sizeKb:
            typeof att.sizeKb === "number" && att.sizeKb > 0
              ? att.sizeKb
              : undefined,
          dimensionsLabel:
            typeof att.dimensionsLabel === "string"
              ? att.dimensionsLabel.trim()
              : undefined,
          fingerprint:
            typeof att.fingerprint === "string"
              ? att.fingerprint.trim()
              : undefined,
        });
      }
    }

    if (isDatabaseConfigured()) {
      await Promise.all(
        targetItems.map(async (item) => {
          const prevCustomizations = (item.customizations || {}) as Record<
            string,
            any
          >;
          const prevHistory = Array.isArray(
            prevCustomizations.production_dispatch_history,
          )
            ? prevCustomizations.production_dispatch_history
            : prevCustomizations.production_dispatch
              ? [prevCustomizations.production_dispatch]
              : [];
          const itemAtt = attachmentByItemId.get(item.id);
          const itemDispatchRecord = {
            ...dispatchRecord,
            ...(itemAtt?.url
              ? {
                  print_ready_url: itemAtt.url,
                  print_ready_filename: itemAtt.filename,
                  print_ready_size_kb: itemAtt.sizeKb ?? null,
                  print_ready_dimensions: itemAtt.dimensionsLabel ?? null,
                  print_ready_fingerprint: itemAtt.fingerprint ?? null,
                }
              : {}),
          };
          const updatedCustomizations = {
            ...prevCustomizations,
            production_dispatch: itemDispatchRecord,
            production_dispatch_history: [
              itemDispatchRecord,
              ...prevHistory,
            ].slice(0, 20),
          };
          const nextItemStatus =
            item.status === "pending" ? "manufacturing" : item.status;
          await prisma.orderItem
            .update({
              where: { id: item.id },
              data: {
                status: nextItemStatus,
                customizations: updatedCustomizations as any,
              },
            })
            .catch(() => {});
        }),
      );
    }

    if (!dispatch.sent && !dispatch.simulated) {
      return NextResponse.json(
        {
          error:
            dispatch.error ||
            "El correo no pudo enviarse mediante Resend. Revisa la configuración de dominio en Resend.",
          dispatch: dispatchRecord,
        },
        { status: 502 },
      );
    }

    // Si la orden estaba en "pending", pasa automáticamente a "manufacturing"
    // preservando como "pending" los ítems hermanos que NO fueron seleccionados en este envío.
    const selectedIdSet = new Set(targetItems.map((it) => it.id));
    const unselectedPendingIds = allOrderItems
      .filter((it) => !selectedIdSet.has(it.id) && it.status === "pending")
      .map((it) => it.id);

    let transitionedToManufacturing = false;
    let finalOrderStatus = order.status;
    if (order.status === "pending") {
      const updatedOrder = await updateOrderAdminLifecycle({
        orderId: order.id,
        adminId: admin.id,
        action: "set_step_manufacturing",
        app_url: request.nextUrl.origin,
      });
      if (updatedOrder) {
        finalOrderStatus = updatedOrder.status;
        transitionedToManufacturing = updatedOrder.status === "manufacturing";
      }
      if (isDatabaseConfigured() && unselectedPendingIds.length > 0) {
        await prisma.orderItem
          .updateMany({
            where: { id: { in: unselectedPendingIds } },
            data: { status: "pending" },
          })
          .catch(() => {});
      }
    }

    await broadcastAdminOrderEvent({
      action: "updated",
      orderId: order.id,
      orderCode: order.order_code,
    });

    const itemsSummary =
      targetItems.length === 1
        ? "1 producto"
        : `${targetItems.length} productos`;

    return NextResponse.json({
      success: true,
      sent: dispatch.sent,
      simulated: Boolean(dispatch.simulated),
      itemIds: targetItems.map((it) => it.id),
      dispatch: dispatchRecord,
      orderStatus: finalOrderStatus,
      transitionedToManufacturing,
      message: dispatch.sent
        ? transitionedToManufacturing
          ? `Orden (${itemsSummary}) enviada al proveedor (${toEmail}) y pasada automáticamente a En Fabricación.`
          : `Orden de fabricación (${itemsSummary}) enviada correctamente a ${toEmail}.`
        : transitionedToManufacturing
          ? `Orden (${itemsSummary}) registrada en email_queue para ${toEmail} y pasada a En Fabricación (modo simulación).`
          : `Orden (${itemsSummary}) registrada en email_queue para ${toEmail} (Resend en modo simulación).`,
    });
  } catch (err: any) {
    console.error("[send-to-supplier] Error:", err);
    return NextResponse.json(
      { error: err?.message || "Error al enviar la orden al proveedor." },
      { status: 500 },
    );
  }
}
