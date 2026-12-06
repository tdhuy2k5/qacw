// =============================================================================
// BACKEND LOGIC GRAPH — QACW (Trường Sơn Bảo Các)
// =============================================================================

// WORKFLOW: catalogDiscovery
MERGE (dCatalog:Domain { id: "catalog", name: "Dược Liệu" })
MERGE (wCatalog:Workflow { id: "catalogDiscovery", name: "Khám phá Danh mục & Sản phẩm", description: "Tìm kiếm, lọc sản phẩm và xem chi tiết bảo dược" })
MERGE (dCatalog)-[:CONTAINS]->(wCatalog)

MERGE (sCatalog:Service { id: "CatalogService", description: "Quản lý danh mục sản phẩm, thông số dược tính và FAQ" })

MERGE (fListProducts:Function { id: "listProducts", type: "QUERY", input: "query: string, category: string, videoOnly: boolean", output: "ProductSummary[]", desc: "Lọc danh sách sản phẩm theo từ khóa, danh mục và cờ có video", roles: "PUBLIC", guard: "" })
MERGE (fGetProduct:Function { id: "getProductBySlug", type: "QUERY", input: "slug: string", output: "ProductDetailResult", desc: "Lấy chi tiết sản phẩm, gallery ảnh, quy chuẩn dược tính, FAQ và sản phẩm liên quan", roles: "PUBLIC", guard: "" })

MERGE (sCatalog)-[:OWNS]->(fListProducts)
MERGE (sCatalog)-[:OWNS]->(fGetProduct)

MERGE (wsCat1:WorkflowStep { id: "catalogDiscovery_step_1", name: "Lọc & tìm kiếm bảo phẩm", order: 1 })
MERGE (wsCat2:WorkflowStep { id: "catalogDiscovery_step_2", name: "Xem chi tiết bảo phẩm & sản phẩm tương hợp", order: 2 })

MERGE (wCatalog)-[:HAS_STEP]->(wsCat1)
MERGE (wCatalog)-[:HAS_STEP]->(wsCat2)
MERGE (wsCat1)-[:NEXT_STEP]->(wsCat2)
MERGE (wsCat1)-[:EXECUTES]->(fListProducts)
MERGE (wsCat2)-[:EXECUTES]->(fGetProduct)

// WORKFLOW: cartAndOrdering
MERGE (dOrders:Domain { id: "ordering", name: "Giỏ Hàng & Đơn Hàng" })
MERGE (wOrdering:Workflow { id: "cartAndOrdering", name: "Giỏ hàng, Đặt hàng & Tra cứu", description: "Quản lý giỏ hàng local, đặt đơn Web/Zalo và tra cứu tiến độ đơn" })
MERGE (dOrders)-[:CONTAINS]->(wOrdering)

MERGE (sOrder:Service { id: "OrderService", description: "Xử lý tạo đơn hàng server-side, tính tổng tiền VND chuẩn từ DB, tra cứu đơn và tạo link Zalo" })

MERGE (fBuildZalo:Function { id: "buildZaloConsultationUrl", type: "UTILITY", input: "items: ZaloItemInput[], note: string", output: "string", desc: "Tạo liên kết tư vấn Zalo kèm tóm tắt sản phẩm", roles: "PUBLIC", guard: "" })
MERGE (fCreateOrder:Function { id: "createOrder", type: "MUTATION", input: "customerName: string, customerPhone: string, shippingAddress: string, paymentMethod: string, items: OrderItemInput[], channel: string, note: string", output: "OrderSummary", desc: "Tạo đơn hàng mới, kiểm tồn kho và tính tổng tiền VND từ DB", roles: "PUBLIC", guard: "" })
MERGE (fLookupOrder:Function { id: "lookupOrderPublic", type: "QUERY", input: "orderCode: string, phone: string", output: "OrderPublicStatus", desc: "Tra cứu tiến độ đơn hàng công khai khi khớp mã đơn và SĐT", roles: "PUBLIC", guard: "order.customerPhoneMatches(phone)" })

