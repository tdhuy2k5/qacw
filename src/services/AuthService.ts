import crypto from "node:crypto";
import { getDb } from "@/db/database";
import { ServiceError } from "@/lib/errors";
import { isValidVnPhone, maskPhone, normalizePhone } from "@/lib/format";
import { hashPassword, verifyPassword } from "@/lib/password";
import type {
  OrderChannel,
  OrderStatus,
  OrderSummary,
  PaymentMethod,
  PaymentStatus,
  UserAddressItem,
  UserRole,
} from "@/types/domain";

export const ADMIN_COOKIE_NAME = "qacw_admin_session";
const DEFAULT_ADMIN_DISPLAY_NAME = "admin";
const SESSION_TTL_MS = 1000 * 60 * 60 * 12; // 12 hours
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function getSecret(): string {
  const secret = process.env.QACW_SESSION_SECRET?.trim();
  if (!secret) {
    throw new ServiceError(
      "SESSION_SECRET_MISSING",
      "Chưa cấu hình QACW_SESSION_SECRET trong .env.local.",
      500,
    );
  }
  return secret;
}

function signPayload(payloadB64: string): string {
  return crypto
    .createHmac("sha256", getSecret())
    .update(payloadB64)
    .digest("base64url");
}

interface UserRow {
  id: string;
  username: string;
  email: string;
  password_hash: string;
  display_name: string;
  role: UserRole;
  phone: string;
  shipping_address: string;
  is_active: number;
}

