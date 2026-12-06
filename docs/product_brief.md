# Product Brief — Trường Sơn Bảo Các (QACW)

## 1. Vấn đề cần giải quyết
Thị trường dược liệu cổ truyền cao cấp (Cao Ngựa Bạch, Cao Mèo Đen, Cao Ban Long, Rượu Sâm Ngọc Linh, Trầm Hương tự nhiên) gặp hai rào cản lớn:
- Khách hàng khó kiểm chứng nguồn gốc, quy trình chế tác thủ công và mã kiểm định lô hàng.
- Quy trình tư vấn & đặt hàng đa kênh (Web, Zalo, AI Chat / MCP) bị phân mảnh, chủ shop khó theo dõi đơn hàng tập trung.

## 2. Đối tượng người dùng chính
- **Khách hàng mua lẻ & biếu tặng (Public / Customer):** Người tìm kiếm dược liệu quý chuẩn nguồn gốc, cần xem video chế tác thực tế, tra cứu mã kiểm định, đặt nhanh qua giỏ hàng Web hoặc mở tư vấn trực tiếp qua Zalo / Chat AI.
- **Chủ tiệm / Lương y quản trị (Admin — Lương Y Trường Viên):** Quản lý đơn hàng hợp kênh (`Web`, `Zalo`, `AI MCP`), cập nhật trạng thái thanh toán/giao hàng, quản trị danh mục sản phẩm và theo dõi công cụ AI/MCP.
- **AI Agent / MCP Client (External System):** Kết nối qua endpoint `/api/mcp` để tra cứu sản phẩm, tư vấn và tạo đơn hàng tự động vào hệ thống.

## 3. Giải pháp & Lợi thế cạnh tranh
- **Storefront di sản Hoàng gia ("Imperial Botanical Heritage"):** Giao diện tinh giản, sang trọng, tập trung vào câu chuyện bào chế 72 giờ và video thực tế.
- **Đặt hàng kép (Dual-Channel Handoff):** Đặt trực tiếp trên Web (tạo mã đơn `QACW-YYYYMMDD-XXXX`) hoặc kết nối thẳng Zalo kèm thông tin sản phẩm/giỏ hàng.
- **Tích hợp AI & MCP chuẩn hóa:** Chat AI trực tiếp trên storefront và MCP Server (`/api/mcp`) ghi nhận đơn về cùng một bảng quản trị duy nhất.
- **Tra cứu minh bạch:** Khách hàng có thể tra cứu trạng thái đơn hàng và mã kiểm định lô dược liệu bất kỳ lúc nào.
