import crypto from "node:crypto";
import { type AppDb, getDb, withTransaction } from "@/db/database";
import { ServiceError } from "@/lib/errors";
import { formatVnd } from "@/lib/format";
import { verifyAdminSession } from "@/services/AuthService";
import { redeemVoucherInTx } from "@/services/VoucherService";
import type {
  AgentCompareOffersResult,
  AgentCreditTransaction,
  AgentCycleResult,
  AgentDecisionLog,
  AgentOfferComparisonItem,
  AgentOrderSummary,
  AgentPreference,
  AgentRecurringRule,
  AgentReviewItem,
  AgentWalletSummary,
  ProductCategory,
  ProductSummary,
} from "@/types/domain";

const LEGACY_GUEST_AGENT_ID = "usr-guest-agent";
const INITIAL_WALLET_BALANCE_VND = 0;

const VALID_PREFERENCES: AgentPreference[] = [
  "balanced",
  "cheapest",
  "highest_trust",
  "fastest",
];

const PREFERENCE_WEIGHTS: Record<
  AgentPreference,
  { price: number; rating: number; trust: number; speed: number }
> = {
  balanced: { price: 0.35, rating: 0.25, trust: 0.25, speed: 0.15 },
  cheapest: { price: 0.7, rating: 0.1, trust: 0.1, speed: 0.1 },
  highest_trust: { price: 0.15, rating: 0.35, trust: 0.4, speed: 0.1 },
  fastest: { price: 0.2, rating: 0.2, trust: 0.2, speed: 0.4 },
};

const PREFERENCE_LABELS: Record<AgentPreference, string> = {
  balanced: "cân bằng giá & uy tín",
  cheapest: "tổng chi phí thấp nhất",
  highest_trust: "độ tin cậy & đánh giá cao nhất",
  fastest: "giao hàng nhanh nhất",
};

const SEEDED_SHOPS = [
  {
    id: "shop-truong-son-mall",
    name: "NULLH2O Official Flagship",
    rating: 4.95,
    onTimeRate: 0.99,
    trustScore: 98,
    verified: 1,
    baseShippingFeeVnd: 18000,
    location: "Hà Nội",
  },
  {
    id: "shop-dong-y-saigon",
    name: "GearHub Phụ Kiện Sài Gòn",
    rating: 4.82,
    onTimeRate: 0.96,
    trustScore: 94,
    verified: 1,
    baseShippingFeeVnd: 14000,
    location: "TP. HCM",
  },
  {
    id: "shop-duoc-lieu-gia-tot",
    name: "Kho Phụ Kiện Giá Tốt",
    rating: 4.35,
    onTimeRate: 0.89,
    trustScore: 81,
    verified: 0,
    baseShippingFeeVnd: 12000,
    location: "Bình Dương",
  },
  {
    id: "shop-thao-moc-hue",
    name: "Setup Desk Studio Huế",
    rating: 4.78,
    onTimeRate: 0.95,
    trustScore: 91,
    verified: 1,
    baseShippingFeeVnd: 16000,
    location: "Thừa Thiên Huế",
  },
  {
    id: "shop-tiet-kiem-24h",
    name: "Siêu Thị Gear 24h",
    rating: 4.05,
    onTimeRate: 0.83,
    trustScore: 75,
    verified: 0,
    baseShippingFeeVnd: 10000,
    location: "Đồng Nai",
  },
] as const;

interface ProductRow {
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
}

interface WalletRow {
  user_id: string;
  balance_vnd: number;
  updated_at: string;
}

interface CreditTxRow {
  id: string;
  user_id: string;
  amount_vnd: number;
  type: "TOPUP" | "DEBIT" | "REFUND";
  balance_after_vnd: number;
  reference_id: string | null;
  note: string;
  created_at: string;
}

interface OfferJoinRow {
  offer_id: string;
  product_id: string;
  shop_id: string;
  price_vnd: number;
  shipping_fee_vnd: number;
  stock: number;
  delivery_days: number;
  shop_name: string;
  shop_location: string;
  verified: number;
  shop_rating: number;
  on_time_rate: number;
  trust_score: number;
}

interface ReviewJoinRow {
  id: string;
  product_id: string;
  shop_id: string;
  shop_name: string;
  author: string;
  rating: number;
  comment: string;
  verified_purchase: number;
  created_at: string;
}

interface AgentOrderJoinRow {
  id: string;
  order_code: string;
  user_id: string;
  product_id: string;
  product_name: string;
  product_slug: string;
  offer_id: string;
  shop_id: string;
  shop_name: string;
  quantity: number;
  unit_price_vnd: number;
  shipping_fee_vnd: number;
  discount_vnd?: number;
  voucher_code?: string | null;
  total_vnd: number;
  status: "PAID" | "PENDING_APPROVAL" | "CANCELLED";
  source: "MANUAL_CREDIT" | "AUTO_RECURRING";
  rule_id: string | null;
  idempotency_key: string | null;
  decision_reason: string;
  created_at: string;
}

interface RecurringRuleRow {
  id: string;
  user_id: string;
  product_id: string;
  product_name: string;
  product_slug: string;
  primary_image: string;
  quantity: number;
  interval_days: number;
  max_total_vnd: number;
  min_rating: number;
  preference: string;
  status: "ACTIVE" | "PAUSED" | "CANCELLED";
  last_shop_id: string | null;
  last_shop_name: string | null;
  last_total_vnd: number | null;
  last_run_at: string | null;
  next_run_at: string | null;
  cycle_count: number;
  created_at: string;
}

interface DecisionLogJoinRow {
  id: string;
  user_id: string;
  rule_id: string | null;
  order_id: string | null;
  product_id: string | null;
  product_name: string | null;
  chosen_shop_id: string | null;
  chosen_shop_name: string | null;
  chosen_offer_id: string | null;
  action: string;
  reason: string;
  created_at: string;
}

function normalizePreference(pref?: string | null): AgentPreference {
  if (pref && VALID_PREFERENCES.includes(pref as AgentPreference)) {
    return pref as AgentPreference;
  }
  return "balanced";
}

function mapProductSummary(row: ProductRow): ProductSummary {
  return {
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
  };
}

function mapCreditTx(row: CreditTxRow): AgentCreditTransaction {
  return {
    id: row.id,
    userId: row.user_id,
    amountVnd: row.amount_vnd,
    type: row.type,
    balanceAfterVnd: row.balance_after_vnd,
    referenceId: row.reference_id,
    note: row.note,
    createdAt: row.created_at,
  };
}

function mapAgentOrderRow(row: AgentOrderJoinRow): AgentOrderSummary {
  return {
    id: row.id,
    orderCode: row.order_code,
    userId: row.user_id,
    productId: row.product_id,
    productName: row.product_name,
    productSlug: row.product_slug,
    offerId: row.offer_id,
    shopId: row.shop_id,
    shopName: row.shop_name,
    quantity: row.quantity,
    unitPriceVnd: row.unit_price_vnd,
    shippingFeeVnd: row.shipping_fee_vnd,
    discountVnd: row.discount_vnd ?? 0,
    voucherCode: row.voucher_code ?? null,
    totalVnd: row.total_vnd,
    status: row.status,
    source: row.source,
    ruleId: row.rule_id,
    idempotencyKey: row.idempotency_key,
    decisionReason: row.decision_reason,
    createdAt: row.created_at,
  };
}

function mapDecisionLogRow(row: DecisionLogJoinRow): AgentDecisionLog {
  return {
    id: row.id,
    userId: row.user_id,
    ruleId: row.rule_id,
    orderId: row.order_id,
    productId: row.product_id,
    productName: row.product_name,
    chosenShopId: row.chosen_shop_id,
    chosenShopName: row.chosen_shop_name,
    chosenOfferId: row.chosen_offer_id,
    action: row.action,
    reason: row.reason,
    createdAt: row.created_at,
  };
}

async function fetchAgentOrderById(
  db: AppDb,
  orderId: string,
): Promise<AgentOrderSummary | null> {
  const row = await db.get<AgentOrderJoinRow>(
    `SELECT o.*, p.name AS product_name, p.slug AS product_slug, s.name AS shop_name
     FROM agent_orders o
     JOIN products p ON p.id = o.product_id
     JOIN agent_shops s ON s.id = o.shop_id
     WHERE o.id = ?`,
    orderId,
  );
  return row ? mapAgentOrderRow(row) : null;
}

async function fetchDecisionLogById(
  db: AppDb,
  logId: string,
): Promise<AgentDecisionLog | null> {
  const row = await db.get<DecisionLogJoinRow>(
    `SELECT l.*, p.name AS product_name, s.name AS chosen_shop_name
     FROM agent_decision_logs l
     LEFT JOIN products p ON p.id = l.product_id
     LEFT JOIN agent_shops s ON s.id = l.chosen_shop_id
     WHERE l.id = ?`,
    logId,
  );
  return row ? mapDecisionLogRow(row) : null;
}

