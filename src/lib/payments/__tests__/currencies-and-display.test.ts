import { describe, expect, it } from "vitest";
import {
  ACTIVE_PUBLIC_CURRENCIES,
  CURRENCY_METADATA,
  DEFAULT_CURRENCY,
  convertFromPen,
  formatMoney,
  fromMinorUnits,
  isSupportedCurrency,
  normalizeCurrency,
  toMinorUnits,
} from "@/lib/payments/currencies";
import {
  getPaymentMethodDisplayLabel,
  isOnlinePaymentMethod,
} from "@/lib/payments/display";

describe("payments/currencies", () => {
  it("defaults to PEN and restricts public UI currencies to PEN initially", () => {
    expect(DEFAULT_CURRENCY).toBe("PEN");
    expect(ACTIVE_PUBLIC_CURRENCIES).toEqual(["PEN"]);
    expect(CURRENCY_METADATA.PEN.minChargeMajor).toBe(3.0);
  });

  it("validates and normalizes supported currencies", () => {
    expect(isSupportedCurrency("PEN")).toBe(true);
    expect(isSupportedCurrency(" usd ")).toBe(true);
    expect(isSupportedCurrency("clp")).toBe(true);
    expect(isSupportedCurrency("BTC")).toBe(false);
    expect(isSupportedCurrency("")).toBe(false);
    expect(isSupportedCurrency(null)).toBe(false);

    expect(normalizeCurrency("  eur ")).toBe("EUR");
    expect(normalizeCurrency("UNKNOWN")).toBe("PEN");
    expect(normalizeCurrency(undefined, "USD")).toBe("USD");
  });

  it("converts major/minor units accurately and avoids IEEE-754 float traps", () => {
    expect(toMinorUnits(165, "PEN")).toBe(16500);
    expect(toMinorUnits(19.99, "USD")).toBe(1999);
    expect(toMinorUnits(0.1 + 0.2, "PEN")).toBe(30);
    expect(toMinorUnits(0, "PEN")).toBe(0);
    expect(toMinorUnits(15000, "CLP")).toBe(15000);
    expect(toMinorUnits(15000.6, "COP")).toBe(15001);

    expect(fromMinorUnits(16500, "PEN")).toBe(165);
    expect(fromMinorUnits(1999, "USD")).toBe(19.99);
    expect(fromMinorUnits(15000, "CLP")).toBe(15000);
    expect(fromMinorUnits(0, "PEN")).toBe(0);
  });

  it("formats money cleanly across 2-decimal and 0-decimal currencies", () => {
    expect(formatMoney(165, "PEN")).toBe("S/ 165.00");
    expect(formatMoney(49.95, "USD")).toBe("US$ 49.95");
    expect(formatMoney(100, "EUR")).toBe("€ 100.00");
    expect(formatMoney(15000, "CLP")).toBe("CLP$ 15000");
    expect(formatMoney(Number.NaN, "PEN")).toBe("S/ 0.00");
    expect(formatMoney(50, "UNKNOWN")).toBe("S/ 50.00");
  });

  it("converts PEN to target currencies with default or custom rates", () => {
    expect(convertFromPen(165.555, "PEN")).toBe(165.56);
    expect(convertFromPen(100, "USD")).toBe(27);
    expect(convertFromPen(100, "USD", { USD: 0.28 })).toBe(28);
    expect(convertFromPen(100, "USD", { USD: -5 })).toBe(27);
    expect(convertFromPen(100, "CLP")).toBe(25500);
  });
});

describe("payments/display", () => {
  it("returns human-readable labels for online, courtesy, and legacy methods", () => {
    expect(getPaymentMethodDisplayLabel("culqi")).toBe("Culqi (Tarjeta / Yape)");
    expect(getPaymentMethodDisplayLabel("  PAYPAL ")).toBe("PayPal");
    expect(getPaymentMethodDisplayLabel("mercadopago")).toBe("Mercado Pago");
    expect(getPaymentMethodDisplayLabel("pagoefectivo")).toBe("PagoEfectivo (CIP)");
    expect(getPaymentMethodDisplayLabel("stripe")).toBe("Stripe");
    expect(getPaymentMethodDisplayLabel("courtesy")).toBe("Cortesía 100% Cupón");
    expect(getPaymentMethodDisplayLabel("yape")).toBe("Yape");
    expect(getPaymentMethodDisplayLabel("plin")).toBe("Plin");
    expect(getPaymentMethodDisplayLabel("bank_transfer")).toBe(
      "Transferencia Bancaria",
    );
    expect(getPaymentMethodDisplayLabel("custom_gw")).toBe("CUSTOM_GW");
    expect(getPaymentMethodDisplayLabel(null)).toBe("Pago Online");
  });

  it("distinguishes online gateways from manual and courtesy methods", () => {
    expect(isOnlinePaymentMethod("culqi")).toBe(true);
    expect(isOnlinePaymentMethod("PAYPAL")).toBe(true);
    expect(isOnlinePaymentMethod("mercadopago")).toBe(true);
    expect(isOnlinePaymentMethod("pagoefectivo")).toBe(true);
    expect(isOnlinePaymentMethod("stripe")).toBe(true);

    expect(isOnlinePaymentMethod("courtesy")).toBe(false);
    expect(isOnlinePaymentMethod("yape")).toBe(false);
    expect(isOnlinePaymentMethod("plin")).toBe(false);
    expect(isOnlinePaymentMethod("bank_transfer")).toBe(false);
    expect(isOnlinePaymentMethod(undefined)).toBe(false);
  });
});
