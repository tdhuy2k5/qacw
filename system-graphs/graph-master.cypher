// =============================================================================
// MASTER FRONTEND SYSTEM GRAPH — QACW (Trường Sơn Bảo Các)
// =============================================================================

// --- SCOPE: Storefront & Product Discovery ---
MERGE (uHome:UINode { id: "Home", route: "/", title: "Trường Sơn Bảo Các — Trang Chủ", requiredRole: "PUBLIC", visibleIf: "", inPageStates: "VideoShowcaseModal" })
MERGE (uProductDetail:UINode { id: "ProductDetail", route: "/san-pham/[slug]", title: "Chi Tiết Bảo Dược", requiredRole: "PUBLIC", visibleIf: "", inPageStates: "FaqAccordion, SpecsTable" })
MERGE (uOrderLookup:UINode { id: "OrderLookup", route: "/tra-cuu", title: "Tra Cứu Đơn Hàng", requiredRole: "PUBLIC", visibleIf: "", inPageStates: "OrderLookupForm" })
MERGE (uAdmin:UINode { id: "AdminDashboard", route: "/admin", title: "Bảng Điều Khiển Quản Trị QACW", requiredRole: "PUBLIC", visibleIf: "", inPageStates: "AdminTabs" })

MERGE (iHeader:SharedIsland { id: "HeaderIsland", title: "Thanh Điều Hướng & Nút Giỏ Hàng", requiredRole: "PUBLIC", visibleIf: "" })
MERGE (iCatalog:SharedIsland { id: "CatalogExplorerIsland", title: "Kho Tàng Dược Liệu Explorer", requiredRole: "PUBLIC", visibleIf: "" })
MERGE (iCartDrawer:SharedIsland { id: "CartDrawerIsland", title: "Ngăn Kéo Giỏ Hàng & Đặt Hàng", requiredRole: "PUBLIC", visibleIf: "" })
MERGE (iAiChat:SharedIsland { id: "AiChatDrawerIsland", title: "Trợ Lý Chat AI Dược Liệu", requiredRole: "PUBLIC", visibleIf: "" })
MERGE (iProductGallery:SharedIsland { id: "ProductGalleryIsland", title: "Thư Viện Ảnh Bảo Dược", requiredRole: "PUBLIC", visibleIf: "" })
MERGE (iProductOrder:SharedIsland { id: "ProductOrderPanelIsland", title: "Khối Đặt Mua & Tư Vấn Zalo", requiredRole: "PUBLIC", visibleIf: "" })
MERGE (iOrderLookup:SharedIsland { id: "OrderLookupIsland", title: "Form Tra Cứu Đơn Hàng", requiredRole: "PUBLIC", visibleIf: "" })
MERGE (iAdminAuth:SharedIsland { id: "AdminAuthGateIsland", title: "Cổng Đăng Nhập Quản Trị", requiredRole: "PUBLIC", visibleIf: "!isAdminAuthenticated" })
MERGE (iAdminOrders:SharedIsland { id: "AdminOrdersIsland", title: "Quản Lý Đơn Hàng & KPI", requiredRole: "ADMIN", visibleIf: "isAdminAuthenticated && activeTab == 'orders'" })
MERGE (iAdminProducts:SharedIsland { id: "AdminProductsIsland", title: "Quản Lý Sản Phẩm & Tồn Kho", requiredRole: "ADMIN", visibleIf: "isAdminAuthenticated && activeTab == 'products'" })
MERGE (iAdminMcp:SharedIsland { id: "AdminMcpConsoleIsland", title: "Bảng Điều Khiển AI / MCP", requiredRole: "ADMIN", visibleIf: "isAdminAuthenticated && activeTab == 'mcp'" })

// Mount relationships
MERGE (uHome)-[:MOUNTS]->(iHeader)
MERGE (uHome)-[:MOUNTS]->(iCatalog)
MERGE (uHome)-[:MOUNTS]->(iCartDrawer)
MERGE (uHome)-[:MOUNTS]->(iAiChat)

