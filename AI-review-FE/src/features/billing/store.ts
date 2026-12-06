import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import type { SupabaseClient } from "@supabase/supabase-js";
import { findBillingPlan, type BillingOrderStatus } from "./catalog.ts";
import type {
  BillingAccountSummary,
  BillingLedgerEntry,
  BillingOrder,
} from "./model.ts";

const DATA_DIR = path.resolve(process.cwd(), ".data");
const DEFAULT_STORE_PATH = path.join(DATA_DIR, "billing.json");
const MAX_ORDERS = 1000;
const MAX_LEDGER = 2000;
const DEFAULT_WELCOME_CREDITS = 2500;
const MAX_JWT_TX = 10;
const MAX_JWT_REASON_LEN = 64;

type StoredBillingAccount = {
  userId: string;
  planId: string;
  planExpiresAt: string | null;
  planCredits: number;
  topupCredits: number;
  updatedAt: string;
};

type BillingDiskState = {
  schema: 1;
  accounts: Record<string, StoredBillingAccount>;
  orders: BillingOrder[];
  ledger: BillingLedgerEntry[];
};

const EMPTY_STATE: BillingDiskState = {
  schema: 1,
  accounts: {},
  orders: [],
  ledger: [],
};

// Khóa tuần tự trong tiến trình để tránh race condition khi webhook gửi đồng thời
let writeLock: Promise<void> = Promise.resolve();

async function withStoreLock<T>(fn: () => Promise<T>): Promise<T> {
  const prev = writeLock;
  let release!: () => void;
  writeLock = new Promise<void>(resolve => {
    release = resolve;
  });
  await prev;
  try {
    return await fn();
  } finally {
    release();
  }
}

async function readDiskState(storePath: string = DEFAULT_STORE_PATH): Promise<BillingDiskState> {
  try {
    const raw = await fs.readFile(storePath, "utf-8");
    const parsed = JSON.parse(raw) as Partial<BillingDiskState>;
    return {
      schema: 1,
      accounts: parsed.accounts && typeof parsed.accounts === "object" ? parsed.accounts : {},
      orders: Array.isArray(parsed.orders) ? parsed.orders : [],
      ledger: Array.isArray(parsed.ledger) ? parsed.ledger : [],
    };
  } catch (err) {
    if ((err as NodeJS.ErrnoException)?.code === "ENOENT") {
      return structuredClone(EMPTY_STATE);
    }
    return structuredClone(EMPTY_STATE);
  }
}

async function writeDiskState(
  state: BillingDiskState,
  storePath: string = DEFAULT_STORE_PATH,
): Promise<void> {
  await fs.mkdir(path.dirname(storePath), { recursive: true });
  const trimmed: BillingDiskState = {
    schema: 1,
    accounts: state.accounts,
    orders: state.orders.slice(0, MAX_ORDERS),
    ledger: state.ledger.slice(0, MAX_LEDGER),
  };
  const tmpPath = `${storePath}.${crypto.randomUUID()}.tmp`;
  await fs.writeFile(tmpPath, JSON.stringify(trimmed, null, 2), "utf-8");
  await fs.rename(tmpPath, storePath);
}

function ensureAccount(
  state: BillingDiskState,
  userId: string,
  seed?: { planId?: string; totalCredits?: number },
): StoredBillingAccount {
  const existing = state.accounts[userId];
  if (existing) {
    // Nếu tổng số dư thực tế trên Supabase studio đã giảm (do trừ token tạo video),
    // phản ánh phần đã tiêu thụ theo thứ tự ưu tiên planCredits -> topupCredits.
    if (
      typeof seed?.totalCredits === "number" &&
      Number.isSafeInteger(seed.totalCredits) &&
      seed.totalCredits >= 0
    ) {
      const storedTotal = existing.planCredits + existing.topupCredits;
      if (seed.totalCredits < storedTotal) {
        const spent = storedTotal - seed.totalCredits;
        if (existing.planCredits >= spent) {
          existing.planCredits -= spent;
        } else {
          const rest = spent - existing.planCredits;
          existing.planCredits = 0;
          existing.topupCredits = Math.max(0, existing.topupCredits - rest);
        }
      } else if (seed.totalCredits > storedTotal) {
        existing.planCredits += seed.totalCredits - storedTotal;
      }
    }
    if (seed?.planId && seed.planId !== existing.planId && !existing.planExpiresAt) {
      existing.planId = seed.planId;
    }
    return existing;
  }

  const initialCredits =
    typeof seed?.totalCredits === "number" && Number.isSafeInteger(seed.totalCredits) && seed.totalCredits >= 0
      ? seed.totalCredits
      : DEFAULT_WELCOME_CREDITS;
  const acct: StoredBillingAccount = {
    userId,
    planId: seed?.planId || "free",
    planExpiresAt: null,
    planCredits: initialCredits,
    topupCredits: 0,
    updatedAt: new Date().toISOString(),
  };
  state.accounts[userId] = acct;
  return acct;
}

