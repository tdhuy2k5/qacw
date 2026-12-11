import { formatVnd } from "@/lib/format";

export interface ZaloItemInput {
  name: string;
  quantity: number;
  priceVnd: number;
}

const FALLBACK_ZALO_HOTLINE = "0814644806";

export const DEFAULT_ZALO_HOTLINE =
  (process.env.NEXT_PUBLIC_ZALO_HOTLINE ?? FALLBACK_ZALO_HOTLINE).replace(/\D/g, "") ||
  FALLBACK_ZALO_HOTLINE;

/**
 * Formats a phone number into dot-separated groups (e.g. 0814.644.806) for display.
 */
export function formatHotlineDisplay(raw = DEFAULT_ZALO_HOTLINE): string {
  const digits = raw.replace(/\D/g, "") || DEFAULT_ZALO_HOTLINE;
  if (digits.length === 10) {
    return `${digits.slice(0, 4)}.${digits.slice(4, 7)}.${digits.slice(7)}`;
  }
  if (digits.length === 11) {
    return `${digits.slice(0, 4)}.${digits.slice(4, 7)}.${digits.slice(7)}`;
  }
  return digits;
}

export function buildZaloConsultationUrl(
  items: ZaloItemInput[],
  note?: string,
  hotline = DEFAULT_ZALO_HOTLINE,
): { url: string; message: string } {
  const cleanPhone = hotline.replace(/\D/g, "") || DEFAULT_ZALO_HOTLINE;
  const lines = items.map(
    (item) =>
      `- ${item.name} x${item.quantity} (${formatVnd(item.priceVnd * item.quantity)})`,
  );
  const total = items.reduce((sum, item) => sum + item.priceVnd * item.quantity, 0);

  const parts = [
    "Xin chào NULLH2O Gear, tôi cần tư vấn / đặt mua sản phẩm:",
    ...lines,
    items.length > 0 ? `Tổng tạm tính: ${formatVnd(total)}` : "",
    note && note.trim() ? `Ghi chú: ${note.trim()}` : "",
  ].filter(Boolean);

  const message = parts.join("\n");
  const url = `https://zalo.me/${cleanPhone}?text=${encodeURIComponent(message)}`;
  return { url, message };
}
