export function formatVnd(amount: number): string {
  const safe = Math.round(Number.isFinite(amount) ? amount : 0);
  return `${new Intl.NumberFormat("vi-VN").format(safe)} ₫`;
}

export function normalizePhone(raw: string): string {
  return raw.replace(/\D/g, "");
}

export function maskPhone(raw: string): string {
  const digits = normalizePhone(raw);
  if (digits.length < 7) return raw;
  return `${digits.slice(0, 4)}.xxx.${digits.slice(-3)}`;
}

export function isValidVnPhone(raw: string): boolean {
  const digits = normalizePhone(raw);
  return digits.length >= 9 && digits.length <= 12;
}

export function formatOrderStatusLabel(status: string): string {
  switch (status) {
    case "new":
      return "Mới tiếp nhận";
    case "confirmed":
      return "Đã xác nhận";
    case "shipping":
      return "Đang giao hỏa tốc";
    case "completed":
      return "Đã hoàn thành";
    case "cancelled":
      return "Đã hủy";
    default:
      return status;
  }
}

export function formatPaymentStatusLabel(status: string): string {
  switch (status) {
    case "paid":
      return "Đã chuyển khoản";
    case "deposit_500k":
      return "Đã cọc 500k";
    case "unpaid":
      return "Chưa thanh toán";
    default:
      return status;
  }
}
