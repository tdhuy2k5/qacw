"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  CheckCircle2,
  Loader2,
  Maximize2,
  Send,
  ShoppingBag,
  X,
} from "lucide-react";
import { AddressSelectorBlock } from "@/components/features/AddressSelectorBlock";
import { AiOrderDraftCard } from "@/components/features/AiOrderDraftCard";
import {
  VoucherCodeInput,
  type VoucherCodeInputHandle,
} from "@/components/features/VoucherCodeInput";
import { useAiChat } from "@/hooks/useAiChat";
import { useCart, type CartItem } from "@/hooks/useCart";
import {
  getDefaultShippingContact,
  saveGuestAddressIfNotExists,
  useSession,
} from "@/hooks/useSession";
import { formatVnd } from "@/lib/format";
import type {
  CheckoutPaymentMethod,
  ProductSummary,
  VoucherPreviewResult,
} from "@/types/domain";

export function AiChatDrawerIsland() {
  const pathname = usePathname();
  const {
    isAiChatOpen,
    openAiChat,
    closeAiChat,
    aiDraft,
    clearAiDraft,
    addItem,
  } = useCart();
  const {
    activeSession,
    loading,
    sendMessage,
    submitQuickOrder,
    injectAssistantNotice,
    markDraftConfirmed,
    dismissOrderDraft,
  } = useAiChat();
  const { session } = useSession();

  const [input, setInput] = useState("");
  const [orderFormItems, setOrderFormItems] = useState<CartItem[] | null>(null);
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [shippingAddress, setShippingAddress] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<CheckoutPaymentMethod>("COD");
  const [note, setNote] = useState("");
  const [orderVoucher, setOrderVoucher] = useState<VoucherPreviewResult | null>(null);
  const voucherRef = useRef<VoucherCodeInputHandle>(null);
  const [orderError, setOrderError] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);

  const messages = activeSession?.messages ?? [];

  useEffect(() => {
    if (isAiChatOpen) {
      endRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages.length, isAiChatOpen, orderFormItems]);

  useEffect(() => {
    if (aiDraft?.openOrderForm && aiDraft.items.length > 0) {
      setOrderVoucher(null);
      setOrderFormItems(aiDraft.items);
      const contact = getDefaultShippingContact(session);
      if (!customerName && contact.recipientName) setCustomerName(contact.recipientName);
      if (!customerPhone && contact.phone) setCustomerPhone(contact.phone);
      if (!shippingAddress && contact.shippingAddress) {
        setShippingAddress(contact.shippingAddress);
      }
      const summary = aiDraft.items
        .map((i) => `${i.name} x${i.quantity}`)
        .join(", ");
      injectAssistantNotice(
        `Đã chọn sản phẩm để đặt hàng: ${summary}. Quý khách vui lòng điền thông tin người nhận bên dưới để hoàn tất đơn.`,
      );
      clearAiDraft();
    }
  }, [
    aiDraft,
    clearAiDraft,
    injectAssistantNotice,
    session,
    customerName,
    customerPhone,
    shippingAddress,
  ]);

  if (pathname === "/tu-van-ai") {
    return null;
  }

  function startAiOrderForProduct(p: ProductSummary) {
    setOrderError(null);
    setOrderVoucher(null);
    const contact = getDefaultShippingContact(session);
    if (!customerName && contact.recipientName) setCustomerName(contact.recipientName);
    if (!customerPhone && contact.phone) setCustomerPhone(contact.phone);
    if (!shippingAddress && contact.shippingAddress) {
      setShippingAddress(contact.shippingAddress);
    }
    setOrderFormItems([
      {
        productId: p.id,
        slug: p.slug,
        name: p.name,
        priceVnd: p.priceVnd,
        weightLabel: p.weightLabel,
        primaryImage: p.primaryImage,
        quantity: 1,
      },
    ]);
  }

  async function handleSend(e: React.FormEvent) {
    e.preventDefault();
    const text = input.trim();
    if (!text || loading) return;
    setInput("");
    await sendMessage(text);
  }

  async function handleSubmitAiOrder(e: React.FormEvent) {
    e.preventDefault();
    if (!orderFormItems) return;
    setOrderError(null);
    const vCheck = await voucherRef.current?.ensureApplied();
    if (vCheck && !vCheck.ok) {
      setOrderError(vCheck.error || "Mã voucher không hợp lệ.");
      return;
    }
    const verifiedVoucherCode =
      vCheck?.preview?.voucher.code ?? orderVoucher?.voucher.code;
    const res = await submitQuickOrder({
      items: orderFormItems,
      customerName,
      customerPhone,
      shippingAddress,
      paymentMethod,
      note,
      voucherCode: verifiedVoucherCode,
    });
    if (!res.ok) {
      setOrderError(res.error || "Tạo đơn thất bại.");
      return;
    }
    if (!session.authenticated) {
      saveGuestAddressIfNotExists({
        recipientName: customerName,
        phone: customerPhone,
        shippingAddress,
      });
    }
    setOrderFormItems(null);
    setOrderVoucher(null);
    setNote("");
  }

  return (
    <>
      <div className="fixed bottom-4 right-4 sm:bottom-6 sm:right-6 z-40">
        <button
          type="button"
          onClick={() => openAiChat()}
          className="inline-flex items-center gap-2 px-4 sm:px-5 py-2.5 rounded-full bg-[#1E1F20] border border-white/15 text-white text-xs tracking-wider font-medium hover:bg-[#282A2C] shadow-lg transition-all duration-200 cursor-pointer"
        >
          <img src="/icons/ai-star.png" alt="" className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Chat AI</span>
        </button>
      </div>

      {isAiChatOpen && (
        <div className="fixed bottom-16 right-3 sm:bottom-20 sm:right-6 z-50 w-[calc(100vw-1.5rem)] max-w-lg bg-[#131314] text-[#E3E3E3] rounded-2xl border border-white/12 shadow-2xl flex flex-col overflow-hidden h-[82dvh] max-h-[680px]">
          <div className="px-4 py-3 bg-[#171717] border-b border-white/10 text-[#E3E3E3] flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-7 h-7 rounded-full bg-[#282A2C] flex items-center justify-center">
                <img src="/icons/ai-star.png" alt="" className="w-4 h-4" aria-hidden="true" />
              </div>
              <div>
                <p className="text-sm font-medium text-white">
                  Trợ Lý AI NULLH2O
                </p>
                <p className="text-[11px] text-[#9AA0A6]">
                  Tư vấn &amp; đặt hàng nhanh
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <Link
                href="/tu-van-ai"
                onClick={closeAiChat}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/8 hover:bg-white/15 text-[11px] text-[#E3E3E3] transition-colors"
                title="Mở trang Chat toàn màn hình"
              >
                <Maximize2 className="w-3.5 h-3.5" />
                <span>Mở rộng</span>
              </Link>
              <button
                type="button"
                onClick={closeAiChat}
                className="p-1 text-[#9AA0A6] hover:text-white cursor-pointer"
                aria-label="Đóng Chat AI"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#131314]">
            {messages.map((msg, idx) => (
              <div
                key={idx}
                className={`flex flex-col ${
                  msg.role === "user" ? "items-end" : "items-start"
                }`}
              >
                <div
                  className={`max-w-[90%] text-xs leading-relaxed whitespace-pre-line ${
                    msg.role === "user"
                      ? "bg-[#282A2C] text-[#E3E3E3] rounded-2xl px-3.5 py-2.5"
                      : msg.isError
                        ? "bg-red-950/60 text-red-200 border border-red-500/30 rounded-xl px-3.5 py-2.5"
                        : "text-[#E3E3E3] px-1 py-1"
                  }`}
                >
                  {msg.content}
                </div>

                {msg.orderDraft && (
                  <div className="mt-2 w-full">
                    <AiOrderDraftCard
                      draft={msg.orderDraft}
                      confirmedOrderCode={msg.draftConfirmedOrderCode}
                      dismissed={msg.draftDismissed}
                      onDismiss={() => dismissOrderDraft(idx)}
                      onConfirm={async (payload) => {
                        const res = await submitQuickOrder(payload);
                        if (res.ok && res.orderCode) {
                          markDraftConfirmed(idx, res.orderCode);
                        }
                        return res;
                      }}
                    />
                  </div>
                )}

                {msg.createdOrderCode && (
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <Link
                      href="/tai-khoan"
                      onClick={closeAiChat}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white text-[#131314] hover:bg-white/90 text-[11px] font-medium"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                      Xem đơn {msg.createdOrderCode} tại Tài khoản
                    </Link>
                  </div>
                )}

                {msg.suggestedProducts && msg.suggestedProducts.length > 0 && (
                  <div className="mt-2 space-y-1.5 w-full max-w-[95%]">
                    {msg.suggestedProducts.map((p) => (
                      <div
                        key={p.id}
                        className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-[#1E1F20] border border-white/10 text-xs"
                      >
                        <div className="min-w-0 flex-1">
                          <Link
                            href={`/san-pham/${p.slug}`}
                            onClick={closeAiChat}
                            className="text-white font-medium hover:underline block truncate"
                          >
                            {p.name}
                          </Link>
                          <span className="text-[11px] text-[#E5C17B]">
                            {formatVnd(p.priceVnd)}
                          </span>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => startAiOrderForProduct(p)}
                            className="px-2.5 py-1 rounded-full bg-white text-[#131314] hover:bg-white/90 text-[10px] font-medium cursor-pointer"
                          >
                            Đặt ngay
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              addItem({
                                productId: p.id,
                                slug: p.slug,
                                name: p.name,
                                priceVnd: p.priceVnd,
                                weightLabel: p.weightLabel,
                                primaryImage: p.primaryImage,
                              })
                            }
                            className="p-1.5 rounded-full border border-white/15 text-[#E3E3E3] hover:bg-white/10 cursor-pointer"
                            title="Thêm vào giỏ"
                          >
                            <ShoppingBag className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}

            {orderFormItems && (
              <form
                onSubmit={handleSubmitAiOrder}
                className="p-3.5 rounded-2xl bg-[#1E1F20] border border-white/15 space-y-2.5"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[#E5C17B]">
                    Đặt hàng nhanh cùng Trợ lý AI
                  </span>
                  <button
                    type="button"
                    onClick={() => setOrderFormItems(null)}
                    className="text-[11px] text-[#9AA0A6] hover:text-white cursor-pointer"
                  >
                    Hủy
                  </button>
                </div>
                <p className="text-xs text-[#E3E3E3] font-medium">
                  {orderFormItems.map((i) => `${i.name} x${i.quantity}`).join(", ")} (
                  {formatVnd(
                    orderFormItems.reduce((s, i) => s + i.priceVnd * i.quantity, 0),
                  )}
                  )
                </p>
                {orderError && (
                  <p className="text-[11px] text-red-200 bg-red-950/60 border border-red-500/30 p-2 rounded-lg">
                    {orderError}
                  </p>
                )}
                <input
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Họ tên người nhận *"
                  className="w-full px-3 py-2 text-xs rounded-lg border border-white/15 bg-[#131314] text-white placeholder:text-[#9AA0A6] outline-none focus:border-white/35"
                />
                <input
                  required
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="Số điện thoại *"
                  className="w-full px-3 py-2 text-xs rounded-lg border border-white/15 bg-[#131314] text-white placeholder:text-[#9AA0A6] outline-none focus:border-white/35"
                />
                <AddressSelectorBlock
                  theme="dark"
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
                  className="w-full px-3 py-2 text-xs rounded-lg border border-white/15 bg-[#131314] text-white outline-none focus:border-white/35"
                >
                  <option value="COD">Thanh toán khi nhận hàng (COD)</option>
                  <option value="BANK_TRANSFER">Chuyển khoản ngân hàng</option>
                  {session.authenticated && (
                    <option value="CREDIT_WALLET">Thanh toán bằng Ví Credit NULLH2O</option>
                  )}
                </select>
                <input
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Ghi chú đơn (tuỳ chọn)"
                  className="w-full px-3 py-2 text-xs rounded-lg border border-white/15 bg-[#131314] text-white placeholder:text-[#9AA0A6] outline-none focus:border-white/35"
                />
                {(() => {
                  const orderSubtotalVnd = orderFormItems.reduce(
                    (s, i) => s + i.priceVnd * i.quantity,
                    0,
                  );
                  const finalTotalVnd = Math.max(
                    0,
                    orderSubtotalVnd - (orderVoucher?.discountVnd ?? 0),
                  );
                  return (
                    <div className="space-y-2">
                      <VoucherCodeInput
                        ref={voucherRef}
                        theme="dark"
                        subtotalVnd={orderSubtotalVnd}
                        applied={orderVoucher}
                        onApply={setOrderVoucher}
                        placeholder="Nhập mã voucher giảm giá (nếu có)"
                      />
                      <div className="flex items-center justify-between text-xs pt-1 border-t border-white/10">
                        <span className="text-[#9AA0A6]">Tổng thanh toán dự kiến</span>
                        <span className="font-semibold text-[#E5C17B]">
                          {formatVnd(finalTotalVnd)}
                        </span>
                      </div>
                    </div>
                  );
                })()}
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2.5 rounded-full bg-white text-[#131314] text-xs font-semibold hover:bg-white/90 cursor-pointer disabled:opacity-50 inline-flex items-center justify-center gap-2"
                >
                  {loading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{loading ? "Đang tạo đơn hàng..." : "Xác Nhận Đặt Hàng"}</span>
                </button>
              </form>
            )}

            {loading && !orderFormItems && (
              <div className="flex items-center gap-2 text-xs text-[#9AA0A6]">
                <img src="/icons/ai-star.png" alt="" className="w-4 h-4 animate-pulse" aria-hidden="true" />
                <span>Trợ lý AI đang trả lời...</span>
              </div>
            )}
            <div ref={endRef} />
          </div>

          <form
            onSubmit={handleSend}
            className="p-3 border-t border-white/10 bg-[#171717] flex items-center gap-2"
          >
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Hỏi về sản phẩm hoặc đặt qua AI..."
              className="flex-1 text-xs px-3.5 py-2.5 rounded-full border border-white/12 bg-[#1E1F20] text-white placeholder:text-[#9AA0A6] focus:border-white/30 outline-none"
            />
            <button
              type="submit"
              disabled={loading}
              className="p-2.5 rounded-full bg-white text-[#131314] hover:bg-white/90 disabled:opacity-35 cursor-pointer"
              aria-label="Gửi"
            >
              {loading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Send className="w-4 h-4" />
              )}
            </button>
          </form>
        </div>
      )}
    </>
  );
}