async function insertDecisionLogInTx(
  db: AppDb,
  input: {
    userId: string;
    ruleId?: string | null;
    orderId?: string | null;
    productId?: string | null;
    chosenShopId?: string | null;
    chosenOfferId?: string | null;
    action: string;
    reason: string;
    createdAt?: string;
  },
): Promise<AgentDecisionLog> {
  const id = `log-${crypto.randomUUID().slice(0, 8)}`;
  const now = input.createdAt ?? new Date().toISOString();
  await db.run(
    `INSERT INTO agent_decision_logs (
      id, user_id, rule_id, order_id, product_id, chosen_shop_id, chosen_offer_id,
      action, reason, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    id,
    input.userId,
    input.ruleId ?? null,
    input.orderId ?? null,
    input.productId ?? null,
    input.chosenShopId ?? null,
    input.chosenOfferId ?? null,
    input.action,
    input.reason,
    now,
  );
  const created = await fetchDecisionLogById(db, id);
  if (!created) {
    throw new ServiceError("INTERNAL_ERROR", "Không thể lưu nhật ký quyết định.", 500);
  }
  return created;
}

async function generateUniqueOrderCode(db: AppDb): Promise<string> {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");

  for (let i = 0; i < 12; i += 1) {
    const rand = Math.floor(1000 + Math.random() * 9000);
    const code = `QACW-${y}${m}${d}-${rand}`;
    const inMain = await db.get("SELECT 1 FROM orders WHERE order_code = ?", code);
    const inAgent = await db.get("SELECT 1 FROM agent_orders WHERE order_code = ?", code);
    if (!inMain && !inAgent) {
      return code;
    }
  }
  return `QACW-${y}${m}${d}-${crypto.randomUUID().slice(0, 6).toUpperCase()}`;
}

async function ensureWalletInTx(
  db: AppDb,
  uid: string,
): Promise<AgentWalletSummary> {
  let wallet = await db.get<WalletRow>(
    "SELECT user_id, balance_vnd, updated_at FROM agent_wallets WHERE user_id = ?",
    uid,
  );

  if (!wallet) {
    const now = new Date().toISOString();
    await db.run(
      `INSERT INTO agent_wallets (user_id, balance_vnd, updated_at)
       VALUES (?, ?, ?)`,
      uid,
      INITIAL_WALLET_BALANCE_VND,
      now,
    );

    wallet = {
      user_id: uid,
      balance_vnd: INITIAL_WALLET_BALANCE_VND,
      updated_at: now,
    };
  }

  const txRows = await db.all<CreditTxRow>(
    `SELECT id, user_id, amount_vnd, type, balance_after_vnd, reference_id, note, created_at
     FROM agent_credit_transactions
     WHERE user_id = ?
     ORDER BY created_at DESC, rowid DESC`,
    uid,
  );

  return {
    userId: wallet.user_id,
    balanceVnd: wallet.balance_vnd,
    updatedAt: wallet.updated_at,
    transactions: txRows.map(mapCreditTx),
  };
}

async function resolveActiveProductInTx(
  db: AppDb,
  productIdOrSlug: string,
): Promise<ProductRow> {
  const key = productIdOrSlug?.trim();
  if (!key) {
    throw new ServiceError("VALIDATION_ERROR", "Vui lòng cung cấp mã hoặc slug sản phẩm.", 400);
  }
  const product = await db.get<ProductRow>(
    `SELECT id, slug, name, latin_name, category, price_vnd, original_price_vnd,
            weight_label, short_desc, primary_image, has_video, video_title,
            video_url, stock, is_active
     FROM products
     WHERE (id = ? OR slug = ?) AND is_active = 1`,
    key,
    key,
  );

  if (!product) {
    throw new ServiceError(
      "PRODUCT_NOT_FOUND",
      `Không tìm thấy sản phẩm "${productIdOrSlug}".`,
      404,
    );
  }
  return product;
}

async function ensureProductMarketDataInTx(
  db: AppDb,
  product: ProductRow,
): Promise<void> {
  const existing = await db.get<{ cnt: number }>(
    "SELECT COUNT(*) as cnt FROM agent_offers WHERE product_id = ?",
    product.id,
  );

  if ((existing?.cnt ?? 0) > 0) {
    return;
  }

  const insertShopSql = `INSERT OR IGNORE INTO agent_shops (
    id, name, rating, on_time_rate, trust_score, verified, base_shipping_fee_vnd, location
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`;
  for (const s of SEEDED_SHOPS) {
    await db.run(
      insertShopSql,
      s.id,
      s.name,
      s.rating,
      s.onTimeRate,
      s.trustScore,
      s.verified,
      s.baseShippingFeeVnd,
      s.location,
    );
  }

  const now = new Date().toISOString();
  const basePrice = Math.max(1000, Number(product.price_vnd) || 50000);
  const baseStock = Math.max(4, Number(product.stock) || 0);

  const offerTemplates = [
    {
      shop: SEEDED_SHOPS[0], // shop-truong-son-mall
      priceMult: 1.0,
      ship: 18000,
      stock: baseStock,
      days: 2,
    },
    {
      shop: SEEDED_SHOPS[1], // shop-dong-y-saigon
      priceMult: 0.95,
      ship: 14000,
      stock: Math.max(3, baseStock + 4),
      days: 1,
    },
    {
      shop: SEEDED_SHOPS[2], // shop-duoc-lieu-gia-tot
      priceMult: 0.89,
      ship: 12000,
      stock: Math.max(5, baseStock + 8),
      days: 3,
    },
    {
      shop: SEEDED_SHOPS[3], // shop-thao-moc-hue
      priceMult: 0.97,
      ship: 16000,
      stock: Math.max(2, baseStock + 2),
      days: 2,
    },
  ];

  const insertOfferSql = `INSERT OR IGNORE INTO agent_offers (
    id, product_id, shop_id, price_vnd, shipping_fee_vnd, stock, delivery_days, updated_at
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`;

  for (let idx = 0; idx < offerTemplates.length; idx += 1) {
    const tpl = offerTemplates[idx]!;
    const priceVnd = Math.max(
      1000,
      Math.round((basePrice * tpl.priceMult) / 1000) * 1000,
    );
    await db.run(
      insertOfferSql,
      `off-${product.id}-${idx + 1}`,
      product.id,
      tpl.shop.id,
      priceVnd,
      tpl.ship,
      tpl.stock,
      tpl.days,
      now,
    );
  }

  const authors = [
    "Bạn Nguyễn Minh Anh",
    "Anh Trần Hoàng Nam",
    "Chị Lê Thảo Vy",
    "Bạn Phạm Quốc Bảo",
  ];
  const comments = [
    `${product.name} in màu sắc nét, vải mịn di chuột rất mượt, bo viền chắc chắn không bị xù.`,
    `Giao nhanh đúng hẹn tại ${SEEDED_SHOPS[1].name}, bề mặt chống nước và đế cao su bám bàn rất chắc.`,
    `Giá tại ${SEEDED_SHOPS[2].name} tiết kiệm hơn đáng kể, đóng gói cuộn gọn đẹp và giao đủ số lượng.`,
    `Rất hài lòng với ${SEEDED_SHOPS[3].name}, sản phẩm đúng mô tả và tư vấn chu đáo.`,
  ];

  const insertReviewSql = `INSERT OR IGNORE INTO agent_reviews (
    id, product_id, shop_id, author, rating, comment, verified_purchase, created_at
  ) VALUES (?, ?, ?, ?, ?, ?, 1, ?)`;

  for (let idx = 0; idx < comments.length; idx += 1) {
    const comment = comments[idx]!;
    const shop = offerTemplates[idx]!.shop;
    const rating = idx === 2 ? 4 : 5;
    await db.run(
      insertReviewSql,
      `rev-${product.id}-${idx + 1}`,
      product.id,
      shop.id,
      authors[idx]!,
      rating,
      comment,
      now,
    );
  }
}

async function resolveRealCustomerShippingInTx(
  db: AppDb,
  userId: string,
): Promise<{
  userId: string;
  customerName: string;
  customerPhone: string;
  shippingAddress: string;
}> {
  const userRow = await db.get<{
    id: string;
    display_name: string;
    phone: string;
    shipping_address: string;
  }>("SELECT id, display_name, phone, shipping_address FROM users WHERE id = ?", userId);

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

  const customerName = (defaultAddr?.recipient_name || userRow.display_name || "").trim();
  const customerPhone = (defaultAddr?.phone || userRow.phone || "").trim();
  const shippingAddress = (defaultAddr?.full_address || userRow.shipping_address || "").trim();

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

  return {
    userId: userRow.id,
    customerName: customerName || "Khách hàng",
    customerPhone,
    shippingAddress,
  };
}

async function mirrorPaidOrderToMainOrdersInTx(
  db: AppDb,
  params: {
    userId: string;
    orderCode: string;
    productId: string;
    productName: string;
    shopName: string;
    quantity: number;
    unitPriceVnd: number;
    shippingFeeVnd: number;
    discountVnd?: number;
    voucherCode?: string | null;
    totalVnd: number;
    decisionReason: string;
    createdAt: string;
  },
): Promise<string | null> {
  const shipping = await resolveRealCustomerShippingInTx(db, params.userId);
  const mirrorUserId = shipping.userId;
  const customerName = shipping.customerName;
  const customerPhone = shipping.customerPhone;
  const shippingAddress = shipping.shippingAddress;

  const orderId = `ord-${crypto.randomUUID().slice(0, 8)}`;
  const itemsSummary = `${params.productName} x${params.quantity}`;
  const voucherNote =
    params.voucherCode && params.discountVnd && params.discountVnd > 0
      ? ` · Voucher ${params.voucherCode} (-${formatVnd(params.discountVnd)})`
      : "";
  const note = `[Agent Credit • ${params.shopName}] Ship ${formatVnd(params.shippingFeeVnd)}${voucherNote}${
    params.decisionReason ? ` — ${params.decisionReason}` : ""
  }`;

  await db.run(
    `INSERT INTO orders (
      id, order_code, user_id, channel, customer_name, customer_phone, shipping_address,
      items_summary, discount_vnd, voucher_code, total_vnd, payment_method, payment_status, order_status,
      note, created_at, updated_at
    ) VALUES (?, ?, ?, 'AI MCP', ?, ?, ?, ?, ?, ?, ?, 'BANK_TRANSFER', 'paid', 'confirmed', ?, ?, ?)`,
    orderId,
    params.orderCode,
    mirrorUserId,
    customerName,
    customerPhone,
    shippingAddress,
    itemsSummary,
    params.discountVnd ?? 0,
    params.voucherCode ?? null,
    params.totalVnd,
    note,
    params.createdAt,
    params.createdAt,
  );

  await db.run(
    `INSERT INTO order_items (
      id, order_id, product_id, product_name, unit_price_vnd, quantity, subtotal_vnd
    ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
    `oi-${crypto.randomUUID().slice(0, 8)}`,
    orderId,
    params.productId,
    params.productName,
    params.unitPriceVnd,
    params.quantity,
    params.unitPriceVnd * params.quantity,
  );

  return params.orderCode;
}

async function compareProductOffersInTx(
  db: AppDb,
  productIdOrSlug: string,
  options?: {
    preference?: AgentPreference;
    minRating?: number;
    maxTotalVnd?: number | null;
  },
): Promise<AgentCompareOffersResult> {
  const productRow = await resolveActiveProductInTx(db, productIdOrSlug);
  await ensureProductMarketDataInTx(db, productRow);

  const preference = normalizePreference(options?.preference);
  const minRating =
    options?.minRating != null && Number.isFinite(Number(options.minRating))
      ? Number(options.minRating)
      : 0;
  const maxTotalVnd =
    options?.maxTotalVnd != null && Number.isFinite(Number(options.maxTotalVnd))
      ? Number(options.maxTotalVnd)
      : null;

  const offerRows = await db.all<OfferJoinRow>(
    `SELECT
      o.id AS offer_id, o.product_id, o.shop_id, o.price_vnd, o.shipping_fee_vnd,
      o.stock, o.delivery_days,
      s.name AS shop_name, s.location AS shop_location, s.verified,
      s.rating AS shop_rating, s.on_time_rate, s.trust_score
     FROM agent_offers o
     JOIN agent_shops s ON s.id = o.shop_id
     WHERE o.product_id = ?`,
    productRow.id,
  );

  const reviewRows = await db.all<ReviewJoinRow>(
    `SELECT
      r.id, r.product_id, r.shop_id, s.name AS shop_name,
      r.author, r.rating, r.comment, r.verified_purchase, r.created_at
     FROM agent_reviews r
     JOIN agent_shops s ON s.id = r.shop_id
     WHERE r.product_id = ?
     ORDER BY r.created_at DESC, r.rowid DESC`,
    productRow.id,
  );

  const weights = PREFERENCE_WEIGHTS[preference];

  const totals = offerRows.map((r) => r.price_vnd + r.shipping_fee_vnd);
  const ratings = offerRows.map((r) => r.shop_rating);
  const trusts = offerRows.map((r) => r.trust_score);
  const days = offerRows.map((r) => r.delivery_days);

  const minTotal = totals.length > 0 ? Math.min(...totals) : 0;
  const maxTotal = totals.length > 0 ? Math.max(...totals) : 0;
  const minShopRating = ratings.length > 0 ? Math.min(...ratings) : 0;
  const maxShopRating = ratings.length > 0 ? Math.max(...ratings) : 0;
  const minTrust = trusts.length > 0 ? Math.min(...trusts) : 0;
  const maxTrust = trusts.length > 0 ? Math.max(...trusts) : 0;
  const minDays = days.length > 0 ? Math.min(...days) : 1;
  const maxDays = days.length > 0 ? Math.max(...days) : 1;

  const scored: AgentOfferComparisonItem[] = offerRows.map((row) => {
    const totalVnd = row.price_vnd + row.shipping_fee_vnd;
    const inStock = row.stock > 0;
    const meetsRating = row.shop_rating >= minRating;
    const withinBudget = maxTotalVnd == null ? true : totalVnd <= maxTotalVnd;
    const eligible = inStock && meetsRating && withinBudget;

    const priceScore =
      maxTotal === minTotal
        ? 100
        : ((maxTotal - totalVnd) / (maxTotal - minTotal)) * 100;
    const ratingScore =
      maxShopRating === minShopRating
        ? 100
        : ((row.shop_rating - minShopRating) / (maxShopRating - minShopRating)) * 100;
    const trustScoreNorm =
      maxTrust === minTrust
        ? 100
        : ((row.trust_score - minTrust) / (maxTrust - minTrust)) * 100;
    const speedScore =
      maxDays === minDays
        ? 100
        : ((maxDays - row.delivery_days) / (maxDays - minDays)) * 100;

    const rawScore =
      weights.price * priceScore +
      weights.rating * ratingScore +
      weights.trust * trustScoreNorm +
      weights.speed * speedScore;

    return {
      offerId: row.offer_id,
      productId: row.product_id,
      shopId: row.shop_id,
      shopName: row.shop_name,
      shopLocation: row.shop_location,
      verified: row.verified === 1,
      shopRating: row.shop_rating,
      onTimeRate: row.on_time_rate,
      trustScore: row.trust_score,
      priceVnd: row.price_vnd,
      shippingFeeVnd: row.shipping_fee_vnd,
      totalVnd,
      stock: row.stock,
      deliveryDays: row.delivery_days,
      inStock,
      meetsRating,
      withinBudget,
      eligible,
      compositeScore: Math.round(rawScore * 10) / 10,
      rank: 0,
    };
  });

  scored.sort((a, b) => {
    const eligDiff = (b.eligible ? 1 : 0) - (a.eligible ? 1 : 0);
    if (eligDiff !== 0) return eligDiff;

    const qualDiff =
      (b.inStock && b.meetsRating ? 1 : 0) - (a.inStock && a.meetsRating ? 1 : 0);
    if (qualDiff !== 0) return qualDiff;

    const stockDiff = (b.inStock ? 1 : 0) - (a.inStock ? 1 : 0);
    if (stockDiff !== 0) return stockDiff;

    if (b.compositeScore !== a.compositeScore) {
      return b.compositeScore - a.compositeScore;
    }
    return a.totalVnd - b.totalVnd;
  });

  const offers = scored.map((item, idx) => ({ ...item, rank: idx + 1 }));
  const recommended = offers.find((o) => o.eligible) ?? null;
  const bestQualityInStock = offers.find((o) => o.inStock && o.meetsRating) ?? null;
  const runnerUp = offers[1] ?? null;

  const prefLabel = PREFERENCE_LABELS[preference];
  let explanation = "";
  if (recommended && runnerUp) {
    const priceDiff = runnerUp.totalVnd - recommended.totalVnd;
    const priceCompareNote =
      priceDiff > 0
        ? `rẻ hơn ${formatVnd(priceDiff)}`
        : priceDiff < 0
          ? `cao hơn ${formatVnd(Math.abs(priceDiff))} nhưng vượt trội về độ tin cậy/tốc độ`
          : "đồng giá";
    explanation = `Theo tiêu chí ${prefLabel}, #1 là ${recommended.shopName} (điểm ${recommended.compositeScore}/100, tổng ${formatVnd(recommended.totalVnd)}, ${recommended.shopRating}★, giao ${recommended.deliveryDays} ngày) — ${priceCompareNote} so với #2 ${runnerUp.shopName} (điểm ${runnerUp.compositeScore}/100, tổng ${formatVnd(runnerUp.totalVnd)}, ${runnerUp.shopRating}★, giao ${runnerUp.deliveryDays} ngày).`;
  } else if (recommended) {
    explanation = `Theo tiêu chí ${prefLabel}, đề xuất #1 là ${recommended.shopName} với tổng ${formatVnd(recommended.totalVnd)} (${recommended.shopRating}★, giao ${recommended.deliveryDays} ngày).`;
  } else if (bestQualityInStock && maxTotalVnd != null) {
    explanation = `Không có báo giá nào đạt trần ngân sách ${formatVnd(maxTotalVnd)}. Lựa chọn tốt nhất còn hàng là ${bestQualityInStock.shopName} với tổng ${formatVnd(bestQualityInStock.totalVnd)} (${bestQualityInStock.shopRating}★) — cần phê duyệt vượt ngân sách.`;
  } else {
    explanation =
      "Hiện chưa có nhà cung cấp nào đáp ứng đồng thời tồn kho và mức đánh giá tối thiểu.";
  }

  const reviews: AgentReviewItem[] = reviewRows.map((r) => ({
    id: r.id,
    productId: r.product_id,
    shopId: r.shop_id,
    shopName: r.shop_name,
    author: r.author,
    rating: r.rating,
    comment: r.comment,
    verifiedPurchase: r.verified_purchase === 1,
    createdAt: r.created_at,
  }));

  return {
    product: mapProductSummary(productRow),
    preference,
    minRating,
    maxTotalVnd,
    offers,
    recommended,
    bestQualityInStock,
    runnerUp,
    explanation,
    reviews,
  };
}

async function placeCreditOrderInTx(
  db: AppDb,
  input: {
    userId?: string;
    offerId: string;
    quantity?: number;
    idempotencyKey?: string;
    source?: "MANUAL_CREDIT" | "AUTO_RECURRING";
    ruleId?: string | null;
    decisionReason?: string;
    voucherCode?: string;
  },
): Promise<{
  order: AgentOrderSummary;
  idempotentReplay: boolean;
  walletBalanceVnd: number;
  mirroredOrderCode: string | null;
}> {
  const uid = resolveAgentUserId(input.userId);
  await resolveRealCustomerShippingInTx(db, uid);
  const qty = input.quantity ?? 1;
  if (!Number.isFinite(Number(qty)) || !Number.isInteger(Number(qty)) || qty <= 0) {
    throw new ServiceError("VALIDATION_ERROR", "Số lượng đặt hàng phải là số nguyên dương.", 400);
  }
  const cleanQty = Number(qty);
  const cleanKey = input.idempotencyKey?.trim() || null;

  if (cleanKey) {
    const existingRow = await db.get<AgentOrderJoinRow>(
      `SELECT o.*, p.name AS product_name, p.slug AS product_slug, s.name AS shop_name
       FROM agent_orders o
       JOIN products p ON p.id = o.product_id
       JOIN agent_shops s ON s.id = o.shop_id
       WHERE o.idempotency_key = ?`,
      cleanKey,
    );

    if (existingRow) {
      const wallet = await ensureWalletInTx(db, existingRow.user_id);
      return {
        order: mapAgentOrderRow(existingRow),
        idempotentReplay: true,
        walletBalanceVnd: wallet.balanceVnd,
        mirroredOrderCode:
          existingRow.status === "PAID" ? existingRow.order_code : null,
      };
    }
  }

  const wallet = await ensureWalletInTx(db, uid);

  const offerId = input.offerId?.trim();
  if (!offerId) {
    throw new ServiceError("VALIDATION_ERROR", "Thiếu mã báo giá (offerId).", 400);
  }

  const offerRow = await db.get<{
    offer_id: string;
    product_id: string;
    shop_id: string;
    price_vnd: number;
    shipping_fee_vnd: number;
    stock: number;
    product_name: string;
    product_stock: number;
    product_active: number;
    shop_name: string;
  }>(
    `SELECT
      o.id AS offer_id, o.product_id, o.shop_id, o.price_vnd, o.shipping_fee_vnd, o.stock,
      p.name AS product_name, p.stock AS product_stock, p.is_active AS product_active,
      s.name AS shop_name
     FROM agent_offers o
     JOIN products p ON p.id = o.product_id
     JOIN agent_shops s ON s.id = o.shop_id
     WHERE o.id = ?`,
    offerId,
  );

  if (!offerRow || offerRow.product_active !== 1) {
    throw new ServiceError(
      "OFFER_NOT_FOUND",
      `Không tìm thấy báo giá "${offerId}".`,
      404,
    );
  }

  if (offerRow.stock < cleanQty) {
    throw new ServiceError(
      "OUT_OF_STOCK",
      `Nhà cung cấp ${offerRow.shop_name} chỉ còn ${offerRow.stock} sản phẩm "${offerRow.product_name}".`,
      409,
    );
  }

  const unitPriceVnd = offerRow.price_vnd;
  const shippingFeeVnd = offerRow.shipping_fee_vnd;
  const productSubtotalVnd = unitPriceVnd * cleanQty;
  const orderId = `ago-${crypto.randomUUID().slice(0, 8)}`;
  const orderCode = await generateUniqueOrderCode(db);

  let discountVnd = 0;
  let appliedVoucherCode: string | null = null;
  if (input.voucherCode?.trim()) {
    const redeemed = await redeemVoucherInTx(db, {
      code: input.voucherCode,
      subtotalVnd: productSubtotalVnd,
      userId: uid,
      orderCode,
    });
    discountVnd = redeemed.discountVnd;
    appliedVoucherCode = redeemed.voucher.code;
  }

  const totalVnd = Math.max(0, productSubtotalVnd - discountVnd) + shippingFeeVnd;

  if (wallet.balanceVnd < totalVnd) {
    throw new ServiceError(
      "INSUFFICIENT_CREDIT",
      `Số dư ví Credit (${formatVnd(wallet.balanceVnd)}) không đủ để thanh toán ${formatVnd(totalVnd)}.`,
      409,
    );
  }

  const now = new Date().toISOString();
  const newBalance = wallet.balanceVnd - totalVnd;

  await db.run(
    "UPDATE agent_wallets SET balance_vnd = ?, updated_at = ? WHERE user_id = ?",
    newBalance,
    now,
    uid,
  );

  const offerUpdate = await db.run(
    "UPDATE agent_offers SET stock = stock - ?, updated_at = ? WHERE id = ? AND stock >= ?",
    cleanQty,
    now,
    offerRow.offer_id,
    cleanQty,
  );
  if (offerUpdate.changes === 0) {
    throw new ServiceError("OUT_OF_STOCK", "Tồn kho báo giá vừa hết.", 409);
  }

  if (offerRow.product_stock >= cleanQty) {
    await db.run(
      "UPDATE products SET stock = stock - ?, updated_at = ? WHERE id = ? AND stock >= ?",
      cleanQty,
      now,
      offerRow.product_id,
      cleanQty,
    );
  }

  const source = input.source ?? "MANUAL_CREDIT";
  const baseDecisionReason =
    input.decisionReason?.trim() ||
    `Thanh toán ví Credit tại ${offerRow.shop_name} (${formatVnd(totalVnd)})`;
  const decisionReason = appliedVoucherCode
    ? `${baseDecisionReason} · Voucher ${appliedVoucherCode} (-${formatVnd(discountVnd)})`
    : baseDecisionReason;

  await db.run(
    `INSERT INTO agent_orders (
      id, order_code, user_id, product_id, offer_id, shop_id, quantity,
      unit_price_vnd, shipping_fee_vnd, discount_vnd, voucher_code, total_vnd, status, source, rule_id,
      idempotency_key, decision_reason, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PAID', ?, ?, ?, ?, ?)`,
    orderId,
    orderCode,
    uid,
    offerRow.product_id,
    offerRow.offer_id,
    offerRow.shop_id,
    cleanQty,
    unitPriceVnd,
    shippingFeeVnd,
    discountVnd,
    appliedVoucherCode,
    totalVnd,
    source,
    input.ruleId ?? null,
    cleanKey,
    decisionReason,
    now,
  );

  await db.run(
    `INSERT INTO agent_credit_transactions (
      id, user_id, amount_vnd, type, balance_after_vnd, reference_id, note, created_at
    ) VALUES (?, ?, ?, 'DEBIT', ?, ?, ?, ?)`,
    `txn-${crypto.randomUUID().slice(0, 8)}`,
    uid,
    -totalVnd,
    newBalance,
    orderId,
    `Thanh toán đơn ${orderCode} (${offerRow.product_name} x${cleanQty} - ${offerRow.shop_name})`,
    now,
  );

  await insertDecisionLogInTx(db, {
    userId: uid,
    ruleId: input.ruleId ?? null,
    orderId,
    productId: offerRow.product_id,
    chosenShopId: offerRow.shop_id,
    chosenOfferId: offerRow.offer_id,
    action: source === "AUTO_RECURRING" ? "ORDERED" : "MANUAL_ORDER",
    reason: decisionReason,
    createdAt: now,
  });

  const mirroredOrderCode = await mirrorPaidOrderToMainOrdersInTx(db, {
    userId: uid,
    orderCode,
    productId: offerRow.product_id,
    productName: offerRow.product_name,
    shopName: offerRow.shop_name,
    quantity: cleanQty,
    unitPriceVnd,
    shippingFeeVnd,
    discountVnd,
    voucherCode: appliedVoucherCode,
    totalVnd,
    decisionReason,
    createdAt: now,
  });

  const createdOrder = await fetchAgentOrderById(db, orderId);
  if (!createdOrder) {
    throw new ServiceError("INTERNAL_ERROR", "Không thể tạo đơn hàng Agent.", 500);
  }

  return {
    order: createdOrder,
    idempotentReplay: false,
    walletBalanceVnd: newBalance,
    mirroredOrderCode,
  };
}

async function mapRecurringRuleRow(
  db: AppDb,
  row: RecurringRuleRow,
): Promise<AgentRecurringRule> {
  const preference = normalizePreference(row.preference);
  let currentBestOffer: AgentOfferComparisonItem | null = null;
  try {
    const cmp = await compareProductOffersInTx(db, row.product_id, {
      preference,
      minRating: row.min_rating,
      maxTotalVnd: row.max_total_vnd,
    });
    currentBestOffer =
      cmp.recommended ?? cmp.bestQualityInStock ?? cmp.offers[0] ?? null;
  } catch {
    currentBestOffer = null;
  }

  return {
    id: row.id,
    userId: row.user_id,
    productId: row.product_id,
    productName: row.product_name,
    productSlug: row.product_slug,
    primaryImage: row.primary_image,
    quantity: row.quantity,
    intervalDays: row.interval_days,
    maxTotalVnd: row.max_total_vnd,
    minRating: row.min_rating,
    preference,
    status: row.status,
    lastShopId: row.last_shop_id,
    lastShopName: row.last_shop_name,
    lastTotalVnd: row.last_total_vnd,
    lastRunAt: row.last_run_at,
    nextRunAt: row.next_run_at,
    cycleCount: row.cycle_count,
    createdAt: row.created_at,
    currentBestOffer,
  };
}

async function fetchRecurringRuleById(
  db: AppDb,
  ruleId: string,
): Promise<AgentRecurringRule | null> {
  const row = await db.get<RecurringRuleRow>(
    `SELECT r.*, p.name AS product_name, p.slug AS product_slug, p.primary_image,
            s.name AS last_shop_name
     FROM agent_recurring_rules r
     JOIN products p ON p.id = r.product_id
     LEFT JOIN agent_shops s ON s.id = r.last_shop_id
     WHERE r.id = ?`,
    ruleId,
  );

  return row ? mapRecurringRuleRow(db, row) : null;
}

/**
 * Bắt buộc người dùng phải đăng nhập tài khoản thật (không dùng tài khoản Khách vãng lai).
 */
export function requireAuthenticatedAgentUserId(userId?: string | null): string {
  const uid = userId?.trim();
  if (!uid || uid === LEGACY_GUEST_AGENT_ID) {
    throw new ServiceError(
      "UNAUTHORIZED",
      "Vui lòng đăng nhập tài khoản để sử dụng Ví Credit và đặt mua qua Agent.",
      401,
    );
  }
  return uid;
}

/**
 * Chuẩn hóa userId cho Agent Commerce (yêu cầu đã đăng nhập).
 */
export function resolveAgentUserId(userId?: string | null): string {
  return requireAuthenticatedAgentUserId(userId);
}

/**
 * Đảm bảo ví Credit tồn tại cho userId đã đăng nhập (mặc định khởi tạo 0 ₫).
 */
export async function ensureWallet(userId?: string): Promise<AgentWalletSummary> {
  const uid = requireAuthenticatedAgentUserId(userId);
  return withTransaction((db) => ensureWalletInTx(db, uid));
}

/**
 * Lấy thông tin ví Credit và lịch sử giao dịch của userId.
 */
export async function getWallet(userId?: string): Promise<AgentWalletSummary> {
  return ensureWallet(userId);
}

export interface AdminCreditAccountItem {
  userId: string;
  username: string;
  displayName: string;
  role: string;
  balanceVnd: number;
  hasWallet: boolean;
  updatedAt: string | null;
  recentTransactions: AgentCreditTransaction[];
}

/**
 * Liệt kê tất cả ví Credit của người dùng đã đăng ký cho trang Admin.
 */
export async function listAdminCreditAccounts(
  adminToken: string,
): Promise<AdminCreditAccountItem[]> {
  await verifyAdminSession(adminToken, true);
  return withTransaction(async (db) => {
    const userRows = await db.all<{
      id: string;
      username: string;
      display_name: string;
      role: string;
    }>(
      `SELECT id, username, display_name, role
       FROM users
       ORDER BY CASE role WHEN 'CUSTOMER' THEN 0 WHEN 'STAFF' THEN 1 ELSE 2 END, created_at ASC`,
    );

    const accounts = userRows.map((u) => ({
      userId: u.id,
      username: u.username,
      displayName: u.display_name,
      role: u.role,
    }));

    const out: AdminCreditAccountItem[] = [];
    for (const acc of accounts) {
      const walletRow = await db.get<{ balance_vnd: number; updated_at: string }>(
        "SELECT balance_vnd, updated_at FROM agent_wallets WHERE user_id = ?",
        acc.userId,
      );
      const txRows = await db.all<CreditTxRow>(
        `SELECT id, user_id, amount_vnd, type, balance_after_vnd, reference_id, note, created_at
         FROM agent_credit_transactions
         WHERE user_id = ?
         ORDER BY created_at DESC, rowid DESC
         LIMIT 10`,
        acc.userId,
      );
      out.push({
        userId: acc.userId,
        username: acc.username,
        displayName: acc.displayName,
        role: acc.role,
        balanceVnd: walletRow ? walletRow.balance_vnd : INITIAL_WALLET_BALANCE_VND,
        hasWallet: Boolean(walletRow),
        updatedAt: walletRow?.updated_at ?? null,
        recentTransactions: txRows.map(mapCreditTx),
      });
    }
    return out;
  });
}

/**
 * Admin cấp thêm Credit vào ví Agent cho một user cụ thể.
 */
export async function adminGrantCreditToUser(
  adminToken: string,
  input: { userId?: string; amountVnd: number; note?: string },
): Promise<AgentWalletSummary> {
  await verifyAdminSession(adminToken, true);
  const uid = input.userId?.trim();
  if (!uid || uid === LEGACY_GUEST_AGENT_ID) {
    throw new ServiceError(
      "VALIDATION_ERROR",
      "Vui lòng chọn tài khoản thành viên hợp lệ để cấp Credit.",
      400,
    );
  }
  const cleanNote =
    input.note?.trim() || `Quản trị viên cấp ${formatVnd(Number(input.amountVnd) || 0)} vào Ví Credit`;
  return topUpWallet(uid, input.amountVnd, cleanNote);
}

/**
 * Nạp thêm Credit vào ví Agent (yêu cầu số nguyên dương).
 */
export async function topUpWallet(
  userId: string | undefined,
  amountVnd: number,
  note?: string,
): Promise<AgentWalletSummary> {
  const amount = Number(amountVnd);
  if (!Number.isFinite(amount) || !Number.isInteger(amount) || amount <= 0) {
    throw new ServiceError(
      "VALIDATION_ERROR",
      "Số tiền nạp ví phải là số nguyên dương lớn hơn 0.",
      400,
    );
  }

  const uid = requireAuthenticatedAgentUserId(userId);
  return withTransaction(async (db) => {
    const userExists = await db.get<{ id: string }>(
      "SELECT id FROM users WHERE id = ?",
      uid,
    );
    if (!userExists) {
      throw new ServiceError(
        "USER_NOT_FOUND",
        "Không tìm thấy tài khoản người dùng để cấp Credit.",
        404,
      );
    }
    const current = await ensureWalletInTx(db, uid);
    const now = new Date().toISOString();
    const newBalance = current.balanceVnd + amount;

    await db.run(
      "UPDATE agent_wallets SET balance_vnd = ?, updated_at = ? WHERE user_id = ?",
      newBalance,
      now,
      uid,
    );

    await db.run(
      `INSERT INTO agent_credit_transactions (
        id, user_id, amount_vnd, type, balance_after_vnd, reference_id, note, created_at
      ) VALUES (?, ?, ?, 'TOPUP', ?, NULL, ?, ?)`,
      `txn-${crypto.randomUUID().slice(0, 8)}`,
      uid,
      amount,
      newBalance,
      note?.trim() || "Nạp thêm Credit vào Ví Agent",
      now,
    );

    return ensureWalletInTx(db, uid);
  });
}

/**
 * Đảm bảo sản phẩm có báo giá đa nhà cung cấp và đánh giá mẫu trong Agent Commerce.
 */
export async function ensureProductMarketData(productId: string): Promise<void> {
  const db = await getDb();
  const product = await resolveActiveProductInTx(db, productId);
  const countRow = await db.get<{ cnt: number }>(
    "SELECT COUNT(*) as cnt FROM agent_offers WHERE product_id = ?",
    product.id,
  );
  if ((countRow?.cnt ?? 0) > 0) {
    return;
  }

  await withTransaction(async (txDb) => {
    const freshProduct = await resolveActiveProductInTx(txDb, product.id);
    await ensureProductMarketDataInTx(txDb, freshProduct);
  });
}

/**
 * So sánh và xếp hạng báo giá đa nhà cung cấp cho một sản phẩm theo tiêu chí ưu tiên.
 */
export async function compareProductOffers(
  productIdOrSlug: string,
  options?: {
    preference?: AgentPreference;
    minRating?: number;
    maxTotalVnd?: number | null;
  },
): Promise<AgentCompareOffersResult> {
  return withTransaction((db) =>
    compareProductOffersInTx(db, productIdOrSlug, options),
  );
}

/**
 * Đặt hàng thanh toán ngay bằng ví Credit (hỗ trợ idempotencyKey và đồng bộ vào bảng orders).
 */
export async function placeCreditOrder(input: {
  userId?: string;
  offerId: string;
  quantity?: number;
  idempotencyKey?: string;
  source?: "MANUAL_CREDIT" | "AUTO_RECURRING";
  ruleId?: string | null;
  decisionReason?: string;
  voucherCode?: string;
}): Promise<{
  order: AgentOrderSummary;
  idempotentReplay: boolean;
  walletBalanceVnd: number;
  mirroredOrderCode: string | null;
}> {
  return withTransaction((db) => placeCreditOrderInTx(db, input));
}

/**
 * Tạo lịch mua định kỳ tự động (Autonomous Replenishment Rule).
 */
export async function createRecurringRule(input: {
  userId?: string;
  productId: string;
  quantity?: number;
  intervalDays?: number;
  maxTotalVnd: number;
  minRating?: number;
  preference?: AgentPreference;
}): Promise<AgentRecurringRule> {
  const uid = requireAuthenticatedAgentUserId(input.userId);
  const quantity = input.quantity ?? 1;
  const intervalDays = input.intervalDays ?? 30;
  const maxTotalVnd = Number(input.maxTotalVnd);
  const minRating =
    input.minRating != null && Number.isFinite(Number(input.minRating))
      ? Number(input.minRating)
      : 4.2;
  const preference = normalizePreference(input.preference);

  if (!Number.isFinite(Number(quantity)) || !Number.isInteger(Number(quantity)) || quantity < 1) {
    throw new ServiceError("VALIDATION_ERROR", "Số lượng mỗi chu kỳ phải >= 1.", 400);
  }
  if (
    !Number.isFinite(Number(intervalDays)) ||
    !Number.isInteger(Number(intervalDays)) ||
    intervalDays < 1
  ) {
    throw new ServiceError("VALIDATION_ERROR", "Chu kỳ lặp lại phải >= 1 ngày.", 400);
  }
  if (!Number.isFinite(maxTotalVnd) || maxTotalVnd <= 0) {
    throw new ServiceError("VALIDATION_ERROR", "Ngân sách tối đa phải lớn hơn 0.", 400);
  }
  if (minRating < 0 || minRating > 5) {
    throw new ServiceError("VALIDATION_ERROR", "Mức đánh giá tối thiểu phải từ 0 đến 5.", 400);
  }

  return withTransaction(async (db) => {
    await resolveRealCustomerShippingInTx(db, uid);
    const product = await resolveActiveProductInTx(db, input.productId);
    await ensureProductMarketDataInTx(db, product);
    await ensureWalletInTx(db, uid);

    const ruleId = `rule-${crypto.randomUUID().slice(0, 8)}`;
    const now = new Date().toISOString();

    await db.run(
      `INSERT INTO agent_recurring_rules (
        id, user_id, product_id, quantity, interval_days, max_total_vnd, min_rating,
        preference, status, last_shop_id, last_total_vnd, last_run_at, next_run_at,
        cycle_count, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE', NULL, NULL, NULL, ?, 0, ?)`,
      ruleId,
      uid,
      product.id,
      Number(quantity),
      Number(intervalDays),
      Math.round(maxTotalVnd),
      minRating,
      preference,
      now,
      now,
    );

    await insertDecisionLogInTx(db, {
      userId: uid,
      ruleId,
      productId: product.id,
      action: "RULE_CREATED",
      reason: `Tạo lịch mua định kỳ ${product.name} x${quantity} mỗi ${intervalDays} ngày (trần ${formatVnd(maxTotalVnd)}, đánh giá >= ${minRating}★, ưu tiên ${PREFERENCE_LABELS[preference]}).`,
      createdAt: now,
    });

    const created = await fetchRecurringRuleById(db, ruleId);
    if (!created) {
      throw new ServiceError("INTERNAL_ERROR", "Không thể tạo lịch định kỳ.", 500);
    }
    return created;
  });
}

/**
 * Tạm dừng, kích hoạt lại hoặc hủy lịch mua định kỳ.
 */
export async function manageRecurringRule(
  ruleId: string,
  action: "pause" | "resume" | "cancel",
  userId?: string,
): Promise<AgentRecurringRule> {
  const cleanId = ruleId?.trim();
  if (!cleanId) {
    throw new ServiceError("VALIDATION_ERROR", "Thiếu mã lịch mua định kỳ (ruleId).", 400);
  }
  if (action !== "pause" && action !== "resume" && action !== "cancel") {
    throw new ServiceError("VALIDATION_ERROR", "Hành động không hợp lệ (pause | resume | cancel).", 400);
  }

  const callerUid = userId !== undefined ? requireAuthenticatedAgentUserId(userId) : null;

  const nextStatus =
    action === "pause" ? "PAUSED" : action === "resume" ? "ACTIVE" : "CANCELLED";
  const logAction =
    action === "pause"
      ? "RULE_PAUSED"
      : action === "resume"
        ? "RULE_RESUMED"
        : "RULE_CANCELLED";

  return withTransaction(async (db) => {
    const existing = await db.get<{
      id: string;
      user_id: string;
      product_id: string;
      status: string;
      next_run_at: string | null;
    }>("SELECT * FROM agent_recurring_rules WHERE id = ?", cleanId);

    if (!existing) {
      throw new ServiceError("RULE_NOT_FOUND", "Không tìm thấy lịch mua định kỳ.", 404);
    }
    if (callerUid && existing.user_id !== callerUid) {
      throw new ServiceError(
        "FORBIDDEN",
        "Bạn không có quyền thao tác lịch mua định kỳ này.",
        403,
      );
    }

    const now = new Date().toISOString();
    const nextRunAt =
      action === "resume" ? existing.next_run_at || now : existing.next_run_at;

    await db.run(
      "UPDATE agent_recurring_rules SET status = ?, next_run_at = ? WHERE id = ?",
      nextStatus,
      nextRunAt,
      cleanId,
    );

    await insertDecisionLogInTx(db, {
      userId: existing.user_id,
      ruleId: existing.id,
      productId: existing.product_id,
      action: logAction,
      reason:
        action === "pause"
          ? "Tạm dừng lịch mua định kỳ theo yêu cầu."
          : action === "resume"
            ? "Kích hoạt lại lịch mua định kỳ."
            : "Đã hủy lịch mua định kỳ.",
      createdAt: now,
    });

    const updated = await fetchRecurringRuleById(db, cleanId);
    if (!updated) {
      throw new ServiceError("RULE_NOT_FOUND", "Không tìm thấy lịch mua định kỳ.", 404);
    }
    return updated;
  });
}

/**
 * Liệt kê tất cả lịch mua định kỳ của userId kèm báo giá tốt nhất hiện tại.
 */
export async function listRecurringRules(
  userId?: string,
): Promise<AgentRecurringRule[]> {
  const uid = resolveAgentUserId(userId);
  return withTransaction(async (db) => {
    const rows = await db.all<RecurringRuleRow>(
      `SELECT r.*, p.name AS product_name, p.slug AS product_slug, p.primary_image,
              s.name AS last_shop_name
       FROM agent_recurring_rules r
       JOIN products p ON p.id = r.product_id
       LEFT JOIN agent_shops s ON s.id = r.last_shop_id
       WHERE r.user_id = ?
       ORDER BY r.created_at DESC, r.rowid DESC`,
      uid,
    );

    const out: AgentRecurringRule[] = [];
    for (const row of rows) {
      out.push(await mapRecurringRuleRow(db, row));
    }
    return out;
  });
}

/**
 * Thực thi một chu kỳ mua định kỳ (hỗ trợ chống lặp idempotency, tự đổi shop khi hết hàng,
 * và chốt chặn duyệt giá Price Drift Guard khi vượt trần ngân sách).
 */
export async function runRecurringCycle(
  ruleId: string,
  cycleKey?: string,
  userId?: string,
): Promise<AgentCycleResult> {
  const cleanId = ruleId?.trim();
  if (!cleanId) {
    throw new ServiceError("VALIDATION_ERROR", "Thiếu mã lịch mua định kỳ (ruleId).", 400);
  }
  const callerUid = userId !== undefined ? requireAuthenticatedAgentUserId(userId) : null;

  return withTransaction(async (db) => {
    const rule = await db.get<{
      id: string;
      user_id: string;
      product_id: string;
      quantity: number;
      interval_days: number;
      max_total_vnd: number;
      min_rating: number;
      preference: string;
      status: "ACTIVE" | "PAUSED" | "CANCELLED";
      last_shop_id: string | null;
      last_total_vnd: number | null;
      cycle_count: number;
    }>("SELECT * FROM agent_recurring_rules WHERE id = ?", cleanId);

    if (!rule) {
      throw new ServiceError("RULE_NOT_FOUND", "Không tìm thấy lịch mua định kỳ.", 404);
    }
    if (callerUid && rule.user_id !== callerUid) {
      throw new ServiceError(
        "FORBIDDEN",
        "Bạn không có quyền chạy chu kỳ lịch mua định kỳ này.",
        403,
      );
    }

    const now = new Date().toISOString();

    if (rule.status !== "ACTIVE") {
      const msg = `Bỏ qua chu kỳ vì lịch định kỳ đang ở trạng thái ${rule.status}.`;
      const decisionLog = await insertDecisionLogInTx(db, {
        userId: rule.user_id,
        ruleId: rule.id,
        productId: rule.product_id,
        action: "SKIPPED_INACTIVE",
        reason: msg,
        createdAt: now,
      });
      return {
        status: "SKIPPED_INACTIVE",
        order: null,
        decisionLog,
        idempotentReplay: false,
        switchedShop: false,
        message: msg,
      };
    }

    const effectiveCycleKey =
      cycleKey && cycleKey.trim()
        ? cycleKey.trim()
        : String(rule.cycle_count + 1);
    const idempotencyKey = `rule_${rule.id}_${effectiveCycleKey}`;

    const existingOrderRow = await db.get<AgentOrderJoinRow>(
      `SELECT o.*, p.name AS product_name, p.slug AS product_slug, s.name AS shop_name
       FROM agent_orders o
       JOIN products p ON p.id = o.product_id
       JOIN agent_shops s ON s.id = o.shop_id
       WHERE o.idempotency_key = ?`,
      idempotencyKey,
    );

    if (existingOrderRow) {
      const existingOrder = mapAgentOrderRow(existingOrderRow);
      const existingLogRow = await db.get<DecisionLogJoinRow>(
        `SELECT l.*, p.name AS product_name, s.name AS chosen_shop_name
         FROM agent_decision_logs l
         LEFT JOIN products p ON p.id = l.product_id
         LEFT JOIN agent_shops s ON s.id = l.chosen_shop_id
         WHERE l.order_id = ?
         ORDER BY l.created_at DESC, l.rowid DESC
         LIMIT 1`,
        existingOrder.id,
      );

      const decisionLog = existingLogRow
        ? mapDecisionLogRow(existingLogRow)
        : await insertDecisionLogInTx(db, {
            userId: rule.user_id,
            ruleId: rule.id,
            orderId: existingOrder.id,
            productId: rule.product_id,
            chosenShopId: existingOrder.shopId,
            chosenOfferId: existingOrder.offerId,
            action: "IDEMPOTENT_REPLAY",
            reason: `Phát hiện khóa chống trùng lặp (${idempotencyKey}), trả lại đơn ${existingOrder.orderCode}.`,
            createdAt: now,
          });

      return {
        status: "IDEMPOTENT_REPLAY",
        order: existingOrder,
        decisionLog,
        idempotentReplay: true,
        switchedShop: false,
        message: `Chu kỳ ${effectiveCycleKey} đã được xử lý trước đó (${existingOrder.orderCode}).`,
      };
    }

    const preference = normalizePreference(rule.preference);
    const comparison = await compareProductOffersInTx(db, rule.product_id, {
      preference,
      minRating: rule.min_rating,
      maxTotalVnd: rule.max_total_vnd,
    });

    const inStockAndRated = comparison.offers.filter(
      (o) => o.stock >= rule.quantity && o.meetsRating,
    );

    if (inStockAndRated.length === 0) {
      await db.run(
        "UPDATE agent_recurring_rules SET last_run_at = ? WHERE id = ?",
        now,
        rule.id,
      );

      const msg = `Không có nhà cung cấp nào đủ tồn kho (>= ${rule.quantity}) và đạt đánh giá >= ${rule.min_rating}★ cho ${comparison.product.name}.`;
      const decisionLog = await insertDecisionLogInTx(db, {
        userId: rule.user_id,
        ruleId: rule.id,
        productId: rule.product_id,
        action: "FAILED_NO_STOCK",
        reason: msg,
        createdAt: now,
      });
      return {
        status: "FAILED_NO_STOCK",
        order: null,
        decisionLog,
        idempotentReplay: false,
        switchedShop: false,
        message: msg,
      };
    }

    const withinBudgetOffers = inStockAndRated.filter(
      (o) => o.priceVnd * rule.quantity + o.shippingFeeVnd <= rule.max_total_vnd,
    );

    if (withinBudgetOffers.length === 0) {
      const candidate = inStockAndRated[0]!;
      const orderTotalVnd =
        candidate.priceVnd * rule.quantity + candidate.shippingFeeVnd;
      const orderId = `ago-${crypto.randomUUID().slice(0, 8)}`;
      const orderCode = await generateUniqueOrderCode(db);
      const reason = `Cảnh báo biến động giá (Price Drift Guard): báo giá tốt nhất từ ${candidate.shopName} có tổng ${formatVnd(orderTotalVnd)} vượt trần ngân sách ${formatVnd(rule.max_total_vnd)}. Chờ khách hàng duyệt thủ công (chưa trừ ví Credit).`;

      await db.run(
        `INSERT INTO agent_orders (
          id, order_code, user_id, product_id, offer_id, shop_id, quantity,
          unit_price_vnd, shipping_fee_vnd, total_vnd, status, source, rule_id,
          idempotency_key, decision_reason, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING_APPROVAL', 'AUTO_RECURRING', ?, ?, ?, ?)`,
        orderId,
        orderCode,
        rule.user_id,
        rule.product_id,
        candidate.offerId,
        candidate.shopId,
        rule.quantity,
        candidate.priceVnd,
        candidate.shippingFeeVnd,
        orderTotalVnd,
        rule.id,
        idempotencyKey,
        reason,
        now,
      );

      await db.run(
        "UPDATE agent_recurring_rules SET last_run_at = ? WHERE id = ?",
        now,
        rule.id,
      );

      const decisionLog = await insertDecisionLogInTx(db, {
        userId: rule.user_id,
        ruleId: rule.id,
        orderId,
        productId: rule.product_id,
        chosenShopId: candidate.shopId,
        chosenOfferId: candidate.offerId,
        action: "NEEDS_APPROVAL",
        reason,
        createdAt: now,
      });

      const pendingOrder = await fetchAgentOrderById(db, orderId);
      return {
        status: "PENDING_APPROVAL",
        order: pendingOrder,
        decisionLog,
        idempotentReplay: false,
        switchedShop: false,
        message: reason,
      };
    }

    const chosen = withinBudgetOffers[0]!;
    const orderTotalVnd = chosen.priceVnd * rule.quantity + chosen.shippingFeeVnd;
    const wallet = await ensureWalletInTx(db, rule.user_id);

    if (wallet.balanceVnd < orderTotalVnd) {
      await db.run(
        "UPDATE agent_recurring_rules SET last_run_at = ? WHERE id = ?",
        now,
        rule.id,
      );

      const msg = `Số dư ví Credit (${formatVnd(wallet.balanceVnd)}) không đủ để thanh toán đơn định kỳ ${formatVnd(orderTotalVnd)} tại ${chosen.shopName}.`;
      const decisionLog = await insertDecisionLogInTx(db, {
        userId: rule.user_id,
        ruleId: rule.id,
        productId: rule.product_id,
        chosenShopId: chosen.shopId,
        chosenOfferId: chosen.offerId,
        action: "FAILED_LOW_CREDIT",
        reason: msg,
        createdAt: now,
      });

      return {
        status: "FAILED_LOW_CREDIT",
        order: null,
        decisionLog,
        idempotentReplay: false,
        switchedShop: false,
        message: msg,
      };
    }

    const switchedShop = Boolean(
      rule.last_shop_id && rule.last_shop_id !== chosen.shopId,
    );

    let prevShopName = rule.last_shop_id ?? "";
    if (switchedShop && rule.last_shop_id) {
      const prevShop = await db.get<{ name: string }>(
        "SELECT name FROM agent_shops WHERE id = ?",
        rule.last_shop_id,
      );
      if (prevShop?.name) {
        prevShopName = prevShop.name;
      }
    }

    const decisionReason = switchedShop
      ? `Tự động chuyển nhà cung cấp từ ${prevShopName} -> ${chosen.shopName} cho chu kỳ #${rule.cycle_count + 1} (tổng ${formatVnd(orderTotalVnd)}, ${chosen.shopRating}★, điểm ${chosen.compositeScore}/100).`
      : `Tự động đặt hàng định kỳ chu kỳ #${rule.cycle_count + 1} tại ${chosen.shopName} (tổng ${formatVnd(orderTotalVnd)}, trong ngân sách ${formatVnd(rule.max_total_vnd)}).`;

    const placed = await placeCreditOrderInTx(db, {
      userId: rule.user_id,
      offerId: chosen.offerId,
      quantity: rule.quantity,
      idempotencyKey,
      source: "AUTO_RECURRING",
      ruleId: rule.id,
      decisionReason,
    });

    const nextRunAt = new Date(
      Date.now() + rule.interval_days * 86_400_000,
    ).toISOString();

    await db.run(
      `UPDATE agent_recurring_rules
       SET last_shop_id = ?, last_total_vnd = ?, last_run_at = ?, next_run_at = ?,
           cycle_count = cycle_count + 1
       WHERE id = ?`,
      chosen.shopId,
      orderTotalVnd,
      now,
      nextRunAt,
      rule.id,
    );

    const logRow = await db.get<{ id: string }>(
      `SELECT id FROM agent_decision_logs
       WHERE order_id = ?
       ORDER BY created_at DESC, rowid DESC
       LIMIT 1`,
      placed.order.id,
    );

    if (switchedShop && logRow) {
      await db.run(
        "UPDATE agent_decision_logs SET action = 'SWITCHED_SHOP', reason = ? WHERE id = ?",
        decisionReason,
        logRow.id,
      );
    }

    const decisionLog = logRow ? await fetchDecisionLogById(db, logRow.id) : null;

    return {
      status: switchedShop ? "SWITCHED_SHOP" : "ORDERED",
      order: placed.order,
      decisionLog,
      idempotentReplay: false,
      switchedShop,
      message: decisionReason,
    };
  });
}

/**
 * Phê duyệt đơn hàng đang chờ duyệt vượt ngân sách (PENDING_APPROVAL -> PAID).
 */
export async function approvePendingOrder(
  orderId: string,
  userId?: string,
): Promise<{
  order: AgentOrderSummary;
  walletBalanceVnd: number;
  mirroredOrderCode: string | null;
}> {
  const cleanOrderId = orderId?.trim();
  if (!cleanOrderId) {
    throw new ServiceError("VALIDATION_ERROR", "Thiếu mã đơn hàng cần duyệt.", 400);
  }

  return withTransaction(async (db) => {
    const orderRow = await db.get<{
      id: string;
      order_code: string;
      user_id: string;
      product_id: string;
      offer_id: string;
      shop_id: string;
      quantity: number;
      unit_price_vnd: number;
      shipping_fee_vnd: number;
      total_vnd: number;
      status: string;
      rule_id: string | null;
      decision_reason: string;
    }>(
      "SELECT * FROM agent_orders WHERE id = ? OR order_code = ?",
      cleanOrderId,
      cleanOrderId,
    );

    if (!orderRow) {
      throw new ServiceError("ORDER_NOT_FOUND", "Không tìm thấy đơn hàng Agent.", 404);
    }

    if (userId !== undefined) {
      const callerUid = requireAuthenticatedAgentUserId(userId);
      if (orderRow.user_id !== callerUid) {
        throw new ServiceError(
          "FORBIDDEN",
          "Bạn không có quyền phê duyệt đơn hàng này.",
          403,
        );
      }
    }

    await resolveRealCustomerShippingInTx(db, orderRow.user_id);

    if (orderRow.status !== "PENDING_APPROVAL") {
      throw new ServiceError(
        "INVALID_ORDER_STATUS",
        `Đơn hàng ${orderRow.order_code} hiện ở trạng thái ${orderRow.status}, không thể phê duyệt.`,
        409,
      );
    }

    const offerRow = await db.get<{
      id: string;
      stock: number;
      product_name: string;
      product_stock: number;
      shop_name: string;
    }>(
      `SELECT o.id, o.stock, p.name AS product_name, p.stock AS product_stock, s.name AS shop_name
       FROM agent_offers o
       JOIN products p ON p.id = o.product_id
       JOIN agent_shops s ON s.id = o.shop_id
       WHERE o.id = ?`,
      orderRow.offer_id,
    );

    if (!offerRow) {
      throw new ServiceError("OFFER_NOT_FOUND", "Không tìm thấy báo giá của đơn hàng.", 404);
    }

    if (offerRow.stock < orderRow.quantity) {
      throw new ServiceError(
        "OUT_OF_STOCK",
        `Nhà cung cấp ${offerRow.shop_name} chỉ còn ${offerRow.stock} sản phẩm trong kho.`,
        409,
      );
    }

    const wallet = await ensureWalletInTx(db, orderRow.user_id);
    if (wallet.balanceVnd < orderRow.total_vnd) {
      throw new ServiceError(
        "INSUFFICIENT_CREDIT",
        `Số dư ví Credit (${formatVnd(wallet.balanceVnd)}) không đủ để thanh toán ${formatVnd(orderRow.total_vnd)}.`,
        409,
      );
    }

    const now = new Date().toISOString();
    const newBalance = wallet.balanceVnd - orderRow.total_vnd;

    await db.run(
      "UPDATE agent_wallets SET balance_vnd = ?, updated_at = ? WHERE user_id = ?",
      newBalance,
      now,
      orderRow.user_id,
    );

    const offerUpdate = await db.run(
      "UPDATE agent_offers SET stock = stock - ?, updated_at = ? WHERE id = ? AND stock >= ?",
      orderRow.quantity,
      now,
      orderRow.offer_id,
      orderRow.quantity,
    );
    if (offerUpdate.changes === 0) {
      throw new ServiceError("OUT_OF_STOCK", "Tồn kho báo giá vừa hết.", 409);
    }

    if (offerRow.product_stock >= orderRow.quantity) {
      await db.run(
        "UPDATE products SET stock = stock - ?, updated_at = ? WHERE id = ? AND stock >= ?",
        orderRow.quantity,
        now,
        orderRow.product_id,
        orderRow.quantity,
      );
    }

    const approvalReason = `Khách hàng đã phê duyệt đơn vượt trần ngân sách (${formatVnd(orderRow.total_vnd)}) tại ${offerRow.shop_name}.`;

    await db.run(
      "UPDATE agent_orders SET status = 'PAID', decision_reason = ? WHERE id = ?",
      approvalReason,
      orderRow.id,
    );

    await db.run(
      `INSERT INTO agent_credit_transactions (
        id, user_id, amount_vnd, type, balance_after_vnd, reference_id, note, created_at
      ) VALUES (?, ?, ?, 'DEBIT', ?, ?, ?, ?)`,
      `txn-${crypto.randomUUID().slice(0, 8)}`,
      orderRow.user_id,
      -orderRow.total_vnd,
      newBalance,
      orderRow.id,
      `Phê duyệt & thanh toán đơn ${orderRow.order_code} (${offerRow.product_name} x${orderRow.quantity})`,
      now,
    );

    if (orderRow.rule_id) {
      const ruleRow = await db.get<{ interval_days: number }>(
        "SELECT interval_days FROM agent_recurring_rules WHERE id = ?",
        orderRow.rule_id,
      );
      const intervalDays = ruleRow?.interval_days ?? 30;
      const nextRunAt = new Date(
        Date.now() + intervalDays * 86_400_000,
      ).toISOString();

      await db.run(
        `UPDATE agent_recurring_rules
         SET last_shop_id = ?, last_total_vnd = ?, last_run_at = ?, next_run_at = ?,
             cycle_count = cycle_count + 1
         WHERE id = ?`,
        orderRow.shop_id,
        orderRow.total_vnd,
        now,
        nextRunAt,
        orderRow.rule_id,
      );
    }

    await insertDecisionLogInTx(db, {
      userId: orderRow.user_id,
      ruleId: orderRow.rule_id,
      orderId: orderRow.id,
      productId: orderRow.product_id,
      chosenShopId: orderRow.shop_id,
      chosenOfferId: orderRow.offer_id,
      action: "APPROVED_ORDER",
      reason: approvalReason,
      createdAt: now,
    });

    const mirroredOrderCode = await mirrorPaidOrderToMainOrdersInTx(db, {
      userId: orderRow.user_id,
      orderCode: orderRow.order_code,
      productId: orderRow.product_id,
      productName: offerRow.product_name,
      shopName: offerRow.shop_name,
      quantity: orderRow.quantity,
      unitPriceVnd: orderRow.unit_price_vnd,
      shippingFeeVnd: orderRow.shipping_fee_vnd,
      totalVnd: orderRow.total_vnd,
      decisionReason: approvalReason,
      createdAt: now,
    });

    const updatedOrder = await fetchAgentOrderById(db, orderRow.id);
    if (!updatedOrder) {
      throw new ServiceError("INTERNAL_ERROR", "Không thể đọc lại đơn hàng sau duyệt.", 500);
    }

    return {
      order: updatedOrder,
      walletBalanceVnd: newBalance,
      mirroredOrderCode,
    };
  });
}

/**
 * Mô phỏng biến động thị trường (tăng giá top offer hoặc hết hàng) để kiểm thử Agent.
 */
export async function simulateMarketChange(input: {
  offerId?: string;
  ruleId?: string;
  mode?: "raise_top_price" | "out_of_stock";
  factor?: number;
  newPriceVnd?: number;
  newStock?: number;
}): Promise<{
  offerId: string;
  priceVnd: number;
  stock: number;
  mode: string;
}> {
  const mode = input.mode ?? "raise_top_price";
  if (mode !== "raise_top_price" && mode !== "out_of_stock") {
    throw new ServiceError(
      "VALIDATION_ERROR",
      "Chế độ mô phỏng phải là raise_top_price hoặc out_of_stock.",
      400,
    );
  }

  return withTransaction(async (db) => {
    let targetOfferId = input.offerId?.trim() || "";

    if (!targetOfferId && input.ruleId?.trim()) {
      const rule = await db.get<{
        id: string;
        product_id: string;
        preference: string;
        min_rating: number;
        max_total_vnd: number;
      }>("SELECT * FROM agent_recurring_rules WHERE id = ?", input.ruleId.trim());

      if (!rule) {
        throw new ServiceError("RULE_NOT_FOUND", "Không tìm thấy lịch mua định kỳ.", 404);
      }

      const cmp = await compareProductOffersInTx(db, rule.product_id, {
        preference: normalizePreference(rule.preference),
        minRating: rule.min_rating,
        maxTotalVnd: rule.max_total_vnd,
      });
      targetOfferId =
        cmp.recommended?.offerId ??
        cmp.bestQualityInStock?.offerId ??
        cmp.offers[0]?.offerId ??
        "";
    }

    if (!targetOfferId) {
      throw new ServiceError(
        "VALIDATION_ERROR",
        "Vui lòng cung cấp offerId hoặc ruleId hợp lệ.",
        400,
      );
    }

    const offer = await db.get<{ id: string; price_vnd: number; stock: number }>(
      "SELECT id, price_vnd, stock FROM agent_offers WHERE id = ?",
      targetOfferId,
    );

    if (!offer) {
      throw new ServiceError("OFFER_NOT_FOUND", "Không tìm thấy báo giá cần mô phỏng.", 404);
    }

    const now = new Date().toISOString();
    let nextPrice = offer.price_vnd;
    let nextStock = offer.stock;

    if (mode === "out_of_stock") {
      nextStock =
        input.newStock != null && Number.isFinite(Number(input.newStock))
          ? Math.max(0, Math.floor(Number(input.newStock)))
          : 0;
      await db.run(
        "UPDATE agent_offers SET stock = ?, updated_at = ? WHERE id = ?",
        nextStock,
        now,
        offer.id,
      );
    } else {
      if (
        input.newPriceVnd != null &&
        Number.isFinite(Number(input.newPriceVnd)) &&
        Number(input.newPriceVnd) >= 0
      ) {
        nextPrice = Math.round(Number(input.newPriceVnd));
      } else {
        const factor =
          input.factor != null &&
          Number.isFinite(Number(input.factor)) &&
          Number(input.factor) > 0
            ? Number(input.factor)
            : 1.35;
        nextPrice = Math.max(
          1000,
          Math.round((offer.price_vnd * factor) / 1000) * 1000,
        );
      }
      await db.run(
        "UPDATE agent_offers SET price_vnd = ?, updated_at = ? WHERE id = ?",
        nextPrice,
        now,
        offer.id,
      );
    }

    return {
      offerId: offer.id,
      priceVnd: nextPrice,
      stock: nextStock,
      mode,
    };
  });
}

/**
 * Liệt kê danh sách đơn hàng Agent Commerce của userId.
 */
export async function listAgentOrders(
  userId?: string,
): Promise<AgentOrderSummary[]> {
  const uid = resolveAgentUserId(userId);
  const db = await getDb();
  const rows = await db.all<AgentOrderJoinRow>(
    `SELECT o.*, p.name AS product_name, p.slug AS product_slug, s.name AS shop_name
     FROM agent_orders o
     JOIN products p ON p.id = o.product_id
     JOIN agent_shops s ON s.id = o.shop_id
     WHERE o.user_id = ?
     ORDER BY o.created_at DESC, o.rowid DESC`,
    uid,
  );

  return rows.map(mapAgentOrderRow);
}

/**
 * Liệt kê nhật ký quyết định AI Agent của userId.
 */
export async function listAgentDecisionLogs(
  userId?: string,
): Promise<AgentDecisionLog[]> {
  const uid = resolveAgentUserId(userId);
  const db = await getDb();
  const rows = await db.all<DecisionLogJoinRow>(
    `SELECT l.*, p.name AS product_name, s.name AS chosen_shop_name
     FROM agent_decision_logs l
     LEFT JOIN products p ON p.id = l.product_id
     LEFT JOIN agent_shops s ON s.id = l.chosen_shop_id
     WHERE l.user_id = ?
     ORDER BY l.created_at DESC, l.rowid DESC
     LIMIT 100`,
    uid,
  );

  return rows.map(mapDecisionLogRow);
}
