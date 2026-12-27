import { NextResponse } from "next/server";
import { z } from "zod";
import { broadcastAdminOrderEvent } from "@/lib/realtime-broadcast";
import { isAdminRole } from "@/lib/auth";
import {
  getAuthoritativeSessionUser,
  updateOrderAdminLifecycle,
  findOrderById,
  PaymentMethod,
} from "@/lib/db-service";
import { prisma, isDatabaseConfigured } from "@/lib/prisma";
import { isolateOrderAsset } from "@/lib/image-storage";
import {
  resolveCleanMasterArtwork,
  isWatermarkedPreviewUrl,
} from "@/lib/server-watermark";
import { getRequestOrigin } from "@/lib/app-url";
import { isSupabaseConfigured, supabase } from "@/lib/supabase";

export async function GET(
  request: Request,
  { params }: { params: { id: string } },
) {
  try {
    const user = await getAuthoritativeSessionUser(request);
    if (!user || !isAdminRole(user.role)) {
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

    const url = new URL(request.url);
    const requestedItemId = url.searchParams.get("itemId")?.trim() || null;
    const allItems = (order.packages || []).flatMap((p) => p.items || []);
    const item =
      (requestedItemId
        ? allItems.find((it) => it.id === requestedItemId)
        : null) || allItems[0];
    let masterArtUrl = item?.customizations?.master_art_url || null;

    if (!masterArtUrl || isWatermarkedPreviewUrl(masterArtUrl)) {
      const resolved = await resolveCleanMasterArtwork(
        item?.generation_job_id,
        item?.customizations?.selected_variant_id,
        item?.generated_art_url,
      );
      if (resolved && !isWatermarkedPreviewUrl(resolved)) {
        masterArtUrl = resolved;
        if (isDatabaseConfigured() && item?.id) {
          try {
            await prisma.orderItem.update({
              where: { id: item.id },
              data: {
                customizations: {
                  ...(item.customizations || {}),
                  master_art_url: resolved,
                } as any,
              },
            });
          } catch (e) {
            console.warn("Failed to persist master_art_url to DB:", e);
          }
        }
      }
    }

    return NextResponse.json({
      order,
      masterArtUrl: masterArtUrl || null,
      isCleanMaster: Boolean(masterArtUrl && !isWatermarkedPreviewUrl(masterArtUrl)),
    });
  } catch (error: any) {
    return NextResponse.json(
      { error: error?.message || "Error al recuperar el archivo maestro." },
      { status: 500 },
    );
  }
}

export async function PATCH(
  request: Request,
  { params }: { params: { id: string } },
) {
  try {
    const user = await getAuthoritativeSessionUser(request);
    if (!user || !isAdminRole(user.role)) {
      return NextResponse.json(
        { error: "Acceso denegado. Exclusivo para administradores." },
        { status: 403 },
      );
    }

    const body = await request.json();

    // Caso 0: Actualización de estado individual de un producto del carrito (Consolidación en oficina Apolena)
    if (body.action === "update_item_status") {
      const itemId = typeof body.itemId === "string" ? body.itemId.trim() : "";
      const itemStatus = String(body.itemStatus || "").trim();
      const allowedStatuses = new Set(["pending", "manufacturing", "ready_at_hub"]);

      if (!itemId || !allowedStatuses.has(itemStatus)) {
        return NextResponse.json(
          { error: "Ítem o estado de producto inválido." },
          { status: 400 },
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
              "Confirma primero el pago del 100% antes de avanzar la fabricación o recepción en oficina.",
          },
          { status: 400 },
        );
      }

      const allItems = (order.packages || []).flatMap((p) => p.items || []);
      const targetItem = allItems.find((it) => it.id === itemId);
      if (!targetItem) {
        return NextResponse.json(
          { error: "Producto no encontrado en esta orden." },
          { status: 404 },
        );
      }

      if (isDatabaseConfigured()) {
        const nowIso = new Date().toISOString();
        const prevCustomizations = (targetItem.customizations || {}) as Record<
          string,
          any
        >;
        const nextCustomizations = {
          ...prevCustomizations,
          ...(itemStatus === "ready_at_hub"
            ? {
                hub_consolidation: {
                  received_at: nowIso,
                  received_by: user.email,
                },
              }
            : {}),
        };

        await prisma.orderItem.update({
          where: { id: targetItem.id },
          data: {
            status: itemStatus,
            customizations: nextCustomizations as any,
          },
        });

        // Si la orden aún estaba en pending y un producto pasó a manufacturing o ready_at_hub, avanzar la orden a manufacturing
        if (
          order.status === "pending" &&
          (itemStatus === "manufacturing" || itemStatus === "ready_at_hub")
        ) {
          await prisma.order.update({
            where: { id: order.id },
            data: {
              status: "manufacturing",
              manufacturing_started_at: new Date(),
            },
          });
          await prisma.orderPackage.updateMany({
            where: { order_id: order.id },
            data: { status: "manufacturing" },
          });
        }
      }

      await broadcastAdminOrderEvent({
        action: "updated",
        orderId: order.id,
        orderCode: order.order_code,
      });

      const refreshed = await findOrderById(params.id);
      return NextResponse.json({ order: refreshed || order });
    }

    // Caso 0B: Registrar pago manual adicional (Yape / Plin / Transferencia) en órdenes con saldo pendiente
    if (body.action === "add_manual_payment") {
      if (!isDatabaseConfigured()) {
        return NextResponse.json(
          { error: "Base de datos no configurada." },
          { status: 503 },
        );
      }

      const addPaymentSchema = z.object({
        method: z.enum(["yape", "plin", "bank_transfer"]),
        amount: z.number().positive("Ingresa un monto mayor a S/ 0.00."),
        operation_number: z
          .string()
          .trim()
          .min(2, "Ingresa el número de operación o código de verificación.")
          .max(100),
        proof_image_url: z.string().trim().nullable().optional(),
        notes: z.string().trim().max(300).nullable().optional(),
      });

      const parsedPay = addPaymentSchema.safeParse({
        method: body.method,
        amount: Number(body.amount),
        operation_number: body.operation_number,
        proof_image_url: body.proof_image_url || null,
        notes: body.notes || null,
      });

      if (!parsedPay.success) {
        return NextResponse.json(
          {
            error:
              parsedPay.error.issues[0]?.message ||
              "Revisa los datos del pago adicional.",
          },
          { status: 400 },
        );
      }

      const order = await findOrderById(params.id);
      if (!order) {
        return NextResponse.json(
          { error: "Orden no encontrada." },
          { status: 404 },
        );
      }
      if (order.status === "cancelled" || order.payment_status === "refunded") {
        return NextResponse.json(
          { error: "No se pueden registrar pagos en una orden cancelada o reembolsada." },
          { status: 400 },
        );
      }

      const verifiedPaidSoFar = Number(
        (order.paymentTransactions || [])
          .filter((t) => t.status === "verified")
          .reduce((sum, t) => sum + Number(t.amount || 0), 0)
          .toFixed(2),
      );
      const currentRemaining = Number(
        Math.max(0, order.total_amount - verifiedPaidSoFar).toFixed(2),
      );

      if (currentRemaining <= 0.05 && order.payment_status === "paid_full") {
        return NextResponse.json(
          { error: "Esta orden ya se encuentra pagada al 100%." },
          { status: 400 },
        );
      }

      const newPartAmount = Number(parsedPay.data.amount.toFixed(2));
      if (newPartAmount > currentRemaining + 1) {
        return NextResponse.json(
          {
            error: `El monto ingresado (S/ ${newPartAmount.toFixed(2)}) supera el saldo pendiente (S/ ${currentRemaining.toFixed(2)}).`,
          },
          { status: 400 },
        );
      }

      const nextPartIndex = (order.paymentTransactions || []).length + 1;
      const cleanProofUrl = parsedPay.data.proof_image_url
        ? await isolateOrderAsset(
            parsedPay.data.proof_image_url,
            order.id,
            "proof",
            {
              maxDimension: 1200,
              quality: 82,
              filePrefix: `payment-${nextPartIndex}-${Date.now()}`,
            },
          )
        : null;

      const methodLabel =
        parsedPay.data.method === "yape"
          ? "Yape"
          : parsedPay.data.method === "plin"
            ? "Plin"
            : "Transferencia BCP";

      const newTotalPaid = Number((verifiedPaidSoFar + newPartAmount).toFixed(2));
      const coversFull = newTotalPaid >= Math.max(0, order.total_amount - 0.05);
      const nextAdvance = coversFull ? order.total_amount : newTotalPaid;
      const nextRemaining = coversFull
        ? 0
        : Number(Math.max(0, order.total_amount - newTotalPaid).toFixed(2));
      const nextPaymentStatus = coversFull ? "paid_full" : "partial_paid";
      const validAdminUuid =
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
          user.id,
        )
          ? user.id
          : null;

      const txNote = [
        `Pago #${nextPartIndex} vía ${methodLabel}`,
        parsedPay.data.notes?.trim() || null,
        "Verificado por administración",
      ]
        .filter(Boolean)
        .join(" · ");

      await prisma.$transaction(async (tx) => {
        await tx.paymentTransaction.create({
          data: {
            order_id: order.id,
            payment_stage: "final_50",
            payment_method: parsedPay.data.method,
            status: "verified",
            amount: newPartAmount,
            currency: "PEN",
            operation_number: parsedPay.data.operation_number.trim(),
            proof_image_url: cleanProofUrl || null,
            payer_name: order.shipping?.name || null,
            payer_phone: order.shipping?.phone || null,
            notes: txNote,
            raw_metadata: {
              channel: "whatsapp_admin_assisted",
              partIndex: nextPartIndex,
              recordedByEmail: user.email,
              notes: parsedPay.data.notes?.trim() || null,
            } as any,
            verified_by: validAdminUuid,
            verified_at: new Date(),
          },
        });

        await tx.order.update({
          where: { id: order.id },
          data: {
            advance_amount: nextAdvance,
            remaining_amount: nextRemaining,
            payment_status: nextPaymentStatus,
          },
        });
      });

      await broadcastAdminOrderEvent({
        action: "updated",
        orderId: order.id,
        orderCode: order.order_code,
      });

      const refreshed = await findOrderById(params.id);
      return NextResponse.json({ order: refreshed || order });
    }

    // Caso 1: Edición de datos de contacto / envío / comprobante
    if (body.action === "edit_order_details") {
      const updated = await updateOrderAdminLifecycle({
        orderId: params.id,
        adminId: user.id,
        action: "edit_order_details",
        shipping: body.shipping,
        paymentUpdate: body.paymentUpdate,
      } as any);

      if (!updated) {
        return NextResponse.json(
          { error: "No se pudo actualizar la orden. Verifica que no esté en camino." },
          { status: 400 },
        );
      }

      return NextResponse.json({ order: updated });
    }

    // Caso 2: Edición de Tracking ID y datos del Courier / Transporte
    if (body.action === "edit_tracking_courier") {
      const updated = await updateOrderAdminLifecycle({
        orderId: params.id,
        adminId: user.id,
        action: "edit_tracking_courier",
        tracking_id: body.tracking_id,
        courier: body.courier,
        tracking_number: body.tracking_number,
        tracking_url: body.tracking_url,
        carrierPhone: body.carrierPhone,
        estimated_delivery: body.estimated_delivery,
        notes: body.notes,
        changeStatusToInTransit: Boolean(body.changeStatusToInTransit),
        app_url: getRequestOrigin(request),
      });

      if (!updated) {
        return NextResponse.json(
          { error: "No se pudo actualizar los datos de tracking y courier." },
          { status: 400 },
        );
      }

      return NextResponse.json({ order: updated });
    }

    // Caso 2: Transiciones de estado originales (Ciclo de vida)
    const updated = await updateOrderAdminLifecycle({
      orderId: params.id,
      adminId: user.id,
      action: body.action,
      courier: body.courier,
      carrierPhone: body.carrierPhone,
      finalPaymentMethod: body.finalPaymentMethod as PaymentMethod | undefined,
      finalOperationNumber: body.finalOperationNumber,
      notes: body.notes,
      app_url: getRequestOrigin(request),
    });

    if (!updated) {
      return NextResponse.json(
        { error: "Orden no encontrada." },
        { status: 404 },
      );
    }

    return NextResponse.json({ order: updated });
  } catch (error: any) {
    return NextResponse.json(
      { error: error?.message || "Error al actualizar la orden." },
      { status: 500 },
    );
  }
}

