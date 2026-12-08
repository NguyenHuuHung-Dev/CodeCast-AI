"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { initialStudio, STUDIO_KEY, type Plan, type StudioState, type Transaction, type User } from "./model";
import { persistStudio, restoreStudio } from "./storage";
import { useAuth } from "@/features/auth/provider";
import { BILLING_CHANGED_EVENT } from "@/features/billing/model";
import { getP1AccessToken, recoverOrClearStaleP1Session } from "@/features/p1-local/auth";

export type StudioSyncAction =
  | { action: "change_plan"; userId: string; planId: string; reason?: string }
  | { action: "reset_tokens"; userId: string; reason?: string }
  | { action: "adjust_tokens"; userId: string; amount: number; reason: string }
  | { action: "update_user"; userId: string; name: string; email: string; planId: string; active: boolean }
  | { action: "update_plan"; plan: Plan }
  | { action: "consume_tokens"; amount: number; reason: string };

type RemoteStudioPayload = {
  role: "admin" | "creator";
  plans: Plan[];
  users: User[];
  transactions: Transaction[];
};

type Store = StudioState & {
  ready: boolean;
  error: boolean;
  serverSynced: boolean;
  commit: (update: (state: StudioState) => StudioState) => void;
  patchLocal: (update: (state: StudioState) => StudioState) => void;
  syncAction: (payload: StudioSyncAction) => Promise<void>;
  refreshFromServer: (options?: { force?: boolean }) => Promise<void>;
  resetStorage: () => void;
};

const PASSIVE_REFRESH_MIN_GAP_MS = 3_000;
const PASSIVE_POLL_INTERVAL_MS = 30_000;

function remoteSnapshotSignature(plans: Plan[], users: User[], transactions: Transaction[]): string {
  return JSON.stringify({ plans, users, transactions });
}

const Context = createContext<Store | null>(null);

async function fetchStudioSync(init?: RequestInit): Promise<Response | null> {
  const token = await getP1AccessToken();
  if (!token) return null;
  const run = (bearer: string) =>
    fetch("/api/studio/sync", {
      ...init,
      cache: "no-store",
      headers: {
        "content-type": "application/json",
        Authorization: `Bearer ${bearer}`,
        ...init?.headers,
      },
    });
  let res = await run(token);
  if (res.status === 401) {
    const fresh = await recoverOrClearStaleP1Session();
    if (!fresh) return res;
    res = await run(fresh);
  }
  return res;
}

