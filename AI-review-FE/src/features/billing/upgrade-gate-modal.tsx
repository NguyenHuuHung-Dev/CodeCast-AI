"use client";

import Link from "next/link";
import { ArrowRight, X } from "lucide-react";
import { usePreferences } from "@/features/studio/preferences";
import type { EntitlementViolation } from "./entitlements";
import "./billing.css";

export function UpgradeGateModal({
  requiredPlan,
  violations,
  templateName,
  onSwitchToFreeTemplate,
  onClose,
}: {
  requiredPlan: "creator" | "pro";
  violations: readonly EntitlementViolation[];
  templateName?: string;
  onSwitchToFreeTemplate?: () => void;
  onClose: () => void;
}) {
  const { t } = usePreferences();
  const hasTemplateLock = violations.some(v => v.code === "TEMPLATE_LOCKED");

  return (
    <div
      className="upgrade-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={t("Nâng cấp gói để tiếp tục", "Upgrade plan to continue")}
      onClick={e => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="upgrade-modal">
        <div className="upgrade-modal-head">
          <div>
            <h3>{t("Cần nâng gói để xuất video", "Upgrade required to export")}</h3>
            {templateName && hasTemplateLock && (
              <p className="upgrade-modal-sub">{templateName}</p>
            )}
          </div>
          <button
            type="button"
            className="text-button"
            aria-label={t("Đóng", "Close")}
            onClick={onClose}
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <ul className="upgrade-modal-list">
          {violations.map(v => (
            <li key={v.code}>{t(v.detailVi, v.detailEn)}</li>
          ))}
        </ul>

        <p className="upgrade-modal-note">
          {t(
            "Dữ liệu cào và kịch bản hiện tại của bạn đã được lưu. Sau khi nâng gói, bạn có thể quay lại xuất video ngay.",
            "Your crawled data and script are saved. Once upgraded, you can return and export right away.",
          )}
        </p>

        <div className="upgrade-modal-actions">
          <Link
            href={`/billing/checkout?kind=plan_upgrade&itemId=${requiredPlan}`}
            className="primary-button"
            style={{ textDecoration: "none" }}
            onClick={onClose}
          >
            <span>
              {requiredPlan === "pro"
                ? t("Nâng lên Pro", "Upgrade to Pro")
                : t("Nâng lên Creator", "Upgrade to Creator")}
            </span>
            <ArrowRight size={14} aria-hidden="true" />
          </Link>

          <Link
            href="/billing"
            className="secondary-button"
            style={{ textDecoration: "none" }}
            onClick={onClose}
          >
            {t("Xem bảng giá", "View plans")}
          </Link>

          {hasTemplateLock && onSwitchToFreeTemplate && (
            <button
              type="button"
              className="text-button"
              onClick={() => {
                onSwitchToFreeTemplate();
                onClose();
              }}
            >
              {t("Đổi sang mẫu miễn phí", "Switch to a free template")}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
