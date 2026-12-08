import { createClient, type SupabaseClient, type User as AuthUser } from "@supabase/supabase-js";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import {
  isValidFeedbackItem,
  normalizeCategory,
  normalizeRating,
  normalizeStatus,
  sortFeedbackNewest,
  validateFeedbackMessage,
  type FeedbackItem,
} from "@/features/feedback/model";

const DATA_DIR = path.resolve(process.cwd(), ".data");
const STORE_PATH = path.join(DATA_DIR, "feedbacks.json");
const MAX_STORED_ITEMS = 500;
const FEEDBACK_LIMIT = 5;
const FEEDBACK_WINDOW_MS = 60 * 60 * 1000;
let writeQueue: Promise<void> = Promise.resolve();

async function serializeWrite<T>(action: () => Promise<T>): Promise<T> {
  const previous = writeQueue;
  let release!: () => void;
  writeQueue = new Promise<void>(resolve => { release = resolve; });
  await previous;
  try { return await action(); } finally { release(); }
}

function hasSupabaseConfig(): boolean {
  return Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() && process.env.SUPABASE_SERVICE_ROLE_KEY?.trim());
}

let cachedSupabaseAdmin: { key: string; client: SupabaseClient } | null = null;

function getSupabaseAdmin(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !key) return null;
  const cacheKey = `${url}\0${key}`;
  if (cachedSupabaseAdmin && cachedSupabaseAdmin.key === cacheKey) {
    return cachedSupabaseAdmin.client;
  }
  const client = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  cachedSupabaseAdmin = { key: cacheKey, client };
  return client;
}

function bearerToken(request: Request): string | null {
  const raw = request.headers.get("authorization")?.trim() ?? "";
  if (!raw.toLowerCase().startsWith("bearer ")) return null;
  return raw.slice(7).trim() || null;
}

async function resolveCaller(request: Request): Promise<{ user: AuthUser | null; configured: boolean; error?: string }> {
  const configured = hasSupabaseConfig();
  if (!configured) {
    return { user: null, configured: false };
  }
  const token = bearerToken(request);
  if (!token) {
    return { user: null, configured: true, error: "Thiếu phiên đăng nhập." };
  }
  const client = getSupabaseAdmin();
  if (!client) {
    return { user: null, configured: false };
  }
  const { data, error } = await client.auth.getUser(token);
  if (error || !data.user) {
    return { user: null, configured: true, error: "Phiên đăng nhập không hợp lệ hoặc đã hết hạn." };
  }
  return { user: data.user, configured: true };
}

function isAdminUser(user: AuthUser | null): boolean {
  return Boolean(user && user.app_metadata?.role === "admin");
}

async function readStore(): Promise<FeedbackItem[]> {
  try {
    const raw = await fs.readFile(STORE_PATH, "utf-8");
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return sortFeedbackNewest(parsed.filter(isValidFeedbackItem));
  } catch (err) {
    if ((err as NodeJS.ErrnoException)?.code === "ENOENT") return [];
    return [];
  }
}

async function writeStore(items: FeedbackItem[]): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  const trimmed = sortFeedbackNewest(items).slice(0, MAX_STORED_ITEMS);
  const tmpPath = `${STORE_PATH}.${crypto.randomUUID()}.tmp`;
  await fs.writeFile(tmpPath, JSON.stringify(trimmed, null, 2), "utf-8");
  await fs.rename(tmpPath, STORE_PATH);
}

function unreadCountOf(items: FeedbackItem[]): number {
  return items.filter(item => item.status === "new").length;
}

export async function GET(request: Request) {
  const caller = await resolveCaller(request);
  if (!caller.configured) return Response.json({ detail: "Dịch vụ xác thực chưa được cấu hình." }, { status: 503 });
  if (caller.configured) {
    if (!caller.user) {
      return Response.json({ detail: caller.error ?? "Chưa đăng nhập." }, { status: 401 });
    }
    if (!isAdminUser(caller.user)) {
      return Response.json({ detail: "Chỉ quản trị viên mới có quyền đọc danh sách phản hồi." }, { status: 403 });
    }
  }
  const items = await readStore();
  return Response.json({ items, unreadCount: unreadCountOf(items) });
}

