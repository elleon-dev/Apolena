import crypto from "crypto";
import {
  recordIntegrationFailure,
  recordIntegrationSuccess,
  resolveIntegrationCredential,
} from "@/lib/integrations-service";

const META_GRAPH_API_VERSION = "v21.0";
const META_CAPI_TIMEOUT_MS = 4000;
const META_CAPI_TELEMETRY_THROTTLE_MS = 60_000;
let lastMetaCapiSuccessRecordedAt = 0;
const BOT_USER_AGENT_REGEX =
  /googlebot|apis-google|google-safety|adsbot-google|googleother|google-inspectiontool|mediapartners-google|chrome-lighthouse|bingbot|slurp|duckduckbot|baiduspider|yandexbot|facebookexternalhit|facebot|whatsapp|twitterbot|linkedinbot|telegrambot|slackbot|discordbot|applebot|pinterest/i;

export type MetaStandardEventName =
  | "PageView"
  | "ViewContent"
  | "CustomizeProduct"
  | "InitiateCheckout"
  | "Purchase"
  | "CompleteRegistration"
  | "Lead";

export interface MetaUserDataInput {
  email?: string | null;
  phone?: string | null;
  firstName?: string | null;
  lastName?: string | null;
  fullName?: string | null;
  city?: string | null;
  state?: string | null;
  country?: string | null;
  externalId?: string | null;
  clientIpAddress?: string | null;
  clientUserAgent?: string | null;
  fbp?: string | null;
  fbc?: string | null;
}

export interface MetaContentItem {
  id: string;
  quantity: number;
  item_price?: number;
}

export interface MetaCustomDataInput {
  currency?: string;
  value?: number;
  order_id?: string;
  content_name?: string;
  content_category?: string;
  content_type?: "product" | "product_group";
  content_ids?: string[];
  contents?: MetaContentItem[];
  num_items?: number;
  status?: string;
}

export interface SendMetaEventInput {
  eventName: MetaStandardEventName;
  eventId: string;
  eventSourceUrl?: string | null;
  eventTime?: number;
  actionSource?: "website";
  userData?: MetaUserDataInput;
  customData?: MetaCustomDataInput;
  request?: Request;
}

export interface SendMetaEventResult {
  sent: boolean;
  skippedReason?: string;
  eventsReceived?: number;
  fbtraceId?: string;
}

function getPixelId(): string {
  return (
    process.env.NEXT_PUBLIC_FACEBOOK_PIXEL_ID?.trim() ||
    process.env.FACEBOOK_PIXEL_ID?.trim() ||
    ""
  );
}

function getAccessToken(): string {
  return process.env.FACEBOOK_PIXEL_ACCESS_TOKEN?.trim() || "";
}

function getTestEventCode(): string {
  return process.env.FACEBOOK_TEST_EVENT_CODE?.trim() || "";
}

export function isMetaCapiConfigured(): boolean {
  return Boolean(getPixelId() && getAccessToken());
}

export function sha256Normalized(value?: string | null): string | undefined {
  if (!value) return undefined;
  const cleaned = value
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
  if (!cleaned) return undefined;
  return crypto.createHash("sha256").update(cleaned).digest("hex");
}

function normalizePeruPhone(phone?: string | null): string | undefined {
  if (!phone) return undefined;
  const digits = phone.replace(/\D/g, "");
  if (!digits) return undefined;
  // Si es celular peruano de 9 dígitos (empieza con 9), anteponer código de país 51
  if (digits.length === 9 && digits.startsWith("9")) {
    return `51${digits}`;
  }
  return digits;
}

function splitFullName(fullName?: string | null): {
  firstName?: string;
  lastName?: string;
} {
  if (!fullName) return {};
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return {};
  if (parts.length === 1) return { firstName: parts[0] };
  return {
    firstName: parts[0],
    lastName: parts.slice(1).join(" "),
  };
}

