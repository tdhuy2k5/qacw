"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { Check, CheckCircle2, Loader2, Minus, Plus, ShoppingBag, X } from "lucide-react";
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
import type {
  CheckoutPaymentMethod,
  OrderSummary,
  ProductDetail,
  VoucherPreviewResult,
} from "@/types/domain";

export function ProductOrderPanelIsland({
  product,
}: {
  product: ProductDetail;
}) {
  const { addItem, openAiChat, recordRecentOrder } = useCart();
  const { session } = useSession();
  const [quantity, setQuantity] = useState(1);
  const [copied, setCopied] = useState(false);

  const [buyNowOpen, setBuyNowOpen] = useState(false);
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [shippingAddress, setShippingAddress] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<CheckoutPaymentMethod>("COD");
  const [note, setNote] = useState("");
  const [appliedVoucher, setAppliedVoucher] = useState<VoucherPreviewResult | null>(null);
  const voucherRef = useRef<VoucherCodeInputHandle>(null);
  const [submitting, setSubmitting] = useState(false);
  const [buyError, setBuyError] = useState<string | null>(null);
  const [createdOrder, setCreatedOrder] = useState<OrderSummary | null>(null);

  const zaloHandoff = buildZaloConsultationUrl([
    {
      name: product.name,
      quantity,
      priceVnd: product.priceVnd,
    },
  ]);

  function handleCopyLink() {
    if (typeof window === "undefined") return;
    navigator.clipboard.writeText(window.location.href).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  }

  async function handleBuyNowSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setBuyError(null);
    try {
      const vCheck = await voucherRef.current?.ensureApplied();
      if (vCheck && !vCheck.ok) {
        setBuyError(vCheck.error || "Mã voucher không hợp lệ.");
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
          items: [{ productId: product.id, quantity }],
        }),
      });
      const json = (await res.json()) as {
        ok: boolean;
        data?: { order: OrderSummary };
        error?: { message: string };
      };
      if (!res.ok || !json.ok || !json.data) {
        setBuyError(json.error?.message || "Không thể đặt hàng.");
        return;
      }
      setCreatedOrder(json.data.order);
      recordRecentOrder(json.data.order, customerPhone);
      if (!session.authenticated) {
        saveGuestAddressIfNotExists({
          recipientName: customerName,
          phone: customerPhone,
          shippingAddress,
        });
      }
      notifyAuthChanged();
      setAppliedVoucher(null);
      setNote("");
    } catch {
      setBuyError("Lỗi kết nối máy chủ khi đặt hàng.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="lg:col-span-6 flex flex-col justify-start space-y-6 pt-2">
      <div className="space-y-2">
        <span className="text-label-sm uppercase tracking-wider text-outline block">
          {product.category}
        </span>
        <h1 className="font-headline-lg text-3xl md:text-[40px] md:leading-[48px] text-primary tracking-tight font-medium">
          {product.name}
        </h1>
        <p className="font-caption text-xs text-outline italic">
          {product.latinName}
        </p>
      </div>

      <div className="flex items-baseline gap-3">
        <span className="font-headline-md text-2xl text-primary font-semibold">
          {formatVnd(product.priceVnd)}
        </span>
        {product.originalPriceVnd && product.originalPriceVnd > product.priceVnd && (
          <span className="text-base text-outline line-through">
            {formatVnd(product.originalPriceVnd)}
          </span>
        )}
      </div>

      <p className="font-body-md text-[15px] text-on-surface-variant leading-relaxed">
        {product.shortDesc}
      </p>

      <div className="pt-4 border-t border-outline-variant/30 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="text-xs font-semibold uppercase tracking-wider text-on-surface">
              Quy cách:
            </span>
            <span className="text-xs text-on-surface-variant">
              {product.weightLabel}
            </span>
          </div>
          <span className="text-xs text-secondary font-medium">
            {product.stock > 0 ? `Còn ${product.stock} sản phẩm` : "Tạm hết hàng"}
          </span>
        </div>

        {/* Row 1: Quantity + Mua ngay + Thêm vào giỏ */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <div className="inline-flex items-center justify-between border border-outline-variant/40 rounded px-2 w-32 h-12 bg-surface-container-lowest">
            <button
              type="button"
              aria-label="Giảm"
              onClick={() => setQuantity((q) => Math.max(1, q - 1))}
              className="w-8 h-8 flex items-center justify-center text-outline hover:text-primary cursor-pointer"
            >
              <Minus className="w-4 h-4" />
            </button>
            <input
              aria-label="Số lượng"
              type="number"
              min={1}
              max={Math.max(1, product.stock)}
              value={quantity}
              onChange={(e) =>
                setQuantity(Math.max(1, Math.floor(Number(e.target.value) || 1)))
              }
              className="w-10 text-center border-0 font-medium text-primary focus:ring-0 text-sm p-0 bg-transparent"
            />
            <button
              type="button"
              aria-label="Tăng"
              onClick={() =>
                setQuantity((q) => Math.min(Math.max(1, product.stock), q + 1))
              }
              className="w-8 h-8 flex items-center justify-center text-outline hover:text-primary cursor-pointer"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>

          <button
            type="button"
            disabled={product.stock <= 0}
            onClick={() => {
              setCreatedOrder(null);
              setBuyError(null);
              setAppliedVoucher(null);
              const contact = getDefaultShippingContact(session);
              if (!customerName && contact.recipientName) setCustomerName(contact.recipientName);
              if (!customerPhone && contact.phone) setCustomerPhone(contact.phone);
              if (!shippingAddress && contact.shippingAddress) {
                setShippingAddress(contact.shippingAddress);
              }
              setBuyNowOpen(true);
            }}
            className="flex-1 h-12 px-6 rounded bg-primary text-surface-bright text-xs uppercase tracking-wider font-semibold hover:bg-tertiary-container transition-colors flex items-center justify-center disabled:opacity-40 cursor-pointer"
          >
            Mua Ngay
          </button>

          <button
            type="button"
            disabled={product.stock <= 0}
            onClick={() =>
              addItem(
                {
                  productId: product.id,
                  slug: product.slug,
                  name: product.name,
                  priceVnd: product.priceVnd,
                  weightLabel: product.weightLabel,
                  primaryImage: product.primaryImage,
                },
                quantity,
              )
            }
            className="h-12 px-5 rounded border border-primary text-primary hover:bg-primary/5 text-xs uppercase tracking-wider font-semibold transition-colors inline-flex items-center justify-center gap-2 disabled:opacity-40 cursor-pointer"
          >
            <ShoppingBag className="w-4 h-4" />
            Thêm Vào Giỏ
          </button>
        </div>

        {/* Row 2: Compact consultation & ordering channels */}
        <ConsultationChannelsRow
          zaloUrl={zaloHandoff.url}
          aiDisabled={product.stock <= 0}
          onAiClick={() =>
            openAiChat({
              openOrderForm: true,
              items: [
                {
                  productId: product.id,
                  slug: product.slug,
                  name: product.name,
                  priceVnd: product.priceVnd,
                  weightLabel: product.weightLabel,
                  primaryImage: product.primaryImage,
                  quantity,
                },
              ],
            })
          }
        />

        <div className="pt-2 flex items-center gap-3 text-xs text-outline">
          <span className="text-on-surface-variant">Chia sẻ:</span>
          <button
            type="button"
            onClick={handleCopyLink}
            className="inline-flex items-center gap-1 hover:text-primary underline transition-colors cursor-pointer"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-secondary" />
                Đã chép link!
              </>
            ) : (
              "Sao chép liên kết"
            )}
          </button>
          <span>·</span>
          <a
            href={zaloHandoff.url}
            target="_blank"
            rel="noopener noreferrer"
            className="hover:text-primary underline transition-colors"
          >
            Zalo
          </a>
          <span>·</span>
          <button
            type="button"
            onClick={() => {
              if (typeof window !== "undefined") {
                window.open(
                  `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(window.location.href)}`,
                  "_blank",
                  "noopener,noreferrer",
                );
              }
            }}
            className="hover:text-primary underline transition-colors cursor-pointer"
          >
            Facebook
          </button>
        </div>
      </div>

      {/* Direct Web Buy-Now Modal */}
      {buyNowOpen && (
        <div className="fixed inset-0 z-50 bg-tertiary/65 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
          <div className="bg-surface-container-lowest max-w-md w-full max-h-[90dvh] flex flex-col rounded-lg filigree-gold-border shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-outline-variant/30 bg-surface-container-low flex items-center justify-between shrink-0">
              <div>
                <h2 className="font-headline-sm text-lg text-primary font-semibold">
                  Đặt Mua Nhanh
                </h2>
                <p className="text-xs text-on-surface-variant">
                  {product.name} × {quantity} — {formatVnd(product.priceVnd * quantity)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBuyNowOpen(false)}
                className="p-1 text-outline hover:text-primary cursor-pointer"
                aria-label="Đóng"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto flex-1">
              {createdOrder ? (
                <div className="space-y-4">
                  <div className="flex items-center gap-2 text-primary font-semibold">
                    <CheckCircle2 className="w-5 h-5 text-secondary" />
                    <span>Đặt hàng thành công!</span>
                  </div>
                  <p className="font-mono text-base font-semibold text-primary bg-surface-container-low px-3 py-2 rounded border border-outline-variant/40">
                    {createdOrder.orderCode}
                  </p>
                  <p className="text-xs text-on-surface-variant">
                    Tổng thanh toán: <strong>{formatVnd(createdOrder.totalVnd)}</strong>
                    {createdOrder.voucherCode && createdOrder.discountVnd && createdOrder.discountVnd > 0 ? (
                      <span className="block text-emerald-700 mt-0.5">
                        Đã áp dụng voucher {createdOrder.voucherCode}: -{formatVnd(createdOrder.discountVnd)}
                      </span>
                    ) : null}
                  </p>
                  <div className="flex gap-2 pt-1">
                    <Link
                      href="/tai-khoan"
                      className="flex-1 text-center py-2.5 rounded bg-primary text-surface-bright text-xs font-medium"
                    >
                      Xem đơn hàng của tôi
                    </Link>
                    <button
                      type="button"
                      onClick={() => setBuyNowOpen(false)}
                      className="px-4 py-2.5 rounded border border-outline-variant text-xs text-primary cursor-pointer"
                    >
                      Đóng
                    </button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleBuyNowSubmit} className="space-y-3">
                  {buyError && (
                    <div className="p-2.5 rounded bg-error-container text-on-error-container text-xs">
                      {buyError}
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
                    subtotalVnd={product.priceVnd * quantity}
                    applied={appliedVoucher}
                    onApply={setAppliedVoucher}
                  />
                  <div className="flex items-center justify-between text-xs pt-1 border-t border-outline-variant/30">
                    <span className="text-on-surface-variant">Thanh toán dự kiến</span>
                    <strong className="text-sm text-primary">
                      {formatVnd(
                        Math.max(0, product.priceVnd * quantity - (appliedVoucher?.discountVnd ?? 0)),
                      )}
                    </strong>
                  </div>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full py-3 rounded bg-primary text-surface-bright text-xs uppercase tracking-wider font-semibold hover:bg-tertiary-container cursor-pointer disabled:opacity-50 inline-flex items-center justify-center gap-2"
                  >
                    {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>{submitting ? "Đang tạo đơn..." : "Xác Nhận Đặt Mua"}</span>
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