export async function POST(request: Request) {
  const caller = await resolveCaller(request);
  if (!caller.configured) return Response.json({ detail: "Dịch vụ xác thực chưa được cấu hình." }, { status: 503 });
  if (!caller.user) return Response.json({ detail: caller.error ?? "Vui lòng đăng nhập để gửi phản hồi." }, { status: 401 });

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return Response.json({ detail: "Dữ liệu gửi lên không hợp lệ." }, { status: 400 });
  }

  const message = validateFeedbackMessage(body.message);
  if (!message) {
    return Response.json(
      { detail: "Nội dung phản hồi cần từ 3 đến 2000 ký tự." },
      { status: 400 },
    );
  }

  const now = new Date().toISOString();
  const authUser = caller.user;
  const metaName =
    typeof authUser?.user_metadata?.name === "string" && authUser.user_metadata.name.trim()
      ? authUser.user_metadata.name.trim()
      : "";
  const studioMeta = (authUser?.app_metadata?.studio ?? {}) as { name?: string; planId?: string };
  const fallbackName = "Người dùng";

  const fallbackPlan = typeof studioMeta.planId === "string" ? studioMeta.planId.slice(0, 40) : "Free";
  const pagePath = typeof body.pagePath === "string" ? body.pagePath.trim().slice(0, 200) : "";

  const item: FeedbackItem = {
    id: crypto.randomUUID(),
    userId: authUser.id,
    userName: (typeof studioMeta.name === "string" && studioMeta.name.trim()) || metaName || fallbackName,
    userEmail: (authUser.email ?? "").trim().toLowerCase(),
    planName: fallbackPlan,
    category: normalizeCategory(body.category),
    rating: normalizeRating(body.rating),
    message,
    pagePath,
    status: "new",
    adminNote: "",
    createdAt: now,
    updatedAt: now,
  };

  return serializeWrite(async () => {
    const existing = await readStore();
    const recent = existing.filter(entry => entry.userId === authUser.id && Date.parse(entry.createdAt) > Date.now() - FEEDBACK_WINDOW_MS);
    if (recent.length >= FEEDBACK_LIMIT) {
      return Response.json({ detail: "Bạn đã gửi 5 phản hồi trong một giờ. Vui lòng thử lại sau." }, { status: 429 });
    }
    const next = [item, ...existing];
    await writeStore(next);
    return Response.json({ item, unreadCount: unreadCountOf(next) }, { status: 201 });
  });
}

export async function PATCH(request: Request) {
  const caller = await resolveCaller(request);
  if (!caller.configured) return Response.json({ detail: "Dịch vụ xác thực chưa được cấu hình." }, { status: 503 });
  if (caller.configured) {
    if (!caller.user) {
      return Response.json({ detail: caller.error ?? "Chưa đăng nhập." }, { status: 401 });
    }
    if (!isAdminUser(caller.user)) {
      return Response.json({ detail: "Chỉ quản trị viên mới có quyền cập nhật phản hồi." }, { status: 403 });
    }
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return Response.json({ detail: "Dữ liệu cập nhật không hợp lệ." }, { status: 400 });
  }

  const id = typeof body.id === "string" ? body.id.trim() : "";
  if (!id) {
    return Response.json({ detail: "Thiếu mã phản hồi." }, { status: 400 });
  }

  const existing = await readStore();
  const index = existing.findIndex(entry => entry.id === id);
  if (index === -1) {
    return Response.json({ detail: "Không tìm thấy phản hồi." }, { status: 404 });
  }

  const current = existing[index];
  const updated: FeedbackItem = {
    ...current,
    status: body.status !== undefined ? normalizeStatus(body.status) : current.status,
    adminNote:
      typeof body.adminNote === "string" ? body.adminNote.trim().slice(0, 1000) : current.adminNote,
    updatedAt: new Date().toISOString(),
  };

  const next = [...existing];
  next[index] = updated;
  await writeStore(next);

  return Response.json({ item: updated, unreadCount: unreadCountOf(next) });
}

export async function DELETE(request: Request) {
  const caller = await resolveCaller(request);
  if (!caller.configured) return Response.json({ detail: "Dịch vụ xác thực chưa được cấu hình." }, { status: 503 });
  if (caller.configured) {
    if (!caller.user) {
      return Response.json({ detail: caller.error ?? "Chưa đăng nhập." }, { status: 401 });
    }
    if (!isAdminUser(caller.user)) {
      return Response.json({ detail: "Chỉ quản trị viên mới có quyền xóa phản hồi." }, { status: 403 });
    }
  }

  const url = new URL(request.url);
  const id = url.searchParams.get("id")?.trim() ?? "";
  if (!id) {
    return Response.json({ detail: "Thiếu mã phản hồi." }, { status: 400 });
  }

  const existing = await readStore();
  const next = existing.filter(entry => entry.id !== id);
  if (next.length === existing.length) {
    return Response.json({ detail: "Không tìm thấy phản hồi." }, { status: 404 });
  }
  await writeStore(next);

  return Response.json({ ok: true, unreadCount: unreadCountOf(next) });
}