MERGE (uProductDetail)-[:MOUNTS]->(iHeader)
MERGE (uProductDetail)-[:MOUNTS]->(iProductGallery)
MERGE (uProductDetail)-[:MOUNTS]->(iProductOrder)
MERGE (uProductDetail)-[:MOUNTS]->(iCartDrawer)
MERGE (uProductDetail)-[:MOUNTS]->(iAiChat)

MERGE (uOrderLookup)-[:MOUNTS]->(iHeader)
MERGE (uOrderLookup)-[:MOUNTS]->(iOrderLookup)
MERGE (uOrderLookup)-[:MOUNTS]->(iCartDrawer)
MERGE (uOrderLookup)-[:MOUNTS]->(iAiChat)

MERGE (uAdmin)-[:MOUNTS]->(iAdminAuth)
MERGE (uAdmin)-[:MOUNTS]->(iAdminOrders)
MERGE (uAdmin)-[:MOUNTS]->(iAdminProducts)
MERGE (uAdmin)-[:MOUNTS]->(iAdminMcp)

// Navigation edges
MERGE (iHeader)-[:NAVIGATES_TO { action: "goToHome", targetFunction: "", requiredRole: "PUBLIC", sends: "", trigger: "Click brand logo", location: "src/components/features/HeaderIsland.tsx", stateMutation: "" }]->(uHome)
MERGE (iHeader)-[:NAVIGATES_TO { action: "goToOrderLookup", targetFunction: "", requiredRole: "PUBLIC", sends: "", trigger: "Click Tra cứu đơn", location: "src/components/features/HeaderIsland.tsx", stateMutation: "" }]->(uOrderLookup)
MERGE (iHeader)-[:NAVIGATES_TO { action: "goToAdmin", targetFunction: "", requiredRole: "PUBLIC", sends: "", trigger: "Click Quản trị", location: "src/components/features/HeaderIsland.tsx", stateMutation: "" }]->(uAdmin)
MERGE (iCatalog)-[:NAVIGATES_TO { action: "openProductDetail", targetFunction: "getProductBySlug", requiredRole: "PUBLIC", sends: "slug: string", trigger: "Click product card", location: "src/components/features/CatalogExplorerIsland.tsx", stateMutation: "" }]->(uProductDetail)
MERGE (uProductDetail)-[:NAVIGATES_TO { action: "openRelatedProduct", targetFunction: "getProductBySlug", requiredRole: "PUBLIC", sends: "slug: string", trigger: "Click related product card", location: "src/app/san-pham/[slug]/page.tsx", stateMutation: "" }]->(uProductDetail)

// Storefront & Cart & AI MUTATES_STATE edges (Delegation Rule: strictly from Islands)
MERGE (iCatalog)-[:MUTATES_STATE { action: "filterCatalog", targetFunction: "listProducts", requiredRole: "PUBLIC", sends: "query: string, category: string, videoOnly: boolean", trigger: "Search input, category pill, or video toggle", location: "src/components/features/CatalogExplorerIsland.tsx", stateMutation: "products[]" }]->(iCatalog)
MERGE (iProductOrder)-[:MUTATES_STATE { action: "addProductToCart", targetStep: "cartAndOrdering_step_1", requiredRole: "PUBLIC", sends: "productId: string, quantity: number", trigger: "Click Thêm Vào Giỏ", location: "src/components/features/ProductOrderPanelIsland.tsx", stateMutation: "cartItems[]" }]->(iCartDrawer)
MERGE (iProductOrder)-[:MUTATES_STATE { action: "buyNowWebOrder", targetFunction: "createOrder", requiredRole: "PUBLIC", sends: "customerName: string, customerPhone: string, shippingAddress: string, paymentMethod: string, items: OrderItemInput[], channel: string, note: string", trigger: "Click Mua Ngay & submit modal", location: "src/components/features/ProductOrderPanelIsland.tsx", stateMutation: "createdOrder" }]->(iProductOrder)
MERGE (iProductOrder)-[:MUTATES_STATE { action: "consultViaZalo", targetFunction: "buildZaloConsultationUrl", requiredRole: "PUBLIC", sends: "items: ZaloItemInput[], note: string", trigger: "Click Tư Vấn Qua Zalo", location: "src/components/features/ProductOrderPanelIsland.tsx", stateMutation: "openExternalZalo" }]->(iProductOrder)

