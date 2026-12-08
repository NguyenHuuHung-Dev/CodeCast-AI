"use client";

import { useState, type FormEvent } from "react";
import { Check, Send, Star } from "lucide-react";
import { Modal } from "@/features/studio/common";
import { usePreferences } from "@/features/studio/preferences";
import { submitUserFeedback } from "./client";
import {
  FEEDBACK_CATEGORY_META,
  VALID_FEEDBACK_CATEGORIES,
  validateFeedbackMessage,
  type FeedbackCategory,
} from "./model";
import "./feedback.css";

export function FeedbackModal({
  userName,
  userEmail,
  planName,
  pagePath,
  onClose,
}: {
  userName: string;
  userEmail: string;
  planName: string;
  pagePath: string;
  onClose: () => void;
}) {
  const { t } = usePreferences();
  const [category, setCategory] = useState<FeedbackCategory>("feature");
  const [rating, setRating] = useState<number | null>(5);
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);

  const ratingLabels: Record<number, { vi: string; en: string }> = {
    1: { vi: "Rất chưa hài lòng", en: "Very dissatisfied" },
    2: { vi: "Chưa hài lòng", en: "Dissatisfied" },
    3: { vi: "Bình thường", en: "Okay" },
    4: { vi: "Hài lòng", en: "Good" },
    5: { vi: "Rất hài lòng", en: "Excellent" },
  };

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const cleaned = validateFeedbackMessage(message);
    if (!cleaned) {
      setError(t("Vui lòng nhập nội dung phản hồi ít nhất 3 ký tự.", "Please enter at least 3 characters."));
      return;
    }
    setSubmitting(true);
    setError("");
    try {
      await submitUserFeedback({
        category,
        rating,
        message: cleaned,
        pagePath,
        userName,
        userEmail,
        planName,
      });
      setSent(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : t("Chưa gửi được phản hồi. Hãy thử lại.", "Could not send feedback. Please retry."));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal title={t("Gửi phản hồi cho hệ thống", "Send feedback")} close={onClose}>
      {sent ? (
        <div className="feedback-success" role="status">
          <span className="feedback-success-icon" aria-hidden="true">
            <Check size={22} strokeWidth={2.5} />
          </span>
          <strong>{t("Cảm ơn bạn đã gửi phản hồi!", "Thank you for your feedback!")}</strong>
          <p>
            {t(
              "Phản hồi của bạn đã được chuyển tới quản trị viên để xem xét và cải thiện hệ thống.",
              "Your message has been delivered to the admin inbox for review.",
            )}
          </p>
          <div className="dialog-actions" style={{ width: "100%" }}>
            <button
              type="button"
              className="secondary-button"
              onClick={() => {
                setMessage("");
                setSent(false);
              }}
            >
              {t("Gửi thêm phản hồi", "Send another")}
            </button>
            <button type="button" className="primary-button" onClick={onClose}>
              {t("Đóng", "Close")}
            </button>
          </div>
        </div>
      ) : (
        <form className="feedback-form" onSubmit={event => void handleSubmit(event)}>
          <p className="feedback-form-hint">
            {t(
              "Góp ý về lỗi, giao diện, template video hoặc tính năng mới. Quản trị viên sẽ đọc trực tiếp trong trang Admin.",
              "Share bugs, UI suggestions, template ideas, or feature requests directly with the admin team.",
            )}
          </p>

          <div>
            <span className="feedback-section-label">{t("Loại phản hồi", "Category")}</span>
            <div className="feedback-categories" role="radiogroup" aria-label={t("Loại phản hồi", "Category")}>
              {VALID_FEEDBACK_CATEGORIES.map(cat => (
                <button
                  key={cat}
                  type="button"
                  role="radio"
                  aria-checked={category === cat}
                  className={`feedback-cat-btn ${category === cat ? "active" : ""}`}
                  onClick={() => setCategory(cat)}
                >
                  {t(FEEDBACK_CATEGORY_META[cat].vi, FEEDBACK_CATEGORY_META[cat].en)}
                </button>
              ))}
            </div>
          </div>

          <div>
            <span className="feedback-section-label">{t("Đánh giá trải nghiệm (tùy chọn)", "Experience rating (optional)")}</span>
            <div className="feedback-rating-row" role="group" aria-label={t("Đánh giá sao", "Star rating")}>
              {[1, 2, 3, 4, 5].map(score => {
                const active = rating !== null && score <= rating;
                return (
                  <button
                    key={score}
                    type="button"
                    className={`feedback-star-btn ${active ? "active" : ""}`}
                    aria-label={`${score} / 5`}
                    aria-pressed={rating === score}
                    onClick={() => setRating(prev => (prev === score ? null : score))}
                  >
                    <Star size={15} fill={active ? "currentColor" : "none"} aria-hidden="true" />
                  </button>
                );
              })}
              {rating !== null && (
                <span className="feedback-rating-caption">
                  {t(ratingLabels[rating].vi, ratingLabels[rating].en)}
                </span>
              )}
            </div>
          </div>

          <div>
            <label htmlFor="system-feedback-message" className="feedback-section-label">
              {t("Nội dung phản hồi", "Your feedback")}
            </label>
            <textarea
              id="system-feedback-message"
              rows={4}
              maxLength={2000}
              required
              autoFocus
              value={message}
              onChange={e => {
                setMessage(e.target.value);
                if (error) setError("");
              }}
              placeholder={t(
                "Mô tả lỗi bạn gặp phải hoặc điều bạn muốn ReviewLab cải thiện…",
                "Describe an issue or tell us what you would like improved…",
              )}
            />
            <div className="feedback-char-count">
              <span>{t(`Gửi từ: ${userName}${planName ? ` (${planName})` : ""}`, `From: ${userName}${planName ? ` (${planName})` : ""}`)}</span>
              <span>{message.trim().length} / 2000</span>
            </div>
          </div>

          {error && <p className="studio-error" role="alert" style={{ margin: 0 }}>{error}</p>}

          <div className="dialog-actions">
            <button type="button" className="secondary-button" disabled={submitting} onClick={onClose}>
              {t("Hủy", "Cancel")}
            </button>
            <button
              type="submit"
              className="primary-button"
              disabled={submitting || message.trim().length < 3}
              style={{ gap: 8 }}
            >
              <Send size={14} aria-hidden="true" />
              {submitting ? t("Đang gửi…", "Sending…") : t("Gửi phản hồi", "Send feedback")}
            </button>
          </div>
        </form>
      )}
    </Modal>
  );
}
