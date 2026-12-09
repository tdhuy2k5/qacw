export const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL UNIQUE,
  email TEXT NOT NULL DEFAULT '',
  password_hash TEXT NOT NULL,
  display_name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('ADMIN', 'STAFF', 'CUSTOMER')),
  phone TEXT NOT NULL DEFAULT '',
  shipping_address TEXT NOT NULL DEFAULT '',
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS user_addresses (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  label TEXT NOT NULL DEFAULT 'Nhà riêng',
  recipient_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  province TEXT NOT NULL,
  district TEXT NOT NULL,
  ward TEXT NOT NULL DEFAULT '',
  street_address TEXT NOT NULL,
  full_address TEXT NOT NULL,
  lat REAL,
  lng REAL,
  is_default INTEGER NOT NULL DEFAULT 0 CHECK (is_default IN (0, 1)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS products (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  latin_name TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('Pad Mini 26x21', 'Pad Cỡ Trung 45x40', 'Pad Deskmat 80x30', 'Pad Gaming Pro 90x40')),
  price_vnd INTEGER NOT NULL CHECK (price_vnd >= 0),
  original_price_vnd INTEGER CHECK (original_price_vnd IS NULL OR original_price_vnd >= price_vnd),
  weight_label TEXT NOT NULL,
  short_desc TEXT NOT NULL,
  primary_image TEXT NOT NULL,
  gallery_json TEXT NOT NULL,
  specs_json TEXT NOT NULL,
  details_json TEXT NOT NULL,
  faqs_json TEXT NOT NULL,
  related_slugs_json TEXT NOT NULL,
  has_video INTEGER NOT NULL DEFAULT 0 CHECK (has_video IN (0, 1)),
  video_title TEXT,
  video_url TEXT,
  stock INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS product_embeddings (
  id TEXT PRIMARY KEY,
  product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  content_hash TEXT NOT NULL,
  chunk_text TEXT NOT NULL,
  embedding_json TEXT NOT NULL,
  provider TEXT NOT NULL CHECK (provider IN ('gemini', 'local-ngram')),
  model_name TEXT NOT NULL,
  dimensions INTEGER NOT NULL CHECK (dimensions > 0),
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  order_code TEXT NOT NULL UNIQUE,
  user_id TEXT,
  channel TEXT NOT NULL CHECK (channel IN ('Web', 'Zalo', 'AI MCP')),
  customer_name TEXT NOT NULL,
  customer_phone TEXT NOT NULL,
  shipping_address TEXT NOT NULL,
  items_summary TEXT NOT NULL,
  discount_vnd INTEGER NOT NULL DEFAULT 0 CHECK (discount_vnd >= 0),
  voucher_code TEXT,
  total_vnd INTEGER NOT NULL CHECK (total_vnd >= 0),
  payment_method TEXT NOT NULL CHECK (payment_method IN ('COD', 'BANK_TRANSFER')),
  payment_status TEXT NOT NULL CHECK (payment_status IN ('unpaid', 'deposit_500k', 'paid')),
  order_status TEXT NOT NULL CHECK (order_status IN ('new', 'confirmed', 'shipping', 'completed', 'cancelled')),
  note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS order_items (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_id TEXT NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
  product_name TEXT NOT NULL,
  unit_price_vnd INTEGER NOT NULL CHECK (unit_price_vnd >= 0),
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  subtotal_vnd INTEGER NOT NULL CHECK (subtotal_vnd >= 0)
);

CREATE TABLE IF NOT EXISTS mcp_logs (
  id TEXT PRIMARY KEY,
  tool_name TEXT NOT NULL,
  request_summary TEXT NOT NULL,
  response_status TEXT NOT NULL CHECK (response_status IN ('OK', 'ERROR')),
  duration_ms INTEGER NOT NULL CHECK (duration_ms >= 0),
  created_at TEXT NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_users_username ON users(username);
CREATE INDEX IF NOT EXISTS idx_user_addresses_user_id ON user_addresses(user_id, is_default DESC, updated_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS idx_products_slug ON products(slug);
CREATE INDEX IF NOT EXISTS idx_products_active_category_video ON products(is_active, category, has_video);
CREATE UNIQUE INDEX IF NOT EXISTS idx_product_embeddings_product_id ON product_embeddings(product_id);
CREATE INDEX IF NOT EXISTS idx_product_embeddings_provider ON product_embeddings(provider);
CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_order_code ON orders(order_code);
CREATE INDEX IF NOT EXISTS idx_orders_phone ON orders(customer_phone);
CREATE INDEX IF NOT EXISTS idx_orders_status_created ON orders(order_status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_channel ON orders(channel);
CREATE INDEX IF NOT EXISTS idx_order_items_order_id ON order_items(order_id);
CREATE INDEX IF NOT EXISTS idx_mcp_logs_created ON mcp_logs(created_at DESC);

CREATE TABLE IF NOT EXISTS agent_wallets (
  user_id TEXT PRIMARY KEY,
  balance_vnd INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS agent_credit_transactions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  amount_vnd INTEGER NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('TOPUP', 'DEBIT', 'REFUND')),
  balance_after_vnd INTEGER NOT NULL,
  reference_id TEXT,
  note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS agent_shops (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  rating REAL NOT NULL,
  on_time_rate REAL NOT NULL,
  trust_score REAL NOT NULL,
  verified INTEGER NOT NULL DEFAULT 1 CHECK (verified IN (0, 1)),
  base_shipping_fee_vnd INTEGER NOT NULL,
  location TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS agent_offers (
  id TEXT PRIMARY KEY,
  product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  shop_id TEXT NOT NULL REFERENCES agent_shops(id),
  price_vnd INTEGER NOT NULL CHECK (price_vnd >= 0),
  shipping_fee_vnd INTEGER NOT NULL CHECK (shipping_fee_vnd >= 0),
  stock INTEGER NOT NULL CHECK (stock >= 0),
  delivery_days INTEGER NOT NULL CHECK (delivery_days >= 1),
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS agent_reviews (
  id TEXT PRIMARY KEY,
  product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  shop_id TEXT NOT NULL REFERENCES agent_shops(id),
  author TEXT NOT NULL,
  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment TEXT NOT NULL,
  verified_purchase INTEGER NOT NULL DEFAULT 1 CHECK (verified_purchase IN (0, 1)),
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS agent_recurring_rules (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  quantity INTEGER NOT NULL DEFAULT 1 CHECK (quantity > 0),
  interval_days INTEGER NOT NULL DEFAULT 30 CHECK (interval_days > 0),
  max_total_vnd INTEGER NOT NULL CHECK (max_total_vnd > 0),
  min_rating REAL NOT NULL DEFAULT 4.2,
  preference TEXT NOT NULL DEFAULT 'balanced',
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'PAUSED', 'CANCELLED')),
  last_shop_id TEXT,
  last_total_vnd INTEGER,
  last_run_at TEXT,
  next_run_at TEXT,
  cycle_count INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS agent_orders (
  id TEXT PRIMARY KEY,
  order_code TEXT NOT NULL,
  user_id TEXT NOT NULL,
  product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  offer_id TEXT NOT NULL REFERENCES agent_offers(id),
  shop_id TEXT NOT NULL REFERENCES agent_shops(id),
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  unit_price_vnd INTEGER NOT NULL CHECK (unit_price_vnd >= 0),
  shipping_fee_vnd INTEGER NOT NULL CHECK (shipping_fee_vnd >= 0),
  discount_vnd INTEGER NOT NULL DEFAULT 0 CHECK (discount_vnd >= 0),
  voucher_code TEXT,
  total_vnd INTEGER NOT NULL CHECK (total_vnd >= 0),
  status TEXT NOT NULL CHECK (status IN ('PAID', 'PENDING_APPROVAL', 'CANCELLED')),
  source TEXT NOT NULL CHECK (source IN ('MANUAL_CREDIT', 'AUTO_RECURRING')),
  rule_id TEXT,
  idempotency_key TEXT UNIQUE,
  decision_reason TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS agent_decision_logs (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  rule_id TEXT,
  order_id TEXT,
  product_id TEXT,
  chosen_shop_id TEXT,
  chosen_offer_id TEXT,
  action TEXT NOT NULL,
  reason TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS vouchers (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL DEFAULT '',
  discount_type TEXT NOT NULL CHECK (discount_type IN ('PERCENT', 'FIXED')),
  discount_value INTEGER NOT NULL CHECK (discount_value > 0),
  max_discount_vnd INTEGER CHECK (max_discount_vnd IS NULL OR max_discount_vnd >= 0),
  min_order_vnd INTEGER NOT NULL DEFAULT 0 CHECK (min_order_vnd >= 0),
  is_used INTEGER NOT NULL DEFAULT 0 CHECK (is_used IN (0, 1)),
  used_by_user_id TEXT,
  used_order_code TEXT,
  used_at TEXT,
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  expires_at TEXT,
  note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_agent_credit_tx_user ON agent_credit_transactions(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_agent_offers_product ON agent_offers(product_id);
CREATE INDEX IF NOT EXISTS idx_agent_reviews_product ON agent_reviews(product_id);
CREATE INDEX IF NOT EXISTS idx_agent_rules_user ON agent_recurring_rules(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_agent_orders_user ON agent_orders(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_agent_logs_user ON agent_decision_logs(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_vouchers_status_created ON vouchers(is_used, is_active, created_at DESC);

CREATE TABLE IF NOT EXISTS custom_pad_orders (
  id TEXT PRIMARY KEY,
  request_code TEXT NOT NULL UNIQUE,
  user_id TEXT,
  buyer_name TEXT NOT NULL,
  customer_name TEXT NOT NULL,
  customer_phone TEXT NOT NULL,
  shipping_address TEXT NOT NULL,
  width_cm INTEGER NOT NULL CHECK (width_cm >= 15 AND width_cm <= 160),
  height_cm INTEGER NOT NULL CHECK (height_cm >= 15 AND height_cm <= 100),
  size_code TEXT NOT NULL,
  size_label TEXT NOT NULL,
  image_data TEXT NOT NULL,
  quoted_price_vnd INTEGER CHECK (quoted_price_vnd IS NULL OR quoted_price_vnd >= 0),
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'quoted', 'confirmed', 'printing', 'completed', 'cancelled')),
  note TEXT NOT NULL DEFAULT '',
  source_config_id TEXT,
  copies_count INTEGER NOT NULL DEFAULT 0 CHECK (copies_count >= 0),
  is_public INTEGER NOT NULL DEFAULT 1 CHECK (is_public IN (0, 1)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_custom_pad_orders_public_created
  ON custom_pad_orders(is_public, created_at DESC);
`;
