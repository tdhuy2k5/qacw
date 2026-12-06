# UX Spec — AdminDashboard (`/admin`)

- **Primary Goal & CTA:** Quản lý đơn hàng đa kênh (`Web`, `Zalo`, `AI MCP`), cập nhật trạng thái và xuất CSV.
- **Mounted Islands:** `AdminAuthGateIsland` (`!isAdminAuthenticated`), `AdminOrdersIsland`, `AdminProductsIsland`, `AdminMcpConsoleIsland`.
- **Edge Cases:** Cổng đăng nhập bảo vệ khi chưa có session cookie; thông báo lỗi 401 rõ ràng; empty table state khi lọc không ra đơn; feedback khi cập nhật trạng thái hoặc lưu sản phẩm.
