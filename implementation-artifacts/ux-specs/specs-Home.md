# UX Spec — Home (`/`)

- **Primary Goal & CTA:** Khám phá bộ sưu tập bảo dược (`Khám Phá Bộ Sưu Tập`) và tìm/lọc sản phẩm trong `CatalogExplorerIsland`.
- **Visual Hierarchy:** Hero editorial 2 cột -> 4 thẻ danh mục -> Kho Tàng Dược Liệu (Search + Category pills + Video toggle + Grid 4 cột) -> Thước Phim Thực Tế (2 video card mở modal) -> Footer 3 cột.
- **Mounted Islands:** `HeaderIsland`, `CatalogExplorerIsland`, `CartDrawerIsland`, `AiChatDrawerIsland`.
- **Edge Cases:** Empty search state ("Không tìm thấy bảo phẩm phù hợp"), Loading skeleton khi lọc, Video showcase modal fallback nếu không có iframe URL.