MERGE (sOrder)-[:OWNS]->(fBuildZalo)
MERGE (sOrder)-[:OWNS]->(fCreateOrder)
MERGE (sOrder)-[:OWNS]->(fLookupOrder)
MERGE (fCreateOrder)-[:DEPENDS_ON]->(fGetProduct)

MERGE (wsOrd1:WorkflowStep { id: "cartAndOrdering_step_1", name: "Cập nhật giỏ hàng cục bộ hoặc mở tư vấn Zalo", order: 1 })
MERGE (wsOrd2:WorkflowStep { id: "cartAndOrdering_step_2", name: "Xác nhận đặt đơn Web lưu vào SQLite", order: 2 })
MERGE (wsOrd3:WorkflowStep { id: "cartAndOrdering_step_3", name: "Tra cứu đơn hàng bằng mã đơn và SĐT", order: 3 })

MERGE (wOrdering)-[:HAS_STEP]->(wsOrd1)
MERGE (wOrdering)-[:HAS_STEP]->(wsOrd2)
MERGE (wOrdering)-[:HAS_STEP]->(wsOrd3)
MERGE (wsOrd1)-[:NEXT_STEP]->(wsOrd2)
MERGE (wsOrd2)-[:NEXT_STEP]->(wsOrd3)
MERGE (wsOrd1)-[:EXECUTES]->(fBuildZalo)
MERGE (wsOrd2)-[:EXECUTES]->(fCreateOrder)
MERGE (wsOrd3)-[:EXECUTES]->(fLookupOrder)

// WORKFLOW: aiAndMcp
MERGE (dAi:Domain { id: "aiMcp", name: "Trợ Lý AI & MCP" })
MERGE (wAi:Workflow { id: "aiAndMcp", name: "Chat AI Dược Liệu & MCP Server", description: "Tư vấn sản phẩm bằng AI và cung cấp endpoint JSON-RPC 2.0 /api/mcp" })
MERGE (dAi)-[:CONTAINS]->(wAi)

MERGE (sMcp:Service { id: "McpService", description: "Xử lý hội thoại Chat AI và giao thức JSON-RPC 2.0 cho MCP Server" })

MERGE (fAiChat:Function { id: "chatWithHerbalist", type: "MUTATION", input: "message: string, history: ChatMessage[]", output: "AiChatResponse", desc: "Phân tích nhu cầu khách hàng, gợi ý dược liệu từ DB hoặc tạo đơn AI MCP", roles: "PUBLIC", guard: "" })
MERGE (fHandleMcp:Function { id: "handleMcpJsonRpc", type: "EVENT", input: "method: string, params: JsonObject", output: "McpRpcResponse", desc: "Thực thi JSON-RPC 2.0 (initialize, tools/list, tools/call) và ghi log MCP", roles: "PUBLIC", guard: "" })

MERGE (sMcp)-[:OWNS]->(fAiChat)
MERGE (sMcp)-[:OWNS]->(fHandleMcp)
MERGE (fAiChat)-[:DEPENDS_ON]->(fListProducts)
MERGE (fAiChat)-[:DEPENDS_ON]->(fCreateOrder)
MERGE (fHandleMcp)-[:DEPENDS_ON]->(fListProducts)
MERGE (fHandleMcp)-[:DEPENDS_ON]->(fGetProduct)
MERGE (fHandleMcp)-[:DEPENDS_ON]->(fCreateOrder)
MERGE (fHandleMcp)-[:DEPENDS_ON]->(fLookupOrder)

MERGE (wsAi1:WorkflowStep { id: "aiAndMcp_step_1", name: "Gửi câu hỏi tư vấn trong Chat AI Drawer", order: 1 })
MERGE (wsAi2:WorkflowStep { id: "aiAndMcp_step_2", name: "Thực thi lời gọi JSON-RPC tới /api/mcp", order: 2 })

MERGE (wAi)-[:HAS_STEP]->(wsAi1)
MERGE (wAi)-[:HAS_STEP]->(wsAi2)
MERGE (wsAi1)-[:NEXT_STEP]->(wsAi2)
MERGE (wsAi1)-[:EXECUTES]->(fAiChat)
MERGE (wsAi2)-[:EXECUTES]->(fHandleMcp)

