import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  openCulqiTokenCheckout,
  runCulqi3DSChallenge,
} from "@/lib/payments/culqi-browser";

interface ListenerEntry {
  type: string;
  fn: (ev: any) => void;
}

function installMockBrowserDom() {
  const listeners: ListenerEntry[] = [];
  const headScripts: any[] = [];

  const mockDocument = {
    querySelector: vi.fn((selector: string) => {
      if (selector.startsWith('script[src="')) {
        const src = selector.slice('script[src="'.length, -2);
        return headScripts.find((s) => s.src === src) || null;
      }
      return null;
    }),
    createElement: vi.fn(() => {
      const el: any = {
        src: "",
        async: false,
        dataset: { loaded: "1" },
        addEventListener: vi.fn((ev: string, cb: () => void) => {
          if (ev === "load") {
            queueMicrotask(cb);
          }
        }),
      };
      return el;
    }),
    head: {
      appendChild: vi.fn((el: any) => {
        headScripts.push(el);
        return el;
      }),
    },
  };

  const mockWindow: any = {
    location: { origin: "https://apolena.shop", href: "https://apolena.shop/checkout" },
    setInterval: vi.fn(() => 1),
    clearInterval: vi.fn(),
    setTimeout: vi.fn(() => 2),
    clearTimeout: vi.fn(),
    addEventListener: vi.fn((type: string, fn: (ev: any) => void) => {
      listeners.push({ type, fn });
    }),
    removeEventListener: vi.fn((type: string, fn: (ev: any) => void) => {
      const idx = listeners.findIndex((l) => l.type === type && l.fn === fn);
      if (idx !== -1) listeners.splice(idx, 1);
    }),
    dispatchMessage: (event: { origin: string; data: any }) => {
      for (const l of [...listeners]) {
        if (l.type === "message") l.fn(event);
      }
    },
  };

  vi.stubGlobal("window", mockWindow);
  vi.stubGlobal("document", mockDocument);

  return { mockWindow, mockDocument, headScripts };
}

