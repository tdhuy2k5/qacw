import crypto from "node:crypto";
import { getDb, withTransaction } from "@/db/database";
import { ServiceError } from "@/lib/errors";
import { maskPhone } from "@/lib/format";
import { hashPassword } from "@/lib/password";
import { verifyAdminSession } from "@/services/AuthService";
import { cancelOrderSideEffectsInTx } from "@/services/OrderService";
import {
  getRagIndexStatus,
  removeProductEmbedding,
  syncProductEmbedding,
} from "@/services/EmbeddingService";
import type {
  AdminKpis,
  AdminUserItem,
  McpConsoleStatus,
  McpLogItem,
  OrderChannel,
  OrderStatus,
  OrderSummary,
  PaginatedOrders,
  PaymentMethod,
  PaymentStatus,
  ProductCategory,
  ProductSummary,
  UpsertProductInput,
  UserRole,
} from "@/types/domain";

export const MCP_TOOLS_CATALOG = [
  {
    name: "list_products",
    description:
      "Tìm kiếm và lọc danh sách Pad chuột NULLH2O và các phiên bản Deskmat / Gaming.",
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string", description: "Từ khóa tìm kiếm tên hoặc mô tả" },
        category: {
          type: "string",
          enum: ["Pad Mini"],
        },
        videoOnly: { type: "boolean" },
      },
    },
  },
  {
    name: "get_product",
    description: "Lấy thông tin chi tiết, bảng quy chuẩn dược tính và FAQ của sản phẩm theo slug.",
    inputSchema: {
      type: "object",
      required: ["slug"],
      properties: {
        slug: { type: "string" },
      },
    },
  },
  {
    name: "create_order",
    description: "Tạo đơn hàng mới kênh AI MCP cho khách hàng và trừ tồn kho tự động.",
    inputSchema: {
      type: "object",
      required: ["customerName", "customerPhone", "shippingAddress", "items"],
      properties: {
        customerName: { type: "string" },
        customerPhone: { type: "string" },
        shippingAddress: { type: "string" },
        paymentMethod: { type: "string", enum: ["COD", "BANK_TRANSFER"] },
        voucherCode: {
          type: "string",
          description: "Mã voucher giảm giá sản phẩm (tùy chọn, mỗi voucher chỉ dùng 1 lần)",
        },
        note: { type: "string" },
        items: {
          type: "array",
          items: {
            type: "object",
            required: ["productId", "quantity"],
            properties: {
              productId: { type: "string" },
              quantity: { type: "number" },
            },
          },
        },
      },
    },
  },
  {
    name: "lookup_order",
    description: "Tra cứu trạng thái đơn hàng theo mã đơn QACW-... và số điện thoại khách.",
    inputSchema: {
      type: "object",
      required: ["orderCode", "phone"],
      properties: {
        orderCode: { type: "string" },
        phone: { type: "string" },
      },
    },
  },
  {
    name: "get_wallet_balance",
    description: "Xem số dư Ví Credit NULLH2O và lịch sử giao dịch.",
    inputSchema: {
      type: "object",
      properties: {
        userId: { type: "string" },
      },
    },
  },
  {
    name: "topup_wallet",
    description: "Nạp thêm Credit (VND) vào Ví Credit NULLH2O của khách hàng.",
    inputSchema: {
      type: "object",
      required: ["amountVnd"],
      properties: {
        userId: { type: "string" },
        amountVnd: { type: "number" },
        note: { type: "string" },
      },
    },
  },
  {
    name: "prepare_order_draft",
    description:
      "Tạo bản nháp đơn hàng (KHÔNG trừ tiền/kho) để hiển thị thẻ xác nhận cho khách bấm nút trước khi chốt đơn thật.",
    inputSchema: {
      type: "object",
      properties: {
        items: {
          type: "array",
          description: "Danh sách sản phẩm ({ productId, quantity })",
          items: {
            type: "object",
            required: ["productId", "quantity"],
            properties: {
              productId: { type: "string" },
              quantity: { type: "number" },
            },
          },
        },
        productId: {
          type: "string",
          description: "ID hoặc slug sản phẩm (dùng khi đặt 1 sản phẩm)",
        },
        quantity: { type: "number", description: "Số lượng (mặc định 1)" },
        paymentMethod: {
          type: "string",
          enum: ["COD", "BANK_TRANSFER", "CREDIT_WALLET"],
          description: "Phương thức thanh toán khách muốn dùng",
        },
        voucherCode: { type: "string", description: "Mã voucher (tùy chọn)" },
        customerName: { type: "string" },
        customerPhone: { type: "string" },
        shippingAddress: { type: "string" },
        note: { type: "string" },
      },
    },
  },
  {
    name: "place_order_with_credits",
    description:
      "Đặt hàng trực tiếp tại shop NULLH2O và thanh toán bằng Ví Credit theo đúng giá niêm yết của sản phẩm (hỗ trợ áp dụng voucher 1 lần).",
    inputSchema: {
      type: "object",
      properties: {
        items: {
          type: "array",
          description: "Danh sách sản phẩm cần đặt ({ productId, quantity })",
          items: {
            type: "object",
            required: ["productId", "quantity"],
            properties: {
              productId: { type: "string" },
              quantity: { type: "number" },
            },
          },
        },
        productId: {
          type: "string",
          description: "ID hoặc slug sản phẩm (dùng khi đặt nhanh 1 sản phẩm)",
        },
        quantity: {
          type: "number",
          description: "Số lượng sản phẩm (mặc định 1)",
        },
        voucherCode: {
          type: "string",
          description: "Mã voucher giảm giá sản phẩm (tùy chọn, mỗi voucher chỉ dùng 1 lần)",
        },
        note: { type: "string", description: "Ghi chú đơn hàng (tùy chọn)" },
      },
    },
  },
  {
    name: "validate_voucher",
    description:
      "Kiểm tra điều kiện áp dụng và tính số tiền giảm giá dự kiến của mã voucher (mỗi voucher dùng 1 lần).",
    inputSchema: {
      type: "object",
      required: ["code"],
      properties: {
        code: { type: "string", description: "Mã voucher khách hàng cung cấp" },
        subtotalVnd: {
          type: "number",
          description: "Tạm tính giá sản phẩm trước giảm (VND). Nếu bỏ trống, có thể truyền productId để tự tra giá.",
        },
        productId: {
          type: "string",
          description: "ID hoặc slug sản phẩm của shop NULLH2O để tự tra giá nếu thiếu subtotalVnd",
        },
        quantity: {
          type: "number",
          description: "Số lượng sản phẩm (mặc định 1) khi tự tra giá theo productId",
        },
      },
    },
  },
];

