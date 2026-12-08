"use client";

import { getP1AccessToken, recoverOrClearStaleP1Session } from "@/features/p1-local/auth";
import type { BillingKind, BillingProvider } from "./catalog";
import {
  BILLING_CHANGED_EVENT,
  type AdminBillingOrdersResponse,
  type BillingAccountSummary,
  type BillingOrder,
  type BillingOverviewResponse,
} from "./model";

async function billingFetch(input: string, init?: RequestInit): Promise<Response> {
  const token = await getP1AccessToken();
  const buildHeaders = (bearer: string | null): HeadersInit => ({
    "content-type": "application/json",
    ...(bearer ? { Authorization: `Bearer ${bearer}` } : {}),
    ...(init?.headers ?? {}),
  });
  let res = await fetch(input, {
    ...init,
    cache: "no-store",
    headers: buildHeaders(token),
  });
  if (res.status === 401 && token) {
    const fresh = await recoverOrClearStaleP1Session();
    if (fresh) {
      res = await fetch(input, {
        ...init,
        cache: "no-store",
        headers: buildHeaders(fresh),
      });
    }
  }
  return res;
}

async function parseJsonOrThrow<T>(res: Response, fallbackMsg: string): Promise<T> {
  const body = (await res.json().catch(() => ({}))) as { detail?: string } & T;
  if (!res.ok) {
    throw new Error(body.detail || `${fallbackMsg} (HTTP ${res.status})`);
  }
  return body;
}

export function emitBillingChanged(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(BILLING_CHANGED_EVENT));
  }
}

export async function fetchBillingOverview(): Promise<BillingOverviewResponse> {
  const res = await billingFetch("/api/billing/overview", { method: "GET" });
  return parseJsonOrThrow<BillingOverviewResponse>(res, "Không tải được thông tin thanh toán");
}

let cachedAdminOrders: { data: AdminBillingOrdersResponse; fetchedAt: number } | null = null;
let inFlightAdminOrders: Promise<AdminBillingOrdersResponse> | null = null;
const ADMIN_ORDERS_CACHE_TTL_MS = 2_000;

export function getCachedAdminBillingOrders(): AdminBillingOrdersResponse | null {
  return cachedAdminOrders?.data ?? null;
}

export async function fetchAdminBillingOrders(options?: { force?: boolean }): Promise<AdminBillingOrdersResponse> {
  if (!options?.force && cachedAdminOrders && Date.now() - cachedAdminOrders.fetchedAt < ADMIN_ORDERS_CACHE_TTL_MS) {
    return cachedAdminOrders.data;
  }
  if (inFlightAdminOrders) return inFlightAdminOrders;

  inFlightAdminOrders = (async () => {
    const res = await billingFetch("/api/billing/overview?scope=admin", { method: "GET" });
    const data = await parseJsonOrThrow<AdminBillingOrdersResponse>(res, "Không tải được danh sách đơn hàng");
    cachedAdminOrders = { data, fetchedAt: Date.now() };
    return data;
  })().finally(() => {
    inFlightAdminOrders = null;
  });

  return inFlightAdminOrders;
}

export async function createBillingCheckout(params: {
  kind: BillingKind;
  itemId: string;
  provider: BillingProvider;
  customTokens?: number;
}): Promise<{ order: BillingOrder }> {
  const res = await billingFetch("/api/billing/checkout", {
    method: "POST",
    body: JSON.stringify(params),
  });
  return parseJsonOrThrow<{ order: BillingOrder }>(res, "Không tạo được phiên thanh toán");
}

export async function fetchBillingOrderById(orderId: string): Promise<{ order: BillingOrder }> {
  const res = await billingFetch(`/api/billing/orders/${encodeURIComponent(orderId)}`, {
    method: "GET",
  });
  return parseJsonOrThrow<{ order: BillingOrder }>(res, "Không tải được thông tin đơn hàng");
}

export async function triggerOrderAction(
  orderId: string,
  action: "verify" | "simulate_paid" | "simulate_fail" | "cancel",
): Promise<{ order: BillingOrder; account?: BillingAccountSummary; alreadyPaid?: boolean }> {
  const res = await billingFetch(`/api/billing/orders/${encodeURIComponent(orderId)}`, {
    method: "POST",
    body: JSON.stringify({ action }),
  });
  const data = await parseJsonOrThrow<{
    order: BillingOrder;
    account?: BillingAccountSummary;
    alreadyPaid?: boolean;
  }>(res, "Không cập nhật được trạng thái đơn hàng");
  if (data.order.status === "paid") {
    emitBillingChanged();
  }
  return data;
}
