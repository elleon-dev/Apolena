import { describe, expect, it } from "vitest";
import { normalizeLeadPhone } from "@/lib/lead-capture";
import {
  buildWhatsappAssistMessage,
  buildWhatsappAssistUrl,
} from "@/lib/whatsapp-assist";

describe("normalizeLeadPhone", () => {
  it("normalizes 9-digit Peruvian mobile numbers with spaces or +51 prefix", () => {
    expect(normalizeLeadPhone("999 888 777")).toBe("999888777");
    expect(normalizeLeadPhone("+51 987-654-321")).toBe("987654321");
    expect(normalizeLeadPhone("51912345678")).toBe("912345678");
  });

  it("returns null for empty or too-short values", () => {
    expect(normalizeLeadPhone("")).toBeNull();
    expect(normalizeLeadPhone("   ")).toBeNull();
    expect(normalizeLeadPhone("12345")).toBeNull();
    expect(normalizeLeadPhone(null)).toBeNull();
  });
});

describe("buildWhatsappAssistMessage", () => {
  it("builds checkout message with direct job link for Cuadro Dúo and Retrato a Lápiz", () => {
    const duoMsg = buildWhatsappAssistMessage({
      stage: "checkout",
      productType: "cuadros_duo",
      themeName: "Dúo Galáctico",
      sizeLabel: "40 × 60 cm",
      frameName: "Marco Minimalista Negro",
      pricePen: 199.5,
      jobId: "abc-123",
    });

    expect(duoMsg).toContain("completar mi pedido por WhatsApp");
    expect(duoMsg).toContain("Yape, Plin o transferencia BCP");
    expect(duoMsg).toContain("Cuadro Dúo (2 Mascotas)");
    expect(duoMsg).toContain(
      "https://www.apolena.shop/preview/abc-123",
    );

    const pencilMsg = buildWhatsappAssistMessage({
      stage: "studio",
      productType: "retrato_lapiz",
      sizeLabel: "20 × 30 cm",
      jobId: "lapiz-77",
    });

    expect(pencilMsg).toContain("Retrato a Lápiz");
    expect(pencilMsg).toContain(
      "https://www.apolena.shop/preview/lapiz-77",
    );
  });

  it("never exposes /masters/ preview URLs in WhatsApp links", () => {
    const msg = buildWhatsappAssistMessage({
      stage: "checkout",
      productType: "cuadros_personalizados",
      previewUrl:
        "https://example.supabase.co/storage/v1/object/public/apolena-media/masters/secret.png",
      jobId: "safe-job-99",
    });

    expect(msg).not.toContain("/masters/");
    expect(msg).toContain(
      "https://www.apolena.shop/preview/safe-job-99",
    );

    const waUrl = buildWhatsappAssistUrl(
      {
        stage: "checkout",
        productType: "fotolienzo",
        pricePen: 91,
      },
      "993 920 853",
    );
    expect(waUrl.startsWith("https://wa.me/51993920853?text=")).toBe(true);
  });

  it("lists all items and includes Ref. carrito + recovery URL for multi-item WhatsApp checkout", () => {
    const msg = buildWhatsappAssistMessage({
      stage: "checkout",
      productType: "cuadros_duo",
      pricePen: 733.5,
      shippingLocation: "Calle Santa Teresa 264, Chorrillos, Lima",
      cartRecoveryId: "a1b2c3d4-0000-4000-8000-000000000001",
      itemsSummary: [
        {
          title: "Coraje Andino",
          sizeLabel: "60 × 90 cm",
          frameName: "Marco Minimalista Natural",
          quantity: 1,
          petName: "Luna y Apolo",
        },
        {
          title: "Chef",
          sizeLabel: "60 × 90 cm",
          frameName: "Marco Madera Negro",
          quantity: 2,
        },
      ],
    });

    expect(msg).toContain("*Resumen de mi pedido (3 productos):*");
    expect(msg).toContain('• 1x Coraje Andino — 60 × 90 cm · Marco Minimalista Natural · Nombre: "Luna y Apolo"');
    expect(msg).toContain("• 2x Chef — 60 × 90 cm · Marco Madera Negro");
    expect(msg).toContain("• Forma de pago: Yape, Plin o transferencia BCP");
    expect(msg).toContain("• *Total a pagar: S/ 733.50*");
    expect(msg).toContain("Ref. pedido: #A1B2C3D4");
    expect(msg).toContain(
      "https://www.apolena.shop/cart/a1b2c3d4-0000-4000-8000-000000000001",
    );
  });
});
