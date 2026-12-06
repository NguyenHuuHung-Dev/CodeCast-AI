import crypto from "node:crypto";
import { resolveBillingCaller } from "@/features/billing/auth";
import {
  calculateCustomTokenPricing,
  findBillingPlan,
  findCreditPack,
  totalPackCredits,
  type BillingCurrency,
  type BillingKind,
  type BillingProvider,
} from "@/features/billing/catalog";
import { generatePayosOrderCode, type BillingOrder } from "@/features/billing/model";
import { createPayosCheckout } from "@/features/billing/providers/payos";
import { createPolarCheckout } from "@/features/billing/providers/polar";
import { saveNewOrder } from "@/features/billing/store";

export async function POST(request: Request) {
  const { caller, error } = await resolveBillingCaller(request);
  if (error || !caller) return error!;

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return Response.json({ detail: "Dữ liệu yêu cầu thanh toán không hợp lệ." }, { status: 400 });
  }

  const kind = body.kind === "plan_upgrade" || body.kind === "credit_pack" ? (body.kind as BillingKind) : null;
  const provider =
    body.provider === "payos" || body.provider === "polar" ? (body.provider as BillingProvider) : null;
  const itemId = typeof body.itemId === "string" ? body.itemId.trim() : "";

  if (!kind || !provider || !itemId) {
    return Response.json(
      { detail: "Thiếu loại giao dịch (kind), gói (itemId) hoặc cổng thanh toán (provider)." },
      { status: 400 },
    );
  }

  let itemName = "";
  let amount = 0;
  const currency: BillingCurrency = provider === "payos" ? "VND" : "USD";
  let creditsToGrant = 0;

  if (kind === "plan_upgrade") {
    const plan = findBillingPlan(itemId);
    if (!plan || !plan.active || plan.priceVnd <= 0) {
      return Response.json({ detail: "Gói đăng ký không hợp lệ hoặc là gói miễn phí." }, { status: 400 });
    }
    itemName = `Gói ${plan.name}`;
    amount = provider === "payos" ? plan.priceVnd : plan.priceUsdCents;
    creditsToGrant = plan.monthlyCredits;
  } else if (itemId === "custom") {
    const pricing = calculateCustomTokenPricing(Number(body.customTokens));
    if (!pricing) {
      return Response.json(
        { detail: "Số lượng token cần mua phải từ 100 đến 100.000." },
        { status: 400 },
      );
    }
    itemName = `Mua lẻ ${pricing.tokens.toLocaleString("vi-VN")} token`;
    amount = provider === "payos" ? pricing.priceVnd : pricing.priceUsdCents;
    creditsToGrant = pricing.tokens;
  } else {
    const pack = findCreditPack(itemId);
    if (!pack) {
      return Response.json({ detail: "Gói credit không tồn tại." }, { status: 400 });
    }
    itemName = pack.name;
    amount = provider === "payos" ? pack.priceVnd : pack.priceUsdCents;
    creditsToGrant = totalPackCredits(pack);
  }

  const origin = new URL(request.url).origin;
  const orderId = crypto.randomUUID();
  const orderCode = generatePayosOrderCode();
  const returnUrl = `${origin}/billing/checkout?orderId=${encodeURIComponent(orderId)}&result=success`;
  const cancelUrl = `${origin}/billing/checkout?orderId=${encodeURIComponent(orderId)}&result=cancel`;

  try {
    const now = new Date().toISOString();
    let order: BillingOrder;

    if (provider === "payos") {
      const created = await createPayosCheckout({
        orderCode,
        amount,
        description: `CC ${orderCode % 1000000} ${itemId}`,
        returnUrl,
        cancelUrl,
        buyerName: caller.userName,
        buyerEmail: caller.userEmail,
        itemName,
      });
      order = {
        id: orderId,
        orderCode,
        userId: caller.userId,
        userName: caller.userName,
        userEmail: caller.userEmail,
        provider: "payos",
        mode: created.mode,
        providerRef: created.providerRef,
        kind,
        itemId,
        itemName,
        amount,
        currency,
        creditsToGrant,
        status: "pending",
        checkoutUrl: created.checkoutUrl,
        qrCode: created.qrCode,
        bankInfo: created.bankInfo,
        createdAt: now,
        updatedAt: now,
        paidAt: null,
      };
    } else {
      const created = await createPolarCheckout({
        orderId,
        orderCode,
        userId: caller.userId,
        kind,
        itemId,
        itemName,
        amountUsdCents: amount,
        successUrl: returnUrl,
        customerEmail: caller.userEmail,
        customerName: caller.userName,
      });
      order = {
        id: orderId,
        orderCode,
        userId: caller.userId,
        userName: caller.userName,
        userEmail: caller.userEmail,
        provider: "polar",
        mode: created.mode,
        providerRef: created.providerRef,
        kind,
        itemId,
        itemName,
        amount,
        currency,
        creditsToGrant,
        status: "pending",
        checkoutUrl: created.checkoutUrl,
        qrCode: "",
        createdAt: now,
        updatedAt: now,
        paidAt: null,
      };
    }

    await saveNewOrder(order);
    return Response.json({ order }, { status: 201 });
  } catch (err) {
    return Response.json(
      { detail: err instanceof Error ? err.message : "Không khởi tạo được phiên thanh toán." },
      { status: 502 },
    );
  }
}
