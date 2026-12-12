export type UserRole = "ADMIN" | "STAFF" | "CUSTOMER";
export type Role = "PUBLIC" | UserRole;

export interface AdminUserItem {
  id: string;
  username: string;
  email: string;
  displayName: string;
  role: UserRole;
  phone: string;
  shippingAddress: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface UserAddressItem {
  id: string;
  userId: string;
  label: string;
  recipientName: string;
  phone: string;
  province: string;
  district: string;
  ward: string;
  streetAddress: string;
  fullAddress: string;
  lat: number | null;
  lng: number | null;
  isDefault: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface UserSession {
  authenticated: boolean;
  userId: string | null;
  username: string | null;
  email: string;
  role: UserRole | null;
  displayName: string | null;
  adminName?: string | null;
  phone: string;
  shippingAddress: string;
  addresses: UserAddressItem[];
}

export type ProductCategory = "Pad Mini";

export type OrderChannel = "Web" | "Zalo" | "AI MCP";
export type PaymentMethod = "COD" | "BANK_TRANSFER";
export type CheckoutPaymentMethod = PaymentMethod | "CREDIT_WALLET";
export type PaymentStatus = "unpaid" | "deposit_500k" | "paid";
export type OrderStatus = "new" | "confirmed" | "shipping" | "completed" | "cancelled";

export interface ProductSpec {
  label: string;
  value: string;
}

export interface ProductDetailSection {
  title: string;
  content: string;
  defaultOpen?: boolean;
}

export interface ProductFaq {
  question: string;
  answer: string;
  defaultOpen?: boolean;
}

export interface ProductSummary {
  id: string;
  slug: string;
  name: string;
  latinName: string;
  category: ProductCategory;
  priceVnd: number;
  originalPriceVnd: number | null;
  weightLabel: string;
  shortDesc: string;
  primaryImage: string;
  hasVideo: boolean;
  videoTitle: string | null;
  videoUrl: string | null;
  stock: number;
  isActive: boolean;
}

export interface ProductDetail extends ProductSummary {
  galleryImages: string[];
  specs: ProductSpec[];
  details: ProductDetailSection[];
  faqs: ProductFaq[];
  relatedSlugs: string[];
}

export interface ProductDetailResult {
  product: ProductDetail;
  relatedProducts: ProductSummary[];
}

export interface OrderItemInput {
  productId: string;
  quantity: number;
}

export interface CreateOrderInput {
  customerName: string;
  customerPhone: string;
  shippingAddress: string;
  paymentMethod: CheckoutPaymentMethod;
  items: OrderItemInput[];
  channel?: OrderChannel;
  note?: string;
  userId?: string;
  voucherCode?: string;
}

export interface OrderSummary {
  id: string;
  orderCode: string;
  channel: OrderChannel;
  customerName: string;
  customerPhoneMasked: string;
  customerPhoneRaw?: string;
  shippingAddress: string;
  itemsSummary: string;
  discountVnd?: number;
  voucherCode?: string | null;
  totalVnd: number;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  orderStatus: OrderStatus;
  note: string;
  createdAt: string;
  updatedAt: string;
  walletBalanceVnd?: number;
}

export interface OrderPublicStatus {
  orderCode: string;
  channel: OrderChannel;
  customerName: string;
  customerPhoneMasked: string;
  itemsSummary: string;
  discountVnd?: number;
  voucherCode?: string | null;
  totalVnd: number;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  orderStatus: OrderStatus;
  createdAt: string;
  items: Array<{
    productName: string;
    quantity: number;
    unitPriceVnd: number;
    subtotalVnd: number;
  }>;
}

export interface AdminKpis {
  totalOrders: number;
  webOrders: number;
  zaloOrders: number;
  aiOrders: number;
  totalRevenueVnd: number;
}

export interface PaginatedOrders {
  items: OrderSummary[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface UpsertProductInput {
  id?: string;
  slug: string;
  name: string;
  latinName: string;
  category: ProductCategory;
  priceVnd: number;
  originalPriceVnd?: number | null;
  weightLabel: string;
  shortDesc: string;
  primaryImage?: string;
  stock: number;
  hasVideo: boolean;
  videoTitle?: string | null;
  videoUrl?: string | null;
  isActive: boolean;
}

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

export interface AiQuickOrderInput {
  customerName: string;
  customerPhone: string;
  shippingAddress: string;
  paymentMethod?: CheckoutPaymentMethod;
  note?: string;
  items: OrderItemInput[];
  voucherCode?: string;
}

export interface AiOrderDraftItem {
  productId: string;
  slug: string;
  name: string;
  unitPriceVnd: number;
  quantity: number;
  subtotalVnd: number;
  primaryImage: string;
}

export interface AiOrderDraft {
  items: AiOrderDraftItem[];
  subtotalVnd: number;
  voucherCode: string | null;
  discountVnd: number;
  totalVnd: number;
  paymentMethod: CheckoutPaymentMethod;
  customerName: string;
  customerPhone: string;
  shippingAddress: string;
  note: string;
  walletBalanceVnd?: number;
  walletSufficient?: boolean;
  missingFields: string[];
}

export interface AiChatResponse {
  reply: string;
  suggestedProducts: ProductSummary[];
  createdOrderCode?: string;
  createdOrder?: OrderSummary;
  orderDraft?: AiOrderDraft;
  mcpToolUsed?: string;
  ragMode?: "gemini-rag" | "mcp-order";
  comparison?: AgentCompareOffersResult;
  agentOrder?: AgentOrderSummary;
  mcpToolsCalled?: string[];
}

export interface RagIndexStatus {
  geminiConfigured: boolean;
  chatModel: string;
  embeddingModel: string;
  totalActiveProducts: number;
  totalEmbeddings: number;
  geminiEmbeddings: number;
  localEmbeddings: number;
  lastSyncedAt: string | null;
}

export interface McpToolInfo {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
}

export interface McpLogItem {
  id: string;
  toolName: string;
  requestSummary: string;
  responseStatus: "OK" | "ERROR";
  durationMs: number;
  createdAt: string;
}

export interface McpConsoleStatus {
  endpoint: string;
  protocol: string;
  tools: McpToolInfo[];
  recentLogs: McpLogItem[];
  ragStatus: RagIndexStatus;
}

export interface ApiErrorPayload {
  code: string;
  message: string;
}

export type AgentPreference = "balanced" | "cheapest" | "highest_trust" | "fastest";

export interface AgentShop {
  id: string;
  name: string;
  rating: number;
  onTimeRate: number;
  trustScore: number;
  verified: boolean;
  baseShippingFeeVnd: number;
  location: string;
}

export interface AgentOfferComparisonItem {
  offerId: string;
  productId: string;
  shopId: string;
  shopName: string;
  shopLocation: string;
  verified: boolean;
  shopRating: number;
  onTimeRate: number;
  trustScore: number;
  priceVnd: number;
  shippingFeeVnd: number;
  totalVnd: number;
  stock: number;
  deliveryDays: number;
  inStock: boolean;
  meetsRating: boolean;
  withinBudget: boolean;
  eligible: boolean;
  compositeScore: number;
  rank: number;
}

export interface AgentReviewItem {
  id: string;
  productId: string;
  shopId: string;
  shopName: string;
  author: string;
  rating: number;
  comment: string;
  verifiedPurchase: boolean;
  createdAt: string;
}

export interface AgentCompareOffersResult {
  product: ProductSummary;
  preference: AgentPreference;
  minRating: number;
  maxTotalVnd: number | null;
  offers: AgentOfferComparisonItem[];
  recommended: AgentOfferComparisonItem | null;
  bestQualityInStock: AgentOfferComparisonItem | null;
  runnerUp: AgentOfferComparisonItem | null;
  explanation: string;
  reviews: AgentReviewItem[];
}

export interface AgentCreditTransaction {
  id: string;
  userId: string;
  amountVnd: number;
  type: "TOPUP" | "DEBIT" | "REFUND";
  balanceAfterVnd: number;
  referenceId: string | null;
  note: string;
  createdAt: string;
}

export interface AgentWalletSummary {
  authenticated?: boolean;
  userId: string | null;
  balanceVnd: number;
  updatedAt: string | null;
  transactions: AgentCreditTransaction[];
}

export interface AgentRecurringRule {
  id: string;
  userId: string;
  productId: string;
  productName: string;
  productSlug: string;
  primaryImage: string;
  quantity: number;
  intervalDays: number;
  maxTotalVnd: number;
  minRating: number;
  preference: AgentPreference;
  status: "ACTIVE" | "PAUSED" | "CANCELLED";
  lastShopId: string | null;
  lastShopName: string | null;
  lastTotalVnd: number | null;
  lastRunAt: string | null;
  nextRunAt: string | null;
  cycleCount: number;
  createdAt: string;
  currentBestOffer: AgentOfferComparisonItem | null;
}

export interface AgentOrderSummary {
  id: string;
  orderCode: string;
  userId: string;
  productId: string;
  productName: string;
  productSlug: string;
  offerId: string;
  shopId: string;
  shopName: string;
  quantity: number;
  unitPriceVnd: number;
  shippingFeeVnd: number;
  discountVnd?: number;
  voucherCode?: string | null;
  totalVnd: number;
  status: "PAID" | "PENDING_APPROVAL" | "CANCELLED";
  source: "MANUAL_CREDIT" | "AUTO_RECURRING";
  ruleId: string | null;
  idempotencyKey: string | null;
  decisionReason: string;
  createdAt: string;
}

export interface AgentDecisionLog {
  id: string;
  userId: string;
  ruleId: string | null;
  orderId: string | null;
  productId: string | null;
  productName: string | null;
  chosenShopId: string | null;
  chosenShopName: string | null;
  chosenOfferId: string | null;
  action: string;
  reason: string;
  createdAt: string;
}

export interface AgentCycleResult {
  status:
    | "ORDERED"
    | "SWITCHED_SHOP"
    | "PENDING_APPROVAL"
    | "FAILED_NO_STOCK"
    | "FAILED_LOW_CREDIT"
    | "SKIPPED_INACTIVE"
    | "IDEMPOTENT_REPLAY";
  order: AgentOrderSummary | null;
  decisionLog: AgentDecisionLog | null;
  idempotentReplay: boolean;
  switchedShop: boolean;
  message: string;
}

export type VoucherDiscountType = "PERCENT" | "FIXED";

export interface VoucherItem {
  id: string;
  code: string;
  title: string;
  discountType: VoucherDiscountType;
  discountValue: number;
  maxDiscountVnd: number | null;
  minOrderVnd: number;
  isUsed: boolean;
  usedByUserId: string | null;
  usedOrderCode: string | null;
  usedAt: string | null;
  isActive: boolean;
  expiresAt: string | null;
  note: string;
  createdAt: string;
  updatedAt: string;
}

export interface GenerateVoucherInput {
  code?: string;
  prefix?: string;
  title?: string;
  discountType: VoucherDiscountType;
  discountValue: number;
  maxDiscountVnd?: number | null;
  minOrderVnd?: number;
  expiresAt?: string | null;
  isActive?: boolean;
  note?: string;
}

export interface VoucherPreviewResult {
  voucher: VoucherItem;
  subtotalVnd: number;
  discountVnd: number;
  finalTotalVnd: number;
}

export type CustomPadSizeCode = string;
export type CustomPadOrderStatus =
  | "new"
  | "quoted"
  | "confirmed"
  | "printing"
  | "completed"
  | "cancelled";

export interface CustomPadQuickSize {
  code: string;
  label: string;
  widthCm: number;
  heightCm: number;
  priceVnd: number;
}

export interface CustomPadConfigItem {
  id: string;
  requestCode: string;
  buyerName: string;
  widthCm: number;
  heightCm: number;
  sizeCode: string;
  sizeLabel: string;
  imageData: string;
  quotedPriceVnd: number | null;
  status: CustomPadOrderStatus;
  sourceConfigId: string | null;
  copiesCount: number;
  isPublic: boolean;
  createdAt: string;
}

export interface AdminCustomPadOrderItem extends CustomPadConfigItem {
  customerName: string;
  customerPhone: string;
  shippingAddress: string;
  note: string;
  updatedAt: string;
}

export interface CreateCustomPadOrderInput {
  widthCm?: number;
  heightCm?: number;
  sizeCode?: string;
  imageData: string;
  sourceConfigId?: string | null;
  customerName: string;
  customerPhone: string;
  shippingAddress: string;
  note?: string;
  userId?: string | null;
}
