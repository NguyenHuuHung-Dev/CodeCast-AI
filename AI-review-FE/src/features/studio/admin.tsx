"use client";
import Link from "next/link";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { usePathname } from "next/navigation";
import { useStudio } from "./provider";
import { usePreferences } from "./preferences";
import { Modal, Status } from "./common";
import { navigateAdminInstant } from "./admin-workspace";
import { useWorkspace } from "@/features/content-factory/workspace-provider";
import { latestKnowledge, type KnowledgeVersion } from "@/features/content-factory/model";
import type { Plan, User } from "./model";

export function AdminManagement({ view }: { view: "users" | "tokens" | "plans" }) {
  const store = useStudio();
  const { users, plans, transactions, ready, serverSynced, commit, patchLocal, syncAction, refreshFromServer } = store;
  const { t, number, date } = usePreferences();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [editUser, setEditUser] = useState<User | null>(null);
  const [editPlan, setEditPlan] = useState<Plan | null>(null);
  const [tokenUser, setTokenUser] = useState<User | null>(null);
  const [notice, setNotice] = useState("");
  const [actionError, setActionError] = useState("");
  const [busyUserId, setBusyUserId] = useState<string | null>(null);
  useEffect(() => {
    const onAdminSearch = (event: Event) => {
      const value = (event as CustomEvent<string>).detail;
      if (typeof value === "string") setQuery(value);
    };
    window.addEventListener("reviewlab:admin-search", onAdminSearch);
    return () => window.removeEventListener("reviewlab:admin-search", onAdminSearch);
  }, []);
  const title = view === "users" ? t("Người dùng", "Users") : view === "tokens" ? t("Quản lý token", "Token management") : t("Gói đăng ký", "Subscription plans");
  const planById = useMemo(() => new Map(plans.map(p => [p.id, p])), [plans]);
  const userById = useMemo(() => new Map(users.map(u => [u.id, u])), [users]);
  const userCountByPlan = useMemo(() => {
    const counts = new Map<string, number>();
    for (const u of users) counts.set(u.planId, (counts.get(u.planId) ?? 0) + 1);
    return counts;
  }, [users]);
  const filtered = useMemo(() => {
    const needle = query.toLowerCase();
    return users.filter(u => `${u.name} ${u.email}`.toLowerCase().includes(needle) && (filter === "all" || (filter === "active" ? u.active : !u.active)));
  }, [users, query, filter]);

  async function changeUserPlan(user: User, nextPlanId: string) {
    const nextPlan = planById.get(nextPlanId);
    if (!nextPlan || user.planId === nextPlanId) return;
    setActionError("");
    setBusyUserId(user.id);
    const reason = t(`Admin đổi gói sang ${nextPlan.name}`, `Admin changed plan to ${nextPlan.name}`);
    const delta = nextPlan.tokens - user.tokens;
    try {
      if (serverSynced) {
        patchLocal(s => ({
          ...s,
          users: s.users.map(u => u.id === user.id ? { ...u, planId: nextPlan.id, tokens: nextPlan.tokens } : u),
          transactions: delta !== 0
            ? [{ id: crypto.randomUUID(), userId: user.id, amount: delta, reason, createdAt: new Date().toISOString() }, ...s.transactions]
            : s.transactions,
        }));
        await syncAction({
          action: "change_plan",
          userId: user.id,
          planId: nextPlan.id,
          reason,
        });
      } else {
        commit(s => ({
          ...s,
          users: s.users.map(u => u.id === user.id ? { ...u, planId: nextPlan.id, tokens: nextPlan.tokens } : u),
          transactions: delta !== 0
            ? [{ id: crypto.randomUUID(), userId: user.id, amount: delta, reason, createdAt: new Date().toISOString() }, ...s.transactions]
            : s.transactions,
        }));
      }
      setNotice(t(`Đã chuyển ${user.name} sang gói ${nextPlan.name} (${number(nextPlan.tokens)} token).`, `Switched ${user.name} to ${nextPlan.name} (${number(nextPlan.tokens)} tokens).`));
    } catch (err) {
      if (serverSynced) void refreshFromServer({ force: true });
      setActionError(err instanceof Error ? err.message : t("Không chuyển được gói đăng ký.", "Could not switch subscription plan."));
    } finally {
      setBusyUserId(null);
    }
  }

  async function resetUserTokens(user: User) {
    const plan = planById.get(user.planId);
    const targetTokens = plan?.tokens ?? 2500;
    const planName = plan?.name ?? "Free";
    const delta = targetTokens - user.tokens;
    if (delta === 0) {
      setNotice(t(`${user.name} đang ở đủ hạn mức gói ${planName} (${number(targetTokens)} token).`, `${user.name} is already at the full ${planName} quota (${number(targetTokens)} tokens).`));
      return;
    }
    setActionError("");
    setBusyUserId(user.id);
    const reason = t(`Admin reset token theo gói ${planName}`, `Admin reset tokens to ${planName} quota`);
    try {
      if (serverSynced) {
        patchLocal(s => ({
          ...s,
          users: s.users.map(u => u.id === user.id ? { ...u, tokens: targetTokens } : u),
          transactions: [{ id: crypto.randomUUID(), userId: user.id, amount: delta, reason, createdAt: new Date().toISOString() }, ...s.transactions],
        }));
        await syncAction({
          action: "reset_tokens",
          userId: user.id,
          reason,
        });
      } else {
        commit(s => ({
          ...s,
          users: s.users.map(u => u.id === user.id ? { ...u, tokens: targetTokens } : u),
          transactions: [{ id: crypto.randomUUID(), userId: user.id, amount: delta, reason, createdAt: new Date().toISOString() }, ...s.transactions],
        }));
      }
      setNotice(t(`Đã reset token cho ${user.name} về ${number(targetTokens)} token (gói ${planName}).`, `Reset tokens for ${user.name} to ${number(targetTokens)} (${planName} plan).`));
    } catch (err) {
      if (serverSynced) void refreshFromServer({ force: true });
      setActionError(err instanceof Error ? err.message : t("Không reset được token.", "Could not reset tokens."));
    } finally {
      setBusyUserId(null);
    }
  }

  return <>{notice && <p className="studio-message" role="status">{notice}</p>}{actionError && <p className="studio-error" role="alert">{actionError}</p>}
    {view === "plans" ? <div className="plans-grid">{plans.map(plan => <article className="plan-card" key={plan.id}><div className="section-line"><h2>{plan.name}</h2><Status active={plan.active} /></div><div className="plan-price">{number(plan.price)}<span> VND / {t("tháng", "month")}</span></div><p><strong>{number(plan.tokens)}</strong> token / {t("tháng", "month")}</p><p className="field-hint">{number(userCountByPlan.get(plan.id) ?? 0)} {t("người dùng", "users")}</p><button type="button" className="secondary-button" disabled={!ready} onClick={() => setEditPlan(plan)}>{t("Chỉnh sửa gói", "Edit plan")}</button></article>)}</div> : <>
      <div className="list-toolbar"><span>{number(filtered.length)} {t("người dùng", "users")}</span><div className="toolbar-controls"><label className="search-label"><span className="sr-only">{t("Tìm người dùng", "Search users")}</span><input type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder={t("Tìm tên hoặc email…", "Search name or email…")} /></label><label><span className="sr-only">{t("Lọc trạng thái", "Filter status")}</span><select aria-label={t("Lọc trạng thái", "Filter status")} value={filter} onChange={e => setFilter(e.target.value)}><option value="all">{t("Tất cả trạng thái", "All statuses")}</option><option value="active">{t("Hoạt động", "Active")}</option><option value="paused">{t("Tạm dừng", "Paused")}</option></select></label></div></div>
      <div className="studio-table-wrap" tabIndex={0} role="region" aria-label={title}><table className="studio-table"><thead><tr><th>{t("Người dùng", "User")}</th><th>{t("Gói đăng ký", "Plan")}</th><th>{t("Số dư token", "Token balance")}</th><th>{t("Trạng thái", "Status")}</th><th><span className="sr-only">{t("Thao tác", "Actions")}</span></th></tr></thead><tbody>{filtered.map(user => {
        const currentPlan = planById.get(user.planId);
        const quota = currentPlan?.tokens ?? 2500;
        const rowBusy = busyUserId === user.id;
        return <tr key={user.id}>
          <td><strong>{user.name}</strong><small>{user.email}</small></td>
          <td>
            {view === "users" ? (
              <select
                className="admin-plan-select"
                aria-label={t(`Đổi gói cho ${user.name}`, `Change plan for ${user.name}`)}
                disabled={!ready || rowBusy}
                value={user.planId}
                onChange={e => void changeUserPlan(user, e.target.value)}
              >
                {plans.map(p => (
                  <option key={p.id} value={p.id} disabled={!p.active && p.id !== user.planId}>
                    {p.name}{!p.active ? t(" · Tạm dừng", " · Paused") : ""}
                  </option>
                ))}
              </select>
            ) : currentPlan?.name}
          </td>
          <td className="numeric">
            <span>{number(user.tokens)}</span>
            <small className="admin-token-quota">/ {number(quota)}</small>
          </td>
          <td><Status active={user.active} /></td>
          <td>
            <div className="admin-row-actions">
              <button
                type="button"
                className="admin-reset-button"
                disabled={!ready || rowBusy}
                onClick={() => void resetUserTokens(user)}
                title={t(`Đặt lại về hạn mức ${number(quota)} token`, `Reset to ${number(quota)} plan quota`)}
              >
                {t("Reset token", "Reset tokens")}
              </button>
              <button type="button" className="text-button" disabled={!ready || rowBusy} onClick={() => view === "tokens" ? setTokenUser(user) : setEditUser(user)}>
                {view === "tokens" ? t("Điều chỉnh", "Adjust") : t("Chỉnh sửa", "Edit")}
              </button>
            </div>
          </td>
        </tr>;
      })}{!filtered.length && <tr><td colSpan={5} className="table-empty">{t("Không tìm thấy người dùng", "No matching users")}</td></tr>}</tbody></table></div>
      {view === "tokens" && <section className="ledger-section"><div className="section-line"><h2>{t("Lịch sử giao dịch", "Transaction history")}</h2><span>{number(transactions.length)} {t("giao dịch", "transactions")}</span></div><div className="studio-table-wrap" tabIndex={0} role="region" aria-label={t("Giao dịch token", "Token transactions")}><table className="studio-table"><thead><tr><th>{t("Thời gian", "Time")}</th><th>{t("Người dùng", "User")}</th><th>{t("Thay đổi", "Change")}</th><th>{t("Lý do", "Reason")}</th></tr></thead><tbody>{transactions.map(tx => <tr key={tx.id}><td>{date(tx.createdAt)}</td><td>{userById.get(tx.userId)?.name ?? tx.userId}</td><td className={tx.amount > 0 ? "positive-text numeric" : "numeric"}>{tx.amount > 0 ? "+" : ""}{number(tx.amount)}</td><td>{tx.reason}</td></tr>)}{!transactions.length && <tr><td colSpan={4} className="table-empty">{t("Chưa có giao dịch token", "No token transactions yet")}</td></tr>}</tbody></table></div></section>}
    </>}
    {editUser && <UserEditor user={editUser} plans={plans} close={() => setEditUser(null)} save={async user => {
      const prev = users.find(u => u.id === user.id);
      const planChanged = prev && prev.planId !== user.planId;
      const nextPlan = plans.find(p => p.id === user.planId);
      if (serverSynced) {
        await syncAction({
          action: "update_user",
          userId: user.id,
          name: user.name,
          email: user.email,
          planId: user.planId,
          active: user.active,
        });
      } else {
        commit(s => {
          const current = s.users.find(u => u.id === user.id);
          const nextTokens = planChanged && nextPlan ? nextPlan.tokens : (current?.tokens ?? user.tokens);
          const delta = current ? nextTokens - current.tokens : 0;
          return {
            ...s,
            users: s.users.map(u => u.id === user.id ? { ...user, tokens: nextTokens } : u),
            transactions: planChanged && nextPlan && delta !== 0
              ? [{ id: crypto.randomUUID(), userId: user.id, amount: delta, reason: t(`Admin đổi gói sang ${nextPlan.name}`, `Admin changed plan to ${nextPlan.name}`), createdAt: new Date().toISOString() }, ...s.transactions]
              : s.transactions,
          };
        });
      }
      setEditUser(null);
      setNotice(planChanged && nextPlan
        ? t(`Đã lưu thông tin và chuyển ${user.name} sang gói ${nextPlan.name}.`, `Saved details and switched ${user.name} to ${nextPlan.name}.`)
        : t("Đã lưu thông tin người dùng.", "User details saved."));
    }} />}
    {tokenUser && <TokenEditor user={users.find(u => u.id === tokenUser.id) ?? tokenUser} close={() => setTokenUser(null)} save={async (amount, reason) => {
      if (serverSynced) {
        await syncAction({ action: "adjust_tokens", userId: tokenUser.id, amount, reason });
      } else {
        commit(s => {
          const user = s.users.find(u => u.id === tokenUser.id)!;
          if (user.tokens + amount < 0 || !Number.isSafeInteger(user.tokens + amount)) throw new Error("balance");
          return {
            ...s,
            users: s.users.map(u => u.id === user.id ? { ...u, tokens: u.tokens + amount } : u),
            transactions: [{ id: crypto.randomUUID(), userId: user.id, amount, reason, createdAt: new Date().toISOString() }, ...s.transactions],
          };
        });
      }
      setTokenUser(null);
      setNotice(t("Đã cập nhật số dư token.", "Token balance updated."));
    }} />}
    {editPlan && <PlanEditor plan={editPlan} close={() => setEditPlan(null)} save={async plan => {
      if (serverSynced) {
        await syncAction({ action: "update_plan", plan });
      } else {
        commit(s => ({ ...s, plans: s.plans.map(p => p.id === plan.id ? plan : p) }));
      }
      setEditPlan(null);
      setNotice(t("Đã lưu gói đăng ký. Số dư hiện tại của người dùng được giữ nguyên.", "Plan saved. Existing user balances are preserved."));
    }} />}
  </>;
}