function parseCookieHeader(cookieHeader: string | null): Record<string, string> {
  if (!cookieHeader) return {};
  const result: Record<string, string> = {};
  for (const part of cookieHeader.split(";")) {
    const idx = part.indexOf("=");
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key && val) {
      try {
        result[key] = decodeURIComponent(val);
      } catch {
        result[key] = val;
      }
    }
  }
  return result;
}

export function extractMetaRequestContext(request?: Request): {
  clientIpAddress?: string;
  clientUserAgent?: string;
  fbp?: string;
  fbc?: string;
  referer?: string;
} {
  if (!request) return {};
  const forwarded = request.headers.get("x-forwarded-for");
  const realIp = request.headers.get("x-real-ip");
  const clientIpAddress = forwarded
    ? forwarded.split(",")[0]?.trim() || undefined
    : realIp?.trim() || undefined;
  const clientUserAgent = request.headers.get("user-agent")?.trim() || undefined;
  const referer = request.headers.get("referer")?.trim() || undefined;

  const cookies = parseCookieHeader(request.headers.get("cookie"));
  let fbc = cookies["_fbc"] || undefined;
  const fbp = cookies["_fbp"] || undefined;

  // Fallback: construir _fbc si viene fbclid en el Referer o URL de la petición
  if (!fbc) {
    const urlCandidate = referer || request.url;
    try {
      const parsed = new URL(urlCandidate);
      const fbclid = parsed.searchParams.get("fbclid")?.trim();
      if (fbclid) {
        fbc = `fb.1.${Date.now()}.${fbclid}`;
      }
    } catch {
      // URL relativa o inválida
    }
  }

  return {
    clientIpAddress,
    clientUserAgent,
    fbp,
    fbc,
    referer,
  };
}

function buildHashedUserData(
  input: MetaUserDataInput = {},
  reqCtx: ReturnType<typeof extractMetaRequestContext>,
): Record<string, unknown> {
  const fromFull = splitFullName(input.fullName);
  const firstName = input.firstName || fromFull.firstName;
  const lastName = input.lastName || fromFull.lastName;
  const normalizedPhone = normalizePeruPhone(input.phone);

  const userData: Record<string, unknown> = {};

  const em = sha256Normalized(input.email);
  if (em) userData.em = [em];

  const ph = sha256Normalized(normalizedPhone);
  if (ph) userData.ph = [ph];

  const fn = sha256Normalized(firstName);
  if (fn) userData.fn = [fn];

  const ln = sha256Normalized(lastName);
  if (ln) userData.ln = [ln];

  const ct = sha256Normalized(input.city);
  if (ct) userData.ct = [ct];

  const st = sha256Normalized(input.state);
  if (st) userData.st = [st];

  const country = sha256Normalized(input.country || "pe");
  if (country) userData.country = [country];

  const externalId = sha256Normalized(input.externalId);
  if (externalId) userData.external_id = [externalId];

  const ip = input.clientIpAddress || reqCtx.clientIpAddress;
  if (ip) userData.client_ip_address = ip;

  const ua = input.clientUserAgent || reqCtx.clientUserAgent;
  if (ua) userData.client_user_agent = ua;

  const fbp = input.fbp || reqCtx.fbp;
  if (fbp) userData.fbp = fbp;

  const fbc = input.fbc || reqCtx.fbc;
  if (fbc) userData.fbc = fbc;

  return userData;
}

/**
 * Envía un evento a Meta Conversions API (Server-Side) de forma segura y no bloqueante.
 * Nunca lanza excepciones hacia el caller para no interrumpir flujos de checkout o auth.
 */
