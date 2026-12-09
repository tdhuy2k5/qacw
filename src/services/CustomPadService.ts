import crypto from "node:crypto";
import { getDb, withTransaction } from "@/db/database";
import {
  COMMON_PAD_SIZES,
  MAX_PAD_HEIGHT_CM,
  MAX_PAD_WIDTH_CM,
  MIN_PAD_HEIGHT_CM,
  MIN_PAD_WIDTH_CM,
  parseSizeCodeDimensions,
} from "@/lib/custom-pad-sizes";
import { ServiceError } from "@/lib/errors";
import { isValidVnPhone, normalizePhone } from "@/lib/format";
import { saveAddressIfNotExistsInTx, verifyAdminSession } from "@/services/AuthService";
import type {
  AdminCustomPadOrderItem,
  CreateCustomPadOrderInput,
  CustomPadConfigItem,
  CustomPadOrderStatus,
} from "@/types/domain";

const MAX_IMAGE_DATA_LENGTH = 900_000;
const DATA_IMAGE_RE = /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/i;
const SAFE_LOCAL_IMAGE_RE = /^\/images\/products\/[a-z0-9._-]+\.(jpg|jpeg|png|webp)$/i;

const VALID_CUSTOM_STATUSES: CustomPadOrderStatus[] = [
  "new",
  "quoted",
  "confirmed",
  "printing",
  "completed",
  "cancelled",
];

interface CustomPadRow {
  id: string;
  request_code: string;
  user_id: string | null;
  buyer_name: string;
  customer_name: string;
  customer_phone: string;
  shipping_address: string;
  width_cm: number;
  height_cm: number;
  size_code: string;
  size_label: string;
  image_data: string;
  quoted_price_vnd: number | null;
  status: CustomPadOrderStatus;
  note: string;
  source_config_id: string | null;
  copies_count: number;
  is_public: number;
  created_at: string;
  updated_at: string;
}

function mapPublicCustomPad(row: CustomPadRow): CustomPadConfigItem {
  return {
    id: row.id,
    requestCode: row.request_code,
    buyerName: row.buyer_name,
    widthCm: row.width_cm,
    heightCm: row.height_cm,
    sizeCode: row.size_code,
    sizeLabel: row.size_label,
    imageData: row.image_data,
    quotedPriceVnd: row.quoted_price_vnd ?? null,
    status: row.status,
    sourceConfigId: row.source_config_id,
    copiesCount: row.copies_count,
    isPublic: row.is_public === 1,
    createdAt: row.created_at,
  };
}

function mapAdminCustomPad(row: CustomPadRow): AdminCustomPadOrderItem {
  return {
    ...mapPublicCustomPad(row),
    customerName: row.customer_name,
    customerPhone: row.customer_phone,
    shippingAddress: row.shipping_address,
    note: row.note,
    updatedAt: row.updated_at,
  };
}

function resolveDimensionsInput(input: CreateCustomPadOrderInput): {
  widthCm: number;
  heightCm: number;
  sizeCode: string;
  sizeLabel: string;
} {
  let w = input.widthCm != null ? Math.round(Number(input.widthCm)) : NaN;
  let h = input.heightCm != null ? Math.round(Number(input.heightCm)) : NaN;

  if ((!Number.isFinite(w) || !Number.isFinite(h)) && input.sizeCode) {
    const parsed = parseSizeCodeDimensions(input.sizeCode);
    if (parsed) {
      w = Math.round(parsed.widthCm);
      h = Math.round(parsed.heightCm);
    }
  }

  if (
    !Number.isFinite(w) ||
    !Number.isFinite(h) ||
    w < MIN_PAD_WIDTH_CM ||
    w > MAX_PAD_WIDTH_CM ||
    h < MIN_PAD_HEIGHT_CM ||
    h > MAX_PAD_HEIGHT_CM
  ) {
    throw new ServiceError(
      "VALIDATION_ERROR",
      `Kích thước pad phải là số nguyên từ ${MIN_PAD_WIDTH_CM}–${MAX_PAD_WIDTH_CM} cm (ngang) và ${MIN_PAD_HEIGHT_CM}–${MAX_PAD_HEIGHT_CM} cm (dọc).`,
      400,
    );
  }

  return {
    widthCm: w,
    heightCm: h,
    sizeCode: `${w}x${h}`,
    sizeLabel: `${w}×${h} cm`,
  };
}

function generateCustomRequestCode(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `CPAD-${y}${m}${d}-${rand}`;
}

