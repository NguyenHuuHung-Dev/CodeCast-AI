"use client";

import { getSupabase } from "@/lib/supabase/client";
import type { P1Session } from "./sessions";

let recoveryInFlight: Promise<string | null> | null = null;

export async function getP1AccessToken(): Promise<string | null> {
  try {
    const supabase = getSupabase();
    if (!supabase) return null;
    const { data } = await supabase.auth.getSession();
    return data.session?.access_token ?? null;
  } catch {
    return null;
  }
}

/**
 * Gọi khi BE trả 401 cho một request có Bearer token:
 * 1) Thử refreshSession() một lần (nếu access token chỉ hết hạn tự nhiên).
 * 2) Nếu session đã bị thu hồi (vd: 403 session_not_found), xóa sạch phiên cục bộ
 *    (`scope: "local"`) để UI tự chuyển sang trạng thái đăng nhập lại, tránh spam 401.
 */
export async function recoverOrClearStaleP1Session(): Promise<string | null> {
  if (recoveryInFlight) return recoveryInFlight;
  recoveryInFlight = (async () => {
    try {
      const supabase = getSupabase();
      if (!supabase) return null;
      const { data, error } = await supabase.auth.refreshSession();
      if (!error && data.session?.access_token) {
        const { data: userData } = await supabase.auth.getUser(data.session.access_token);
        if (userData.user) return data.session.access_token;
      }
      await supabase.auth.signOut({ scope: "local" }).catch(() => undefined);
      return null;
    } catch {
      return null;
    } finally {
      recoveryInFlight = null;
    }
  })();
  return recoveryInFlight;
}

export async function p1AuthHeaders(): Promise<Record<string, string>> {
  const token = await getP1AccessToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export function p1MediaUrl(path: string, accessToken?: string | null): string {
  if (!accessToken) return path;
  const sep = path.includes("?") ? "&" : "?";
  return `${path}${sep}access_token=${encodeURIComponent(accessToken)}`;
}

type ServerProductSummary = {
  product_id?: string;
  url?: string;
  project_name?: string | null;
  crawl_job_id?: string | null;
  pkb_version?: number | null;
  script_revision?: number | null;
  script_approved?: boolean;
  video_job_id?: string | null;
  video_count?: number;
  saved_at?: string | null;
};

export async function fetchP1ProjectsFromServer(): Promise<P1Session[] | null> {
  try {
    let headers = await p1AuthHeaders();
    let res = await fetch("/api/p1/products", { headers, cache: "no-store" });
    if (res.status === 401 && headers.Authorization) {
      const freshToken = await recoverOrClearStaleP1Session();
      if (!freshToken) return null;
      headers = { Authorization: `Bearer ${freshToken}` };
      res = await fetch("/api/p1/products", { headers, cache: "no-store" });
    }
    if (!res.ok) return null;
    const rows = (await res.json()) as unknown;
    if (!Array.isArray(rows)) return null;
    return (rows as ServerProductSummary[])
      .filter(item => Boolean(item?.product_id))
      .map(item => ({
        productId: String(item.product_id),
        url: item.url ? String(item.url) : undefined,
        projectName: item.project_name ? String(item.project_name) : undefined,
        crawlJobId: item.crawl_job_id ? String(item.crawl_job_id) : undefined,
        pkbVersion: typeof item.pkb_version === "number" ? item.pkb_version : undefined,
        scriptRevision: typeof item.script_revision === "number" ? item.script_revision : undefined,
        scriptApproved: Boolean(item.script_approved),
        videoJobId: item.video_job_id ? String(item.video_job_id) : undefined,
        videoCount: typeof item.video_count === "number" ? item.video_count : undefined,
        savedAt: item.saved_at ? String(item.saved_at) : undefined,
      }));
  } catch {
    return null;
  }
}