describe("payments/culqi-browser (Checkout v4 + 3DS client flow)", () => {
  let mockWindow: any;

  beforeEach(() => {
    ({ mockWindow } = installMockBrowserDom());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("clears stale window.Culqi state, enforces Yape S/ 2,000 PEN rule, and resolves tokenized card", async () => {
    const optionsSpy = vi.fn();
    const settingsSpy = vi.fn();
    const closeSpy = vi.fn();
    let capturedOpen!: () => void;

    mockWindow.Culqi = {
      token: { id: "tkn_stale_old", email: "old@example.com" },
      error: { user_message: "stale error" },
      order: { id: "ord_stale" },
      settings: settingsSpy,
      options: optionsSpy,
      close: closeSpy,
      open: vi.fn(() => {
        capturedOpen();
      }),
    };
    mockWindow.Culqi3DS = {
      generateDevice: vi.fn(async () => "fp-unit-123"),
      reset: vi.fn(),
    };

    // 1. Over S/ 2,000 PEN -> yape must be disabled in paymentMethods; stale token cleared before open
    capturedOpen = () => {
      expect(mockWindow.Culqi.token).toBeNull();
      expect(mockWindow.Culqi.error).toBeNull();
      expect(mockWindow.Culqi.order).toBeNull();
      mockWindow.Culqi.token = { id: "tkn_fresh_001", email: "ana@example.com" };
      mockWindow.culqi();
    };

    const outcome = await openCulqiTokenCheckout({
      publicKey: `${"pk_test_"}browser`,
      amountMinor: 200_001,
      currency: "PEN",
      email: "ana@example.com",
      enableCard: true,
      enableYape: true,
      enableInstallments: true,
    });

    expect(outcome).toEqual({
      status: "tokenized",
      tokenId: "tkn_fresh_001",
      email: "ana@example.com",
      deviceFingerprintId: "fp-unit-123",
    });
    expect(closeSpy).toHaveBeenCalledTimes(1);
    expect(optionsSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        installments: true,
        paymentMethods: expect.objectContaining({
          tarjeta: true,
          yape: false,
        }),
      }),
    );

    // 2. At S/ 2,000 PEN -> yape enabled; Culqi error resolves status: "error"
    capturedOpen = () => {
      mockWindow.Culqi.error = { user_message: "Tarjeta inválida" };
      mockWindow.culqi();
    };

    const errOutcome = await openCulqiTokenCheckout({
      publicKey: `${"pk_test_"}browser`,
      amountMinor: 200_000,
      currency: "PEN",
      email: "ana@example.com",
      enableCard: true,
      enableYape: true,
    });

    expect(errOutcome.status).toBe("error");
    if (errOutcome.status === "error") {
      expect(errOutcome.message).toBe("Tarjeta inválida");
    }
    expect(optionsSpy).toHaveBeenLastCalledWith(
      expect.objectContaining({
        paymentMethods: expect.objectContaining({ yape: true }),
      }),
    );

    // 3. USD currency -> yape disabled
    capturedOpen = () => {
      mockWindow.culqi(); // closed with no token/error -> cancelled
    };
    const usdOutcome = await openCulqiTokenCheckout({
      publicKey: `${"pk_test_"}browser`,
      amountMinor: 5000,
      currency: "USD",
      email: "ana@example.com",
      enableCard: true,
      enableYape: true,
    });
    expect(usdOutcome.status).toBe("cancelled");
    expect(optionsSpy).toHaveBeenLastCalledWith(
      expect.objectContaining({
        paymentMethods: expect.objectContaining({ yape: false }),
      }),
    );
  });

  it("validates 3DS message origin (ignores untrusted origins) and resolves parameters3DS cleanly", async () => {
    const resetSpy = vi.fn();
    mockWindow.Culqi3DS = {
      reset: resetSpy,
      initAuthentication: vi.fn(async () => {
        // 1. Untrusted origin message must be ignored
        mockWindow.dispatchMessage({
          origin: "https://evil.example",
          data: {
            parameters3DS: { eci: "99", xid: "fake", cavv: "fake", protocolVersion: "2.1.0" },
          },
        });
        // 2. Trusted Culqi 3DS origin resolves
        mockWindow.dispatchMessage({
          origin: "https://3ds.culqi.com",
          data: {
            parameters3DS: {
              eci: "05",
              xid: "xid-real",
              cavv: "cavv-real",
              protocolVersion: "2.2.0",
              directoryServerTransactionId: "ds-tx-99",
            },
          },
        });
      }),
    };

    const res = await runCulqi3DSChallenge({
      publicKey: `${"pk_test_"}browser`,
      tokenId: "tkn_3ds_001",
      email: "ana@example.com",
      amountMinor: 16500,
      currency: "PEN",
    });

    expect(res).toEqual({
      eci: "05",
      xid: "xid-real",
      cavv: "cavv-real",
      protocolVersion: "2.2.0",
      directoryServerTransactionId: "ds-tx-99",
    });
    expect(resetSpy).toHaveBeenCalledTimes(1);
  });

  it("rejects 3DS challenge when bank returns error and calls reset()", async () => {
    const resetSpy = vi.fn();
    mockWindow.Culqi3DS = {
      reset: resetSpy,
      initAuthentication: vi.fn(async () => {
        mockWindow.dispatchMessage({
          origin: "https://3ds.culqi.com",
          data: { error: "Autenticación rechazada por el emisor" },
        });
      }),
    };

    await expect(
      runCulqi3DSChallenge({
        publicKey: `${"pk_test_"}browser`,
        tokenId: "tkn_3ds_fail",
        email: "ana@example.com",
        amountMinor: 16500,
        currency: "PEN",
      }),
    ).rejects.toThrow("Autenticación rechazada por el emisor");
    expect(resetSpy).toHaveBeenCalledTimes(1);
  });
});