MERGE (iCartDrawer)-[:MUTATES_STATE { action: "submitWebOrder", targetFunction: "createOrder", requiredRole: "PUBLIC", sends: "customerName: string, customerPhone: string, shippingAddress: string, paymentMethod: string, items: OrderItemInput[], channel: string, note: string", trigger: "Submit checkout form", location: "src/components/features/CartDrawerIsland.tsx", stateMutation: "lastOrderCode, clearCart" }]->(iCartDrawer)
MERGE (iCartDrawer)-[:MUTATES_STATE { action: "checkoutViaZalo", targetFunction: "buildZaloConsultationUrl", requiredRole: "PUBLIC", sends: "items: ZaloItemInput[], note: string", trigger: "Click Tư vấn & Đặt qua Zalo", location: "src/components/features/CartDrawerIsland.tsx", stateMutation: "openExternalZalo" }]->(iCartDrawer)

MERGE (iOrderLookup)-[:MUTATES_STATE { action: "lookupOrder", targetFunction: "lookupOrderPublic", requiredRole: "PUBLIC", sends: "orderCode: string, phone: string", trigger: "Submit order lookup form", location: "src/components/features/OrderLookupIsland.tsx", stateMutation: "orderLookupResult" }]->(iOrderLookup)

MERGE (iAiChat)-[:MUTATES_STATE { action: "sendAiMessage", targetFunction: "chatWithHerbalist", requiredRole: "PUBLIC", sends: "message: string, history: ChatMessage[]", trigger: "Submit AI chat prompt", location: "src/components/features/AiChatDrawerIsland.tsx", stateMutation: "chatMessages[]" }]->(iAiChat)

// --- SCOPE: Admin Operations ---
MERGE (iAdminAuth)-[:MUTATES_STATE { action: "submitAdminLogin", targetFunction: "loginAdmin", requiredRole: "PUBLIC", sends: "password: string", trigger: "Submit admin login form", location: "src/components/features/AdminAuthGateIsland.tsx", stateMutation: "isAdminAuthenticated" }]->(uAdmin)
MERGE (iAdminAuth)-[:TRANSITIONS_TO { if: "authenticated == true", animation: "fadeIn" }]->(iAdminOrders)

MERGE (iAdminOrders)-[:MUTATES_STATE { action: "loadDashboardKpis", targetFunction: "getDashboardKpis", requiredRole: "ADMIN", sends: "", trigger: "Mount admin orders tab", location: "src/components/features/AdminOrdersIsland.tsx", stateMutation: "kpis" }]->(iAdminOrders)
MERGE (iAdminOrders)-[:MUTATES_STATE { action: "searchAdminOrders", targetFunction: "listAdminOrders", requiredRole: "ADMIN", sends: "query: string, status: string, page: number, pageSize: number", trigger: "Search, filter status, or paginate", location: "src/components/features/AdminOrdersIsland.tsx", stateMutation: "ordersPage" }]->(iAdminOrders)
MERGE (iAdminOrders)-[:MUTATES_STATE { action: "changeOrderStatus", targetFunction: "updateOrderStatus", requiredRole: "ADMIN", sends: "orderId: string, orderStatus: string, paymentStatus: string", trigger: "Update order/payment status select", location: "src/components/features/AdminOrdersIsland.tsx", stateMutation: "ordersPage" }]->(iAdminOrders)
MERGE (iAdminOrders)-[:MUTATES_STATE { action: "exportOrdersFile", targetFunction: "exportOrdersCsv", requiredRole: "ADMIN", sends: "status: string", trigger: "Click Xuất file", location: "src/components/features/AdminOrdersIsland.tsx", stateMutation: "downloadCsv" }]->(iAdminOrders)
MERGE (iAdminOrders)-[:MUTATES_STATE { action: "logoutAdminSession", targetFunction: "logoutAdmin", requiredRole: "PUBLIC", sends: "", trigger: "Click Đăng xuất", location: "src/components/features/AdminOrdersIsland.tsx", stateMutation: "isAdminAuthenticated = false" }]->(iAdminAuth)

