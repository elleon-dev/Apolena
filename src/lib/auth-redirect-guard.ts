/**
 * Determina si la URL actual corresponde a un retorno OAuth (Google / Supabase)
 * que debe redirigirse a `/auth/callback`, evitando interceptar rutas de checkout
 * o parámetros `code` de pasarelas de pago.
 */
export function shouldRedirectToOAuthCallback(
  pathname: string,
  search: string,
  hash: string,
): boolean {
  if (!pathname) return false;
  if (pathname === "/auth/callback" || pathname.startsWith("/checkout")) {
    return false;
  }

  const hasAccessToken = (hash || "").includes("access_token=");
  const params = new URLSearchParams(search || "");
  const hasOAuthCode = params.has("code") && !params.has("provider");

  return hasAccessToken || hasOAuthCode;
}
