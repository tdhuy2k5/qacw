import crypto from "node:crypto";
import { type AppDb, getDb, withTransaction } from "@/db/database";
import { ServiceError } from "@/lib/errors";
import { formatVnd } from "@/lib/format";
import { verifyAdminSession } from "@/services/AuthService";
import type {
  GenerateVoucherInput,
  VoucherDiscountType,
  VoucherItem,
  VoucherPreviewResult,
} from "@/types/domain";

interface VoucherRow {
  id: string;
  code: string;
  title: string;
  discount_type: VoucherDiscountType;
  discount_value: number;
  max_discount_vnd: number | null;
  min_order_vnd: number;
  is_used: number;
  used_by_user_id: string | null;
  used_order_code: string | null;
  used_at: string | null;
  is_active: number;
  expires_at: string | null;
  note: string;
  created_at: string;
  updated_at: string;
}

const CODE_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
const CODE_PATTERN = /^[A-Z0-9_-]{4,40}$/;

function mapVoucherRow(row: VoucherRow): VoucherItem {
  return {
    id: row.id,
    code: row.code,
    title: row.title,
    discountType: row.discount_type,
    discountValue: row.discount_value,
    maxDiscountVnd: row.max_discount_vnd,
    minOrderVnd: row.min_order_vnd,
    isUsed: row.is_used === 1,
    usedByUserId: row.used_by_user_id,
    usedOrderCode: row.used_order_code,
    usedAt: row.used_at,
    isActive: row.is_active === 1,
    expiresAt: row.expires_at,
    note: row.note,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/**
 * Chuẩn hóa mã voucher: bỏ khoảng trắng thừa và chuyển chữ hoa.
 */
export function normalizeVoucherCode(raw: string): string {
  return raw.trim().toUpperCase().replace(/\s+/g, "");
}

function randomSegment(length: number): string {
  const bytes = crypto.randomBytes(length);
  let out = "";
  for (let i = 0; i < length; i += 1) {
    out += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  }
  return out;
}

async function generateUniqueVoucherCode(
  db: AppDb,
  rawPrefix?: string,
): Promise<string> {
  const cleanPrefix =
    (rawPrefix ?? "TSBC")
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, "")
      .slice(0, 8) || "TSBC";

  for (let i = 0; i < 16; i += 1) {
    const candidate = `${cleanPrefix}-${randomSegment(4)}-${randomSegment(4)}`;
    if (!(await db.get("SELECT 1 FROM vouchers WHERE code = ?", candidate))) {
      return candidate;
    }
  }
  return `${cleanPrefix}-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
}

function computeEligibleDiscountVnd(
  voucher: VoucherItem,
  subtotalVnd: number,
): number {
  if (!Number.isFinite(subtotalVnd) || subtotalVnd < 0) {
    throw new ServiceError("VALIDATION_ERROR", "Giá trị đơn hàng không hợp lệ.", 400);
  }
  if (!voucher.isActive) {
    throw new ServiceError(
      "VOUCHER_INACTIVE",
      `Voucher ${voucher.code} hiện đang bị tạm khóa.`,
      409,
    );
  }
  if (voucher.isUsed) {
    throw new ServiceError(
      "VOUCHER_ALREADY_USED",
      `Voucher ${voucher.code} đã được sử dụng (mỗi voucher chỉ dùng 1 lần duy nhất).`,
      409,
    );
  }
  if (voucher.expiresAt) {
    const expMs = Date.parse(voucher.expiresAt);
    if (Number.isFinite(expMs) && expMs < Date.now()) {
      throw new ServiceError(
        "VOUCHER_EXPIRED",
        `Voucher ${voucher.code} đã hết hạn sử dụng.`,
        409,
      );
    }
  }
  if (subtotalVnd < voucher.minOrderVnd) {
    throw new ServiceError(
      "VOUCHER_MIN_ORDER_NOT_MET",
      `Đơn sản phẩm tối thiểu ${formatVnd(voucher.minOrderVnd)} mới áp dụng được voucher ${voucher.code}.`,
      400,
    );
  }

  let discountVnd = 0;
  if (voucher.discountType === "PERCENT") {
    discountVnd = Math.floor((subtotalVnd * voucher.discountValue) / 100);
    if (voucher.maxDiscountVnd != null && voucher.maxDiscountVnd > 0) {
      discountVnd = Math.min(discountVnd, voucher.maxDiscountVnd);
    }
  } else {
    discountVnd = voucher.discountValue;
  }

  return Math.max(0, Math.min(discountVnd, subtotalVnd));
}

async function getVoucherByCodeInTx(
  db: AppDb,
  rawCode: string,
): Promise<VoucherItem> {
  const code = normalizeVoucherCode(rawCode);
  if (!code) {
    throw new ServiceError("VALIDATION_ERROR", "Vui lòng nhập mã voucher.", 400);
  }
  const row = await db.get<VoucherRow>(
    "SELECT * FROM vouchers WHERE UPPER(code) = ?",
    code,
  );

  if (!row) {
    throw new ServiceError(
      "VOUCHER_NOT_FOUND",
      `Không tìm thấy mã voucher "${code}".`,
      404,
    );
  }
  return mapVoucherRow(row);
}

/**
 * Hàm sinh voucher mới (dùng 1 lần duy nhất) trong SQLite và trả về đối tượng VoucherItem.
 * Nếu không truyền `code`, hệ thống tự sinh mã ngẫu nhiên chống trùng theo `prefix` (mặc định TSBC).
 */
export async function generateVoucherInTx(
  db: AppDb,
  input: GenerateVoucherInput,
): Promise<VoucherItem> {
  const discountType: VoucherDiscountType =
    input.discountType === "PERCENT" ? "PERCENT" : "FIXED";
  const discountValue = Math.round(Number(input.discountValue));
  const minOrderVnd = Math.max(0, Math.round(Number(input.minOrderVnd ?? 0)));
  const maxDiscountVnd =
    discountType === "PERCENT" &&
    input.maxDiscountVnd != null &&
    Number(input.maxDiscountVnd) > 0
      ? Math.round(Number(input.maxDiscountVnd))
      : null;

  if (discountType === "PERCENT") {
    if (!Number.isFinite(discountValue) || discountValue < 1 || discountValue > 100) {
      throw new ServiceError(
        "VALIDATION_ERROR",
        "Mức giảm theo phần trăm phải từ 1% đến 100%.",
        400,
      );
    }
  } else {
    if (!Number.isFinite(discountValue) || discountValue < 1000) {
      throw new ServiceError(
        "VALIDATION_ERROR",
        "Mức giảm cố định tối thiểu là 1.000 ₫.",
        400,
      );
    }
  }

  if (!Number.isFinite(minOrderVnd) || minOrderVnd < 0) {
    throw new ServiceError("VALIDATION_ERROR", "Giá trị đơn tối thiểu không hợp lệ.", 400);
  }

  let expiresAt: string | null = null;
  if (input.expiresAt && input.expiresAt.trim()) {
    const rawExp = input.expiresAt.trim();
    const parsedMs = Date.parse(
      rawExp.length === 10 ? `${rawExp}T23:59:59.999Z` : rawExp,
    );
    if (!Number.isFinite(parsedMs)) {
      throw new ServiceError("VALIDATION_ERROR", "Ngày hết hạn voucher không hợp lệ.", 400);
    }
    expiresAt = new Date(parsedMs).toISOString();
  }

  const finalCode = input.code?.trim()
    ? normalizeVoucherCode(input.code)
    : await generateUniqueVoucherCode(db, input.prefix);

  if (!CODE_PATTERN.test(finalCode)) {
    throw new ServiceError(
      "VALIDATION_ERROR",
      "Mã voucher chỉ gồm chữ cái A-Z, số 0-9, dấu '-' hoặc '_' (từ 4 đến 40 ký tự).",
      400,
    );
  }

  const dup = await db.get(
    "SELECT 1 FROM vouchers WHERE UPPER(code) = ?",
    finalCode,
  );
  if (dup) {
    throw new ServiceError(
      "DUPLICATE_VOUCHER_CODE",
      `Mã voucher "${finalCode}" đã tồn tại trên hệ thống.`,
      409,
    );
  }

  const defaultTitle =
    discountType === "PERCENT"
      ? `Giảm ${discountValue}%${maxDiscountVnd ? ` (tối đa ${formatVnd(maxDiscountVnd)})` : ""}`
      : `Giảm ${formatVnd(discountValue)}`;
  const title = input.title?.trim() || defaultTitle;
  const note = input.note?.trim() ?? "";
  const isActive = input.isActive !== false ? 1 : 0;
  const now = new Date().toISOString();
  const id = `vch-${crypto.randomUUID().slice(0, 8)}`;

  await db.run(
    `INSERT INTO vouchers (
      id, code, title, discount_type, discount_value, max_discount_vnd, min_order_vnd,
      is_used, used_by_user_id, used_order_code, used_at, is_active, expires_at,
      note, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, 0, NULL, NULL, NULL, ?, ?, ?, ?, ?)`,
    id,
    finalCode,
    title,
    discountType,
    discountValue,
    maxDiscountVnd,
    minOrderVnd,
    isActive,
    expiresAt,
    note,
    now,
    now,
  );

  const created = await db.get<VoucherRow>(
    "SELECT * FROM vouchers WHERE id = ?",
    id,
  );
  if (!created) {
    throw new ServiceError("INTERNAL_ERROR", "Không thể đọc voucher vừa tạo.", 500);
  }
  return mapVoucherRow(created);
}

/**
 * Hàm sinh 1 voucher mới (dùng 1 lần) và trả về đối tượng VoucherItem đã lưu trong DB.
 */
export async function generateVoucher(
  input: GenerateVoucherInput,
): Promise<VoucherItem> {
  return withTransaction((db) => generateVoucherInTx(db, input));
}

/**
 * Kiểm tra & tính toán số tiền giảm giá dự kiến của voucher theo tạm tính sản phẩm (không tiêu thụ voucher).
 */
export async function previewVoucher(
  code: string,
  subtotalVnd: number,
): Promise<VoucherPreviewResult> {
  const db = await getDb();
  const voucher = await getVoucherByCodeInTx(db, code);
  const cleanSubtotal = Math.max(0, Math.round(Number(subtotalVnd)));
  const discountVnd = computeEligibleDiscountVnd(voucher, cleanSubtotal);
  return {
    voucher,
    subtotalVnd: cleanSubtotal,
    discountVnd,
    finalTotalVnd: Math.max(0, cleanSubtotal - discountVnd),
  };
}

/**
 * Đánh dấu sử dụng voucher nguyên tử trong transaction (bảo đảm mỗi voucher chỉ dùng đúng 1 lần).
 */
export async function redeemVoucherInTx(
  db: AppDb,
  params: {
    code: string;
    subtotalVnd: number;
    userId?: string | null;
    orderCode: string;
  },
): Promise<{ voucher: VoucherItem; discountVnd: number }> {
  const voucher = await getVoucherByCodeInTx(db, params.code);
  const cleanSubtotal = Math.max(0, Math.round(Number(params.subtotalVnd)));
  const discountVnd = computeEligibleDiscountVnd(voucher, cleanSubtotal);
  const now = new Date().toISOString();

  const updateRes = await db.run(
    `UPDATE vouchers
     SET is_used = 1,
         used_by_user_id = ?,
         used_order_code = ?,
         used_at = ?,
         updated_at = ?
     WHERE id = ? AND is_used = 0 AND is_active = 1`,
    params.userId ?? null,
    params.orderCode,
    now,
    now,
    voucher.id,
  );

  if (updateRes.changes !== 1) {
    throw new ServiceError(
      "VOUCHER_ALREADY_USED",
      `Voucher ${voucher.code} đã được sử dụng hoặc bị khóa.`,
      409,
    );
  }

  const updated = await db.get<VoucherRow>(
    "SELECT * FROM vouchers WHERE id = ?",
    voucher.id,
  );
  if (!updated) {
    throw new ServiceError("VOUCHER_NOT_FOUND", "Không tìm thấy voucher.", 404);
  }

  return {
    voucher: mapVoucherRow(updated),
    discountVnd,
  };
}

export async function listAdminVouchers(
  adminToken: string,
  params?: { query?: string; status?: string },
): Promise<{
  items: VoucherItem[];
  stats: {
    total: number;
    available: number;
    used: number;
    inactive: number;
  };
}> {
  await verifyAdminSession(adminToken);
  const db = await getDb();
  const nowIso = new Date().toISOString();

  const allRows = await db.all<VoucherRow>(
    "SELECT * FROM vouchers ORDER BY created_at DESC, rowid DESC",
  );

  const allItems = allRows.map(mapVoucherRow);
  const isExpired = (v: VoucherItem) =>
    Boolean(v.expiresAt && Date.parse(v.expiresAt) < Date.parse(nowIso));

  const stats = {
    total: allItems.length,
    available: allItems.filter((v) => !v.isUsed && v.isActive && !isExpired(v)).length,
    used: allItems.filter((v) => v.isUsed).length,
    inactive: allItems.filter((v) => !v.isUsed && (!v.isActive || isExpired(v))).length,
  };

  const query = params?.query?.trim().toLowerCase() ?? "";
  const status = params?.status?.trim() ?? "all";

  const filtered = allItems.filter((v) => {
    if (query) {
      const hay = `${v.code} ${v.title} ${v.usedOrderCode ?? ""} ${v.note}`.toLowerCase();
      if (!hay.includes(query)) return false;
    }
    if (status === "available") return !v.isUsed && v.isActive && !isExpired(v);
    if (status === "used") return v.isUsed;
    if (status === "inactive") return !v.isUsed && !v.isActive;
    if (status === "expired") return !v.isUsed && v.isActive && isExpired(v);
    return true;
  });

  return { items: filtered, stats };
}

export async function createAdminVoucher(
  adminToken: string,
  input: GenerateVoucherInput,
): Promise<VoucherItem> {
  await verifyAdminSession(adminToken);
  return generateVoucher(input);
}

export async function updateAdminVoucher(
  adminToken: string,
  voucherId: string,
  patch: { isActive?: boolean; note?: string; expiresAt?: string | null },
): Promise<VoucherItem> {
  await verifyAdminSession(adminToken);
  const cleanId = voucherId?.trim();
  if (!cleanId) {
    throw new ServiceError("VALIDATION_ERROR", "Thiếu ID voucher cần cập nhật.", 400);
  }

  return withTransaction(async (db) => {
    const existing = await db.get<VoucherRow>(
      "SELECT * FROM vouchers WHERE id = ?",
      cleanId,
    );
    if (!existing) {
      throw new ServiceError("VOUCHER_NOT_FOUND", "Không tìm thấy voucher.", 404);
    }

    const nextActive =
      typeof patch.isActive === "boolean"
        ? patch.isActive
          ? 1
          : 0
        : existing.is_active;
    const nextNote =
      typeof patch.note === "string" ? patch.note.trim() : existing.note;

    let nextExpires = existing.expires_at;
    if (patch.expiresAt !== undefined) {
      if (!patch.expiresAt || !patch.expiresAt.trim()) {
        nextExpires = null;
      } else {
        const raw = patch.expiresAt.trim();
        const ms = Date.parse(raw.length === 10 ? `${raw}T23:59:59.999Z` : raw);
        if (!Number.isFinite(ms)) {
          throw new ServiceError("VALIDATION_ERROR", "Ngày hết hạn không hợp lệ.", 400);
        }
        nextExpires = new Date(ms).toISOString();
      }
    }

    const now = new Date().toISOString();
    await db.run(
      "UPDATE vouchers SET is_active = ?, note = ?, expires_at = ?, updated_at = ? WHERE id = ?",
      nextActive,
      nextNote,
      nextExpires,
      now,
      existing.id,
    );

    const updated = await db.get<VoucherRow>(
      "SELECT * FROM vouchers WHERE id = ?",
      existing.id,
    );
    if (!updated) {
      throw new ServiceError("VOUCHER_NOT_FOUND", "Không tìm thấy voucher.", 404);
    }
    return mapVoucherRow(updated);
  });
}

export async function deleteAdminVoucher(
  adminToken: string,
  voucherId: string,
): Promise<{ deletedId: string; code: string }> {
  await verifyAdminSession(adminToken);
  const cleanId = voucherId?.trim();
  if (!cleanId) {
    throw new ServiceError("VALIDATION_ERROR", "Thiếu ID voucher cần xóa.", 400);
  }

  return withTransaction(async (db) => {
    const existing = await db.get<VoucherRow>(
      "SELECT * FROM vouchers WHERE id = ?",
      cleanId,
    );
    if (!existing) {
      throw new ServiceError("VOUCHER_NOT_FOUND", "Không tìm thấy voucher.", 404);
    }
    if (existing.is_used === 1) {
      throw new ServiceError(
        "VOUCHER_ALREADY_USED",
        `Không thể xóa voucher ${existing.code} đã sử dụng (gắn với đơn ${existing.used_order_code ?? ""}).`,
        409,
      );
    }

    await db.run("DELETE FROM vouchers WHERE id = ?", existing.id);
    return { deletedId: existing.id, code: existing.code };
  });
}