// WORKFLOW: adminOperations
MERGE (dAdmin:Domain { id: "admin", name: "Quản Trị Cửa Hàng" })
MERGE (wAdmin:Workflow { id: "adminOperations", name: "Xác thực & Quản trị Vận hành", description: "Đăng nhập admin, xem KPI, quản lý đơn hàng, sản phẩm và giám sát MCP" })
MERGE (dAdmin)-[:CONTAINS]->(wAdmin)

MERGE (sAuth:Service { id: "AuthService", description: "Xác thực mật khẩu quản trị và ký/kiểm tra session token HMAC" })
MERGE (sAdmin:Service { id: "AdminService", description: "Thống kê KPI, quản trị đơn hàng đa kênh, CRUD sản phẩm và xem log MCP" })

MERGE (fLoginAdmin:Function { id: "loginAdmin", type: "MUTATION", input: "password: string", output: "AdminSessionResult", desc: "Kiểm tra mật khẩu quản trị và phát hành session token", roles: "PUBLIC", guard: "" })
MERGE (fLogoutAdmin:Function { id: "logoutAdmin", type: "MUTATION", input: "", output: "LogoutResult", desc: "Hủy phiên đăng nhập quản trị", roles: "PUBLIC", guard: "" })
MERGE (fVerifyAdmin:Function { id: "verifyAdminSession", type: "QUERY", input: "token: string", output: "AdminSessionInfo", desc: "Xác thực session cookie quản trị hợp lệ", roles: "ADMIN", guard: "validHmacSignature && notExpired" })

MERGE (fGetKpis:Function { id: "getDashboardKpis", type: "QUERY", input: "", output: "AdminKpis", desc: "Thống kê tổng đơn và số đơn theo kênh Web, Zalo, AI MCP", roles: "ADMIN", guard: "" })
MERGE (fListAdminOrders:Function { id: "listAdminOrders", type: "QUERY", input: "query: string, status: string, page: number, pageSize: number", output: "PaginatedOrders", desc: "Tìm kiếm, lọc và phân trang danh sách đơn hàng", roles: "ADMIN", guard: "" })
MERGE (fUpdateOrderStatus:Function { id: "updateOrderStatus", type: "MUTATION", input: "orderId: string, orderStatus: string, paymentStatus: string", output: "OrderSummary", desc: "Cập nhật trạng thái xử lý và thanh toán đơn hàng", roles: "ADMIN", guard: "" })
MERGE (fExportCsv:Function { id: "exportOrdersCsv", type: "QUERY", input: "status: string", output: "string", desc: "Xuất danh sách đơn hàng định dạng CSV UTF-8", roles: "ADMIN", guard: "" })
MERGE (fListAdminProducts:Function { id: "listAdminProducts", type: "QUERY", input: "", output: "ProductAdminItem[]", desc: "Lấy toàn bộ sản phẩm kèm tồn kho và trạng thái hiển thị", roles: "ADMIN", guard: "" })
MERGE (fUpsertProduct:Function { id: "upsertAdminProduct", type: "MUTATION", input: "id: string, slug: string, name: string, latinName: string, category: string, priceVnd: number, originalPriceVnd: number, weightLabel: string, shortDesc: string, stock: number, hasVideo: boolean, isActive: boolean", output: "ProductAdminItem", desc: "Tạo mới hoặc cập nhật thông tin sản phẩm trong kho", roles: "ADMIN", guard: "" })
MERGE (fGetMcpConsole:Function { id: "getMcpConsoleStatus", type: "QUERY", input: "", output: "McpConsoleStatus", desc: "Lấy danh sách tools MCP và lịch sử gọi gần đây", roles: "ADMIN", guard: "" })

MERGE (sAuth)-[:OWNS]->(fLoginAdmin)
MERGE (sAuth)-[:OWNS]->(fLogoutAdmin)
MERGE (sAuth)-[:OWNS]->(fVerifyAdmin)
MERGE (sAdmin)-[:OWNS]->(fGetKpis)
MERGE (sAdmin)-[:OWNS]->(fListAdminOrders)
MERGE (sAdmin)-[:OWNS]->(fUpdateOrderStatus)
MERGE (sAdmin)-[:OWNS]->(fExportCsv)
MERGE (sAdmin)-[:OWNS]->(fListAdminProducts)
MERGE (sAdmin)-[:OWNS]->(fUpsertProduct)
MERGE (sAdmin)-[:OWNS]->(fGetMcpConsole)

