import crypto from "node:crypto";
import { getDb, withTransaction } from "@/db/database";
import { ServiceError } from "@/lib/errors";
import { isValidVnPhone, maskPhone, normalizePhone } from "@/lib/format";
import { buildZaloConsultationUrl } from "@/lib/zalo";
import { saveAddressIfNotExistsInTx } from "@/services/AuthService";
import { redeemVoucherInTx } from "@/services/VoucherService";
import type {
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

export function createOrder(input: CreateOrderInput): OrderSummary {
  const customerName = input.customerName?.trim() ?? "";
  const customerPhone = input.customerPhone?.trim() ?? "";
  const shippingAddress = input.shippingAddress?.trim() ?? "";
  const paymentMethod: PaymentMethod =
    input.paymentMethod === "BANK_TRANSFER" ? "BANK_TRANSFER" : "COD";
  const channel: OrderChannel =
    input.channel === "Zalo" || input.channel === "AI MCP" ? input.channel : "Web";
  const note = input.note?.trim() ?? "";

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

  return withTransaction((db) => {
    const findProduct = db.prepare(
      "SELECT id, name, price_vnd, stock, is_active FROM products WHERE id = ? OR slug = ?",
    );
    const decrementStock = db.prepare(
      "UPDATE products SET stock = stock - ?, updated_at = ? WHERE id = ? AND stock >= ?",
    );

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

      const prod = findProduct.get(reqItem.productId, reqItem.productId) as
        | { id: string; name: string; price_vnd: number; stock: number; is_active: number }
        | undefined;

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

      const updateRes = decrementStock.run(qty, now, prod.id, qty);
      if (updateRes.changes === 0) {
        throw new ServiceError(
          "OUT_OF_STOCK",
          `Sản phẩm "${prod.name}" vừa hết tồn kho.`,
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
    const orderId = `ord-${crypto.randomUUID().slice(0, 8)}`;
    const orderCode = generateOrderCode();
    let discountVnd = 0;
    let appliedVoucherCode: string | null = null;
    if (input.voucherCode?.trim()) {
      const redeemed = redeemVoucherInTx(db, {
        code: input.voucherCode,
        subtotalVnd,
        userId: input.userId ?? null,
        orderCode,
      });
      discountVnd = redeemed.discountVnd;
      appliedVoucherCode = redeemed.voucher.code;
    }
    const totalVnd = Math.max(0, subtotalVnd - discountVnd);
    const finalNote = appliedVoucherCode
      ? `${note ? `${note} · ` : ""}[Voucher ${appliedVoucherCode}: giảm ${discountVnd.toLocaleString("vi-VN")} ₫]`
      : note;
    const cleanPhone = normalizePhone(customerPhone);
    const paymentStatus: PaymentStatus = "unpaid";
    const orderStatus: OrderStatus = "new";

    db.prepare(
      `INSERT INTO orders (
        id, order_code, user_id, channel, customer_name, customer_phone, shipping_address,
        items_summary, discount_vnd, voucher_code, total_vnd, payment_method, payment_status, order_status,
        note, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      orderId,
      orderCode,
      input.userId ?? null,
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

    const insertItem = db.prepare(
      `INSERT INTO order_items (
        id, order_id, product_id, product_name, unit_price_vnd, quantity, subtotal_vnd
      ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
    );

    for (const item of resolvedItems) {
      insertItem.run(
        `oi-${crypto.randomUUID().slice(0, 8)}`,
        orderId,
        item.productId,
        item.productName,
        item.unitPriceVnd,
        item.quantity,
        item.subtotalVnd,
      );
    }

    if (input.userId) {
      saveAddressIfNotExistsInTx(db, {
        userId: input.userId,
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
    };
  });
}

export function lookupOrderPublic(orderCode: string, phone: string): OrderPublicStatus {
  const cleanCode = orderCode.trim().toUpperCase();
  const cleanPhone = normalizePhone(phone);

  if (!cleanCode || cleanPhone.length < 4) {
    throw new ServiceError(
      "VALIDATION_ERROR",
      "Vui lòng nhập đầy đủ mã đơn và số điện thoại (hoặc 4 số cuối).",
      400,
    );
  }

  const db = getDb();
  const order = db
    .prepare("SELECT * FROM orders WHERE UPPER(order_code) = ?")
    .get(cleanCode) as
    | {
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
      }
    | undefined;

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

  const items = db
    .prepare(
      "SELECT product_name, quantity, unit_price_vnd, subtotal_vnd FROM order_items WHERE order_id = ?",
    )
    .all(order.id) as unknown as Array<{
    product_name: string;
    quantity: number;
    unit_price_vnd: number;
    subtotal_vnd: number;
  }>;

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
