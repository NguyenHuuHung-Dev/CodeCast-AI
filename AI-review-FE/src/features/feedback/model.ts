export type FeedbackCategory = "bug" | "feature" | "ui" | "other";
export type FeedbackStatus = "new" | "read" | "resolved";

export type FeedbackItem = {
  id: string;
  userId: string;
  userName: string;
  userEmail: string;
  planName: string;
  category: FeedbackCategory;
  rating: number | null;
  message: string;
  pagePath: string;
  status: FeedbackStatus;
  adminNote: string;
  createdAt: string;
  updatedAt: string;
};

export type FeedbackCreatePayload = {
  category: FeedbackCategory;
  rating: number | null;
  message: string;
  pagePath?: string;
  userName?: string;
  userEmail?: string;
  planName?: string;
};

export const FEEDBACK_STORAGE_KEY = "reviewlab.feedback.v1";
export const FEEDBACK_CHANGED_EVENT = "reviewlab:feedback-changed";

export const VALID_FEEDBACK_CATEGORIES: readonly FeedbackCategory[] = ["bug", "feature", "ui", "other"];
export const VALID_FEEDBACK_STATUSES: readonly FeedbackStatus[] = ["new", "read", "resolved"];

export const FEEDBACK_CATEGORY_META: Record<
  FeedbackCategory,
  { vi: string; en: string }
> = {
  bug: { vi: "Báo lỗi", en: "Bug report" },
  feature: { vi: "Đề xuất tính năng", en: "Feature request" },
  ui: { vi: "Giao diện / UX", en: "UI / UX" },
  other: { vi: "Góp ý khác", en: "Other" },
};

export const FEEDBACK_STATUS_META: Record<
  FeedbackStatus,
  { vi: string; en: string }
> = {
  new: { vi: "Mới", en: "New" },
  read: { vi: "Đã đọc", en: "Read" },
  resolved: { vi: "Đã xử lý", en: "Resolved" },
};

export function normalizeCategory(value: unknown): FeedbackCategory {
  if (typeof value === "string" && (VALID_FEEDBACK_CATEGORIES as readonly string[]).includes(value)) {
    return value as FeedbackCategory;
  }
  return "other";
}

export function normalizeStatus(value: unknown): FeedbackStatus {
  if (typeof value === "string" && (VALID_FEEDBACK_STATUSES as readonly string[]).includes(value)) {
    return value as FeedbackStatus;
  }
  return "new";
}

export function normalizeRating(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const num = Number(value);
  if (!Number.isInteger(num) || num < 1 || num > 5) return null;
  return num;
}

export function validateFeedbackMessage(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (trimmed.length < 3 || trimmed.length > 2000) return null;
  return trimmed;
}

export function isValidFeedbackItem(raw: unknown): raw is FeedbackItem {
  if (!raw || typeof raw !== "object") return false;
  const item = raw as Record<string, unknown>;
  return (
    typeof item.id === "string" &&
    item.id.length > 0 &&
    typeof item.message === "string" &&
    item.message.trim().length > 0 &&
    typeof item.createdAt === "string" &&
    Number.isFinite(Date.parse(item.createdAt))
  );
}

export function sortFeedbackNewest(items: FeedbackItem[]): FeedbackItem[] {
  return [...items].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
}

export function mergeFeedbackLists(primary: FeedbackItem[], secondary: FeedbackItem[]): FeedbackItem[] {
  const byId = new Map<string, FeedbackItem>();
  for (const item of secondary) byId.set(item.id, item);
  for (const item of primary) byId.set(item.id, item);
  return sortFeedbackNewest(Array.from(byId.values()));
}

export function readLocalFeedback(): FeedbackItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(FEEDBACK_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return sortFeedbackNewest(parsed.filter(isValidFeedbackItem));
  } catch {
    return [];
  }
}

export function writeLocalFeedback(items: FeedbackItem[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(FEEDBACK_STORAGE_KEY, JSON.stringify(sortFeedbackNewest(items).slice(0, 200)));
    window.dispatchEvent(new Event(FEEDBACK_CHANGED_EVENT));
  } catch {
    // Ignore quota errors
  }
}
