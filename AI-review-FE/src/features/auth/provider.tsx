"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { getSupabase } from "@/lib/supabase/client";
import { clearP1LocalCache } from "@/features/p1-local/sessions";
import { accountFromUser, normalizeEmail, validateRegistration, type Account } from "./model";

function clearActiveP1Workspace() {
  if (typeof window === "undefined") return;
  clearP1LocalCache(window.localStorage);
}

type Auth = {
  account: Account | null; ready: boolean; error: boolean;
  signIn: (email: string, password: string) => Promise<Account>;
  signUp: (name: string, email: string, password: string, confirmation: string) => Promise<Account>;
  signOut: () => Promise<void>;
};
const Context = createContext<Auth | null>(null);

function isRevokedSessionError(failure: { status?: number; code?: string } | null | undefined): boolean {
  if (!failure) return false;
  if (failure.status === 401 || failure.status === 403) return true;
  return (
    failure.code === "session_not_found" ||
    failure.code === "user_not_found" ||
    failure.code === "bad_jwt" ||
    failure.code === "refresh_token_not_found"
  );
}

function sameAccount(a: Account | null, b: Account | null): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  return a.id === b.id && a.name === b.name && a.email === b.email && a.role === b.role;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [account, setAccountState] = useState<Account | null>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState(false);

  const setAccount = useCallback((next: Account | null) => {
    setAccountState(prev => (sameAccount(prev, next) ? prev : next));
  }, []);

  useEffect(() => {
    const supabase = getSupabase();
    if (!supabase) { Promise.resolve().then(() => { setError(true); setReady(true); }); return; }
    let alive = true;
    supabase.auth.getSession()
      .then(async ({ data }) => {
        if (!alive) return;
        if (!data.session) {
          setAccount(null);
          return;
        }
        // Xác minh phiên với Auth server để phát hiện session đã bị thu hồi (vd: session_not_found)
        // thay vì giữ JWT chết trong localStorage rồi gửi 401/403 liên tục lên BE.
        const { data: userData, error: userErr } = await supabase.auth.getUser();
        if (!alive) return;
        if (userData.user) {
          setAccount(accountFromUser(userData.user));
          return;
        }
        if (isRevokedSessionError(userErr)) {
          await supabase.auth.signOut({ scope: "local" }).catch(() => undefined);
          if (alive) setAccount(null);
          return;
        }
        // Lỗi mạng thoáng qua / 5xx: giữ nguyên session tạm để không tự đăng xuất oan.
        setAccount(accountFromUser(data.session.user));
      })
      .catch(() => { if (alive) setError(true); })
      .finally(() => { if (alive) setReady(true); });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (alive) setAccount(session ? accountFromUser(session.user) : null);
    });
    return () => { alive = false; subscription.unsubscribe(); };
  }, [setAccount]);

  const client = useCallback(() => {
    const supabase = getSupabase();
    if (!supabase || error) throw new Error("config");
    return supabase;
  }, [error]);
  const signIn = useCallback(async (email: string, password: string) => {
    const { data, error: failure } = await client().auth.signInWithPassword({ email: normalizeEmail(email), password });
    if (failure || !data.user) throw new Error(failure?.code === "invalid_credentials" || failure?.status === 400 ? "credentials" : "network");
    clearActiveP1Workspace();
    const next = accountFromUser(data.user);
    setAccount(next);
    return next;
  }, [client, setAccount]);
  const signUp = useCallback(async (name: string, email: string, password: string, confirmation: string) => {
    validateRegistration(name, email, password, confirmation);
    const { data, error: failure } = await client().auth.signUp({ email: normalizeEmail(email), password, options: { data: { name: name.trim() } } });
    if (failure) throw new Error(failure.code === "user_already_exists" ? "duplicate" : "network");
    // Supabase giả lập "email đã tồn tại" bằng user không có identity khi bật xác nhận email.
    if (data.user && data.user.identities?.length === 0) throw new Error("duplicate");
    if (!data.session || !data.user) throw new Error("confirm");
    clearActiveP1Workspace();
    const next = accountFromUser(data.user);
    setAccount(next);
    return next;
  }, [client, setAccount]);
  const signOut = useCallback(async () => {
    clearActiveP1Workspace();
    // Chỉ đăng xuất phiên trên trình duyệt hiện tại (`scope: "local"`), tránh thu hồi
    // phiên đang mở ở trình duyệt/tab khác cùng tài khoản (scope mặc định là "global").
    await getSupabase()?.auth.signOut({ scope: "local" }).catch(() => undefined);
    setAccount(null);
  }, [setAccount]);
  const value = useMemo<Auth>(() => ({ account, ready, error, signIn, signUp, signOut }), [account, ready, error, signIn, signUp, signOut]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useAuth() {
  const auth = useContext(Context);
  if (!auth) throw new Error("AuthProvider required");
  return auth;
}
