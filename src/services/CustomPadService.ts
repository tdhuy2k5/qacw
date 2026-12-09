import crypto from "node:crypto";
import { getDb, withTransaction } from "@/db/database";
import { getCustomPadSizeOption } from "@/lib/custom-pad-sizes";
import { ServiceError } from "@/lib/errors";
import { isValidVnPhone, maskPhone, normalizePhone } from "@/lib/format";
import { saveAddressIfNotExistsInTx, verifyAdminSession } from "@/services/AuthService";
import { redeemVoucherInTx } from "@/services/VoucherService";
import type {
  CreateCustomPadOrderInput,
  CustomPadConfigItem,
  CustomPadSizeCode,
  OrderStatus,
  OrderSummary,
  PaymentMethod,
  PaymentStatus,
} from "@/types/domain";

const MAX_IMAGE_DATA_LENGTH = 900_000; // ~650KB base64 image limit
const DATA_IMAGE_RE = /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/i;
const SAFE_LOCAL_IMAGE_RE = /^\/images\/products\/[a-z0-9._-]+\.(jpg|jpeg|png|webp)$/i;

interface CustomPadRow {
  id: string;
  order_id: string | null;
  order_code: string | null;
  buyer_name: string;
  size_code: CustomPadSizeCode;
  size_label: string;
  price_vnd: number;
  quantity: number;
  image_data: string;
  source_config_id: string | null;
  copies_count: number;
  is_public: number;
  created_at: string;
}

function mapCustomPadRow(row: CustomPadRow): CustomPadConfigItem {
  return {
    id: row.id,
    orderCode: row.order_code,
    buyerName: row.buyer_name,
    sizeCode: row.size_code,
    sizeLabel: row.size_label,
    priceVnd: row.price_vnd,
    quantity: row.quantity,
    imageData: row.image_data,
    sourceConfigId: row.source_config_id,
    copiesCount: row.copies_count,
    isPublic: row.is_public === 1,
    createdAt: row.created_at,
  };
}

function generateCustomOrderCode(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `QACW-${y}${m}${d}-${rand}`;
}

