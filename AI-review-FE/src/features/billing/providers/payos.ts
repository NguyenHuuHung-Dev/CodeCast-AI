import crypto from "node:crypto";
import type { BankTransferInfo } from "../model";
import type { CheckoutExecutionMode } from "../catalog";

export type PayosConfig = {
  clientId: string;
  apiKey: string;
  checksumKey: string;
  baseUrl: string;
  configured: boolean;
};

export type PayosCreateInput = {
  orderCode: number;
  amount: number;
  description: string;
  returnUrl: string;
  cancelUrl: string;
  buyerName?: string;
  buyerEmail?: string;
  itemName: string;
};

export type PayosCreateResult = {
  mode: CheckoutExecutionMode;
  providerRef: string;
  checkoutUrl: string;
  qrCode: string;
  bankInfo: BankTransferInfo;
};

export type PayosWebhookData = {
  orderCode: number;
  amount: number;
  description?: string;
  accountNumber?: string;
  reference?: string;
  transactionDateTime?: string;
  paymentLinkId?: string;
  code?: string;
  desc?: string;
  [key: string]: unknown;
};

export function readPayosConfig(): PayosConfig {
  const clientId = process.env.PAYOS_CLIENT_ID?.trim() ?? "";
  const apiKey = process.env.PAYOS_API_KEY?.trim() ?? "";
  const checksumKey = process.env.PAYOS_CHECKSUM_KEY?.trim() ?? "";
  const baseUrl = (process.env.PAYOS_API_BASE_URL?.trim() || "https://api-merchant.payos.vn").replace(/\/+$/, "");
  return {
    clientId,
    apiKey,
    checksumKey,
    baseUrl,
    configured: Boolean(clientId && apiKey && checksumKey),
  };
}

function stringifyPayosValue(value: unknown): string {
  if (value === null || value === undefined || value === "null" || value === "undefined") {
    return "";
  }
  if (Array.isArray(value)) {
    return JSON.stringify(
      value.map(item => (item && typeof item === "object" ? sortObjectKeys(item as Record<string, unknown>) : item)),
    );
  }
  if (typeof value === "object") {
    return JSON.stringify(sortObjectKeys(value as Record<string, unknown>));
  }
  return String(value);
}

function sortObjectKeys(obj: Record<string, unknown>): Record<string, unknown> {
  const sorted: Record<string, unknown> = {};
  for (const key of Object.keys(obj).sort()) {
    sorted[key] = obj[key];
  }
  return sorted;
}

export function buildPayosSignaturePayload(data: Record<string, unknown>): string {
  return Object.keys(data)
    .sort()
    .map(key => `${key}=${stringifyPayosValue(data[key])}`)
    .join("&");
}

export function computePayosHmac(data: Record<string, unknown>, checksumKey: string): string {
  const canonical = buildPayosSignaturePayload(data);
  return crypto.createHmac("sha256", checksumKey).update(canonical, "utf8").digest("hex");
}

export function signPayosCreateRequest(
  params: { amount: number; cancelUrl: string; description: string; orderCode: number; returnUrl: string },
  checksumKey: string,
): string {
  return computePayosHmac(
    {
      amount: params.amount,
      cancelUrl: params.cancelUrl,
      description: params.description,
      orderCode: params.orderCode,
      returnUrl: params.returnUrl,
    },
    checksumKey,
  );
}

export function verifyPayosWebhookSignature(
  payload: { data?: Record<string, unknown>; signature?: string },
  checksumKey: string,
): { valid: boolean; data?: PayosWebhookData; reason?: string } {
  if (!checksumKey) {
    return { valid: false, reason: "Thiếu PAYOS_CHECKSUM_KEY." };
  }
  if (!payload || typeof payload !== "object" || !payload.data || typeof payload.data !== "object") {
    return { valid: false, reason: "Payload webhook PayOS thiếu trường data." };
  }
  const received = typeof payload.signature === "string" ? payload.signature.trim().toLowerCase() : "";
  if (!received || !/^[0-9a-f]{64}$/.test(received)) {
    return { valid: false, reason: "Chữ ký PayOS không đúng định dạng SHA-256 hex." };
  }
  const expected = computePayosHmac(payload.data, checksumKey);
  const a = Buffer.from(expected, "hex");
  const b = Buffer.from(received, "hex");
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { valid: false, reason: "Chữ ký HMAC-SHA256 của PayOS không khớp." };
  }
  return { valid: true, data: payload.data as PayosWebhookData };
}