export async function sendMetaEvent(
  input: SendMetaEventInput,
): Promise<SendMetaEventResult> {
  const metaCred = await resolveIntegrationCredential("meta_capi").catch(
    () => null,
  );
  const pixelId = (
    (typeof metaCred?.config?.pixelId === "string" &&
      metaCred.config.pixelId.trim()) ||
    getPixelId()
  ).trim();
  const accessToken = (
    metaCred ? metaCred.apiKey : getAccessToken()
  ).trim();

  if (!pixelId || !accessToken) {
    return { sent: false, skippedReason: "missing_credentials" };
  }

  // Regla de negocio: jamás disparar Purchase con monto <= 0 (cortesías S/ 0.00)
  if (
    input.eventName === "Purchase" &&
    (!input.customData?.value || Number(input.customData.value) <= 0)
  ) {
    return { sent: false, skippedReason: "zero_value_purchase" };
  }

  const reqCtx = extractMetaRequestContext(input.request);
  const ua = input.userData?.clientUserAgent || reqCtx.clientUserAgent || "";
  if (ua && BOT_USER_AGENT_REGEX.test(ua)) {
    return { sent: false, skippedReason: "bot_user_agent" };
  }

  const userData = buildHashedUserData(input.userData, reqCtx);
  const eventSourceUrl =
    input.eventSourceUrl ||
    reqCtx.referer ||
    process.env.NEXT_PUBLIC_APP_URL?.trim() ||
    "https://www.apolena.shop";

  const eventPayload: Record<string, unknown> = {
    event_name: input.eventName,
    event_time: input.eventTime || Math.floor(Date.now() / 1000),
    event_id: input.eventId,
    action_source: input.actionSource || "website",
    event_source_url: eventSourceUrl,
    user_data: userData,
  };

  if (input.customData && Object.keys(input.customData).length > 0) {
    const cleanCustom: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(input.customData)) {
      if (v !== undefined && v !== null) {
        cleanCustom[k] = v;
      }
    }
    if (Object.keys(cleanCustom).length > 0) {
      eventPayload.custom_data = cleanCustom;
    }
  }

  const bodyPayload: Record<string, unknown> = {
    data: [eventPayload],
  };

  const testEventCode = (
    (typeof metaCred?.config?.testEventCode === "string" &&
      metaCred.config.testEventCode.trim()) ||
    getTestEventCode()
  ).trim();
  if (testEventCode) {
    bodyPayload.test_event_code = testEventCode;
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), META_CAPI_TIMEOUT_MS);

  try {
    const endpoint = `https://graph.facebook.com/${META_GRAPH_API_VERSION}/${encodeURIComponent(pixelId)}/events?access_token=${encodeURIComponent(accessToken)}`;
    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(bodyPayload),
      signal: controller.signal,
    });

    const json = await res.json().catch(() => null);
    if (!res.ok) {
      const apiErrMsg = json?.error?.message || res.statusText;
      console.warn(
        `[meta-capi] Error ${res.status} sending ${input.eventName} (${input.eventId}):`,
        apiErrMsg,
      );
      if (res.status === 401 || res.status === 403) {
        void recordIntegrationFailure(
          "meta_capi",
          `HTTP ${res.status}: ${apiErrMsg}`,
          "error",
        );
      }
      return { sent: false, skippedReason: `http_${res.status}` };
    }

    const nowMs = Date.now();
    if (nowMs - lastMetaCapiSuccessRecordedAt >= META_CAPI_TELEMETRY_THROTTLE_MS) {
      lastMetaCapiSuccessRecordedAt = nowMs;
      void recordIntegrationSuccess("meta_capi", { checked: false });
    }

    return {
      sent: true,
      eventsReceived: json?.events_received,
      fbtraceId: json?.fbtrace_id,
    };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    console.warn(`[meta-capi] Failed sending ${input.eventName}:`, msg);
    return { sent: false, skippedReason: "network_error" };
  } finally {
    clearTimeout(timeoutId);
  }
}

/**
 * Construye el event_id determinístico para compras (idéntico en servidor y cliente para deduplicación 100%).
 */
export function buildPurchaseMetaEventId(orderIdentifier: string): string {
  return `purchase_${orderIdentifier.trim()}`;
}
