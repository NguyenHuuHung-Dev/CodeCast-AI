import { createClient, type SupabaseClient, type User as AuthUser } from "@supabase/supabase-js";
import type { BillingProviderStatus } from "./model";
import { readPayosConfig } from "./providers/payos";
import { readPolarConfig } from "./providers/polar";

export function hasSupabaseAdminConfig(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() &&
      process.env.SUPABASE_SERVICE_ROLE_KEY?.trim(),
  );
}

let cachedAdminClient: { key: string; client: SupabaseClient } | null = null;

export function getSupabaseAdminClient(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !key) return null;
  const cacheKey = `${url}\0${key}`;
  if (cachedAdminClient && cachedAdminClient.key === cacheKey) {
    return cachedAdminClient.client;
  }
  const client = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  cachedAdminClient = { key: cacheKey, client };
  return client;
}

export function bearerTokenFromRequest(request: Request): string | null {
  const raw = request.headers.get("authorization")?.trim() ?? "";
  if (!raw.toLowerCase().startsWith("bearer ")) return null;
  return raw.slice(7).trim() || null;
}

export function isAdminAuthUser(user: AuthUser | null): boolean {
  return Boolean(user && user.app_metadata?.role === "admin");
}

export type ResolvedBillingCaller = {
  userId: string;
  userName: string;
  userEmail: string;
  isAdmin: boolean;
  authUser: AuthUser | null;
  supabaseAdmin: SupabaseClient | null;
};

export async function resolveBillingCaller(
  request: Request,
): Promise<{ caller?: ResolvedBillingCaller; error?: Response }> {
  const supabaseAdmin = getSupabaseAdminClient();
  if (!supabaseAdmin) {
    // Chế độ demo local không cấu hình Supabase
    return {
      caller: {
        userId: "demo",
        userName: "Demo Creator",
        userEmail: "creator@reviewlab.demo",
        isAdmin: false,
        authUser: null,
        supabaseAdmin: null,
      },
    };
  }

  const token = bearerTokenFromRequest(request);
  if (!token) {
    return { error: Response.json({ detail: "Thiếu phiên đăng nhập." }, { status: 401 }) };
  }
  const { data, error } = await supabaseAdmin.auth.getUser(token);
  if (error || !data.user) {
    return {
      error: Response.json({ detail: "Phiên đăng nhập không hợp lệ hoặc đã hết hạn." }, { status: 401 }),
    };
  }
  const user = data.user;
  const email = (user.email ?? "").trim().toLowerCase();
  const studioMeta = (user.app_metadata?.studio ?? {}) as { name?: string };
  const userMetaName =
    typeof user.user_metadata?.name === "string" && user.user_metadata.name.trim()
      ? user.user_metadata.name.trim()
      : "";
  const userName =
    (typeof studioMeta.name === "string" && studioMeta.name.trim()) ||
    userMetaName ||
    (email ? email.split("@")[0] : "Creator");

  return {
    caller: {
      userId: user.id,
      userName,
      userEmail: email,
      isAdmin: isAdminAuthUser(user),
      authUser: user,
      supabaseAdmin,
    },
  };
}

export function isSandboxSimulatorEnabled(): boolean {
  const raw = process.env.BILLING_SANDBOX_MODE?.trim().toLowerCase();
  if (raw === "false" || raw === "0" || raw === "off") return false;
  return true;
}

export function getBillingProviderStatus(): BillingProviderStatus {
  const payos = readPayosConfig();
  const polar = readPolarConfig();
  return {
    payosConfigured: payos.configured,
    polarConfigured: polar.configured,
    polarEnv: polar.env,
    sandboxSimulatorEnabled: isSandboxSimulatorEnabled(),
  };
}
