# PRD — Trường Sơn Bảo Các (QACW Storefront & Admin)

## 1. Mục tiêu sản phẩm
Xây dựng hệ thống thương mại điện tử dược liệu cổ truyền & bảo vật Trường Sơn Bảo Các (QACW) hoàn chỉnh gồm:
- Storefront công khai hiệu năng cao (Homepage, Product Detail, Tra cứu đơn & kiểm định).
- Giỏ hàng client-side bền vững + Đặt hàng Web + Tư vấn nhanh qua Zalo Deep-Link.
- Trợ lý Chat AI tích hợp dữ liệu kho dược liệu thật & MCP Server `/api/mcp` (JSON-RPC 2.0).
- Bảng quản trị (`/admin`) quản lý đơn hàng đa kênh (`Web`, `Zalo`, `AI MCP`), sản phẩm, và bảng điều khiển MCP.

## 2. Vai trò người dùng (Roles)
- `PUBLIC`: Khách vãng lai xem danh mục, chi tiết sản phẩm, video thực tế, tra cứu đơn hàng/mã kiểm định, dùng giỏ hàng cục bộ, đặt đơn Web, chat AI.
- `ADMIN`: Chủ tiệm (`Lương Y Trường Viên`) đăng nhập vào `/admin` để xem KPI, tìm kiếm/lọc/xuất CSV/cập nhật trạng thái đơn hàng, thêm/sửa/ẩn sản phẩm, kiểm tra log & công cụ MCP.

## 3. Functional Requirements (FR)
- **FR-01 (Trang chủ & Khám phá Kho tàng Dược liệu):**
  - Hiển thị Hero giới thiệu, 4 thẻ danh mục (`Cao Dược Liệu Cổ Truyền`, `Rượu Ngâm Dược Liệu Quý`, `Trang Sức & Pháp Khí`, `Trầm Hương & Mỹ Nghệ`).
  - Tìm kiếm sản phẩm theo từ khóa, lọc theo danh mục (`Tất Cả`, `Cao Dược Liệu`, `Rượu Dược Tửu`, `Trầm Hương`, `Trang Sức & Pháp Khí`), lọc `Chỉ xem có Video`.
  - Khu vực `Thước Phim Thực Tế` mở modal xem thông tin/video quy trình bào chế.
- **FR-02 (Chi tiết Bảo dược `/san-pham/[slug]`):**
  - Hiển thị thư viện ảnh (ảnh chính + 4 ảnh thu nhỏ chọn chuyển đổi), tên Latin, giá bán & giá gốc (VND số nguyên), khối lượng, mô tả.
  - Chọn số lượng, `Thêm Vào Giỏ`, `Tư Vấn Qua Zalo` (deep-link), chia sẻ (`Sao chép liên kết`, `Zalo`, `Facebook`).
  - `Bảng Quy Chuẩn Dược Tính`, `Thông Tin Chi Tiết` (accordion), `Vấn Đáp Thường Gặp (FAQ)`, và `Bảo Dược Tương Hợp` (sản phẩm liên quan).
- **FR-03 (Giỏ hàng & Đặt hàng Web / Zalo):**
  - Giỏ hàng dạng Drawer lưu `localStorage`, tăng/giảm/xóa item, tính tổng tiền VND.
  - Form đặt hàng Web thu thập tên khách, SĐT, địa chỉ giao hàng, phương thức thanh toán (`COD` hoặc `BANK_TRANSFER`), ghi chú; sinh mã đơn `QACW-YYYYMMDD-XXXX` và lưu DB.
  - Nút `Đặt / Tư vấn qua Zalo` tạo URL `https://zalo.me/...` (hoặc message sao chép nhanh) thuần phía client.
- **FR-04 (Tra cứu đơn hàng & Mã kiểm định `/tra-cuu`):**
  - Khách nhập mã đơn (`QACW-...`) + SĐT để xem tiến độ xử lý & thanh toán, hoặc nhập mã kiểm định lô (`KD-...`) để xác thực nguồn gốc dược liệu.
- **FR-05 (Chat AI & MCP Server `/api/mcp`):**
  - Floating button `Chat AI` mở khung tư vấn dược liệu: trả lời dựa trên catalog thật trong DB, gợi ý sản phẩm kèm link, và hỗ trợ tạo đơn nhanh qua kênh `AI MCP`.
  - Endpoint `POST /api/mcp` hỗ trợ JSON-RPC 2.0 (`initialize`, `tools/list`, `tools/call`) với các tools: `list_products`, `get_product`, `create_order`, `lookup_order`, ghi log thực thi vào DB để Admin theo dõi.
- **FR-06 (Quản trị `/admin`):**
  - Bảo vệ bằng đăng nhập Admin (HTTP-only session cookie).
  - Tab **Đơn hàng:** 4 thẻ KPI (`Tổng đơn`, `Đặt Web`, `Zalo`, `AI Chat`), tìm kiếm theo mã đơn/tên/SĐT, lọc theo trạng thái (`all`, `new`, `confirmed`, `shipping`, `completed`, `cancelled`), phân trang, cập nhật trạng thái đơn & trạng thái thanh toán, nút `Nhắn Zalo`, nút `Xuất file` (CSV UTF-8).
  - Tab **Sản phẩm:** Danh sách sản phẩm trong DB, thêm mới hoặc cập nhật giá, tồn kho, trạng thái video/hiển thị.
  - Tab **AI / MCP:** Xem endpoint `/api/mcp`, danh sách tool khả dụng, lịch sử gọi MCP gần đây và công cụ test nhanh.

## 4. Non-Functional Requirements (NFR)
- **NFR-01:** Toàn bộ giá tiền lưu và tính toán bằng số nguyên `INTEGER` (VND).
- **NFR-02:** Truy vấn dữ liệu qua SQLite (`node:sqlite`) có index cho các cột lọc/tìm kiếm phổ biến (`slug`, `category`, `order_code`, `customer_phone`, `channel`, `status`, `created_at`).
- **NFR-03:** Các route quản trị và mutation nhạy cảm (`ADMIN`) phải kiểm tra session token ở tầng boundary trước khi gọi `AdminService`.
- **NFR-04:** Không lộ dữ liệu nhạy cảm của khách hàng khi tra cứu công khai (chỉ trả kết quả khi khớp `orderCode` + 4 số cuối/SĐT, hoặc ẩn bớt SĐT khi hiển thị).
