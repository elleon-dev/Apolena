import { NextResponse } from "next/server";
import {
  getSessionUser,
  isAdminRole,
  SESSION_COOKIE_NAME,
  signSessionToken,
} from "@/lib/auth";
import {
  getAuthoritativeSessionUser,
  getAllOrdersForAdmin,
  getAllProfiles,
  getEmailQueue,
  getProducts,
  getPlatformSettings,
  getNewsletterSubscribers,
} from "@/lib/db-service";
import { isResendConfiguredAsync } from "@/lib/email-service";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const tokenSession = await getSessionUser(request);
  const user = await getAuthoritativeSessionUser(request);

  if (!user || !isAdminRole(user.role)) {
    return NextResponse.json(
      { error: "Acceso denegado. Exclusivo para administradores." },
      { status: 403 },
    );
  }

  // Modo ligero para sincronización en tiempo real del Dashboard (?scope=orders)
  const { searchParams } = new URL(request.url);
  if (searchParams.get("scope") === "orders") {
    const [orders, emailQueue] = await Promise.all([
      getAllOrdersForAdmin(),
      getEmailQueue(30),
    ]);
    return NextResponse.json({
      orders,
      emailQueue,
      syncedAt: new Date().toISOString(),
    });
  }

  const [orders, profiles, emailQueue, products, settings, subscribers, resendReady] =
    await Promise.all([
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
