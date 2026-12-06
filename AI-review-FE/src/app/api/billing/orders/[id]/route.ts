import { isSandboxSimulatorEnabled, resolveBillingCaller } from "@/features/billing/auth";
import { fetchPayosOrderStatus } from "@/features/billing/providers/payos";
import { fetchPolarCheckoutStatus } from "@/features/billing/providers/polar";
import {
  findOrderById,
  fulfillOrderIdempotent,
  getUserBillingSnapshot,
  markOrderStatus,
} from "@/features/billing/store";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(request: Request, context: RouteContext) {
  const { caller, error } = await resolveBillingCaller(request);
  if (error || !caller) return error!;
  const { id } = await context.params;
  const order = await findOrderById(id);
  if (!order) {
    return Response.json({ detail: "Không tìm thấy đơn thanh toán." }, { status: 404 });
  }
  if (!caller.isAdmin && order.userId !== caller.userId) {
    return Response.json({ detail: "Không có quyền xem đơn thanh toán này." }, { status: 403 });
  }
  return Response.json({ order }, { headers: { "cache-control": "no-store" } });
}

export async function POST(request: Request, context: RouteContext) {
  const { caller, error } = await resolveBillingCaller(request);
  if (error || !caller) return error!;
  const { id } = await context.params;

  const order = await findOrderById(id);
  if (!order) {
    return Response.json({ detail: "Không tìm thấy đơn thanh toán." }, { status: 404 });
  }
  if (!caller.isAdmin && order.userId !== caller.userId) {
    return Response.json({ detail: "Không có quyền thao tác trên đơn thanh toán này." }, { status: 403 });
  }

  const body = (await request.json().catch(() => ({}))) as { action?: string };
  const action = typeof body.action === "string" ? body.action.trim() : "verify";

  if (action === "cancel" || action === "simulate_cancel") {
    if (order.status === "paid") {
      return Response.json({ order, detail: "Đơn hàng đã thanh toán." });
    }
    const updated = await markOrderStatus(order.id, "cancelled");
    return Response.json({ order: updated ?? order });
  }

  if (action === "simulate_fail") {
    if (!isSandboxSimulatorEnabled()) {
      return Response.json({ detail: "Chế độ mô phỏng Sandbox đang tắt." }, { status: 403 });
    }
    const updated = await markOrderStatus(order.id, "failed");
    return Response.json({ order: updated ?? order });
  }

  if (action === "simulate_paid") {
    if (!isSandboxSimulatorEnabled()) {
      return Response.json(
        { detail: "Chế độ mô phỏng Sandbox đang tắt (BILLING_SANDBOX_MODE=false)." },
        { status: 403 },
      );
    }
    if (order.mode === "live_api") {
      return Response.json(
        { detail: "Không thể giả lập thanh toán cho đơn ở chế độ Live." },
        { status: 403 },
      );
    }
    const fulfilled = await fulfillOrderIdempotent(order.id, {
      providerRef: order.providerRef || `${order.provider}_sbx_paid_${order.orderCode}`,
      supabaseAdmin: caller.supabaseAdmin,
    });
    if (!fulfilled) {
      return Response.json({ detail: "Không tìm thấy đơn để xác nhận." }, { status: 404 });
    }
    return Response.json({
      order: fulfilled.order,
      account: fulfilled.account,
      alreadyPaid: fulfilled.alreadyPaid,
      ledgerEntry: fulfilled.ledgerEntry,
    });
  }

  // action === "verify": chủ động kiểm tra trạng thái thật từ PayOS / Polar API (hữu ích trên localhost không có webhook tunnel)
  if (order.status === "paid") {
    const snap = await getUserBillingSnapshot(order.userId, { supabaseAdmin: caller.supabaseAdmin });
    return Response.json({ order, account: snap.account, alreadyPaid: true });
  }

  if (order.provider === "payos" && order.mode !== "sandbox_sim") {
    const remote = await fetchPayosOrderStatus(order.orderCode);
    if (remote.status === "PAID") {
      const fulfilled = await fulfillOrderIdempotent(order.id, {
        supabaseAdmin: caller.supabaseAdmin,
      });
      if (fulfilled) {
        return Response.json({
          order: fulfilled.order,
          account: fulfilled.account,
          alreadyPaid: fulfilled.alreadyPaid,
        });
      }
    } else if (remote.status === "CANCELLED") {
      const updated = await markOrderStatus(order.id, "cancelled");
      return Response.json({ order: updated ?? order });
    } else if (remote.status === "EXPIRED") {
      const updated = await markOrderStatus(order.id, "expired");
      return Response.json({ order: updated ?? order });
    }
  } else if (order.provider === "polar" && order.mode !== "sandbox_sim") {
    const remote = await fetchPolarCheckoutStatus(order.providerRef);
    if (remote.status === "SUCCEEDED") {
      const fulfilled = await fulfillOrderIdempotent(order.id, {
        supabaseAdmin: caller.supabaseAdmin,
      });
      if (fulfilled) {
        return Response.json({
          order: fulfilled.order,
          account: fulfilled.account,
          alreadyPaid: fulfilled.alreadyPaid,
        });
      }
    } else if (remote.status === "EXPIRED") {
      const updated = await markOrderStatus(order.id, "expired");
      return Response.json({ order: updated ?? order });
    } else if (remote.status === "FAILED") {
      const updated = await markOrderStatus(order.id, "failed");
      return Response.json({ order: updated ?? order });
    }
  }

  const snap = await getUserBillingSnapshot(order.userId, { supabaseAdmin: caller.supabaseAdmin });
  return Response.json({ order, account: snap.account, alreadyPaid: false });
}
