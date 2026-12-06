---
status: final
project: QACW — Trường Sơn Bảo Các
---

# ARCHITECTURE SPINE — QACW Storefront & Admin

## 1. Tech Stack & Runtime Invariants
- **Framework:** Next.js 16 (App Router) + React 19 + TypeScript (`strict: true`).
- **Styling:** Tailwind CSS v4 (`@tailwindcss/postcss`) với bộ design tokens *Imperial Botanical Heritage* (`#fcf9f2` background, `#011209` / `#14281d` primary, `#7b5900` / `#c89b3c` secondary gold, `Playfair Display`, `Be Vietnam Pro`, `JetBrains Mono`).
- **Persistence (SQLite Local DB):** Sử dụng `node:sqlite` (`DatabaseSync`) kết nối tới `data/qacw.db` (được khai báo `serverExternalPackages: ["node:sqlite"]` trong `next.config.mjs`). Khởi tạo schema & index tự động (`CREATE TABLE IF NOT EXISTS`, `CREATE INDEX IF NOT EXISTS`) và seed dữ liệu chuẩn khi boot lần đầu.
- **State Management:**
  - Client Cart & AI Chat Drawer state quản lý qua React Context + `localStorage` (`qacw_cart_v1`), không gọi DB cho thao tác thêm/sửa giỏ hàng cục bộ.
  - Server state (Catalog, Orders, Admin, Inspections, MCP Logs) lưu bền vững trong SQLite và giao tiếp qua Next.js Route Handlers (`/api/**`).
- **Authentication & Security Model:**
  - Role hierarchy: `PUBLIC` < `ADMIN`.
  - Admin session dùng HMAC-SHA256 signed HTTP-only cookie (`qacw_admin_session`) xác thực qua `AuthService` tại server boundary (`src/lib/auth-boundary.ts`). Mật khẩu admin mặc định có thể cấu hình qua `ADMIN_PASSWORD` (fallback dev an toàn được document rõ).
  - Guard mức dữ liệu: Tra cứu đơn công khai (`lookupOrderPublic`) yêu cầu khớp `orderCode` và xác minh `phone` khớp đơn hàng trước khi trả chi tiết.
- **Zalo Deep-Link Algorithm:**
  - `buildZaloDeepLink(params)` là hàm thuần đồng bộ phía client (`src/lib/zalo.ts`), tạo link `https://zalo.me/<hotline>` và chuỗi tóm tắt sản phẩm/đơn hàng để sao chép nhanh hoặc chuyển hướng an toàn.

## 2. Frontend Rendering & Zoning Laws
- **Zoning Laws:**
  - `src/db/` — Kết nối SQLite, định nghĩa schema/indexes, seed dữ liệu.
  - `src/services/` — Pure domain services (`CatalogService`, `OrderService`, `AuthService`, `AdminService`, `McpService`) nhận input đã validate, kiểm tra `roles`/`guard`, không chứa JSX hay HTTP `NextResponse`.
  - `src/app/api/**/route.ts` — Thin HTTP/JSON-RPC boundary parse request, verify session role, gọi Service và trả JSON chuẩn `{ ok, data, error }`.
  - `src/components/features/` — Client Islands (`"use client"`) & UI components tái sử dụng, tuyệt đối không import trực tiếp `src/db` hoặc `src/services` server-only.
  - `src/hooks/` — Client hooks kết nối UI components với `/api/**` và `localStorage`.
  - `src/app/**/page.tsx` — App Router pages lắp ráp server data / client islands.
- **Rendering Invariants:**
  - Các route public catalog sử dụng dữ liệu từ DB/catalog có fallback an toàn; trang chi tiết sản phẩm dùng dynamic/static params chuẩn App Router với `notFound()` khi slug không tồn tại.
  - Các mutation và admin workspace chạy hoàn toàn qua API boundary có kiểm tra role.

## 3. System Context Diagram
```mermaid
graph TD
  Customer["Khách hàng (Browser)"] --> Storefront["Next.js Storefront & Islands"]
  Admin["Lương Y Quản Trị (Browser)"] --> AdminUI["Admin Workspace Islands"]
  ExternalMCP["AI / MCP Client"] --> McpEndpoint["/api/mcp (JSON-RPC 2.0)"]

  Storefront --> CartLocal["LocalStorage Cart + Zalo Deep-Link"]
  Storefront --> ApiPublic["Public API Routes (/api/products, /api/orders, /api/ai/chat)"]
  AdminUI --> ApiAdmin["Protected Admin API Routes (/api/admin/*, /api/auth/*)"]

  ApiPublic --> Services["Domain Services Layer (src/services/*)"]
  ApiAdmin --> AuthGuard["Session Role Guard (ADMIN)"] --> Services
  McpEndpoint --> Services

  Services --> SqliteDB["SQLite Database (node:sqlite + Indexes)"]
```

## 4. Data Model (ER Diagram)
```mermaid
erDiagram
  PRODUCTS ||--o{ PRODUCT_MEDIA : has
  PRODUCTS ||--o{ PRODUCT_SPECS : has
  PRODUCTS ||--o{ PRODUCT_FAQS : has
  PRODUCTS ||--o{ ORDER_ITEMS : referenced_in
  ORDERS ||--|{ ORDER_ITEMS : contains
  PRODUCTS ||--o{ INSPECTION_BATCHES : certified_by

  PRODUCTS {
    string id PK
    string slug UK
    string name
    string latin_name
    string category
    integer price_vnd
    integer original_price_vnd
    string weight_label
    string short_desc
    string primary_image
    boolean has_video
    string video_title
    string video_url
    integer stock
    boolean is_active
    string created_at
    string updated_at
  }

  ORDERS {
    string id PK
    string order_code UK
    string channel
    string customer_name
    string customer_phone
    string shipping_address
    string items_summary
    integer total_vnd
    string payment_status
    string payment_method
    string order_status
    string note
    string created_at
    string updated_at
  }

  ORDER_ITEMS {
    string id PK
    string order_id FK
    string product_id FK
    string product_name
    integer unit_price_vnd
    integer quantity
    integer subtotal_vnd
  }

  INSPECTION_BATCHES {
    string id PK
    string batch_code UK
    string product_id FK
    string origin
    string harvest_date
    string lab_result
    string status
  }

  MCP_LOGS {
    string id PK
    string tool_name
    string request_summary
    string response_status
    integer duration_ms
    string created_at
  }
```