function validateAndSanitizeImage(raw: string): string {
  const trimmed = raw?.trim() ?? "";
  if (!trimmed) {
    throw new ServiceError(
      "VALIDATION_ERROR",
      "Vui lòng tải lên hình ảnh pad chuột hoặc chọn từ mẫu bên phải.",
      400,
    );
  }
  if (trimmed.length > MAX_IMAGE_DATA_LENGTH) {
    throw new ServiceError(
      "VALIDATION_ERROR",
      "Dung lượng ảnh quá lớn sau nén. Vui lòng chọn ảnh khác (tối đa ~650KB).",
      400,
    );
  }
  if (!DATA_IMAGE_RE.test(trimmed) && !SAFE_LOCAL_IMAGE_RE.test(trimmed)) {
    throw new ServiceError(
      "VALIDATION_ERROR",
      "Định dạng ảnh không hợp lệ. Chỉ hỗ trợ PNG, JPG hoặc WEBP.",
      400,
    );
  }
  return trimmed;
}

function formatPublicBuyerLabel(customerName: string, shippingAddress: string): string {
  const cleanName = customerName.trim();
  const parts = shippingAddress
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean);
  const city = parts.length > 0 ? parts[parts.length - 1] : "";
  if (city && city.length <= 24) {
    return `${cleanName} · ${city}`;
  }
  return cleanName;
}

export async function listPublicCustomPads(params?: {
  sizeCode?: string;
  sort?: "recent" | "popular";
  limit?: number;
}): Promise<{
  items: CustomPadConfigItem[];
  totalCustomOrdersCount: number;
  totalCopiesCount: number;
}> {
  const db = await getDb();

  const [rows, statsRow] = await Promise.all([
    db.all<CustomPadRow>(
      `SELECT * FROM custom_pad_orders
       WHERE is_public = 1 AND status != 'cancelled'
       ORDER BY created_at DESC`,
    ),
    db.get<{ totalCnt: number; totalCopies: number | null }>(
      `SELECT COUNT(*) AS totalCnt, COALESCE(SUM(copies_count), 0) AS totalCopies
       FROM custom_pad_orders
       WHERE is_public = 1 AND status != 'cancelled'`,
    ),
  ]);

  let items = rows.map(mapPublicCustomPad);

  const filterSize = params?.sizeCode?.trim();
  if (filterSize && filterSize !== "all") {
    if (filterSize === "custom_other") {
      const stdCodes = new Set(COMMON_PAD_SIZES.map((s) => s.code));
      items = items.filter((item) => !stdCodes.has(item.sizeCode));
    } else {
      items = items.filter((item) => item.sizeCode === filterSize);
    }
  }

  if (params?.sort === "popular") {
    items.sort(
      (a, b) =>
        b.copiesCount - a.copiesCount || b.createdAt.localeCompare(a.createdAt),
    );
  }

  const limit = Math.min(Math.max(Number(params?.limit || 40), 1), 80);

  return {
    items: items.slice(0, limit),
    totalCustomOrdersCount: Number(statsRow?.totalCnt ?? 0),
    totalCopiesCount: Number(statsRow?.totalCopies ?? 0),
  };
}

