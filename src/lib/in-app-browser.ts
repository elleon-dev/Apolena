/**
 * Detecta navegadores internos (In-App WebViews) de redes sociales donde
 * Google OAuth bloquea el flujo con `403 disallowed_useragent` (ej. anuncios de Meta Ads
 * abiertos dentro de Instagram o Facebook).
 */

export interface InAppBrowserInfo {
  isInApp: boolean;
  appName: string | null;
}

const IN_APP_PATTERNS: Array<{ regex: RegExp; appName: string }> = [
  { regex: /Instagram/i, appName: "Instagram" },
  { regex: /FBAN|FBAV|FB_IAB|FBIOS|FB4A/i, appName: "Facebook" },
  { regex: /TikTok|BytedanceWebview|musical_ly/i, appName: "TikTok" },
  { regex: /LinkedInApp/i, appName: "LinkedIn" },
  { regex: /Snapchat/i, appName: "Snapchat" },
  { regex: /Line\//i, appName: "LINE" },
  { regex: /MicroMessenger/i, appName: "WeChat" },
];

export function detectInAppBrowser(userAgent?: string): InAppBrowserInfo {
  const ua =
    typeof userAgent === "string"
      ? userAgent
      : typeof navigator !== "undefined"
        ? navigator.userAgent || ""
        : "";

  if (!ua) {
    return { isInApp: false, appName: null };
  }

  for (const pattern of IN_APP_PATTERNS) {
    if (pattern.regex.test(ua)) {
      return { isInApp: true, appName: pattern.appName };
    }
  }

  return { isInApp: false, appName: null };
}
