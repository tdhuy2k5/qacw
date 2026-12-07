import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const PORT = 3201;
const BASE = `http://127.0.0.1:${PORT}`;
const TMP_DB = path.join(process.cwd(), "data", "qacw-agent-verify.db");

function loadEnvLocal() {
  const envPath = path.join(process.cwd(), ".env.local");
  const out = {};
  if (!fs.existsSync(envPath)) return out;
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    out[trimmed.slice(0, eq).trim()] = trimmed.slice(eq + 1).trim();
  }
  return out;
}

function cleanupDb() {
  for (const suffix of ["", "-wal", "-shm"]) {
    const f = `${TMP_DB}${suffix}`;
    if (fs.existsSync(f)) fs.rmSync(f, { force: true });
  }
}

async function waitForServer(timeoutMs = 20000) {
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
  const envLocal = loadEnvLocal();

  const child = spawn(
    process.execPath,
    [path.join(process.cwd(), "node_modules", "next", "dist", "bin", "next"), "start", "-p", String(PORT)],
    {
      cwd: process.cwd(),
      env: {
        ...process.env,
        ...envLocal,
        QACW_FORCE_LOCAL_DB: "1",
        TURSO_DATABASE_URL: "",
        TURSO_AUTH_TOKEN: "",
        QACW_DB_PATH: TMP_DB,
        QACW_SESSION_SECRET: envLocal.QACW_SESSION_SECRET || "agent-verify-secret-2026",
      },
      stdio: ["ignore", "pipe", "pipe"],
    },
  );

  try {
    await waitForServer();

    // 1. Verify catalog has 15 diversified seeded products across 4 categories
    const catalogRes = await fetch(`${BASE}/api/products`).then((r) => r.json());
    assert.equal(catalogRes.ok, true);
    assert.equal(catalogRes.data.items.length, 15);
    const cats = new Set(catalogRes.data.items.map((p) => p.category));
    assert.equal(cats.size, 4);

    // 2. Verify 10 MCP tools registered (core + compare_offers + credit + voucher)
    const mcpList = await fetch(`${BASE}/api/mcp`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
    }).then((r) => r.json());
    assert.equal(mcpList.result.tools.length, 10);

    // 3. Login as Admin & dynamically add a brand-new product to test RAG + MCP live sync
    const loginRes = await fetch(`${BASE}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: "admin", password: process.env.SEED_ADMIN_PASSWORD || "admin@123" }),
    });
    assert.equal(loginRes.status, 200);
    const cookie = loginRes.headers.get("set-cookie").split(";")[0];

    const addRes = await fetch(`${BASE}/api/admin/products`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookie },
      body: JSON.stringify({
        slug: "pad-tho-ngoc-gaming-pro-test",
        name: "Pad Thỏ Ngọc Gaming Pro Test",
        latinName: "NULLH2O Ultra Test",
        category: "Pad Gaming Pro 90x40",
        priceVnd: 180000,
        weightLabel: "90x40(cm) · Dày 5mm",
        shortDesc:
          "Pad chuột gaming Thỏ Ngọc màu trắng tím pastel cực cute cho bàn phím cơ, dày 5mm chống nước và lướt mượt.",
        stock: 20,
        hasVideo: false,
        isActive: true,
      }),
    }).then((r) => r.json());
    assert.equal(addRes.ok, true);
    const newProd = addRes.data.product;
    console.log("Dynamic product added:", { id: newProd.id, ragSync: addRes.data.ragSync });

    // 4. Verify MCP list_products & compare_offers immediately work on the brand-new product
    const mcpSearch = await fetch(`${BASE}/api/mcp`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 2,
        method: "tools/call",
        params: { name: "list_products", arguments: { query: "Thỏ Ngọc Gaming Pro" } },
      }),
    }).then((r) => r.json());
    assert.ok(mcpSearch.result.structuredContent.some((p) => p.id === newProd.id));

    const mcpCompare = await fetch(`${BASE}/api/mcp`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 3,
        method: "tools/call",
        params: { name: "compare_offers", arguments: { product_id: newProd.id, preference: "balanced" } },
      }),
    }).then((r) => r.json());
    const compareData = mcpCompare.result.structuredContent;
    assert.equal(compareData.offers.length, 4, "Expected auto-generated 4 competing offers for brand-new product");
    assert.equal(compareData.reviews.length, 4, "Expected auto-generated 4 reviews for brand-new product");
    assert.ok(compareData.recommended, "Expected recommended top shop offer");

    // 5. Verify live Gemini RAG + Chat retrieves the newly added product (when GEMINI_API_KEY is valid)
    const chatRes = await fetch(`${BASE}/api/ai/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        message: "Tôi muốn tìm pad chuột hình Thỏ Ngọc màu trắng tím pastel để đặt bàn làm việc",
      }),
    });
    const chatJson = await chatRes.json();
    if (chatRes.status === 200) {
      assert.equal(chatJson.data.ragMode, "gemini-rag");
      assert.ok(
        chatJson.data.suggestedProducts.some((p) => p.id === newProd.id),
        `Expected Gemini RAG to retrieve newly added product ${newProd.id}, got ${chatJson.data.suggestedProducts.map((p) => p.id)}`
      );
      console.log("Live Gemini RAG verified on new product! Top reply snippet:", chatJson.data.reply.slice(0, 140));
    } else {
      console.log("Live Gemini chat returned non-200 (check API key/quota):", chatRes.status, chatJson.error);
    }

    // 6. Test Agent Commerce Auth Gate + End-to-End with Real Authenticated Customer
    const topOffer = compareData.recommended;

    // 6.0 Guest must NOT have a 10M wallet or be allowed to place Credit orders
    const guestWallet = await fetch(`${BASE}/api/agent/wallet`).then((r) => r.json());
    assert.equal(guestWallet.ok, true);
    assert.equal(guestWallet.data.authenticated, false);
    assert.equal(guestWallet.data.balanceVnd, 0);

    const guestOrderBlocked = await fetch(`${BASE}/api/agent/orders`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ offerId: topOffer.offerId, quantity: 1 }),
    });
    assert.equal(guestOrderBlocked.status, 401);

    // 6.1 Registered account WITHOUT phone must be blocked from Credit order cleanly (400) before balance deduction
    const noPhoneReg = await fetch(`${BASE}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        username: "agent_nophone",
        password: "password123",
        displayName: "Chưa Có SĐT",
      }),
    });
    assert.equal(noPhoneReg.status, 201);
    const noPhoneJson = await noPhoneReg.json();
    const noPhoneCookie = noPhoneReg.headers.get("set-cookie").split(";")[0];

    await fetch(`${BASE}/api/admin/credit`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookie },
      body: JSON.stringify({ userId: noPhoneJson.data.userId, amountVnd: 5000000 }),
    });
    const noPhoneOrderRes = await fetch(`${BASE}/api/agent/orders`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: noPhoneCookie },
      body: JSON.stringify({ offerId: topOffer.offerId, quantity: 1 }),
    });
    assert.equal(noPhoneOrderRes.status, 400);
    const noPhoneWalletAfter = await fetch(`${BASE}/api/agent/wallet`, {
      headers: { Cookie: noPhoneCookie },
    }).then((r) => r.json());
    assert.equal(noPhoneWalletAfter.data.balanceVnd, 5000000, "Wallet must stay untouched when phone missing");

    // 6.2 Register authenticated customer WITH real phone & shipping address
    const custRegRes = await fetch(`${BASE}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        username: "agent_buyer",
        password: "password123",
        displayName: "Khách Mua Credit",
        phone: "0912349876",
        shippingAddress: "123 Lê Lợi, Q.1, TP.HCM",
      }),
    });
    assert.equal(custRegRes.status, 201);
    const custRegJson = await custRegRes.json();
    const custUserId = custRegJson.data.userId;
    const custCookie = custRegRes.headers.get("set-cookie").split(";")[0];

    const walletInitial = await fetch(`${BASE}/api/agent/wallet`, {
      headers: { Cookie: custCookie },
    }).then((r) => r.json());
    assert.equal(walletInitial.data.authenticated, true);
    assert.equal(walletInitial.data.balanceVnd, 0);

    const grantCustRes = await fetch(`${BASE}/api/admin/credit`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookie },
      body: JSON.stringify({
        userId: custUserId,
        amountVnd: 10000000,
        note: "Admin cấp 10tr cho khách kiểm thử Agent Commerce",
      }),
    });
    assert.equal(grantCustRes.status, 200);
    const walletBefore = await fetch(`${BASE}/api/agent/wallet`, {
      headers: { Cookie: custCookie },
    }).then((r) => r.json());
    assert.equal(walletBefore.data.balanceVnd, 10000000);

    // 6a. Manual Credit Order + Idempotency
    const idemKey = "e2e-agent-manual-001";
    const order1 = await fetch(`${BASE}/api/agent/orders`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: custCookie },
      body: JSON.stringify({ offerId: topOffer.offerId, quantity: 1, idempotencyKey: idemKey }),
    }).then((r) => r.json());
    assert.equal(order1.ok, true);
    assert.equal(order1.data.idempotentReplay, false);
    assert.equal(order1.data.walletBalanceVnd, 10000000 - topOffer.totalVnd);

    const order1Replay = await fetch(`${BASE}/api/agent/orders`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: custCookie },
      body: JSON.stringify({ offerId: topOffer.offerId, quantity: 1, idempotencyKey: idemKey }),
    }).then((r) => r.json());
    assert.equal(order1Replay.data.idempotentReplay, true);
    assert.equal(order1Replay.data.walletBalanceVnd, 10000000 - topOffer.totalVnd);

    // Verify mirrored to public order lookup with REAL customer phone tail "9876" (not fake "4567") AND in /api/account/profile!
    const wrongPhoneLookup = await fetch(
      `${BASE}/api/orders/lookup?orderCode=${encodeURIComponent(order1.data.mirroredOrderCode)}&phone=4567`,
    );
    assert.equal(wrongPhoneLookup.status, 404);
    const lookupRes = await fetch(
      `${BASE}/api/orders/lookup?orderCode=${encodeURIComponent(order1.data.mirroredOrderCode)}&phone=9876`,
    );
    assert.equal(lookupRes.status, 200);

    const profileRes = await fetch(`${BASE}/api/account/profile`, {
      headers: { Cookie: custCookie },
    }).then((r) => r.json());
    assert.ok(
      profileRes.data.orders.some((o) => o.orderCode === order1.data.mirroredOrderCode),
      "Mirrored Credit order must appear in authenticated customer /tai-khoan order history",
    );

    // 6b. Verify removed recurring/simulation endpoints return 404
    const simRemoved = await fetch(`${BASE}/api/agent/simulate-market`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: custCookie },
      body: "{}",
    });
    assert.equal(simRemoved.status, 404);

    // Verify /tu-van-ai page renders HTTP 200
    const aiPage = await fetch(`${BASE}/tu-van-ai`);
    assert.equal(aiPage.status, 200);

    console.log("ALL QACW AGENT COMMERCE + DYNAMIC RAG + MCP VERIFICATION CHECKS PASSED!");
  } finally {
    child.kill();
    await new Promise((r) => setTimeout(r, 300));
    cleanupDb();
  }
}

main().catch((err) => {
  console.error("Agent Commerce verification failed:", err);
  process.exit(1);
});