export async function createCustomPadOrder(
  input: CreateCustomPadOrderInput,
): Promise<{ customOrder: CustomPadConfigItem }> {
  const dims = resolveDimensionsInput(input);
  const cleanImage = validateAndSanitizeImage(input.imageData);
  const customerName = input.customerName?.trim() ?? "";
  const customerPhone = input.customerPhone?.trim() ?? "";
  const shippingAddress = input.shippingAddress?.trim() ?? "";
  const note = input.note?.trim() ?? "";
  const sourceConfigId = input.sourceConfigId?.trim() || null;

  if (!customerName || customerName.length < 2) {
    throw new ServiceError("VALIDATION_ERROR", "Vui lòng nhập họ tên người nhận.", 400);
  }
  if (!isValidVnPhone(customerPhone)) {
    throw new ServiceError("VALIDATION_ERROR", "Số điện thoại không hợp lệ.", 400);
  }
  if (!shippingAddress || shippingAddress.length < 5) {
    throw new ServiceError(
      "VALIDATION_ERROR",
      "Vui lòng nhập địa chỉ giao hàng chi tiết.",
      400,
    );
  }

  return withTransaction(async (db) => {
    const now = new Date().toISOString();
    const customId = `cpo-${crypto.randomUUID().slice(0, 8)}`;
    const requestCode = generateCustomRequestCode();

    let validSourceId: string | null = null;
    if (sourceConfigId) {
      const src = await db.get<{ id: string }>(
        "SELECT id FROM custom_pad_orders WHERE id = ? AND is_public = 1 AND status != 'cancelled'",
        sourceConfigId,
      );
      if (src) {
        validSourceId = src.id;
      }
    }

    const cleanPhone = normalizePhone(customerPhone);
    const publicBuyerName = formatPublicBuyerLabel(customerName, shippingAddress);

    await db.run(
      `INSERT INTO custom_pad_orders (
        id, request_code, user_id, buyer_name, customer_name, customer_phone,
        shipping_address, width_cm, height_cm, size_code, size_label,
        image_data, quoted_price_vnd, status, note, source_config_id,
        copies_count, is_public, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, 'new', ?, ?, 0, 1, ?, ?)`,
      customId,
      requestCode,
      input.userId ?? null,
      publicBuyerName,
      customerName,
      cleanPhone,
      shippingAddress,
      dims.widthCm,
      dims.heightCm,
      dims.sizeCode,
      dims.sizeLabel,
      cleanImage,
      note,
      validSourceId,
      now,
      now,
    );

    if (validSourceId) {
      await db.run(
        "UPDATE custom_pad_orders SET copies_count = copies_count + 1, updated_at = ? WHERE id = ?",
        now,
        validSourceId,
      );
    }

    if (input.userId) {
      await saveAddressIfNotExistsInTx(db, {
        userId: input.userId,
        recipientName: customerName,
        phone: cleanPhone,
        shippingAddress,
        now,
      });
    }

    const customOrder: CustomPadConfigItem = {
      id: customId,
      requestCode,
      buyerName: publicBuyerName,
      widthCm: dims.widthCm,
      heightCm: dims.heightCm,
      sizeCode: dims.sizeCode,
      sizeLabel: dims.sizeLabel,
      imageData: cleanImage,
      quotedPriceVnd: null,
      status: "new",
      sourceConfigId: validSourceId,
      copiesCount: 0,
      isPublic: true,
      createdAt: now,
    };

    return { customOrder };
  });
}

export async function listAdminCustomPadOrders(
  adminToken: string,
): Promise<AdminCustomPadOrderItem[]> {
  await verifyAdminSession(adminToken);
  const db = await getDb();
  const rows = await db.all<CustomPadRow>(
    "SELECT * FROM custom_pad_orders ORDER BY created_at DESC LIMIT 100",
  );
  return rows.map(mapAdminCustomPad);
}

export async function updateAdminCustomPadOrder(
  adminToken: string,
  input: {
    customPadId: string;
    status?: CustomPadOrderStatus;
    quotedPriceVnd?: number | null;
    isPublic?: boolean;
  },
): Promise<AdminCustomPadOrderItem> {
  await verifyAdminSession(adminToken);
  const id = input.customPadId?.trim();
  if (!id) {
    throw new ServiceError("VALIDATION_ERROR", "Thiếu mã đơn pad custom.", 400);
  }

  const db = await getDb();
  const existing = await db.get<CustomPadRow>(
    "SELECT * FROM custom_pad_orders WHERE id = ?",
    id,
  );
  if (!existing) {
    throw new ServiceError("NOT_FOUND", "Không tìm thấy đơn pad custom.", 404);
  }

  const nextStatus =
    input.status && VALID_CUSTOM_STATUSES.includes(input.status)
      ? input.status
      : existing.status;

  let nextPrice = existing.quoted_price_vnd;
  if (input.quotedPriceVnd !== undefined) {
    if (input.quotedPriceVnd === null) {
      nextPrice = null;
    } else {
      const p = Math.round(Number(input.quotedPriceVnd));
      if (!Number.isFinite(p) || p < 0) {
        throw new ServiceError("VALIDATION_ERROR", "Giá báo không hợp lệ.", 400);
      }
      nextPrice = p;
    }
  }

  const nextPublic =
    input.isPublic !== undefined ? (input.isPublic ? 1 : 0) : existing.is_public;
  const now = new Date().toISOString();

  await db.run(
    `UPDATE custom_pad_orders
     SET status = ?, quoted_price_vnd = ?, is_public = ?, updated_at = ?
     WHERE id = ?`,
    nextStatus,
    nextPrice,
    nextPublic,
    now,
    id,
  );

  const updated = await db.get<CustomPadRow>(
    "SELECT * FROM custom_pad_orders WHERE id = ?",
    id,
  );
  if (!updated) {
    throw new ServiceError("NOT_FOUND", "Không tìm thấy đơn pad custom.", 404);
  }
  return mapAdminCustomPad(updated);
}
