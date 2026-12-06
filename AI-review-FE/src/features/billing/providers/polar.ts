import crypto from "node:crypto";
import type { CheckoutExecutionMode } from "../catalog";

export type PolarConfig = {
  accessToken: string;
  webhookSecret: string;
  env: "sandbox" | "production";
  baseUrl: string;
  productMap: Record<string, string>;
  configured: boolean;
};

export type PolarCreateInput = {
  orderId: string;
  orderCode: number;
  userId: string;
  kind: string;
  itemId: string;
  itemName: string;
  amountUsdCents: number;
  successUrl: string;
  customerEmail?: string;
  customerName?: string;
};

export type PolarCreateResult = {
  mode: CheckoutExecutionMode;
  providerRef: string;
  checkoutUrl: string;
};

function parseProductMap(): Record<string, string> {
  const map: Record<string, string> = {};
  const jsonRaw = process.env.POLAR_PRODUCT_MAP_JSON?.trim();
  if (jsonRaw) {
    try {
      const parsed = JSON.parse(jsonRaw) as Record<string, unknown>;
      for (const [k, v] of Object.entries(parsed)) {
        if (typeof v === "string" && v.trim()) map[k] = v.trim();
      }
    } catch {
      // Bỏ qua JSON không hợp lệ, dùng biến lẻ bên dưới
    }
  }
  const envPairs: Array<[string, string | undefined]> = [
    ["creator", process.env.POLAR_PRODUCT_CREATOR],
    ["pro", process.env.POLAR_PRODUCT_PRO],
    ["pack-starter", process.env.POLAR_PRODUCT_PACK_STARTER],
    ["pack-growth", process.env.POLAR_PRODUCT_PACK_GROWTH],
    ["pack-studio", process.env.POLAR_PRODUCT_PACK_STUDIO],
  ];
  for (const [id, val] of envPairs) {
    if (val?.trim()) map[id] = val.trim();
  }
  return map;
}

export function readPolarConfig(): PolarConfig {
  const accessToken = process.env.POLAR_ACCESS_TOKEN?.trim() ?? "";
  const webhookSecret = process.env.POLAR_WEBHOOK_SECRET?.trim() ?? "";
  const env: "sandbox" | "production" =
    process.env.POLAR_ENV?.trim().toLowerCase() === "production" ? "production" : "sandbox";
  const baseUrl =
    env === "production" ? "https://api.polar.sh/v1" : "https://sandbox-api.polar.sh/v1";
  const productMap = parseProductMap();
  return {
    accessToken,
    webhookSecret,
    env,
    baseUrl,
    productMap,
    configured: Boolean(accessToken),
  };
}

function decodeStandardWebhookKey(secret: string): Buffer {
  const trimmed = secret.trim();
  if (trimmed.startsWith("whsec_")) {
    const b64 = trimmed.slice(6);
    return Buffer.from(b64, "base64");
  }
  return Buffer.from(trimmed, "utf8");
}

export function computePolarWebhookSignature(
  webhookId: string,
  webhookTimestamp: string,
  rawBody: string,
  secret: string,
): string {
  const key = decodeStandardWebhookKey(secret);
  const signed = `${webhookId}.${webhookTimestamp}.${rawBody}`;
  return `v1,${crypto.createHmac("sha256", key).update(signed, "utf8").digest("base64")}`;
}

