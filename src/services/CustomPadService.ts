import crypto from "node:crypto";
import { type AppDb, getDb, withTransaction } from "@/db/database";
import {
  buildSizeOptionsFromCategoryPrices,
  calculateCustomPadPriceFromTiers,
  categoryToDimensions,
  MAX_PAD_HEIGHT_CM,
  MAX_PAD_WIDTH_CM,
  MIN_PAD_HEIGHT_CM,
  MIN_PAD_WIDTH_CM,
  parseSizeCodeDimensions,
} from "@/lib/custom-pad-sizes";
import { ServiceError } from "@/lib/errors";
import { isValidVnPhone, maskPhone, normalizePhone } from "@/lib/format";
import { saveAddressIfNotExistsInTx, verifyAdminSession } from "@/services/AuthService";
import { redeemVoucherInTx } from "@/services/VoucherService";
import type {
  CreateCustomPadOrderInput,
  CustomPadConfigItem,
  CustomPadSizeOption,
  OrderChannel,
  OrderStatus,
  OrderSummary,
  PaymentMethod,
  PaymentStatus,
  ProductCategory,
} from "@/types/domain";

const MAX_IMAGE_DATA_LENGTH = 900_000; // ~650KB base64 image limit
const DATA_IMAGE_RE = /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/i;
const SAFE_LOCAL_IMAGE_RE = /^\/images\/products\/[a-z0-9._-]+\.(jpg|jpeg|png|webp)$/i;

interface CustomPadDbRow {
  id: string;
  order_id: string | null;
  order_code: string | null;
  buyer_name: string;
  size_code: string;
  size_label: string;
  price_vnd: number;
  quantity: number;
  image_data: string;
  source_config_id: string | null;
  copies_count: number;
  is_public: number;
  created_at: string;
  channel: OrderChannel | null;
  order_status: OrderStatus | null;
}

interface CatalogOrderItemRow {
  order_item_id: string;
  order_id: string;
  order_code: string;
  customer_name: string;
  channel: OrderChannel;
  order_status: OrderStatus;
  created_at: string;
  product_id: string;
  product_name: string;
  unit_price_vnd: number;
  quantity: number;
  category: ProductCategory;
  primary_image: string;
}

async function getCategoryPriceMap(db: AppDb): Promise<Map<string, number>> {
  const rows = await db.all<{ category: string; minPrice: number }>(
    `SELECT category, MIN(price_vnd) AS minPrice
     FROM products
     WHERE is_active = 1
     GROUP BY category`,
  );
  const map = new Map<string, number>();
  for (const r of rows) {
    map.set(r.category, Number(r.minPrice));
  }
  return map;
}