function UserEditor({ user, plans, close, save }: { user: User; plans: Plan[]; close: () => void; save: (user: User) => Promise<void> | void }) {
  const { t } = usePreferences(); const [draft, setDraft] = useState(user); const [error, setError] = useState(""); const [saving, setSaving] = useState(false);
  async function submit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    try { await save({ ...draft, name: draft.name.trim(), email: draft.email.trim() }); }
    catch (err) { setError(err instanceof Error ? err.message : t("Không lưu được thay đổi. Tải lại và thử lại.", "Could not save changes. Reload and retry.")); }
    finally { setSaving(false); }
  }
  return <Modal title={t("Thông tin người dùng", "User details")} close={close}><form className="editor-form" onSubmit={submit}><label>{t("Họ tên", "Full name")}<input required value={draft.name} onChange={e => setDraft({ ...draft, name: e.target.value })} /></label><label>Email<input type="email" required value={draft.email} onChange={e => setDraft({ ...draft, email: e.target.value })} /></label><label>{t("Gói đăng ký", "Subscription plan")}<select aria-label={t("Gói đăng ký", "Subscription plan")} value={draft.planId} onChange={e => setDraft({ ...draft, planId: e.target.value })}>{plans.map(p => <option key={p.id} value={p.id} disabled={!p.active && p.id !== user.planId}>{p.name}{!p.active ? t(" · Tạm dừng", " · Paused") : ""}</option>)}</select></label><label>{t("Trạng thái", "Status")}<select aria-label={t("Trạng thái", "Status")} value={draft.active ? "active" : "paused"} onChange={e => setDraft({ ...draft, active: e.target.value === "active" })}><option value="active">{t("Hoạt động", "Active")}</option><option value="paused">{t("Tạm dừng", "Paused")}</option></select></label>{error && <p role="alert" className="studio-error">{error}</p>}<div className="dialog-actions"><button type="button" className="secondary-button" onClick={close}>{t("Hủy", "Cancel")}</button><button className="primary-button" disabled={!draft.name.trim() || saving}>{t("Lưu thay đổi", "Save changes")}</button></div></form></Modal>;
}
function TokenEditor({ user, close, save }: { user: User; close: () => void; save: (amount: number, reason: string) => Promise<void> | void }) {
  const { t, number } = usePreferences(); const [amount, setAmount] = useState(""); const [reason, setReason] = useState(""); const [error, setError] = useState(""); const [saving, setSaving] = useState(false);
  const change = Number(amount); const valid = amount.trim() !== "" && Number.isSafeInteger(change) && change !== 0 && user.tokens + change >= 0 && Number.isSafeInteger(user.tokens + change) && reason.trim() !== "";
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!valid) return;
    setSaving(true);
    setError("");
    try { await save(change, reason.trim()); }
    catch (err) { setError(err instanceof Error ? err.message : t("Không cập nhật được số dư. Tải lại và thử lại.", "Could not update the balance. Reload and retry.")); }
    finally { setSaving(false); }
  }
  return <Modal title={t("Điều chỉnh token", "Adjust tokens")} close={close}><p className="dialog-description">{user.name} · {t("Số dư", "Balance")}: {number(user.tokens)} token</p><form className="editor-form" onSubmit={submit}><label>{t("Số token thay đổi", "Token adjustment")}<input type="number" step="1" required value={amount} onChange={e => setAmount(e.target.value)} placeholder="+500 / -100" /></label><p className="field-hint">{t("Nhập số dương để cộng, số âm để trừ.", "Enter a positive number to add, a negative number to deduct.")}</p><label>{t("Lý do", "Reason")}<textarea aria-label={t("Lý do", "Reason")} required rows={3} value={reason} onChange={e => setReason(e.target.value)} /></label>{amount && <p className={user.tokens + change < 0 ? "studio-error" : "studio-message"}>{t("Số dư sau điều chỉnh", "Balance after adjustment")}: {number(user.tokens + change)}</p>}{error && <p role="alert" className="studio-error">{error}</p>}<div className="dialog-actions"><button type="button" className="secondary-button" onClick={close}>{t("Hủy", "Cancel")}</button><button className="primary-button" disabled={!valid || saving}>{t("Lưu điều chỉnh", "Save adjustment")}</button></div></form></Modal>;
}
function PlanEditor({ plan, close, save }: { plan: Plan; close: () => void; save: (plan: Plan) => Promise<void> | void }) {
  const { t } = usePreferences(); const [draft, setDraft] = useState(plan); const [error, setError] = useState(""); const [saving, setSaving] = useState(false);
  async function submit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    try { await save({ ...draft, name: draft.name.trim() }); }
    catch (err) { setError(err instanceof Error ? err.message : t("Không lưu được gói. Tải lại và thử lại.", "Could not save the plan. Reload and retry.")); }
    finally { setSaving(false); }
  }
  return <Modal title={t("Chỉnh sửa gói", "Edit plan")} close={close}><form className="editor-form" onSubmit={submit}><label>{t("Tên gói", "Plan name")}<input required value={draft.name} onChange={e => setDraft({ ...draft, name: e.target.value })} /></label><label>{t("Giá tháng (VND)", "Monthly price (VND)")}<input required type="number" min={0} step={1} value={draft.price} onChange={e => setDraft({ ...draft, price: Number(e.target.value) })} /></label><label>{t("Token mỗi tháng", "Monthly tokens")}<input required type="number" min={0} step={1} value={draft.tokens} onChange={e => setDraft({ ...draft, tokens: Number(e.target.value) })} /></label><label>{t("Trạng thái", "Status")}<select aria-label={t("Trạng thái", "Status")} value={draft.active ? "active" : "paused"} onChange={e => setDraft({ ...draft, active: e.target.value === "active" })}><option value="active">{t("Hoạt động", "Active")}</option><option value="paused">{t("Tạm dừng", "Paused")}</option></select></label>{error && <p role="alert" className="studio-error">{error}</p>}<div className="dialog-actions"><button type="button" className="secondary-button" onClick={close}>{t("Hủy", "Cancel")}</button><button className="primary-button" disabled={!draft.name.trim() || saving}>{t("Lưu thay đổi", "Save changes")}</button></div></form></Modal>;
}

