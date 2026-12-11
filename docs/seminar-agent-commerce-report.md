# Báo Cáo Ứng Dụng Chủ Đề Seminar: Agent Commerce, MCP & RAG AI — Dự Án NULLH2O Gear

> Tài liệu này tổng hợp đầy đủ các phần lý thuyết, thiết kế kiến trúc, hướng dẫn kịch bản trình diễn thực tế trên sản phẩm hiện có (tính tới commit `e6f5d77`), đánh giá kết quả và hạn chế/hướng cải tiến cho **Mục 4 (2.0 điểm)** trong thang đánh giá đồ án:
> - **4.1** Xác định vấn đề cần giải quyết và mục tiêu ứng dụng (`0.25 đ`)
> - **4.2** Thiết kế giải pháp và cách tích hợp vào dự án (`0.50 đ`)
> - **4.3** Kịch bản triển khai & trình diễn sản phẩm thử nghiệm (`1.00 đ`)
> - **4.4** Đánh giá kết quả, hạn chế và đề xuất cải tiến (`0.25 đ`)

---

## 4.1. Xác Định Vấn Đề Cần Giải Quyết và Mục Tiêu Ứng Dụng (`0.25 điểm`)

### 1. Vấn đề cần giải quyết
Trong một website thương mại điện tử bán lẻ phụ kiện máy tính (*NULLH2O Gear — Pad Chuột & Phụ Kiện Desk Setup*), cách vận hành truyền thống và chatbot RAG sơ khai gặp 4 nút thắt thực tế:

1. **Người mua phải tự so sánh thủ công nhiều tiêu chí:** Khi có nhiều nguồn cung/biến thể với mức giá, phí vận chuyển, độ uy tín và thời gian giao hàng khác nhau, người dùng phải tự mở từng mục, tự cộng tiền hàng với phí ship và tự cân đối giữa *"rẻ nhất"* hay *"uy tín/giao nhanh"*.
2. **Chatbot AI truyền thống thiếu năng lực hành động & dễ gợi ý lệch sản phẩm:**
   - Chatbot chỉ trả lời văn bản không kết nối trực tiếp vào tồn kho, ví thanh toán, mã giảm giá hay giỏ hàng.
   - Việc tách rời luồng sinh văn bản của LLM với luồng chọn thẻ sản phẩm ở backend (đoán thẻ từ RAG Top-K hoặc kết quả `list_products` cuối cùng) khiến **câu chữ nhắc nhóm A và nhóm B nhưng thẻ hiển thị chỉ hiện 1 nhóm**; đồng thời nếu dữ liệu catalog bị nhân bản nhiều kích cỡ giống mô tả nhau, vector RAG Top-3 sẽ bị dồn hết vào cùng một dòng sản phẩm.
3. **Rủi ro tài chính & mất dấu đơn hàng khi AI đặt mua hộ:**
   - Nếu cho phép khách vãng lai (chưa đăng nhập) dùng chung một ví Credit mặc định và ghi số điện thoại/địa chỉ dự phòng cứng khi tạo đơn, đơn hàng đặt qua Agent không gắn với tài khoản khách thật — dẫn đến người dùng không thể tự tra cứu lại đơn hàng tại `/tra-cuu` hay xem trong lịch sử `/tai-khoan`.
4. **Cần loại bỏ tính năng mô phỏng thiếu thực tế:** Với mặt hàng đặc thù như pad chuột (chu kỳ thay thế dài, không tiêu hao theo tuần), tính năng *"tự mua lặp lại định kỳ + nút giả lập tăng giá"* vừa phi thực tế vừa có nguy cơ làm lệch dữ liệu kho/giá.

### 2. Mục tiêu ứng dụng Seminar vào dự án
1. **Chuẩn hóa giao tiếp AI – Backend theo giao thức MCP (Model Context Protocol):** Xây dựng endpoint JSON-RPC 2.0 (`/api/mcp`) cung cấp 10 công cụ thực thi có schema rõ ràng cho cả Gemini Chat lẫn các Agent bên ngoài.
2. **Đồng bộ câu trả lời và sản phẩm đề xuất (Single Source of Truth):** Mở rộng catalog đa dạng không trùng lặp, kết hợp tăng ngưỡng truy xuất RAG (`topK = 8`), gộp xen kẽ truy vấn công cụ và gắn thẻ định danh trực tiếp từ câu trả lời AI để nội dung tư vấn và thẻ UI khớp 100%.
3. **Tích hợp Agent Commerce an toàn, có kiểm soát rủi ro:**
   - Chấm điểm đa nhà cung cấp theo 4 bộ trọng số (*Cân bằng, Rẻ nhất, Uy tín nhất, Giao nhanh*) tính cả phí ship.
   - Ràng buộc **đăng nhập thật + SĐT/địa chỉ nhận hàng thật + Ví Credit cá nhân khởi tạo `0 ₫` do Admin cấp** + **Idempotency key** chống trừ tiền trùng + **Voucher dùng 1 lần** nguyên tử trong transaction.

