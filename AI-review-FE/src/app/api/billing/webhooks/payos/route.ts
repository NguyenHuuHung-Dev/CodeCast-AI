import { getSupabaseAdminClient } from "@/features/billing/auth";
import { readPayosConfig, verifyPayosWebhookSignature } from "@/features/billing/providers/payos";
import { findOrderByOrderCode, fulfillOrderIdempotent } from "@/features/billing/store";

export async function POST(request: Request) {
  let payload: { code?: string; desc?: string; success?: boolean; data?: Record<string, unknown>; signature?: string };
  try {
    payload = (await request.json()) as typeof payload;
  } catch {
    return Response.json({ success: false, detail: "JSON webhook PayOS không hợp lệ." }, { status: 400 });
  }

  const config = readPayosConfig();
  const check = verifyPayosWebhookSignature(payload, config.checksumKey);
  if (!check.valid || !check.data) {
    return Response.json({ success: false, detail: check.reason || "Chữ ký không hợp lệ." }, { status: 400 });
  }

  const orderCode = Number(check.data.orderCode);
  if (!Number.isSafeInteger(orderCode) || orderCode <= 0) {
    // PayOS có thể gửi webhook ping thử nghiệm với orderCode mẫu (vd 123) khi xác nhận URL webhook
    return Response.json({ success: true, ignored: true });
  }

  const order = await findOrderByOrderCode(orderCode);
  if (!order) {
    // Trả 200 cho đơn test ping của dashboard PayOS để xác thực webhook URL thành công
    return Response.json({ success: true, ignored: true, reason: "order_not_found" });
  }

  const webhookCode = String(check.data.code ?? payload.code ?? "");
  if (webhookCode === "00" || payload.success === true) {
    const paidAmount = Number(check.data.amount ?? 0);
    if (paidAmount > 0 && paidAmount < order.amount) {
      return Response.json(
        { success: false, detail: "Số tiền nhận được nhỏ hơn giá trị đơn hàng." },
        { status: 400 },
      );
    }
    const fulfilled = await fulfillOrderIdempotent(order.id, {
      providerRef: typeof check.data.paymentLinkId === "string" ? check.data.paymentLinkId : order.providerRef,
      supabaseAdmin: getSupabaseAdminClient(),
    });
    return Response.json({
      success: true,
      orderId: order.id,
      alreadyPaid: fulfilled?.alreadyPaid ?? false,
    });
  }

  return Response.json({ success: true, ignored: true });
}