MERGE (fGetKpis)-[:DEPENDS_ON]->(fVerifyAdmin)
MERGE (fListAdminOrders)-[:DEPENDS_ON]->(fVerifyAdmin)
MERGE (fUpdateOrderStatus)-[:DEPENDS_ON]->(fVerifyAdmin)
MERGE (fExportCsv)-[:DEPENDS_ON]->(fVerifyAdmin)
MERGE (fListAdminProducts)-[:DEPENDS_ON]->(fVerifyAdmin)
MERGE (fUpsertProduct)-[:DEPENDS_ON]->(fVerifyAdmin)
MERGE (fGetMcpConsole)-[:DEPENDS_ON]->(fVerifyAdmin)

MERGE (wsAdm1:WorkflowStep { id: "adminOperations_step_1", name: "Đăng nhập khu vực Quản trị", order: 1 })
MERGE (wsAdm2:WorkflowStep { id: "adminOperations_step_2", name: "Theo dõi KPI & xử lý đơn hàng đa kênh", order: 2 })
MERGE (wsAdm3:WorkflowStep { id: "adminOperations_step_3", name: "Quản trị sản phẩm & kiểm tra MCP Console", order: 3 })

MERGE (wAdmin)-[:HAS_STEP]->(wsAdm1)
MERGE (wAdmin)-[:HAS_STEP]->(wsAdm2)
MERGE (wAdmin)-[:HAS_STEP]->(wsAdm3)
MERGE (wsAdm1)-[:NEXT_STEP]->(wsAdm2)
MERGE (wsAdm2)-[:NEXT_STEP]->(wsAdm3)
MERGE (wsAdm1)-[:EXECUTES]->(fLoginAdmin)
MERGE (wsAdm1)-[:EXECUTES]->(fLogoutAdmin)
MERGE (wsAdm2)-[:EXECUTES]->(fGetKpis)
MERGE (wsAdm2)-[:EXECUTES]->(fListAdminOrders)
MERGE (wsAdm2)-[:EXECUTES]->(fUpdateOrderStatus)
MERGE (wsAdm2)-[:EXECUTES]->(fExportCsv)
MERGE (wsAdm3)-[:EXECUTES]->(fListAdminProducts)
MERGE (wsAdm3)-[:EXECUTES]->(fUpsertProduct)
MERGE (wsAdm3)-[:EXECUTES]->(fGetMcpConsole)

// EXTENSION: Users/Roles & Auto-Sync RAG Embeddings
MERGE (sEmbedding:Service { id: "EmbeddingService", description: "Sinh và đồng bộ vector RAG (Gemini text-embedding-004 / local hybrid) cho sản phẩm" })
MERGE (fSyncEmb:Function { id: "syncAllProductEmbeddings", type: "MUTATION", input: "", output: "RagSyncResult", desc: "Đồng bộ lại toàn bộ vector RAG và dọn vector rác", roles: "ADMIN", guard: "" })
MERGE (fDelProduct:Function { id: "deleteAdminProduct", type: "MUTATION", input: "productId: string", output: "DeleteProductResult", desc: "Xóa hoặc ngừng bán sản phẩm và tự động xóa embedding cũ", roles: "ADMIN", guard: "role == ADMIN" })
MERGE (fListUsers:Function { id: "listAdminUsers", type: "QUERY", input: "", output: "AdminUserItem[]", desc: "Lấy danh sách tài khoản và phân quyền trong DB", roles: "ADMIN", guard: "role == ADMIN" })
MERGE (fUpsertUser:Function { id: "upsertAdminUser", type: "MUTATION", input: "id: string, username: string, displayName: string, role: string, password: string, isActive: boolean", output: "AdminUserItem", desc: "Tạo mới hoặc cập nhật tài khoản và role", roles: "ADMIN", guard: "role == ADMIN" })

