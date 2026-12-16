import { NextRequest, NextResponse } from "next/server";
import {
  ACTIVE_PUBLIC_CURRENCIES,
  DEFAULT_CURRENCY,
  normalizeCurrency,
} from "@/lib/payments/currencies";
import { listAvailablePublicPaymentProviders } from "@/lib/payments/registry";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const requestedCurrency = normalizeCurrency(
      request.nextUrl.searchParams.get("currency"),
      DEFAULT_CURRENCY,
    );
    const providers = await listAvailablePublicPaymentProviders(requestedCurrency);

    return NextResponse.json({
      defaultCurrency: DEFAULT_CURRENCY,
      currency: requestedCurrency,
      enabledCurrencies: ACTIVE_PUBLIC_CURRENCIES,
      providers,
    });
  } catch (err: any) {
    console.error("[api/payments/providers GET] Error:", err);
    return NextResponse.json(
      { error: "No se pudieron obtener las pasarelas de pago disponibles." },
      { status: 500 },
    );
  }
}
