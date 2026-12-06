import type {
  BillingCurrency,
  BillingKind,
  BillingOrderStatus,
  BillingProvider,
  CheckoutExecutionMode,
} from "./catalog";

export type BankTransferInfo = {
  bankName: string;
  bin: string;
  accountNumber: string;
  accountName: string;
  transferContent: string;
};

export type BillingOrder = {
  id: string;
  orderCode: number;
  userId: string;
  userName: string;
  userEmail: string;
  provider: BillingProvider;
  mode: CheckoutExecutionMode;
  providerRef: string;
  kind: BillingKind;
  itemId: string;
  itemName: string;
  amount: number; // VND integer or USD cents integer
  currency: BillingCurrency;
  creditsToGrant: number;
  status: BillingOrderStatus;
  checkoutUrl: string;
  qrCode: string;
  bankInfo?: BankTransferInfo;
  createdAt: string;
  updatedAt: string;
  paidAt: string | null;
};

export type BillingLedgerEntry = {
  id: string;
  userId: string;
  orderId: string | null;
  delta: number;
  bucket: "plan" | "topup" | "mixed";
  reason: string;
  balanceAfter: number;
  createdAt: string;
};

export type BillingAccountSummary = {
  userId: string;
  planId: string;
  planName: string;
  planExpiresAt: string | null;
  totalCredits: number;
  planCredits: number;
  topupCredits: number;
};

export type BillingProviderStatus = {
  payosConfigured: boolean;
  polarConfigured: boolean;
  polarEnv: "sandbox" | "production";
  sandboxSimulatorEnabled: boolean;
};

export type BillingOverviewResponse = {
  account: BillingAccountSummary;
  providers: BillingProviderStatus;
  orders: BillingOrder[];
  ledger: BillingLedgerEntry[];
};

export type AdminBillingOrdersResponse = {
  orders: BillingOrder[];
  summary: {
    totalOrders: number;
    paidOrders: number;
    pendingOrders: number;
    revenueVnd: number;
    revenueUsdCents: number;
    creditsGranted: number;
  };
};

export const BILLING_CHANGED_EVENT = "reviewlab:billing-changed";

export function consumeFromBuckets(
  planCredits: number,
  topupCredits: number,
  amount: number,
): { planCredits: number; topupCredits: number; bucket: "plan" | "topup" | "mixed" } | null {
  const safePlan = Math.max(0, Math.floor(planCredits));
  const safeTopup = Math.max(0, Math.floor(topupCredits));
  if (!Number.isSafeInteger(amount) || amount <= 0) return null;
  if (safePlan + safeTopup < amount) return null;
  if (safePlan >= amount) {
    return { planCredits: safePlan - amount, topupCredits: safeTopup, bucket: "plan" };
  }
  const remainder = amount - safePlan;
  return {
    planCredits: 0,
    topupCredits: safeTopup - remainder,
    bucket: safePlan > 0 ? "mixed" : "topup",
  };
}

export function generatePayosOrderCode(): number {
  // PayOS yêu cầu số nguyên dương <= 9007199254740991 (an toàn dùng 11 chữ số: epoch giây cuối + 3 số random)
  const tail = Math.floor(Date.now() / 1000) % 100_000_000;
  const rand = Math.floor(100 + Math.random() * 900);
  return tail * 1000 + rand;
}