---

## 4.2. Thiết Kế Giải Pháp và Cách Tích Hợp Vào Dự Án (`0.50 điểm`)

### 1. Kiến trúc tổng thể & Đồ thị phụ thuộc hệ thống

Hệ thống được tổ chức theo kiến trúc phân lớp rõ ràng trên **Next.js App Router (Vercel `sin1`)**, kết hợp **Turso libSQL (`aws-ap-southeast-1`)** và **Google Gemini API (`gemini-embedding-001` + Gemini Chat Function Calling)**:

```mermaid
flowchart TD
  subgraph UI["Giao diện Người dùng & Quản trị"]
    uCatalog["Trang chủ & Danh mục (CatalogExplorerIsland)"]
    uDetail["Chi tiết SP (ProductOrderPanelIsland)"]
    uCart["Giỏ hàng (CartDrawerIsland)"]
    uChat["Chat AI & So sánh Shop (AiChatWorkspaceIsland / AgentCommercePanel)"]
    uLookup["Tra cứu & Tài khoản (OrderLookupIsland / AccountPortalIsland)"]
    uAdmin["Quản trị /admin (Orders, Products, Vouchers, Credit, MCP, Users)"]
  end

  subgraph Services["Tầng Nghiệp Vụ Backend"]
    sCatalog["CatalogService (listProducts, getProductBySlug)"]
    sEmbed["EmbeddingService (syncProductEmbedding, retrieveRelevantProducts)"]
    sMcp["McpService (chatWithHerbalist, handleMcpJsonRpc, Single-Source Cards)"]
    sOrder["OrderService (createOrder COD/Bank, lookupOrderPublic)"]
    sAgent["AgentCommerceService (compareProductOffers, placeCreditOrderInTx, Wallet)"]
    sAdmin["AdminService (upsertAdminProduct, deleteAdminProduct, MCP_TOOLS_CATALOG)"]
    sVoucher["VoucherService (previewVoucher, redeemVoucherInTx)"]
  end

  subgraph DB["Cơ Sở Dữ Liệu Turso libSQL / SQLite"]
    tProd[("products (15 dòng chuẩn, 1 sản phẩm = 1 vector)")]
    tEmb[("product_embeddings (Gemini Vector 15/15)")]
    tShops[("agent_shops (5 nhà cung cấp, rating, trustScore)")]
    tOffers[("agent_offers (giá, phí ship, kho, ngày giao)")]
    tOrders[("orders & order_items")]
    tAgentOrders[("agent_orders & agent_decision_logs & agent_wallets")]
    tVouchers[("vouchers (is_used, used_order_code)")]
  end

  uCatalog --> sCatalog --> tProd
  uDetail --> sCatalog
  uDetail --> sOrder
  uCart --> sOrder
  sOrder --> tProd
  sOrder --> tOrders
  sOrder --> sVoucher

  uChat --> sMcp
  sMcp --> sEmbed --> tEmb
  sMcp --> sCatalog
  sMcp --> sAgent

  sAgent --> tOffers
  sAgent --> tShops
  sAgent --> tAgentOrders
  sAgent --> tOrders
  sAgent --> tProd
  sAgent --> sVoucher --> tVouchers

  uAdmin --> sAdmin --> tProd
  sAdmin --> sEmbed
  uAdmin --> sAgent
  uLookup --> sOrder
```

### 2. Thiết kế mô hình dữ liệu: Vì sao tách `products` và `agent_offers` thay vì nhân bản `products`?