function issueSessionToken(user: {
  id: string;
  username: string;
  role: UserRole;
  display_name: string;
}): string {
  const resolvedDisplayName =
    user.role === "ADMIN" ? user.username : user.display_name;
  const payload = {
    userId: user.id,
    username: user.username,
    role: user.role,
    adminName: resolvedDisplayName,
    exp: Date.now() + SESSION_TTL_MS,
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = signPayload(payloadB64);
  return `${payloadB64}.${sig}`;
}

function generateUsernameFromEmail(
  db: ReturnType<typeof getDb>,
  email: string,
): string {
  const localPart = email.split("@")[0] ?? "khach";
  const base =
    localPart
      .toLowerCase()
      .replace(/[^a-z0-9._-]/g, "")
      .slice(0, 20) || "khach";
  const paddedBase = base.length >= 3 ? base : `${base}_user`;

  const dup = db
    .prepare("SELECT id FROM users WHERE LOWER(username) = ?")
    .get(paddedBase) as { id: string } | undefined;
  if (!dup) return paddedBase;

  return `${paddedBase}_${crypto.randomUUID().slice(0, 4)}`;
}

export function loginAdmin(
  password: string,
  identifierInput?: string,
): {
  authenticated: boolean;
  userId: string;
  username: string;
  email: string;
  role: UserRole;
  adminName: string;
  displayName: string;
  phone: string;
  shippingAddress: string;
  token: string;
} {
  const candidate = password?.trim() ?? "";
  const identifier = (identifierInput?.trim() || "admin").toLowerCase();

  if (!candidate) {
    throw new ServiceError("INVALID_CREDENTIALS", "Vui lòng nhập mật khẩu.", 401);
  }

  const db = getDb();
  const user = db
    .prepare(
      `SELECT id, username, email, password_hash, display_name, role, phone, shipping_address, is_active
       FROM users
       WHERE LOWER(username) = ? OR (email != '' AND LOWER(email) = ?)`,
    )
    .get(identifier, identifier) as unknown as UserRow | undefined;

  if (!user || user.is_active !== 1) {
    throw new ServiceError(
      "INVALID_CREDENTIALS",
      "Tài khoản không tồn tại hoặc đã bị khóa.",
      401,
    );
  }

  if (!verifyPassword(candidate, user.password_hash)) {
    throw new ServiceError(
      "INVALID_CREDENTIALS",
      "Email/tên đăng nhập hoặc mật khẩu không chính xác.",
      401,
    );
  }

  const token = issueSessionToken(user);

  const resolvedName =
    user.role === "ADMIN" ? user.username : user.display_name;

  return {
    authenticated: true,
    userId: user.id,
    username: user.username,
    email: user.email ?? "",
    role: user.role,
    adminName: resolvedName,
    displayName: resolvedName,
    phone: user.phone ?? "",
    shippingAddress: user.shipping_address ?? "",
    token,
  };
}

export function registerCustomer(input: {
  username?: string;
  email?: string;
  password: string;
  displayName: string;
  phone?: string;
  shippingAddress?: string;
}): {
  authenticated: boolean;
  userId: string;
  username: string;
  email: string;
  role: "CUSTOMER";
  adminName: string;
  displayName: string;
  phone: string;
  shippingAddress: string;
  token: string;
} {
  const rawEmail = (input.email ?? "").trim().toLowerCase();
  const rawUsername = (input.username ?? "").trim().toLowerCase();
  const password = (input.password ?? "").trim();
  const displayName = (input.displayName ?? "").trim();
  const rawPhone = (input.phone ?? "").trim();
  const shippingAddress = (input.shippingAddress ?? "").trim();

  if (!rawEmail && !rawUsername) {
    throw new ServiceError(
      "VALIDATION_ERROR",
      "Vui lòng nhập Email hoặc Tên đăng nhập.",
      400,
    );
  }
  if (rawEmail && !EMAIL_RE.test(rawEmail)) {
    throw new ServiceError("VALIDATION_ERROR", "Định dạng Email không hợp lệ.", 400);
  }
  if (rawUsername && !/^[a-z0-9._-]{3,32}$/.test(rawUsername)) {
    throw new ServiceError(
      "VALIDATION_ERROR",
      "Tên đăng nhập dài 3–32 ký tự (chữ thường, số, dấu ., _, -).",
      400,
    );
  }
  if (password.length < 6) {
    throw new ServiceError(
      "VALIDATION_ERROR",
      "Mật khẩu phải có ít nhất 6 ký tự.",
      400,
    );
  }
  if (displayName.length < 2) {
    throw new ServiceError(
      "VALIDATION_ERROR",
      "Vui lòng nhập họ tên hiển thị.",
      400,
    );
  }
  if (rawPhone && !isValidVnPhone(rawPhone)) {
    throw new ServiceError("VALIDATION_ERROR", "Số điện thoại không hợp lệ.", 400);
  }

  const db = getDb();

  if (rawEmail) {
    const dupEmail = db
      .prepare("SELECT id FROM users WHERE LOWER(email) = ?")
      .get(rawEmail) as { id: string } | undefined;
    if (dupEmail) {
      throw new ServiceError("DUPLICATE_USER", "Email này đã được đăng ký.", 409);
    }
  }

  const finalUsername = rawUsername || generateUsernameFromEmail(db, rawEmail);
  const dupUser = db
    .prepare("SELECT id FROM users WHERE LOWER(username) = ?")
    .get(finalUsername) as { id: string } | undefined;
  if (dupUser) {
    throw new ServiceError("DUPLICATE_USER", "Tên đăng nhập đã được sử dụng.", 409);
  }

  const cleanPhone = rawPhone ? normalizePhone(rawPhone) : "";
  const now = new Date().toISOString();
  const id = `usr-${crypto.randomUUID().slice(0, 8)}`;
  db.prepare(
    `INSERT INTO users (
      id, username, email, password_hash, display_name, role, phone, shipping_address,
      is_active, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, 'CUSTOMER', ?, ?, 1, ?, ?)`,
  ).run(
    id,
    finalUsername,
    rawEmail,
    hashPassword(password),
    displayName,
    cleanPhone,
    shippingAddress,
    now,
    now,
  );

  const token = issueSessionToken({
    id,
    username: finalUsername,
    role: "CUSTOMER",
    display_name: displayName,
  });

  return {
    authenticated: true,
    userId: id,
    username: finalUsername,
    email: rawEmail,
    role: "CUSTOMER",
    adminName: displayName,
    displayName,
    phone: cleanPhone,
    shippingAddress,
    token,
  };
}

export function logoutAdmin(): { authenticated: false } {
  return { authenticated: false };
}

function parseVerifiedToken(token?: string): {
  userId: string;
  username: string;
  role: UserRole;
  adminName: string;
} {
  if (!token || !token.includes(".")) {
    throw new ServiceError("UNAUTHORIZED", "Phiên đăng nhập chưa hợp lệ.", 401);
  }
  const [payloadB64, sig] = token.split(".");
  if (!payloadB64 || !sig) {
    throw new ServiceError("UNAUTHORIZED", "Token đăng nhập không hợp lệ.", 401);
  }

  const expectedSig = signPayload(payloadB64);
  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (
    sigBuf.length !== expectedBuf.length ||
    !crypto.timingSafeEqual(sigBuf, expectedBuf)
  ) {
    throw new ServiceError("UNAUTHORIZED", "Chữ ký phiên đăng nhập không hợp lệ.", 401);
  }

  let decoded: {
    userId?: string;
    username?: string;
    role?: string;
    adminName?: string;
    exp?: number;
  };
  try {
    decoded = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf8"));
  } catch {
    throw new ServiceError("UNAUTHORIZED", "Dữ liệu phiên đăng nhập bị lỗi.", 401);
  }

  const role: UserRole | null =
    decoded.role === "ADMIN" ||
    decoded.role === "STAFF" ||
    decoded.role === "CUSTOMER"
      ? decoded.role
      : null;
  if (!role || !decoded.exp || decoded.exp < Date.now()) {
    throw new ServiceError("UNAUTHORIZED", "Phiên đăng nhập đã hết hạn.", 401);
  }

  return {
    userId: decoded.userId || "usr-admin-1",
    username: decoded.username || "admin",
    role,
    adminName:
      role === "ADMIN"
        ? decoded.username || "admin"
        : decoded.adminName || DEFAULT_ADMIN_DISPLAY_NAME,
  };
}

interface UserAddressRow {
  id: string;
  user_id: string;
  label: string;
  recipient_name: string;
  phone: string;
  province: string;
  district: string;
  ward: string;
  street_address: string;
  full_address: string;
  lat: number | null;
  lng: number | null;
  is_default: number;
  created_at: string;
  updated_at: string;
}

function mapAddressRow(r: UserAddressRow): UserAddressItem {
  return {
    id: r.id,
    userId: r.user_id,
    label: r.label,
    recipientName: r.recipient_name,
    phone: r.phone,
    province: r.province,
    district: r.district,
    ward: r.ward,
    streetAddress: r.street_address,
    fullAddress: r.full_address,
    lat: r.lat,
    lng: r.lng,
    isDefault: r.is_default === 1,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

export function normalizeAddressCompare(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/\s+/g, " ")
    .replace(/\s*,\s*/g, ", ")
    .trim();
}

export function listUserAddresses(userId: string): UserAddressItem[] {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT * FROM user_addresses
       WHERE user_id = ?
       ORDER BY is_default DESC, updated_at DESC`,
    )
    .all(userId) as unknown as UserAddressRow[];
  return rows.map(mapAddressRow);
}

/**
 * Lưu địa chỉ giao hàng cho user đã đăng nhập trong transaction nếu chưa có địa chỉ + SĐT trùng lặp.
 */
export function saveAddressIfNotExistsInTx(
  db: ReturnType<typeof getDb>,
  params: {
    userId: string;
    recipientName: string;
    phone: string;
    shippingAddress: string;
    now?: string;
  },
): { saved: boolean; duplicate: boolean } {
  const userId = params.userId?.trim() || "";
  const cleanAddress = params.shippingAddress.trim();
  const cleanPhone = normalizePhone(params.phone);
  const cleanName = params.recipientName.trim() || "Khách hàng";
  if (!userId || !cleanAddress || !cleanPhone) {
    return { saved: false, duplicate: false };
  }

  const targetNorm = normalizeAddressCompare(cleanAddress);
  const now = params.now ?? new Date().toISOString();

  const existingAddrs = db
    .prepare("SELECT id, full_address, phone FROM user_addresses WHERE user_id = ?")
    .all(userId) as Array<{ id: string; full_address: string; phone: string }>;

  const dupRow = existingAddrs.find(
    (a) =>
      normalizeAddressCompare(a.full_address) === targetNorm &&
      normalizePhone(a.phone ?? "") === cleanPhone,
  );

  if (dupRow) {
    db.prepare(
      "UPDATE user_addresses SET recipient_name = ?, updated_at = ? WHERE id = ?",
    ).run(cleanName, now, dupRow.id);
    return { saved: false, duplicate: true };
  }

  const isFirst = existingAddrs.length === 0;
  const label = isFirst ? "Nhà riêng" : `Địa chỉ #${existingAddrs.length + 1}`;

  db.prepare(
    `INSERT INTO user_addresses (
      id, user_id, label, recipient_name, phone, province, district, ward,
      street_address, full_address, is_default, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, '', '', '', ?, ?, ?, ?, ?)`,
  ).run(
    `addr-${crypto.randomUUID().slice(0, 8)}`,
    userId,
    label,
    cleanName,
    cleanPhone,
    cleanAddress,
    cleanAddress,
    isFirst ? 1 : 0,
    now,
    now,
  );

  db.prepare(
    `UPDATE users
     SET phone = CASE WHEN phone = '' THEN ? ELSE phone END,
         shipping_address = CASE WHEN shipping_address = '' THEN ? ELSE shipping_address END,
         updated_at = ?
     WHERE id = ?`,
  ).run(cleanPhone, cleanAddress, now, userId);

  return { saved: true, duplicate: false };
}

export function getUserAiAddressContext(userId?: string): string {
  if (!userId) return "";
  const db = getDb();
  const user = db
    .prepare("SELECT display_name, phone, shipping_address FROM users WHERE id = ?")
    .get(userId) as
    | { display_name: string; phone: string; shipping_address: string }
    | undefined;
  if (!user) return "";
  const addresses = listUserAddresses(userId);
  if (addresses.length === 0 && !user.shipping_address) {
    return `Khách hàng đang đăng nhập: ${user.display_name}${user.phone ? ` (SĐT: ${user.phone})` : ""}. Chưa có địa chỉ giao hàng lưu sẵn.`;
  }
  const addrLines =
    addresses.length > 0
      ? addresses
          .map(
            (a, idx) =>
              `  ${idx + 1}. [${a.label}${a.isDefault ? " - Mặc định" : ""}] Người nhận: ${a.recipientName}, SĐT: ${a.phone}, Địa chỉ: ${a.fullAddress}`,
          )
          .join("\n")
      : `  1. [Mặc định] ${user.shipping_address}`;
  return `Khách hàng đang đăng nhập: ${user.display_name}${user.phone ? ` (SĐT: ${user.phone})` : ""}\nSổ địa chỉ đã lưu của khách hàng:\n${addrLines}`;
}

export function verifyAnySession(token?: string): {
  authenticated: boolean;
  userId: string;
  username: string;
  email: string;
  role: UserRole;
  adminName: string;
  displayName: string;
  phone: string;
  shippingAddress: string;
  addresses: UserAddressItem[];
} {
  const parsed = parseVerifiedToken(token);
  const db = getDb();
  const user = db
    .prepare(
      `SELECT id, username, email, display_name, role, phone, shipping_address, is_active
       FROM users WHERE id = ?`,
    )
    .get(parsed.userId) as unknown as Omit<UserRow, "password_hash"> | undefined;

  if (!user || user.is_active !== 1) {
    throw new ServiceError(
      "UNAUTHORIZED",
      "Tài khoản không còn hoạt động hoặc đã bị khóa.",
      401,
    );
  }

  return {
    authenticated: true,
    userId: user.id,
    username: user.username,
    email: user.email ?? "",
    role: user.role,
    adminName: user.display_name,
    displayName: user.display_name,
    phone: user.phone ?? "",
    shippingAddress: user.shipping_address ?? "",
    addresses: listUserAddresses(user.id),
  };
}

export function tryGetUserIdFromToken(token?: string): string | undefined {
  if (!token) return undefined;
  try {
    return verifyAnySession(token).userId;
  } catch {
    return undefined;
  }
}

export function verifyAdminSession(
  token?: string,
  requireStrictAdmin = false,
): {
  authenticated: boolean;
  userId: string;
  username: string;
  role: "ADMIN" | "STAFF";
  adminName: string;
} {
  const session = verifyAnySession(token);
  if (session.role !== "ADMIN" && session.role !== "STAFF") {
    throw new ServiceError(
      "FORBIDDEN",
      "Tài khoản khách hàng không có quyền truy cập khu vực quản trị.",
      403,
    );
  }

  if (requireStrictAdmin && session.role !== "ADMIN") {
    throw new ServiceError(
      "FORBIDDEN",
      "Chỉ tài khoản ADMIN mới có quyền thực hiện thao tác này.",
      403,
    );
  }

  return {
    authenticated: true,
    userId: session.userId,
    username: session.username,
    role: session.role,
    adminName: session.adminName,
  };
}

interface OrderRow {
  id: string;
  order_code: string;
  channel: OrderChannel;
  customer_name: string;
  customer_phone: string;
  shipping_address: string;
  items_summary: string;
  total_vnd: number;
  payment_method: PaymentMethod;
  payment_status: PaymentStatus;
  order_status: OrderStatus;
  note: string;
  created_at: string;
  updated_at: string;
}

function mapOrderRow(row: OrderRow): OrderSummary {
  return {
    id: row.id,
    orderCode: row.order_code,
    channel: row.channel,
    customerName: row.customer_name,
    customerPhoneMasked: maskPhone(row.customer_phone),
    shippingAddress: row.shipping_address,
    itemsSummary: row.items_summary,
    totalVnd: row.total_vnd,
    paymentMethod: row.payment_method,
    paymentStatus: row.payment_status,
    orderStatus: row.order_status,
    note: row.note,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function getMyProfileAndOrders(token?: string): {
  profile: {
    userId: string;
    username: string;
    email: string;
    role: UserRole;
    displayName: string;
    phone: string;
    shippingAddress: string;
  };
  orders: OrderSummary[];
  addresses: UserAddressItem[];
} {
  const session = verifyAnySession(token);
  const db = getDb();

  const rows = (
    session.phone
      ? db
          .prepare(
            `SELECT * FROM orders
             WHERE user_id = ? OR customer_phone = ?
             ORDER BY created_at DESC LIMIT 30`,
          )
          .all(session.userId, session.phone)
      : db
          .prepare(
            `SELECT * FROM orders
             WHERE user_id = ?
             ORDER BY created_at DESC LIMIT 30`,
          )
          .all(session.userId)
  ) as unknown as OrderRow[];

  return {
    profile: {
      userId: session.userId,
      username: session.username,
      email: session.email,
      role: session.role,
      displayName: session.displayName,
      phone: session.phone,
      shippingAddress: session.shippingAddress,
    },
    orders: rows.map(mapOrderRow),
    addresses: session.addresses,
  };
}

export function upsertMyAddress(
  token: string | undefined,
  input: {
    id?: string;
    label: string;
    recipientName: string;
    phone: string;
    province: string;
    district: string;
    ward?: string;
    streetAddress: string;
    lat?: number | null;
    lng?: number | null;
    isDefault?: boolean;
  },
): UserAddressItem[] {
  const session = verifyAnySession(token);
  const label = (input.label ?? "Nhà riêng").trim() || "Nhà riêng";
  const recipientName = (input.recipientName ?? session.displayName).trim();
  const rawPhone = (input.phone ?? session.phone).trim();
  const province = (input.province ?? "").trim();
  const district = (input.district ?? "").trim();
  const ward = (input.ward ?? "").trim();
  const streetAddress = (input.streetAddress ?? "").trim();

  if (recipientName.length < 2) {
    throw new ServiceError("VALIDATION_ERROR", "Vui lòng nhập tên người nhận.", 400);
  }
  if (!isValidVnPhone(rawPhone)) {
    throw new ServiceError("VALIDATION_ERROR", "Số điện thoại người nhận không hợp lệ.", 400);
  }
  if (streetAddress.length < 3) {
    throw new ServiceError(
      "VALIDATION_ERROR",
      "Vui lòng nhập số nhà, tên đường hoặc địa chỉ chi tiết.",
      400,
    );
  }

  const cleanPhone = normalizePhone(rawPhone);
  const fullAddress = [streetAddress, ward, district, province]
    .filter((p) => p.length > 0)
    .join(", ");
  const db = getDb();
  const now = new Date().toISOString();

  const existingCountRow = db
    .prepare("SELECT COUNT(*) as cnt FROM user_addresses WHERE user_id = ?")
    .get(session.userId) as { cnt: number };
  const makeDefault = Boolean(input.isDefault) || existingCountRow.cnt === 0;

  if (makeDefault) {
    db.prepare("UPDATE user_addresses SET is_default = 0 WHERE user_id = ?").run(
      session.userId,
    );
    db.prepare("UPDATE users SET shipping_address = ?, updated_at = ? WHERE id = ?").run(
      fullAddress,
      now,
      session.userId,
    );
  }

  if (input.id) {
    const owned = db
      .prepare("SELECT id FROM user_addresses WHERE id = ? AND user_id = ?")
      .get(input.id, session.userId) as { id: string } | undefined;
    if (!owned) {
      throw new ServiceError("ADDRESS_NOT_FOUND", "Không tìm thấy địa chỉ.", 404);
    }
    db.prepare(
      `UPDATE user_addresses
       SET label = ?, recipient_name = ?, phone = ?, province = ?, district = ?,
           ward = ?, street_address = ?, full_address = ?, lat = ?, lng = ?,
           is_default = CASE WHEN ? = 1 THEN 1 ELSE is_default END, updated_at = ?
       WHERE id = ? AND user_id = ?`,
    ).run(
      label,
      recipientName,
      cleanPhone,
      province,
      district,
      ward,
      streetAddress,
      fullAddress,
      input.lat ?? null,
      input.lng ?? null,
      makeDefault ? 1 : 0,
      now,
      input.id,
      session.userId,
    );
  } else {
    const newId = `addr-${crypto.randomUUID().slice(0, 8)}`;
    db.prepare(
      `INSERT INTO user_addresses (
        id, user_id, label, recipient_name, phone, province, district, ward,
        street_address, full_address, lat, lng, is_default, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      newId,
      session.userId,
      label,
      recipientName,
      cleanPhone,
      province,
      district,
      ward,
      streetAddress,
      fullAddress,
      input.lat ?? null,
      input.lng ?? null,
      makeDefault ? 1 : 0,
      now,
      now,
    );
  }

  return listUserAddresses(session.userId);
}

export function deleteMyAddress(
  token: string | undefined,
  addressId: string,
): UserAddressItem[] {
  const session = verifyAnySession(token);
  if (!addressId) {
    throw new ServiceError("VALIDATION_ERROR", "Thiếu mã địa chỉ cần xóa.", 400);
  }
  const db = getDb();
  const target = db
    .prepare("SELECT id, is_default FROM user_addresses WHERE id = ? AND user_id = ?")
    .get(addressId, session.userId) as { id: string; is_default: number } | undefined;
  if (!target) {
    throw new ServiceError("ADDRESS_NOT_FOUND", "Không tìm thấy địa chỉ.", 404);
  }

  db.prepare("DELETE FROM user_addresses WHERE id = ? AND user_id = ?").run(
    addressId,
    session.userId,
  );

  const remaining = listUserAddresses(session.userId);
  if (target.is_default === 1 && remaining.length > 0) {
    db.prepare("UPDATE user_addresses SET is_default = 1 WHERE id = ?").run(
      remaining[0].id,
    );
    db.prepare("UPDATE users SET shipping_address = ?, updated_at = ? WHERE id = ?").run(
      remaining[0].fullAddress,
      new Date().toISOString(),
      session.userId,
    );
    return listUserAddresses(session.userId);
  }

  return remaining;
}

export function updateMyProfile(
  token: string | undefined,
  input: {
    displayName: string;
    email?: string;
    phone?: string;
    shippingAddress?: string;
    currentPassword?: string;
    newPassword?: string;
  },
): {
  userId: string;
  username: string;
  email: string;
  role: UserRole;
  displayName: string;
  phone: string;
  shippingAddress: string;
} {
  const session = verifyAnySession(token);
  const displayName = (input.displayName ?? "").trim();
  const cleanEmail = (input.email ?? "").trim().toLowerCase();
  const rawPhone = (input.phone ?? "").trim();
  const shippingAddress = (input.shippingAddress ?? "").trim();

  if (displayName.length < 2) {
    throw new ServiceError(
      "VALIDATION_ERROR",
      "Tên hiển thị phải có ít nhất 2 ký tự.",
      400,
    );
  }
  if (cleanEmail && !EMAIL_RE.test(cleanEmail)) {
    throw new ServiceError("VALIDATION_ERROR", "Định dạng Email không hợp lệ.", 400);
  }
  if (rawPhone && !isValidVnPhone(rawPhone)) {
    throw new ServiceError("VALIDATION_ERROR", "Số điện thoại không hợp lệ.", 400);
  }

  const db = getDb();
  if (cleanEmail) {
    const dupEmail = db
      .prepare("SELECT id FROM users WHERE LOWER(email) = ? AND id != ?")
      .get(cleanEmail, session.userId) as { id: string } | undefined;
    if (dupEmail) {
      throw new ServiceError("DUPLICATE_USER", "Email này đang được dùng cho tài khoản khác.", 409);
    }
  }

  const cleanPhone = rawPhone ? normalizePhone(rawPhone) : "";
  const now = new Date().toISOString();

  if (input.newPassword && input.newPassword.trim()) {
    const newPass = input.newPassword.trim();
    if (newPass.length < 6) {
      throw new ServiceError(
        "VALIDATION_ERROR",
        "Mật khẩu mới phải có ít nhất 6 ký tự.",
        400,
      );
    }
    const userRow = db
      .prepare("SELECT password_hash FROM users WHERE id = ?")
      .get(session.userId) as { password_hash: string } | undefined;
    if (!userRow || !verifyPassword(input.currentPassword?.trim() ?? "", userRow.password_hash)) {
      throw new ServiceError(
        "INVALID_CREDENTIALS",
        "Mật khẩu hiện tại không chính xác.",
        401,
      );
    }
    db.prepare(
      `UPDATE users
       SET display_name = ?, email = ?, phone = ?, shipping_address = ?, password_hash = ?, updated_at = ?
       WHERE id = ?`,
    ).run(
      displayName,
      cleanEmail,
      cleanPhone,
      shippingAddress,
      hashPassword(newPass),
      now,
      session.userId,
    );
  } else {
    db.prepare(
      `UPDATE users
       SET display_name = ?, email = ?, phone = ?, shipping_address = ?, updated_at = ?
       WHERE id = ?`,
    ).run(displayName, cleanEmail, cleanPhone, shippingAddress, now, session.userId);
  }

  return {
    userId: session.userId,
    username: session.username,
    email: cleanEmail,
    role: session.role,
    displayName,
    phone: cleanPhone,
    shippingAddress,
  };
}
