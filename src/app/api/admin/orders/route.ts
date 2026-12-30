import { NextResponse } from "next/server";
import {
  getSessionUser,
  isAdminRole,
  SESSION_COOKIE_NAME,
  signSessionToken,
} from "@/lib/auth";
import {
  ensureCoreCharacterTemplatesSeeded,
  getAuthoritativeSessionUser,
  getAllOrdersForAdmin,
  getAllProfiles,
  getEmailQueue,
  getProducts,
  getPlatformSettings,
  getNewsletterSubscribers,
} from "@/lib/db-service";
import { prisma, isDatabaseConfigured } from "@/lib/prisma";
import { isResendConfiguredAsync } from "@/lib/email-service";

export const dynamic = "force-dynamic";

async function getSidebarCounts() {
  if (!isDatabaseConfigured()) {
    return {
      emails: 0,
      users: 0,
      subscribers: 0,
      coupons: 0,
      cuadros: 0,
      fotolienzo: 0,
      extraFamilies: [] as Array<{ category: string; count: number }>,
    };
  }
  await ensureCoreCharacterTemplatesSeeded();
  const [
    emails,
    users,
    subscribers,
    characters,
    couponsRow,
    sizesCount,
    framesCount,
    nonCanvasGroups,
  ] = await Promise.all([
    prisma.emailQueue.count().catch(() => 0),
    prisma.profile.count().catch(() => 0),
    prisma.newsletterSubscriber.count().catch(() => 0),
    prisma.characterTemplate.count().catch(() => 0),
    prisma.platformSetting
      .findUnique({ where: { key: "DISCOUNT_COUPONS" }, select: { value: true } })
      .catch(() => null),
    prisma.catalogSize.count().catch(() => 0),
    prisma.catalogFrame.count().catch(() => 0),
    prisma.product
      .groupBy({
        by: ["category"],
        where: { variant_schema: { not: "wall_art_canvas" } },
        _count: { _all: true },
      })
      .catch(() => []),
  ]);
  const rawCoupons = (couponsRow?.value as any)?.coupons;
  const coupons = Array.isArray(rawCoupons)
    ? rawCoupons.filter((c: any) => c?.isActive !== false).length
    : 0;
  const cuadros = characters;
  const fotolienzo = sizesCount + framesCount;
  const extraFamilies = nonCanvasGroups.map((g) => ({
    category: g.category,
    count: g._count._all,
  }));
  return {
    emails,
    users,
    subscribers,
    coupons,
    cuadros,
    fotolienzo,
    extraFamilies,
  };
}

export async function GET(request: Request) {
  const tokenSession = await getSessionUser(request);
  const user = await getAuthoritativeSessionUser(request);

  if (!user || !isAdminRole(user.role)) {
    return NextResponse.json(
      { error: "Acceso denegado. Exclusivo para administradores." },
      { status: 403 },
    );
  }

  const { searchParams } = new URL(request.url);
  const scope = searchParams.get("scope");

  // 1. Modo ligero de arranque (?scope=bootstrap): solo órdenes + settings + contadores sidebar
  if (scope === "bootstrap") {
    const [orders, settings, resendReady, counts] = await Promise.all([
      getAllOrdersForAdmin(),
      getPlatformSettings(),
      isResendConfiguredAsync(),
      getSidebarCounts(),
    ]);

    const response = NextResponse.json({
      currentUser: user,
      orders,
      settings,
      is_resend_configured: resendReady,
      counts,
      syncedAt: new Date().toISOString(),
    });

    if (tokenSession && tokenSession.role !== user.role) {
      const newToken = await signSessionToken(user);
      response.cookies.set(SESSION_COOKIE_NAME, newToken, {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/",
        maxAge: 60 * 60 * 24 * 7,
      });
    }

    return response;
  }

  // 2. Solo órdenes para sincronización rápida tras editar o en tiempo real (?scope=orders)
  if (scope === "orders") {
    const [orders, emailCount] = await Promise.all([
      getAllOrdersForAdmin(),
      isDatabaseConfigured()
        ? prisma.emailQueue.count().catch(() => 0)
        : Promise.resolve(0),
    ]);
    return NextResponse.json({
      orders,
      counts: { emails: emailCount },
      syncedAt: new Date().toISOString(),
    });
  }

  // 3. Carga bajo demanda del catálogo de productos y personajes (?scope=products)
  if (scope === "products") {
    const products = await getProducts(false);
    return NextResponse.json({ products });
  }

  // 4. Carga bajo demanda de suscriptores (?scope=subscribers)
  if (scope === "subscribers") {
    const subscribers = await getNewsletterSubscribers();
    return NextResponse.json({ subscribers });
  }

  // 5. Carga bajo demanda de configuración (?scope=settings)
  if (scope === "settings") {
    const [settings, resendReady] = await Promise.all([
      getPlatformSettings(),
      isResendConfiguredAsync(),
    ]);
    return NextResponse.json({
      settings,
      is_resend_configured: resendReady,
    });
  }

  // Modo completo retrocompatible (sin scope)
  const [
    orders,
    profiles,
    emailQueue,
    products,
    settings,
    subscribers,
    resendReady,
  ] = await Promise.all([
    getAllOrdersForAdmin(),
    getAllProfiles(),
    getEmailQueue(30),
    getProducts(false),
    getPlatformSettings(),
    getNewsletterSubscribers(),
    isResendConfiguredAsync(),
  ]);

  const sanitizedUsers = profiles.map(({ password_hash, ...rest }) => rest);

  const response = NextResponse.json({
    currentUser: user,
    orders,
    users: sanitizedUsers,
    emailQueue,
    is_resend_configured: resendReady,
    products,
    settings,
    subscribers,
  });

  if (tokenSession && tokenSession.role !== user.role) {
    const newToken = await signSessionToken(user);
    response.cookies.set(SESSION_COOKIE_NAME, newToken, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    });
  }

  return response;
}