export function toAccountSummary(acct: StoredBillingAccount): BillingAccountSummary {
  const plan = findBillingPlan(acct.planId);
  return {
    userId: acct.userId,
    planId: acct.planId,
    planName: plan?.name ?? acct.planId,
    planExpiresAt: acct.planExpiresAt,
    totalCredits: acct.planCredits + acct.topupCredits,
    planCredits: acct.planCredits,
    topupCredits: acct.topupCredits,
  };
}

async function syncToSupabaseStudioMetadata(
  supabaseAdmin: SupabaseClient | null,
  userId: string,
  acct: StoredBillingAccount,
  delta: number,
  reason: string,
): Promise<void> {
  if (!supabaseAdmin || userId === "demo") return;
  try {
    const { data, error } = await supabaseAdmin.auth.admin.getUserById(userId);
    if (error || !data.user) return;
    const authUser = data.user;
    const prevStudio = (authUser.app_metadata?.studio ?? {}) as Record<string, unknown>;
    const prevTxRaw = Array.isArray(authUser.app_metadata?.studio_tx)
      ? (authUser.app_metadata.studio_tx as Array<Record<string, unknown>>)
      : [];
    const totalTokens = acct.planCredits + acct.topupCredits;
    const nextTxs = [
      {
        id: crypto.randomUUID(),
        amount: delta,
        reason: reason.trim().slice(0, MAX_JWT_REASON_LEN),
        createdAt: new Date().toISOString(),
      },
      ...prevTxRaw,
    ].slice(0, MAX_JWT_TX);

    await supabaseAdmin.auth.admin.updateUserById(userId, {
      app_metadata: {
        ...(authUser.app_metadata ?? {}),
        studio: {
          ...prevStudio,
          planId: acct.planId,
          tokens: totalTokens,
        },
        studio_tx: nextTxs,
      },
    });
  } catch {
    // Giữ lỗi sync Supabase không làm hỏng webhook 200 OK sau khi sổ cái đã ghi
  }
}

export async function readSupabaseUserSeed(
  supabaseAdmin: SupabaseClient | null,
  userId: string,
): Promise<{ planId?: string; totalCredits?: number } | undefined> {
  if (!supabaseAdmin || userId === "demo") return undefined;
  try {
    const { data, error } = await supabaseAdmin.auth.admin.getUserById(userId);
    if (error || !data.user) return undefined;
    const meta = (data.user.app_metadata?.studio ?? {}) as { planId?: string; tokens?: number };
    return {
      planId: typeof meta.planId === "string" ? meta.planId : undefined,
      totalCredits: typeof meta.tokens === "number" ? meta.tokens : undefined,
    };
  } catch {
    return undefined;
  }
}

export async function getUserBillingSnapshot(
  userId: string,
  options?: { supabaseAdmin?: SupabaseClient | null; storePath?: string },
): Promise<{
  account: BillingAccountSummary;
  orders: BillingOrder[];
  ledger: BillingLedgerEntry[];
}> {
  const seed = await readSupabaseUserSeed(options?.supabaseAdmin ?? null, userId);
  return withStoreLock(async () => {
    const state = await readDiskState(options?.storePath);
    const acct = ensureAccount(state, userId, seed);
    await writeDiskState(state, options?.storePath);
    return {
      account: toAccountSummary(acct),
      orders: state.orders.filter(o => o.userId === userId),
      ledger: state.ledger.filter(l => l.userId === userId).slice(0, 50),
    };
  });
}

export async function listAllBillingOrders(options?: {
  storePath?: string;
}): Promise<BillingOrder[]> {
  const state = await readDiskState(options?.storePath);
  return state.orders;
}

export async function saveNewOrder(
  order: BillingOrder,
  options?: { storePath?: string },
): Promise<BillingOrder> {
  return withStoreLock(async () => {
    const state = await readDiskState(options?.storePath);
    state.orders = [order, ...state.orders];
    await writeDiskState(state, options?.storePath);
    return order;
  });
}

export async function findOrderById(
  orderId: string,
  options?: { storePath?: string },
): Promise<BillingOrder | null> {
  const state = await readDiskState(options?.storePath);
  return state.orders.find(o => o.id === orderId) ?? null;
}

