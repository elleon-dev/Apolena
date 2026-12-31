export const DEFAULT_SUPPORT_WHATSAPP = "+51 993 920 853";

export interface WhatsappAssistCartItemLine {
  title: string;
  sizeLabel?: string | null;
  frameName?: string | null;
  quantity?: number;
  petName?: string | null;
}

export interface WhatsappAssistContext {
  stage: "studio" | "checkout";
  productType:
    | "cuadros_personalizados"
    | "cuadros_duo"
    | "fotolienzo"
    | "retrato_lapiz";
  themeName?: string | null;
  orientation?: string | null;
  sizeLabel?: string | null;
  frameName?: string | null;
  petName?: string | null;
  pricePen?: number | null;
  couponCode?: string | null;
  promoBadge?: string | null;
  paymentMethod?: string | null;
  customerName?: string | null;
  shippingLocation?: string | null;
  jobId?: string | null;
  previewUrl?: string | null;
  itemsSummary?: WhatsappAssistCartItemLine[];
  cartRecoveryId?: string | null;
}

const ORIENTATION_LABELS: Record<string, string> = {
  portrait: "Vertical",
  landscape: "Horizontal",
  square: "Cuadrada",
};

const PAYMENT_LABELS: Record<string, string> = {
  whatsapp_direct: "Yape, Plin o transferencia BCP",
  culqi: "Tarjeta / Yape (Culqi)",
  paypal: "PayPal",
  mercadopago: "Mercado Pago",
  pagoefectivo: "PagoEfectivo (CIP)",
  courtesy: "Cortesía 100% Cupón",
  yape: "Yape",
  plin: "Plin",
  bank_transfer: "Transferencia bancaria",
};

export function normalizePeruWhatsappDigits(rawPhone?: string | null): string {
  const digits = String(rawPhone || DEFAULT_SUPPORT_WHATSAPP).replace(/\D/g, "");
  if (!digits) return "51993920853";
  return digits.startsWith("51") ? digits : `51${digits}`;
}

function resolveAssistPreviewLink(ctx: WhatsappAssistContext): string | null {
  const rawPreview = (ctx.previewUrl || "").trim();
  if (
    rawPreview &&
    /^https?:\/\//i.test(rawPreview) &&
    !rawPreview.toLowerCase().includes("/masters/")
  ) {
    return rawPreview;
  }
  const jobId = (ctx.jobId || "").trim();
  if (!jobId) return null;
  const baseUrl = "https://www.apolena.shop";
  if (
    ctx.productType === "retrato_lapiz" ||
    ctx.productType === "cuadros_duo" ||
    ctx.productType === "cuadros_personalizados"
  ) {
    return `${baseUrl}/preview/${encodeURIComponent(jobId)}`;
  }
  return null;
}

export function buildWhatsappAssistMessage(ctx: WhatsappAssistContext): string {
  const isFotolienzo = ctx.productType === "fotolienzo";
  const isPencil = ctx.productType === "retrato_lapiz";
  const isDuo = ctx.productType === "cuadros_duo";
  const productLabel = isFotolienzo
    ? "Fotolienzo Personalizado"
    : isPencil
      ? "Retrato a Lápiz"
      : isDuo
        ? "Cuadro Dúo (2 Mascotas)"
        : "Estilos Personalizados";

  const intro =
    ctx.stage === "checkout"
      ? "¡Hola Apolena! Quiero completar mi pedido por WhatsApp:"
      : "¡Hola Apolena! Estoy personalizando mi cuadro y tengo una consulta sobre medida, marco o pago:";

  const hasDetailedItems =
    Array.isArray(ctx.itemsSummary) && ctx.itemsSummary.length > 1;

  const lines: string[] = [intro, ""];

  if (hasDetailedItems && ctx.itemsSummary) {
    const totalUnits = ctx.itemsSummary.reduce(
      (sum, it) => sum + Math.max(1, it.quantity || 1),
      0,
    );
    lines.push(`*Resumen de mi pedido (${totalUnits} productos):*`);
    for (const item of ctx.itemsSummary) {
      const qty = Math.max(1, item.quantity || 1);
      const details = [
        item.sizeLabel?.trim(),
        item.frameName?.trim(),
        item.petName?.trim() ? `Nombre: "${item.petName.trim()}"` : null,
      ]
        .filter(Boolean)
        .join(" · ");
      lines.push(`• ${qty}x ${item.title}${details ? ` — ${details}` : ""}`);
    }
    lines.push("");
  } else {
    lines.push(`• Producto: ${productLabel}`);

    if (!isFotolienzo && ctx.themeName?.trim()) {
      lines.push(`• Estilo: ${ctx.themeName.trim()}`);
    }

    if (isFotolienzo && ctx.orientation?.trim()) {
      const orient =
        ORIENTATION_LABELS[ctx.orientation.trim()] || ctx.orientation.trim();
      lines.push(`• Orientación: ${orient}`);
    }

    if (ctx.sizeLabel?.trim()) {
      lines.push(`• Medida: ${ctx.sizeLabel.trim()}`);
    }

    if (ctx.frameName?.trim()) {
      lines.push(`• Presentación: ${ctx.frameName.trim()}`);
    }

    if (ctx.petName?.trim()) {
      lines.push(`• Nombre en lienzo: "${ctx.petName.trim()}"`);
    }
  }

  if (ctx.promoBadge?.trim()) {
    lines.push(`• Promo aplicada: ${ctx.promoBadge.trim()}`);
  }

  if (ctx.couponCode?.trim()) {
    lines.push(`• Cupón aplicado: ${ctx.couponCode.trim().toUpperCase()}`);
  }

  if (ctx.customerName?.trim()) {
    lines.push(`• Cliente: ${ctx.customerName.trim()}`);
  }

  if (ctx.shippingLocation?.trim()) {
    lines.push(`• Envío a: ${ctx.shippingLocation.trim()}`);
  }

  if (ctx.paymentMethod?.trim()) {
    const pm =
      PAYMENT_LABELS[ctx.paymentMethod.trim()] || ctx.paymentMethod.trim();
    lines.push(`• Forma de pago: ${pm}`);
  } else if (ctx.stage === "checkout") {
    lines.push(`• Forma de pago: ${PAYMENT_LABELS.whatsapp_direct}`);
  }

  if (typeof ctx.pricePen === "number" && Number.isFinite(ctx.pricePen)) {
    lines.push(`• *Total a pagar: S/ ${ctx.pricePen.toFixed(2)}*`);
  }

  const recoveryId = (ctx.cartRecoveryId || "").trim();
  if (recoveryId) {
    lines.push("");
    lines.push(`Ref. pedido: #${recoveryId.slice(0, 8).toUpperCase()}`);
    lines.push(
      `Ver mi carrito: https://www.apolena.shop/cart/${encodeURIComponent(recoveryId)}`,
    );
  } else {
    const previewLink = resolveAssistPreviewLink(ctx);
    if (previewLink) {
      lines.push("");
      lines.push(`Ver diseño: ${previewLink}`);
    }
  }

  return lines.join("\n");
}

export function buildWhatsappAssistUrl(
  ctx: WhatsappAssistContext,
  rawPhone?: string | null,
): string {
  const digits = normalizePeruWhatsappDigits(rawPhone);
  const text = encodeURIComponent(buildWhatsappAssistMessage(ctx));
  return `https://wa.me/${digits}?text=${text}`;
}
