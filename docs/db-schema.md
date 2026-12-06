# Database Schema & Index Design — QACW (SQLite / `node:sqlite`)

Database path: `data/qacw.db` (WAL mode + `foreign_keys = ON`).

## 1. Tables & Constraints

### `users`
- `id TEXT PRIMARY KEY`
- `username TEXT NOT NULL UNIQUE`
- `password_hash TEXT NOT NULL` (salted `scrypt` hash)
- `display_name TEXT NOT NULL`
- `role TEXT NOT NULL CHECK (role IN ('ADMIN', 'STAFF'))`
- `is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1))`
- `created_at TEXT NOT NULL`, `updated_at TEXT NOT NULL`

### `product_embeddings`
- `id TEXT PRIMARY KEY`
- `product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE`
- `content_hash TEXT NOT NULL`
- `chunk_text TEXT NOT NULL`
- `embedding_json TEXT NOT NULL`
- `provider TEXT NOT NULL CHECK (provider IN ('gemini', 'local-ngram'))`
- `model_name TEXT NOT NULL`
- `dimensions INTEGER NOT NULL CHECK (dimensions > 0)`
- `updated_at TEXT NOT NULL`

### `products`
- `id TEXT PRIMARY KEY`
- `slug TEXT NOT NULL UNIQUE`
- `name TEXT NOT NULL`
- `latin_name TEXT NOT NULL`
- `category TEXT NOT NULL` (`CHECK (category IN ('Cao Dược Liệu', 'Rượu Dược Tửu', 'Trầm Hương', 'Trang Sức & Pháp Khí'))`)
- `price_vnd INTEGER NOT NULL CHECK (price_vnd >= 0)`
- `original_price_vnd INTEGER CHECK (original_price_vnd IS NULL OR original_price_vnd >= price_vnd)`
- `weight_label TEXT NOT NULL`
- `short_desc TEXT NOT NULL`
- `primary_image TEXT NOT NULL`
- `gallery_json TEXT NOT NULL` (JSON array of image URLs)
- `specs_json TEXT NOT NULL` (JSON array of `{ label, value }`)
- `details_json TEXT NOT NULL` (JSON array of `{ title, content, defaultOpen }`)
- `faqs_json TEXT NOT NULL` (JSON array of `{ question, answer, defaultOpen }`)
- `related_slugs_json TEXT NOT NULL` (JSON array of slugs)
- `has_video INTEGER NOT NULL DEFAULT 0 CHECK (has_video IN (0, 1))`
- `video_title TEXT`
- `video_url TEXT`
- `stock INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0)`
- `is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1))`
- `created_at TEXT NOT NULL`
- `updated_at TEXT NOT NULL`

### `orders`
- `id TEXT PRIMARY KEY`
- `order_code TEXT NOT NULL UNIQUE` (`QACW-YYYYMMDD-XXXX`)
- `channel TEXT NOT NULL CHECK (channel IN ('Web', 'Zalo', 'AI MCP'))`
- `customer_name TEXT NOT NULL`
- `customer_phone TEXT NOT NULL`
- `shipping_address TEXT NOT NULL`
- `items_summary TEXT NOT NULL`
- `total_vnd INTEGER NOT NULL CHECK (total_vnd >= 0)`
- `payment_method TEXT NOT NULL CHECK (payment_method IN ('COD', 'BANK_TRANSFER'))`
- `payment_status TEXT NOT NULL CHECK (payment_status IN ('unpaid', 'deposit_500k', 'paid'))`
- `order_status TEXT NOT NULL CHECK (order_status IN ('new', 'confirmed', 'shipping', 'completed', 'cancelled'))`
- `note TEXT NOT NULL DEFAULT ''`
- `created_at TEXT NOT NULL`
- `updated_at TEXT NOT NULL`

### `order_items`
- `id TEXT PRIMARY KEY`
- `order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE`
- `product_id TEXT NOT NULL REFERENCES products(id) ON DELETE RESTRICT`
- `product_name TEXT NOT NULL`
- `unit_price_vnd INTEGER NOT NULL CHECK (unit_price_vnd >= 0)`
- `quantity INTEGER NOT NULL CHECK (quantity > 0)`
- `subtotal_vnd INTEGER NOT NULL CHECK (subtotal_vnd >= 0)`

### `mcp_logs`
- `id TEXT PRIMARY KEY`
- `tool_name TEXT NOT NULL`
- `request_summary TEXT NOT NULL`
- `response_status TEXT NOT NULL CHECK (response_status IN ('OK', 'ERROR'))`
- `duration_ms INTEGER NOT NULL CHECK (duration_ms >= 0)`
- `created_at TEXT NOT NULL`

## 2. Index Optimization Strategy

| Index Name | Table & Columns | Mapped Backend Function(s) | Purpose |
|---|---|---|---|
| `idx_products_slug` | `products(slug)` (UNIQUE) | `getProductBySlug` | O(log N) lookup cho trang `/san-pham/[slug]` |
| `idx_products_active_category_video` | `products(is_active, category, has_video)` | `listProducts` | Phục vụ lọc danh mục + `Chỉ xem có Video` trên storefront |
| `idx_orders_order_code` | `orders(order_code)` (UNIQUE) | `lookupOrderPublic`, `listAdminOrders` | Tra cứu chính xác theo mã đơn `QACW-...` |
| `idx_orders_phone` | `orders(customer_phone)` | `lookupOrderPublic`, `listAdminOrders` | Tăng tốc xác minh SĐT khi tra cứu đơn và tìm khách trong Admin |
| `idx_orders_status_created` | `orders(order_status, created_at DESC)` | `listAdminOrders`, `exportOrdersCsv` | Lọc trạng thái + sắp xếp đơn mới nhất trong Admin không cần full sort |
| `idx_orders_channel` | `orders(channel)` | `getDashboardKpis` | Thống kê nhanh số đơn theo kênh (`Web`, `Zalo`, `AI MCP`) |
| `idx_order_items_order_id` | `order_items(order_id)` | `lookupOrderPublic`, `listAdminOrders` | Join lấy chi tiết item theo đơn |
| `idx_mcp_logs_created` | `mcp_logs(created_at DESC)` | `getMcpConsoleStatus` | Hiển thị log MCP mới nhất |

## 3. Transaction Boundaries
- `createOrder` runs inside `BEGIN IMMEDIATE ... COMMIT` (`ROLLBACK` on any error):
  1. Validates every `productId` exists (`is_active = 1`) and `stock >= quantity`.
  2. Computes `unit_price_vnd` and `total_vnd` strictly from `products.price_vnd` in DB (never trusts client prices).
  3. Inserts `orders`, inserts `order_items`, and executes `UPDATE products SET stock = stock - ? WHERE id = ? AND stock >= ?`.
