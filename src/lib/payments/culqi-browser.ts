import type { Culqi3DSData, SupportedCurrency } from "@/lib/payments/types";

declare global {
  interface Window {
    Culqi?: {
      publicKey?: string;
      settings?: (cfg: Record<string, unknown>) => void;
      options?: (cfg: Record<string, unknown>) => void;
      open?: () => void;
      close?: () => void;
      token?: { id?: string; email?: string; iin?: Record<string, unknown> } | null;
      order?: Record<string, unknown> | null;
      error?: { user_message?: string; merchant_message?: string } | null;
    };
    Culqi3DS?: {
      publicKey?: string;
      settings?: Record<string, unknown>;
      generateDevice?: () => Promise<string | null>;
      initAuthentication?: (tokenId: string) => Promise<any>;
      reset?: () => void;
    };
    culqi?: () => void;
  }
}

const CULQI_V4_SCRIPT_URL = "https://checkout.culqi.com/js/v4";
const CULQI_3DS_SCRIPT_URL = "https://3ds.culqi.com";

const loadedScripts = new Map<string, Promise<void>>();

function loadExternalScript(src: string): Promise<void> {
  if (typeof window === "undefined") {
    return Promise.reject(new Error("Solo disponible en navegador."));
  }

  const existing = loadedScripts.get(src);
  if (existing) return existing;

  const promise = new Promise<void>((resolve, reject) => {
    const domMatch = document.querySelector<HTMLScriptElement>(
      `script[src="${src}"]`,
    );
    if (domMatch && (domMatch.dataset.loaded === "1" || (src === CULQI_V4_SCRIPT_URL && window.Culqi) || (src === CULQI_3DS_SCRIPT_URL && window.Culqi3DS))) {
      resolve();
      return;
    }

    const script = domMatch || document.createElement("script");
    script.src = src;
    script.async = true;

    const timer = window.setTimeout(() => {
      loadedScripts.delete(src);
      reject(new Error(`Tiempo de espera agotado al cargar ${src}`));
    }, 12_000);

    script.addEventListener(
      "load",
      () => {
        window.clearTimeout(timer);
        script.dataset.loaded = "1";
        resolve();
      },
      { once: true },
    );
    script.addEventListener(
      "error",
      () => {
        window.clearTimeout(timer);
        loadedScripts.delete(src);
        reject(new Error(`No se pudo cargar la pasarela (${src}). Verifica tu conexión o bloqueadores de anuncios.`));
      },
      { once: true },
    );

    if (!domMatch) {
      document.head.appendChild(script);
    }
  });

  loadedScripts.set(src, promise);
  return promise;
}

export type CulqiTokenizeOutcome =
  | {
      status: "tokenized";
      tokenId: string;
      email: string;
      deviceFingerprintId: string | null;
    }
  | {
      status: "cancelled";
      deviceFingerprintId: string | null;
    }
  | {
      status: "error";
      message: string;
      deviceFingerprintId: string | null;
    };

export async function openCulqiTokenCheckout(params: {
  publicKey: string;
  amountMinor: number;
  currency: SupportedCurrency;
  email: string;
  enableCard?: boolean;
  enableYape?: boolean;
  enableInstallments?: boolean;
}): Promise<CulqiTokenizeOutcome> {
  await loadExternalScript(CULQI_V4_SCRIPT_URL);
  await loadExternalScript(CULQI_3DS_SCRIPT_URL).catch(() => {});

  if (!window.Culqi || typeof window.Culqi.open !== "function") {
    throw new Error(
      "No se pudo inicializar el formulario de Culqi. Recarga la página o verifica tus bloqueadores.",
    );
  }

  let deviceFingerprintId: string | null = null;
  if (window.Culqi3DS && typeof window.Culqi3DS.generateDevice === "function") {
    window.Culqi3DS.publicKey = params.publicKey;
    deviceFingerprintId = await window.Culqi3DS.generateDevice().catch(() => null);
  }

  const yapeEligible =
    params.enableYape !== false &&
    params.currency === "PEN" &&
    params.amountMinor <= 200_000;

  window.Culqi.token = null;
  window.Culqi.error = null;
  window.Culqi.order = null;
  window.Culqi.publicKey = params.publicKey;
  window.Culqi.settings?.({
    title: "Apolena",
    currency: params.currency,
    amount: params.amountMinor,
  });
  window.Culqi.options?.({
    lang: "es",
    installments: Boolean(params.enableInstallments),
    paymentMethods: {
      tarjeta: params.enableCard !== false,
      yape: yapeEligible,
      bancaMovil: false,
      agente: false,
      cuotealo: false,
    },
    style: {
      logo: `${window.location.origin}/logo.png`,
      bannerColor: "#174B3D",
      buttonBackground: "#174B3D",
      menuColor: "#174B3D",
      linksColor: "#174B3D",
      buttonText: "Pagar ahora",
      buttonTextColor: "#FFFFFF",
      priceColor: "#174B3D",
    },
  });

  return new Promise<CulqiTokenizeOutcome>((resolve) => {
    let settled = false;
    let sawCulqiIframe = false;
    let closeConfirmTicks = 0;

    const cleanup = () => {
      window.clearInterval(closeWatcher);
      window.clearTimeout(safetyTimeout);
    };

    const finish = (outcome: CulqiTokenizeOutcome) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(outcome);
    };

    window.culqi = () => {
      if (window.Culqi?.token?.id) {
        const tokenId = window.Culqi.token.id;
        const email = window.Culqi.token.email || params.email;
        window.Culqi.close?.();
        finish({
          status: "tokenized",
          tokenId,
          email,
          deviceFingerprintId,
        });
        return;
      }

      if (window.Culqi?.error) {
        const msg =
          window.Culqi.error.user_message ||
          window.Culqi.error.merchant_message ||
          "No se pudo procesar tu tarjeta en Culqi.";
        window.Culqi.close?.();
        finish({
          status: "error",
          message: msg,
          deviceFingerprintId,
        });
        return;
      }

      window.Culqi?.close?.();
      finish({ status: "cancelled", deviceFingerprintId });
    };

    // Observa si el cliente cerró el modal de Culqi con la "X" sin generar token ni error
    const closeWatcher = window.setInterval(() => {
      if (settled) return;
      const frame = document.querySelector<HTMLIFrameElement>(
        '#culqi_checkout_frame, iframe[src*="culqi.com"]',
      );
      const isVisible =
        Boolean(frame) &&
        frame!.style.display !== "none" &&
        frame!.style.visibility !== "hidden" &&
        frame!.getBoundingClientRect().height > 0;

      if (isVisible) {
        sawCulqiIframe = true;
        closeConfirmTicks = 0;
      } else if (sawCulqiIframe) {
        closeConfirmTicks += 1;
        // Esperar ~700 ms tras desaparecer el iframe por si window.culqi está terminando de dispararse
        if (closeConfirmTicks >= 2) {
          finish({ status: "cancelled", deviceFingerprintId });
        }
      }
    }, 350);

    const safetyTimeout = window.setTimeout(() => {
      finish({ status: "cancelled", deviceFingerprintId });
    }, 10 * 60 * 1000);

    window.Culqi!.open!();
  });
}

