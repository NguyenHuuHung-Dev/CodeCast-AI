import { getSupabaseAdminClient } from "@/features/billing/auth";
import { readPolarConfig, verifyPolarWebhookSignature } from "@/features/billing/providers/polar";
import {
  findOrderById,
  findOrderByProviderRef,
  fulfillOrderIdempotent,
  markOrderStatus,
} from "@/features/billing/store";

export async function POST(request: Request) {
  const rawBody = await request.text();
  const config = readPolarConfig();
  const check = verifyPolarWebhookSignature(
    rawBody,
    {
      webhookId: request.headers.get("webhook-id"),
      webhookTimestamp: request.headers.get("webhook-timestamp"),
      webhookSignature: request.headers.get("webhook-signature"),
    },
    config.webhookSecret,
  );
  if (!check.valid) {
    return Response.json({ received: false, detail: check.reason || "Chữ ký không hợp lệ." }, { status: 400 });
  }

  let event: { type?: string; data?: Record<string, unknown> };
  try {
    event = JSON.parse(rawBody) as { type?: string; data?: Record<string, unknown> };
  } catch {
    return Response.json({ received: false, detail: "JSON webhook Polar không hợp lệ." }, { status: 400 });
  }

  const eventType = String(event.type ?? "");
  const data = (event.data ?? {}) as Record<string, unknown>;
  const metadata = (data.metadata ?? {}) as Record<string, unknown>;
  const orderIdFromMeta = typeof metadata.order_id === "string" ? metadata.order_id.trim() : "";
  const checkoutId =
    (typeof data.checkout_id === "string" && data.checkout_id.trim()) ||
    (typeof data.id === "string" && data.id.trim()) ||
    "";

  const order =
    (orderIdFromMeta ? await findOrderById(orderIdFromMeta) : null) ??
    (checkoutId ? await findOrderByProviderRef("polar", checkoutId) : null);

  if (!order) {
    return Response.json({ received: true, ignored: true });
  }

  const paidEvents = new Set(["order.paid", "order.created", "checkout.updated"]);
  const checkoutStatus = typeof data.status === "string" ? data.status.toLowerCase() : "";
  const isPaid =
    eventType === "order.paid" ||
    (eventType === "order.created" && (data.paid === true || checkoutStatus === "paid")) ||
    (eventType === "checkout.updated" && (checkoutStatus === "succeeded" || checkoutStatus === "confirmed"));

  if (paidEvents.has(eventType) && isPaid) {
    const fulfilled = await fulfillOrderIdempotent(order.id, {
      providerRef: checkoutId || order.providerRef,
      supabaseAdmin: getSupabaseAdminClient(),
    });
    return Response.json({
      received: true,
      orderId: order.id,
      alreadyPaid: fulfilled?.alreadyPaid ?? false,
    });
  }

  if (eventType === "checkout.updated" && (checkoutStatus === "expired" || checkoutStatus === "failed")) {
    await markOrderStatus(order.id, checkoutStatus === "expired" ? "expired" : "failed");
  }

  return Response.json({ received: true, ignored: true });
}