export async function findOrderByOrderCode(
  orderCode: number,
  options?: { storePath?: string },
): Promise<BillingOrder | null> {
  const state = await readDiskState(options?.storePath);
  return state.orders.find(o => o.orderCode === orderCode) ?? null;
}

export async function findOrderByProviderRef(
  provider: "payos" | "polar",
  providerRef: string,
  options?: { storePath?: string },
): Promise<BillingOrder | null> {
  const state = await readDiskState(options?.storePath);
  return state.orders.find(o => o.provider === provider && o.providerRef === providerRef) ?? null;
}

export async function markOrderStatus(
  orderId: string,
  nextStatus: Exclude<BillingOrderStatus, "paid">,
  options?: { storePath?: string },
): Promise<BillingOrder | null> {
  return withStoreLock(async () => {
    const state = await readDiskState(options?.storePath);
    const order = state.orders.find(o => o.id === orderId);
    if (!order) return null;
    if (order.status === "paid") return order;
    order.status = nextStatus;
    order.updatedAt = new Date().toISOString();
    await writeDiskState(state, options?.storePath);
    return order;
  });
}

export type FulfillResult = {
  order: BillingOrder;
  account: BillingAccountSummary;
  alreadyPaid: boolean;
  ledgerEntry: BillingLedgerEntry | null;
};

export async function fulfillOrderIdempotent(
  orderId: string,
  options?: {
    providerRef?: string;
    supabaseAdmin?: SupabaseClient | null;
    storePath?: string;
  },
): Promise<FulfillResult | null> {
  // Đọc seed trước khi khóa file để tránh gọi mạng trong lock lâu
  const existingPreview = await findOrderById(orderId, { storePath: options?.storePath });
  if (!existingPreview) return null;
  const seed = await readSupabaseUserSeed(options?.supabaseAdmin ?? null, existingPreview.userId);

  let syncPayload: {
    userId: string;
    acct: StoredBillingAccount;
    delta: number;
    reason: string;
  } | null = null;

  const result = await withStoreLock(async () => {
    const state = await readDiskState(options?.storePath);
    const order = state.orders.find(o => o.id === orderId);
    if (!order) return null;

    const acct = ensureAccount(state, order.userId, seed);

    // Chống cộng trùng tuyệt đối (idempotent): nếu đơn đã thanh toán hoặc ledger đã có orderId này
    const existingLedger = state.ledger.find(entry => entry.orderId === order.id);
    if (order.status === "paid" || existingLedger) {
      return {
        order,
        account: toAccountSummary(acct),
        alreadyPaid: true,
        ledgerEntry: existingLedger ?? null,
      };
    }

    const now = new Date().toISOString();
    let bucket: "plan" | "topup" = "topup";
    if (order.kind === "plan_upgrade") {
      acct.planId = order.itemId;
      acct.planExpiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
      acct.planCredits += order.creditsToGrant;
      bucket = "plan";
    } else {
      acct.topupCredits += order.creditsToGrant;
      bucket = "topup";
    }
    acct.updatedAt = now;

    order.status = "paid";
    if (options?.providerRef) {
      order.providerRef = options.providerRef;
    }
    order.paidAt = now;
    order.updatedAt = now;

    const providerLabel = order.provider === "payos" ? "PayOS" : "Polar";
    const reason =
      order.kind === "plan_upgrade"
        ? `Nâng gói ${order.itemName} (${providerLabel})`
        : `Mua ${order.itemName} (${providerLabel})`;

    const balanceAfter = acct.planCredits + acct.topupCredits;
    const ledgerEntry: BillingLedgerEntry = {
      id: crypto.randomUUID(),
      userId: order.userId,
      orderId: order.id,
      delta: order.creditsToGrant,
      bucket,
      reason,
      balanceAfter,
      createdAt: now,
    };
    state.ledger = [ledgerEntry, ...state.ledger];

    await writeDiskState(state, options?.storePath);

    syncPayload = {
      userId: order.userId,
      acct: { ...acct },
      delta: order.creditsToGrant,
      reason,
    };

    return {
      order: { ...order },
      account: toAccountSummary(acct),
      alreadyPaid: false,
      ledgerEntry,
    };
  });

  if (result && syncPayload) {
    const sp = syncPayload as {
      userId: string;
      acct: StoredBillingAccount;
      delta: number;
      reason: string;
    };
    await syncToSupabaseStudioMetadata(
      options?.supabaseAdmin ?? null,
      sp.userId,
      sp.acct,
      sp.delta,
      sp.reason,
    );
  }

  return result;
}