Khi cần so sánh nhiều báo giá/phí ship cho cùng 1 mặt hàng, có 2 hướng thiết kế CSDL:
- **Hướng nhân bản trong `products` + thêm cột đại diện `canonical_code`:** Dễ gây trùng lặp thẻ hiển thị trên Trang chủ/Danh mục, nhân bản vector RAG khiến kết quả tìm kiếm AI dính chùm một nhóm sản phẩm, và làm phức tạp logic CRUD trên `/admin`.
- **Hướng chuẩn hóa đã chọn (`products` 1–N `agent_offers`):**
  - Bảng `products` giữ vai trò là **sản phẩm chuẩn duy nhất** (1 thiết kế/kích cỡ = 1 dòng, 1 ảnh đại diện, 1 vector embedding sạch trong `product_embeddings`).
  - Bảng `agent_offers` lưu báo giá chi tiết của từng nhà cung cấp trong `agent_shops` (`price_vnd`, `shipping_fee_vnd`, `stock`, `delivery_days`) trỏ khóa ngoại `product_id -> products(id)`.
  - Mỗi giao dịch Agent ghi dấu vết đầy đủ vào `agent_orders` (kèm `idempotency_key UNIQUE`), `agent_credit_transactions` (sổ cái `TOPUP` / `DEBIT` / `REFUND`) và `agent_decision_logs` (giải trình lý do chọn shop), đồng thời **đồng bộ sang bảng `orders` + `order_items`** qua `mirrorPaidOrderToMainOrdersInTx` để thống nhất tra cứu.

### 3. Cơ chế RAG + Single Source of Truth trong Chat AI (`McpService` & `EmbeddingService`)
1. **Truy xuất ngữ cảnh mở rộng:** `retrieveRelevantProducts(cleanMsg, 8)` lấy Top-8 sản phẩm gần nhất bằng cosine similarity từ `product_embeddings` kèm `id` và `slug` thật. Khi gọi `list_products` nhiều lần, `mergeInterleavedProducts` hợp nhất xen kẽ kết quả thay vì ghi đè bằng lần gọi sau cùng; `listProducts` cũng hỗ trợ tách từ khóa fallback khi truy vấn nhiều từ không khớp nguyên cụm.
2. **Đồng bộ văn bản và thẻ hiển thị (`resolveSuggestedProductsFromReply`):**
   - Gemini trả lời dựa trên RAG + lịch sử + kết quả MCP tool và xuất tag kỹ thuật ẩn `[[CARDS: slug-1, slug-2, slug-3]]` ở dòng cuối.
   - Server cắt bỏ tag khỏi văn bản trả về UI, đối chiếu danh sách `is_active = 1` trong DB và chạy `selectDiverseSuggestedProducts` (ưu tiên mỗi dòng thiết kế `primaryImage` 1 đại diện trước khi điền biến thể kích cỡ). Nếu model bỏ sót tag, server tự đối chiếu tên/slug xuất hiện trong chính nội dung trả lời trước khi fallback RAG.

### 4. Thuật toán chấm điểm đa Shop & Quy trình bảo toàn giao dịch
- **Hàm chấm điểm đa tiêu chí (`compareProductOffersInTx`):** Kết hợp 4 chỉ số chuẩn hóa (tổng giá `price + ship` càng thấp càng cao, sao đánh giá `1–5`, độ uy tín `0–100`, ngày giao càng nhanh càng cao) theo 4 chế độ trọng số:
  - `balanced`: `35%` giá + `25%` rating + `25%` trust + `15%` tốc độ giao
  - `cheapest`: `70%` giá + `10%` mỗi tiêu chí còn lại
  - `highest_trust`: `15%` giá + `35%` rating + `40%` trust + `10%` tốc độ
  - `fastest`: `20%` giá + `20%` rating + `20%` trust + `40%` tốc độ
- **Chốt chặn bảo vệ an toàn khi đặt mua bằng Ví Credit (`placeCreditOrderInTx`):**
  1. `requireAuthenticatedAgentUserId`: Bắt buộc đăng nhập tài khoản thật (`401` nếu là khách vãng lai hoặc mã guest cũ).
  2. `resolveRealCustomerShippingInTx`: Kiểm tra trước trong `user_addresses` và `users` — bắt buộc tài khoản đã có **Số điện thoại** và **Địa chỉ nhận hàng** thật (`400` nếu thiếu, không trừ tiền/kho trước).
  3. Kiểm tra trùng lặp nguyên tử bằng `idempotency_key` (bấm đúp trả kết quả cũ, không trừ tiền 2 lần).
  4. Kiểm tra và trừ tồn kho có điều kiện (`WHERE stock >= ?`), trừ số dư Ví Credit (`WHERE balance >= total`), tiêu thụ Voucher (`UPDATE ... WHERE is_used = 0 AND is_active = 1`), và ghi đơn sang `orders` — **tất cả gói gọn trong 1 `withTransaction`**, lỗi ở bất kỳ bước nào sẽ rollback toàn bộ.