export function verifyPolarWebhookSignature(
  rawBody: string,
  headers: { webhookId?: string | null; webhookTimestamp?: string | null; webhookSignature?: string | null },
  secret: string,
  options?: { toleranceSeconds?: number; nowSeconds?: number },
): { valid: boolean; reason?: string } {
  if (!secret) {
    return { valid: false, reason: "Thiếu POLAR_WEBHOOK_SECRET." };
  }
  const webhookId = headers.webhookId?.trim() ?? "";
  const webhookTimestamp = headers.webhookTimestamp?.trim() ?? "";
  const webhookSignature = headers.webhookSignature?.trim() ?? "";
  if (!webhookId || !webhookTimestamp || !webhookSignature) {
    return { valid: false, reason: "Thiếu header Standard Webhooks (webhook-id/timestamp/signature)." };
  }
  const ts = Number(webhookTimestamp);
  const nowSec = options?.nowSeconds ?? Math.floor(Date.now() / 1000);
  const tolerance = options?.toleranceSeconds ?? 300;
  if (!Number.isFinite(ts) || Math.abs(nowSec - ts) > tolerance) {
    return { valid: false, reason: "Timestamp webhook Polar vượt quá giới hạn chống replay." };
  }

  const expected = computePolarWebhookSignature(webhookId, webhookTimestamp, rawBody, secret);
  const expectedBuf = Buffer.from(expected, "utf8");
  const candidates = webhookSignature.split(/\s+/).filter(Boolean);
  for (const token of candidates) {
    const candBuf = Buffer.from(token, "utf8");
    if (candBuf.length === expectedBuf.length && crypto.timingSafeEqual(candBuf, expectedBuf)) {
      return { valid: true };
    }
  }
  return { valid: false, reason: "Chữ ký Standard Webhooks của Polar không khớp." };
}

export async function createPolarCheckout(
  input: PolarCreateInput,
  config: PolarConfig = readPolarConfig(),
): Promise<PolarCreateResult> {
  const productId = config.productMap[input.itemId];
  if (!config.configured || !productId) {
    // Chế độ Polar Sandbox Simulator khi chưa gắn POLAR_ACCESS_TOKEN / product_id thật
    return {
      mode: "sandbox_sim",
      providerRef: `polar_sbx_${input.orderCode}`,
      checkoutUrl: "",
    };
  }

  const response = await fetch(`${config.baseUrl}/checkouts/`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      Authorization: `Bearer ${config.accessToken}`,
    },
    body: JSON.stringify({
      products: [productId],
      success_url: input.successUrl,
      customer_email: input.customerEmail || undefined,
      customer_name: input.customerName || undefined,
      metadata: {
        order_id: input.orderId,
        order_code: String(input.orderCode),
        user_id: input.userId,
        kind: input.kind,
        item_id: input.itemId,
      },
    }),
  });

  const payload = (await response.json().catch(() => ({}))) as {
    id?: string;
    url?: string;
    detail?: unknown;
  };
  if (!response.ok || !payload.id || !payload.url) {
    throw new Error(
      typeof payload.detail === "string"
        ? payload.detail
        : `Polar Sandbox trả lỗi HTTP ${response.status}.`,
    );
  }

  return {
    mode: config.env === "production" ? "live_api" : "sandbox_api",
    providerRef: payload.id,
    checkoutUrl: payload.url,
  };
}

export async function fetchPolarCheckoutStatus(
  checkoutId: string,
  config: PolarConfig = readPolarConfig(),
): Promise<{ status: "SUCCEEDED" | "OPEN" | "EXPIRED" | "FAILED" | "UNKNOWN"; raw?: unknown }> {
  if (!config.configured || !checkoutId || checkoutId.startsWith("polar_sbx_")) {
    return { status: "UNKNOWN" };
  }
  const response = await fetch(`${config.baseUrl}/checkouts/${encodeURIComponent(checkoutId)}`, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${config.accessToken}`,
    },
    cache: "no-store",
  });
  const payload = (await response.json().catch(() => ({}))) as { status?: string };
  if (!response.ok || !payload.status) {
    return { status: "UNKNOWN", raw: payload };
  }
  const lower = payload.status.toLowerCase();
  if (lower === "succeeded" || lower === "confirmed") return { status: "SUCCEEDED", raw: payload };
  if (lower === "open") return { status: "OPEN", raw: payload };
  if (lower === "expired") return { status: "EXPIRED", raw: payload };
  if (lower === "failed") return { status: "FAILED", raw: payload };
  return { status: "UNKNOWN", raw: payload };
}
