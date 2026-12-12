import crypto from "node:crypto";
import { type AppDb, getDb, withTransaction } from "@/db/database";
import { ServiceError } from "@/lib/errors";
import { formatVnd, isValidVnPhone, maskPhone, normalizePhone } from "@/lib/format";
import { buildZaloConsultationUrl } from "@/lib/zalo";
import { saveAddressIfNotExistsInTx } from "@/services/AuthService";
import { previewVoucher, redeemVoucherInTx } from "@/services/VoucherService";
import type {
  AiOrderDraft,
  AiOrderDraftItem,
  CheckoutPaymentMethod,
  CreateOrderInput,
  OrderChannel,
  OrderPublicStatus,
  OrderStatus,
  OrderSummary,
  PaymentMethod,
  PaymentStatus,
} from "@/types/domain";

export { buildZaloConsultationUrl };

function generateOrderCode(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `QACW-${y}${m}${d}-${rand}`;
}

export async function createOrder(input: CreateOrderInput): Promise<OrderSummary> {
  const customerName = input.customerName?.trim() ?? "";
  const customerPhone = input.customerPhone?.trim() ?? "";
  const shippingAddress = input.shippingAddress?.trim() ?? "";
  const isCreditWallet = input.paymentMethod === "CREDIT_WALLET";
  const paymentMethod: PaymentMethod =
    isCreditWallet || input.paymentMethod === "BANK_TRANSFER"
      ? "BANK_TRANSFER"
      : "COD";
  const channel: OrderChannel =
    input.channel === "Zalo" || input.channel === "AI MCP" ? input.channel : "Web";
  const note = input.note?.trim() ?? "";
  const cleanUserId = input.userId?.trim() || undefined;

  if (isCreditWallet && !cleanUserId) {
    throw new ServiceError(
      "UNAUTHORIZED",
      "Vui lòng đăng nhập tài khoản để thanh toán bằng Ví Credit.",
      401,
    );
  }
  if (!customerName || customerName.length < 2) {
    throw new ServiceError("VALIDATION_ERROR", "Vui lòng nhập họ tên người nhận.", 400);
  }
  if (!isValidVnPhone(customerPhone)) {
    throw new ServiceError("VALIDATION_ERROR", "Số điện thoại không hợp lệ.", 400);
  }
  if (!shippingAddress || shippingAddress.length < 5) {
    throw new ServiceError("VALIDATION_ERROR", "Vui lòng nhập địa chỉ giao hàng chi tiết.", 400);
  }
  if (!Array.isArray(input.items) || input.items.length === 0) {
    throw new ServiceError("VALIDATION_ERROR", "Đơn hàng phải có ít nhất 1 sản phẩm.", 400);
  }

  return withTransaction(async (db) => {
    const now = new Date().toISOString();
    const resolvedItems: Array<{
      productId: string;
      productName: string;
      unitPriceVnd: number;
      quantity: number;
      subtotalVnd: number;
    }> = [];

    for (const reqItem of input.items) {
      const qty = Math.floor(Number(reqItem.quantity));
      if (!reqItem.productId || !Number.isFinite(qty) || qty <= 0) {
        throw new ServiceError("VALIDATION_ERROR", "Số lượng sản phẩm không hợp lệ.", 400);
      }

      const prod = await db.get<{
        id: string;
        name: string;
        price_vnd: number;
        stock: number;
        is_active: number;
      }>(
        "SELECT id, name, price_vnd, stock, is_active FROM products WHERE id = ? OR slug = ?",
        reqItem.productId,
        reqItem.productId,
      );

      if (!prod || prod.is_active !== 1) {
        throw new ServiceError(
          "PRODUCT_NOT_FOUND",
          `Không tìm thấy sản phẩm "${reqItem.productId}".`,
          404,
        );
      }
      if (prod.stock < qty) {
        throw new ServiceError(
          "OUT_OF_STOCK",
          `Sản phẩm "${prod.name}" chỉ còn ${prod.stock} trong kho.`,
          409,
        );
      }

      resolvedItems.push({
        productId: prod.id,
        productName: prod.name,
        unitPriceVnd: prod.price_vnd,
        quantity: qty,
        subtotalVnd: prod.price_vnd * qty,
      });
    }

    const subtotalVnd = resolvedItems.reduce((sum, i) => sum + i.subtotalVnd, 0);
    const itemsSummary = resolvedItems
      .map((i) => `${i.productName} x${i.quantity}`)
      .join(", ");
    const cleanPhone = normalizePhone(customerPhone);

    // Chống gửi trùng / bấm đúp trong vòng 2 giây
    const dupCutoffIso = new Date(Date.now() - 2000).toISOString();
    const recentDup = await db.get<{
      id: string;
      order_code: string;
      channel: OrderChannel;
      customer_name: string;
      customer_phone: string;
      shipping_address: string;
      items_summary: string;
      discount_vnd: number;
      voucher_code: string | null;
      total_vnd: number;
      payment_method: PaymentMethod;
      payment_status: PaymentStatus;
      order_status: OrderStatus;
      note: string;
      created_at: string;
      updated_at: string;
    }>(
      `SELECT * FROM orders
       WHERE customer_phone = ?
         AND items_summary = ?
         AND payment_method = ?
         AND order_status != 'cancelled'
         AND created_at >= ?
       ORDER BY created_at DESC
       LIMIT 1`,
      cleanPhone,
      itemsSummary,
      paymentMethod,
      dupCutoffIso,
    );

    if (recentDup) {
      let dupWalletBalance: number | undefined;
      if (isCreditWallet && cleanUserId) {
        const wRow = await db.get<{ balance_vnd: number }>(
          "SELECT balance_vnd FROM agent_wallets WHERE user_id = ?",
          cleanUserId,
        );
        dupWalletBalance = wRow?.balance_vnd ?? 0;
      }
      return {
        id: recentDup.id,
        orderCode: recentDup.order_code,
        channel: recentDup.channel,
        customerName: recentDup.customer_name,
        customerPhoneMasked: maskPhone(recentDup.customer_phone),
        shippingAddress: recentDup.shipping_address,
        itemsSummary: recentDup.items_summary,
        discountVnd: recentDup.discount_vnd ?? 0,
        voucherCode: recentDup.voucher_code ?? null,
        totalVnd: recentDup.total_vnd,
        paymentMethod: recentDup.payment_method,
        paymentStatus: recentDup.payment_status,
        orderStatus: recentDup.order_status,
        note: recentDup.note,
        createdAt: recentDup.created_at,
        updatedAt: recentDup.updated_at,
        ...(dupWalletBalance !== undefined ? { walletBalanceVnd: dupWalletBalance } : {}),
      };
    }

    for (const item of resolvedItems) {
      const updateRes = await db.run(
        "UPDATE products SET stock = stock - ?, updated_at = ? WHERE id = ? AND stock >= ?",
        item.quantity,
        now,
        item.productId,
        item.quantity,
      );
      if (updateRes.changes === 0) {
        throw new ServiceError(
          "OUT_OF_STOCK",
          `Sản phẩm "${item.productName}" vừa hết tồn kho.`,
          409,
        );
      }
    }
    const orderId = `ord-${crypto.randomUUID().slice(0, 8)}`;
    const orderCode = generateOrderCode();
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
    const voucherTag = appliedVoucherCode
      ? `[Voucher ${appliedVoucherCode}: giảm ${discountVnd.toLocaleString("vi-VN")} ₫]`
      : "";
    const walletTag = isCreditWallet ? "[Ví Credit NULLH2O]" : "";
    const finalNote = [walletTag, note, voucherTag].filter(Boolean).join(" · ");
    let paymentStatus: PaymentStatus = "unpaid";
    let orderStatus: OrderStatus = "new";
    let walletBalanceVnd: number | undefined;

    if (isCreditWallet && cleanUserId) {
      const walletRow = await db.get<{ balance_vnd: number }>(
        "SELECT balance_vnd FROM agent_wallets WHERE user_id = ?",
        cleanUserId,
      );
      const currentBalance = walletRow?.balance_vnd ?? 0;
      if (currentBalance < totalVnd) {
        throw new ServiceError(
          "INSUFFICIENT_CREDIT",
          `Số dư ví Credit (${formatVnd(currentBalance)}) không đủ để thanh toán ${formatVnd(totalVnd)}.`,
          409,
        );
      }

      const newBalance = currentBalance - totalVnd;
      if (walletRow) {
        await db.run(
          "UPDATE agent_wallets SET balance_vnd = ?, updated_at = ? WHERE user_id = ?",
          newBalance,
          now,
          cleanUserId,
        );
      } else {
        await db.run(
          "INSERT INTO agent_wallets (user_id, balance_vnd, updated_at) VALUES (?, ?, ?)",
          cleanUserId,
          newBalance,
          now,
        );
      }

      await db.run(
        `INSERT INTO agent_credit_transactions (
          id, user_id, amount_vnd, type, balance_after_vnd, reference_id, note, created_at
        ) VALUES (?, ?, ?, 'DEBIT', ?, ?, ?, ?)`,
        `txn-${crypto.randomUUID().slice(0, 8)}`,
        cleanUserId,
        -totalVnd,
        newBalance,
        orderId,
        `Thanh toán đơn ${orderCode} (${itemsSummary})`,
        now,
      );

      paymentStatus = "paid";
      orderStatus = "confirmed";
      walletBalanceVnd = newBalance;
    }

    await db.run(
      `INSERT INTO orders (
        id, order_code, user_id, channel, customer_name, customer_phone, shipping_address,
        items_summary, discount_vnd, voucher_code, total_vnd, payment_method, payment_status, order_status,
        note, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      orderId,
      orderCode,
      cleanUserId ?? null,
      channel,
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

    const insertItemSql = `INSERT INTO order_items (
      id, order_id, product_id, product_name, unit_price_vnd, quantity, subtotal_vnd
    ) VALUES (?, ?, ?, ?, ?, ?, ?)`;

    for (const item of resolvedItems) {
      await db.run(
        insertItemSql,
        `oi-${crypto.randomUUID().slice(0, 8)}`,
        orderId,
        item.productId,
        item.productName,
        item.unitPriceVnd,
        item.quantity,
        item.subtotalVnd,
      );
    }

    if (cleanUserId) {
      await saveAddressIfNotExistsInTx(db, {
        userId: cleanUserId,
        recipientName: customerName,
        phone: cleanPhone,
        shippingAddress,
        now,
      });
    }

    return {
      id: orderId,
      orderCode,
      channel,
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
      ...(walletBalanceVnd !== undefined ? { walletBalanceVnd } : {}),
    };
  });
}

export async function prepareOrderDraft(input: {
  userId?: string;
  items: Array<{ productId: string; quantity: number }>;
  paymentMethod?: CheckoutPaymentMethod;
  voucherCode?: string;
  customerName?: string;
  customerPhone?: string;
  shippingAddress?: string;
  note?: string;
}): Promise<AiOrderDraft> {
  if (!Array.isArray(input.items) || input.items.length === 0) {
    throw new ServiceError("VALIDATION_ERROR", "Vui lòng chọn ít nhất 1 sản phẩm.", 400);
  }

  const db = await getDb();
  const resolvedItems: AiOrderDraftItem[] = [];

  for (const reqItem of input.items) {
    const qty = Math.max(1, Math.floor(Number(reqItem.quantity) || 1));
    const key = String(reqItem.productId ?? "").trim();
    if (!key) {
      throw new ServiceError("VALIDATION_ERROR", "Thiếu mã sản phẩm.", 400);
    }

    const prod = await db.get<{
      id: string;
      slug: string;
      name: string;
      price_vnd: number;
      primary_image: string;
      stock: number;
      is_active: number;
    }>(
      "SELECT id, slug, name, price_vnd, primary_image, stock, is_active FROM products WHERE id = ? OR slug = ?",
      key,
      key,
    );

    if (!prod || prod.is_active !== 1) {
      throw new ServiceError("PRODUCT_NOT_FOUND", `Không tìm thấy sản phẩm "${key}".`, 404);
    }
    if (prod.stock < qty) {
      throw new ServiceError(
        "OUT_OF_STOCK",
        `Sản phẩm "${prod.name}" chỉ còn ${prod.stock} trong kho.`,
        409,
      );
    }

    resolvedItems.push({
      productId: prod.id,
      slug: prod.slug,
      name: prod.name,
      unitPriceVnd: prod.price_vnd,
      quantity: qty,
      subtotalVnd: prod.price_vnd * qty,
      primaryImage: prod.primary_image,
    });
  }

  const subtotalVnd = resolvedItems.reduce((sum, i) => sum + i.subtotalVnd, 0);
  let voucherCode: string | null = null;
  let discountVnd = 0;

  if (input.voucherCode?.trim()) {
    const preview = await previewVoucher(input.voucherCode, subtotalVnd);
    voucherCode = preview.voucher.code;
    discountVnd = preview.discountVnd;
  }

  const totalVnd = Math.max(0, subtotalVnd - discountVnd);
  const paymentMethod: CheckoutPaymentMethod =
    input.paymentMethod === "CREDIT_WALLET" || input.paymentMethod === "BANK_TRANSFER"
      ? input.paymentMethod
      : "COD";

  let customerName = (input.customerName ?? "").trim();
  let customerPhone = (input.customerPhone ?? "").trim();
  let shippingAddress = (input.shippingAddress ?? "").trim();
  let walletBalanceVnd: number | undefined;
  let walletSufficient: boolean | undefined;

  const cleanUid = input.userId?.trim();
  if (cleanUid) {
    const userRow = await db.get<{
      id: string;
      display_name: string;
      phone: string;
      shipping_address: string;
    }>("SELECT id, display_name, phone, shipping_address FROM users WHERE id = ?", cleanUid);

    if (userRow) {
      const defaultAddr = await db.get<{
        recipient_name: string;
        phone: string;
        full_address: string;
      }>(
        `SELECT recipient_name, phone, full_address
         FROM user_addresses
         WHERE user_id = ?
         ORDER BY is_default DESC, updated_at DESC, created_at DESC
         LIMIT 1`,
        userRow.id,
      );
      if (!customerName) {
        customerName = (defaultAddr?.recipient_name || userRow.display_name || "").trim();
      }
      if (!customerPhone) {
        customerPhone = (defaultAddr?.phone || userRow.phone || "").trim();
      }
      if (!shippingAddress) {
        shippingAddress = (defaultAddr?.full_address || userRow.shipping_address || "").trim();
      }
    }

    const walletRow = await db.get<{ balance_vnd: number }>(
      "SELECT balance_vnd FROM agent_wallets WHERE user_id = ?",
      cleanUid,
    );
    walletBalanceVnd = walletRow?.balance_vnd ?? 0;
    walletSufficient = walletBalanceVnd >= totalVnd;
  } else if (paymentMethod === "CREDIT_WALLET") {
    throw new ServiceError(
      "UNAUTHORIZED",
      "Vui lòng đăng nhập tài khoản để sử dụng Ví Credit.",
      401,
    );
  }

  const missingFields: string[] = [];
  if (!customerName || customerName.length < 2) missingFields.push("Họ tên người nhận");
  if (!isValidVnPhone(customerPhone)) missingFields.push("Số điện thoại hợp lệ");
  if (!shippingAddress || shippingAddress.length < 5) missingFields.push("Địa chỉ giao hàng");

  return {
    items: resolvedItems,
    subtotalVnd,
    voucherCode,
    discountVnd,
    totalVnd,
    paymentMethod,
    customerName,
    customerPhone,
    shippingAddress,
    note: (input.note ?? "").trim(),
    ...(walletBalanceVnd !== undefined ? { walletBalanceVnd, walletSufficient } : {}),
    missingFields,
  };
}

export async function createDirectWalletOrder(input: {
  userId?: string;
  items: Array<{ productId: string; quantity: number }>;
  voucherCode?: string;
  note?: string;
  channel?: OrderChannel;
}): Promise<OrderSummary> {
  const cleanUid = input.userId?.trim();
  if (!cleanUid) {
    throw new ServiceError(
      "UNAUTHORIZED",
      "Vui lòng đăng nhập tài khoản để thanh toán bằng Ví Credit.",
      401,
    );
  }

  const db = await getDb();
  const userRow = await db.get<{
    id: string;
    display_name: string;
    phone: string;
    shipping_address: string;
  }>("SELECT id, display_name, phone, shipping_address FROM users WHERE id = ?", cleanUid);

  if (!userRow) {
    throw new ServiceError(
      "UNAUTHORIZED",
      "Không tìm thấy tài khoản khách hàng. Vui lòng đăng nhập lại trước khi mua bằng Ví Credit.",
      401,
    );
  }

  const defaultAddr = await db.get<{
    recipient_name: string;
    phone: string;
    full_address: string;
  }>(
    `SELECT recipient_name, phone, full_address
     FROM user_addresses
     WHERE user_id = ?
     ORDER BY is_default DESC, updated_at DESC, created_at DESC
     LIMIT 1`,
    userRow.id,
  );

  const customerName =
    (defaultAddr?.recipient_name || userRow.display_name || "").trim() || "Khách hàng";
  const customerPhone = (defaultAddr?.phone || userRow.phone || "").trim();
  const shippingAddress = (
    defaultAddr?.full_address ||
    userRow.shipping_address ||
    ""
  ).trim();

  if (!customerPhone) {
    throw new ServiceError(
      "PROFILE_PHONE_REQUIRED",
      "Tài khoản chưa có Số điện thoại nhận hàng. Vui lòng cập nhật Số điện thoại và Địa chỉ trong Trang cá nhân (/tai-khoan) trước khi đặt mua bằng Ví Credit.",
      400,
    );
  }

  if (!shippingAddress) {
    throw new ServiceError(
      "PROFILE_ADDRESS_REQUIRED",
      "Tài khoản chưa có Địa chỉ nhận hàng. Vui lòng cập nhật Địa chỉ trong Trang cá nhân (/tai-khoan) trước khi đặt mua bằng Ví Credit.",
      400,
    );
  }

  return createOrder({
    customerName,
    customerPhone,
    shippingAddress,
    paymentMethod: "CREDIT_WALLET",
    items: input.items,
    channel: input.channel ?? "AI MCP",
    note: input.note?.trim() || "Đặt trực tiếp qua Trợ lý AI",
    userId: cleanUid,
    voucherCode: input.voucherCode,
  });
}

export async function lookupOrderPublic(
  orderCode: string,
  phone: string,
): Promise<OrderPublicStatus> {
  const cleanCode = orderCode.trim().toUpperCase();
  const cleanPhone = normalizePhone(phone);

  if (!cleanCode || cleanPhone.length < 4) {
    throw new ServiceError(
      "VALIDATION_ERROR",
      "Vui lòng nhập đầy đủ mã đơn và số điện thoại (hoặc 4 số cuối).",
      400,
    );
  }

  const db = await getDb();
  const order = await db.get<{
    id: string;
    order_code: string;
    channel: OrderChannel;
    customer_name: string;
    customer_phone: string;
    items_summary: string;
    discount_vnd?: number;
    voucher_code?: string | null;
    total_vnd: number;
    payment_method: PaymentMethod;
    payment_status: PaymentStatus;
    order_status: OrderStatus;
    created_at: string;
  }>("SELECT * FROM orders WHERE UPPER(order_code) = ?", cleanCode);

  if (!order) {
    throw new ServiceError("ORDER_NOT_FOUND", `Không tìm thấy đơn hàng ${cleanCode}.`, 404);
  }

  // Row-level guard: phone must match full number or trailing 4 digits
  const storedDigits = normalizePhone(order.customer_phone);
  const phoneMatches =
    storedDigits === cleanPhone ||
    (cleanPhone.length >= 4 && storedDigits.endsWith(cleanPhone));

  if (!phoneMatches) {
    throw new ServiceError(
      "ORDER_NOT_FOUND",
      "Mã đơn và số điện thoại không khớp trong hệ thống.",
      404,
    );
  }

  const items = await db.all<{
    product_name: string;
    quantity: number;
    unit_price_vnd: number;
    subtotal_vnd: number;
  }>(
    "SELECT product_name, quantity, unit_price_vnd, subtotal_vnd FROM order_items WHERE order_id = ?",
    order.id,
  );

  return {
    orderCode: order.order_code,
    channel: order.channel,
    customerName: order.customer_name,
    customerPhoneMasked: maskPhone(order.customer_phone),
    itemsSummary: order.items_summary,
    discountVnd: order.discount_vnd ?? 0,
    voucherCode: order.voucher_code ?? null,
    totalVnd: order.total_vnd,
    paymentMethod: order.payment_method,
    paymentStatus: order.payment_status,
    orderStatus: order.order_status,
    createdAt: order.created_at,
    items: items.map((i) => ({
      productName: i.product_name,
      quantity: i.quantity,
      unitPriceVnd: i.unit_price_vnd,
      subtotalVnd: i.subtotal_vnd,
    })),
  };
}


export interface CancelableOrderRecord {
  id: string;
  order_code: string;
  user_id?: string | null;
  total_vnd: number;
  voucher_code?: string | null;
  payment_status: PaymentStatus;
  order_status: OrderStatus;
  note: string;
}

/**
 * Hoàn tồn kho, mở lại voucher và hoàn tiền Ví Credit (nếu đã thanh toán bằng Ví) khi hủy đơn.
 */
export async function cancelOrderSideEffectsInTx(
  db: AppDb,
  existing: CancelableOrderRecord,
  options?: {
    paymentStatusOverride?: PaymentStatus;
    cancelTag?: string;
    now?: string;
  },
): Promise<{
  nextPaymentStatus: PaymentStatus;
  nextNote: string;
  refundedVnd: number;
}> {
  let nextPaymentStatus: PaymentStatus =
    options?.paymentStatusOverride ?? existing.payment_status;
  let nextNote = existing.note;
  let refundedVnd = 0;

  if (existing.order_status === "cancelled") {
    return { nextPaymentStatus, nextNote, refundedVnd };
  }

  const now = options?.now ?? new Date().toISOString();

  // 1. Hoàn lại tồn kho sản phẩm trong đơn
  const orderItems = await db.all<{ product_id: string; quantity: number }>(
    "SELECT product_id, quantity FROM order_items WHERE order_id = ?",
    existing.id,
  );
  for (const item of orderItems) {
    await db.run(
      "UPDATE products SET stock = stock + ?, updated_at = ? WHERE id = ?",
      item.quantity,
      now,
      item.product_id,
    );
  }

  // 3. Hoàn tiền Ví Credit nếu đơn từng thanh toán bằng Ví Credit
  const isCreditOrder =
    existing.payment_status === "paid" &&
    (existing.note.includes("[Ví Credit NULLH2O]") ||
      existing.note.includes("[Agent Credit")) &&
    !existing.note.includes("[Đã hoàn Ví Credit]");

  if (isCreditOrder && existing.user_id && existing.total_vnd > 0) {
    const alreadyRefunded = await db.get(
      "SELECT 1 FROM agent_credit_transactions WHERE reference_id = ? AND type = 'REFUND'",
      existing.id,
    );
    if (!alreadyRefunded) {
      const walletRow = await db.get<{ balance_vnd: number }>(
        "SELECT balance_vnd FROM agent_wallets WHERE user_id = ?",
        existing.user_id,
      );
      const nextBalance = (walletRow?.balance_vnd ?? 0) + existing.total_vnd;
      if (walletRow) {
        await db.run(
          "UPDATE agent_wallets SET balance_vnd = ?, updated_at = ? WHERE user_id = ?",
          nextBalance,
          now,
          existing.user_id,
        );
      } else {
        await db.run(
          "INSERT INTO agent_wallets (user_id, balance_vnd, updated_at) VALUES (?, ?, ?)",
          existing.user_id,
          nextBalance,
          now,
        );
      }

      await db.run(
        `INSERT INTO agent_credit_transactions (
          id, user_id, amount_vnd, type, balance_after_vnd, reference_id, note, created_at
        ) VALUES (?, ?, ?, 'REFUND', ?, ?, ?, ?)`,
        `txn-${crypto.randomUUID().slice(0, 8)}`,
        existing.user_id,
        existing.total_vnd,
        nextBalance,
        existing.id,
        `Hoàn tiền hủy đơn ${existing.order_code}`,
        now,
      );

      refundedVnd = existing.total_vnd;
      if (!options?.paymentStatusOverride) {
        nextPaymentStatus = "unpaid";
      }
    }
  }

  await db.run(
    "UPDATE agent_orders SET status = 'CANCELLED' WHERE order_code = ?",
    existing.order_code,
  );

  const noteParts = [existing.note];
  if (options?.cancelTag && !existing.note.includes(options.cancelTag)) {
    noteParts.push(options.cancelTag);
  }
  if (refundedVnd > 0 && !existing.note.includes("[Đã hoàn Ví Credit]")) {
    noteParts.push("[Đã hoàn Ví Credit]");
  }
  nextNote = noteParts.filter(Boolean).join(" · ");

  return { nextPaymentStatus, nextNote, refundedVnd };
}

export async function cancelCustomerOrder(input: {
  orderIdOrCode: string;
  userId?: string;
  phone?: string;
}): Promise<OrderSummary & { refundedVnd?: number }> {
  const key = input.orderIdOrCode?.trim();
  if (!key) {
    throw new ServiceError("VALIDATION_ERROR", "Thiếu mã đơn hàng cần hủy.", 400);
  }

  return withTransaction(async (db) => {
    const existing = await db.get<{
      id: string;
      order_code: string;
      user_id: string | null;
      channel: OrderChannel;
      customer_name: string;
      customer_phone: string;
      shipping_address: string;
      items_summary: string;
      discount_vnd: number;
      voucher_code: string | null;
      total_vnd: number;
      payment_method: PaymentMethod;
      payment_status: PaymentStatus;
      order_status: OrderStatus;
      note: string;
      created_at: string;
      updated_at: string;
    }>(
      "SELECT * FROM orders WHERE id = ? OR UPPER(order_code) = UPPER(?)",
      key,
      key,
    );

    if (!existing) {
      throw new ServiceError("ORDER_NOT_FOUND", `Không tìm thấy đơn hàng ${key}.`, 404);
    }

    let isOwner = false;
    const cleanUid = input.userId?.trim();
    if (cleanUid) {
      if (existing.user_id && existing.user_id === cleanUid) {
        isOwner = true;
      } else {
        const userRow = await db.get<{ phone: string }>(
          "SELECT phone FROM users WHERE id = ?",
          cleanUid,
        );
        const userPhoneDigits = normalizePhone(userRow?.phone ?? "");
        if (
          userPhoneDigits.length >= 9 &&
          userPhoneDigits === normalizePhone(existing.customer_phone)
        ) {
          isOwner = true;
        }
      }
    }

    const inputPhoneDigits = normalizePhone(input.phone ?? "");
    const hasFullPhoneMatch =
      inputPhoneDigits.length >= 9 &&
      inputPhoneDigits === normalizePhone(existing.customer_phone);

    if (!isOwner && !hasFullPhoneMatch) {
      throw new ServiceError(
        "FORBIDDEN",
        "Vui lòng đăng nhập đúng tài khoản đặt hàng hoặc nhập đầy đủ số điện thoại của đơn để hủy.",
        403,
      );
    }

    if (existing.order_status === "cancelled") {
      throw new ServiceError(
        "INVALID_ORDER_STATUS",
        `Đơn hàng ${existing.order_code} đã được hủy trước đó.`,
        409,
      );
    }

    if (existing.order_status !== "new" && existing.order_status !== "confirmed") {
      throw new ServiceError(
        "ORDER_CANNOT_CANCEL",
        "Đơn hàng đang giao hoặc đã hoàn thành nên không thể tự hủy. Vui lòng liên hệ Zalo/Hotline để được hỗ trợ.",
        409,
      );
    }

    const now = new Date().toISOString();
    const { nextPaymentStatus, nextNote, refundedVnd } =
      await cancelOrderSideEffectsInTx(db, existing, {
        cancelTag: "[Khách tự hủy đơn]",
        now,
      });

    await db.run(
      "UPDATE orders SET order_status = 'cancelled', payment_status = ?, note = ?, updated_at = ? WHERE id = ?",
      nextPaymentStatus,
      nextNote,
      now,
      existing.id,
    );

    return {
      id: existing.id,
      orderCode: existing.order_code,
      channel: existing.channel,
      customerName: existing.customer_name,
      customerPhoneMasked: maskPhone(existing.customer_phone),
      shippingAddress: existing.shipping_address,
      itemsSummary: existing.items_summary,
      discountVnd: existing.discount_vnd ?? 0,
      voucherCode: existing.voucher_code ?? null,
      totalVnd: existing.total_vnd,
      paymentMethod: existing.payment_method,
      paymentStatus: nextPaymentStatus,
      orderStatus: "cancelled",
      note: nextNote,
      createdAt: existing.created_at,
      updatedAt: now,
      ...(refundedVnd > 0 ? { refundedVnd } : {}),
    };
  });
}