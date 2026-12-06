import { getBillingProviderStatus, resolveBillingCaller } from "@/features/billing/auth";
import { getUserBillingSnapshot, listAllBillingOrders } from "@/features/billing/store";
import type { AdminBillingOrdersResponse, BillingOverviewResponse } from "@/features/billing/model";

export async function GET(request: Request) {
  const { caller, error } = await resolveBillingCaller(request);
  if (error || !caller) return error!;

  const url = new URL(request.url);
  const scope = url.searchParams.get("scope");

  if (scope === "admin") {
    if (caller.supabaseAdmin && !caller.isAdmin) {
      return Response.json(
        { detail: "Chỉ quản trị viên mới có quyền xem toàn bộ đơn thanh toán." },
        { status: 403 },
      );
    }
    const orders = await listAllBillingOrders();
    let paidOrders = 0;
    let pendingOrders = 0;
    let revenueVnd = 0;
    let revenueUsdCents = 0;
    let creditsGranted = 0;
    for (const o of orders) {
      if (o.status === "paid") {
        paidOrders += 1;
        creditsGranted += o.creditsToGrant;
        if (o.currency === "VND") revenueVnd += o.amount;
        else revenueUsdCents += o.amount;
      } else if (o.status === "pending") {
        pendingOrders += 1;
      }
    }
    const payload: AdminBillingOrdersResponse = {
      orders,
      summary: {
        totalOrders: orders.length,
        paidOrders,
        pendingOrders,
        revenueVnd,
        revenueUsdCents,
        creditsGranted,
      },
    };
    return Response.json(payload, { headers: { "cache-control": "no-store" } });
  }

  const snapshot = await getUserBillingSnapshot(caller.userId, {
    supabaseAdmin: caller.supabaseAdmin,
  });
  const payload: BillingOverviewResponse = {
    account: snapshot.account,
    providers: getBillingProviderStatus(),
    orders: snapshot.orders,
    ledger: snapshot.ledger,
  };
  return Response.json(payload, { headers: { "cache-control": "no-store" } });
}