interface OrderRow {
  id: string;
  order_code: string;
  user_id?: string | null;
  channel: OrderChannel;
  customer_name: string;
  customer_phone: string;
  shipping_address: string;
  items_summary: string;
  discount_vnd?: number;
  voucher_code?: string | null;
  total_vnd: number;
  payment_method: PaymentMethod;
  payment_status: PaymentStatus;
  order_status: OrderStatus;
  note: string;
  created_at: string;
  updated_at: string;
}

function mapOrderRow(row: OrderRow): OrderSummary {
  return {
    id: row.id,
    orderCode: row.order_code,
    channel: row.channel,
    customerName: row.customer_name,
    customerPhoneMasked: maskPhone(row.customer_phone),
    customerPhoneRaw: row.customer_phone,
    shippingAddress: row.shipping_address,
    itemsSummary: row.items_summary,
    discountVnd: row.discount_vnd ?? 0,
    voucherCode: row.voucher_code ?? null,
    totalVnd: row.total_vnd,
    paymentMethod: row.payment_method,
    paymentStatus: row.payment_status,
    orderStatus: row.order_status,
    note: row.note,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function getDashboardKpis(adminToken: string): Promise<AdminKpis> {
  await verifyAdminSession(adminToken);
  const db = await getDb();
  const row = await db.get<{
    totalOrders: number;
    webOrders: number | null;
    zaloOrders: number | null;
    aiOrders: number | null;
    totalRevenueVnd: number | null;
  }>(
    `SELECT
      COUNT(*) as totalOrders,
      SUM(CASE WHEN channel = 'Web' THEN 1 ELSE 0 END) as webOrders,
      SUM(CASE WHEN channel = 'Zalo' THEN 1 ELSE 0 END) as zaloOrders,
      SUM(CASE WHEN channel = 'AI MCP' THEN 1 ELSE 0 END) as aiOrders,
      COALESCE(SUM(CASE WHEN order_status != 'cancelled' THEN total_vnd ELSE 0 END), 0) as totalRevenueVnd
    FROM orders`,
  );

  return {
    totalOrders: row?.totalOrders ?? 0,
    webOrders: row?.webOrders ?? 0,
    zaloOrders: row?.zaloOrders ?? 0,
    aiOrders: row?.aiOrders ?? 0,
    totalRevenueVnd: row?.totalRevenueVnd ?? 0,
  };
}

export async function listAdminOrders(
  adminToken: string,
  params?: { query?: string; status?: string; page?: number; pageSize?: number },
): Promise<PaginatedOrders> {
  await verifyAdminSession(adminToken);
  const db = await getDb();

  const clauses: string[] = ["1=1"];
  const args: Array<string | number> = [];

  const status = params?.status?.trim();
  if (status && status !== "all") {
    clauses.push("order_status = ?");
    args.push(status);
  }

  const query = params?.query?.trim();
  if (query) {
    clauses.push(
      "(LOWER(order_code) LIKE ? OR LOWER(customer_name) LIKE ? OR customer_phone LIKE ?)",
    );
    const pattern = `%${query.toLowerCase()}%`;
    args.push(pattern, pattern, `%${query}%`);
  }

  const whereSql = clauses.join(" AND ");
  const totalRow = await db.get<{ cnt: number }>(
    `SELECT COUNT(*) as cnt FROM orders WHERE ${whereSql}`,
    ...args,
  );

  const pageSize = Math.min(Math.max(Number(params?.pageSize || 10), 1), 50);
  const total = totalRow?.cnt ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(Math.max(Number(params?.page || 1), 1), totalPages);
  const offset = (page - 1) * pageSize;

  const rows = await db.all<OrderRow>(
    `SELECT * FROM orders WHERE ${whereSql} ORDER BY created_at DESC LIMIT ? OFFSET ?`,
    ...args,
    pageSize,
    offset,
  );

  return {
    items: rows.map(mapOrderRow),
    total,
    page,
    pageSize,
    totalPages,
  };
}

export async function updateOrderStatus(
  adminToken: string,
  input: { orderId: string; orderStatus: OrderStatus; paymentStatus?: PaymentStatus },
): Promise<OrderSummary> {
  await verifyAdminSession(adminToken);

  const validOrderStatuses: OrderStatus[] = [
    "new",
    "confirmed",
    "shipping",
    "completed",
    "cancelled",
  ];
  const validPaymentStatuses: PaymentStatus[] = ["unpaid", "deposit_500k", "paid"];

  if (!input.orderId) {
    throw new ServiceError("VALIDATION_ERROR", "Thiếu mã đơn hàng cần cập nhật.", 400);
  }
  if (!validOrderStatuses.includes(input.orderStatus)) {
    throw new ServiceError("VALIDATION_ERROR", "Trạng thái đơn hàng không hợp lệ.", 400);
  }
  if (input.paymentStatus && !validPaymentStatuses.includes(input.paymentStatus)) {
    throw new ServiceError("VALIDATION_ERROR", "Trạng thái thanh toán không hợp lệ.", 400);
  }

  return withTransaction(async (db) => {
    const existing = await db.get<OrderRow>(
      "SELECT * FROM orders WHERE id = ? OR order_code = ?",
      input.orderId,
      input.orderId,
    );

    if (!existing) {
      throw new ServiceError("ORDER_NOT_FOUND", "Không tìm thấy đơn hàng.", 404);
    }
    if (existing.order_status === "cancelled" && input.orderStatus !== "cancelled") {
      throw new ServiceError(
        "INVALID_ORDER_STATUS",
        "Đơn hàng đã hủy (đã hoàn kho/Ví Credit) không thể chuyển ngược sang trạng thái khác.",
        409,
      );
    }

    let nextPayment = input.paymentStatus ?? existing.payment_status;
    let nextNote = existing.note;
    const now = new Date().toISOString();

    if (input.orderStatus === "cancelled" && existing.order_status !== "cancelled") {
      const sideEffects = await cancelOrderSideEffectsInTx(db, existing, {
        paymentStatusOverride: input.paymentStatus,
        now,
      });
      nextPayment = sideEffects.nextPaymentStatus;
      nextNote = sideEffects.nextNote;
    }

    await db.run(
      "UPDATE orders SET order_status = ?, payment_status = ?, note = ?, updated_at = ? WHERE id = ?",
      input.orderStatus,
      nextPayment,
      nextNote,
      now,
      existing.id,
    );

    const updated = await db.get<OrderRow>(
      "SELECT * FROM orders WHERE id = ?",
      existing.id,
    );
    if (!updated) {
      throw new ServiceError("ORDER_NOT_FOUND", "Không tìm thấy đơn hàng.", 404);
    }

    return mapOrderRow(updated);
  });
}

export async function exportOrdersCsv(
  adminToken: string,
  status?: string,
): Promise<string> {
  await verifyAdminSession(adminToken);
  const db = await getDb();

  const hasStatus = status && status !== "all";
  const rows = hasStatus
    ? await db.all<OrderRow>(
        "SELECT * FROM orders WHERE order_status = ? ORDER BY created_at DESC",
        status!,
      )
    : await db.all<OrderRow>("SELECT * FROM orders ORDER BY created_at DESC");

  const escapeCsv = (val: string | number): string => {
    const str = String(val ?? "");
    if (str.includes(",") || str.includes('"') || str.includes("\n")) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const headers = [
    "Mã đơn",
    "Kênh",
    "Khách hàng",
    "Số điện thoại",
    "Địa chỉ",
    "Sản phẩm",
    "Tổng tiền (VND)",
    "Phương thức",
    "Thanh toán",
    "Trạng thái",
    "Ngày tạo",
  ];

  const lines = [
    headers.map(escapeCsv).join(","),
    ...rows.map((r) =>
      [
        r.order_code,
        r.channel,
        r.customer_name,
        r.customer_phone,
        r.shipping_address,
        r.items_summary,
        r.total_vnd,
        r.payment_method,
        r.payment_status,
        r.order_status,
        r.created_at,
      ]
        .map(escapeCsv)
        .join(","),
    ),
  ];

  return `\uFEFF${lines.join("\n")}`;
}

export async function listAdminProducts(
  adminToken: string,
): Promise<ProductSummary[]> {
  await verifyAdminSession(adminToken);
  const db = await getDb();
  const rows = await db.all<{
    id: string;
    slug: string;
    name: string;
    latin_name: string;
    category: ProductCategory;
    price_vnd: number;
    original_price_vnd: number | null;
    weight_label: string;
    short_desc: string;
    primary_image: string;
    has_video: number;
    video_title: string | null;
    video_url: string | null;
    stock: number;
    is_active: number;
  }>(
    `SELECT id, slug, name, latin_name, category, price_vnd, original_price_vnd,
            weight_label, short_desc, primary_image, has_video, video_title,
            video_url, stock, is_active
     FROM products ORDER BY created_at ASC`,
  );

  return rows.map((row) => ({
    id: row.id,
    slug: row.slug,
    name: row.name,
    latinName: row.latin_name,
    category: row.category,
    priceVnd: row.price_vnd,
    originalPriceVnd: row.original_price_vnd,
    weightLabel: row.weight_label,
    shortDesc: row.short_desc,
    primaryImage: row.primary_image,
    hasVideo: row.has_video === 1,
    videoTitle: row.video_title,
    videoUrl: row.video_url,
    stock: row.stock,
    isActive: row.is_active === 1,
  }));
}

export async function upsertAdminProduct(
  adminToken: string,
  input: UpsertProductInput,
): Promise<{
  product: ProductSummary;
  ragSync: { synced: boolean; error?: string };
}> {
  await verifyAdminSession(adminToken);

  const name = input.name?.trim() ?? "";
  const slug = input.slug?.trim() ?? "";
  if (!name || !slug) {
    throw new ServiceError("VALIDATION_ERROR", "Tên sản phẩm và slug không được để trống.", 400);
  }
  const priceVnd = Math.round(Number(input.priceVnd));
  if (!Number.isFinite(priceVnd) || priceVnd < 0) {
    throw new ServiceError("VALIDATION_ERROR", "Giá sản phẩm không hợp lệ.", 400);
  }
  const stock = Math.max(0, Math.floor(Number(input.stock ?? 0)));
  const originalPriceVnd =
    input.originalPriceVnd && input.originalPriceVnd >= priceVnd
      ? Math.round(Number(input.originalPriceVnd))
      : null;

  const db = await getDb();
  const now = new Date().toISOString();
  const existing = input.id
    ? await db.get<{
        id: string;
        primary_image: string;
        gallery_json: string;
        video_title: string | null;
        video_url: string | null;
      }>(
        "SELECT id, primary_image, gallery_json, video_title, video_url FROM products WHERE id = ?",
        input.id,
      )
    : undefined;

  const sanitizeMediaInput = (raw: string | null | undefined, label: string): string | null => {
    const trimmed = raw?.trim() ?? "";
    if (!trimmed) return null;
    if (/^javascript:/i.test(trimmed)) {
      throw new ServiceError("VALIDATION_ERROR", `${label} không hợp lệ.`, 400);
    }
    return trimmed;
  };

  const nextVideoTitle =
    input.videoTitle !== undefined
      ? input.videoTitle?.trim() || null
      : (existing?.video_title ?? null);
  const nextVideoUrl =
    input.videoUrl !== undefined
      ? sanitizeMediaInput(input.videoUrl, "Đường dẫn video")
      : (existing?.video_url ?? null);
  const nextPrimaryImageInput = sanitizeMediaInput(input.primaryImage, "Đường dẫn ảnh");

  let targetId = existing?.id;

  if (existing) {
    const nextImage = nextPrimaryImageInput || existing.primary_image;
    let nextGalleryJson = existing.gallery_json;
    if (nextPrimaryImageInput && nextPrimaryImageInput !== existing.primary_image) {
      nextGalleryJson = JSON.stringify([nextImage]);
    }
    await db.run(
      `UPDATE products SET
        slug = ?, name = ?, latin_name = ?, category = ?, price_vnd = ?,
        original_price_vnd = ?, weight_label = ?, short_desc = ?,
        primary_image = ?, gallery_json = ?, stock = ?, has_video = ?,
        video_title = ?, video_url = ?, is_active = ?, updated_at = ?
       WHERE id = ?`,
      slug,
      name,
      input.latinName?.trim() || "NULLH2O",
      input.category,
      priceVnd,
      originalPriceVnd,
      input.weightLabel?.trim() || "26x21(cm)",
      input.shortDesc?.trim() || "",
      nextImage,
      nextGalleryJson,
      stock,
      input.hasVideo || Boolean(nextVideoUrl) ? 1 : 0,
      nextVideoTitle,
      nextVideoUrl,
      input.isActive ? 1 : 0,
      now,
      existing.id,
    );
  } else {
    targetId = `prod-${crypto.randomUUID().slice(0, 8)}`;
    const defaultImg =
      nextPrimaryImageInput || "/images/products/pad-meo-den.jpg";

    await db.run(
      `INSERT INTO products (
        id, slug, name, latin_name, category, price_vnd, original_price_vnd,
        weight_label, short_desc, primary_image, gallery_json, specs_json,
        details_json, faqs_json, related_slugs_json, has_video, video_title,
        video_url, stock, is_active, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '[]', '[]', '[]', '[]', ?, ?, ?, ?, ?, ?, ?)`,
      targetId,
      slug,
      name,
      input.latinName?.trim() || "NULLH2O",
      input.category,
      priceVnd,
      originalPriceVnd,
      input.weightLabel?.trim() || "26x21(cm)",
      input.shortDesc?.trim() || "",
      defaultImg,
      JSON.stringify([defaultImg]),
      input.hasVideo || Boolean(nextVideoUrl) ? 1 : 0,
      nextVideoTitle,
      nextVideoUrl,
      stock,
      input.isActive ? 1 : 0,
      now,
      now,
    );
  }

  // Auto-sync RAG embedding: report explicitly if Gemini embedding fails or key is missing
  let ragSync: { synced: boolean; error?: string } = { synced: true };
  try {
    await syncProductEmbedding(targetId!);
  } catch (err) {
    ragSync = {
      synced: false,
      error: err instanceof Error ? err.message : "Không thể đồng bộ RAG embedding.",
    };
  }

  const saved = (await listAdminProducts(adminToken)).find(
    (p) => p.id === targetId,
  );
  if (!saved) {
    throw new ServiceError("DB_ERROR", "Không thể đọc lại sản phẩm sau khi lưu.", 500);
  }
  return { product: saved, ragSync };
}

export async function deleteAdminProduct(
  adminToken: string,
  productId: string,
): Promise<{ mode: "hard_deleted" | "archived"; removedEmbeddingRows: number }> {
  await verifyAdminSession(adminToken, true);
  if (!productId) {
    throw new ServiceError("VALIDATION_ERROR", "Thiếu ID sản phẩm cần xóa.", 400);
  }

  const db = await getDb();
  const refRow = await db.get<{ cnt: number }>(
    "SELECT COUNT(*) as cnt FROM order_items WHERE product_id = ?",
    productId,
  );

  if ((refRow?.cnt ?? 0) > 0) {
    // Has historical orders: archive product & explicitly delete its embedding
    await db.run(
      "UPDATE products SET is_active = 0, updated_at = ? WHERE id = ?",
      new Date().toISOString(),
      productId,
    );
    const removed = await removeProductEmbedding(productId);
    return { mode: "archived", removedEmbeddingRows: removed };
  }

  // No historical orders: hard delete triggers ON DELETE CASCADE on product_embeddings
  const preCount = await db.get<{ cnt: number }>(
    "SELECT COUNT(*) as cnt FROM product_embeddings WHERE product_id = ?",
    productId,
  );
  const del = await db.run("DELETE FROM products WHERE id = ?", productId);
  if (del.changes === 0) {
    throw new ServiceError("PRODUCT_NOT_FOUND", "Không tìm thấy sản phẩm để xóa.", 404);
  }
  return { mode: "hard_deleted", removedEmbeddingRows: preCount?.cnt ?? 0 };
}

export async function listAdminUsers(
  adminToken: string,
): Promise<AdminUserItem[]> {
  await verifyAdminSession(adminToken, true);
  const db = await getDb();
  const rows = await db.all<{
    id: string;
    username: string;
    email: string;
    display_name: string;
    role: UserRole;
    phone: string;
    shipping_address: string;
    is_active: number;
    created_at: string;
    updated_at: string;
  }>(
    `SELECT id, username, email, display_name, role, phone, shipping_address, is_active, created_at, updated_at
     FROM users ORDER BY created_at ASC`,
  );

  return rows.map((u) => ({
    id: u.id,
    username: u.username,
    email: u.email ?? "",
    displayName: u.display_name,
    role: u.role,
    phone: u.phone ?? "",
    shippingAddress: u.shipping_address ?? "",
    isActive: u.is_active === 1,
    createdAt: u.created_at,
    updatedAt: u.updated_at,
  }));
}

export async function upsertAdminUser(
  adminToken: string,
  input: {
    id?: string;
    username: string;
    displayName: string;
    role: UserRole;
    password?: string;
    isActive: boolean;
  },
): Promise<AdminUserItem> {
  await verifyAdminSession(adminToken, true);

  const username = input.username?.trim().toLowerCase() ?? "";
  const displayName = input.displayName?.trim() ?? "";
  const role: UserRole =
    input.role === "ADMIN"
      ? "ADMIN"
      : input.role === "CUSTOMER"
        ? "CUSTOMER"
        : "STAFF";

  if (!username || !displayName) {
    throw new ServiceError(
      "VALIDATION_ERROR",
      "Tên đăng nhập và tên hiển thị không được trống.",
      400,
    );
  }

  const db = await getDb();
  const now = new Date().toISOString();

  if (input.id) {
    const existing = await db.get<{ id: string }>(
      "SELECT id FROM users WHERE id = ?",
      input.id,
    );
    if (!existing) {
      throw new ServiceError("USER_NOT_FOUND", "Không tìm thấy tài khoản.", 404);
    }

    if (input.password && input.password.trim().length >= 4) {
      await db.run(
        `UPDATE users SET username = ?, display_name = ?, role = ?, password_hash = ?, is_active = ?, updated_at = ?
         WHERE id = ?`,
        username,
        displayName,
        role,
        hashPassword(input.password.trim()),
        input.isActive ? 1 : 0,
        now,
        existing.id,
      );
    } else {
      await db.run(
        `UPDATE users SET username = ?, display_name = ?, role = ?, is_active = ?, updated_at = ?
         WHERE id = ?`,
        username,
        displayName,
        role,
        input.isActive ? 1 : 0,
        now,
        existing.id,
      );
    }

    const updated = (await listAdminUsers(adminToken)).find(
      (u) => u.id === existing.id,
    );
    if (!updated) throw new ServiceError("DB_ERROR", "Không thể đọc lại user.", 500);
    return updated;
  }

  if (!input.password || input.password.trim().length < 4) {
    throw new ServiceError(
      "VALIDATION_ERROR",
      "Mật khẩu tài khoản mới phải tối thiểu 4 ký tự.",
      400,
    );
  }

  const dup = await db.get<{ id: string }>(
    "SELECT id FROM users WHERE LOWER(username) = ?",
    username,
  );
  if (dup) {
    throw new ServiceError("DUPLICATE_USER", "Tên đăng nhập đã tồn tại.", 409);
  }

  const newId = `usr-${crypto.randomUUID().slice(0, 8)}`;
  await db.run(
    `INSERT INTO users (id, username, password_hash, display_name, role, is_active, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    newId,
    username,
    hashPassword(input.password.trim()),
    displayName,
    role,
    input.isActive ? 1 : 0,
    now,
    now,
  );

  const created = (await listAdminUsers(adminToken)).find(
    (u) => u.id === newId,
  );
  if (!created) throw new ServiceError("DB_ERROR", "Không thể tạo user.", 500);
  return created;
}

export async function getMcpConsoleStatus(
  adminToken: string,
): Promise<McpConsoleStatus> {
  await verifyAdminSession(adminToken);
  const db = await getDb();
  const logs = await db.all<{
    id: string;
    tool_name: string;
    request_summary: string;
    response_status: "OK" | "ERROR";
    duration_ms: number;
    created_at: string;
  }>(
    `SELECT id, tool_name, request_summary, response_status, duration_ms, created_at
     FROM mcp_logs ORDER BY created_at DESC LIMIT 20`,
  );

  const recentLogs: McpLogItem[] = logs.map((l) => ({
    id: l.id,
    toolName: l.tool_name,
    requestSummary: l.request_summary,
    responseStatus: l.response_status,
    durationMs: l.duration_ms,
    createdAt: l.created_at,
  }));

  return {
    endpoint: "/api/mcp",
    protocol: "JSON-RPC 2.0 (Model Context Protocol)",
    tools: MCP_TOOLS_CATALOG,
    recentLogs,
    ragStatus: await getRagIndexStatus(),
  };
}