### 5. Giao thức MCP JSON-RPC 2.0 (`/api/mcp`)
Hệ thống chuẩn hóa **10 công cụ MCP** công khai tại `/api/mcp` (`GET` trả catalog schema, `POST` xử lý `initialize`, `tools/list`, `tools/call` và ghi log đo thời gian vào `mcp_logs`):
- Nhóm tra cứu & đơn hàng cơ bản: `list_products`, `get_product`, `create_order`, `lookup_order`.
- Nhóm Agent Commerce & Voucher: `compare_offers`, `get_wallet_balance`, `topup_wallet`, `place_order_with_credits`, `validate_voucher`, `get_decision_logs`.

---

## 4.3. Kịch Bản Triển Khai & Tự Demo Sản Phẩm (`1.00 điểm`)

### 1. Hiện trạng sản phẩm đã triển khai sẵn sàng trình diễn
- **Hệ thống Live:** Chạy trên Next.js 16 (Vercel region `sin1`) kết nối **Turso Cloud DB (`aws-ap-southeast-1`)**; đã tối ưu `isSchemaAndSeedReady` giảm query lúc cold start và bổ sung loading indicator toàn trang (`RouteProgressBar`, `loading.tsx`, spinner từng tác vụ).
- **Catalog sạch & Vector RAG:** `15` sản phẩm đa dạng chia theo 4 kích cỡ (đã ẩn 5 bản trùng lặp cũ, giữ 8 mẫu chibi cốt lõi + bổ sung 7 mẫu mới như *Pad Sóng Thần Kanagawa*, *Pad Da PU 2 Mặt*, *Pad Công Thái Học*, *Pad Nỉ Felt*, *Pad Phím Tắt Excel/VSCode*, *Pad Vũ Trụ*, *Pad Gaming eSports Carbon*), đồng bộ `15/15` vector embedding trên Turso.
- **Ví Credit cá nhân hóa:** Tài khoản mới khởi tạo **`0 ₫`**, không còn ví ảo 10 triệu cho khách vãng lai; chỉ Admin tại `/admin` mới có quyền cấp Credit.

### 2. Kịch bản demo từng bước (gợi ý trình diễn ~5–7 phút)

