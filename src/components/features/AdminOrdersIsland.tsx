"use client";

import { useCallback, useEffect, useState } from "react";
import { Eye, EyeOff, X } from "lucide-react";
import { formatVnd } from "@/lib/format";
import type {
  AdminKpis,
  OrderStatus,
  OrderSummary,
  PaginatedOrders,
  PaymentStatus,
} from "@/types/domain";

export function AdminOrdersIsland() {
  const [kpis, setKpis] = useState<AdminKpis>({
    totalOrders: 0,
    webOrders: 0,
    zaloOrders: 0,
    aiOrders: 0,
    totalRevenueVnd: 0,
  });
  const [ordersPage, setOrdersPage] = useState<PaginatedOrders>({
    items: [],
    total: 0,
    page: 1,
    pageSize: 10,
    totalPages: 1,
  });
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [previewOrder, setPreviewOrder] = useState<OrderSummary | null>(null);
  const [togglingVisibility, setTogglingVisibility] = useState(false);

  const loadOrders = useCallback(async () => {
    setLoading(true);
    try {
      const sp = new URLSearchParams({
        query,
        status,
        page: String(page),
        pageSize: "8",
      });
      const res = await fetch(`/api/admin/orders?${sp.toString()}`);
      const json = (await res.json()) as {
        ok: boolean;
        data?: { kpis: AdminKpis; ordersPage: PaginatedOrders };
      };
      if (json.ok && json.data) {
        setKpis(json.data.kpis);
        setOrdersPage(json.data.ordersPage);
      }
    } finally {
      setLoading(false);
    }
  }, [query, status, page]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadOrders();
    }, 150);
    return () => clearTimeout(timer);
  }, [loadOrders]);

  async function handleStatusChange(
    order: OrderSummary,
    nextOrderStatus: OrderStatus,
    nextPaymentStatus: PaymentStatus,
  ) {
    setUpdatingId(order.id);
    try {
      const res = await fetch("/api/admin/orders", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderId: order.id,
          orderStatus: nextOrderStatus,
          paymentStatus: nextPaymentStatus,
        }),
      });
      if (res.ok) {
        await loadOrders();
      }
    } finally {
      setUpdatingId(null);
    }
  }

  async function handleToggleCustomVisibility(
    customPadId: string,
    nextPublic: boolean,
  ) {
    setTogglingVisibility(true);
    try {
      const res = await fetch("/api/admin/custom-pads", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ customPadId, isPublic: nextPublic }),
      });
      if (res.ok) {
        setPreviewOrder((prev) =>
          prev?.customPadPreview
            ? {
                ...prev,
                customPadPreview: {
                  ...prev.customPadPreview,
                  isPublic: nextPublic,
                },
              }
            : prev,
        );
        await loadOrders();
      }
    } finally {
      setTogglingVisibility(false);
    }
  }

  return (
    <div className="space-y-8">
      <section>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-surface-container-lowest p-5 rounded-lg border border-outline-variant/50">
            <div className="text-xs text-on-surface-variant uppercase tracking-wider mb-1">
              Tổng đơn
            </div>
            <div className="font-headline-md text-3xl font-semibold text-primary">
              {kpis.totalOrders}
            </div>
          </div>
          <div className="bg-surface-container-lowest p-5 rounded-lg border border-outline-variant/50">
            <div className="text-xs text-on-surface-variant uppercase tracking-wider mb-1">
              Đặt Web
            </div>
            <div className="font-headline-md text-3xl font-semibold text-primary">
              {kpis.webOrders}
            </div>
          </div>
          <div className="bg-surface-container-lowest p-5 rounded-lg border border-outline-variant/50">
            <div className="text-xs text-on-surface-variant uppercase tracking-wider mb-1">
              Zalo
            </div>
            <div className="font-headline-md text-3xl font-semibold text-primary">
              {kpis.zaloOrders}
            </div>
          </div>
          <div className="bg-surface-container-lowest p-5 rounded-lg border border-outline-variant/50">
            <div className="text-xs text-on-surface-variant uppercase tracking-wider mb-1">
              AI Chat
            </div>
            <div className="font-headline-md text-3xl font-semibold text-primary">
              {kpis.aiOrders}
            </div>
          </div>
        </div>
      </section>

      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2">
          <div className="flex items-baseline gap-3">
            <h2 className="font-headline-sm text-xl font-semibold text-primary">
              Danh Sách Đơn Hàng
            </h2>
            <span className="text-sm text-on-surface-variant">
              {ordersPage.total} đơn phù hợp · Doanh thu {formatVnd(kpis.totalRevenueVnd)}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="relative min-w-[260px]">
              <input
                value={query}
                onChange={(e) => {
                  setPage(1);
                  setQuery(e.target.value);
                }}
                className="w-full pl-3 pr-3 py-1.5 rounded-lg border border-outline-variant/60 bg-surface-container-lowest text-sm focus:border-secondary focus:ring-1 focus:ring-secondary outline-none"
                placeholder="Tìm mã đơn, tên khách, số điện thoại..."
                type="text"
              />
            </div>

            <select
              value={status}
              onChange={(e) => {
                setPage(1);
                setStatus(e.target.value);
              }}
              className="py-1.5 px-3 rounded-lg border border-outline-variant/60 bg-surface-container-lowest text-sm focus:border-secondary outline-none"
            >
              <option value="all">Tất cả trạng thái</option>
              <option value="new">Mới tiếp nhận</option>
              <option value="confirmed">Đã xác nhận</option>
              <option value="shipping">Đang giao hỏa tốc</option>
              <option value="completed">Đã hoàn thành</option>
              <option value="cancelled">Đã hủy</option>
            </select>

            <a
              href={`/api/admin/orders/export?status=${encodeURIComponent(status)}`}
              className="px-3.5 py-1.5 rounded-lg border border-outline-variant hover:bg-surface-container text-sm font-medium text-on-surface transition-colors whitespace-nowrap"
            >
              Xuất file
            </a>
          </div>
        </div>

        <div className="bg-surface-container-lowest rounded-lg border border-outline-variant/40 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead className="bg-surface-container-low border-b border-outline-variant/40 text-xs font-semibold text-on-surface-variant">
                <tr>
                  <th className="py-3 px-4">Mã đơn</th>
                  <th className="py-3 px-4">Kênh</th>
                  <th className="py-3 px-4">Khách &amp; SĐT</th>
                  <th className="py-3 px-4">Sản phẩm tóm tắt</th>
                  <th className="py-3 px-4 text-right">Tổng tiền</th>
                  <th className="py-3 px-4">Thanh toán</th>
                  <th className="py-3 px-4">Trạng thái</th>
                  <th className="py-3 px-4 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/30">
                {loading ? (
                  <tr>
                    <td colSpan={8} className="py-10 text-center text-xs text-outline">
                      Đang tải dữ liệu đơn hàng...
                    </td>
                  </tr>
                ) : ordersPage.items.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-10 text-center text-xs text-outline">
                      Không có đơn hàng nào khớp bộ lọc.
                    </td>
                  </tr>
                ) : (
                  ordersPage.items.map((order) => (
                    <tr
                      key={order.id}
                      className="hover:bg-surface-container/50 transition-colors"
                    >
                      <td className="py-3 px-4 font-mono font-medium text-xs text-primary">
                        {order.orderCode}
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`text-xs px-2 py-0.5 rounded border ${
                            order.channel === "AI MCP"
                              ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                              : order.channel === "Zalo"
                                ? "bg-sky-50 text-sky-800 border-sky-200"
                                : "bg-indigo-50 text-indigo-900 border-indigo-200"
                          }`}
                        >
                          {order.channel}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-medium text-primary">
                          {order.customerName}
                        </div>
                        <div className="text-xs text-on-surface-variant">
                          {order.customerPhoneMasked}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs text-on-surface max-w-xs">
                        <div>{order.itemsSummary}</div>
                        {order.customPadPreview && (
                          <button
                            type="button"
                            onClick={() => setPreviewOrder(order)}
                            className="mt-1.5 inline-flex items-center gap-2 px-2 py-1 rounded border border-secondary/40 bg-secondary-fixed/30 hover:bg-secondary-fixed/60 text-[11px] font-medium text-primary cursor-pointer"
                          >
                            <img
                              src={order.customPadPreview.imageData}
                              alt={order.customPadPreview.sizeLabel}
                              className="w-7 h-5 rounded object-cover border border-outline-variant/40"
                            />
                            <span>Xem ảnh in ({order.customPadPreview.sizeCode})</span>
                          </button>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right font-medium text-primary whitespace-nowrap">
                        <div>{formatVnd(order.totalVnd)}</div>
                        {order.voucherCode && order.discountVnd && order.discountVnd > 0 ? (
                          <div className="text-[11px] font-normal text-emerald-700">
                            {order.voucherCode} (-{formatVnd(order.discountVnd)})
                          </div>
                        ) : null}
                      </td>
                      <td className="py-3 px-4">
                        <select
                          disabled={updatingId === order.id}
                          value={order.paymentStatus}
                          onChange={(e) =>
                            void handleStatusChange(
                              order,
                              order.orderStatus,
                              e.target.value as PaymentStatus,
                            )
                          }
                          className="text-xs rounded border border-outline-variant/60 bg-surface-container-lowest px-2 py-1"
                        >
                          <option value="unpaid">Chưa thanh toán</option>
                          <option value="deposit_500k">Đã cọc 500k</option>
                          <option value="paid">Đã chuyển khoản</option>
                        </select>
                      </td>
                      <td className="py-3 px-4">
                        <select
                          disabled={updatingId === order.id}
                          value={order.orderStatus}
                          onChange={(e) =>
                            void handleStatusChange(
                              order,
                              e.target.value as OrderStatus,
                              order.paymentStatus,
                            )
                          }
                          className="text-xs rounded border border-outline-variant/60 bg-surface-container-lowest px-2 py-1"
                        >
                          <option value="new">Mới tiếp nhận</option>
                          <option value="confirmed">Đã xác nhận</option>
                          <option value="shipping">Đang giao hỏa tốc</option>
                          <option value="completed">Đã hoàn thành</option>
                          <option value="cancelled">Đã hủy</option>
                        </select>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <a
                          href={`https://zalo.me/${order.customerPhoneRaw ?? ""}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs font-medium text-secondary hover:underline"
                        >
                          Nhắn Zalo
                        </a>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="flex items-center justify-between pt-3 text-xs text-on-surface-variant">
          <div>
            Hiển thị {ordersPage.items.length} / {ordersPage.total} đơn
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={ordersPage.page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="px-2.5 py-1 rounded border border-outline-variant disabled:opacity-50 cursor-pointer"
            >
              Trước
            </button>
            <span className="px-2.5 py-1 rounded bg-secondary-fixed text-on-secondary-fixed font-semibold">
              {ordersPage.page} / {ordersPage.totalPages}
            </span>
            <button
              type="button"
              disabled={ordersPage.page >= ordersPage.totalPages}
              onClick={() =>
                setPage((p) => Math.min(ordersPage.totalPages, p + 1))
              }
              className="px-2.5 py-1 rounded border border-outline-variant hover:bg-surface-container disabled:opacity-50 cursor-pointer"
            >
              Sau
            </button>
          </div>
        </div>
      </section>

      {previewOrder?.customPadPreview && (
        <div className="fixed inset-0 z-50 bg-tertiary/65 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-surface-container-lowest max-w-lg w-full rounded-lg filigree-gold-border shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-outline-variant/30 bg-surface-container-low flex items-center justify-between">
              <div>
                <h3 className="font-headline-sm text-base text-primary font-semibold">
                  File In Pad Custom · {previewOrder.orderCode}
                </h3>
                <p className="text-xs text-on-surface-variant">
                  {previewOrder.customerName} · Kích thước{" "}
                  <strong>{previewOrder.customPadPreview.sizeLabel}</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewOrder(null)}
                className="p-1 text-outline hover:text-primary cursor-pointer"
                aria-label="Đóng"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <div className="rounded-lg bg-[#161e19] p-3 border border-outline-variant/40">
                <img
                  src={previewOrder.customPadPreview.imageData}
                  alt={`File in ${previewOrder.orderCode}`}
                  className="w-full max-h-80 object-contain rounded"
                />
              </div>
              <div className="flex items-center justify-between gap-3 text-xs">
                <span className="text-on-surface-variant">
                  Hiển thị ở trang cộng đồng:{" "}
                  <strong className="text-primary">
                    {previewOrder.customPadPreview.isPublic ? "Đang hiện" : "Đang ẩn"}
                  </strong>
                </span>
                <button
                  type="button"
                  disabled={togglingVisibility}
                  onClick={() =>
                    void handleToggleCustomVisibility(
                      previewOrder.customPadPreview!.id,
                      !previewOrder.customPadPreview!.isPublic,
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-outline-variant hover:border-primary text-primary font-medium cursor-pointer disabled:opacity-50"
                >
                  {previewOrder.customPadPreview.isPublic ? (
                    <>
                      <EyeOff className="w-3.5 h-3.5" />
                      Ẩn khỏi cộng đồng
                    </>
                  ) : (
                    <>
                      <Eye className="w-3.5 h-3.5" />
                      Hiện lại ở cộng đồng
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