export function AdminPkb() {
  const pathname = usePathname();
  const { projects, ready, storageError } = useWorkspace(); const { t, number } = usePreferences();
  const [query, setQuery] = useState(""); const [status, setStatus] = useState("all");
  const filtered = useMemo(() => projects.filter(p => `${p.name} ${p.url}`.toLowerCase().includes(query.toLowerCase()) && (status === "all" || latestKnowledge(p)?.status === status)), [projects, query, status]);
  return <>{storageError && <p role="alert" className="studio-error">{t("Không đọc được PKB đã lưu. Tải lại trang để thử lại.", "Could not read saved knowledge bases. Reload to retry.")}</p>}<div className="list-toolbar"><span>{number(filtered.length)} PKB</span><div className="toolbar-controls"><label className="search-label"><span className="sr-only">{t("Tìm PKB", "Search PKB")}</span><input type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder={t("Tìm sản phẩm hoặc link…", "Search product or link…")} /></label><label><span className="sr-only">{t("Lọc trạng thái", "Filter status")}</span><select aria-label={t("Lọc trạng thái", "Filter status")} value={status} onChange={e => setStatus(e.target.value)}><option value="all">{t("Tất cả trạng thái", "All statuses")}</option>{["draft", "in_review", "approved", "rejected"].map(s => <option key={s} value={s}>{pkbStatus(s, t)}</option>)}</select></label></div></div><div className="studio-table-wrap" tabIndex={0} role="region" aria-label="PKB"><table className="studio-table"><thead><tr><th>{t("Sản phẩm", "Product")}</th><th>{t("Nguồn", "Source")}</th><th>{t("Phiên bản", "Version")}</th><th>{t("Trạng thái", "Status")}</th><th /></tr></thead><tbody>{filtered.map(p => <tr key={p.id}><td><strong>{p.name}</strong></td><td className="source-cell">{p.url}</td><td>v{latestKnowledge(p)?.version ?? "—"}</td><td><span className={`studio-status ${latestKnowledge(p)?.status === "approved" ? "positive" : "muted"}`}>{pkbStatus(latestKnowledge(p)?.status ?? "draft", t)}</span></td><td><Link className="text-button" prefetch={false} href={`/admin/pkb/${p.id}`} onClick={event => { if (event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) { event.preventDefault(); navigateAdminInstant(`/admin/pkb/${p.id}`, pathname); } }}>{t("Xem chi tiết", "View details")}</Link></td></tr>)}{!filtered.length && <tr><td colSpan={5} className="table-empty">{ready ? t("Không tìm thấy PKB", "No matching knowledge bases") : t("Đang tải…", "Loading…")}</td></tr>}</tbody></table></div></>;
}
export function AdminPkbDetail({ id }: { id: string }) {
  const pathname = usePathname();
  const { projects, ready } = useWorkspace(); const { t, date, number } = usePreferences(); const [version, setVersion] = useState<number | null>(null);
  const product = projects.find(p => p.id === id); const pkb = product?.knowledge.find(v => v.version === version) ?? (product ? latestKnowledge(product) : undefined);
  if (!ready) return <p role="status">{t("Đang tải…", "Loading…")}</p>;
  if (!product || !pkb) return <div className="studio-empty"><h1>{t("Không tìm thấy PKB", "Knowledge base not found")}</h1><Link className="secondary-button" prefetch={false} href="/admin/pkb" onClick={event => { if (event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) { event.preventDefault(); navigateAdminInstant("/admin/pkb", pathname); } }}>{t("Về danh sách", "Back to list")}</Link></div>;
  const labels: Record<string, string> = { description: t("Mô tả", "Description"), features: t("Tính năng", "Features"), useCases: t("Tình huống sử dụng", "Use cases"), audiences: t("Đối tượng", "Audience"), usp: t("Điểm khác biệt", "Unique value"), limitations: t("Hạn chế", "Limitations"), brand: t("Thương hiệu", "Brand"), models: t("Mô hình", "Models"), approvedClaims: t("Thông tin được xác nhận", "Verified claims"), forbiddenClaims: t("Thông tin cần tránh", "Claims to avoid") };
  return <><Link href="/admin/pkb" prefetch={false} className="back-link" onClick={event => { if (event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) { event.preventDefault(); navigateAdminInstant("/admin/pkb", pathname); } }}>← {t("Danh sách PKB", "Knowledge bases")}</Link><div className="pkb-detail-bar"><strong>{product.name}</strong><label>{t("Phiên bản", "Version")}<select aria-label={t("Phiên bản", "Version")} value={pkb.version} onChange={e => setVersion(Number(e.target.value))}>{product.knowledge.map(v => <option key={v.version} value={v.version}>v{v.version} · {pkbStatus(v.status, t)}</option>)}</select></label></div><div className="pkb-detail-layout"><section className="pkb-facts"><div className="section-line"><h2>{t("Thông tin sản phẩm", "Product information")}</h2><span className="studio-status muted">{pkbStatus(pkb.status, t)}</span></div>{Object.entries(pkb.data.facts).filter(([, fact]) => fact.value.trim()).map(([key, fact]) => <div className="fact-row" key={key}><h3>{labels[key] ?? key}</h3><p>{fact.value}</p>{fact.sourceId && <small>{t("Nguồn", "Source")}: {fact.sourceId}</small>}</div>)}</section><aside className="pkb-sources"><h2>{t("Nguồn dữ liệu", "Sources")}</h2>{pkb.sources.map(source => <div className="source-item" key={source.id}><strong>{source.pageType}</strong><a href={source.url} target="_blank" rel="noreferrer">{source.url}</a><small>{t("Nguồn mẫu", "Sample source")}</small></div>)}<h2>{t("Giá & gói", "Pricing & plans")}</h2>{pkb.data.pricing.plans.map((plan, index) => <div className="source-item" key={index}><strong>{plan.name}</strong><p>{plan.priceText}</p><small>{t("Giá mẫu", "Sample pricing")} · {pkb.data.pricing.currency}</small></div>)}<h2>{t("Lịch sử phiên bản", "Version history")}</h2>{product.knowledge.map((v: KnowledgeVersion) => <div className="source-item" key={v.version}><strong>v{number(v.version)} · {pkbStatus(v.status, t)}</strong><small>{date(v.updatedAt)}</small></div>)}</aside></div></>;
}
function pkbStatus(status: string, t: (vi: string, en: string) => string) { return ({ draft: t("Bản nháp", "Draft"), in_review: t("Đang review", "In review"), approved: t("Đã duyệt", "Approved"), rejected: t("Từ chối", "Rejected") })[status as "draft"] ?? status; }