function buildSandboxVietQrText(orderCode: number, amount: number, description: string): string {
  // Chuỗi mô phỏng định dạng EMVCo VietQR cho chế độ demo sandbox (không chuyển tiền thật)
  const cleanDesc = description.replace(/[^A-Za-z0-9 ]/g, "").slice(0, 25);
  return `00020101021238540010A00000072701240006970422011009998887770208QRIBFTTA5303704540${String(amount).length}${amount}5802VN62${String(cleanDesc.length + 4).padStart(2, "0")}08${String(cleanDesc.length).padStart(2, "0")}${cleanDesc}6304${String(orderCode % 10000).padStart(4, "0")}`;
}

export async function createPayosCheckout(
  input: PayosCreateInput,
  config: PayosConfig = readPayosConfig(),
): Promise<PayosCreateResult> {
  // PayOS giới hạn mô tả tối đa 25 ký tự không dấu cho kênh chuyển khoản ngân hàng
  const safeDesc = input.description
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .replace(/[^A-Za-z0-9 ]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 25) || `CODECAST ${input.orderCode}`;

  if (!config.configured) {
    const providerRef = `payos_sbx_${input.orderCode}`;
    return {
      mode: "sandbox_sim",
      providerRef,
      checkoutUrl: "",
      qrCode: buildSandboxVietQrText(input.orderCode, input.amount, safeDesc),
      bankInfo: {
        bankName: "MB Bank (PayOS Sandbox)",
        bin: "970422",
        accountNumber: "0999888777",
        accountName: "CODECAST AI SANDBOX",
        transferContent: safeDesc,
      },
    };
  }

  const signature = signPayosCreateRequest(
    {
      amount: input.amount,
      cancelUrl: input.cancelUrl,
      description: safeDesc,
      orderCode: input.orderCode,
      returnUrl: input.returnUrl,
    },
    config.checksumKey,
  );

  const response = await fetch(`${config.baseUrl}/v2/payment-requests`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-client-id": config.clientId,
      "x-api-key": config.apiKey,
    },
    body: JSON.stringify({
      orderCode: input.orderCode,
      amount: input.amount,
      description: safeDesc,
      buyerName: input.buyerName || undefined,
      buyerEmail: input.buyerEmail || undefined,
      items: [{ name: input.itemName, quantity: 1, price: input.amount }],
      cancelUrl: input.cancelUrl,
      returnUrl: input.returnUrl,
      expiredAt: Math.floor(Date.now() / 1000) + 15 * 60,
      signature,
    }),
  });

  const payload = (await response.json().catch(() => ({}))) as {
    code?: string;
    desc?: string;
    data?: {
      paymentLinkId?: string;
      checkoutUrl?: string;
      qrCode?: string;
      bin?: string;
      accountNumber?: string;
      accountName?: string;
      description?: string;
    };
  };

  if (!response.ok || payload.code !== "00" || !payload.data) {
    throw new Error(payload.desc || `PayOS trả lỗi HTTP ${response.status}.`);
  }

  return {
    mode: "sandbox_api",
    providerRef: payload.data.paymentLinkId || String(input.orderCode),
    checkoutUrl: payload.data.checkoutUrl || "",
    qrCode: payload.data.qrCode || "",
    bankInfo: {
      bankName: payload.data.bin === "970422" ? "MB Bank" : `VietQR (BIN ${payload.data.bin || "NAPAS"})`,
      bin: payload.data.bin || "",
      accountNumber: payload.data.accountNumber || "",
      accountName: payload.data.accountName || "PAYOS MERCHANT",
      transferContent: payload.data.description || safeDesc,
    },
  };
}

export async function fetchPayosOrderStatus(
  orderCode: number,
  config: PayosConfig = readPayosConfig(),
): Promise<{ status: "PAID" | "PENDING" | "CANCELLED" | "EXPIRED" | "UNKNOWN"; raw?: unknown }> {
  if (!config.configured) {
    return { status: "UNKNOWN" };
  }
  const response = await fetch(`${config.baseUrl}/v2/payment-requests/${orderCode}`, {
    method: "GET",
    headers: {
      "x-client-id": config.clientId,
      "x-api-key": config.apiKey,
    },
    cache: "no-store",
  });
  const payload = (await response.json().catch(() => ({}))) as {
    code?: string;
    data?: { status?: string };
  };
  if (!response.ok || payload.code !== "00" || !payload.data?.status) {
    return { status: "UNKNOWN", raw: payload };
  }
  const upper = payload.data.status.toUpperCase();
  if (upper === "PAID" || upper === "PENDING" || upper === "CANCELLED" || upper === "EXPIRED") {
    return { status: upper, raw: payload.data };
  }
  return { status: "UNKNOWN", raw: payload.data };
}
