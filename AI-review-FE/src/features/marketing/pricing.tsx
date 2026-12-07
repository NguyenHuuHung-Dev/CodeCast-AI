"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowUpRight, Plus } from "lucide-react";
import { LandingLanguageProvider, useLandingPreferences as usePreferences } from "./landing-language";
import {
  BILLING_PLANS,
  CUSTOM_TOKEN_MAX,
  CUSTOM_TOKEN_MIN,
  CUSTOM_TOKEN_STEP,
  calculateCustomTokenPricing,
  formatUsdFromCents,
} from "@/features/billing/catalog";
import { PublicLayout } from "./public-layout";

const QUICK_TOKEN_PRESETS = [1000, 2500, 5000, 10000] as const;

export function PricingCards() {
  const { t, number } = usePreferences();
  return (
    <div className="landing-price-grid">
      {BILLING_PLANS.map(plan => {
        const isFree = plan.priceVnd <= 0;
        const href = isFree
          ? "/billing/checkout?kind=plan_upgrade&itemId=pro"
          : `/billing/checkout?kind=plan_upgrade&itemId=${encodeURIComponent(plan.id)}`;
        return (
          <article className={`landing-price-card${plan.featured ? " is-featured" : ""}`} key={plan.id}>
            <div className="landing-price-heading">
              <h3>{plan.name}</h3>
              {plan.featured && <span>{t("Nổi bật", "Featured")}</span>}
            </div>
            <p className="landing-price-description">{t(plan.taglineVi, plan.taglineEn)}</p>
            <p className="landing-price-amount">
              {number(plan.priceVnd)}
              <span>VND</span>
            </p>
            <p className="landing-price-tokens">
              {number(plan.monthlyCredits)} {t("token / tháng", "tokens / month")}
              {plan.priceUsdCents > 0 ? ` · ${formatUsdFromCents(plan.priceUsdCents)} USD` : ""}
            </p>
            <Link className={plan.featured ? "primary-button" : "secondary-button"} href={href}>
              {isFree
                ? t("Trải nghiệm Pro", "Try Pro")
                : `${t("Chọn gói", "Choose")} ${plan.name}`}
              <ArrowUpRight size={15} aria-hidden="true" />
            </Link>
          </article>
        );
      })}
    </div>
  );
}

export function PricePage() {
  return (
    <LandingLanguageProvider>
      <PricePageContent />
    </LandingLanguageProvider>
  );
}

function PricePageContent() {
  const { t, language, number } = usePreferences();
  const router = useRouter();
  const [tokenInput, setTokenInput] = useState<string>("2500");
  const parsedTokens = Number(tokenInput);
  const customPricing = calculateCustomTokenPricing(parsedTokens);

  const questions = [
    {
      title: t("Quy trình thanh toán như thế nào?", "How does checkout work?"),
      text: t(
        "Chọn gói hoặc nhập số lượng Token cần mua, sau đó chuyển sang trang thanh toán riêng để chọn PayOS VietQR (VND) hoặc Polar (USD).",
        "Pick a plan or enter the token amount you need, then choose PayOS VietQR (VND) or Polar (USD) on the dedicated checkout page.",
      ),
    },
    {
      title: t("Token mua thêm có bị hết hạn theo tháng không?", "Do purchased tokens expire?"),
      text: t(
        "Không. Token mua thêm dùng vĩnh viễn và không bị reset mỗi tháng.",
        "No. Purchased tokens never expire and do not reset monthly.",
      ),
    },
  ];
  return (
    <PublicLayout>
      <main id="main-content" className="public-info-main public-container" tabIndex={-1}>
        <header className="public-page-heading">
          <p className="public-page-label">{t("Bảng giá", "Pricing")}</p>
          <h1>
            {t("Một không gian.", "One creative space.")}
            <br />
            <span>{t("Cho từng nhịp sáng tạo.", "For every creative pace.")}</span>
          </h1>
          <p>
            {t(
              "Chọn gói tháng hoặc mua thêm Token theo số lượng bạn cần.",
              "Choose a monthly plan or buy the exact number of tokens you need.",
            )}
          </p>
        </header>

        <section id="price" className="public-page-pricing" aria-label={t("Gói đăng ký hàng tháng", "Monthly Plans")}>
          <PricingCards />
        </section>

        <section id="tokens" className="public-page-pricing" aria-labelledby="public-tokens-title" style={{ marginTop: 32 }}>
          <div className="landing-price-card" style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 18 }}>
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <h2 id="public-tokens-title" style={{ margin: 0, fontSize: 19 }}>
                {t("Mua thêm Token", "Buy Tokens")}
              </h2>
              <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
                <input
                  type="number"
                  aria-label={t("Số lượng token muốn mua", "Token quantity")}
                  min={CUSTOM_TOKEN_MIN}
                  max={CUSTOM_TOKEN_MAX}
                  step={CUSTOM_TOKEN_STEP}
                  value={tokenInput}
                  onChange={e => setTokenInput(e.target.value)}
                  style={{ width: 136, minHeight: 40, textAlign: "right", fontWeight: 700 }}
                />
                <span style={{ fontSize: 13, opacity: 0.72 }}>{t("token", "tokens")}</span>
                <div style={{ display: "inline-flex", gap: 6, flexWrap: "wrap" }}>
                  {QUICK_TOKEN_PRESETS.map(val => (
                    <button
                      key={val}
                      type="button"
                      className="secondary-button"
                      style={{
                        minHeight: 34,
                        padding: "4px 10px",
                        borderColor: parsedTokens === val ? "var(--s-accent, #5557d6)" : undefined,
                      }}
                      onClick={() => setTokenInput(String(val))}
                    >
                      +{number(val)}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: 16, flexWrap: "wrap" }}>
              <div style={{ textAlign: "right" }}>
                {customPricing ? (
                  <>
                    <div style={{ fontSize: 22, fontWeight: 800 }}>
                      {number(customPricing.priceVnd)}{language === "vi" ? "đ" : " VND"}
                    </div>
                    <div style={{ fontSize: 12.5, opacity: 0.72 }}>{formatUsdFromCents(customPricing.priceUsdCents)} USD</div>
                  </>
                ) : (
                  <div style={{ fontSize: 13, opacity: 0.72 }}>
                    {number(CUSTOM_TOKEN_MIN)}–{number(CUSTOM_TOKEN_MAX)} {t("token", "tokens")}
                  </div>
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
                {t("Mua Token", "Buy Tokens")}
                <ArrowUpRight size={15} aria-hidden="true" />
              </button>
            </div>
          </div>
        </section>

        <section className="public-faq" aria-labelledby="faq-title">
          <h2 id="faq-title">{t("Một vài điều cần biết.", "A few things to know.")}</h2>
          <div>
            {questions.map(question => (
              <details key={question.title}>
                <summary>
                  {question.title}
                  <Plus size={16} aria-hidden="true" />
                </summary>
                <p>{question.text}</p>
              </details>
            ))}
          </div>
        </section>
      </main>
    </PublicLayout>
  );
}
