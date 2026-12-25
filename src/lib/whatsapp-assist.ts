export const DEFAULT_SUPPORT_WHATSAPP = "+51 993 920 853";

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
  shippingLocation?: string | null;
}

const ORIENTATION_LABELS: Record<string, string> = {
  portrait: "Vertical",
  landscape: "Horizontal",
  square: "Cuadrada",
};

const PAYMENT_LABELS: Record<string, string> = {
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
      ? "Hola Apolena, estoy a punto de confirmar mi pedido y tengo una consulta antes de realizar el pago:"
      : "Hola Apolena, estoy personalizando mi cuadro y tengo una consulta sobre medida o marco:";

  const lines: string[] = [intro, "", `- Producto: ${productLabel}`];

  if (!isFotolienzo && ctx.themeName?.trim()) {
    lines.push(`- Estilo: ${ctx.themeName.trim()}`);
  }

  if (isFotolienzo && ctx.orientation?.trim()) {
    const orient =
      ORIENTATION_LABELS[ctx.orientation.trim()] || ctx.orientation.trim();
    lines.push(`- Orientacion: ${orient}`);
  }

  if (ctx.sizeLabel?.trim()) {
    lines.push(`- Medida: ${ctx.sizeLabel.trim()}`);
  }

  if (ctx.frameName?.trim()) {
    lines.push(`- Presentacion: ${ctx.frameName.trim()}`);
  }

  if (ctx.petName?.trim()) {
    lines.push(`- Nombre en lienzo: ${ctx.petName.trim()}`);
  }

  if (ctx.promoBadge?.trim()) {
    lines.push(`- Promo aplicada: ${ctx.promoBadge.trim()}`);
  }

  if (ctx.couponCode?.trim()) {
    lines.push(`- Cupon aplicado: ${ctx.couponCode.trim().toUpperCase()}`);
  }

  if (ctx.shippingLocation?.trim()) {
    lines.push(`- Envio a: ${ctx.shippingLocation.trim()}`);
  }

  if (ctx.paymentMethod?.trim()) {
    const pm =
      PAYMENT_LABELS[ctx.paymentMethod.trim()] || ctx.paymentMethod.trim();
    lines.push(`- Metodo de pago: ${pm}`);
  }

  if (typeof ctx.pricePen === "number" && Number.isFinite(ctx.pricePen)) {
    lines.push(`- Total calculado: S/ ${ctx.pricePen.toFixed(2)}`);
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
