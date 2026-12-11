import { formatVnd } from "@/lib/format";

export interface ZaloItemInput {
  name: string;
  quantity: number;
  priceVnd: number;
}

export const DEFAULT_ZALO_HOTLINE = "0814644806";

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