function extract3DSData(raw: any): Culqi3DSData | null {
  const candidate = raw?.parameters3DS || raw;
  if (
    candidate &&
    typeof candidate.eci === "string" &&
    typeof candidate.cavv === "string"
  ) {
    return {
      eci: candidate.eci,
      xid: typeof candidate.xid === "string" ? candidate.xid : "",
      cavv: candidate.cavv,
      protocolVersion:
        typeof candidate.protocolVersion === "string"
          ? candidate.protocolVersion
          : "2.1.0",
      ...(typeof candidate.directoryServerTransactionId === "string"
        ? { directoryServerTransactionId: candidate.directoryServerTransactionId }
        : {}),
    };
  }
  return null;
}

export async function runCulqi3DSChallenge(params: {
  publicKey: string;
  tokenId: string;
  email: string;
  amountMinor: number;
  currency: SupportedCurrency;
}): Promise<Culqi3DSData | null> {
  await loadExternalScript(CULQI_3DS_SCRIPT_URL);
  if (!window.Culqi3DS || typeof window.Culqi3DS.initAuthentication !== "function") {
    throw new Error(
      "El módulo de verificación 3D Secure de Culqi no está disponible.",
    );
  }

  window.Culqi3DS.publicKey = params.publicKey;
  window.Culqi3DS.settings = {
    charge: {
      totalAmount: params.amountMinor,
      currency: params.currency,
      returnUrl: window.location.href,
    },
    card: {
      email: params.email,
    },
  };

  return new Promise<Culqi3DSData | null>((resolve, reject) => {
    let settled = false;

    const cleanup = () => {
      window.removeEventListener("message", onMessage);
      window.clearTimeout(timer);
    };

    const finish = (data: Culqi3DSData | null, err?: Error) => {
      if (settled) return;
      settled = true;
      cleanup();
      window.Culqi3DS?.reset?.();
      if (err) reject(err);
      else resolve(data);
    };

    const onMessage = (event: MessageEvent) => {
      if (
        event.origin !== window.location.origin &&
        !event.origin.endsWith(".culqi.com") &&
        event.origin !== "https://3ds.culqi.com"
      ) {
        return;
      }

      const data = event.data;
      const direct3DS = extract3DSData(data);
      if (direct3DS) {
        finish(direct3DS);
        return;
      }

      if (data?.error) {
        finish(
          null,
          new Error(
            typeof data.error === "string"
              ? data.error
              : "La verificación 3D Secure fue cancelada o rechazada por el banco.",
          ),
        );
      }
    };

    const timer = window.setTimeout(() => {
      finish(
        null,
        new Error(
          "La verificación 3D Secure expiró antes de completarse. Puedes reintentar tu pago.",
        ),
      );
    }, 120_000);

    window.addEventListener("message", onMessage);

    window.Culqi3DS!
      .initAuthentication!(params.tokenId)
      .then((res: any) => {
        const extracted = extract3DSData(res);
        if (extracted) {
          finish(extracted);
        }
      })
      .catch((err: any) => {
        finish(
          null,
          new Error(
            err?.message || "No se pudo iniciar la verificación 3D Secure.",
          ),
        );
      });
  });
}
