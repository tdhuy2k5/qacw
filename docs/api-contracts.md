# API & Service Contracts — QACW (Trường Sơn Bảo Các)

Standard Response Envelope (HTTP APIs):
- Success (`200`/`201`): `{ "ok": true, "data": <T> }`
- Error (`400`/`401`/`403`/`404`/`409`/`500`): `{ "ok": false, "error": { "code": string, "message": string } }`

---

### 1. Catalog Discovery (`CatalogService`)
- Backend Function: `listProducts` (`CatalogService`) | Role: `PUBLIC` | Guard: `None`
- Endpoint / Boundary: `GET /api/products` (and Server Component direct call)
- Target UI Nodes: `CatalogExplorerIsland`
- Request Payload (Query):
  - `query`: `string` (optional)
  - `category`: `string` (optional: `all` | `Cao Dược Liệu` | `Rượu Dược Tửu` | `Trầm Hương` | `Trang Sức & Pháp Khí`)
  - `videoOnly`: `boolean` (optional)
- Response (2xx Success):
  - `items`: `ProductSummary[]` (`id`, `slug`, `name`, `latinName`, `category`, `priceVnd`, `originalPriceVnd`, `weightLabel`, `shortDesc`, `primaryImage`, `hasVideo`, `stock`, `isActive`)
- Response (Error 4xx/5xx):
  - `{ ok: false, error: { code: "DB_ERROR", message: string } }`

### 2. Product Detail (`CatalogService`)
- Backend Function: `getProductBySlug` (`CatalogService`) | Role: `PUBLIC` | Guard: `None`
- Endpoint / Boundary: `GET /api/products/[slug]` (and SSG/Server Component direct call)
- Target UI Nodes: `ProductDetail`, `CatalogExplorerIsland`
- Request Payload (Path):
  - `slug`: `string` (required)
- Response (2xx Success):
  - `product`: `ProductDetail` (`...ProductSummary`, `galleryImages: string[]`, `specs: ProductSpec[]`, `details: ProductDetailSection[]`, `faqs: ProductFaq[]`, `videoTitle?: string`, `videoUrl?: string`)
  - `relatedProducts`: `ProductSummary[]`
- Response (Error 4xx/5xx):
  - `404`: `{ ok: false, error: { code: "PRODUCT_NOT_FOUND", message: string } }`

### 3. Create Order (`OrderService`)
- Backend Function: `createOrder` (`OrderService`) | Role: `PUBLIC` | Guard: `None`
- Endpoint / Boundary: `POST /api/orders`
- Target UI Nodes: `CartDrawerIsland`
- Request Payload (Body):
  - `customerName`: `string` (required)
  - `customerPhone`: `string` (required)
  - `shippingAddress`: `string` (required)
  - `paymentMethod`: `"COD" | "BANK_TRANSFER"` (required)
  - `items`: `{ productId: string, quantity: number }[]` (required, non-empty)
  - `channel`: `"Web" | "Zalo" | "AI MCP"` (optional, default `"Web"`)
  - `note`: `string` (optional)
- Response (2xx Success):
  - `order`: `OrderSummary` (`id`, `orderCode`, `channel`, `customerName`, `customerPhoneMasked`, `itemsSummary`, `totalVnd`, `paymentStatus`, `paymentMethod`, `orderStatus`, `createdAt`)
- Response (Error 4xx/5xx):
  - `400`: `VALIDATION_ERROR` / `OUT_OF_STOCK`, `404`: `PRODUCT_NOT_FOUND`

### 5. Public Order Lookup (`OrderService`)
- Backend Function: `lookupOrderPublic` (`OrderService`) | Role: `PUBLIC` | Guard: `order.customerPhoneMatches(phone)`
- Endpoint / Boundary: `GET /api/orders/lookup?orderCode=...&phone=...`
- Target UI Nodes: `OrderLookupIsland`
- Request Payload (Query):
  - `orderCode`: `string` (required)
  - `phone`: `string` (required, full phone or last 4 digits)
- Response (2xx Success):
  - `orderCode`: `string`, `channel`: `string`, `customerName`: `string`, `customerPhoneMasked`: `string`, `itemsSummary`: `string`, `totalVnd`: `number`, `paymentStatus`: `string`, `orderStatus`: `string`, `createdAt`: `string`, `items`: `{ productName: string, quantity: number, subtotalVnd: number }[]`
- Response (Error 4xx/5xx):
  - `404`: `{ ok: false, error: { code: "ORDER_NOT_FOUND", message: string } }`

### 6. Zalo Deep-Link Handoff (`OrderService` Client Utility)
- Backend Function: `buildZaloConsultationUrl` (`OrderService`) | Role: `PUBLIC` | Guard: `None`
- Endpoint / Boundary: Client pure function `src/lib/zalo.ts`
- Target UI Nodes: `ProductOrderPanelIsland`, `CartDrawerIsland`
- Request Payload (Args):
  - `items`: `{ name: string, quantity: number, priceVnd: number }[]` (required)
  - `note`: `string` (optional)
- Response (Success):
  - `{ url: string, message: string }`

### 7. AI Herbalist Chat (`McpService`)
- Backend Function: `chatWithHerbalist` (`McpService`) | Role: `PUBLIC` | Guard: `None`
- Endpoint / Boundary: `POST /api/ai/chat`
- Target UI Nodes: `AiChatDrawerIsland`
- Request Payload (Body):
  - `message`: `string` (required)
  - `history`: `{ role: "user" | "assistant", content: string }[]` (optional)
