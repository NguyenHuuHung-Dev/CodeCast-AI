"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Check, CheckCheck, RefreshCw, Star, Trash2 } from "lucide-react";
import { usePreferences } from "@/features/studio/preferences";
import { deleteAdminFeedback, fetchAdminFeedbacks, getCachedAdminFeedbacks, updateAdminFeedback } from "./client";
import {
  FEEDBACK_CATEGORY_META,
  FEEDBACK_CHANGED_EVENT,
  FEEDBACK_STATUS_META,
  VALID_FEEDBACK_CATEGORIES,
  VALID_FEEDBACK_STATUSES,
  type FeedbackCategory,
  type FeedbackItem,
  type FeedbackStatus,
} from "./model";
import "./feedback.css";

export function AdminFeedbackView() {
  const { t, number, date } = usePreferences();
  const [items, setItems] = useState<FeedbackItem[]>(() => getCachedAdminFeedbacks()?.items ?? []);
  const [loading, setLoading] = useState(() => !getCachedAdminFeedbacks());
  const [busyId, setBusyId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | FeedbackStatus>("all");
  const [categoryFilter, setCategoryFilter] = useState<"all" | FeedbackCategory>("all");
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const loadFeedbacks = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetchAdminFeedbacks({ force: true });
      setItems(res.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : t("Không tải được danh sách phản hồi.", "Could not load feedback list."));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    let alive = true;
    const sync = (force = false) => {
      fetchAdminFeedbacks({ force })
        .then(res => {
          if (!alive) return;
          setItems(res.items);
          setError("");
        })
        .catch(err => {
          if (!alive) return;
          setError(err instanceof Error ? err.message : t("Không tải được danh sách phản hồi.", "Could not load feedback list."));
        })
        .finally(() => {
          if (alive) setLoading(false);
        });
    };
    sync(false);
    const onChanged = () => sync(false);
    window.addEventListener(FEEDBACK_CHANGED_EVENT, onChanged);
    window.addEventListener("storage", onChanged);
    return () => {
      alive = false;
      window.removeEventListener(FEEDBACK_CHANGED_EVENT, onChanged);
      window.removeEventListener("storage", onChanged);
    };
  }, [t]);

  const counts = useMemo(() => {
    let unread = 0;
    let read = 0;
    let resolved = 0;
    for (const item of items) {
      if (item.status === "new") unread += 1;
      else if (item.status === "read") read += 1;
      else if (item.status === "resolved") resolved += 1;
    }
    return { total: items.length, unread, read, resolved };
  }, [items]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter(item => {
      if (statusFilter !== "all" && item.status !== statusFilter) return false;
      if (categoryFilter !== "all" && item.category !== categoryFilter) return false;
      if (!q) return true;
      const hay = `${item.userName} ${item.userEmail} ${item.planName} ${item.message} ${item.adminNote} ${item.pagePath}`.toLowerCase();
      return hay.includes(q);
    });
  }, [items, query, statusFilter, categoryFilter]);

  async function handleStatusChange(item: FeedbackItem, nextStatus: FeedbackStatus) {
    const previous = item;
    setBusyId(item.id);
    setNotice("");
    setError("");
    setItems(prev => prev.map(entry => (entry.id === item.id ? { ...entry, status: nextStatus, updatedAt: new Date().toISOString() } : entry)));
    try {
      const updated = await updateAdminFeedback(item.id, { status: nextStatus });
      if (updated) {
        setItems(prev => prev.map(entry => (entry.id === item.id ? updated : entry)));
        setNotice(
          t(
            `Đã chuyển phản hồi của ${item.userName} sang "${FEEDBACK_STATUS_META[nextStatus].vi}".`,
            `Marked ${item.userName}'s feedback as "${FEEDBACK_STATUS_META[nextStatus].en}".`,
          ),
        );
      } else {
        setItems(prev => prev.map(entry => (entry.id === item.id ? previous : entry)));
      }
    } catch {
      setItems(prev => prev.map(entry => (entry.id === item.id ? previous : entry)));
      setError(t("Không cập nhật được trạng thái phản hồi.", "Could not update feedback status."));
    } finally {
      setBusyId(null);
    }
  }

  async function handleSaveNote(item: FeedbackItem) {
    const previous = item;
    const draftNote = (noteDrafts[item.id] ?? item.adminNote).trim();
    const nextStatus: FeedbackStatus = item.status === "new" ? "read" : item.status;
    setBusyId(item.id);
    setNotice("");
    setError("");
    setItems(prev => prev.map(entry => (entry.id === item.id ? { ...entry, adminNote: draftNote, status: nextStatus, updatedAt: new Date().toISOString() } : entry)));
    try {
      const updated = await updateAdminFeedback(item.id, {
        adminNote: draftNote,
        ...(item.status === "new" ? { status: "read" as FeedbackStatus } : {}),
      });
      if (updated) {
        setItems(prev => prev.map(entry => (entry.id === item.id ? updated : entry)));
        setNotice(t("Đã lưu ghi chú quản trị viên.", "Saved admin note."));
      } else {
        setItems(prev => prev.map(entry => (entry.id === item.id ? previous : entry)));
      }
    } catch {
      setItems(prev => prev.map(entry => (entry.id === item.id ? previous : entry)));
      setError(t("Không lưu được ghi chú.", "Could not save note."));
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(item: FeedbackItem) {
    if (!window.confirm(t(`Xóa phản hồi của ${item.userName}?`, `Delete feedback from ${item.userName}?`))) {
      return;
    }
    const snapshot = items;
    setBusyId(item.id);
    setNotice("");
    setError("");
    setItems(prev => prev.filter(entry => entry.id !== item.id));
    try {
      await deleteAdminFeedback(item.id);
      setNotice(t("Đã xóa phản hồi.", "Feedback deleted."));
    } catch {
      setItems(snapshot);
      setError(t("Không xóa được phản hồi.", "Could not delete feedback."));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <>
      {notice && <p className="studio-message" role="status">{notice}</p>}
      {error && <p className="studio-error" role="alert">{error}</p>}

      <div className="admin-fb-stats">
        <div className="admin-fb-stat">
          <span>{t("Tổng phản hồi", "Total feedback")}</span>
          <strong>{number(counts.total)}</strong>
        </div>
        <div className="admin-fb-stat is-accent">
          <span>{t("Mới (chưa đọc)", "New (unread)")}</span>
          <strong>{number(counts.unread)}</strong>
        </div>
        <div className="admin-fb-stat">
          <span>{t("Đã đọc", "Read")}</span>
          <strong>{number(counts.read)}</strong>
        </div>
        <div className="admin-fb-stat">
          <span>{t("Đã xử lý", "Resolved")}</span>
          <strong>{number(counts.resolved)}</strong>
        </div>
      </div>

      <div className="list-toolbar">
        <span>
          {loading
            ? t("Đang tải phản hồi…", "Loading feedback…")
            : `${number(filtered.length)} ${t("phản hồi", "items")}`}
        </span>
        <div className="toolbar-controls">
          <label className="search-label">
            <span className="sr-only">{t("Tìm phản hồi", "Search feedback")}</span>
            <input
              type="search"
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder={t("Tìm nội dung, tên, email…", "Search message, name, email…")}
            />
          </label>
          <label>
            <span className="sr-only">{t("Lọc loại phản hồi", "Filter by category")}</span>
            <select
              aria-label={t("Lọc loại phản hồi", "Filter by category")}
              value={categoryFilter}
              onChange={e => setCategoryFilter(e.target.value as "all" | FeedbackCategory)}
            >
              <option value="all">{t("Tất cả loại", "All categories")}</option>
              {VALID_FEEDBACK_CATEGORIES.map(cat => (
                <option key={cat} value={cat}>
                  {t(FEEDBACK_CATEGORY_META[cat].vi, FEEDBACK_CATEGORY_META[cat].en)}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span className="sr-only">{t("Lọc trạng thái", "Filter by status")}</span>
            <select
              aria-label={t("Lọc trạng thái", "Filter by status")}
              value={statusFilter}
              onChange={e => setStatusFilter(e.target.value as "all" | FeedbackStatus)}
            >
              <option value="all">{t("Tất cả trạng thái", "All statuses")}</option>
              {VALID_FEEDBACK_STATUSES.map(st => (
                <option key={st} value={st}>
                  {t(FEEDBACK_STATUS_META[st].vi, FEEDBACK_STATUS_META[st].en)}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            className="secondary-button"
            style={{ minHeight: 38, gap: 6, padding: "6px 12px" }}
            disabled={loading}
            onClick={() => void loadFeedbacks()}
          >
            <RefreshCw size={13.5} aria-hidden="true" />
            {t("Tải lại", "Refresh")}
          </button>
        </div>
      </div>

      {!loading && filtered.length === 0 ? (
        <div className="admin-fb-empty">
          {items.length === 0
            ? t("Chưa có phản hồi nào từ người dùng.", "No user feedback yet.")
            : t("Không có phản hồi khớp bộ lọc hiện tại.", "No feedback matches your current filters.")}
        </div>
      ) : (
        <div className="admin-fb-list">
          {filtered.map(item => {
            const noteVal = noteDrafts[item.id] ?? item.adminNote;
            const noteDirty = noteVal.trim() !== item.adminNote.trim();
            const isBusy = busyId === item.id;
            return (
              <article
                key={item.id}
                className={`admin-fb-card ${item.status === "new" ? "is-new" : ""}`}
              >
                <div className="admin-fb-card-head">
                  <div className="admin-fb-sender">
                    <strong>{item.userName}</strong>
                    {item.userEmail && <small>{item.userEmail}</small>}
                    {item.planName && <span className="admin-fb-pill is-plan">{item.planName}</span>}
                    <span className="admin-fb-pill">
                      {t(FEEDBACK_CATEGORY_META[item.category].vi, FEEDBACK_CATEGORY_META[item.category].en)}
                    </span>
                    {item.rating !== null && (
                      <span className="admin-fb-stars" aria-label={`${item.rating}/5`}>
                        {Array.from({ length: 5 }, (_, idx) => (
                          <Star
                            key={idx}
                            size={12}
                            fill={idx < item.rating! ? "currentColor" : "none"}
                            aria-hidden="true"
                          />
                        ))}
                      </span>
                    )}
                  </div>

                  <div className="admin-fb-meta-right">
                    <span
                      className={`admin-fb-pill ${
                        item.status === "new"
                          ? "is-status-new"
                          : item.status === "resolved"
                            ? "is-status-resolved"
                            : ""
                      }`}
                    >
                      {t(FEEDBACK_STATUS_META[item.status].vi, FEEDBACK_STATUS_META[item.status].en)}
                    </span>
                    <time className="admin-fb-time" dateTime={item.createdAt}>
                      {date(item.createdAt)}
                    </time>
                  </div>
                </div>

                <p className="admin-fb-message">{item.message}</p>

                {item.pagePath && (
                  <div className="admin-fb-context">
                    <span>{t("Trang gửi:", "Page:")}</span>
                    <code>{item.pagePath}</code>
                  </div>
                )}

                <div className="admin-fb-note-row">
                  <input
                    type="text"
                    aria-label={t(`Ghi chú nội bộ cho phản hồi của ${item.userName}`, `Admin note for ${item.userName}`)}
                    value={noteVal}
                    maxLength={1000}
                    placeholder={t("Thêm ghi chú nội bộ của Admin…", "Add an internal admin note…")}
                    onChange={e => setNoteDrafts(prev => ({ ...prev, [item.id]: e.target.value }))}
                  />
                  {noteDirty && (
                    <button
                      type="button"
                      className="admin-fb-btn"
                      disabled={isBusy}
                      onClick={() => void handleSaveNote(item)}
                    >
                      {t("Lưu ghi chú", "Save note")}
                    </button>
                  )}
                </div>

                <div className="admin-fb-actions">
                  <div className="admin-fb-action-group">
                    {item.status === "new" && (
                      <button
                        type="button"
                        className="admin-fb-btn"
                        disabled={isBusy}
                        onClick={() => void handleStatusChange(item, "read")}
                      >
                        <Check size={13} aria-hidden="true" />
                        {t("Đánh dấu đã đọc", "Mark as read")}
                      </button>
                    )}
                    {item.status !== "resolved" ? (
                      <button
                        type="button"
                        className="admin-fb-btn"
                        disabled={isBusy}
                        onClick={() => void handleStatusChange(item, "resolved")}
                      >
                        <CheckCheck size={13} aria-hidden="true" />
                        {t("Đánh dấu đã xử lý", "Mark resolved")}
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="admin-fb-btn"
                        disabled={isBusy}
                        onClick={() => void handleStatusChange(item, "read")}
                      >
                        {t("Mở lại", "Reopen")}
                      </button>
                    )}
                  </div>
                  <button
                    type="button"
                    className="admin-fb-btn is-danger"
                    disabled={isBusy}
                    onClick={() => void handleDelete(item)}
                  >
                    <Trash2 size={13} aria-hidden="true" />
                    {t("Xóa", "Delete")}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </>
  );
}
