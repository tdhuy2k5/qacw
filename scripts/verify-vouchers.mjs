import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const PORT = 3202;
const BASE = `http://127.0.0.1:${PORT}`;
const TMP_DB = path.join(process.cwd(), "data", "qacw-voucher-verify.db");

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
        QACW_SESSION_SECRET: process.env.QACW_SESSION_SECRET || "voucher-verify-secret-2026",
      },
      stdio: ["ignore", "pipe", "pipe"],
    },
  );

  try {
    await waitForServer();

    // 1. Admin auth boundary on /api/admin/vouchers
    const unauthRes = await fetch(`${BASE}/api/admin/vouchers`);
    assert.equal(unauthRes.status, 401);

    const loginRes = await fetch(`${BASE}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        username: "admin",
        password: process.env.SEED_ADMIN_PASSWORD || "admin@123",
      }),
    });
    assert.equal(loginRes.status, 200);
    const cookie = loginRes.headers.get("set-cookie").split(";")[0];

    // 2. Seeded sample vouchers + Admin list
    const initialListRes = await fetch(`${BASE}/api/admin/vouchers`, {
      headers: { Cookie: cookie },
    });
    assert.equal(initialListRes.status, 200);
    const initialListJson = await initialListRes.json();
    assert.ok(initialListJson.data.items.length >= 2);
    assert.ok(
      initialListJson.data.items.some((v) => v.code === "TSBC-CHAOMUNG-100K"),
    );

    // 3. Auto-generate single-use FIXED voucher via Admin API (no custom code)
    const genFixedRes = await fetch(`${BASE}/api/admin/vouchers`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookie },
      body: JSON.stringify({
        prefix: "VIP",
        title: "Test Auto FIXED 50k",
        discountType: "FIXED",
        discountValue: 50000,
        minOrderVnd: 100000,
      }),
    });
    assert.equal(genFixedRes.status, 201);
    const genFixedJson = await genFixedRes.json();
    const fixedVoucher = genFixedJson.data.voucher;
    assert.ok(fixedVoucher.code.startsWith("VIP-"));
    assert.equal(fixedVoucher.isUsed, false);

    // 4. Preview voucher via /api/vouchers/validate and MCP validate_voucher
    const previewRes = await fetch(`${BASE}/api/vouchers/validate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code: fixedVoucher.code, subtotalVnd: 249000 }),
    });
    assert.equal(previewRes.status, 200);
    const previewJson = await previewRes.json();
    assert.equal(previewJson.data.discountVnd, 50000);
    assert.equal(previewJson.data.finalTotalVnd, 199000);

    const mcpValidateRes = await fetch(`${BASE}/api/mcp`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 10,
        method: "tools/call",
        params: {
          name: "validate_voucher",
          arguments: { code: fixedVoucher.code, subtotalVnd: 249000 },
        },
      }),
    }).then((r) => r.json());
    assert.equal(mcpValidateRes.result.structuredContent.discountVnd, 50000);

    // 5. Redeem FIXED voucher on Web order + enforce single-use (second use fails 409)
    const webOrderRes = await fetch(`${BASE}/api/orders`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        customerName: "Nguyễn Thị Hương",
        customerPhone: "0912345678",
        shippingAddress: "18 Tràng Tiền, Hà Nội",
        paymentMethod: "COD",
        voucherCode: fixedVoucher.code,
        items: [{ productId: "prod-pad-corgi-pro", quantity: 1 }],
      }),
    });
    assert.equal(webOrderRes.status, 201);
    const webOrderJson = await webOrderRes.json();
    assert.equal(webOrderJson.data.order.discountVnd, 50000);
    assert.equal(webOrderJson.data.order.voucherCode, fixedVoucher.code);
    assert.equal(webOrderJson.data.order.totalVnd, 199000);

    const reuseWebRes = await fetch(`${BASE}/api/orders`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        customerName: "Nguyễn Văn B",
        customerPhone: "0912345678",
        shippingAddress: "18 Tràng Tiền, Hà Nội",
        paymentMethod: "COD",
        voucherCode: fixedVoucher.code,
        items: [{ productId: "prod-pad-corgi-pro", quantity: 1 }],
      }),
    });
    assert.equal(reuseWebRes.status, 409);
    const reuseWebJson = await reuseWebRes.json();
    assert.equal(reuseWebJson.error.code, "VOUCHER_ALREADY_USED");

    // 6. Generate PERCENT voucher & redeem inside AI Chat quickOrder
    const genPctRes = await fetch(`${BASE}/api/admin/vouchers`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookie },
      body: JSON.stringify({
        code: "CHATAI-20PCT",
        discountType: "PERCENT",
        discountValue: 20,
        maxDiscountVnd: 40000,
        minOrderVnd: 100000,
      }),
    });
    assert.equal(genPctRes.status, 201);

    const chatOrderRes = await fetch(`${BASE}/api/ai/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        message: "Đặt hàng qua AI Chat",
        quickOrder: {
          customerName: "Khách Chat Voucher",
          customerPhone: "0988776655",
          shippingAddress: "45 Lê Lợi, Q1, TP.HCM",
          voucherCode: "chatai-20pct",
          items: [{ productId: "prod-pad-meo-den-pro", quantity: 1 }], // 215,000 => 20% = 43k capped at 40k => 175,000
        },
      }),
    });
    assert.equal(chatOrderRes.status, 200);
    const chatOrderJson = await chatOrderRes.json();
    assert.equal(chatOrderJson.data.createdOrder.discountVnd, 40000);
    assert.equal(chatOrderJson.data.createdOrder.voucherCode, "CHATAI-20PCT");
    assert.equal(chatOrderJson.data.createdOrder.totalVnd, 175000);
    assert.ok(chatOrderJson.data.reply.includes("CHATAI-20PCT"));

    const reuseChatPreview = await fetch(`${BASE}/api/vouchers/validate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code: "CHATAI-20PCT", subtotalVnd: 215000 }),
    });
    assert.equal(reuseChatPreview.status, 409);

    // 7. Generate Credit voucher & redeem via authenticated Agent Commerce Credit Purchase (/api/agent/orders)
    const creditBuyerReg = await fetch(`${BASE}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        username: "voucher_credit_buyer",
        password: "password123",
        displayName: "Khách Voucher Credit",
        phone: "0908776655",
        shippingAddress: "45 Lý Tự Trọng, Q.1, TP.HCM",
      }),
    });
    assert.equal(creditBuyerReg.status, 201);
    const creditBuyerJson = await creditBuyerReg.json();
    const creditBuyerCookie = creditBuyerReg.headers.get("set-cookie").split(";")[0];

    await fetch(`${BASE}/api/admin/credit`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookie },
      body: JSON.stringify({ userId: creditBuyerJson.data.userId, amountVnd: 1000000 }),
    });

    const walletBefore = await fetch(`${BASE}/api/agent/wallet`, {
      headers: { Cookie: creditBuyerCookie },
    }).then((r) => r.json());
    const cmpRes = await fetch(`${BASE}/api/agent/compare?productId=prod-pad-corgi-deskmat`).then(
      (r) => r.json(),
    );
    const bestOffer = cmpRes.data.recommended ?? cmpRes.data.offers[0];
    assert.ok(bestOffer);

    const genCreditRes = await fetch(`${BASE}/api/admin/vouchers`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookie },
      body: JSON.stringify({
        code: "CREDIT-30K",
        discountType: "FIXED",
        discountValue: 30000,
        minOrderVnd: 50000,
      }),
    });
    assert.equal(genCreditRes.status, 201);

    const creditOrderRes = await fetch(`${BASE}/api/agent/orders`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: creditBuyerCookie },
      body: JSON.stringify({
        offerId: bestOffer.offerId,
        quantity: 1,
        voucherCode: "CREDIT-30K",
      }),
    });
    assert.equal(creditOrderRes.status, 201);
    const creditOrderJson = await creditOrderRes.json();
    const expectedTotal = Math.max(0, bestOffer.priceVnd - 30000) + bestOffer.shippingFeeVnd;
    assert.equal(creditOrderJson.data.order.discountVnd, 30000);
    assert.equal(creditOrderJson.data.order.voucherCode, "CREDIT-30K");
    assert.equal(creditOrderJson.data.order.totalVnd, expectedTotal);
    assert.equal(creditOrderJson.data.order.status, "PAID");
    assert.equal(
      creditOrderJson.data.walletBalanceVnd,
      walletBefore.data.balanceVnd - expectedTotal,
    );

    // Verify mirrored main order is PAID and stores real customer phone & discount/voucher
    const lookupMirrored = await fetch(
      `${BASE}/api/orders/lookup?orderCode=${encodeURIComponent(creditOrderJson.data.mirroredOrderCode)}&phone=6655`,
    );
    assert.equal(lookupMirrored.status, 200);
    const lookupMirroredJson = await lookupMirrored.json();
    assert.equal(lookupMirroredJson.data.paymentStatus, "paid");
    assert.equal(lookupMirroredJson.data.discountVnd, 30000);
    assert.equal(lookupMirroredJson.data.voucherCode, "CREDIT-30K");
    assert.equal(lookupMirroredJson.data.totalVnd, expectedTotal);

    // Verify single-use on Credit order as well
    const reuseCreditRes = await fetch(`${BASE}/api/agent/orders`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: creditBuyerCookie },
      body: JSON.stringify({
        offerId: bestOffer.offerId,
        quantity: 1,
        voucherCode: "CREDIT-30K",
      }),
    });
    assert.equal(reuseCreditRes.status, 409);

    // 8. Admin Lock/Unlock & Delete guards
    const genMgmtRes = await fetch(`${BASE}/api/admin/vouchers`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookie },
      body: JSON.stringify({
        discountType: "FIXED",
        discountValue: 50000,
      }),
    });
    const mgmtVoucher = (await genMgmtRes.json()).data.voucher;

    const lockRes = await fetch(`${BASE}/api/admin/vouchers`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Cookie: cookie },
      body: JSON.stringify({ id: mgmtVoucher.id, isActive: false }),
    });
    assert.equal(lockRes.status, 200);

    const lockedCheck = await fetch(`${BASE}/api/vouchers/validate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code: mgmtVoucher.code, subtotalVnd: 1000000 }),
    });
    assert.equal(lockedCheck.status, 409);

    const deleteUnusedRes = await fetch(
      `${BASE}/api/admin/vouchers?id=${encodeURIComponent(mgmtVoucher.id)}`,
      { method: "DELETE", headers: { Cookie: cookie } },
    );
    assert.equal(deleteUnusedRes.status, 200);

    const deleteUsedRes = await fetch(
      `${BASE}/api/admin/vouchers?id=${encodeURIComponent(fixedVoucher.id)}`,
      { method: "DELETE", headers: { Cookie: cookie } },
    );
    assert.equal(deleteUsedRes.status, 409);

    // 9. Guest orders keep DB/session clean (no server-side guest cookie), while logged-in user AI Chat orders auto-save + dedup into user_addresses
    const guestOrder1 = await fetch(`${BASE}/api/ai/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        message: "Đặt nhanh qua AI",
        quickOrder: {
          customerName: "Khách Vãng Lai 01",
          customerPhone: "0905112233",
          shippingAddress: "Số 10 Nguyễn Huệ, Quận 1, TP. HCM",
          items: [{ productId: "prod-pad-ho-cam", quantity: 1 }],
        },
      }),
    });
    assert.equal(guestOrder1.status, 200);
    assert.equal(guestOrder1.headers.get("set-cookie"), null);

    const guestSession = await fetch(`${BASE}/api/auth/session`).then((r) => r.json());
    assert.equal(guestSession.data.authenticated, false);
    assert.equal(guestSession.data.addresses.length, 0);

    const regCustRes = await fetch(`${BASE}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        username: "voucher_addr_user",
        password: "password123",
        displayName: "Khách Test Địa Chỉ",
      }),
    });
    assert.equal(regCustRes.status, 201);
    const custCookie = regCustRes.headers.get("set-cookie").split(";")[0];

    await fetch(`${BASE}/api/ai/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: custCookie },
      body: JSON.stringify({
        message: "Đặt nhanh qua AI",
        quickOrder: {
          customerName: "Khách Test Địa Chỉ",
          customerPhone: "0905112233",
          shippingAddress: "Số 10 Nguyễn Huệ, Quận 1, TP. HCM",
          items: [{ productId: "prod-pad-ho-cam", quantity: 1 }],
        },
      }),
    });
    await fetch(`${BASE}/api/orders`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: custCookie },
      body: JSON.stringify({
        customerName: "Khách Test Địa Chỉ",
        customerPhone: "0905112233",
        shippingAddress: "  số 10 nguyễn huệ, quận 1,  tp. hcm ",
        paymentMethod: "COD",
        items: [{ productId: "prod-cao-meo-den", quantity: 1 }],
      }),
    });
    const custSession = await fetch(`${BASE}/api/auth/session`, {
      headers: { Cookie: custCookie },
    }).then((r) => r.json());
    assert.equal(custSession.data.authenticated, true);
    assert.equal(custSession.data.addresses.length, 1);

    // 10. Credit top-up locked to ADMIN only; Admin can grant credit to registered users (no guest wallet)
    const guestTopupBlocked = await fetch(`${BASE}/api/agent/wallet`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ amountVnd: 1000000 }),
    });
    assert.equal(guestTopupBlocked.status, 401);

    const adminCreditUnauth = await fetch(`${BASE}/api/admin/credit`);
    assert.equal(adminCreditUnauth.status, 401);

    const creditListBefore = await fetch(`${BASE}/api/admin/credit`, {
      headers: { Cookie: cookie },
    }).then((r) => r.json());
    assert.equal(
      creditListBefore.data.accounts.some((a) => a.userId === "usr-guest-agent"),
      false,
      "Guest wallet usr-guest-agent should not exist anymore",
    );
    const custAccBefore = creditListBefore.data.accounts.find(
      (a) => a.username === "voucher_addr_user",
    );
    assert.ok(custAccBefore);
    assert.equal(custAccBefore.balanceVnd, 0, "New registered customer starts with 0 VND Credit");

    const staffLoginRes = await fetch(`${BASE}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: "duocsi", password: "duocsi@123" }),
    });
    assert.equal(staffLoginRes.status, 200);
    const staffCookie = staffLoginRes.headers.get("set-cookie").split(";")[0];
    const staffCreditBlocked = await fetch(`${BASE}/api/admin/credit`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: staffCookie },
      body: JSON.stringify({ userId: custAccBefore.userId, amountVnd: 500000 }),
    });
    assert.equal(staffCreditBlocked.status, 403);

    const grantRes = await fetch(`${BASE}/api/admin/credit`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookie },
      body: JSON.stringify({
        userId: custAccBefore.userId,
        amountVnd: 1500000,
        note: "Admin test cấp Credit",
      }),
    });
    assert.equal(grantRes.status, 200);
    const grantJson = await grantRes.json();
    assert.equal(grantJson.data.wallet.balanceVnd, custAccBefore.balanceVnd + 1500000);

    console.log("ALL VOUCHER, GUEST ADDRESS & ADMIN CREDIT CHECKS PASSED!");
  } finally {
    child.kill("SIGTERM");
    await new Promise((r) => setTimeout(r, 500));
    cleanupDb();
  }
}

main().catch((err) => {
  console.error("Voucher verification failed:", err);
  process.exit(1);
});