MERGE (iAdminProducts)-[:MUTATES_STATE { action: "loadAdminProducts", targetFunction: "listAdminProducts", requiredRole: "ADMIN", sends: "", trigger: "Mount products tab", location: "src/components/features/AdminProductsIsland.tsx", stateMutation: "adminProducts[]" }]->(iAdminProducts)
MERGE (iAdminProducts)-[:MUTATES_STATE { action: "saveAdminProduct", targetFunction: "upsertAdminProduct", requiredRole: "ADMIN", sends: "id: string, slug: string, name: string, latinName: string, category: string, priceVnd: number, originalPriceVnd: number, weightLabel: string, shortDesc: string, stock: number, hasVideo: boolean, isActive: boolean", trigger: "Submit product editor form", location: "src/components/features/AdminProductsIsland.tsx", stateMutation: "adminProducts[]" }]->(iAdminProducts)

MERGE (iAdminMcp)-[:MUTATES_STATE { action: "loadMcpConsole", targetFunction: "getMcpConsoleStatus", requiredRole: "ADMIN", sends: "", trigger: "Mount AI / MCP tab", location: "src/components/features/AdminMcpConsoleIsland.tsx", stateMutation: "mcpStatus" }]->(iAdminMcp)
MERGE (iAdminMcp)-[:MUTATES_STATE { action: "testMcpRpc", targetFunction: "handleMcpJsonRpc", requiredRole: "PUBLIC", sends: "method: string, params: JsonObject", trigger: "Click Test JSON-RPC", location: "src/components/features/AdminMcpConsoleIsland.tsx", stateMutation: "mcpTestResponse" }]->(iAdminMcp)
MERGE (iAdminMcp)-[:MUTATES_STATE { action: "syncRagIndex", targetFunction: "syncAllProductEmbeddings", requiredRole: "ADMIN", sends: "", trigger: "Click Đồng bộ RAG Embeddings ngay", location: "src/components/features/AdminMcpConsoleIsland.tsx", stateMutation: "ragStatus" }]->(iAdminMcp)
MERGE (iAdminProducts)-[:MUTATES_STATE { action: "removeAdminProduct", targetFunction: "deleteAdminProduct", requiredRole: "ADMIN", sends: "productId: string", trigger: "Click Xóa sản phẩm", location: "src/components/features/AdminProductsIsland.tsx", stateMutation: "adminProducts[]" }]->(iAdminProducts)

MERGE (iAdminUsers:SharedIsland { id: "AdminUsersIsland", title: "Quản Lý Tài Khoản & Phân Quyền", requiredRole: "ADMIN", visibleIf: "isAdminAuthenticated && activeTab == 'users'" })
MERGE (uAdmin)-[:MOUNTS]->(iAdminUsers)
MERGE (iAdminUsers)-[:MUTATES_STATE { action: "loadAdminUsers", targetFunction: "listAdminUsers", requiredRole: "ADMIN", sends: "", trigger: "Mount users tab", location: "src/components/features/AdminUsersIsland.tsx", stateMutation: "users[]" }]->(iAdminUsers)
MERGE (iAdminUsers)-[:MUTATES_STATE { action: "saveAdminUser", targetFunction: "upsertAdminUser", requiredRole: "ADMIN", sends: "id: string, username: string, displayName: string, role: string, password: string, isActive: boolean", trigger: "Submit user editor form", location: "src/components/features/AdminUsersIsland.tsx", stateMutation: "users[]" }]->(iAdminUsers)

// --- SCOPE: Dedicated AI Consultation Workspace ---
MERGE (uAiChat:UINode { id: "AiConsultation", route: "/tu-van-ai", title: "Tư Vấn Lương Y AI", requiredRole: "PUBLIC", visibleIf: "", inPageStates: "ChatSessionsSidebar, AiQuickOrderCard" })
MERGE (iAiWorkspace:SharedIsland { id: "AiChatWorkspaceIsland", title: "Không Gian Chat AI Toàn Màn Hình", requiredRole: "PUBLIC", visibleIf: "" })
MERGE (uAiChat)-[:MOUNTS]->(iHeader)
MERGE (uAiChat)-[:MOUNTS]->(iAiWorkspace)
MERGE (uAiChat)-[:MOUNTS]->(iCartDrawer)
MERGE (iHeader)-[:NAVIGATES_TO { action: "goToAiChat", targetFunction: "", requiredRole: "PUBLIC", sends: "", trigger: "Click Tư vấn AI", location: "src/components/features/HeaderIsland.tsx", stateMutation: "" }]->(uAiChat)
MERGE (iAiWorkspace)-[:MUTATES_STATE { action: "sendFullChatAiMessage", targetFunction: "chatWithHerbalist", requiredRole: "PUBLIC", sends: "message: string, history: ChatMessage[]", trigger: "Send message in full AI workspace", location: "src/components/features/AiChatWorkspaceIsland.tsx", stateMutation: "chatSessions[]" }]->(iAiWorkspace)

