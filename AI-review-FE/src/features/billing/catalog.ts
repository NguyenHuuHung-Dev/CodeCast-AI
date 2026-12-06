export type BillingProvider = "payos" | "polar";
export type BillingKind = "plan_upgrade" | "credit_pack";
export type BillingCurrency = "VND" | "USD";
export type BillingOrderStatus = "pending" | "paid" | "cancelled" | "expired" | "failed";
export type CheckoutExecutionMode = "live_api" | "sandbox_api" | "sandbox_sim";

export type BillingPlanItem = {
  id: string;
  name: string;
  taglineVi: string;
  taglineEn: string;
  priceVnd: number;
  priceUsdCents: number;
  monthlyCredits: number;
  featured?: boolean;
  perksVi: readonly string[];
  perksEn: readonly string[];
  active: boolean;
};

export type CreditPackItem = {
  id: string;
  name: string;
  badgeVi?: string;
  badgeEn?: string;
  credits: number;
  bonusCredits: number;
  priceVnd: number;
  priceUsdCents: number;
  savingsPercent?: number;
  approxVideosVi: string;
  approxVideosEn: string;
  popular?: boolean;
};

export const BILLING_PLANS: readonly BillingPlanItem[] = [
  {
    id: "free",
    name: "Free",
    taglineVi: "Trải nghiệm toàn bộ luồng tạo video AI từ đường link.",
    taglineEn: "Explore the full AI product review video workflow.",
    priceVnd: 0,
    priceUsdCents: 0,
    monthlyCredits: 2500,
    perksVi: [
      "2.500 token khởi đầu miễn phí",
      "Xuất 6 mẫu cơ bản · 720p · 1 video/lần",
      "Cào dữ liệu đầy đủ · Giọng Edge TTS miễn phí",
    ],
    perksEn: [
      "2,500 starter tokens included",
      "6 starter templates · 720p · 1 video/run",
      "Full web crawling · Free Edge TTS voice",
    ],
    active: true,
  },
  {
    id: "creator",
    name: "Creator",
    taglineVi: "Cho nhà sáng tạo nội dung & shop bán hàng mỗi ngày.",
    taglineEn: "Built for daily creators and growing storefronts.",
    priceVnd: 299000,
    priceUsdCents: 1200,
    monthlyCredits: 5000,
    featured: true,
    perksVi: [
      "5.000 token/tháng · Mở full 18 mẫu template",
      "Xuất 1080p Full HD · Tối đa 3 video/lần",
      "Mở full giọng đọc ElevenLabs, nhạc & SFX AI",
    ],
    perksEn: [
      "5,000 monthly tokens · All 18 templates unlocked",
      "1080p Full HD export · Up to 3 videos/run",
      "Full ElevenLabs voices, AI music & SFX",
    ],
    active: true,
  },
  {
    id: "pro",
    name: "Pro",
    taglineVi: "Cho agency, đội marketing và sản xuất số lượng lớn.",
    taglineEn: "For agencies and high-volume marketing teams.",
    priceVnd: 799000,
    priceUsdCents: 3200,
    monthlyCredits: 15000,
    perksVi: [
      "15.000 token/tháng · Mở full 18 mẫu template",
      "Xuất 1080p Full HD · Tối đa 10 video/lần",
      "Full giọng & nhạc AI · Không giới hạn dự án",
    ],
    perksEn: [
      "15,000 monthly tokens · All 18 templates unlocked",
      "1080p Full HD export · Up to 10 videos/run",
      "Full AI voices & music · Unlimited projects",
    ],
    active: true,
  },
];

export const CREDIT_PACKS: readonly CreditPackItem[] = [
  {
    id: "pack-starter",
    name: "Starter Pack",
    credits: 2000,
    bonusCredits: 0,
    priceVnd: 99000,
    priceUsdCents: 400,
    approxVideosVi: "~4–5 video 1080p",
    approxVideosEn: "~4–5 Full HD videos",
  },
  {
    id: "pack-growth",
    name: "Growth Pack",
    badgeVi: "Phổ biến nhất",
    badgeEn: "Most popular",
    credits: 5500,
    bonusCredits: 500,
    priceVnd: 249000,
    priceUsdCents: 1000,
    savingsPercent: 16,
    approxVideosVi: "~12–15 video 1080p",
    approxVideosEn: "~12–15 Full HD videos",
    popular: true,
  },
  {
    id: "pack-studio",
    name: "Studio Pack",
    badgeVi: "Tiết kiệm nhất",
    badgeEn: "Best value",
    credits: 13000,
    bonusCredits: 2000,
    priceVnd: 549000,
    priceUsdCents: 2200,
    savingsPercent: 26,
    approxVideosVi: "~30–38 video 1080p",
    approxVideosEn: "~30–38 Full HD videos",
  },
];

export function findBillingPlan(planId: string): BillingPlanItem | undefined {
  return BILLING_PLANS.find(p => p.id === planId);
}

export function findCreditPack(packId: string): CreditPackItem | undefined {
  return CREDIT_PACKS.find(p => p.id === packId);
}

export function totalPackCredits(pack: CreditPackItem): number {
  return pack.credits + pack.bonusCredits;
}

export const CUSTOM_TOKEN_MIN = 100;
export const CUSTOM_TOKEN_MAX = 100000;
export const CUSTOM_TOKEN_STEP = 100;
export const TOKEN_PRICE_VND = 50; // 50 VND / token (1.000 token = 50.000đ)

export function normalizeCustomTokenAmount(raw: number): number | null {
  if (!Number.isSafeInteger(raw)) return null;
  if (raw < CUSTOM_TOKEN_MIN || raw > CUSTOM_TOKEN_MAX) return null;
  return raw;
}

export function calculateCustomTokenPricing(tokens: number): {
  tokens: number;
  priceVnd: number;
  priceUsdCents: number;
} | null {
  const clean = normalizeCustomTokenAmount(tokens);
  if (!clean) return null;
  const priceVnd = clean * TOKEN_PRICE_VND;
  const priceUsdCents = Math.max(100, Math.round((clean / 1000) * 200));
  return { tokens: clean, priceVnd, priceUsdCents };
}

export function formatUsdFromCents(cents: number): string {
  const dollars = cents / 100;
  return Number.isInteger(dollars) ? `$${dollars}` : `$${dollars.toFixed(2)}`;
}