| Bước | Thao tác trình diễn trực tiếp | Kết quả kiểm chứng trên màn hình |
| :--- | :--- | :--- |
| **Bước 1: Trợ lý AI (Chế độ Khách chưa đăng nhập)** | 1. Mở `/tu-van-ai`.<br>2. Hỏi câu đa tiêu chí: *"Tôi muốn tìm pad chuột tông xanh nước biển như Sóng Thần Kanagawa hoặc dòng Pad Hổ/Mèo"*. | • Góc phải hiện **`Ví Credit: Đăng nhập`** (không cấp ví 10tr cho khách).<br>• Câu trả lời đủ các nhóm và **3 thẻ bên dưới hiện cân bằng đúng 3 dòng** (Kanagawa, Hổ cam, Mèo đen), không bị lệch về 1 nhóm. |
| **Bước 2: So sánh đa nhà cung cấp MCP** | 1. Bấm **"So sánh Shop"** trên 1 thẻ sản phẩm (hoặc nhắn *"So sánh giá các shop bán Pad Hổ cam"*).<br>2. Lần lượt chọn 4 bộ lọc: *Cân bằng → Rẻ nhất → Uy tín nhất → Giao nhanh*. | • Hệ thống chấm lại điểm AI (trên `100`), tổng tiền (`giá + phí ship`), đánh giá sao & thời gian giao để thay đổi thứ hạng `#1 Đề xuất` tương ứng.<br>• Hiển thị banner nhắc cần đăng nhập để mua bằng Ví Credit. |
| **Bước 3: Đăng ký tài khoản & Chốt chặn định danh** | 1. Sang `/tai-khoan`, đăng ký 1 tài khoản khách hàng mới (nhập đủ **SĐT thật** và **Địa chỉ nhận hàng**).<br>2. Quay lại `/tu-van-ai` xem góc phải và thử bấm **"Mua bằng Credit"**. | • Ví mới khởi tạo **`0 ₫`**.<br>• Hệ thống chặn thanh toán vì số dư `0 ₫` không đủ (và nếu thiếu SĐT/địa chỉ cũng chặn trước khi trừ tiền). |
| **Bước 4: Admin cấp Credit & tạo Voucher** | 1. Đăng nhập `/admin` bằng tài khoản quản trị.<br>2. Vào tab **Cấp Credit**, chọn tài khoản khách vừa tạo và cấp `+1.000.000 ₫`.<br>3. Vào tab **Voucher** để lấy/sinh 1 mã giảm giá dùng 1 lần. | • Sổ cái tại `/admin` ghi nhận giao dịch `TOPUP +1.000.000 ₫` cho đúng tài khoản.<br>• Có sẵn mã voucher hợp lệ để áp dụng ngay ở bước sau. |
| **Bước 5: Mua bằng Ví Credit + Voucher + Nhật ký AI** | 1. Quay lại `/tu-van-ai` (thấy ví nhảy `1.000.000 ₫`).<br>2. Mở **"So sánh Shop"**, nhập mã Voucher rồi bấm **Áp dụng** (chỉ kiểm tra giá dự kiến, chưa khóa mã).<br>3. Bấm **"Mua bằng Credit"** trên shop muốn chọn.<br>4. Mở ngăn kéo **Agent Commerce**. | • Giá sau giảm hiển thị ngay theo từng shop.<br>• Khi chốt đơn: Ví trừ đúng `(giá - giảm giá) + ship`, mã voucher đánh dấu đã dùng.<br>• Trong ngăn kéo **Agent Commerce**: thấy đơn `PAID` ở tab **Đơn & Nhật ký AI**, kèm lý do AI chọn shop và biến động `DEBIT` ở tab **Ví Credit & Sổ cái**. |
| **Bước 6: Đồng bộ Tra cứu đơn & Chống dùng trùng Voucher** | 1. Vào `/tai-khoan` kiểm tra danh sách đơn.<br>2. Sang `/tra-cuu` nhập **Mã đơn** vừa tạo + **4 số cuối SĐT thật** của tài khoản.<br>3. Thử nhập lại mã voucher vừa dùng để mua thêm đơn khác. | • Đơn Credit xuất hiện ở `/tai-khoan` và tra cứu được bằng **SĐT thật** ở `/tra-cuu` với trạng thái `paid / confirmed` và mức giảm giá.<br>• Voucher nhập lại lần 2 bị chặn ngay với thông báo đã sử dụng (`409`). |

*(Ngoài ra có thể mở tab **AI & MCP Console** trong `/admin` để trình diễn kiểm tra trực tiếp JSON-RPC `tools/list` với 10 tools và bảng log `mcp_logs` theo thời gian thực).*

---

## 4.4. Đánh Giá Kết Quả, Hạn Chế và Đề Xuất Cải Tiến (`0.25 điểm`)

### 1. Đánh giá kết quả đạt được
- **Độ ổn định & kiểm thử tự động:** Ở mốc commit hiện tại (`e6f5d77`), toàn bộ bộ kiểm thử tự động chạy trên database cô lập đều đạt:
  - `npm run build` & `npm run typecheck`: 0 lỗi biên dịch và kiểm tra kiểu TypeScript.
  - `npm run verify:e2e`: Đạt **40/40 assertions** (trang public, catalog, đặt đơn web, tra cứu bảo mật theo SĐT, RAG chat live, đồng bộ CRUD sản phẩm & embedding, phân quyền Admin/Staff/Customer).
  - `node scripts/verify-vouchers.mjs`: Kiểm chứng áp dụng voucher preview không trừ sớm, tiêu thụ nguyên tử 1 lần cho cả đơn Web thường, AI Quick Order và đơn Credit, cùng bảo vệ API cấp Credit chỉ dành cho `ADMIN`.
  - `node scripts/verify-agent-commerce.mjs`: Kiểm chứng danh mục 15 sản phẩm / 4 nhóm kích cỡ, 10 MCP tools, chặn khách vãng lai `401`, chặn tài khoản thiếu SĐT `400`, chống trừ tiền lặp `idempotencyKey`, và tra cứu đơn Credit bằng SĐT thật.
- **Trải nghiệm & hiệu năng:** Đã giảm các truy vấn thừa khi cold start trên Turso/Vercel (`isSchemaAndSeedReady` 1 câu truy vấn, bỏ sync thừa trong `retrieveRelevantProducts`), đặt region serverless tại Singapore (`sin1`) gần DB `aws-ap-southeast-1`, và bổ sung phản hồi trạng thái loading đầy đủ.