MERGE (sEmbedding)-[:OWNS]->(fSyncEmb)
MERGE (sAdmin)-[:OWNS]->(fDelProduct)
MERGE (sAdmin)-[:OWNS]->(fListUsers)
MERGE (sAdmin)-[:OWNS]->(fUpsertUser)

MERGE (fSyncEmb)-[:DEPENDS_ON]->(fVerifyAdmin)
MERGE (fDelProduct)-[:DEPENDS_ON]->(fVerifyAdmin)
MERGE (fListUsers)-[:DEPENDS_ON]->(fVerifyAdmin)
MERGE (fUpsertUser)-[:DEPENDS_ON]->(fVerifyAdmin)
MERGE (fUpsertProduct)-[:DEPENDS_ON]->(fSyncEmb)
MERGE (fAiChat)-[:DEPENDS_ON]->(fSyncEmb)

MERGE (wsAdm3)-[:EXECUTES]->(fDelProduct)
MERGE (wsAdm3)-[:EXECUTES]->(fSyncEmb)
MERGE (wsAdm1)-[:EXECUTES]->(fListUsers)
MERGE (wsAdm1)-[:EXECUTES]->(fUpsertUser)

// EXTENSION: Customer Accounts & Personal Profile
MERGE (fRegCustomer:Function { id: "registerCustomer", type: "MUTATION", input: "username: string, email: string, password: string, displayName: string, phone: string, shippingAddress: string", output: "CustomerSessionResult", desc: "Đăng ký tài khoản khách hàng mới với role CUSTOMER (bằng email hoặc username) và phát hành session cookie", roles: "PUBLIC", guard: "" })
MERGE (fGetProfile:Function { id: "getMyProfileAndOrders", type: "QUERY", input: "token: string", output: "ProfileOrdersResult", desc: "Lấy thông tin cá nhân và lịch sử đơn hàng của tài khoản đang đăng nhập", roles: "CUSTOMER", guard: "validSession" })
MERGE (fUpdateProfile:Function { id: "updateMyProfile", type: "MUTATION", input: "displayName: string, email: string, phone: string, shippingAddress: string, currentPassword: string, newPassword: string", output: "ProfileResult", desc: "Cập nhật thông tin cá nhân và đổi mật khẩu tài khoản hiện tại", roles: "CUSTOMER", guard: "validSession" })
MERGE (fUpsertAddr:Function { id: "upsertMyAddress", type: "MUTATION", input: "label: string, recipientName: string, phone: string, province: string, district: string, ward: string, streetAddress: string, isDefault: boolean", output: "UserAddressItem[]", desc: "Thêm hoặc cập nhật địa chỉ trong sổ địa chỉ cá nhân của khách hàng", roles: "CUSTOMER", guard: "validSession" })
MERGE (fDelAddr:Function { id: "deleteMyAddress", type: "MUTATION", input: "addressId: string", output: "UserAddressItem[]", desc: "Xóa địa chỉ khỏi sổ địa chỉ cá nhân", roles: "CUSTOMER", guard: "validSession" })
MERGE (sGeo:Service { id: "GeoService", description: "Cung cấp danh mục Tỉnh/Quận/Phường Việt Nam và dịch tọa độ GPS sang địa chỉ chỉnh sửa được" })
MERGE (fReverseGeo:Function { id: "reverseGeocodeCoords", type: "QUERY", input: "lat: number, lng: number", output: "ReverseGeocodeResult", desc: "Chuyển tọa độ GPS hiện tại thành địa chỉ phân tách Tỉnh/Quận/Phường/Số nhà", roles: "PUBLIC", guard: "" })

MERGE (sAuth)-[:OWNS]->(fRegCustomer)
MERGE (sAuth)-[:OWNS]->(fGetProfile)
MERGE (sAuth)-[:OWNS]->(fUpdateProfile)
MERGE (sAuth)-[:OWNS]->(fUpsertAddr)
MERGE (sAuth)-[:OWNS]->(fDelAddr)
MERGE (sGeo)-[:OWNS]->(fReverseGeo)
MERGE (wsAdm1)-[:EXECUTES]->(fRegCustomer);
