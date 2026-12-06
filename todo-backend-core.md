# Backend Core Checklist

- [x] CatalogService — `src/services/CatalogService.ts` (`listProducts`, `getProductBySlug`)
- [x] OrderService — `src/services/OrderService.ts` (`createOrder`, `lookupOrderPublic`, `buildZaloConsultationUrl`)
- [x] AuthService — `src/services/AuthService.ts` (`loginAdmin`, `logoutAdmin`, `verifyAdminSession`)
- [x] AdminService — `src/services/AdminService.ts` (`getDashboardKpis`, `listAdminOrders`, `updateOrderStatus`, `exportOrdersCsv`, `listAdminProducts`, `upsertAdminProduct`, `getMcpConsoleStatus`)
- [x] McpService — `src/services/McpService.ts` (`chatWithHerbalist`, `handleMcpJsonRpc`)