### 2. Hạn chế nhìn nhận thẳng thắn (qua quá trình quét phụ thuộc hệ thống)
1. **Dữ liệu đa nhà cung cấp (`agent_shops`, `agent_offers`) còn mang tính nội bộ:** 5 nhà cung cấp hiện được khởi tạo tự động theo tỷ lệ giá/phí ship cố định khi tạo sản phẩm; trong `/admin` chưa có giao diện để Admin tự sửa giá, phí ship và tồn kho riêng cho từng shop, và luồng Giỏ hàng thường chưa hiển thị phí ship hay cho chọn nhà cung cấp.
2. **Lệch đồng bộ tồn kho & ràng buộc khóa ngoại ở tầng Admin:**
   - `OrderService.createOrder` (đơn thường) hiện chỉ trừ `products.stock` mà chưa trừ `agent_offers.stock`, trong khi `placeCreditOrderInTx` trừ cả hai → có thể lệch tồn kho giữa hai kênh bán nếu cùng chạy song song.
   - `AdminService.upsertAdminProduct` khi cập nhật giá/kho chưa kích hoạt đồng bộ lại `agent_offers`; và `deleteAdminProduct` mới kiểm tra khóa ngoại ở `order_items` mà chưa kiểm tra `agent_orders.offer_id` (vốn không có `ON DELETE CASCADE`).
3. **Chưa có cơ chế Săn Giá tự động theo sự kiện thật (Event-driven Auto-Buy):** Đã gỡ bỏ chức năng mua lặp định kỳ và giả lập thị trường không sát thực tế, nhưng chưa xây dựng bảng lệnh săn giá 1 lần (`agent_price_watches`) chạy tự động khi có đợt giảm giá hoặc nhập hàng lại.
4. **Ví Credit & thông báo còn thủ công:** Việc nạp tiền vào Ví Credit do Admin thao tác tay ở `/admin` chứ chưa có webhook chuyển khoản ngân hàng tự động; hệ thống cũng chưa đẩy thông báo ra Telegram/Email khi Agent hoàn tất đơn hàng.
5. **Mô hình kích cỡ sản phẩm:** Các kích thước khác nhau (`26x21`, `80x30`, `90x40`) vẫn đang là các dòng riêng trong `products` thay vì gộp vào bảng con `product_variants`.

### 3. Đề xuất hướng cải tiến tiếp theo
1. **Quản trị Báo giá & Phí ship đa Shop tại `/admin` + Sửa 4 điểm lệch đồng bộ:**
   - Thêm màn hình chỉnh `price_vnd`, `shipping_fee_vnd`, `stock`, `delivery_days` của từng `agent_offers` cho mỗi sản phẩm; đồng bộ `products.stock = SUM(agent_offers.stock)` và bổ sung cột `shipping_fee_vnd` (mặc định `0`) vào bảng `orders`.
2. **Triển khai Agent Săn Giá Mục Tiêu & Chờ Restock theo kiến trúc Event-driven / Webhook:**
   - Cho phép khách đặt lệnh mua 1 lần kèm mức giá trần mục tiêu (`target_total_vnd` gồm cả phí ship) vào bảng `agent_price_watches`.
   - Gắn Event Hook trực tiếp tại điểm Admin cập nhật giá/kho/phí ship (và endpoint `POST /api/webhooks/offer-updated` có `WEBHOOK_SECRET`) để duyệt tức thì các lệnh `WAITING` và chốt đơn qua Ví Credit (kèm `Cron` miễn phí qua Vercel Cron hoặc GitHub Actions 1 lần/ngày để dọn các lệnh quá hạn `EXPIRED`).
3. **Tích hợp nạp Ví Credit tự động qua cổng thanh toán QR (SePay / PayOS):** Nhận webhook chuyển khoản ngân hàng VN để tự động cộng tiền thật vào `agent_wallets` 24/7.
4. **Thông báo & duyệt từ xa qua Telegram Bot / Email (Resend):** Báo tin nhắn tức thì khi Agent chốt đơn thành công hoặc cần xác nhận duyệt tay (*Human-in-the-Loop*).
5. **Mở rộng Agent API Token cá nhân cho `/api/mcp`:** Cho phép khách hàng tạo API Key giới hạn hạn mức chi tiêu trong `/tai-khoan` để gắn `https://qacw.vercel.app/api/mcp` trực tiếp vào Claude Desktop, Cursor hoặc Agent cá nhân tự mua hàng.
