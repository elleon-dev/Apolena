import { NextResponse } from "next/server";
import { isAdminRole } from "@/lib/auth";
import { getAuthoritativeSessionUser } from "@/lib/db-service";
import { prisma, isDatabaseConfigured } from "@/lib/prisma";
import { processEmailQueue } from "@/lib/email-worker";
import { isResendConfiguredAsync } from "@/lib/email-service";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const user = await getAuthoritativeSessionUser(req);
    if (!user || !isAdminRole(user.role)) {
      return NextResponse.json(
        { error: "Acceso denegado. Exclusivo para administradores." },
        { status: 403 },
      );
    }

    const { searchParams } = new URL(req.url);
    const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10) || 1);
    const limit = Math.min(
      50,
      Math.max(5, parseInt(searchParams.get("limit") || "15", 10) || 15),
    );
    const statusParam = (searchParams.get("status") || "all").trim().toLowerCase();
    const templateParam = (searchParams.get("template") || "all").trim();
    const searchQuery = (searchParams.get("q") || "").trim();

    if (!isDatabaseConfigured()) {
      return NextResponse.json({
        is_resend_configured: false,
        counts: { total: 0, pending: 0, sent: 0, failed: 0 },
        templates: [],
        emails: [],
        recent: [],
        pagination: { page: 1, limit, total: 0, totalPages: 1 },
      });
    }

    const where: Record<string, any> = {};
    if (statusParam === "pending" || statusParam === "sent" || statusParam === "failed") {
      where.status = statusParam;
    }
    if (templateParam && templateParam !== "all") {
      where.template = templateParam;
    }
    if (searchQuery) {
      where.OR = [
        { to_email: { contains: searchQuery, mode: "insensitive" } },
        { subject: { contains: searchQuery, mode: "insensitive" } },
        { template: { contains: searchQuery, mode: "insensitive" } },
        { last_error: { contains: searchQuery, mode: "insensitive" } },
      ];
    }

    const [
      totalAll,
      pendingCount,
      sentCount,
      failedCount,
      filteredTotal,
      rows,
      distinctTemplates,
      resendReady,
    ] = await Promise.all([
      prisma.emailQueue.count(),
      prisma.emailQueue.count({ where: { status: "pending" } }),
      prisma.emailQueue.count({ where: { status: "sent" } }),
      prisma.emailQueue.count({ where: { status: "failed" } }),
      prisma.emailQueue.count({ where }),
      prisma.emailQueue.findMany({
        where,
        orderBy: { created_at: "desc" },
        skip: (page - 1) * limit,
        take: limit,
        // Excluir el JSONB `data` pesado para transferencias ultrarrápidas
        select: {
          id: true,
          to_email: true,
          cc: true,
          subject: true,
          template: true,
          status: true,
          attempts: true,
          max_attempts: true,
          last_error: true,
          created_at: true,
        },
      }),
      prisma.emailQueue.findMany({
        distinct: ["template"],
        select: { template: true },
        orderBy: { template: "asc" },
      }),
      isResendConfiguredAsync(),
    ]);

    const totalPages = Math.max(1, Math.ceil(filteredTotal / limit));
    const safePage = Math.min(page, totalPages);

    // Si la página pedida quedó fuera de rango (ej. tras filtrar o borrar), cargar la última página válida
    const effectiveRows =
      rows.length === 0 && filteredTotal > 0 && safePage !== page
        ? await prisma.emailQueue.findMany({
            where,
            orderBy: { created_at: "desc" },
            skip: (safePage - 1) * limit,
            take: limit,
            select: {
              id: true,
              to_email: true,
              cc: true,
              subject: true,
              template: true,
              status: true,
              attempts: true,
              max_attempts: true,
              last_error: true,
              created_at: true,
            },
          })
        : rows;

    const emails = effectiveRows.map((e) => ({
      id: e.id,
      to_email: e.to_email,
      cc: e.cc,
      subject: e.subject,
      template: e.template,
      status: e.status as "pending" | "sent" | "failed",
      attempts: e.attempts,
      max_attempts: e.max_attempts,
      last_error: e.last_error,
      created_at: e.created_at.toISOString(),
    }));

    return NextResponse.json({
      is_resend_configured: resendReady,
      counts: {
        total: totalAll,
        pending: pendingCount,
        sent: sentCount,
        failed: failedCount,
      },
      templates: distinctTemplates.map((t) => t.template).filter(Boolean),
      emails,
      recent: emails,
      pagination: {
        page: safePage,
        limit,
        total: filteredTotal,
        totalPages,
      },
    });
  } catch (error: any) {
    return NextResponse.json(
      { error: error?.message || "Error al obtener estado de correos" },
      { status: 500 },
    );
  }
}

export async function POST(req: Request) {
  try {
    const user = await getAuthoritativeSessionUser(req);
    if (!user || !isAdminRole(user.role)) {
      return NextResponse.json(
        { error: "Acceso denegado. Exclusivo para administradores." },
        { status: 403 },
      );
    }

    const body = await req.json().catch(() => ({}));
    const { emailId } = body;

    const result = await processEmailQueue({
      limit: 50,
      emailId: emailId || undefined,
    });

    return NextResponse.json({
      success: true,
      result,
    });
  } catch (error: any) {
    return NextResponse.json(
      { error: error?.message || "Error al reintentar correos" },
      { status: 500 },
    );
  }
}