- Response (2xx Success):
  - `reply`: `string`, `suggestedProducts`: `ProductSummary[]`, `createdOrderCode?: string`
- Response (Error 4xx/5xx):
  - `400`: `VALIDATION_ERROR`

### 8. MCP JSON-RPC 2.0 Server (`McpService`)
- Backend Function: `handleMcpJsonRpc` (`McpService`) | Role: `PUBLIC` | Guard: `None`
- Endpoint / Boundary: `POST /api/mcp`
- Target UI Nodes: `AdminMcpConsoleIsland` (and external AI/MCP clients)
- Request Payload (Body JSON-RPC 2.0):
  - `jsonrpc`: `"2.0"`, `id`: `string | number | null`, `method`: `"initialize" | "tools/list" | "tools/call"`, `params`: `JsonObject` (optional)
- Response (2xx Success):
  - `{ jsonrpc: "2.0", id, result: JsonObject }`
- Response (Error):
  - `{ jsonrpc: "2.0", id, error: { code: number, message: string } }`

### 9. Admin Auth (`AuthService`)
- Backend Function: `loginAdmin` / `logoutAdmin` / `verifyAdminSession` (`AuthService`) | Role: `PUBLIC` (`loginAdmin`, `logoutAdmin`), `ADMIN` (`verifyAdminSession`) | Guard: `validHmacSignature && notExpired`
- Endpoint / Boundary: `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/session`
- Target UI Nodes: `AdminAuthGateIsland`, `AdminOrdersIsland`
- Request Payload (`POST /api/auth/login`):
  - `password`: `string` (required)
- Response (2xx Success):
  - `{ authenticated: boolean, adminName: string }` (sets HTTP-only cookie `qacw_admin_session`)
- Response (Error 4xx/5xx):
  - `401`: `{ ok: false, error: { code: "INVALID_CREDENTIALS", message: string } }`

### 10. Admin Orders & KPIs (`AdminService`)
- Backend Functions: `getDashboardKpis`, `listAdminOrders`, `updateOrderStatus`, `exportOrdersCsv` (`AdminService`) | Role: `ADMIN` | Guard: `verifyAdminSession`
- Endpoint / Boundary:
  - `GET /api/admin/orders?query=&status=&page=&pageSize=` (returns `{ kpis, ordersPage }`)
  - `PATCH /api/admin/orders` (Body: `{ orderId: string, orderStatus: string, paymentStatus?: string }`)
  - `GET /api/admin/orders/export?status=` (returns `text/csv; charset=utf-8`)
- Target UI Nodes: `AdminOrdersIsland`
- Response (Error 4xx/5xx):
  - `401`: `UNAUTHORIZED`, `400`: `VALIDATION_ERROR`, `404`: `ORDER_NOT_FOUND`

### 11. Admin Products & RAG Cascade (`AdminService`)
- Backend Functions: `listAdminProducts`, `upsertAdminProduct`, `deleteAdminProduct` (`AdminService`) | Role: `ADMIN` | Guard: `verifyAdminSession`
- Endpoint / Boundary: `GET /api/admin/products`, `POST /api/admin/products`, `DELETE /api/admin/products?id=...`
- Target UI Nodes: `AdminProductsIsland`
- Request Payload (`POST /api/admin/products`):
  - `id`: `string` (optional for create), `slug`: `string`, `name`: `string`, `latinName`: `string`, `category`: `string`, `priceVnd`: `number`, `originalPriceVnd`: `number` (optional), `weightLabel`: `string`, `shortDesc`: `string`, `primaryImage`: `string` (optional), `stock`: `number`, `hasVideo`: `boolean`, `isActive`: `boolean`
- Response (2xx Success):
  - `{ product: ProductAdminItem }` / `{ items: ProductAdminItem[] }` / `{ mode, removedEmbeddingRows }`

### 12. Admin MCP & RAG Console (`AdminService` & `EmbeddingService`)
- Backend Functions: `getMcpConsoleStatus`, `syncAllProductEmbeddings` | Role: `ADMIN` | Guard: `verifyAdminSession`
- Endpoint / Boundary: `GET /api/admin/mcp`, `POST /api/admin/rag/sync`
- Target UI Nodes: `AdminMcpConsoleIsland`
- Response (2xx Success):
  - `{ endpoint: string, protocol: string, tools: McpToolInfo[], recentLogs: McpLogItem[], ragStatus: RagIndexStatus }`

### 13. Admin Users & Role Management (`AdminService`)
- Backend Functions: `listAdminUsers`, `upsertAdminUser` (`AdminService`) | Role: `ADMIN` | Guard: `role == ADMIN`
- Endpoint / Boundary: `GET /api/admin/users`, `POST /api/admin/users`
- Target UI Nodes: `AdminUsersIsland`
- Request Payload (`POST /api/admin/users`):
  - `id`: `string` (optional), `username`: `string`, `displayName`: `string`, `role`: `"ADMIN" | "STAFF"`, `password`: `string`, `isActive`: `boolean`
- Response (2xx Success):
  - `{ items: AdminUserItem[] }` / `{ user: AdminUserItem }`
