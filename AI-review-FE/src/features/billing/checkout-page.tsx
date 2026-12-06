"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  CreditCard,
  ExternalLink,
  Globe,
  QrCode,
  RefreshCw,
} from "lucide-react";
import { usePreferences } from "@/features/studio/preferences";
import { useStudio } from "@/features/studio/provider";
import { initialStudio } from "@/features/studio/model";
import {
  calculateCustomTokenPricing,
  findBillingPlan,
  findCreditPack,
  formatUsdFromCents,
  totalPackCredits,
  type BillingKind,
  type BillingProvider,
} from "./catalog";
import {
  createBillingCheckout,
  fetchBillingOrderById,
  fetchBillingOverview,
  triggerOrderAction,
} from "./client";
import type { BillingOrder, BillingOverviewResponse } from "./model";
import "./billing.css";

function SandboxQrSvg({ seed }: { seed: string }) {
  const size = 21;
  const cells = useMemo(() => {
    let hash = 2166136261;
    for (let i = 0; i < seed.length; i += 1) {
      hash ^= seed.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    const filled: Array<[number, number]> = [];
    const inFinder = (r: number, c: number) =>
      (r < 7 && c < 7) || (r < 7 && c >= size - 7) || (r >= size - 7 && c < 7);
    for (let r = 0; r < size; r += 1) {
      for (let c = 0; c < size; c += 1) {
        if (inFinder(r, c)) {
          const lr = r < 7 ? r : r - (size - 7);
          const lc = c < 7 ? c : c - (size - 7);
          const border = lr === 0 || lr === 6 || lc === 0 || lc === 6;
          const center = lr >= 2 && lr <= 4 && lc >= 2 && lc <= 4;
          if (border || center) filled.push([c, r]);
        } else {
          hash ^= (r * 31 + c * 17) & 0xff;
          hash = Math.imul(hash, 16777619);
          if ((hash >>> 0) % 2 === 0) filled.push([c, r]);
        }
      }
    }
    return filled;
  }, [seed]);

  return (
    <svg viewBox={`0 0 ${size} ${size}`} role="img" aria-label="PayOS VietQR Sandbox">
      <rect width={size} height={size} fill="#ffffff" />
      {cells.map(([x, y]) => (
        <rect key={`${x}-${y}`} x={x} y={y} width={1} height={1} fill="#0f172a" />
      ))}
    </svg>
  );
}

type ResolvedCheckoutSelection = {
  kind: BillingKind;
  itemId: string;
  itemName: string;
  creditsToGrant: number;
  priceVnd: number;
  priceUsdCents: number;
  customTokens?: number;
};

export function BillingCheckoutPage() {
  const { t, number } = usePreferences();
  const studio = useStudio();
  const searchParams = useSearchParams();

  const orderIdParam = searchParams.get("orderId")?.trim() || "";
  const resultParam = searchParams.get("result")?.trim() || "";
  const kindParam = searchParams.get("kind")?.trim() || "";
  const itemIdParam = searchParams.get("itemId")?.trim() || "";
  const tokensParam = Number(searchParams.get("tokens") || 0);

  const [provider, setProvider] = useState<BillingProvider>("payos");
  const [overview, setOverview] = useState<BillingOverviewResponse | null>(null);
  const [order, setOrder] = useState<BillingOrder | null>(null);
  const [creating, setCreating] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const studioUser = studio.users.find(u => u.id === "demo") ?? studio.users[0] ?? initialStudio.users[0];

  const selection = useMemo<ResolvedCheckoutSelection | null>(() => {
    if (kindParam === "plan_upgrade") {
      const plan = findBillingPlan(itemIdParam);
      if (!plan || plan.priceVnd <= 0) return null;
      return {
        kind: "plan_upgrade",
        itemId: plan.id,
        itemName: plan.name,
        creditsToGrant: plan.monthlyCredits,
        priceVnd: plan.priceVnd,
        priceUsdCents: plan.priceUsdCents,
      };
    }
    if (kindParam === "credit_pack") {
      if (itemIdParam === "custom") {
        const custom = calculateCustomTokenPricing(tokensParam);
        if (!custom) return null;
        return {
          kind: "credit_pack",
          itemId: "custom",
          itemName: `${number(custom.tokens)} token`,
          creditsToGrant: custom.tokens,
          priceVnd: custom.priceVnd,
          priceUsdCents: custom.priceUsdCents,
          customTokens: custom.tokens,
        };
      }
      const pack = findCreditPack(itemIdParam);
      if (!pack) return null;
      return {
        kind: "credit_pack",
        itemId: pack.id,
        itemName: pack.name,
        creditsToGrant: totalPackCredits(pack),
        priceVnd: pack.priceVnd,
        priceUsdCents: pack.priceUsdCents,
      };
    }
    return null;
  }, [kindParam, itemIdParam, tokensParam, number]);

  const loadOverview = useCallback(async () => {
    try {
      const data = await fetchBillingOverview();
      setOverview(data);
    } catch {
      // Giữ trạng thái hiện tại
    }
  }, []);

  useEffect(() => {
    let alive = true;
    void fetchBillingOverview()
      .then(data => {
        if (alive) setOverview(data);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (!orderIdParam) return;
    let alive = true;
    void (async () => {
      try {
        if (resultParam === "cancel" || resultParam === "success") {
          const res = await triggerOrderAction(orderIdParam, resultParam === "cancel" ? "cancel" : "verify");
          if (!alive) return;
          setOrder(res.order);
          setProvider(res.order.provider);
          if (res.order.status === "paid") {
            await studio.refreshFromServer();
            await loadOverview();
          }
          return;
        }
        const res = await fetchBillingOrderById(orderIdParam);
        if (!alive) return;
        setOrder(res.order);
        setProvider(res.order.provider);
      } catch (err) {
        if (alive) {
          setError(err instanceof Error ? err.message : t("Không tải được đơn hàng.", "Could not load order."));
        }
      }
    })();
    return () => {
      alive = false;
    };
  }, [orderIdParam, resultParam, loadOverview, studio, t]);

  useEffect(() => {
    if (!order || order.status !== "pending" || order.mode === "sandbox_sim") return;
    const timer = window.setInterval(() => {
      void triggerOrderAction(order.id, "verify")
        .then(async res => {
          if (res.order.status !== "pending") {
            setOrder(res.order);
            if (res.order.status === "paid") {
              await studio.refreshFromServer();
              await loadOverview();
            }
          }
        })
        .catch(() => {});
    }, 3000);
    return () => window.clearInterval(timer);
  }, [order, loadOverview, studio]);

  function applyLocalFallbackBalance(paidOrder: BillingOrder) {
    if (studio.serverSynced) return;
    studio.commit(prev => ({
      ...prev,
      users: prev.users.map(u =>
        u.id === "demo"
          ? {
              ...u,
              planId: paidOrder.kind === "plan_upgrade" ? paidOrder.itemId : u.planId,
              tokens: u.tokens + paidOrder.creditsToGrant,
            }
          : u,
      ),
      transactions: [
        {
          id: paidOrder.id,
          userId: "demo",
          amount: paidOrder.creditsToGrant,
          reason: `${paidOrder.itemName} (${paidOrder.provider === "payos" ? "PayOS" : "Polar"})`,
          createdAt: new Date().toISOString(),
        },
        ...prev.transactions,
      ],
    }));
  }

  async function createOrderForProvider() {
    if (!selection) return;
    setCreating(true);
    setError("");
    setNotice("");
    try {
      const res = await createBillingCheckout({
        kind: selection.kind,
        itemId: selection.itemId,
        provider,
        customTokens: selection.customTokens,
      });
      setOrder(res.order);
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("Không tạo được phiên thanh toán.", "Could not create checkout."));
    } finally {
      setCreating(false);
    }
  }

  async function handleOrderAction(action: "verify" | "simulate_paid" | "simulate_fail" | "cancel") {
    if (!order) return;
    setActionBusy(true);
    setError("");
    try {
      const res = await triggerOrderAction(order.id, action);
      setOrder(res.order);
      if (res.order.status === "paid") {
        applyLocalFallbackBalance(res.order);
        await studio.refreshFromServer();
        await loadOverview();
        setNotice(`${t("Thanh toán thành công!", "Payment Successful!")} +${number(res.order.creditsToGrant)} token`);
      } else if (action === "cancel") {
        setNotice(t("Đơn hàng đã được hủy.", "Order cancelled."));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : t("Thao tác không thành công.", "Action failed."));
    } finally {
      setActionBusy(false);
    }
  }

  const currentTokens = overview?.account.totalCredits ?? studioUser.tokens;
  const currentPlanName = overview?.account.planName ?? (findBillingPlan(studioUser.planId)?.name ?? "Free");
  const activeItemName = order?.itemName ?? selection?.itemName ?? "";
  const activeCredits = order?.creditsToGrant ?? selection?.creditsToGrant ?? 0;
  const activeKind = order?.kind ?? selection?.kind ?? "credit_pack";
  const displayAmount = order
    ? order.currency === "VND"
      ? `${number(order.amount)}đ`
      : `${formatUsdFromCents(order.amount)} USD`
    : selection
      ? provider === "payos"
        ? `${number(selection.priceVnd)}đ`
        : `${formatUsdFromCents(selection.priceUsdCents)} USD`
      : "—";

  return (
    <>
      <header className="billing-standalone-nav">
        <div className="billing-standalone-left">
          <Link href="/" className="billing-standalone-brand">
            reviewlab<span>.</span>
          </Link>
        </div>
        <div className="billing-standalone-right">
          <span className="billing-nav-balance">
            <span>{number(currentTokens)} token</span>
            <span>·</span>
            <b>{currentPlanName}</b>
          </span>
        </div>
      </header>

      <main id="main-content" className="checkout-page" tabIndex={-1}>
        <Link href="/billing" className="checkout-back">
          <ArrowLeft size={15} aria-hidden="true" />
          <span>{t("Quay lại bảng giá", "Back to pricing")}</span>
        </Link>
        {!selection && !order && !orderIdParam ? (
          <div className="checkout-card">
            <h2>{t("Chưa chọn gói hoặc số lượng Token", "No plan or token amount selected")}</h2>
            <div>
              <Link href="/billing" className="primary-button" style={{ textDecoration: "none" }}>
                <span>{t("Chọn gói hoặc mua Token", "Choose a plan or buy Tokens")}</span>
                <ArrowRight size={15} aria-hidden="true" />
              </Link>
            </div>
          </div>
        ) : (
          <>
            <div className="checkout-header">
              <h1>{t("Thanh toán", "Checkout")}</h1>
            </div>

            {notice && (
              <p className="studio-message" role="status">
                {notice}
              </p>
            )}
            {error && (
              <p className="studio-error" role="alert">
                {error}
              </p>
            )}

            <div className="checkout-layout">
              <div className="checkout-card">
                {order?.status === "paid" ? (
                  <div className="billing-success-panel">
                    <div className="billing-success-title">
                      <CheckCircle2 size={20} aria-hidden="true" />
                      <span>{t("Thanh toán thành công!", "Payment Successful!")}</span>
                    </div>
                    <p className="billing-card-desc">
                      #{order.orderCode} · {order.itemName} · +{number(order.creditsToGrant)} token
                    </p>
                    <div className="billing-sandbox-btns">
                      <Link href="/creator/create" className="primary-button" style={{ textDecoration: "none" }}>
                        <span>{t("Quay lại Studio", "Back to Studio")}</span>
                        <ArrowRight size={15} aria-hidden="true" />
                      </Link>
                      <Link href="/billing#history" className="secondary-button" style={{ textDecoration: "none" }}>
                        {t("Lịch sử giao dịch", "Order History")}
                      </Link>
                    </div>
                  </div>
                ) : !order || order.status === "cancelled" || order.status === "failed" || order.status === "expired" ? (
                  <>
                    <h2>{t("Chọn phương thức thanh toán", "Select payment method")}</h2>
                    <div className="checkout-gateway-list" role="radiogroup" aria-label={t("Cổng thanh toán", "Payment gateway")}>
                      <button
                        type="button"
                        role="radio"
                        aria-checked={provider === "payos"}
                        className={`checkout-gateway-option${provider === "payos" ? " active" : ""}`}
                        onClick={() => setProvider("payos")}
                      >
                        <div className="checkout-gateway-top">
                          <span className="checkout-gateway-title">
                            <QrCode size={16} aria-hidden="true" />
                            <span>PayOS · VietQR</span>
                          </span>
                          <span className="billing-badge">VND</span>
                        </div>
                        <span className="checkout-gateway-desc">
                          {t("Chuyển khoản ngân hàng qua mã QR (trong nước).", "Domestic bank transfer via VietQR.")}
                        </span>
                        {selection && (
                          <span className="checkout-gateway-price">{number(selection.priceVnd)}đ</span>
                        )}
                      </button>

                      <button
                        type="button"
                        role="radio"
                        aria-checked={provider === "polar"}
                        className={`checkout-gateway-option${provider === "polar" ? " active" : ""}`}
                        onClick={() => setProvider("polar")}
                      >
                        <div className="checkout-gateway-top">
                          <span className="checkout-gateway-title">
                            <Globe size={16} aria-hidden="true" />
                            <span>Polar · Global</span>
                          </span>
                          <span className="billing-badge">USD</span>
                        </div>
                        <span className="checkout-gateway-desc">
                          {t("Thẻ Visa / Mastercard quốc tế (Sandbox).", "International Visa / Mastercard (Sandbox).")}
                        </span>
                        {selection && (
                          <span className="checkout-gateway-price">{formatUsdFromCents(selection.priceUsdCents)} USD</span>
                        )}
                      </button>
                    </div>

                    <button
                      type="button"
                      className="primary-button"
                      style={{ width: "100%", justifyContent: "center" }}
                      disabled={creating || !selection}
                      onClick={() => void createOrderForProvider()}
                    >
                      <span>
                        {creating
                          ? t("Đang khởi tạo…", "Starting checkout…")
                          : `${t("Thanh toán", "Pay")} ${displayAmount}`}
                      </span>
                      <ArrowRight size={15} aria-hidden="true" />
                    </button>
                  </>
                ) : (
                  <>
                    <div className="billing-card-head">
                      <h2>
                        {order.provider === "payos"
                          ? "PayOS · VietQR (Sandbox)"
                          : "Polar · Global (Sandbox)"}
                      </h2>
                      <span className="billing-status-pill is-pending">
                        {t("Đang chờ", "Pending")}
                      </span>
                    </div>

                    {order.provider === "payos" ? (
                      <div className="billing-qr-panel">
                        <div className="billing-qr-frame">
                          {order.mode !== "sandbox_sim" && order.bankInfo?.bin && order.bankInfo?.accountNumber ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={`https://img.vietqr.io/image/${encodeURIComponent(order.bankInfo.bin)}-${encodeURIComponent(order.bankInfo.accountNumber)}-compact2.png?amount=${order.amount}&addInfo=${encodeURIComponent(order.bankInfo.transferContent)}`}
                              alt="VietQR PayOS"
                            />
                          ) : (
                            <SandboxQrSvg seed={`${order.orderCode}-${order.qrCode}`} />
                          )}
                        </div>
                        <div className="billing-bank-list">
                          <div className="billing-bank-row">
                            <span>{t("Mã đơn", "Order")}</span>
                            <strong>#{order.orderCode}</strong>
                          </div>
                          <div className="billing-bank-row">
                            <span>{t("Ngân hàng", "Bank")}</span>
                            <strong>{order.bankInfo?.bankName ?? "MB Bank (Sandbox)"}</strong>
                          </div>
                          <div className="billing-bank-row">
                            <span>{t("Số tài khoản", "Account")}</span>
                            <strong>{order.bankInfo?.accountNumber ?? "0999888777"}</strong>
                          </div>
                          <div className="billing-bank-row">
                            <span>{t("Chủ tài khoản", "Recipient")}</span>
                            <strong>{order.bankInfo?.accountName ?? "CODECAST AI SANDBOX"}</strong>
                          </div>
                          <div className="billing-bank-row">
                            <span>{t("Số tiền", "Amount")}</span>
                            <strong>{number(order.amount)} VND</strong>
                          </div>
                          <div className="billing-bank-row">
                            <span>{t("Nội dung CK", "Memo")}</span>
                            <strong>{order.bankInfo?.transferContent ?? `CC ${order.orderCode}`}</strong>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="billing-polar-card">
                        <div className="billing-polar-row">
                          <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontWeight: 700 }}>
                            <CreditCard size={16} />
                            Polar Sandbox
                          </span>
                          <span className="billing-sandbox-pill">USD</span>
                        </div>
                        <div className="billing-polar-card-box">
                          <span>4242 •••• •••• 4242</span>
                          <span>12/28 · 424</span>
                        </div>
                        <div className="billing-polar-row" style={{ opacity: 0.85 }}>
                          <span>{t("Mã đơn", "Order")}</span>
                          <span>#{order.orderCode}</span>
                        </div>
                        <div className="billing-polar-row" style={{ fontSize: 16, fontWeight: 700 }}>
                          <span>{t("Tổng thanh toán", "Total")}</span>
                          <span>{formatUsdFromCents(order.amount)} USD</span>
                        </div>
                      </div>
                    )}

                    {order.checkoutUrl && (
                      <a
                        href={order.checkoutUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="primary-button"
                        style={{ width: "100%", justifyContent: "center", textDecoration: "none" }}
                      >
                        <ExternalLink size={15} aria-hidden="true" />
                        <span>{t("Mở trang thanh toán", "Open checkout page")}</span>
                      </a>
                    )}

                    <div className="billing-sandbox-actions">
                      <small>{t("Môi trường Sandbox — chưa trừ tiền thật.", "Sandbox environment — no real charge.")}</small>
                      <div className="billing-sandbox-btns">
                        {(overview?.providers.sandboxSimulatorEnabled ?? true) && (
                          <button
                            type="button"
                            className="primary-button"
                            disabled={actionBusy}
                            onClick={() => void handleOrderAction("simulate_paid")}
                          >
                            <CheckCircle2 size={15} aria-hidden="true" />
                            <span>
                              {actionBusy
                                ? t("Đang xác nhận…", "Confirming…")
                                : t("Giả lập thanh toán thành công", "Simulate Paid")}
                            </span>
                          </button>
                        )}
                        {order.mode !== "sandbox_sim" && (
                          <button
                            type="button"
                            className="secondary-button"
                            disabled={actionBusy}
                            onClick={() => void handleOrderAction("verify")}
                          >
                            <RefreshCw size={14} aria-hidden="true" />
                            <span>{t("Kiểm tra trạng thái", "Check status")}</span>
                          </button>
                        )}
                        {(overview?.providers.sandboxSimulatorEnabled ?? true) && (
                          <button
                            type="button"
                            className="secondary-button"
                            disabled={actionBusy}
                            onClick={() => void handleOrderAction("simulate_fail")}
                          >
                            {t("Giả lập lỗi", "Simulate fail")}
                          </button>
                        )}
                        <button
                          type="button"
                          className="text-button"
                          disabled={actionBusy}
                          onClick={() => void handleOrderAction("cancel")}
                        >
                          {t("Hủy đơn", "Cancel order")}
                        </button>
                      </div>
                    </div>
                  </>
                )}
              </div>

              <aside className="checkout-card" aria-label={t("Tóm tắt đơn hàng", "Order summary")}>
                <h2>{t("Tóm tắt đơn hàng", "Order summary")}</h2>
                <strong style={{ fontSize: 16 }}>{activeItemName}</strong>

                <div className="checkout-summary-rows">
                  <div className="checkout-summary-row">
                    <span>{t("Loại giao dịch", "Type")}</span>
                    <strong>
                      {activeKind === "plan_upgrade"
                        ? t("Nâng gói tháng", "Plan upgrade")
                        : t("Mua thêm Token", "Buy Tokens")}
                    </strong>
                  </div>
                  <div className="checkout-summary-row">
                    <span>{t("Token nhận được", "Tokens granted")}</span>
                    <strong style={{ color: "var(--s-positive, #287353)" }}>+{number(activeCredits)} token</strong>
                  </div>
                  <div className="checkout-summary-row">
                    <span>{t("Số dư hiện tại", "Current balance")}</span>
                    <strong>{number(currentTokens)} token</strong>
                  </div>
                  {order?.status !== "paid" && (
                    <div className="checkout-summary-row">
                      <span>{t("Sau khi thanh toán", "Balance after")}</span>
                      <strong>{number(currentTokens + activeCredits)} token</strong>
                    </div>
                  )}
                  <div className="checkout-summary-row">
                    <span>{t("Cổng thanh toán", "Payment gateway")}</span>
                    <strong>{provider === "payos" ? "PayOS VietQR" : "Polar Global"}</strong>
                  </div>
                </div>

                <div className="checkout-summary-total">
                  <span>{t("Tổng thanh toán", "Total")}</span>
                  <strong>{displayAmount}</strong>
                </div>
              </aside>
            </div>
          </>
        )}
      </main>
    </>
  );
}
