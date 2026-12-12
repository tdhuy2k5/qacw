"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { CheckCircle2, Loader2, ShieldCheck, X } from "lucide-react";
import { AddressSelectorBlock } from "@/components/features/AddressSelectorBlock";
import {
  VoucherCodeInput,
  type VoucherCodeInputHandle,
} from "@/components/features/VoucherCodeInput";
import type { CartItem } from "@/hooks/useCart";
import { useSession } from "@/hooks/useSession";
import { formatVnd } from "@/lib/format";
import type {
  AiOrderDraft,
  CheckoutPaymentMethod,
  VoucherPreviewResult,
} from "@/types/domain";

interface AiOrderDraftCardProps {
  draft: AiOrderDraft;
  confirmedOrderCode?: string;
  dismissed?: boolean;
  onConfirm: (payload: {
    items: CartItem[];
    customerName: string;
    customerPhone: string;
    shippingAddress: string;
    paymentMethod: CheckoutPaymentMethod;
    note?: string;
    voucherCode?: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  onDismiss: () => void;
}

export function AiOrderDraftCard({
  draft,
  confirmedOrderCode,
  dismissed,
  onConfirm,
  onDismiss,
}: AiOrderDraftCardProps) {
  const { session } = useSession();
  const [customerName, setCustomerName] = useState(draft.customerName);
  const [customerPhone, setCustomerPhone] = useState(draft.customerPhone);
  const [shippingAddress, setShippingAddress] = useState(draft.shippingAddress);
  const [paymentMethod, setPaymentMethod] = useState<CheckoutPaymentMethod>(
    draft.paymentMethod,
  );
  const [note, setNote] = useState(draft.note);
  const [appliedVoucher, setAppliedVoucher] = useState<VoucherPreviewResult | null>(null);
  const [voucherCleared, setVoucherCleared] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const voucherRef = useRef<VoucherCodeInputHandle>(null);

  if (confirmedOrderCode) {
    return (
      <div className="w-full p-3.5 rounded-2xl bg-emerald-950/35 border border-emerald-500/35 flex flex-wrap items-center justify-between gap-2 text-xs text-emerald-200">
        <div className="inline-flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>
            Đã xác nhận &amp; tạo đơn <strong className="font-mono">{confirmedOrderCode}</strong>
          </span>
        </div>
        <Link
          href="/tai-khoan"
          className="px-3 py-1 rounded-full bg-white text-[#131314] text-[11px] font-semibold"
        >
          Xem đơn tại Tài khoản
        </Link>
      </div>
    );
  }

  if (dismissed) {
    return (
      <div className="w-full px-3.5 py-2 rounded-xl bg-white/5 border border-white/10 text-[11px] text-[#9AA0A6]">
        Đã hủy bản nháp đơn hàng này (chưa trừ tiền hoặc kho).
      </div>
    );
  }

  const activeDiscount = appliedVoucher
    ? appliedVoucher.discountVnd
    : voucherCleared
      ? 0
      : (draft.discountVnd ?? 0);
  const finalTotalVnd = Math.max(0, draft.subtotalVnd - activeDiscount);
  const isWallet = paymentMethod === "CREDIT_WALLET";
  const walletBalance = draft.walletBalanceVnd ?? 0;
  const insufficientWallet =
    isWallet && draft.walletBalanceVnd !== undefined && walletBalance < finalTotalVnd;

  async function handleConfirmSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    setErrorMsg(null);
    setSubmitting(true);

    try {
      const vCheck = await voucherRef.current?.ensureApplied();
      if (vCheck && !vCheck.ok) {
        setErrorMsg(vCheck.error || "Mã voucher không hợp lệ.");
        return;
      }
      const verifiedVoucherCode =
        vCheck?.preview?.voucher.code ?? appliedVoucher?.voucher.code;

      const cartItems: CartItem[] = draft.items.map((item) => ({
        productId: item.productId,
        slug: item.slug,
        name: item.name,
        priceVnd: item.unitPriceVnd,
        weightLabel: "",
        primaryImage: item.primaryImage,
        quantity: item.quantity,
      }));

      const res = await onConfirm({
        items: cartItems,
        customerName,
        customerPhone,
        shippingAddress,
        paymentMethod,
        note,
        voucherCode: verifiedVoucherCode,
      });

      if (!res.ok) {
        setErrorMsg(res.error || "Không thể tạo đơn hàng.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form
      onSubmit={handleConfirmSubmit}
      className="w-full rounded-2xl bg-[#1E1F20] border border-[#E5C17B]/35 p-4 space-y-3 shadow-xl"
    >
      <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/10">
        <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#E5C17B] uppercase tracking-wider">
          <ShieldCheck className="w-4 h-4" />
          <span>Xác nhận đơn hàng (Chưa trừ tiền)</span>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          className="inline-flex items-center gap-1 text-[11px] text-[#9AA0A6] hover:text-white cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
          <span>Hủy</span>
        </button>
      </div>

      <div className="space-y-1.5">
        {draft.items.map((item) => (
          <div
            key={item.productId}
            className="flex items-center justify-between gap-2 text-xs text-[#E3E3E3]"
          >
            <span className="truncate">
              <strong className="text-white">{item.name}</strong> × {item.quantity} (
              {formatVnd(item.unitPriceVnd)})
            </span>
            <span className="font-semibold text-[#E5C17B] shrink-0">
              {formatVnd(item.subtotalVnd)}
            </span>
          </div>
        ))}
      </div>

      {errorMsg && (
        <p className="text-[11px] text-red-200 bg-red-950/60 border border-red-500/30 p-2 rounded-lg">
          {errorMsg}
        </p>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <input
          required
          value={customerName}
          onChange={(e) => setCustomerName(e.target.value)}
          placeholder="Họ tên người nhận *"
          className="px-3 py-2 text-xs rounded-xl border border-white/15 bg-[#131314] text-white placeholder:text-[#9AA0A6] outline-none focus:border-white/35"
        />
        <input
          required
          value={customerPhone}
          onChange={(e) => setCustomerPhone(e.target.value)}
          placeholder="Số điện thoại *"
          className="px-3 py-2 text-xs rounded-xl border border-white/15 bg-[#131314] text-white placeholder:text-[#9AA0A6] outline-none focus:border-white/35"
        />
      </div>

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
        onChange={(e) => setPaymentMethod(e.target.value as CheckoutPaymentMethod)}
        className="w-full px-3 py-2 text-xs rounded-xl border border-white/15 bg-[#131314] text-white outline-none focus:border-white/35"
      >
        <option value="COD">Thanh toán khi nhận hàng (COD)</option>
        <option value="BANK_TRANSFER">Chuyển khoản ngân hàng</option>
        {session.authenticated && (
          <option value="CREDIT_WALLET">
            Thanh toán bằng Ví Credit NULLH2O
            {draft.walletBalanceVnd !== undefined
              ? ` (Số dư: ${formatVnd(draft.walletBalanceVnd)})`
              : ""}
          </option>
        )}
      </select>

      {insufficientWallet && (
        <p className="text-[11px] text-amber-200 bg-amber-950/40 border border-amber-500/35 p-2 rounded-lg">
          Số dư Ví Credit ({formatVnd(walletBalance)}) không đủ thanh toán{" "}
          {formatVnd(finalTotalVnd)}. Vui lòng chọn COD/Chuyển khoản hoặc nạp thêm Ví.
        </p>
      )}

      <input
        value={note}
        onChange={(e) => setNote(e.target.value)}
        placeholder="Ghi chú đơn hàng (tùy chọn)"
        className="w-full px-3 py-2 text-xs rounded-xl border border-white/15 bg-[#131314] text-white placeholder:text-[#9AA0A6] outline-none focus:border-white/35"
      />

      <VoucherCodeInput
        ref={voucherRef}
        theme="dark"
        subtotalVnd={draft.subtotalVnd}
        applied={appliedVoucher}
        onApply={(preview) => {
          setAppliedVoucher(preview);
          setVoucherCleared(!preview);
        }}
        initialCode={voucherCleared ? "" : (draft.voucherCode ?? "")}
        placeholder="Nhập mã voucher giảm giá (nếu có)"
      />

      <div className="flex items-center justify-between text-xs pt-2 border-t border-white/10">
        <span className="text-[#9AA0A6]">Tổng thanh toán</span>
        <strong className="text-sm text-[#E5C17B]">{formatVnd(finalTotalVnd)}</strong>
      </div>

      <button
        type="submit"
        disabled={submitting || insufficientWallet}
        className="w-full py-2.5 rounded-full bg-emerald-400 text-[#131314] hover:bg-emerald-300 text-xs font-semibold cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed inline-flex items-center justify-center gap-2 transition-colors"
      >
        {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
        <span>
          {submitting
            ? "Đang xử lý đơn hàng..."
            : isWallet
              ? `Xác nhận thanh toán ${formatVnd(finalTotalVnd)} từ Ví Credit`
              : `Xác nhận đặt hàng (${formatVnd(finalTotalVnd)})`}
        </span>
      </button>
    </form>
  );
}
