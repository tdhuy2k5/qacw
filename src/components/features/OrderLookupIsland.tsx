"use client";

import { useCallback, useEffect, useState } from "react";
import { Loader2, Search } from "lucide-react";
import { useCart } from "@/hooks/useCart";
import {
  formatOrderStatusLabel,
  formatPaymentStatusLabel,
  formatVnd,
} from "@/lib/format";
import type { OrderPublicStatus } from "@/types/domain";

const STEPS = [
  { key: "new", label: "Mới tiếp nhận" },
  { key: "confirmed", label: "Đã xác nhận" },
  { key: "shipping", label: "Đang giao hỏa tốc" },
  { key: "completed", label: "Hoàn thành" },
];

export function OrderLookupIsland({
  initialOrderCode = "",
}: {
  initialOrderCode?: string;
}) {
  const { recentOrders } = useCart();
  const [orderCode, setOrderCode] = useState(initialOrderCode);
  const [phone, setPhone] = useState("");
  const [orderResult, setOrderResult] = useState<OrderPublicStatus | null>(null);
  const [orderError, setOrderError] = useState<string | null>(null);
  const [orderLoading, setOrderLoading] = useState(false);
  const [cancelConfirmOpen, setCancelConfirmOpen] = useState(false);
  const [cancelPhoneInput, setCancelPhoneInput] = useState("");
  const [cancelling, setCancelling] = useState(false);
  const [cancelFeedback, setCancelFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const runOrderLookup = useCallback(async (codeVal: string, phoneVal: string) => {
    setOrderLoading(true);
    setOrderError(null);
    setOrderResult(null);
    setCancelConfirmOpen(false);
    setCancelFeedback(null);
    try {
      const sp = new URLSearchParams({ orderCode: codeVal, phone: phoneVal });
      const res = await fetch(`/api/orders/lookup?${sp.toString()}`);
      const json = (await res.json()) as {
        ok: boolean;
        data?: OrderPublicStatus;
        error?: { message: string };
      };
      if (!res.ok || !json.ok || !json.data) {
        setOrderError(json.error?.message || "Không tìm thấy đơn hàng.");
        return;
      }
      setOrderResult(json.data);
    } catch {
      setOrderError("Lỗi kết nối khi tra cứu đơn hàng.");
    } finally {
      setOrderLoading(false);
    }
  }, []);

  useEffect(() => {
    if (initialOrderCode) {
      const matched = recentOrders.find((o) => o.orderCode === initialOrderCode);
      if (matched) {
        setOrderCode(matched.orderCode);
        setPhone(matched.phoneTail);
        void runOrderLookup(matched.orderCode, matched.phoneTail);
      }
    }
  }, [initialOrderCode, recentOrders, runOrderLookup]);

  async function handleCancelLookupOrder() {
    if (!orderResult) return;
    setCancelling(true);
    setCancelFeedback(null);
    const effectivePhone =
      cancelPhoneInput.trim() || (phone.replace(/\D/g, "").length >= 9 ? phone : "");
    try {
      const res = await fetch("/api/orders/cancel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderCode: orderResult.orderCode,
          phone: effectivePhone || undefined,
        }),
      });
      const json = (await res.json()) as {
        ok: boolean;
        data?: { order: { orderCode: string; refundedVnd?: number; voucherCode?: string | null } };
        error?: { message?: string };
      };
      if (!res.ok || !json.ok || !json.data) {
        setCancelFeedback({
          type: "error",
          text: json.error?.message || "Không thể hủy đơn hàng.",
        });
        return;
      }
      setOrderResult((prev) =>
        prev
          ? {
              ...prev,
              orderStatus: "cancelled",
              paymentStatus:
                json.data?.order.refundedVnd && json.data.order.refundedVnd > 0
                  ? "unpaid"
                  : prev.paymentStatus,
            }
          : prev,
      );
      setCancelConfirmOpen(false);
      const refundNote =
        json.data.order.refundedVnd && json.data.order.refundedVnd > 0
          ? ` Đã hoàn ${formatVnd(json.data.order.refundedVnd)} vào Ví Credit.`
          : "";
      setCancelFeedback({
        type: "success",
        text: `Đã hủy thành công đơn ${json.data.order.orderCode}.${refundNote}`,
      });
    } catch {
      setCancelFeedback({
        type: "error",
        text: "Lỗi kết nối khi hủy đơn hàng.",
      });
    } finally {
      setCancelling(false);
    }
  }

  const currentStepIdx = orderResult
    ? STEPS.findIndex((s) => s.key === orderResult.orderStatus)
    : -1;

  return (
    <div className="max-w-3xl mx-auto px-6 py-16 space-y-8">
      <div className="text-center space-y-3">
        <span className="text-xs uppercase tracking-widest text-secondary font-semibold">
          Theo Dõi Vận Đơn
        </span>
        <h1 className="font-headline-lg text-3xl lg:text-4xl text-primary font-normal">
          Tra Cứu Đơn Hàng
        </h1>
        <p className="text-sm text-on-surface-variant">
          Kiểm tra tiến độ xử lý đơn từ SQLite (đặt qua Web, Zalo hoặc AI MCP) bằng mã đơn và 4 số cuối điện thoại.
        </p>
      </div>

      <div className="bg-surface-container-lowest rounded-lg filigree-gold-border p-6 lg:p-8 space-y-6">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void runOrderLookup(orderCode, phone);
          }}
          className="grid grid-cols-1 sm:grid-cols-3 gap-4"
        >
          <input
            required
            value={orderCode}
            onChange={(e) => setOrderCode(e.target.value)}
            placeholder="Mã đơn (VD: QACW-20261116-8421)"
            className="px-3.5 py-2.5 text-sm rounded border border-outline-variant/60 bg-surface-container-lowest focus:border-primary outline-none font-mono"
          />
          <input
            required
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="SĐT hoặc 4 số cuối (VD: 2892)"
            className="px-3.5 py-2.5 text-sm rounded border border-outline-variant/60 bg-surface-container-lowest focus:border-primary outline-none"
          />
          <button
            type="submit"
            disabled={orderLoading}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded bg-primary text-surface-bright text-xs uppercase tracking-wider font-medium hover:bg-tertiary-container cursor-pointer disabled:opacity-50"
          >
            {orderLoading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Search className="w-4 h-4" />
            )}
            {orderLoading ? "Đang tìm..." : "Tra Cứu"}
          </button>
        </form>

        <div className="space-y-2 text-xs text-outline">
          <div className="flex flex-wrap items-center gap-2">
            <span>Bấm thử nhanh đơn mẫu:</span>
            {[
              { code: "QACW-20261116-8421", phone: "2892", label: "Đơn AI MCP (8421)" },
              { code: "QACW-20261116-8420", phone: "5415", label: "Đơn Zalo (8420)" },
              { code: "QACW-20261116-8419", phone: "1321", label: "Đơn Web (8419)" },
            ].map((sample) => (
              <button
                key={sample.code}
                type="button"
                onClick={() => {
                  setOrderCode(sample.code);
                  setPhone(sample.phone);
                  void runOrderLookup(sample.code, sample.phone);
                }}
                className="px-2.5 py-1 rounded bg-surface-container-low border border-outline-variant/40 text-secondary hover:text-primary hover:border-primary cursor-pointer font-mono text-[11px]"
              >
                {sample.label}
              </button>
            ))}
          </div>

          {recentOrders.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <span className="text-primary font-medium">Đơn vừa đặt trên máy này:</span>
              {recentOrders.map((r) => (
                <button
                  key={r.orderCode}
                  type="button"
                  onClick={() => {
                    setOrderCode(r.orderCode);
                    setPhone(r.phoneTail);
                    void runOrderLookup(r.orderCode, r.phoneTail);
                  }}
                  className="px-2.5 py-1 rounded bg-secondary-fixed/50 border border-secondary/30 text-on-secondary-fixed cursor-pointer font-mono text-[11px]"
                >
                  {r.orderCode} ({r.channel})
                </button>
              ))}
            </div>
          )}
        </div>

        {orderError && (
          <div className="p-3 rounded bg-error-container text-on-error-container text-xs">
            {orderError}
          </div>
        )}

        {orderResult && (
          <div className="p-5 rounded-lg bg-surface-container-low border border-outline-variant/40 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-outline-variant/30 pb-3">
              <div>
                <span className="font-mono text-sm font-semibold text-primary">
                  {orderResult.orderCode}
                </span>
                <span className="ml-2 text-xs px-2 py-0.5 rounded bg-surface-container text-primary">
                  Kênh: {orderResult.channel}
                </span>
              </div>
              <div className="flex gap-2">
                <span className="text-xs px-2.5 py-1 rounded bg-secondary-fixed text-on-secondary-fixed font-medium">
                  {formatOrderStatusLabel(orderResult.orderStatus)}
                </span>
                <span className="text-xs px-2.5 py-1 rounded bg-surface-container-lowest border border-outline-variant/40 text-primary">
                  {formatPaymentStatusLabel(orderResult.paymentStatus)}
                </span>
              </div>
            </div>

            {orderResult.orderStatus !== "cancelled" && (
              <div className="grid grid-cols-4 gap-2">
                {STEPS.map((step, i) => {
                  const done = currentStepIdx >= i;
                  return (
                    <div
                      key={step.key}
                      className={`p-2 rounded text-center text-[11px] border ${
                        done
                          ? "bg-primary text-surface-bright border-primary font-medium"
                          : "bg-surface-container-lowest text-outline border-outline-variant/40"
                      }`}
                    >
                      {step.label}
                    </div>
                  );
                })}
              </div>
            )}

            <div className="text-xs space-y-1.5 text-on-surface-variant">
              <p>
                Khách hàng: <strong className="text-primary">{orderResult.customerName}</strong> ({orderResult.customerPhoneMasked})
              </p>
              <div className="bg-surface-container-lowest rounded border border-outline-variant/30 p-3 space-y-1.5">
                {orderResult.items.map((item, idx) => (
                  <div key={idx} className="flex justify-between gap-2">
                    <span className="text-primary">
                      {item.productName} × {item.quantity}
                    </span>
                    <span className="font-medium text-primary">
                      {formatVnd(item.subtotalVnd)}
                    </span>
                  </div>
                ))}
                {orderResult.voucherCode && orderResult.discountVnd && orderResult.discountVnd > 0 ? (
                  <div className="flex justify-between gap-2 text-emerald-700">
                    <span>Giảm giá Voucher ({orderResult.voucherCode})</span>
                    <span>-{formatVnd(orderResult.discountVnd)}</span>
                  </div>
                ) : null}
                <div className="pt-2 border-t border-outline-variant/30 flex justify-between font-semibold text-primary">
                  <span>Tổng thanh toán</span>
                  <span>{formatVnd(orderResult.totalVnd)}</span>
                </div>
              </div>
            </div>

            {cancelFeedback && (
              <div
                className={`p-3 rounded border text-xs ${
                  cancelFeedback.type === "success"
                    ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                    : "bg-error-container border-red-200 text-on-error-container"
                }`}
              >
                {cancelFeedback.text}
              </div>
            )}

            {(orderResult.orderStatus === "new" ||
              orderResult.orderStatus === "confirmed") && (
              <div className="pt-3 border-t border-outline-variant/30 space-y-2.5">
                {!cancelConfirmOpen ? (
                  <button
                    type="button"
                    onClick={() => {
                      setCancelFeedback(null);
                      setCancelPhoneInput(
                        phone.replace(/\D/g, "").length >= 9 ? phone : "",
                      );
                      setCancelConfirmOpen(true);
                    }}
                    className="px-4 py-2 rounded border border-red-300 text-red-700 hover:bg-red-50 text-xs font-medium cursor-pointer transition-colors"
                  >
                    Hủy đơn hàng này
                  </button>
                ) : (
                  <div className="p-3 rounded bg-surface-container-lowest border border-red-200 space-y-2.5">
                    <p className="text-xs text-primary font-medium">
                      Xác nhận hủy đơn {orderResult.orderCode}?
                    </p>
                    {phone.replace(/\D/g, "").length < 9 && (
                      <input
                        value={cancelPhoneInput}
                        onChange={(e) => setCancelPhoneInput(e.target.value)}
                        placeholder="Nhập đầy đủ SĐT đặt hàng để xác minh (nếu chưa đăng nhập)"
                        className="w-full px-3 py-2 text-xs rounded border border-outline-variant/60 bg-background focus:border-primary outline-none"
                      />
                    )}
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={cancelling}
                        onClick={() => void handleCancelLookupOrder()}
                        className="px-3.5 py-1.5 rounded bg-error text-white text-xs font-medium hover:opacity-90 cursor-pointer disabled:opacity-50 inline-flex items-center gap-1.5"
                      >
                        {cancelling && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                        <span>Xác nhận hủy đơn</span>
                      </button>
                      <button
                        type="button"
                        disabled={cancelling}
                        onClick={() => setCancelConfirmOpen(false)}
                        className="px-3 py-1.5 rounded border border-outline-variant text-xs text-on-surface-variant hover:text-primary cursor-pointer"
                      >
                        Quay lại
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