export function StudioProvider({ children }: { children: ReactNode }) {
  const { account } = useAuth();
  const storageKey = account && !["demo", "admin-demo"].includes(account.id) ? `${STUDIO_KEY}.${account.id}` : STUDIO_KEY;
  const [state, setState] = useState(initialStudio);
  const current = useRef(state);
  const lastRemoteSig = useRef("");
  const refreshInFlight = useRef<Promise<void> | null>(null);
  const lastRefreshAt = useRef(0);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState(false);
  const [serverSynced, setServerSynced] = useState(false);

  const applyRemoteSnapshot = useCallback(
    (remote: RemoteStudioPayload) => {
      if (!account) return;
      const base = current.current;
      let next: StudioState;
      if (remote.role === "creator") {
        const me = remote.users[0];
        if (!me) return;
        const mappedUser: User = { ...me, id: "demo" };
        const mappedTxs: Transaction[] = remote.transactions.map(tx => ({ ...tx, userId: "demo" }));
        const nextPlans = remote.plans.length ? remote.plans : base.plans;
        const sig = remoteSnapshotSignature(nextPlans, [mappedUser], mappedTxs);
        if (sig === lastRemoteSig.current) {
          setError(false);
          setReady(true);
          setServerSynced(true);
          return;
        }
        lastRemoteSig.current = sig;
        next = {
          ...base,
          plans: nextPlans,
          users: [mappedUser],
          transactions: mappedTxs,
        };
        try {
          persistStudio(localStorage, account, { ...next, revision: base.revision + 1 });
          next = { ...next, revision: base.revision + 1 };
        } catch {
          // Bỏ qua conflict cục bộ; dữ liệu từ server luôn là nguồn chuẩn.
        }
      } else {
        const nextPlans = remote.plans.length ? remote.plans : base.plans;
        const sig = remoteSnapshotSignature(nextPlans, remote.users, remote.transactions);
        if (sig === lastRemoteSig.current) {
          setError(false);
          setReady(true);
          setServerSynced(true);
          return;
        }
        lastRemoteSig.current = sig;
        next = {
          ...base,
          plans: nextPlans,
          users: remote.users,
          transactions: remote.transactions,
        };
      }
      current.current = next;
      setState(next);
      setError(false);
      setReady(true);
      setServerSynced(true);
    },
    [account],
  );

  const refreshFromServer = useCallback(async (options?: { force?: boolean }) => {
    if (!account) return;
    const now = Date.now();
    if (!options?.force && now - lastRefreshAt.current < PASSIVE_REFRESH_MIN_GAP_MS) {
      return;
    }
    if (refreshInFlight.current) {
      return refreshInFlight.current;
    }
    lastRefreshAt.current = now;
    const task = (async () => {
      try {
        const res = await fetchStudioSync({ method: "GET" });
        if (!res || !res.ok) return;
        const data = (await res.json()) as RemoteStudioPayload;
        if (data && Array.isArray(data.plans) && Array.isArray(data.users)) {
          applyRemoteSnapshot(data);
        }
      } catch {
        // Giữ trạng thái local khi mất kết nối tạm thời
      } finally {
        refreshInFlight.current = null;
      }
    })();
    refreshInFlight.current = task;
    return task;
  }, [account, applyRemoteSnapshot]);

  useEffect(() => {
    let alive = true;
    const restore = () => {
      if (!alive) return;
      try {
        if (!account) return;
        const restored = restoreStudio(localStorage, account);
        current.current = restored;
        setState(restored);
        setError(false);
        setReady(true);
      } catch {
        setError(true);
        setReady(false);
      }
    };
    queueMicrotask(() => {
      restore();
      if (alive) void refreshFromServer({ force: true });
    });
    const sync = (event: StorageEvent) => {
      if ([storageKey, STUDIO_KEY, null].includes(event.key)) restore();
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") void refreshFromServer();
    };
    const onFocus = () => {
      void refreshFromServer();
    };
    const onBillingChanged = () => {
      void refreshFromServer({ force: true });
    };
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void refreshFromServer();
    }, PASSIVE_POLL_INTERVAL_MS);
    window.addEventListener("storage", sync);
    window.addEventListener("focus", onFocus);
    window.addEventListener(BILLING_CHANGED_EVENT, onBillingChanged);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      alive = false;
      window.clearInterval(timer);
      window.removeEventListener("storage", sync);
      window.removeEventListener("focus", onFocus);
      window.removeEventListener(BILLING_CHANGED_EVENT, onBillingChanged);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [account, storageKey, refreshFromServer]);

  const commit = useCallback((update: (state: StudioState) => StudioState) => {
    if (!ready || !account) throw new Error("storage");
    try {
      const next = { ...update(current.current), revision: current.current.revision + 1 };
      persistStudio(localStorage, account, next);
      current.current = next;
      lastRemoteSig.current = "";
      setState(next);
      setError(false);
    } catch {
      setError(true);
      throw new Error("storage");
    }
  }, [ready, account]);

  const patchLocal = useCallback((update: (state: StudioState) => StudioState) => {
    const next = update(current.current);
    current.current = next;
    lastRemoteSig.current = "";
    setState(next);
  }, []);

  const syncAction = useCallback(async (payload: StudioSyncAction): Promise<void> => {
    const res = await fetchStudioSync({
      method: "POST",
      body: JSON.stringify(payload),
    });
    if (!res) throw new Error("Chưa đăng nhập.");
    const body = (await res.json().catch(() => ({}))) as Partial<RemoteStudioPayload> & { detail?: string };
    if (!res.ok) {
      throw new Error(body.detail || `Không lưu được thay đổi (${res.status}).`);
    }
    if (Array.isArray(body.plans) && Array.isArray(body.users)) {
      lastRefreshAt.current = Date.now();
      applyRemoteSnapshot(body as RemoteStudioPayload);
    }
  }, [applyRemoteSnapshot]);

  const resetStorage = useCallback(() => {
    try {
      localStorage.removeItem(STUDIO_KEY);
      if (storageKey !== STUDIO_KEY) localStorage.removeItem(storageKey);
      if (!account) return;
      const restored = restoreStudio(localStorage, account);
      current.current = restored;
      lastRemoteSig.current = "";
      setState(restored);
      setError(false);
      setReady(true);
      void refreshFromServer({ force: true });
    } catch {
      setError(true);
      setReady(false);
    }
  }, [account, storageKey, refreshFromServer]);

  const value = useMemo<Store>(
    () => ({ ...state, ready, error, serverSynced, commit, patchLocal, syncAction, refreshFromServer, resetStorage }),
    [state, ready, error, serverSynced, commit, patchLocal, syncAction, refreshFromServer, resetStorage],
  );

  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useStudio() {
  const context = useContext(Context);
  if (!context) throw new Error("StudioProvider required");
  return context;
}
