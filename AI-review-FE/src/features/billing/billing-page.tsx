"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Check } from "lucide-react";
import { usePreferences } from "@/features/studio/preferences";
import { useStudio } from "@/features/studio/provider";
import { initialStudio } from "@/features/studio/model";
import {
  BILLING_PLANS,
  CUSTOM_TOKEN_MAX,
  CUSTOM_TOKEN_MIN,
  CUSTOM_TOKEN_STEP,
  calculateCustomTokenPricing,
  formatUsdFromCents,
} from "./catalog";
import { fetchBillingOverview } from "./client";
import type { BillingOrder, BillingOverviewResponse } from "./model";
import "./billing.css";

const QUICK_TOKEN_PRESETS = [1000, 2500, 5000, 10000] as const;

export function BillingWorkspace() {
  const { t, number, date } = usePreferences();
  const studio = useStudio();
  const router = useRouter();
  const [overview, setOverview] = useState<BillingOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [tokenInput, setTokenInput] = useState<string>("2500");

  const studioUser = studio.users.find(u => u.id === "demo") ?? studio.users[0] ?? initialStudio.users[0];

  useEffect(() => {
    let alive = true;
    void fetchBillingOverview()
      .then(data => {
        if (!alive) return;
        setOverview(data);
        setError("");
      })
      .catch(err => {
        if (!alive) return;
        setError(err instanceof Error ? err.message : t("Không tải được dữ liệu thanh toán.", "Could not load billing data."));
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [t]);

  const acct = overview?.account;
  const currentPlanId = acct?.planId ?? studioUser.planId;
  const currentPlanName = acct?.planName ?? (BILLING_PLANS.find(p => p.id === currentPlanId)?.name ?? "Free");
  const totalCredits = acct?.totalCredits ?? studioUser.tokens;
  const planCredits = acct?.planCredits ?? studioUser.tokens;
  const topupCredits = acct?.topupCredits ?? 0;

  const parsedTokens = Number(tokenInput);
  const customPricing = calculateCustomTokenPricing(parsedTokens);

  const formatOrderAmount = (order: BillingOrder) =>
    order.currency === "VND" ? `${number(order.amount)}đ` : `${formatUsdFromCents(order.amount)} USD`;

  const statusLabel = (status: BillingOrder["status"]) => {
    switch (status) {
      case "paid":
        return t("Đã thanh toán", "Paid");
      case "pending":
        return t("Đang chờ", "Pending");
      case "cancelled":
        return t("Đã hủy", "Cancelled");
      case "expired":
        return t("Hết hạn", "Expired");
      default:
        return t("Thất bại", "Failed");
    }
  };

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
            <span>{number(totalCredits)} token</span>
            <span>·</span>
            <b>{currentPlanName}</b>
          </span>
        </div>
      </header>

      <main id="main-content" className="billing-page" tabIndex={-1}>
        <Link href="/creator/create" className="checkout-back">
          <ArrowLeft size={15} aria-hidden="true" />
          <span>{t("Quay lại Studio", "Back to Studio")}</span>
        </Link>
        <section className="billing-hero">
          <div className="billing-hero-copy">
            <h1>{t("Gói & Mua thêm Token", "Plans & Buy Tokens")}</h1>
          </div>

          <div className="billing-balance-card" aria-label={t("Số dư hiện tại", "Current balance")}>
            <div className="billing-metric">
              <span>{t("Gói hiện tại", "Current plan")}</span>
              <strong>{currentPlanName}</strong>
              <small>
                {acct?.planExpiresAt
                  ? `${t("Gia hạn", "Renews")} ${date(acct.planExpiresAt)}`
                  : t("Đang hoạt động", "Active")}
              </small>
            </div>
            <div className="billing-metric">
              <span>{t("Tổng Token", "Total Tokens")}</span>
              <strong>{number(totalCredits)}</strong>
              <small>{t("Sẵn sàng tạo video", "Ready for rendering")}</small>
            </div>
            <div className="billing-metric">
              <span>{t("Token mua thêm", "Top-up Tokens")}</span>
              <strong>{number(topupCredits)}</strong>
              <small>
                {t("Gói tháng", "Plan")}: {number(planCredits)}
              </small>
            </div>
          </div>
        </section>

        {error && (
          <p className="studio-error" role="alert">
            {error}
          </p>
        )}

        {/* Mục 1: Gói đăng ký hàng tháng */}
        <section id="plans" className="billing-section" aria-labelledby="billing-plans-heading">
          <div className="billing-section-head">
            <h2 id="billing-plans-heading">{t("Gói đăng ký hàng tháng", "Monthly Plans")}</h2>
          </div>

          <div className="billing-grid">
            {BILLING_PLANS.map(plan => {
              const isCurrent = currentPlanId === plan.id;
              const isFree = plan.priceVnd <= 0;
              return (
                <article
                  key={plan.id}
                  className={`billing-card${plan.featured ? " is-featured" : ""}`}
                >
                  <div className="billing-card-head">
                    <h3>{plan.name}</h3>
                    {isCurrent ? (
                      <span className="billing-badge is-current">{t("Đang sử dụng", "Current")}</span>
                    ) : plan.featured ? (
                      <span className="billing-badge">{t("Phổ biến", "Popular")}</span>
                    ) : null}
                  </div>

                  <p className="billing-card-desc">{t(plan.taglineVi, plan.taglineEn)}</p>

                  <div className="billing-price-row">
                    <span className="billing-price-main">
                      {isFree ? t("Miễn phí", "Free") : `${number(plan.priceVnd)}đ`}
                    </span>
                    {!isFree && (
                      <span className="billing-price-sub">
                        / {t("tháng", "month")} · {formatUsdFromCents(plan.priceUsdCents)} USD
                      </span>
                    )}
                  </div>

                  <div className="billing-credit-pill">
                    <span>
                      {number(plan.monthlyCredits)} token / {t("tháng", "month")}
                    </span>
                  </div>

                  <ul className="billing-perks">
                    {plan.perksVi.map((perk, idx) => (
                      <li key={perk}>
                        <Check size={15} aria-hidden="true" />
                        <span>{t(perk, plan.perksEn[idx] ?? perk)}</span>
                      </li>
                    ))}
                  </ul>

                  {isFree ? (
                    <Link
                      href="/billing/checkout?kind=plan_upgrade&itemId=pro"
                      className="secondary-button billing-card-cta"
                    >
                      <span>{t("Trải nghiệm Pro", "Try Pro")}</span>
                      <ArrowRight size={14} aria-hidden="true" />
                    </Link>
                  ) : isCurrent ? (
                    <button type="button" className="secondary-button billing-card-cta" disabled>
                      {t("Gói hiện tại của bạn", "Your current plan")}
                    </button>
                  ) : (
                    <Link
                      href={`/billing/checkout?kind=plan_upgrade&itemId=${encodeURIComponent(plan.id)}`}
                      className={`${plan.featured ? "primary-button" : "secondary-button"} billing-card-cta`}
                    >
                      <span>
                        {plan.id === "pro"
                          ? t("Trải nghiệm Pro", "Try Pro")
                          : `${t("Nâng lên", "Upgrade to")} ${plan.name}`}
                      </span>
                      <ArrowRight size={14} aria-hidden="true" />
                    </Link>
                  )}
                </article>
              );
            })}
          </div>
        </section>

        {/* Mục 2: Mua thêm Token — chỉ nhập số lượng cần mua */}
        <section id="buy-tokens" className="billing-section" aria-labelledby="billing-tokens-heading">
          <div className="billing-section-head">
            <h2 id="billing-tokens-heading">{t("Mua thêm Token", "Buy Tokens")}</h2>
          </div>

          <div className="billing-token-card">
            <div className="billing-token-input-group">
              <div className="billing-token-field">
                <input
                  type="number"
                  aria-label={t("Số lượng token muốn mua", "Token quantity")}
                  min={CUSTOM_TOKEN_MIN}
                  max={CUSTOM_TOKEN_MAX}
                  step={CUSTOM_TOKEN_STEP}
                  value={tokenInput}
                  onChange={e => setTokenInput(e.target.value)}
                  placeholder="2500"
                />
                <span className="billing-token-unit">token</span>
              </div>

              <div className="billing-quick-chips" role="group" aria-label={t("Mức nhanh", "Quick amounts")}>
                {QUICK_TOKEN_PRESETS.map(val => (
                  <button
                    key={val}
                    type="button"
                    className={`billing-quick-chip${parsedTokens === val ? " active" : ""}`}
                    onClick={() => setTokenInput(String(val))}
                  >
                    +{number(val)}
                  </button>
                ))}
              </div>
            </div>

            <div className="billing-token-input-group">
              <div className="billing-token-total">
                {customPricing ? (
                  <>
                    <strong>{number(customPricing.priceVnd)}đ</strong>
                    <span>{formatUsdFromCents(customPricing.priceUsdCents)} USD</span>
                  </>
                ) : (
                  <span>
                    {number(CUSTOM_TOKEN_MIN)}–{number(CUSTOM_TOKEN_MAX)} token
                  </span>
                )}
              </div>

              <button
                type="button"
                className="primary-button"
                disabled={!customPricing}
                onClick={() => {
                  if (!customPricing) return;
                  router.push(`/billing/checkout?kind=credit_pack&itemId=custom&tokens=${customPricing.tokens}`);
                }}
              >
                <span>{t("Mua Token", "Buy Tokens")}</span>
                <ArrowRight size={14} aria-hidden="true" />
              </button>
            </div>
          </div>
        </section>

        {/* Mục 3: Lịch sử giao dịch */}
        <section id="history" className="billing-section" aria-labelledby="billing-history-heading">
          <div className="billing-section-head">
            <h2 id="billing-history-heading">{t("Lịch sử giao dịch", "Order History")}</h2>
          </div>

          <div className="studio-table-wrap" tabIndex={0} role="region" aria-label={t("Lịch sử giao dịch", "Order history")}>
            {loading ? (
              <p style={{ padding: 16, color: "var(--s-muted)" }}>{t("Đang tải lịch sử…", "Loading history…")}</p>
            ) : !overview?.orders.length ? (
              <p style={{ padding: 18, color: "var(--s-muted)" }}>
                {t("Chưa có đơn thanh toán nào.", "No orders yet.")}
              </p>
            ) : (
              <table className="studio-table">
                <thead>
                  <tr>
                    <th>{t("Mã đơn", "Order")}</th>
                    <th>{t("Sản phẩm", "Item")}</th>
                    <th>{t("Cổng", "Gateway")}</th>
                    <th>{t("Số tiền", "Amount")}</th>
                    <th>{t("Token", "Tokens")}</th>
                    <th>{t("Trạng thái", "Status")}</th>
                    <th>{t("Thời gian", "Created")}</th>
                    <th><span className="sr-only">{t("Thao tác", "Actions")}</span></th>
                  </tr>
                </thead>
                <tbody>
                  {overview.orders.map(order => (
                    <tr key={order.id}>
                      <td><strong>#{order.orderCode}</strong></td>
                      <td>{order.itemName}</td>
                      <td>{order.provider === "payos" ? "PayOS VietQR" : "Polar Global"}</td>
                      <td><strong>{formatOrderAmount(order)}</strong></td>
                      <td>+{number(order.creditsToGrant)}</td>
                      <td>
                        <span className={`billing-status-pill is-${order.status}`}>
                          {statusLabel(order.status)}
                        </span>
                      </td>
                      <td>{date(order.createdAt)}</td>
                      <td>
                        {order.status === "pending" && (
                          <Link
                            href={`/billing/checkout?orderId=${encodeURIComponent(order.id)}`}
                            className="text-button"
                            style={{ textDecoration: "none" }}
                          >
                            {t("Thanh toán tiếp", "Resume")} →
                          </Link>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </section>
      </main>
    </>
  );
}
