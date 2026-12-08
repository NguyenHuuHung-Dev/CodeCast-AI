"use client";

import { useCallback, useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import { usePreferences } from "@/features/studio/preferences";
import { formatUsdFromCents } from "./catalog";
import { fetchAdminBillingOrders, getCachedAdminBillingOrders } from "./client";
import type { AdminBillingOrdersResponse, BillingOrder } from "./model";
import "./billing.css";

export function AdminOrdersView() {
  const { t, number, date } = usePreferences();
  const [data, setData] = useState<AdminBillingOrdersResponse | null>(() => getCachedAdminBillingOrders());
  const [providerFilter, setProviderFilter] = useState<"all" | "payos" | "polar">("all");
  const [statusFilter, setStatusFilter] = useState<"all" | BillingOrder["status"]>("all");
  const [loading, setLoading] = useState(() => !getCachedAdminBillingOrders());
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchAdminBillingOrders({ force: true });
      setData(res);
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : t("Không tải được danh sách đơn hàng.", "Could not load orders."));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    let alive = true;
    void fetchAdminBillingOrders()
      .then(res => {
        if (!alive) return;
        setData(res);
        setError("");
      })
      .catch(err => {
        if (!alive) return;
        setError(err instanceof Error ? err.message : t("Không tải được danh sách đơn hàng.", "Could not load orders."));
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [t]);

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

  const orders = (data?.orders ?? []).filter(
    o =>
      (providerFilter === "all" || o.provider === providerFilter) &&
      (statusFilter === "all" || o.status === statusFilter),
  );

  return (
    <div style={{ padding: "8px 0 32px" }}>
      <div className="list-toolbar" style={{ marginBottom: 14 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 22 }}>{t("Đơn hàng", "Orders")}</h1>
        </div>
        <button type="button" className="secondary-button" disabled={loading} onClick={() => void load()}>
          <RefreshCw size={14} aria-hidden="true" />
          {t("Làm mới", "Refresh")}
        </button>
      </div>

      {error && (
        <p className="studio-error" role="alert">
          {error}
        </p>
      )}

      {data && (
        <div className="billing-admin-stats">
          <div className="billing-stat-box">
            <span>{t("Đơn đã thanh toán", "Paid orders")}</span>
            <strong>
              {number(data.summary.paidOrders)} / {number(data.summary.totalOrders)}
            </strong>
          </div>
          <div className="billing-stat-box">
            <span>{t("Doanh thu PayOS (VND)", "PayOS Revenue (VND)")}</span>
            <strong>{number(data.summary.revenueVnd)}đ</strong>
          </div>
          <div className="billing-stat-box">
            <span>{t("Doanh thu Polar (USD)", "Polar Revenue (USD)")}</span>
            <strong>{formatUsdFromCents(data.summary.revenueUsdCents)}</strong>
          </div>
          <div className="billing-stat-box">
            <span>{t("Tổng Token đã cấp", "Total Tokens Granted")}</span>
            <strong>+{number(data.summary.creditsGranted)}</strong>
          </div>
        </div>
      )}

      <div className="list-toolbar" style={{ marginBottom: 12 }}>
        <span>{number(orders.length)} {t("đơn hàng", "orders")}</span>
        <div className="toolbar-controls">
          <select
            aria-label={t("Lọc cổng thanh toán", "Filter provider")}
            value={providerFilter}
            onChange={e => setProviderFilter(e.target.value as "all" | "payos" | "polar")}
          >
            <option value="all">{t("Tất cả cổng", "All providers")}</option>
            <option value="payos">PayOS (VND)</option>
            <option value="polar">Polar (USD)</option>
          </select>
          <select
            aria-label={t("Lọc trạng thái", "Filter status")}
            value={statusFilter}
            onChange={e => setStatusFilter(e.target.value as "all" | BillingOrder["status"])}
          >
            <option value="all">{t("Tất cả trạng thái", "All statuses")}</option>
            <option value="paid">{t("Đã thanh toán", "Paid")}</option>
            <option value="pending">{t("Đang chờ", "Pending")}</option>
            <option value="cancelled">{t("Đã hủy", "Cancelled")}</option>
            <option value="failed">{t("Thất bại", "Failed")}</option>
          </select>
        </div>
      </div>

      <div className="studio-table-wrap" tabIndex={0} role="region" aria-label={t("Bảng đơn thanh toán", "Orders table")}>
        {loading ? (
          <p style={{ padding: 16, color: "var(--s-muted)" }}>{t("Đang tải dữ liệu…", "Loading…")}</p>
        ) : !orders.length ? (
          <p style={{ padding: 16, color: "var(--s-muted)" }}>
            {t("Chưa có đơn hàng phù hợp bộ lọc.", "No matching orders yet.")}
          </p>
        ) : (
          <table className="studio-table">
            <thead>
              <tr>
                <th>{t("Mã đơn", "Order")}</th>
                <th>{t("Người dùng", "User")}</th>
                <th>{t("Sản phẩm", "Item")}</th>
                <th>{t("Cổng", "Gateway")}</th>
                <th>{t("Số tiền", "Amount")}</th>
                <th>{t("Token", "Tokens")}</th>
                <th>{t("Trạng thái", "Status")}</th>
                <th>{t("Thời gian", "Created")}</th>
              </tr>
            </thead>
            <tbody>
              {orders.map(order => (
                <tr key={order.id}>
                  <td>
                    <strong>#{order.orderCode}</strong>
                    <small style={{ display: "block", color: "var(--s-muted)" }}>{order.providerRef}</small>
                  </td>
                  <td>
                    <strong>{order.userName}</strong>
                    <small>{order.userEmail}</small>
                  </td>
                  <td>{order.itemName}</td>
                  <td>{order.provider === "payos" ? "PayOS" : "Polar"}</td>
                  <td>
                    <strong>
                      {order.currency === "VND"
                        ? `${number(order.amount)}đ`
                        : `${formatUsdFromCents(order.amount)} USD`}
                    </strong>
                  </td>
                  <td>+{number(order.creditsToGrant)}</td>
                  <td>
                    <span className={`billing-status-pill is-${order.status}`}>
                      {statusLabel(order.status)}
                    </span>
                  </td>
                  <td>{date(order.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
