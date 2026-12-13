"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ChevronDown,
  ChevronUp,
  Loader2,
  X,
} from "lucide-react";
import {
  VoucherCodeInput,
  type VoucherCodeInputHandle,
} from "@/components/features/VoucherCodeInput";
import { formatVnd } from "@/lib/format";
import type {
  AgentCompareOffersResult,
  AgentDecisionLog,
  AgentOfferComparisonItem,
  AgentOrderSummary,
  AgentPreference,
  AgentWalletSummary,
  VoucherPreviewResult,
} from "@/types/domain";

interface ApiEnvelope<T> {
  ok: boolean;
  data?: T;
  error?: { message?: string };
}

async function apiRequest<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });
  let json: ApiEnvelope<T> | null = null;
  try {
    json = (await res.json()) as ApiEnvelope<T>;
  } catch {
    throw new Error("Phản hồi máy chủ không hợp lệ.");
  }
  if (!res.ok || !json?.ok || json.data === undefined) {
    throw new Error(json?.error?.message || "Yêu cầu thất bại. Vui lòng thử lại.");
  }
  return json.data;
}

function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  try {
    return new Intl.DateTimeFormat("vi-VN", {
      day: "2-digit",
      month: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

const PREFERENCE_OPTIONS: Array<{ value: AgentPreference; label: string }> = [
  { value: "balanced", label: "Cân bằng" },
  { value: "cheapest", label: "Rẻ nhất" },
  { value: "highest_trust", label: "Uy tín nhất" },
  { value: "fastest", label: "Giao nhanh" },
];

function getCycleStatusStyle(status: string): {
  label: string;
  className: string;
} {
  switch (status) {
    case "ORDERED":
      return {
        label: "ORDERED · Đã đặt bằng Ví Credit",
        className: "border-emerald-500/40 bg-emerald-950/40 text-emerald-200",
      };
    case "PENDING_APPROVAL":
      return {
        label: "PENDING_APPROVAL · Chờ duyệt Human-in-the-Loop",
        className: "border-amber-500/40 bg-amber-950/40 text-amber-200",
      };
    default:
      return {
        label: status,
        className: "border-white/20 bg-white/5 text-[#E3E3E3]",
      };
  }
}

export interface AgentOfferCompareCardProps {
  productId: string;
  initialData?: AgentCompareOffersResult;
  authenticated?: boolean;
  walletBalanceVnd: number;
  onClose: () => void;
  onOrderCompleted: (msg: string, orderCode?: string | null) => void;
}

export function AgentOfferCompareCard({
  productId,
  initialData,
  authenticated = false,
  walletBalanceVnd,
  onClose,
  onOrderCompleted,
}: AgentOfferCompareCardProps) {
  const [preference, setPreference] = useState<AgentPreference>(
    initialData?.preference ?? "balanced",
  );
  const [compareData, setCompareData] = useState<AgentCompareOffersResult | null>(
    initialData ?? null,
  );
  const [loading, setLoading] = useState(!initialData);
  const [error, setError] = useState<string | null>(null);
  const [reviewsOpen, setReviewsOpen] = useState(false);

  const [orderingOfferId, setOrderingOfferId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(
    null,
  );

  const [appliedVoucher, setAppliedVoucher] = useState<VoucherPreviewResult | null>(null);
  const voucherRef = useRef<VoucherCodeInputHandle>(null);
  const skipInitialFetchRef = useRef(Boolean(initialData));

  const fetchComparison = useCallback(
    async (pref: AgentPreference) => {
      setLoading(true);
      setError(null);
      try {
        const result = await apiRequest<AgentCompareOffersResult>(
          `/api/agent/compare?productId=${encodeURIComponent(productId)}&preference=${encodeURIComponent(pref)}`,
        );
        setCompareData(result);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Không thể tải bảng so sánh Shop.");
      } finally {
        setLoading(false);
      }
    },
    [productId],
  );

  useEffect(() => {
    setFeedback(null);
    setAppliedVoucher(null);
  }, [productId]);

  useEffect(() => {
    if (skipInitialFetchRef.current) {
      skipInitialFetchRef.current = false;
      return;
    }
    void fetchComparison(preference);
  }, [fetchComparison, preference]);

  async function handleQuickCreditOrder(offer: AgentOfferComparisonItem) {
    if (!compareData || orderingOfferId) return;
    setOrderingOfferId(offer.offerId);
    setFeedback(null);

    const vCheck = await voucherRef.current?.ensureApplied();
    if (vCheck && !vCheck.ok) {
      setFeedback({ type: "error", text: vCheck.error || "Mã voucher không hợp lệ." });
      setOrderingOfferId(null);
      return;
    }
    const verifiedVoucherCode =
      vCheck?.preview?.voucher.code ?? appliedVoucher?.voucher.code;

    const idempotencyKey =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `agent-${offer.offerId}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    try {
      const res = await apiRequest<{
        order: AgentOrderSummary;
        idempotentReplay: boolean;
        walletBalanceVnd: number;
        mirroredOrderCode: string | null;
      }>("/api/agent/orders", {
        method: "POST",
        body: JSON.stringify({
          offerId: offer.offerId,
          quantity: 1,
          idempotencyKey,
          voucherCode: verifiedVoucherCode,
        }),
      });

      const orderCode = res.mirroredOrderCode ?? res.order.orderCode;
      const voucherNote =
        res.order.voucherCode && res.order.discountVnd && res.order.discountVnd > 0
          ? ` (áp dụng voucher ${res.order.voucherCode} giảm ${formatVnd(res.order.discountVnd)})`
          : "";
      const msg =
        res.order.status === "PENDING_APPROVAL"
          ? `Đơn ${orderCode} cho ${compareData.product.name} tại ${offer.shopName} (${formatVnd(res.order.totalVnd)}) đang chờ duyệt Human-in-the-Loop trong mục Agent Commerce.`
          : `Đã đặt thành công ${compareData.product.name} tại ${offer.shopName} (${formatVnd(res.order.totalVnd)}${voucherNote}) bằng Ví Credit — Mã đơn: ${orderCode} · Trạng thái: Đã thanh toán (đã đồng bộ hệ thống đơn hàng). Số dư còn lại: ${formatVnd(res.walletBalanceVnd)}.`;

      if (appliedVoucher) {
        setAppliedVoucher(null);
      }
      setFeedback({ type: "success", text: msg });
      onOrderCompleted(msg, orderCode);
      void fetchComparison(preference);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Đặt hàng bằng Credit thất bại.";
      setFeedback({ type: "error", text: msg });
    } finally {
      setOrderingOfferId(null);
    }
  }

  return (
    <div className="rounded-2xl bg-[#1E1F20] border border-white/12 shadow-2xl overflow-hidden">
      {/* Header */}
      <div className="px-4 py-3 bg-[#282A2C]/80 border-b border-white/10 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] uppercase tracking-wider font-medium text-[#E5C17B]">
            So sánh đa nhà cung cấp
          </p>
          <h3 className="text-sm font-semibold text-white truncate">
            {compareData?.product.name ?? "Đang phân tích báo giá các Shop..."}
          </h3>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-1.5 rounded-full text-[#9AA0A6] hover:text-white hover:bg-white/10 transition-colors cursor-pointer shrink-0"
          aria-label="Đóng bảng so sánh"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="p-4 space-y-4">
        {/* Preference pills + Wallet indicator */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {PREFERENCE_OPTIONS.map((opt) => {
              const active = preference === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => {
                    setPreference(opt.value);
                  }}
                  className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors cursor-pointer ${
                    active
                      ? "bg-emerald-500/20 text-emerald-200 border-emerald-400/50"
                      : "bg-[#131314] text-[#C4C7C5] border-white/10 hover:border-white/25 hover:text-white"
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
          {authenticated ? (
            <span className="text-[11px] text-[#9AA0A6]">
              Ví Credit:{" "}
              <strong className="text-[#E5C17B]">{formatVnd(walletBalanceVnd)}</strong>
            </span>
          ) : (
            <Link
              href="/tai-khoan"
              className="text-[11px] text-[#E5C17B] hover:underline font-medium"
            >
              Đăng nhập để dùng Ví Credit →
            </Link>
          )}
        </div>

        {!authenticated && (
          <div className="p-3 rounded-xl bg-amber-950/30 border border-amber-500/30 text-xs text-amber-100 flex flex-wrap items-center justify-between gap-2">
            <span>
              Thanh toán bằng <strong>Ví Credit</strong> yêu cầu đăng nhập (kèm SĐT &amp; Địa chỉ để đồng bộ tra cứu đơn).
            </span>
            <Link
              href="/tai-khoan"
              className="px-3 py-1 rounded-full bg-amber-400 text-[#131314] font-semibold hover:bg-amber-300 transition-colors shrink-0"
            >
              Đăng nhập / Đăng ký
            </Link>
          </div>
        )}

        {loading ? (
          <div className="py-8 flex items-center justify-center gap-2.5 text-xs text-[#9AA0A6]">
            <Loader2 className="w-4 h-4 animate-spin text-emerald-400" />
            <span>Đang chấm điểm giá, phí ship, độ uy tín &amp; đánh giá...</span>
          </div>
        ) : error ? (
          <div className="p-3.5 rounded-xl bg-red-950/40 border border-red-500/30 text-xs text-red-200">
            {error}
          </div>
        ) : compareData ? (
          <>
            {/* AI Explanation Banner */}
            <div className="p-3.5 rounded-xl bg-emerald-950/20 border border-emerald-500/25 space-y-1 text-xs text-[#E3E3E3] leading-relaxed">
              <p className="font-semibold text-[#E5C17B]">Đề xuất tối ưu</p>
              <p>{compareData.explanation}</p>
            </div>

            {/* Optional Voucher Input for Credit Purchase */}
            <div className="space-y-1">
              <p className="text-[11px] text-[#9AA0A6]">
                Mã Voucher giảm giá sản phẩm khi mua bằng Credit (tùy chọn, dùng 1 lần):
              </p>
              <VoucherCodeInput
                ref={voucherRef}
                theme="dark"
                subtotalVnd={
                  compareData.recommended?.priceVnd ??
                  compareData.offers[0]?.priceVnd ??
                  compareData.product.priceVnd
                }
                applied={appliedVoucher}
                onApply={setAppliedVoucher}
                placeholder="Nhập mã voucher khi mua bằng Credit"
              />
            </div>

            {/* Ranked Offers List */}
            <div className="space-y-2.5">
              {compareData.offers.map((offer) => {
                const isTop = offer.rank === 1 || compareData.recommended?.offerId === offer.offerId;
                const canBuy = offer.inStock && offer.stock > 0;
                let offerDiscountVnd = 0;
                if (appliedVoucher && offer.priceVnd >= appliedVoucher.voucher.minOrderVnd) {
                  if (appliedVoucher.voucher.discountType === "PERCENT") {
                    offerDiscountVnd = Math.floor(
                      (offer.priceVnd * appliedVoucher.voucher.discountValue) / 100,
                    );
                    if (
                      appliedVoucher.voucher.maxDiscountVnd &&
                      appliedVoucher.voucher.maxDiscountVnd > 0
                    ) {
                      offerDiscountVnd = Math.min(
                        offerDiscountVnd,
                        appliedVoucher.voucher.maxDiscountVnd,
                      );
                    }
                  } else {
                    offerDiscountVnd = Math.min(
                      appliedVoucher.voucher.discountValue,
                      offer.priceVnd,
                    );
                  }
                }
                const effectiveTotalVnd =
                  Math.max(0, offer.priceVnd - offerDiscountVnd) + offer.shippingFeeVnd;
                const insufficientBalance = walletBalanceVnd < effectiveTotalVnd;
                return (
                  <div
                    key={offer.offerId}
                    className={`p-3.5 rounded-xl border transition-colors ${
                      isTop
                        ? "bg-[#282A2C] border-emerald-500/40"
                        : "bg-[#131314]/80 border-white/10"
                    } ${!canBuy ? "opacity-60" : ""}`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                              isTop
                                ? "bg-emerald-500/20 text-emerald-300 border-emerald-500/40"
                                : "bg-white/5 text-[#C4C7C5] border-white/15"
                            }`}
                          >
                            {isTop ? `#1 Đề xuất` : `#${offer.rank}`}
                          </span>
                          <span className="text-sm font-semibold text-white">
                            {offer.shopName}
                          </span>
                          {offer.verified && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-sky-500/15 text-sky-300 border border-sky-500/30">
                              Chính hãng
                            </span>
                          )}
                          <span className="text-[11px] text-[#9AA0A6]">{offer.shopLocation}</span>
                        </div>

                        <p className="text-xs text-[#C4C7C5]">
                          <span className="text-amber-300 font-medium">{offer.shopRating.toFixed(1)} ★</span>
                          {" · "}Uy tín {offer.trustScore}/100
                          {" · "}Giao {offer.deliveryDays} ngày
                          {" · "}Kho{" "}
                          <strong className={canBuy ? "text-white" : "text-red-300"}>
                            {canBuy ? `${offer.stock} sp` : "Hết hàng"}
                          </strong>
                          {" · "}
                          <span className="text-[#E5C17B]">
                            Điểm AI: <strong>{offer.compositeScore.toFixed(1)}</strong>
                          </span>
                        </p>
                      </div>

                      <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0">
                        <div className="text-left sm:text-right">
                          <p className="text-[11px] text-[#9AA0A6]">
                            {formatVnd(offer.priceVnd)} + {formatVnd(offer.shippingFeeVnd)} ship
                            {offerDiscountVnd > 0
                              ? ` · -${formatVnd(offerDiscountVnd)} voucher`
                              : ""}
                          </p>
                          <div className="flex items-baseline sm:justify-end gap-1.5">
                            {offerDiscountVnd > 0 && (
                              <span className="text-xs text-[#9AA0A6] line-through">
                                {formatVnd(offer.totalVnd)}
                              </span>
                            )}
                            <p className="text-sm font-bold text-[#E5C17B]">
                              {formatVnd(effectiveTotalVnd)}
                            </p>
                          </div>
                        </div>

                        {authenticated ? (
                          <button
                            type="button"
                            disabled={!canBuy || orderingOfferId !== null}
                            onClick={() => void handleQuickCreditOrder(offer)}
                            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                              isTop
                                ? "bg-emerald-500 text-[#131314] hover:bg-emerald-400"
                                : "bg-white text-[#131314] hover:bg-white/90"
                            }`}
                            title={
                              insufficientBalance
                                ? "Số dư ví hiện tại thấp hơn tổng tiền — vẫn có thể bấm để kiểm tra"
                                : "Thanh toán tức thì từ Ví Credit"
                            }
                          >
                            {orderingOfferId === offer.offerId && (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            )}
                            <span>Mua bằng Credit</span>
                          </button>
                        ) : (
                          <Link
                            href="/tai-khoan"
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold bg-white/10 text-[#E5C17B] border border-[#E5C17B]/35 hover:bg-white/15 transition-colors"
                          >
                            Đăng nhập để mua Credit
                          </Link>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Collapsible Reviews */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/10">
              <button
                type="button"
                onClick={() => setReviewsOpen((v) => !v)}
                className="inline-flex items-center gap-1.5 text-xs text-[#C4C7C5] hover:text-white transition-colors cursor-pointer"
              >
                {reviewsOpen ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
                <span>Đánh giá khách mua ({compareData.reviews.length})</span>
              </button>
            </div>

            {/* Collapsible Customer Reviews */}
            {reviewsOpen && (
              <div className="space-y-2 rounded-xl bg-[#131314]/80 border border-white/10 p-3 max-h-52 overflow-y-auto">
                {compareData.reviews.length === 0 ? (
                  <p className="text-xs text-[#9AA0A6]">Chưa có đánh giá cho sản phẩm này.</p>
                ) : (
                  compareData.reviews.map((rv) => (
                    <div
                      key={rv.id}
                      className="pb-2 last:pb-0 border-b last:border-b-0 border-white/8 text-xs space-y-1"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="font-medium text-white">{rv.author}</span>
                          <span className="text-[11px] text-[#9AA0A6]">tại {rv.shopName}</span>
                          {rv.verifiedPurchase && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300">
                              Đã mua
                            </span>
                          )}
                        </div>
                        <span className="text-amber-300 font-medium">
                          {"★".repeat(Math.max(1, Math.min(5, Math.round(rv.rating))))}{" "}
                          {rv.rating.toFixed(1)}
                        </span>
                      </div>
                      <p className="text-[#C4C7C5]">{rv.comment}</p>
                    </div>
                  ))
                )}
              </div>
            )}

          </>
        ) : null}

        {feedback && (
          <div
            className={`px-3.5 py-2.5 rounded-xl border text-xs ${
              feedback.type === "success"
                ? "bg-emerald-950/50 border-emerald-500/35 text-emerald-200"
                : "bg-red-950/50 border-red-500/35 text-red-200"
            }`}
          >
            {feedback.text}
          </div>
        )}
      </div>
    </div>
  );
}

export interface AgentCommerceDrawerProps {
  open: boolean;
  onClose: () => void;
  authenticated?: boolean;
  wallet: AgentWalletSummary | null;
  orders: AgentOrderSummary[];
  logs: AgentDecisionLog[];
  onRefreshAll: () => Promise<void>;
  onNotifyChat: (msg: string) => void;
}

type DrawerTab = "orders" | "wallet";

export function AgentCommerceDrawer({
  open,
  onClose,
  authenticated = false,
  wallet,
  orders,
  logs,
  onRefreshAll,
  onNotifyChat,
}: AgentCommerceDrawerProps) {
  const [activeTab, setActiveTab] = useState<DrawerTab>("orders");
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [actionBanner, setActionBanner] = useState<{
    status?: string;
    message: string;
    isError?: boolean;
  } | null>(null);

  if (!open) return null;

  const pendingApprovalCount = orders.filter((o) => o.status === "PENDING_APPROVAL").length;

  async function handleApproveOrder(order: AgentOrderSummary) {
    setBusyKey(`approve-${order.id}`);
    setActionBanner(null);
    try {
      const res = await apiRequest<{
        order: AgentOrderSummary;
        walletBalanceVnd: number;
        mirroredOrderCode: string | null;
      }>(`/api/agent/orders/${order.id}/approve`, {
        method: "POST",
        body: JSON.stringify({}),
      });
      const msg = `Đã duyệt đơn ${res.order.orderCode} (${res.order.productName} tại ${res.order.shopName}, ${formatVnd(res.order.totalVnd)})${res.mirroredOrderCode ? ` · Mã đơn web: ${res.mirroredOrderCode}` : ""}. Số dư ví còn: ${formatVnd(res.walletBalanceVnd)}.`;
      setActionBanner({ status: "ORDERED", message: msg });
      await onRefreshAll();
      onNotifyChat(msg);
    } catch (err) {
      setActionBanner({
        isError: true,
        message: err instanceof Error ? err.message : "Duyệt đơn hàng thất bại.",
      });
    } finally {
      setBusyKey(null);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      {/* Backdrop */}
      <div
        onClick={onClose}
        className="fixed inset-0 bg-black/70 backdrop-blur-xs"
        aria-hidden="true"
      />

      {/* Slide-over Panel */}
      <aside className="relative z-10 w-full max-w-2xl h-full bg-[#131314] border-l border-white/10 text-[#E3E3E3] flex flex-col shadow-2xl">
        {/* Drawer Header */}
        <div className="px-5 py-4 bg-[#1E1F20] border-b border-white/10 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-sm sm:text-base font-semibold text-white truncate">
              Agent Commerce
            </h2>
            <p className="text-xs text-[#9AA0A6] truncate">
              {authenticated ? (
                <>
                  Số dư Ví Credit:{" "}
                  <span className="text-[#E5C17B] font-semibold">
                    {formatVnd(wallet?.balanceVnd ?? 0)}
                  </span>
                </>
              ) : (
                <Link href="/tai-khoan" className="text-[#E5C17B] hover:underline">
                  Chưa đăng nhập · Bấm để đăng nhập kích hoạt Ví Credit →
                </Link>
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-full text-[#9AA0A6] hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            aria-label="Đóng Agent Commerce"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="px-5 pt-3 pb-0 bg-[#1E1F20]/60 border-b border-white/10 flex items-center gap-1.5 overflow-x-auto">
          <button
            type="button"
            onClick={() => setActiveTab("orders")}
            className={`px-3.5 py-2.5 text-xs font-medium border-b-2 transition-colors whitespace-nowrap cursor-pointer inline-flex items-center gap-1.5 ${
              activeTab === "orders"
                ? "border-emerald-400 text-white"
                : "border-transparent text-[#9AA0A6] hover:text-white"
            }`}
          >
            <span>Đơn &amp; Nhật ký AI</span>
            {pendingApprovalCount > 0 && (
              <span className="px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-amber-500/20 text-amber-300 border border-amber-500/40">
                {pendingApprovalCount} chờ duyệt
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("wallet")}
            className={`px-3.5 py-2.5 text-xs font-medium border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === "wallet"
                ? "border-emerald-400 text-white"
                : "border-transparent text-[#9AA0A6] hover:text-white"
            }`}
          >
            Ví Credit &amp; Sổ cái
          </button>
        </div>

        {/* Drawer Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {!authenticated && (
            <div className="p-3.5 rounded-xl bg-amber-950/35 border border-amber-500/35 text-xs text-amber-100 flex flex-wrap items-center justify-between gap-2">
              <span>
                Vui lòng <strong>đăng nhập tài khoản</strong> (và cập nhật Số điện thoại, Địa chỉ tại /tai-khoan) để sử dụng Ví Credit và theo dõi đơn hàng đồng bộ.
              </span>
              <Link
                href="/tai-khoan"
                className="px-3 py-1.5 rounded-full bg-amber-400 text-[#131314] font-semibold hover:bg-amber-300 transition-colors shrink-0"
              >
                Đăng nhập ngay
              </Link>
            </div>
          )}
          {actionBanner && activeTab !== "wallet" && (
            <div
              className={`p-3.5 rounded-xl border text-xs space-y-1 ${
                actionBanner.isError
                  ? "border-red-500/40 bg-red-950/40 text-red-200"
                  : actionBanner.status
                    ? getCycleStatusStyle(actionBanner.status).className
                    : "border-emerald-500/35 bg-emerald-950/35 text-emerald-200"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold">
                  {actionBanner.status
                    ? getCycleStatusStyle(actionBanner.status).label
                    : actionBanner.isError
                      ? "Thông báo lỗi"
                      : "Thông báo"}
                </span>
                <button
                  type="button"
                  onClick={() => setActionBanner(null)}
                  className="opacity-70 hover:opacity-100 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <p className="leading-relaxed">{actionBanner.message}</p>
            </div>
          )}

          {/* TAB 1: ORDERS & AI DECISION LOGS */}
          {activeTab === "orders" && (
            <div className="space-y-5">
              <div className="space-y-2.5">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#9AA0A6]">
                  Đơn hàng Agent ({orders.length})
                </h3>
                {orders.length === 0 ? (
                  <div className="p-6 rounded-2xl bg-[#1E1F20] border border-white/10 text-center text-xs text-[#9AA0A6]">
                    Chưa có đơn hàng nào được tạo qua Agent Commerce.
                  </div>
                ) : (
                  orders.map((order) => {
                    const isPending = order.status === "PENDING_APPROVAL";
                    return (
                      <div
                        key={order.id}
                        className={`p-4 rounded-2xl border space-y-2.5 ${
                          isPending
                            ? "border-amber-500/45 bg-amber-950/25"
                            : "border-white/10 bg-[#1E1F20]"
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-mono font-semibold text-white">
                              {order.orderCode}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                                isPending
                                  ? "bg-amber-500/20 text-amber-200 border-amber-500/40"
                                  : order.status === "PAID"
                                    ? "bg-emerald-500/20 text-emerald-200 border-emerald-500/40"
                                    : "bg-white/10 text-[#9AA0A6] border-white/15"
                              }`}
                            >
                              {order.status}
                            </span>
                            <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/5 text-[#C4C7C5]">
                              {order.source === "AUTO_RECURRING" ? "Tự mua định kỳ" : "Mua Credit"}
                            </span>
                          </div>
                          <span className="text-sm font-bold text-[#E5C17B]">
                            {formatVnd(order.totalVnd)}
                          </span>
                        </div>

                        <div className="text-xs text-[#E3E3E3]">
                          <span className="font-medium text-white">{order.productName}</span> ×{" "}
                          {order.quantity} · Shop:{" "}
                          <span className="text-emerald-300">{order.shopName}</span>
                        </div>

                        {order.decisionReason && (
                          <p className="text-xs text-[#C4C7C5] bg-[#131314]/80 border border-white/8 rounded-lg px-3 py-2">
                            {order.decisionReason}
                          </p>
                        )}

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                          <span className="text-[11px] text-[#9AA0A6]">
                            {formatDateTime(order.createdAt)}
                          </span>
                          {isPending && (
                            <button
                              type="button"
                              disabled={busyKey !== null}
                              onClick={() => void handleApproveOrder(order)}
                              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-amber-400 text-[#131314] hover:bg-amber-300 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
                            >
                              {busyKey === `approve-${order.id}` && (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              )}
                              <span>Duyệt mua</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* AI Decision Timeline */}
              <div className="space-y-2.5 pt-2 border-t border-white/10">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#9AA0A6]">
                  Nhật ký quyết định AI ({logs.length})
                </h3>
                {logs.length === 0 ? (
                  <p className="text-xs text-[#9AA0A6]">Chưa có nhật ký quyết định.</p>
                ) : (
                  <div className="space-y-2">
                    {logs.map((log) => (
                      <div
                        key={log.id}
                        className="p-3 rounded-xl bg-[#1E1F20] border border-white/10 text-xs space-y-1"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="px-2 py-0.5 rounded bg-white/8 text-[10px] font-mono text-[#E5C17B]">
                            {log.action}
                          </span>
                          <span className="text-[11px] text-[#9AA0A6]">
                            {formatDateTime(log.createdAt)}
                          </span>
                        </div>
                        {(log.productName || log.chosenShopName) && (
                          <p className="font-medium text-white">
                            {log.productName ?? "Sản phẩm"}
                            {log.chosenShopName ? ` · Shop: ${log.chosenShopName}` : ""}
                          </p>
                        )}
                        <p className="text-[#C4C7C5] leading-relaxed">{log.reason}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 3: WALLET & LEDGER */}
          {activeTab === "wallet" && (
            <div className="space-y-4">
              {/* Balance Hero */}
              <div className="p-5 rounded-2xl bg-[linear-gradient(135deg,rgba(16,185,129,0.14),rgba(229,193,123,0.10))] border border-white/12 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs text-[#C4C7C5]">Số dư Ví Credit Agent</span>
                  <span className="text-[11px] text-[#9AA0A6]">
                    Cập nhật: {formatDateTime(wallet?.updatedAt)}
                  </span>
                </div>
                <p className="text-2xl sm:text-3xl font-bold text-[#E5C17B] tracking-tight">
                  {formatVnd(wallet?.balanceVnd ?? 0)}
                </p>

                <p className="text-xs text-[#9AA0A6]">
                  Tài khoản mới khởi tạo với 0 ₫. Số dư Ví Credit được Quản trị viên cấp phát theo tài khoản tại trang Quản trị (tab Cấp Credit).
                </p>
              </div>

              {/* Transaction Ledger */}
              <div className="space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#9AA0A6]">
                  Sổ cái giao dịch Credit ({wallet?.transactions.length ?? 0})
                </h3>
                {!wallet || wallet.transactions.length === 0 ? (
                  <p className="text-xs text-[#9AA0A6]">Chưa có giao dịch Credit nào.</p>
                ) : (
                  <div className="rounded-2xl bg-[#1E1F20] border border-white/10 overflow-hidden">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-[#282A2C] text-[11px] text-[#9AA0A6]">
                          <tr>
                            <th className="px-3 py-2.5 font-medium">Loại</th>
                            <th className="px-3 py-2.5 font-medium">Số tiền</th>
                            <th className="px-3 py-2.5 font-medium">Số dư sau</th>
                            <th className="px-3 py-2.5 font-medium">Ghi chú</th>
                            <th className="px-3 py-2.5 font-medium">Thời gian</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/8">
                          {wallet.transactions.map((tx) => {
                            const isPositive = tx.type === "TOPUP" || tx.type === "REFUND";
                            return (
                              <tr key={tx.id} className="hover:bg-white/3">
                                <td className="px-3 py-2.5 whitespace-nowrap">
                                  <span
                                    className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                                      isPositive
                                        ? "bg-emerald-500/15 text-emerald-300"
                                        : "bg-red-500/15 text-red-300"
                                    }`}
                                  >
                                    {tx.type}
                                  </span>
                                </td>
                                <td
                                  className={`px-3 py-2.5 font-semibold whitespace-nowrap ${
                                    isPositive ? "text-emerald-300" : "text-red-300"
                                  }`}
                                >
                                  {isPositive ? "+" : "-"}
                                  {formatVnd(Math.abs(tx.amountVnd))}
                                </td>
                                <td className="px-3 py-2.5 text-[#E5C17B] whitespace-nowrap">
                                  {formatVnd(tx.balanceAfterVnd)}
                                </td>
                                <td className="px-3 py-2.5 text-[#C4C7C5] max-w-[200px] truncate">
                                  {tx.note}
                                </td>
                                <td className="px-3 py-2.5 text-[#9AA0A6] whitespace-nowrap">
                                  {formatDateTime(tx.createdAt)}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
