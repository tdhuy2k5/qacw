# Epics & Logic Stories — QACW (Trường Sơn Bảo Các)

## Epic 1: Storefront Catalog & Herbal Discovery (`catalogDiscovery`)
- **Story 1.1 (List & Filter Products):** Là khách hàng (`PUBLIC`), tôi muốn tìm kiếm bảo phẩm theo tên/mô tả, lọc theo danh mục và lọc chỉ sản phẩm có video thực tế để nhanh chóng tìm đúng dược liệu.
- **Story 1.2 (Product Detail & Heritage Specs):** Là khách hàng (`PUBLIC`), tôi muốn xem chi tiết bảo phẩm qua slug gồm thư viện ảnh, giá VND, quy chuẩn dược tính, câu chuyện bào chế, FAQ và bảo dược tương hợp.
- **Story 1.3 (Batch Inspection Verification):** Là khách hàng (`PUBLIC`), tôi muốn tra cứu mã kiểm định lô hàng (`KD-...`) để xác nhận xuất xứ và chứng nhận vệ sinh an toàn thực phẩm.

## Epic 2: Shopping Cart, Zalo Handoff & Order Lifecycle (`cartAndOrdering`)
- **Story 2.1 (Client Cart & Zalo Deep-Link):** Là khách hàng (`PUBLIC`), tôi muốn thêm/bớt sản phẩm vào giỏ hàng cục bộ và mở nhanh tư vấn qua Zalo kèm thông tin sản phẩm/giỏ hàng.
- **Story 2.2 (Web Checkout Order Creation):** Là khách hàng (`PUBLIC`), tôi muốn gửi đơn đặt hàng từ giỏ hàng hoặc trang chi tiết để nhận mã đơn `QACW-YYYYMMDD-XXXX` lưu vào hệ thống.
- **Story 2.3 (Public Order Lookup):** Là khách hàng (`PUBLIC`), tôi muốn tra cứu đơn hàng bằng mã đơn + số điện thoại để theo dõi trạng thái xác nhận, thanh toán và giao hỏa tốc.

## Epic 3: AI Herbalist Consultation & MCP Server (`aiAndMcp`)
- **Story 3.1 (AI Herbalist Chat):** Là khách hàng (`PUBLIC`), tôi muốn trò chuyện với trợ lý AI để được tư vấn dược liệu từ kho hàng thật và đặt đơn nhanh qua kênh `AI MCP`.
- **Story 3.2 (MCP JSON-RPC Server):** Là hệ thống MCP bên ngoài (`PUBLIC` / API Client), tôi muốn gọi `POST /api/mcp` (`initialize`, `tools/list`, `tools/call`) để truy vấn sản phẩm, tra cứu đơn và tạo đơn hàng tự động có ghi log.

## Epic 4: Admin Workspace & Operations (`adminOperations`)
- **Story 4.1 (Admin Authentication):** Là chủ tiệm (`ADMIN`), tôi muốn đăng nhập và duy trì phiên làm việc an toàn để truy cập khu vực quản trị.
- **Story 4.2 (Orders Dashboard, Filtering, Status & CSV Export):** Là chủ tiệm (`ADMIN`), tôi muốn xem KPI đơn theo kênh (`Web`, `Zalo`, `AI MCP`), tìm kiếm/lọc/phân trang đơn hàng, cập nhật trạng thái đơn & thanh toán, nhắn Zalo khách và xuất file CSV.
- **Story 4.3 (Catalog Inventory & MCP Console):** Là chủ tiệm (`ADMIN`), tôi muốn thêm/cập nhật sản phẩm (giá, tồn kho, trạng thái video/hiển thị) và theo dõi lịch sử gọi `/api/mcp`.
