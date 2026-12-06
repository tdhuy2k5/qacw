# Logic Wiring Checklist

- [x] CatalogExplorerIsland ← `listProducts` (`GET /api/products`)
- [x] ProductDetail ← `getProductBySlug` (`CatalogService.getProductBySlug`)
- [x] ProductOrderPanelIsland ← `addItem` (`useCart`) + `buildZaloConsultationUrl` (`src/lib/zalo.ts`)
- [x] CartDrawerIsland ← `createOrder` (`POST /api/orders`) + `buildZaloConsultationUrl`
- [x] OrderLookupIsland ← `lookupOrderPublic` (`GET /api/orders/lookup`)
- [x] AiChatDrawerIsland ← `chatWithHerbalist` (`POST /api/ai/chat`)
- [x] AdminAuthGateIsland ← `loginAdmin` (`POST /api/auth/login`)
- [x] AdminOrdersIsland ← `getDashboardKpis` / `listAdminOrders` / `updateOrderStatus` / `exportOrdersCsv` (`/api/admin/orders*`)
- [x] AdminProductsIsland ← `listAdminProducts` / `upsertAdminProduct` (`/api/admin/products`)
- [x] AdminMcpConsoleIsland ← `getMcpConsoleStatus` / `handleMcpJsonRpc` (`/api/admin/mcp`, `POST /api/mcp`)
