import { describe, expect, it } from "vitest";
import { shouldRedirectToOAuthCallback } from "@/lib/auth-redirect-guard";
import { getPaymentFailureGuidance } from "@/lib/payments/failure-guidance";
import {
  getCheckoutPhaseLabel,
  isCheckoutPhaseBlocking,
  type CheckoutPaymentPhase,
} from "@/lib/payments/checkout-flow-state";

describe("auth-redirect-guard (shouldRedirectToOAuthCallback)", () => {
  it("NEVER hijacks /checkout/failed or /checkout routes carrying ?code= from payment gateways", () => {
    expect(
      shouldRedirectToOAuthCallback(
        "/checkout/failed",
        "?provider=culqi&reason=Error&code=invalid_transaction",
        "",
      ),
    ).toBe(false);

    expect(
      shouldRedirectToOAuthCallback(
        "/checkout",
        "?retry=1&code=3ds_cancelled",
        "",
      ),
    ).toBe(false);

    expect(
      shouldRedirectToOAuthCallback(
        "/checkout/success",
        "?order=ORD-2026-0005&code=ok",
        "",
      ),
    ).toBe(false);
  });

  it("ignores ?code= when provider= is present on any path, and ignores /auth/callback itself", () => {
    expect(
      shouldRedirectToOAuthCallback(
        "/orders",
        "?provider=culqi&code=payment_declined",
        "",
      ),
    ).toBe(false);

    expect(
      shouldRedirectToOAuthCallback("/auth/callback", "?code=pkce_123", ""),
    ).toBe(false);
  });

  it("redirects real Google/Supabase OAuth returns (?code= or #access_token=) to /auth/callback", () => {
    expect(
      shouldRedirectToOAuthCallback("/", "?code=oauth_pkce_token_abc", ""),
    ).toBe(true);

    expect(
      shouldRedirectToOAuthCallback(
        "/products/cuadros-personalizados",
        "",
        "#access_token=eyJhbGciOi&token_type=bearer",
      ),
    ).toBe(true);

    expect(shouldRedirectToOAuthCallback("/", "", "")).toBe(false);
  });
});

describe("payments/failure-guidance (getPaymentFailureGuidance)", () => {
  it("returns tailored guidance for every major card/bank decline code", () => {
    expect(getPaymentFailureGuidance("insufficient_funds").tips[0]).toContain(
      "saldo disponible",
    );
    expect(getPaymentFailureGuidance("incorrect_cvv").tips[0]).toContain(
      "código de seguridad",
    );
    expect(getPaymentFailureGuidance("expired_card").tips[0]).toContain(
      "vencimiento",
    );
    expect(
      getPaymentFailureGuidance("operation_not_permitted").tips[0],
    ).toContain("Compras por internet");
    expect(getPaymentFailureGuidance("restricted_card").tips[0]).toContain(
      "Compras por internet",
    );
    expect(getPaymentFailureGuidance("limit_exceeded").tips[0]).toContain(
      "límite diario",
    );
    expect(getPaymentFailureGuidance("3ds_cancelled").tips[0]).toContain(
      "clave SMS",
    );
    expect(getPaymentFailureGuidance("issuer_not_available").tips[0]).toContain(
      "corte momentáneo",
    );
  });

  it("returns a concise, helpful fallback for generic or unknown bank codes", () => {
    const generic = getPaymentFailureGuidance("invalid_transaction");
    expect(generic.title).toBe("Qué puedes probar ahora");
    expect(generic.tips.length).toBe(2);
    expect(generic.tips.join(" ")).toContain("Yape");

    const empty = getPaymentFailureGuidance(null);
    expect(empty.tips.length).toBeGreaterThan(0);
  });
});

describe("payments/checkout-flow-state (blocking overlay & Culqi/3DS safety)", () => {
  it("blocks the checkout UI during critical server phases so user cannot click Header/cart or close tab", () => {
    const blockingPhases: CheckoutPaymentPhase[] = [
      "validating_quote",
      "charging_card",
      "confirming_3ds",
      "creating_courtesy",
    ];
    for (const phase of blockingPhases) {
      expect(isCheckoutPhaseBlocking(phase)).toBe(true);
      expect(getCheckoutPhaseLabel(phase)).toBeTruthy();
    }
  });

  it("NEVER blocks the UI while Culqi Checkout v4 or bank 3D Secure modal is open, nor when idle", () => {
    expect(isCheckoutPhaseBlocking("idle")).toBe(false);
    expect(getCheckoutPhaseLabel("idle")).toBeNull();

    expect(isCheckoutPhaseBlocking("culqi_modal_open")).toBe(false);
    expect(getCheckoutPhaseLabel("culqi_modal_open")).toContain("Culqi");

    expect(isCheckoutPhaseBlocking("culqi_3ds_open")).toBe(false);
    expect(getCheckoutPhaseLabel("culqi_3ds_open")).toContain("3D Secure");
  });
});
