# UX Spec — ProductDetail (`/san-pham/[slug]`)

- **Primary Goal & CTA:** `Thêm Vào Giỏ` (Primary) và `Tư Vấn Qua Zalo` (Secondary heritage button).
- **Visual Hierarchy:** Breadcrumb -> 2 cột Gallery ảnh (trái) & Thông tin + Đặt mua (phải) -> Bảng Quy Chuẩn Dược Tính + Thông Tin Chi Tiết accordion -> FAQ accordion -> Bảo Dược Tương Hợp (related products).
- **Mounted Islands:** `HeaderIsland`, `ProductGalleryIsland`, `ProductOrderPanelIsland`, `CartDrawerIsland`, `AiChatDrawerIsland`.
- **Edge Cases:** Hết hàng (`stock <= 0` disable add-to-cart), copy link toast ("Đã chép link!"), 404 fallback khi slug không tồn tại.