export async function getCustomPadSizeOptions(
  dbArg?: AppDb,
): Promise<CustomPadSizeOption[]> {
  const db = dbArg ?? (await getDb());
  const priceMap = await getCategoryPriceMap(db);
  return buildSizeOptionsFromCategoryPrices(priceMap);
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

export async function listPublicPlacedOrdersAndSizes(params?: {
  sizeCode?: string;
  sort?: "recent" | "popular";
  limit?: number;
}): Promise<{
  sizeOptions: CustomPadSizeOption[];
  items: CustomPadConfigItem[];
  totalOrdersCount: number;
  totalCustomOrdersCount: number;
  totalCopiesCount: number;
}> {
  const db = await getDb();

  const [sizeOptions, customRows, catalogRows, totalOrderRow] = await Promise.all([
    getCustomPadSizeOptions(db),
    db.all<CustomPadDbRow>(
      `SELECT c.id, c.order_id, c.order_code, c.buyer_name, c.size_code, c.size_label,
              c.price_vnd, c.quantity, c.image_data, c.source_config_id, c.copies_count,
              c.is_public, c.created_at, o.channel, o.order_status
       FROM custom_pad_orders c
       LEFT JOIN orders o ON o.id = c.order_id
       WHERE c.is_public = 1
         AND (o.id IS NULL OR o.order_status != 'cancelled')
       ORDER BY c.created_at DESC`,
    ),
    db.all<CatalogOrderItemRow>(
      `SELECT oi.id AS order_item_id, o.id AS order_id, o.order_code, o.customer_name,
              o.channel, o.order_status, o.created_at, oi.product_id, oi.product_name,
              oi.unit_price_vnd, oi.quantity, p.category, p.primary_image
       FROM order_items oi
       JOIN orders o ON o.id = oi.order_id
       JOIN products p ON p.id = oi.product_id
       WHERE o.order_status != 'cancelled'
       ORDER BY o.created_at DESC`,
    ),
    db.get<{ cnt: number }>(
      "SELECT COUNT(*) AS cnt FROM orders WHERE order_status != 'cancelled'",
    ),
  ]);

  const productOrderCount = new Map<string, number>();
  for (const row of catalogRows) {
    productOrderCount.set(
      row.product_id,
      (productOrderCount.get(row.product_id) ?? 0) + Math.max(1, Number(row.quantity)),
    );
  }

  const customMapped: CustomPadConfigItem[] = customRows.map((c) => {
    const dims = parseSizeCodeDimensions(c.size_code) ?? { widthCm: 80, heightCm: 30 };
    return {
      id: c.id,
      sourceType: "custom",
      orderCode: c.order_code,
      buyerName: c.buyer_name,
      productName: `Pad Custom ${c.size_label}`,
      sizeCode: c.size_code,
      widthCm: dims.widthCm,
      heightCm: dims.heightCm,
      sizeLabel: c.size_label,
      priceVnd: c.price_vnd,
      quantity: c.quantity,
      imageData: c.image_data,
      channel: c.channel ?? "Web",
      orderStatus: c.order_status ?? "new",
      sourceConfigId: c.source_config_id,
      copiesCount: c.copies_count,
      sameConfigCount: 1 + c.copies_count,
      isPublic: true,
      createdAt: c.created_at,
    };
  });

  const catalogMapped: CustomPadConfigItem[] = catalogRows.map((row) => {
    const dims = categoryToDimensions(row.category);
    return {
      id: `oi-${row.order_item_id}`,
      sourceType: "catalog_order",
      orderCode: row.order_code,
      buyerName: row.customer_name,
      productName: row.product_name,
      sizeCode: dims.code,
      widthCm: dims.widthCm,
      heightCm: dims.heightCm,
      sizeLabel: dims.label,
      priceVnd: row.unit_price_vnd,
      quantity: row.quantity,
      imageData: row.primary_image,
      channel: row.channel,
      orderStatus: row.order_status,
      sourceConfigId: null,
      copiesCount: 0,
      sameConfigCount: productOrderCount.get(row.product_id) ?? 1,
      isPublic: true,
      createdAt: row.created_at,
    };
  });

  let combined = [...customMapped, ...catalogMapped];

  const filterSize = params?.sizeCode?.trim();
  if (filterSize && filterSize !== "all") {
    if (filterSize === "custom_other") {
      const stdCodes = new Set(sizeOptions.map((s) => s.code));
      combined = combined.filter((item) => !stdCodes.has(item.sizeCode));
    } else {
      combined = combined.filter((item) => item.sizeCode === filterSize);
    }
  }

  if (params?.sort === "popular") {
    combined.sort(
      (a, b) =>
        b.sameConfigCount - a.sameConfigCount ||
        b.copiesCount - a.copiesCount ||
        b.createdAt.localeCompare(a.createdAt),
    );
  } else {
    combined.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  const limit = Math.min(Math.max(Number(params?.limit || 40), 1), 80);
  const totalCopiesCount = customRows.reduce(
    (sum, r) => sum + Number(r.copies_count ?? 0),
    0,
  );

  return {
    sizeOptions,
    items: combined.slice(0, limit),
    totalOrdersCount: Number(totalOrderRow?.cnt ?? 0),
    totalCustomOrdersCount: customRows.length,
    totalCopiesCount,
  };
}

export async function createCustomPadOrder(
  input: CreateCustomPadOrderInput,
): Promise<{
  order: OrderSummary;
  customConfig: CustomPadConfigItem;
}> {
  const dims = resolveDimensionsInput(input);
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
    const sizeOptions = await getCustomPadSizeOptions(db);
    if (sizeOptions.length === 0) {
      throw new ServiceError(
        "PRODUCT_NOT_FOUND",
        "Chưa có dữ liệu giá sản phẩm trong cửa hàng.",
        404,
      );
    }

    const computedPriceVnd = calculateCustomPadPriceFromTiers(
      dims.widthCm,
      dims.heightCm,
      sizeOptions,
    );

    const now = new Date().toISOString();
    const orderId = `ord-${crypto.randomUUID().slice(0, 8)}`;
    const orderCode = generateCustomOrderCode();
    const customId = `cpo-${crypto.randomUUID().slice(0, 8)}`;

    let validSourceId: string | null = null;
    if (sourceConfigId && !sourceConfigId.startsWith("oi-")) {
      const src = await db.get<{ id: string }>(
        "SELECT id FROM custom_pad_orders WHERE id = ? AND is_public = 1",
        sourceConfigId,
      );
      if (src) {
        validSourceId = src.id;
      }
    }

    const subtotalVnd = computedPriceVnd;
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
    const itemsSummary = `Pad Custom ${dims.sizeLabel} (In theo ảnh riêng) x1`;
    const customTag = validSourceId
      ? `[Pad Custom ${dims.sizeCode} · Chọn giống mẫu ${validSourceId}]`
      : `[Pad Custom ${dims.sizeCode} · Ảnh đặt in riêng]`;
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
      dims.sizeCode,
      dims.sizeLabel,
      computedPriceVnd,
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
      sourceType: "custom",
      orderCode,
      buyerName: publicBuyerName,
      productName: `Pad Custom ${dims.sizeLabel}`,
      sizeCode: dims.sizeCode,
      widthCm: dims.widthCm,
      heightCm: dims.heightCm,
      sizeLabel: dims.sizeLabel,
      priceVnd: computedPriceVnd,
      quantity: 1,
      imageData: cleanImage,
      channel: "Web",
      orderStatus: "new",
      sourceConfigId: validSourceId,
      copiesCount: 0,
      sameConfigCount: 1,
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
        sizeCode: dims.sizeCode,
        sizeLabel: dims.sizeLabel,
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