function validateAndSanitizeImage(raw: string): string {
  const trimmed = raw?.trim() ?? "";
  if (!trimmed) {
    throw new ServiceError(
      "VALIDATION_ERROR",
      "Vui lòng tải lên hình ảnh pad chuột hoặc chọn từ mẫu cộng đồng.",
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
  totalOrdersCount: number;
  totalCopiesCount: number;
}> {
  const db = await getDb();
  const clauses: string[] = ["is_public = 1"];
  const args: Array<string | number> = [];

  const sizeCode = params?.sizeCode?.trim();
  if (sizeCode && sizeCode !== "all") {
    const valid = getCustomPadSizeOption(sizeCode);
    if (valid) {
      clauses.push("size_code = ?");
      args.push(valid.code);
    }
  }

  const orderBy =
    params?.sort === "popular"
      ? "copies_count DESC, created_at DESC"
      : "created_at DESC";
  const limit = Math.min(Math.max(Number(params?.limit || 36), 1), 60);

  const [rows, statsRow] = await Promise.all([
    db.all<CustomPadRow>(
      `SELECT * FROM custom_pad_orders WHERE ${clauses.join(" AND ")} ORDER BY ${orderBy} LIMIT ?`,
      ...args,
      limit,
    ),
    db.get<{ totalCnt: number; totalCopies: number | null }>(
      `SELECT COUNT(*) AS totalCnt, COALESCE(SUM(copies_count), 0) AS totalCopies
       FROM custom_pad_orders WHERE is_public = 1`,
    ),
  ]);

  return {
    items: rows.map(mapCustomPadRow),
    totalOrdersCount: statsRow?.totalCnt ?? 0,
    totalCopiesCount: statsRow?.totalCopies ?? 0,
  };
}

export async function createCustomPadOrder(
  input: CreateCustomPadOrderInput,
): Promise<{
  order: OrderSummary;
  customConfig: CustomPadConfigItem;
}> {
  const sizeOption = getCustomPadSizeOption(input.sizeCode);
  if (!sizeOption) {
    throw new ServiceError(
      "VALIDATION_ERROR",
      "Vui lòng chọn kích thước pad chuột hợp lệ (26x21, 45x40, 80x30 hoặc 90x40).",
      400,
    );
  }

  const cleanImage = validateAndSanitizeImage(input.imageData);
  const customerName = input.customerName?.trim() ?? "";
  const customerPhone = input.customerPhone?.trim() ?? "";
  const shippingAddress = input.shippingAddress?.trim() ?? "";
  const paymentMethod: PaymentMethod =
    input.paymentMethod === "BANK_TRANSFER" ? "BANK_TRANSFER" : "COD";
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
    const orderId = `ord-${crypto.randomUUID().slice(0, 8)}`;
    const orderCode = generateCustomOrderCode();
    const customId = `cpo-${crypto.randomUUID().slice(0, 8)}`;

    let validSourceId: string | null = null;
    if (sourceConfigId) {
      const src = await db.get<{ id: string }>(
        "SELECT id FROM custom_pad_orders WHERE id = ? AND is_public = 1",
        sourceConfigId,
      );
      if (src) {
        validSourceId = src.id;
      }
    }

    const subtotalVnd = sizeOption.priceVnd;
    let discountVnd = 0;
    let appliedVoucherCode: string | null = null;

    if (input.voucherCode?.trim()) {
      const redeemed = await redeemVoucherInTx(db, {
        code: input.voucherCode,
        subtotalVnd,
        userId: input.userId ?? null,
        orderCode,
      });
      discountVnd = redeemed.discountVnd;
      appliedVoucherCode = redeemed.voucher.code;
    }

    const totalVnd = Math.max(0, subtotalVnd - discountVnd);
    const itemsSummary = `Pad Custom ${sizeOption.label} (In theo ảnh riêng) x1`;
    const customTag = validSourceId
      ? `[Pad Custom ${sizeOption.code} · Chọn giống mẫu ${validSourceId}]`
      : `[Pad Custom ${sizeOption.code} · Ảnh tự tải lên]`;
    const voucherTag = appliedVoucherCode
      ? `[Voucher ${appliedVoucherCode}: giảm ${discountVnd.toLocaleString("vi-VN")} ₫]`
      : "";
    const finalNote = [customTag, note, voucherTag].filter(Boolean).join(" · ");

    const cleanPhone = normalizePhone(customerPhone);
    const paymentStatus: PaymentStatus = "unpaid";
    const orderStatus: OrderStatus = "new";

    await db.run(
      `INSERT INTO orders (
        id, order_code, user_id, channel, customer_name, customer_phone, shipping_address,
        items_summary, discount_vnd, voucher_code, total_vnd, payment_method, payment_status,
        order_status, note, created_at, updated_at
      ) VALUES (?, ?, ?, 'Web', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      orderId,
      orderCode,
      input.userId ?? null,
      customerName,
      cleanPhone,
      shippingAddress,
      itemsSummary,
      discountVnd,
      appliedVoucherCode,
      totalVnd,
      paymentMethod,
      paymentStatus,
      orderStatus,
      finalNote,
      now,
      now,
    );

    const publicBuyerName = formatPublicBuyerLabel(customerName, shippingAddress);

    await db.run(
      `INSERT INTO custom_pad_orders (
        id, order_id, order_code, buyer_name, size_code, size_label,
        price_vnd, quantity, image_data, source_config_id, copies_count,
        is_public, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?, 0, 1, ?)`,
      customId,
      orderId,
      orderCode,
      publicBuyerName,
      sizeOption.code,
      sizeOption.label,
      sizeOption.priceVnd,
      cleanImage,
      validSourceId,
      now,
    );

    if (validSourceId) {
      await db.run(
        "UPDATE custom_pad_orders SET copies_count = copies_count + 1 WHERE id = ?",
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

    const customConfig: CustomPadConfigItem = {
      id: customId,
      orderCode,
      buyerName: publicBuyerName,
      sizeCode: sizeOption.code,
      sizeLabel: sizeOption.label,
      priceVnd: sizeOption.priceVnd,
      quantity: 1,
      imageData: cleanImage,
      sourceConfigId: validSourceId,
      copiesCount: 0,
      isPublic: true,
      createdAt: now,
    };

    const order: OrderSummary = {
      id: orderId,
      orderCode,
      channel: "Web",
      customerName,
      customerPhoneMasked: maskPhone(cleanPhone),
      shippingAddress,
      itemsSummary,
      discountVnd,
      voucherCode: appliedVoucherCode,
      totalVnd,
      paymentMethod,
      paymentStatus,
      orderStatus,
      note: finalNote,
      createdAt: now,
      updatedAt: now,
      customPadPreview: {
        id: customId,
        sizeCode: sizeOption.code,
        sizeLabel: sizeOption.label,
        imageData: cleanImage,
        isPublic: true,
      },
    };

    return { order, customConfig };
  });
}

export async function updateCustomPadVisibility(
  adminToken: string,
  customPadId: string,
  isPublic: boolean,
): Promise<{ id: string; isPublic: boolean }> {
  await verifyAdminSession(adminToken);
  if (!customPadId?.trim()) {
    throw new ServiceError("VALIDATION_ERROR", "Thiếu mã cấu hình pad custom.", 400);
  }

  const db = await getDb();
  const res = await db.run(
    "UPDATE custom_pad_orders SET is_public = ? WHERE id = ?",
    isPublic ? 1 : 0,
    customPadId.trim(),
  );
  if (res.changes === 0) {
    throw new ServiceError("NOT_FOUND", "Không tìm thấy cấu hình pad custom.", 404);
  }
  return { id: customPadId.trim(), isPublic };
}