// --- SCOPE: Customer Account & Personal Profile ---
MERGE (uAccount:UINode { id: "AccountPortal", route: "/tai-khoan", title: "Tài Khoản & Trang Cá Nhân", requiredRole: "PUBLIC", visibleIf: "", inPageStates: "LoginForm, RegisterForm, ProfileEditor, MyOrdersList" })
MERGE (iAccountPortal:SharedIsland { id: "AccountPortalIsland", title: "Đăng Nhập, Đăng Ký & Trang Cá Nhân", requiredRole: "PUBLIC", visibleIf: "" })
MERGE (uAccount)-[:MOUNTS]->(iHeader)
MERGE (uAccount)-[:MOUNTS]->(iAccountPortal)
MERGE (uAccount)-[:MOUNTS]->(iCartDrawer)
MERGE (iHeader)-[:NAVIGATES_TO { action: "goToAccountPortal", targetFunction: "", requiredRole: "PUBLIC", sends: "", trigger: "Click Đăng nhập or User Name", location: "src/components/features/HeaderIsland.tsx", stateMutation: "" }]->(uAccount)
MERGE (iAccountPortal)-[:MUTATES_STATE { action: "registerNewCustomer", targetFunction: "registerCustomer", requiredRole: "PUBLIC", sends: "username: string, email: string, password: string, displayName: string, phone: string, shippingAddress: string", trigger: "Submit customer registration form", location: "src/components/features/AccountPortalIsland.tsx", stateMutation: "session" }]->(iAccountPortal)
MERGE (iAccountPortal)-[:MUTATES_STATE { action: "loadPersonalProfile", targetFunction: "getMyProfileAndOrders", requiredRole: "CUSTOMER", sends: "token: string", trigger: "Load profile on /tai-khoan", location: "src/components/features/AccountPortalIsland.tsx", stateMutation: "profile, orders[]" }]->(iAccountPortal)
MERGE (iAccountPortal)-[:MUTATES_STATE { action: "savePersonalProfile", targetFunction: "updateMyProfile", requiredRole: "CUSTOMER", sends: "displayName: string, email: string, phone: string, shippingAddress: string, currentPassword: string, newPassword: string", trigger: "Submit personal profile form", location: "src/components/features/AccountPortalIsland.tsx", stateMutation: "profile" }]->(iAccountPortal)
MERGE (iAccountPortal)-[:MUTATES_STATE { action: "saveUserAddress", targetFunction: "upsertMyAddress", requiredRole: "CUSTOMER", sends: "label: string, recipientName: string, phone: string, province: string, district: string, ward: string, streetAddress: string, isDefault: boolean", trigger: "Submit new address in Sổ địa chỉ", location: "src/components/features/AccountPortalIsland.tsx", stateMutation: "addresses[]" }]->(iAccountPortal)
MERGE (iAccountPortal)-[:MUTATES_STATE { action: "removeUserAddress", targetFunction: "deleteMyAddress", requiredRole: "CUSTOMER", sends: "addressId: string", trigger: "Click delete address", location: "src/components/features/AccountPortalIsland.tsx", stateMutation: "addresses[]" }]->(iAccountPortal)
MERGE (iCartDrawer)-[:MUTATES_STATE { action: "detectGpsAddress", targetFunction: "reverseGeocodeCoords", requiredRole: "PUBLIC", sends: "lat: number, lng: number", trigger: "Click Lấy vị trí hiện tại (GPS)", location: "src/components/features/AddressSelectorBlock.tsx", stateMutation: "shippingAddress" }]->(iCartDrawer);
