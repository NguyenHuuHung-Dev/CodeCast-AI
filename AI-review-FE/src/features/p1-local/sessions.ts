export type P1Session = {
  productId?: string;
  crawlJobId?: string;
  pkbVersion?: number;
  scriptRevision?: number;
  scriptApproved?: boolean;
  videoJobId?: string;
  videoCount?: number;
  url?: string;
  projectName?: string;
  ownerContext?: string;
  preferences?: string;
  audience?: string;
  videoGoal?: string;
  loginRequired?: boolean;
  loginUrl?: string;
  loginReason?: string;
  authSessionId?: string;
  revisionFeedback?: string;
  manualLogin?: boolean;
  discoveryMode?: "public" | "authenticated";
  autoContinueAfterLogin?: boolean;
  enableResearch?: boolean;
  researchFocus?: string;
  researchUrlsText?: string;
  savedAt?: string;
};

export const P1_SESSION_KEY = "reviewlab.p1-local.session.v1";
export const P1_SESSION_HISTORY_KEY = "reviewlab.p1-local.sessions.v1";
export const P1_SESSION_OWNER_KEY = "reviewlab.p1-local.owner.v1";
export const P1_PENDING_OPEN_KEY = "reviewlab.p1-local.pending-open.v1";
export const P1_OPEN_EVENT = "reviewlab:p1-open";
export const P1_SESSIONS_EVENT = "reviewlab:p1-sessions";
export const P1_INTAKE_KEY = "reviewlab.p1-local.intake.v1";
export const P1_TITLE_EVENT = "reviewlab:p1-title";

export function clearP1LocalCache(storage: Pick<Storage, "removeItem">): void {
  try {
    storage.removeItem(P1_SESSION_KEY);
    storage.removeItem(P1_SESSION_HISTORY_KEY);
    storage.removeItem(P1_PENDING_OPEN_KEY);
    storage.removeItem(P1_INTAKE_KEY);
    storage.removeItem(P1_SESSION_OWNER_KEY);
  } catch { /* ignore storage errors */ }
}

/**
 * Đảm bảo cache dự án P1 trong localStorage thuộc đúng tài khoản đang đăng nhập.
 * Nếu trình duyệt vừa đổi tài khoản (hoặc cache cũ chưa gắn owner), xóa sạch cache cũ
 * để tuyệt đối không hiển thị nhầm dự án của tài khoản trước.
 */
export function ensureP1StorageOwner(
  storage: Pick<Storage, "getItem" | "setItem" | "removeItem">,
  accountId: string | null | undefined,
): boolean {
  const cleanId = String(accountId ?? "").trim();
  if (!cleanId) return false;
  try {
    const prevOwner = storage.getItem(P1_SESSION_OWNER_KEY);
    if (prevOwner !== cleanId) {
      clearP1LocalCache(storage);
      storage.setItem(P1_SESSION_OWNER_KEY, cleanId);
      return true;
    }
  } catch { /* ignore storage errors */ }
  return false;
}

export function p1DisplayTitle(session?: Pick<P1Session, "projectName" | "url" | "productId"> | null): string {
  if (!session) return "";
  const named = session.projectName?.trim();
  if (named) return named;
  const rawUrl = session.url?.trim();
  if (rawUrl) {
    try {
      return new URL(rawUrl).hostname.replace(/^www\./i, "");
    } catch {
      return rawUrl.replace(/^https?:\/\/(www\.)?/i, "").split("/")[0] || rawUrl;
    }
  }
  return session.productId ? `Product ${session.productId.slice(0, 8)}` : "";
}

export function readP1Sessions(storage: Pick<Storage, "getItem">): P1Session[] {
  try {
    const value = JSON.parse(storage.getItem(P1_SESSION_HISTORY_KEY) ?? "[]") as unknown;
    return Array.isArray(value)
      ? value.filter((item): item is P1Session => Boolean(item && typeof item === "object" && (item as P1Session).productId))
      : [];
  } catch {
    return [];
  }
}
