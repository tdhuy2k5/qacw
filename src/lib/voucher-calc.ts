import { formatVnd } from "@/lib/format";
import type { VoucherItem } from "@/types/domain";

export type VoucherRejectReason =
  | "INVALID_SUBTOTAL"
  | "VOUCHER_INACTIVE"
  | "VOUCHER_ALREADY_USED"
  | "VOUCHER_EXPIRED"
  | "VOUCHER_MIN_ORDER_NOT_MET";

export interface VoucherEvaluationResult {
  eligible: boolean;
  reasonCode?: VoucherRejectReason;
  httpStatus?: number;
  reasonMessage?: string;
  subtotalVnd: number;
  shippingFeeVnd: number;
  discountVnd: number;
  finalSubtotalVnd: number;
  finalTotalVnd: number;
}

/**
 * Đánh giá điều kiện áp dụng và số tiền giảm của voucher trên giá trị tạm tính sản phẩm.
 */
export function evaluateVoucher(
  voucher: VoucherItem,
  params: {
    subtotalVnd: number;
    shippingFeeVnd?: number;
    nowMs?: number;
  },
): VoucherEvaluationResult {
  const rawSubtotal = Number(params.subtotalVnd);
  const cleanShipping = Math.max(
    0,
    Math.round(Number.isFinite(Number(params.shippingFeeVnd)) ? Number(params.shippingFeeVnd) : 0),
  );

  if (!Number.isFinite(rawSubtotal) || rawSubtotal < 0) {
    return {
      eligible: false,
      reasonCode: "INVALID_SUBTOTAL",
      httpStatus: 400,
      reasonMessage: "Giá trị đơn hàng không hợp lệ.",
      subtotalVnd: 0,
      shippingFeeVnd: cleanShipping,
      discountVnd: 0,
      finalSubtotalVnd: 0,
      finalTotalVnd: cleanShipping,
    };
  }

  const cleanSubtotal = Math.round(rawSubtotal);
  const nowMs = params.nowMs ?? Date.now();

  const reject = (
    reasonCode: VoucherRejectReason,
    httpStatus: number,
    reasonMessage: string,
  ): VoucherEvaluationResult => ({
    eligible: false,
    reasonCode,
    httpStatus,
    reasonMessage,
    subtotalVnd: cleanSubtotal,
    shippingFeeVnd: cleanShipping,
    discountVnd: 0,
    finalSubtotalVnd: cleanSubtotal,
    finalTotalVnd: cleanSubtotal + cleanShipping,
  });

  if (!voucher.isActive) {
    return reject("VOUCHER_INACTIVE", 409, `Voucher ${voucher.code} hiện đang bị tạm khóa.`);
  }

  if (voucher.isUsed) {
    return reject(
      "VOUCHER_ALREADY_USED",
      409,
      `Voucher ${voucher.code} đã được sử dụng (mỗi voucher chỉ dùng 1 lần duy nhất).`,
    );
  }

  if (voucher.expiresAt) {
    const expMs = Date.parse(voucher.expiresAt);
    if (Number.isFinite(expMs) && expMs < nowMs) {
      return reject("VOUCHER_EXPIRED", 409, `Voucher ${voucher.code} đã hết hạn sử dụng.`);
    }
  }

  if (cleanSubtotal < voucher.minOrderVnd) {
    return reject(
      "VOUCHER_MIN_ORDER_NOT_MET",
      400,
      `Đơn sản phẩm tối thiểu ${formatVnd(voucher.minOrderVnd)} mới áp dụng được voucher ${voucher.code}.`,
    );
  }

  let discountVnd = 0;
  if (voucher.discountType === "PERCENT") {
    discountVnd = Math.floor((cleanSubtotal * voucher.discountValue) / 100);
    if (voucher.maxDiscountVnd != null && voucher.maxDiscountVnd > 0) {
      discountVnd = Math.min(discountVnd, voucher.maxDiscountVnd);
    }
  } else {
    discountVnd = voucher.discountValue;
  }

  const clampedDiscount = Math.max(0, Math.min(discountVnd, cleanSubtotal));
  const finalSubtotalVnd = Math.max(0, cleanSubtotal - clampedDiscount);

  return {
    eligible: true,
    subtotalVnd: cleanSubtotal,
    shippingFeeVnd: cleanShipping,
    discountVnd: clampedDiscount,
    finalSubtotalVnd,
    finalTotalVnd: finalSubtotalVnd + cleanShipping,
  };
}

/**
 * Kiểm tra xem mã voucher có chứa ký tự dễ gây nhầm lẫn (0/O, 1/I) hay không.
 */
export function hasConfusableVoucherChars(code: string): boolean {
  return /[0O1I]/i.test(code.trim());
}
