import { NextResponse } from "next/server";
import { z } from "zod";
import { getSessionUser } from "@/lib/auth";
import { sendMetaEvent } from "@/lib/meta-capi";

const bridgeEventSchema = z.object({
  // Purchase, CompleteRegistration y Lead se disparan exclusivamente desde sus Route Handlers autoritativos
  eventName: z.enum([
    "PageView",
    "ViewContent",
    "CustomizeProduct",
    "InitiateCheckout",
  ]),
  eventId: z.string().min(4).max(120),
  eventSourceUrl: z.string().url().max(2048).optional(),
  customData: z
    .object({
      currency: z.string().max(10).optional(),
      value: z.number().nonnegative().optional(),
      content_name: z.string().max(200).optional(),
      content_category: z.string().max(120).optional(),
      content_type: z.enum(["product", "product_group"]).optional(),
      content_ids: z.array(z.string().max(120)).max(20).optional(),
      num_items: z.number().int().positive().max(100).optional(),
    })
    .optional(),
});

export async function POST(request: Request) {
  try {
    const raw = await request.json().catch(() => null);
    const parsed = bridgeEventSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, error: "Payload de evento inválido." },
        { status: 400 },
      );
    }

    const { eventName, eventId, eventSourceUrl, customData } = parsed.data;
    const sessionUser = await getSessionUser(request).catch(() => null);

    const result = await sendMetaEvent({
      eventName,
      eventId,
      eventSourceUrl,
      request,
      userData: sessionUser
        ? {
            email: sessionUser.email,
            phone: sessionUser.phone,
            fullName: sessionUser.name,
            externalId: sessionUser.id,
            country: "pe",
          }
        : { country: "pe" },
      customData,
    });

    return NextResponse.json({ ok: true, sent: result.sent });
  } catch {
    return NextResponse.json({ ok: false }, { status: 200 });
  }
}