function extractApolenaMediaPath(url?: string | null): string | null {
  if (!url || typeof url !== "string") return null;
  const marker = "/storage/v1/object/public/apolena-media/";
  const idx = url.indexOf(marker);
  if (idx === -1) return null;
  const relativePath = decodeURIComponent(
    url.slice(idx + marker.length).split("?")[0],
  );
  // Solo eliminar carpetas propias de órdenes/usuarios (jamás borrar characters/ ni products/)
  if (
    relativePath.startsWith("pets/") ||
    relativePath.startsWith("artworks/") ||
    relativePath.startsWith("previews/") ||
    relativePath.startsWith("proofs/")
  ) {
    return relativePath;
  }
  return null;
}

export async function DELETE(
  request: Request,
  { params }: { params: { id: string } },
) {
  try {
    const user = await getAuthoritativeSessionUser(request);
    if (!user || !isAdminRole(user.role)) {
      return NextResponse.json(
        {
          error:
            "Acceso denegado. Solo administradores y super administradores pueden eliminar órdenes.",
        },
        { status: 403 },
      );
    }

    if (!isDatabaseConfigured()) {
      return NextResponse.json(
        { error: "Base de datos no configurada." },
        { status: 503 },
      );
    }

    const order = await prisma.order.findUnique({
      where: { id: params.id },
      include: {
        packages: {
          include: {
            items: true,
          },
        },
        paymentTransactions: true,
      },
    });

    if (!order) {
      return NextResponse.json(
        { error: "Orden no encontrada." },
        { status: 404 },
      );
    }

    const packageIds = order.packages.map((p) => p.id);
    const linkedJobIds = Array.from(
      new Set(
        order.packages
          .flatMap((p) => p.items)
          .map((it) => it.generation_job_id)
          .filter((id): id is string => Boolean(id)),
      ),
    );

    const storagePaths = new Set<string>();
    const collectPath = (u?: string | null) => {
      const p = extractApolenaMediaPath(u);
      if (p) storagePaths.add(p);
    };

    for (const pkg of order.packages) {
      for (const it of pkg.items) {
        collectPath(it.pet_photo_url);
        collectPath(it.generated_art_url);
        const cust = it.customizations as Record<string, any> | null;
        if (cust?.master_art_url) collectPath(cust.master_art_url);
      }
    }

    for (const tx of order.paymentTransactions) {
      collectPath(tx.proof_image_url);
    }

    // Buscar jobs vinculados para también limpiar sus archivos de Storage
    if (linkedJobIds.length > 0) {
      const jobs = await prisma.generationJob.findMany({
        where: { id: { in: linkedJobIds } },
      });
      for (const job of jobs) {
        collectPath(job.pet_image_url);
        collectPath(job.second_pet_image_url);
        collectPath(job.output_image_url);
        collectPath(job.hd_output_image_url);
        if (Array.isArray(job.variants)) {
          for (const v of job.variants as any[]) {
            if (v?.imageUrl) collectPath(v.imageUrl);
          }
        }
      }
    }

    // Eliminación atómica en cascada de la orden y todos sus registros relacionados
    await prisma.$transaction(async (tx) => {
      await tx.review.deleteMany({ where: { order_id: order.id } });
      await tx.orderInvoice.deleteMany({ where: { order_id: order.id } });
      await tx.paymentTransaction.deleteMany({ where: { order_id: order.id } });
      if (packageIds.length > 0) {
        await tx.orderItem.deleteMany({
          where: { package_id: { in: packageIds } },
        });
      }
      await tx.orderPackage.deleteMany({ where: { order_id: order.id } });
      await tx.orderShipping.deleteMany({ where: { order_id: order.id } });
      await tx.order.delete({ where: { id: order.id } });

      // Eliminar generation_jobs huérfanos vinculados a esta orden
      if (linkedJobIds.length > 0) {
        const stillReferenced = await tx.orderItem.findMany({
          where: { generation_job_id: { in: linkedJobIds } },
          select: { generation_job_id: true },
        });
        const referencedSet = new Set(
          stillReferenced.map((r) => r.generation_job_id).filter(Boolean),
        );
        const jobsToDelete = linkedJobIds.filter((id) => !referencedSet.has(id));
        if (jobsToDelete.length > 0) {
          await tx.generationJob.deleteMany({
            where: { id: { in: jobsToDelete } },
          });
        }
      }

      // Eliminar correos en cola relacionados con esta orden o su tracking ID
      await tx.emailQueue.deleteMany({
        where: {
          OR: [
            { subject: { contains: order.order_code } },
            { subject: { contains: order.tracking_id } },
          ],
        },
      });
    });

    // Protección de referencias cruzadas: NUNCA borrar un archivo de Supabase Storage
    // si otra orden, generación o transacción todavía lo referencia (ej. misma foto de mascota reutilizada).
    let deletedStorageCount = 0;
    const candidatePaths = Array.from(storagePaths);
    if (candidatePaths.length > 0 && isSupabaseConfigured && supabase) {
      try {
        const stillReferencedPaths = new Set<string>();
        const markIfReferenced = (url?: string | null) => {
          if (!url || typeof url !== "string") return;
          const marker = "/storage/v1/object/public/apolena-media/";
          const idx = url.indexOf(marker);
          if (idx !== -1) {
            const p = url.slice(idx + marker.length).split("?")[0];
            if (p) stillReferencedPaths.add(p);
          }
        };

        const [remainingItems, remainingJobs, remainingTxs] = await Promise.all([
          prisma.orderItem.findMany({
            select: {
              pet_photo_url: true,
              generated_art_url: true,
              customizations: true,
            },
          }),
          prisma.generationJob.findMany({
            select: {
              pet_image_url: true,
              second_pet_image_url: true,
              output_image_url: true,
              hd_output_image_url: true,
              variants: true,
            },
          }),
          prisma.paymentTransaction.findMany({
            select: { proof_image_url: true },
          }),
        ]);

        for (const it of remainingItems) {
          markIfReferenced(it.pet_photo_url);
          markIfReferenced(it.generated_art_url);
          const cust = it.customizations as Record<string, any> | null;
          if (cust?.master_art_url) markIfReferenced(cust.master_art_url);
        }
        for (const job of remainingJobs) {
          markIfReferenced(job.pet_image_url);
          markIfReferenced(job.second_pet_image_url);
          markIfReferenced(job.output_image_url);
          markIfReferenced(job.hd_output_image_url);
          if (Array.isArray(job.variants)) {
            for (const v of job.variants as any[]) {
              if (v?.imageUrl) markIfReferenced(v.imageUrl);
            }
          }
        }
        for (const ptx of remainingTxs) {
          markIfReferenced(ptx.proof_image_url);
        }

        const safePathsToDelete = candidatePaths.filter(
          (p) => !stillReferencedPaths.has(p),
        );

        if (safePathsToDelete.length > 0) {
          const { data: removed } = await supabase.storage
            .from("apolena-media")
            .remove(safePathsToDelete);
          deletedStorageCount = removed?.length ?? 0;
        }
      } catch (storageErr) {
        console.warn("Storage cleanup warning on order delete:", storageErr);
      }
    }

    await broadcastAdminOrderEvent({
      action: "deleted",
      orderId: order.id,
      orderCode: order.order_code,
    });

    return NextResponse.json({
      success: true,
      deletedOrderId: order.id,
      orderCode: order.order_code,
      deletedStorageFiles: deletedStorageCount,
    });
  } catch (error: any) {
    console.error("DELETE /api/admin/orders/[id] error:", error);
    return NextResponse.json(
      { error: error?.message || "No se pudo eliminar la orden." },
      { status: 500 },
    );
  }
}