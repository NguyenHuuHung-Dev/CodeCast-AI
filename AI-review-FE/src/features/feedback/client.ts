"use client";

import { getP1AccessToken, recoverOrClearStaleP1Session } from "@/features/p1-local/auth";
import {
  FEEDBACK_CHANGED_EVENT,
  mergeFeedbackLists,
  readLocalFeedback,
  writeLocalFeedback,
  type FeedbackCreatePayload,
  type FeedbackItem,
  type FeedbackStatus,
} from "./model";

async function authedFeedbackFetch(url: string, init?: RequestInit): Promise<Response> {
  const token = await getP1AccessToken();
  const buildHeaders = (bearer: string | null): HeadersInit => ({
    "content-type": "application/json",
    ...(bearer ? { Authorization: `Bearer ${bearer}` } : {}),
    ...init?.headers,
  });

  let res = await fetch(url, {
    ...init,
    cache: "no-store",
    headers: buildHeaders(token),
  });

  if (res.status === 401 && token) {
    const fresh = await recoverOrClearStaleP1Session();
    if (fresh) {
      res = await fetch(url, {
        ...init,
        cache: "no-store",
        headers: buildHeaders(fresh),
      });
    }
  }
  return res;
}

export async function submitUserFeedback(
  payload: FeedbackCreatePayload,
): Promise<{ item: FeedbackItem; savedRemotely: boolean }> {
  try {
    const res = await authedFeedbackFetch("/api/feedback", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      const data = (await res.json()) as { item: FeedbackItem };
      const merged = mergeFeedbackLists([data.item], readLocalFeedback());
      writeLocalFeedback(merged);
      return { item: data.item, savedRemotely: true };
    }
    if (res.status === 400) {
      const err = (await res.json().catch(() => ({}))) as { detail?: string };
      throw new Error(err.detail || "Nội dung phản hồi chưa hợp lệ.");
    }
  } catch (err) {
    if (err instanceof Error && err.message.includes("ký tự")) {
      throw err;
    }
  }

  // Fallback cục bộ nếu server tạm thời không phản hồi hoặc đang chạy demo offline
  const now = new Date().toISOString();
  const localItem: FeedbackItem = {
    id: crypto.randomUUID(),
    userId: "demo",
    userName: payload.userName?.trim() || "Người dùng",
    userEmail: payload.userEmail?.trim() || "",
    planName: payload.planName?.trim() || "Free",
    category: payload.category,
    rating: payload.rating,
    message: payload.message.trim(),
    pagePath: payload.pagePath ?? "",
    status: "new",
    adminNote: "",
    createdAt: now,
    updatedAt: now,
  };
  writeLocalFeedback([localItem, ...readLocalFeedback()]);
  return { item: localItem, savedRemotely: false };
}

export async function fetchAdminFeedbacks(): Promise<{
  items: FeedbackItem[];
  unreadCount: number;
  fromServer: boolean;
}> {
  const localItems = readLocalFeedback();
  try {
    const res = await authedFeedbackFetch("/api/feedback", { method: "GET" });
    if (res.ok) {
      const data = (await res.json()) as { items: FeedbackItem[]; unreadCount: number };
      const merged = mergeFeedbackLists(data.items ?? [], localItems);
      return {
        items: merged,
        unreadCount: merged.filter(i => i.status === "new").length,
        fromServer: true,
      };
    }
  } catch {
    // Fallback sang dữ liệu local khi offline
  }
  return {
    items: localItems,
    unreadCount: localItems.filter(i => i.status === "new").length,
    fromServer: false,
  };
}

export async function updateAdminFeedback(
  id: string,
  patch: { status?: FeedbackStatus; adminNote?: string },
): Promise<FeedbackItem | null> {
  let updated: FeedbackItem | null = null;
  try {
    const res = await authedFeedbackFetch("/api/feedback", {
      method: "PATCH",
      body: JSON.stringify({ id, ...patch }),
    });
    if (res.ok) {
      const data = (await res.json()) as { item: FeedbackItem };
      updated = data.item;
    }
  } catch {
    // Fallback local
  }

  const local = readLocalFeedback();
  const existing = local.find(item => item.id === id);
  if (updated) {
    writeLocalFeedback(mergeFeedbackLists([updated], local));
    return updated;
  }
  if (existing) {
    const nextItem: FeedbackItem = {
      ...existing,
      ...(patch.status !== undefined ? { status: patch.status } : {}),
      ...(patch.adminNote !== undefined ? { adminNote: patch.adminNote } : {}),
      updatedAt: new Date().toISOString(),
    };
    writeLocalFeedback(local.map(item => (item.id === id ? nextItem : item)));
    return nextItem;
  }
  window.dispatchEvent(new Event(FEEDBACK_CHANGED_EVENT));
  return null;
}

export async function deleteAdminFeedback(id: string): Promise<boolean> {
  let deletedRemotely = false;
  try {
    const res = await authedFeedbackFetch(`/api/feedback?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    if (res.ok) deletedRemotely = true;
  } catch {
    // Fallback local
  }

  const local = readLocalFeedback();
  const next = local.filter(item => item.id !== id);
  if (next.length !== local.length) {
    writeLocalFeedback(next);
  } else {
    window.dispatchEvent(new Event(FEEDBACK_CHANGED_EVENT));
  }
  return deletedRemotely || next.length !== local.length;
}
