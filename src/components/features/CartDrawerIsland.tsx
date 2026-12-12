"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, CheckCircle2, Loader2, Minus, Plus, Trash2, X } from "lucide-react";
import { AddressSelectorBlock } from "@/components/features/AddressSelectorBlock";
import { ConsultationChannelsRow } from "@/components/features/ConsultationChannelsRow";
import {
  VoucherCodeInput,
  type VoucherCodeInputHandle,
} from "@/components/features/VoucherCodeInput";
import { useCart } from "@/hooks/useCart";
import {
  getDefaultShippingContact,
  notifyAuthChanged,
  saveGuestAddressIfNotExists,
  useSession,
} from "@/hooks/useSession";
import { formatVnd } from "@/lib/format";
import { buildZaloConsultationUrl } from "@/lib/zalo";
import type { CheckoutPaymentMethod, OrderSummary, VoucherPreviewResult } from "@/types/domain";

export function CartDrawerIsland() {
  const {
    items,
    totalVnd,
    isCartOpen,
    closeCart,
    openAiChat,
    updateQuantity,
    removeItem,
    clearCart,
    lastOrder,
    setLastOrder,
    recordRecentOrder,
  } = useCart();

  const { session } = useSession();

  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [shippingAddress, setShippingAddress] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<CheckoutPaymentMethod>("COD");
  const [note, setNote] = useState("");
  const [appliedVoucher, setAppliedVoucher] = useState<VoucherPreviewResult | null>(null);
  const voucherRef = useRef<VoucherCodeInputHandle>(null);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [checkoutStep, setCheckoutStep] = useState(false);

  useEffect(() => {
    const contact = getDefaultShippingContact(session);
    if (!customerName && contact.recipientName) setCustomerName(contact.recipientName);
    if (!customerPhone && contact.phone) setCustomerPhone(contact.phone);
    if (!shippingAddress && contact.shippingAddress) {
      setShippingAddress(contact.shippingAddress);
    }
  }, [session, customerName, customerPhone, shippingAddress]);

  if (!isCartOpen) return null;

  function handleClose() {
    setCheckoutStep(false);
    closeCart();
  }

  async function handleCheckout(e: React.FormEvent) {
    e.preventDefault();
    if (items.length === 0) return;

    setSubmitting(true);
    setErrorMsg(null);

    try {
      const vCheck = await voucherRef.current?.ensureApplied();
      if (vCheck && !vCheck.ok) {
        setErrorMsg(vCheck.error || "Mã voucher không hợp lệ.");
        return;
      }
      const verifiedVoucherCode =
        vCheck?.preview?.voucher.code ?? appliedVoucher?.voucher.code;

      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerName,
          customerPhone,
          shippingAddress,
          paymentMethod,
          note,
          voucherCode: verifiedVoucherCode,
          channel: "Web",
          items: items.map((i) => ({
            productId: i.productId,
            quantity: i.quantity,
          })),
        }),
      });
      const json = (await res.json()) as {
        ok: boolean;
        data?: { order: OrderSummary };
        error?: { message: string };
      };

      if (!res.ok || !json.ok || !json.data) {
        setErrorMsg(json.error?.message || "Không thể tạo đơn hàng.");
        return;
      }

      setLastOrder(json.data.order);
      recordRecentOrder(json.data.order, customerPhone);
      if (!session.authenticated) {
        saveGuestAddressIfNotExists({
          recipientName: customerName,
          phone: customerPhone,
          shippingAddress,
        });
      }
      notifyAuthChanged();
      clearCart();
      setCheckoutStep(false);
      setAppliedVoucher(null);
      setNote("");
    } catch {
      setErrorMsg("Lỗi kết nối máy chủ khi đặt hàng.");
    } finally {
      setSubmitting(false);
    }
  }

  const zaloHandoff = buildZaloConsultationUrl(
    items.map((i) => ({
      name: i.name,
      quantity: i.quantity,
      priceVnd: i.priceVnd,
    })),
    note,
  );

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-tertiary/60 backdrop-blur-sm">
      <div className="w-full max-w-md bg-surface-container-lowest h-full flex flex-col shadow-2xl border-l border-outline-variant/40">
        <div className="px-6 py-5 border-b border-outline-variant/30 flex items-center justify-between bg-surface-container-low">
          <div>
            <h2 className="font-headline-sm text-lg text-primary">
              {checkoutStep ? "Thanh Toán Đơn Hàng" : "Giỏ Hàng"}
            </h2>
            <p className="text-xs text-on-surface-variant">
              {checkoutStep
                ? "Nhập thông tin nhận hàng để hoàn tất đơn"
                : "Kiểm tra sản phẩm trước khi nhấn thanh toán"}
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="p-1.5 text-outline hover:text-primary cursor-pointer"
            aria-label="Đóng giỏ hàng"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {lastOrder ? (
            <div className="p-5 rounded-lg bg-surface-container-low filigree-gold-border space-y-3">
              <div className="flex items-center gap-2 text-primary font-semibold">
                <CheckCircle2 className="w-5 h-5 text-secondary" />
                <span>Đặt hàng thành công!</span>
              </div>
              <p className="text-xs text-on-surface-variant">
                Mã đơn của quý khách:
              </p>
              <p className="font-mono text-base font-semibold text-primary bg-surface-container-lowest px-3 py-2 rounded border border-outline-variant/40">
                {lastOrder.orderCode}
              </p>
              <p className="text-xs text-on-surface-variant">
                Tổng thanh toán: <strong>{formatVnd(lastOrder.totalVnd)}</strong>
                {lastOrder.voucherCode && lastOrder.discountVnd && lastOrder.discountVnd > 0 ? (
                  <span className="block text-emerald-700 mt-0.5">
                    Đã áp dụng voucher {lastOrder.voucherCode}: -{formatVnd(lastOrder.discountVnd)}
                  </span>
                ) : null}
              </p>
              <div className="pt-2 flex gap-2">
                <Link
                  href="/tai-khoan"
                  onClick={handleClose}
                  className="flex-1 text-center py-2 px-3 rounded bg-primary text-surface-bright text-xs font-medium"
                >
                  Xem đơn hàng của tôi
                </Link>
                <button
                  type="button"
                  onClick={() => setLastOrder(null)}
                  className="py-2 px-3 rounded border border-outline-variant text-xs text-primary cursor-pointer"
                >
                  Đóng
                </button>
              </div>
            </div>
          ) : null}

          {items.length === 0 ? (
            <div className="py-12 text-center space-y-3">
              <p className="text-sm text-on-surface-variant">
                Giỏ hàng hiện đang trống.
              </p>
              <Link
                href="/#catalog"
                onClick={handleClose}
                className="inline-block px-5 py-2 rounded bg-primary text-surface-bright text-xs"
              >
                Khám phá Sản Phẩm
              </Link>
            </div>
          ) : !checkoutStep ? (
            <>
              <div className="space-y-4">
                {items.map((item) => (
                  <div
                    key={item.productId}
                    className="flex gap-3 pb-4 border-b border-outline-variant/25"
                  >
                    <img
                      src={item.primaryImage}
                      alt={item.name}
                      className="w-16 h-16 rounded object-cover border border-outline-variant/30 shrink-0"
                    />
                    <div className="flex-1 min-w-0">
                      <Link
                        href={`/san-pham/${item.slug}`}
                        onClick={handleClose}
                        className="text-sm font-medium text-primary hover:underline line-clamp-1"
                      >
                        {item.name}
                      </Link>
                      <p className="text-xs text-outline">{item.weightLabel}</p>
                      <div className="flex items-center justify-between mt-2">
                        <div className="inline-flex items-center border border-outline-variant/50 rounded">
                          <button
                            type="button"
                            onClick={() =>
                              updateQuantity(item.productId, item.quantity - 1)
                            }
                            className="p-1 text-outline hover:text-primary cursor-pointer"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <span className="px-2.5 text-xs font-medium text-primary">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              updateQuantity(item.productId, item.quantity + 1)
                            }
                            className="p-1 text-outline hover:text-primary cursor-pointer"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-semibold text-primary">
                            {formatVnd(item.priceVnd * item.quantity)}
                          </span>
                          <button
                            type="button"
                            onClick={() => removeItem(item.productId)}
                            className="text-outline hover:text-error cursor-pointer"
                            aria-label="Xóa"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="space-y-3 pt-2 border-t border-outline-variant/30">
                <div className="flex items-center justify-between py-2">
                  <span className="text-xs text-on-surface-variant">
                    Tạm tính ({items.reduce((sum, i) => sum + i.quantity, 0)} sản phẩm)
                  </span>
                  <span className="font-headline-sm text-lg text-primary font-semibold">
                    {formatVnd(totalVnd)}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => setCheckoutStep(true)}
                  className="w-full py-3 rounded bg-primary text-surface-bright text-xs uppercase tracking-wider font-medium hover:bg-tertiary-container transition-colors cursor-pointer"
                >
                  Thanh toán
                </button>

                <ConsultationChannelsRow
                  zaloUrl={zaloHandoff.url}
                  onAiClick={() => openAiChat({ items, openOrderForm: true })}
                />
              </div>
            </>
          ) : (
            <form onSubmit={handleCheckout} className="space-y-3">
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-outline-variant/25">
                <button
                  type="button"
                  onClick={() => setCheckoutStep(false)}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Quay lại giỏ hàng
                </button>
                <span className="text-xs text-on-surface-variant">
                  {items.reduce((sum, i) => sum + i.quantity, 0)} sp ·{" "}
                  <strong className="text-primary">{formatVnd(totalVnd)}</strong>
                </span>
              </div>

              <h3 className="text-xs uppercase tracking-widest text-secondary font-semibold pt-1">
                Thông tin nhận hàng
              </h3>
              {errorMsg && (
                <div className="p-2.5 rounded bg-error-container text-on-error-container text-xs">
                  {errorMsg}
                </div>
              )}
              <input
                required
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Họ tên người nhận *"
                className="w-full px-3 py-2 text-xs rounded border border-outline-variant/60 bg-surface-container-lowest focus:border-primary outline-none"
              />
              <input
                required
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                placeholder="Số điện thoại liên hệ *"
                className="w-full px-3 py-2 text-xs rounded border border-outline-variant/60 bg-surface-container-lowest focus:border-primary outline-none"
              />
              <AddressSelectorBlock
                addresses={session.addresses}
                value={shippingAddress}
                onChange={setShippingAddress}
                currentPhone={customerPhone}
                onSelectPhone={setCustomerPhone}
                onSelectSavedAddress={(addr) => {
                  setCustomerName(addr.recipientName);
                  setCustomerPhone(addr.phone);
                }}
              />
              <select
                value={paymentMethod}
                onChange={(e) =>
                  setPaymentMethod(e.target.value as CheckoutPaymentMethod)
                }
                className="w-full px-3 py-2 text-xs rounded border border-outline-variant/60 bg-surface-container-lowest focus:border-primary outline-none"
              >
                <option value="COD">Thanh toán khi nhận hàng (COD)</option>
                <option value="BANK_TRANSFER">Chuyển khoản ngân hàng</option>
                {session.authenticated && (
                  <option value="CREDIT_WALLET">Thanh toán bằng Ví Credit NULLH2O</option>
                )}
              </select>
              <textarea
                rows={2}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Ghi chú (giao hỏa tốc, đóng hộp biếu...)"
                className="w-full px-3 py-2 text-xs rounded border border-outline-variant/60 bg-surface-container-lowest focus:border-primary outline-none"
              />

              <VoucherCodeInput
                ref={voucherRef}
                theme="light"
                subtotalVnd={totalVnd}
                applied={appliedVoucher}
                onApply={setAppliedVoucher}
              />

              <div className="flex items-center justify-between py-2 border-t border-outline-variant/30">
                <span className="text-xs text-on-surface-variant">
                  Tổng cộng
                </span>
                <span className="font-headline-sm text-lg text-primary font-semibold">
                  {formatVnd(Math.max(0, totalVnd - (appliedVoucher?.discountVnd ?? 0)))}
                </span>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-3 rounded bg-primary text-surface-bright text-xs uppercase tracking-wider font-medium hover:bg-tertiary-container transition-colors disabled:opacity-50 cursor-pointer inline-flex items-center justify-center gap-2"
              >
                {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{submitting ? "Đang tạo đơn..." : "Xác Nhận Đặt Hàng"}</span>
              </button>

              <ConsultationChannelsRow
                zaloUrl={zaloHandoff.url}
                onAiClick={() => openAiChat({ items, openOrderForm: true })}
              />
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
