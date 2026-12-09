import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const PORT = 3199;
const BASE = `http://127.0.0.1:${PORT}`;
const TMP_DB = path.join(process.cwd(), "data", "qacw-e2e-test.db");

function cleanupDb() {
  for (const suffix of ["", "-wal", "-shm"]) {
    const f = `${TMP_DB}${suffix}`;
    if (fs.existsSync(f)) fs.rmSync(f, { force: true });
  }
}

async function waitForServer(timeoutMs = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`${BASE}/api/products`);
      if (res.ok) return;
    } catch {
      // Wait for boot
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error("Next.js server did not become ready in time");
}

async function main() {
  cleanupDb();

  const child = spawn(
    process.execPath,
    [path.join(process.cwd(), "node_modules", "next", "dist", "bin", "next"), "start", "-p", String(PORT)],
    {
      cwd: process.cwd(),
      env: {
        ...process.env,
        QACW_FORCE_LOCAL_DB: "1",
        TURSO_DATABASE_URL: "",
        TURSO_AUTH_TOKEN: "",
        QACW_DB_PATH: TMP_DB,
        QACW_SESSION_SECRET: process.env.QACW_SESSION_SECRET || "e2e-test-session-secret-2026",
      },
      stdio: ["ignore", "pipe", "pipe"],
    },
  );

  try {
    await waitForServer();

    // 1. SSR/HTML pages & role-gated navbar check
    for (const route of [
      "/",
      "/san-pham/pad-meo-den-nullh2o",
      "/tra-cuu",
      "/tu-van-ai",
      "/tai-khoan",
      "/admin",
    ]) {
      const res = await fetch(`${BASE}${route}`);
      assert.equal(res.status, 200, `Expected 200 for ${route}`);
      const html = await res.text();
      assert.ok(html.includes("NULLH2O Gear"), `Missing brand title on ${route}`);
      if (route === "/") {
        assert.ok(
          !html.includes('href="/admin"'),
          "Public navbar must hide /admin link when unauthenticated",
        );
      }
    }

    // 2. Public Catalog & Inspection APIs
    const prodRes = await fetch(`${BASE}/api/products?category=${encodeURIComponent("Pad Mini 26x21")}`);
    assert.equal(prodRes.status, 200);
    const prodJson = await prodRes.json();
    assert.equal(prodJson.ok, true);
    assert.ok(prodJson.data.items.length >= 3);

    const detailRes = await fetch(`${BASE}/api/products/pad-meo-den-nullh2o`);
    assert.equal(detailRes.status, 200);
    const detailJson = await detailRes.json();
    assert.equal(detailJson.data.product.priceVnd, 55000);

    // 3. Web Order Creation + Lookup Guard
    const orderRes = await fetch(`${BASE}/api/orders`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        customerName: "Nguyễn Văn An",
        customerPhone: "0912345678",
        shippingAddress: "12 Hàng Đào, Hoàn Kiếm, Hà Nội",
        paymentMethod: "COD",
        items: [{ productId: "prod-pad-meo-den", quantity: 2 }],
      }),
    });
    assert.equal(orderRes.status, 201);
    const orderJson = await orderRes.json();
    const createdCode = orderJson.data.order.orderCode;
    assert.equal(orderJson.data.order.totalVnd, 110000);

    const badLookup = await fetch(
      `${BASE}/api/orders/lookup?orderCode=${createdCode}&phone=9999`,
    );
    assert.equal(badLookup.status, 404);

    const okLookup = await fetch(
      `${BASE}/api/orders/lookup?orderCode=${createdCode}&phone=5678`,
    );
    assert.equal(okLookup.status, 200);

    // 4. AI Chat (Strict Fail-Fast without key OR Live Gemini RAG with key) + MCP Quick Order
    const aiRes = await fetch(`${BASE}/api/ai/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: "Tư vấn pad mèo đen chống nước" }),
    });
    const aiJson = await aiRes.json();
    if (aiRes.status === 503) {
      assert.equal(aiJson.ok, false);
      assert.equal(aiJson.error.code, "GEMINI_NOT_CONFIGURED");
    } else {
      assert.equal(aiRes.status, 200);
      assert.ok(aiJson.data.suggestedProducts.length > 0);
      assert.equal(aiJson.data.ragMode, "gemini-rag");
    }

    const aiOrderRes = await fetch(`${BASE}/api/ai/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        message: "Đặt hàng qua AI MCP",
        quickOrder: {
          customerName: "Chị Lan Chat AI",
          customerPhone: "0933112233",
          shippingAddress: "24 Phố Huế, Hà Nội",
          items: [{ productId: "prod-pad-ho-cam", quantity: 1 }],
        },
      }),
    });
    assert.equal(aiOrderRes.status, 200);
    const aiOrderJson = await aiOrderRes.json();
    assert.ok(aiOrderJson.data.createdOrderCode.startsWith("QACW-"));
    assert.equal(aiOrderJson.data.mcpToolUsed, "Đặt hàng qua Trợ lý AI");

    const mcpInit = await fetch(`${BASE}/api/mcp`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize" }),
    });
    assert.equal(mcpInit.status, 200);

    const mcpCall = await fetch(`${BASE}/api/mcp`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 2,
        method: "tools/call",
        params: {
          name: "create_order",
          arguments: {
            customerName: "Khách MCP",
            customerPhone: "0987654321",
            shippingAddress: "55 Lý Thường Kiệt, Hà Nội",
            items: [{ productId: "prod-pad-corgi", quantity: 1 }],
          },
        },
      }),
    });
    assert.equal(mcpCall.status, 200);
    const mcpCallJson = await mcpCall.json();
    assert.equal(mcpCallJson.result.structuredContent.channel, "AI MCP");

    // 5. Admin Security Boundary + Login + Operations
    const unauthAdmin = await fetch(`${BASE}/api/admin/orders`);
    assert.equal(unauthAdmin.status, 401);

    const loginRes = await fetch(`${BASE}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: "admin", password: process.env.SEED_ADMIN_PASSWORD || "admin@123" }),
    });
    assert.equal(loginRes.status, 200);
    const setCookie = loginRes.headers.get("set-cookie");
    assert.ok(setCookie, "Expected session cookie");
    const cookieHeader = setCookie.split(";")[0];

    const adminOrders = await fetch(`${BASE}/api/admin/orders`, {
      headers: { Cookie: cookieHeader },
    });
    assert.equal(adminOrders.status, 200);
    const adminOrdersJson = await adminOrders.json();
    assert.equal(adminOrdersJson.data.kpis.totalOrders, 7); // 4 seeded + 1 Web + 1 AI Chat + 1 MCP JSON-RPC

    const patchRes = await fetch(`${BASE}/api/admin/orders`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Cookie: cookieHeader },
      body: JSON.stringify({
        orderId: orderJson.data.order.id,
        orderStatus: "confirmed",
        paymentStatus: "paid",
      }),
    });
    assert.equal(patchRes.status, 200);
    const patchJson = await patchRes.json();
    assert.equal(patchJson.data.order.orderStatus, "confirmed");

    const csvRes = await fetch(`${BASE}/api/admin/orders/export`, {
      headers: { Cookie: cookieHeader },
    });
    assert.equal(csvRes.status, 200);
    const csvText = await csvRes.text();
    assert.ok(csvText.includes(createdCode));

    const mcpAdminRes = await fetch(`${BASE}/api/admin/mcp`, {
      headers: { Cookie: cookieHeader },
    });
    assert.equal(mcpAdminRes.status, 200);
    const mcpAdminJson = await mcpAdminRes.json();
    assert.ok(mcpAdminJson.data.recentLogs.length >= 2);
    const baselineProducts = mcpAdminJson.data.ragStatus.totalActiveProducts;
    assert.equal(baselineProducts, 15);

    const hasGemini = mcpAdminJson.data.ragStatus.geminiConfigured;
    const syncRes = await fetch(`${BASE}/api/admin/rag/sync`, {
      method: "POST",
      headers: { Cookie: cookieHeader },
    });
    if (!hasGemini) {
      assert.equal(syncRes.status, 503);
      assert.equal(mcpAdminJson.data.ragStatus.geminiEmbeddings, 0);
      assert.ok(
        mcpAdminJson.data.recentLogs.some((l) => l.responseStatus === "ERROR"),
        "Expected failed AI call to be logged as ERROR in mcp_logs",
      );
    } else {
      assert.equal(syncRes.status, 200);
    }

    // 6. Product CRUD + Strict RAG Sync Reporting + Cascade Delete
    const newProdRes = await fetch(`${BASE}/api/admin/products`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookieHeader },
      body: JSON.stringify({
        slug: "pad-soi-bac-test-rag",
        name: "Pad Sói Bạc Test RAG",
        latinName: "NULLH2O Test",
        category: "Pad Mini 26x21",
        priceVnd: 75000,
        weightLabel: "26x21(cm)",
        shortDesc: "Pad chuột tốc độ cao màu xám bạc tối giản chống trượt và chống nước",
        stock: 10,
        hasVideo: false,
        isActive: true,
      }),
    });
    assert.equal(newProdRes.status, 200);
    const newProdJson = await newProdRes.json();
    const createdProdId = newProdJson.data.product.id;
    assert.equal(newProdJson.data.ragSync.synced, hasGemini);

    const afterAddMcp = await (
      await fetch(`${BASE}/api/admin/mcp`, { headers: { Cookie: cookieHeader } })
    ).json();
    assert.equal(afterAddMcp.data.ragStatus.totalActiveProducts, baselineProducts + 1);
    if (hasGemini) {
      assert.equal(afterAddMcp.data.ragStatus.geminiEmbeddings, baselineProducts + 1);
    }

    const delProdRes = await fetch(
      `${BASE}/api/admin/products?id=${encodeURIComponent(createdProdId)}`,
      { method: "DELETE", headers: { Cookie: cookieHeader } },
    );
    assert.equal(delProdRes.status, 200);
    const delProdJson = await delProdRes.json();
    assert.equal(delProdJson.data.mode, "hard_deleted");
    assert.equal(delProdJson.data.removedEmbeddingRows, hasGemini ? 1 : 0);

    const afterDelMcp = await (
      await fetch(`${BASE}/api/admin/mcp`, { headers: { Cookie: cookieHeader } })
    ).json();
    assert.equal(afterDelMcp.data.ragStatus.totalActiveProducts, baselineProducts);
    if (hasGemini) {
      assert.equal(afterDelMcp.data.ragStatus.geminiEmbeddings, baselineProducts);
    }

    // 7. DB Users & Role RBAC (ADMIN vs STAFF)
    const usersRes = await fetch(`${BASE}/api/admin/users`, {
      headers: { Cookie: cookieHeader },
    });
    assert.equal(usersRes.status, 200);
    const usersJson = await usersRes.json();
    assert.ok(usersJson.data.items.some((u) => u.username === "admin" && u.role === "ADMIN"));

    const staffLoginRes = await fetch(`${BASE}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: "duocsi", password: "duocsi@123" }),
    });
    assert.equal(staffLoginRes.status, 200);
    const staffCookie = staffLoginRes.headers.get("set-cookie").split(";")[0];

    const staffUsersForbidden = await fetch(`${BASE}/api/admin/users`, {
      headers: { Cookie: staffCookie },
    });
    assert.equal(staffUsersForbidden.status, 403);

    // 8. Customer registration, personal profile & RBAC isolation from admin APIs
    const regRes = await fetch(`${BASE}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        username: "khachhang01",
        password: "matkhau123",
        displayName: "Nguyễn Thị Hoa",
        phone: "0911222333",
        shippingAddress: "12 Lý Thường Kiệt, Hà Nội",
      }),
    });
    assert.equal(regRes.status, 201);
    const regJson = await regRes.json();
    assert.equal(regJson.data.role, "CUSTOMER");
    const customerCookie = regRes.headers.get("set-cookie").split(";")[0];

    const customerAdminForbidden = await fetch(`${BASE}/api/admin/orders`, {
      headers: { Cookie: customerCookie },
    });
    assert.equal(customerAdminForbidden.status, 403);

    const patchProfileRes = await fetch(`${BASE}/api/account/profile`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Cookie: customerCookie,
      },
      body: JSON.stringify({
        displayName: "Nguyễn Thị Hoa (VIP)",
        phone: "0911222333",
        shippingAddress: "99 Hai Bà Trưng, Hà Nội",
      }),
    });
    assert.equal(patchProfileRes.status, 200);
    const profileGet = await (
      await fetch(`${BASE}/api/account/profile`, { headers: { Cookie: customerCookie } })
    ).json();
    assert.equal(profileGet.data.profile.displayName, "Nguyễn Thị Hoa (VIP)");
    assert.equal(profileGet.data.profile.shippingAddress, "99 Hai Bà Trưng, Hà Nội");

    // 9. Email-only registration + login via email
    const emailRegRes = await fetch(`${BASE}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "hoa.mail@example.com",
        password: "matkhau123",
        displayName: "Trần Minh Mail",
      }),
    });
    assert.equal(emailRegRes.status, 201);
    const emailLoginRes = await fetch(`${BASE}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        identifier: "hoa.mail@example.com",
        password: "matkhau123",
      }),
    });
    assert.equal(emailLoginRes.status, 200);
    const emailLoginJson = await emailLoginRes.json();
    assert.equal(emailLoginJson.data.email, "hoa.mail@example.com");

    // 10. Multi-address book & VN province API
    const geoRes = await fetch(`${BASE}/api/geo/vn`);
    assert.equal(geoRes.status, 200);
    const geoJson = await geoRes.json();
    assert.ok(geoJson.data.items.length >= 63);

    const revGeoRes = await fetch(`${BASE}/api/geo/reverse?lat=21.028511&lng=105.804817`);
    assert.equal(revGeoRes.status, 200);
    const revGeoJson = await revGeoRes.json();
    assert.ok(revGeoJson.data.province.includes("Hà Nội"));

    const addAddr1 = await fetch(`${BASE}/api/account/addresses`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: customerCookie,
      },
      body: JSON.stringify({
        label: "Nhà riêng",
        recipientName: "Nguyễn Thị Hoa",
        phone: "0911222333",
        province: "Thành phố Hà Nội",
        district: "Quận Hoàn Kiếm",
        ward: "Phường Tràng Tiền",
        streetAddress: "Số 24 Phố Huế",
        isDefault: true,
      }),
    });
    assert.equal(addAddr1.status, 200);
    const addAddr2 = await fetch(`${BASE}/api/account/addresses`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: customerCookie,
      },
      body: JSON.stringify({
        label: "Cơ quan",
        recipientName: "Nguyễn Thị Hoa",
        phone: "0911222333",
        province: "Thành phố Hồ Chí Minh",
        district: "Quận 1",
        ward: "Phường Bến Nghé",
        streetAddress: "Số 18 Lê Lợi",
        isDefault: false,
      }),
    });
    assert.equal(addAddr2.status, 200);
    const addrListJson = await addAddr2.json();
    assert.equal(addrListJson.data.items.length, 2);

    // Ordering with a new custom address auto-saves it (1 user -> many addresses),
    // and reordering with the same address deduplicates cleanly.
    const autoAddrRes1 = await fetch(`${BASE}/api/orders`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: customerCookie,
      },
      body: JSON.stringify({
        customerName: "Nguyễn Thị Hoa",
        customerPhone: "0911222333",
        shippingAddress: "Số 55 Đường Giải Phóng, Hà Nội",
        paymentMethod: "COD",
        channel: "Web",
        items: [{ productId: "prod-pad-meo-den", quantity: 1 }],
      }),
    });
    assert.equal(autoAddrRes1.status, 201);
    const afterOrderAddrs = await (
      await fetch(`${BASE}/api/account/addresses`, { headers: { Cookie: customerCookie } })
    ).json();
    assert.equal(afterOrderAddrs.data.items.length, 3);

    const autoAddrRes2 = await fetch(`${BASE}/api/orders`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: customerCookie,
      },
      body: JSON.stringify({
        customerName: "Nguyễn Thị Hoa",
        customerPhone: "0911222333",
        shippingAddress: "  số 55 đường giải phóng,  Hà Nội ",
        paymentMethod: "COD",
        channel: "Web",
        items: [{ productId: "prod-pad-meo-den", quantity: 1 }],
      }),
    });
    assert.equal(autoAddrRes2.status, 201);
    const afterDupOrderAddrs = await (
      await fetch(`${BASE}/api/account/addresses`, { headers: { Cookie: customerCookie } })
    ).json();
    assert.equal(afterDupOrderAddrs.data.items.length, 3);

    // Same address + new phone number should also save as a new selectable entry
    const newPhoneRes = await fetch(`${BASE}/api/orders`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: customerCookie,
      },
      body: JSON.stringify({
        customerName: "Nguyễn Thị Hoa",
        customerPhone: "0988777666",
        shippingAddress: "Số 55 Đường Giải Phóng, Hà Nội",
        paymentMethod: "COD",
        channel: "Web",
        items: [{ productId: "prod-pad-meo-den", quantity: 1 }],
      }),
    });
    assert.equal(newPhoneRes.status, 201);
    const afterNewPhoneAddrs = await (
      await fetch(`${BASE}/api/account/addresses`, { headers: { Cookie: customerCookie } })
    ).json();
    assert.equal(afterNewPhoneAddrs.data.items.length, 4);
    assert.ok(afterNewPhoneAddrs.data.items.some((a) => a.phone === "0988777666"));

    // 11. Standalone Custom Pad Feature (completely isolated from orders table, no preset pricing)
    const customPageRes = await fetch(`${BASE}/pad-custom`);
    assert.equal(customPageRes.status, 200);
    const customPageHtml = await customPageRes.text();
    assert.ok(customPageHtml.includes("Đặt Pad Chuột"));
    assert.ok(customPageHtml.includes("Những Người Đã Đặt Custom"));

    const preOrdersCount = (
      await (await fetch(`${BASE}/api/admin/orders`, { headers: { Cookie: cookieHeader } })).json()
    ).data.kpis.totalOrders;

    const listCustomRes = await fetch(`${BASE}/api/custom-pads`);
    assert.equal(listCustomRes.status, 200);
    const listCustomJson = await listCustomRes.json();
    assert.ok(Array.isArray(listCustomJson.data.items));
    assert.equal(listCustomJson.data.totalCustomOrdersCount, 0);

    // Reject invalid image format
    const badImgRes = await fetch(`${BASE}/api/custom-pads`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        widthCm: 80,
        heightCm: 30,
        imageData: "javascript:alert(1)",
        customerName: "Test Bad",
        customerPhone: "0912345678",
        shippingAddress: "123 Lê Lợi, Hà Nội",
      }),
    });
    assert.equal(badImgRes.status, 400);

    // Reject out-of-range numeric dimensions
    const badDimRes = await fetch(`${BASE}/api/custom-pads`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        widthCm: 5,
        heightCm: 200,
        imageData:
          "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
        customerName: "Test Dim",
        customerPhone: "0912345678",
        shippingAddress: "123 Lê Lợi, Hà Nội",
      }),
    });
    assert.equal(badDimRes.status, 400);

    // Order 1: upload custom PNG image with arbitrary numeric size 70x35 cm (no preset price)
    const tinyPngDataUrl =
      "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";
    const customOrder1Res = await fetch(`${BASE}/api/custom-pads`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: customerCookie,
      },
      body: JSON.stringify({
        widthCm: 70,
        heightCm: 35,
        imageData: tinyPngDataUrl,
        customerName: "Nguyễn Thị Hoa",
        customerPhone: "0911222333",
        shippingAddress: "Số 55 Đường Giải Phóng, Hà Nội",
      }),
    });
    assert.equal(customOrder1Res.status, 201);
    const customOrder1Json = await customOrder1Res.json();
    const createdCustom = customOrder1Json.data.customOrder;
    assert.ok(createdCustom.requestCode.startsWith("CPAD-"));
    assert.equal(createdCustom.sizeCode, "70x35");
    assert.equal(createdCustom.widthCm, 70);
    assert.equal(createdCustom.heightCm, 35);
    assert.equal(createdCustom.quotedPriceVnd, null);
    const createdCustomId = createdCustom.id;

    // Order 2: copy existing custom pad config from Order 1
    const copyOrderRes = await fetch(`${BASE}/api/custom-pads`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: customerCookie,
      },
      body: JSON.stringify({
        widthCm: 70,
        heightCm: 35,
        imageData: tinyPngDataUrl,
        sourceConfigId: createdCustomId,
        customerName: "Trần Văn Bình",
        customerPhone: "0911222444",
        shippingAddress: "12 Phố Huế, Hà Nội",
      }),
    });
    assert.equal(copyOrderRes.status, 201);

    // Verify old orders table count is 100% unaffected by custom pad orders
    const postOrdersCount = (
      await (await fetch(`${BASE}/api/admin/orders`, { headers: { Cookie: cookieHeader } })).json()
    ).data.kpis.totalOrders;
    assert.equal(postOrdersCount, preOrdersCount);

    // Verify copiesCount incremented on the real custom order and both appear in gallery
    const afterCustomListJson = await (
      await fetch(`${BASE}/api/custom-pads`)
    ).json();
    const updatedCustom1 = afterCustomListJson.data.items.find((i) => i.id === createdCustomId);
    assert.equal(updatedCustom1.copiesCount, 1);

    // Verify admin custom pad endpoints & RBAC
    const unauthCustomPatch = await fetch(`${BASE}/api/admin/custom-pads`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Cookie: customerCookie },
      body: JSON.stringify({ customPadId: createdCustomId, isPublic: false }),
    });
    assert.equal(unauthCustomPatch.status, 403);

    const adminCustomList = await fetch(`${BASE}/api/admin/custom-pads`, {
      headers: { Cookie: cookieHeader },
    });
    assert.equal(adminCustomList.status, 200);
    const adminCustomListJson = await adminCustomList.json();
    assert.equal(adminCustomListJson.data.items.length, 2);

    const adminCustomPatch = await fetch(`${BASE}/api/admin/custom-pads`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Cookie: cookieHeader },
      body: JSON.stringify({
        customPadId: createdCustomId,
        status: "quoted",
        quotedPriceVnd: 150000,
        isPublic: false,
      }),
    });
    assert.equal(adminCustomPatch.status, 200);
    const adminPatchJson = await adminCustomPatch.json();
    assert.equal(adminPatchJson.data.item.status, "quoted");
    assert.equal(adminPatchJson.data.item.quotedPriceVnd, 150000);

    const afterHideListJson = await (
      await fetch(`${BASE}/api/custom-pads`)
    ).json();
    assert.ok(!afterHideListJson.data.items.some((i) => i.id === createdCustomId));

    console.log("ALL E2E VERIFICATION CHECKS PASSED (including isolated Custom Pad)");
  } finally {
    child.kill();
    await new Promise((r) => setTimeout(r, 300));
    cleanupDb();
  }
}

main().catch((err) => {
  console.error("E2E verification failed:", err);
  process.exit(1);
});
