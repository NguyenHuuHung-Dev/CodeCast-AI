export type PlanTier = "free" | "creator" | "pro";

export type PlanEntitlement = {
  planId: PlanTier;
  allTemplates: boolean;
  maxResolution: "720p" | "1080p";
  maxBatchCount: number;
  maxProjects: number | null; // null = không giới hạn
  allowsElevenLabsVoice: boolean;
  allowsElevenLabsMusicSfx: boolean;
};

export const FREE_EXPORT_TEMPLATES: ReadonlySet<string> = new Set([
  "offset-shadow",
  "offset-shadow-lite",
  "social-media",
  "review-pro",
  "dem-nguoc",
  "ban-tin",
]);

export const DEFAULT_FREE_TEMPLATE = "offset-shadow";
export const DEFAULT_FREE_EDGE_VOICE = "vi-VN-HoaiMyNeural";

export const PLAN_ENTITLEMENTS: Record<PlanTier, PlanEntitlement> = {
  free: {
    planId: "free",
    allTemplates: false,
    maxResolution: "720p",
    maxBatchCount: 1,
    maxProjects: 3,
    allowsElevenLabsVoice: false,
    allowsElevenLabsMusicSfx: false,
  },
  creator: {
    planId: "creator",
    allTemplates: true,
    maxResolution: "1080p",
    maxBatchCount: 3,
    maxProjects: 20,
    allowsElevenLabsVoice: true,
    allowsElevenLabsMusicSfx: true,
  },
  pro: {
    planId: "pro",
    allTemplates: true,
    maxResolution: "1080p",
    maxBatchCount: 10,
    maxProjects: null,
    allowsElevenLabsVoice: true,
    allowsElevenLabsMusicSfx: true,
  },
};

export function normalizePlanTier(planId: string | null | undefined): PlanTier {
  const lower = String(planId ?? "").trim().toLowerCase();
  if (lower === "pro") return "pro";
  if (lower === "creator") return "creator";
  return "free";
}

export function getPlanEntitlement(planId: string | null | undefined): PlanEntitlement {
  return PLAN_ENTITLEMENTS[normalizePlanTier(planId)];
}

export function templateRequiresUpgrade(templateId: string, planId: string | null | undefined): boolean {
  const ent = getPlanEntitlement(planId);
  if (ent.allTemplates) return false;
  const id = String(templateId || "").trim();
  if (!id) return false;
  return !FREE_EXPORT_TEMPLATES.has(id);
}

export function isPaidVoiceId(voiceId: string | null | undefined): boolean {
  const v = String(voiceId ?? "").trim();
  return v.startsWith("el:");
}

export type EntitlementViolationCode =
  | "TEMPLATE_LOCKED"
  | "RESOLUTION_LOCKED"
  | "BATCH_COUNT_EXCEEDED"
  | "VOICE_LOCKED"
  | "SFX_LOCKED";

export type EntitlementViolation = {
  code: EntitlementViolationCode;
  requiredPlan: "creator" | "pro";
  detailVi: string;
  detailEn: string;
};

export type ExportEntitlementResult = {
  allowed: boolean;
  requiredPlan: "creator" | "pro";
  violations: EntitlementViolation[];
};

export function checkExportEntitlement(
  planId: string | null | undefined,
  input: {
    template?: string;
    resolution?: string;
    count?: number;
    voice?: string;
    sfxSource?: string;
    isAdmin?: boolean;
  },
): ExportEntitlementResult {
  if (input.isAdmin) {
    return { allowed: true, requiredPlan: "creator", violations: [] };
  }
  const ent = getPlanEntitlement(planId);
  const violations: EntitlementViolation[] = [];

  if (input.template && templateRequiresUpgrade(input.template, ent.planId)) {
    violations.push({
      code: "TEMPLATE_LOCKED",
      requiredPlan: "creator",
      detailVi: "Mẫu video này dành cho gói Creator và Pro.",
      detailEn: "This template requires the Creator or Pro plan.",
    });
  }

  if (input.resolution === "1080p" && ent.maxResolution !== "1080p") {
    violations.push({
      code: "RESOLUTION_LOCKED",
      requiredPlan: "creator",
      detailVi: "Xuất video 1080p Full HD yêu cầu gói Creator hoặc Pro.",
      detailEn: "1080p Full HD export requires the Creator or Pro plan.",
    });
  }

  const count = Number(input.count ?? 1);
  if (Number.isFinite(count) && count > ent.maxBatchCount) {
    const needsPro = count > PLAN_ENTITLEMENTS.creator.maxBatchCount;
    violations.push({
      code: "BATCH_COUNT_EXCEEDED",
      requiredPlan: needsPro ? "pro" : "creator",
      detailVi: needsPro
        ? "Tạo trên 3 video cùng lúc yêu cầu gói Pro (tối đa 10 video/lần)."
        : "Gói Free chỉ hỗ trợ tối đa 1 video mỗi lần. Nâng lên Creator (3 video/lần) hoặc Pro (10 video/lần).",
      detailEn: needsPro
        ? "Creating more than 3 videos at once requires the Pro plan (up to 10 videos/batch)."
        : "Free plan supports 1 video per run. Upgrade to Creator (3/run) or Pro (10/run).",
    });
  }

  if (isPaidVoiceId(input.voice) && !ent.allowsElevenLabsVoice) {
    violations.push({
      code: "VOICE_LOCKED",
      requiredPlan: "creator",
      detailVi: "Giọng đọc AI ElevenLabs yêu cầu gói Creator hoặc Pro.",
      detailEn: "ElevenLabs AI voices require the Creator or Pro plan.",
    });
  }

  if (input.sfxSource === "elevenlabs-fresh" && !ent.allowsElevenLabsMusicSfx) {
    violations.push({
      code: "SFX_LOCKED",
      requiredPlan: "creator",
      detailVi: "Nhạc & hiệu ứng ElevenLabs yêu cầu gói Creator hoặc Pro.",
      detailEn: "ElevenLabs music and sound effects require the Creator or Pro plan.",
    });
  }

  const requiredPlan: "creator" | "pro" = violations.some(v => v.requiredPlan === "pro")
    ? "pro"
    : "creator";

  return {
    allowed: violations.length === 0,
    requiredPlan,
    violations,
  };
}
