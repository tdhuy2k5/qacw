import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { SCHEMA_SQL } from "@/db/schema";
import { seedDatabase } from "@/db/seed";

let dbInstance: DatabaseSync | null = null;

function resolveDbPath(): string {
  if (process.env.QACW_DB_PATH) {
    return process.env.QACW_DB_PATH;
  }
  return path.join(process.cwd(), "data", "qacw.db");
}

function migrateExistingSchema(db: DatabaseSync): void {
  const userTable = db
    .prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'users'")
    .get() as { sql?: string } | undefined;

  if (userTable?.sql && !userTable.sql.includes("'CUSTOMER'")) {
    const userCols = db.prepare("PRAGMA table_info(users)").all() as Array<{
      name: string;
    }>;
    const colNames = new Set(userCols.map((c) => c.name));
    const phoneSelect = colNames.has("phone") ? "phone" : "''";
    const addrSelect = colNames.has("shipping_address") ? "shipping_address" : "''";

    db.exec("BEGIN IMMEDIATE");
    try {
      db.exec(`
        CREATE TABLE users_new (
          id TEXT PRIMARY KEY,
          username TEXT NOT NULL UNIQUE,
          email TEXT NOT NULL DEFAULT '',
          password_hash TEXT NOT NULL,
          display_name TEXT NOT NULL,
          role TEXT NOT NULL CHECK (role IN ('ADMIN', 'STAFF', 'CUSTOMER')),
          phone TEXT NOT NULL DEFAULT '',
          shipping_address TEXT NOT NULL DEFAULT '',
          is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );
        INSERT INTO users_new (
          id, username, email, password_hash, display_name, role, phone, shipping_address,
          is_active, created_at, updated_at
        )
        SELECT
          id, username, '', password_hash, display_name, role, ${phoneSelect}, ${addrSelect},
          is_active, created_at, updated_at
        FROM users;
        DROP TABLE users;
        ALTER TABLE users_new RENAME TO users;
        CREATE UNIQUE INDEX IF NOT EXISTS idx_users_username ON users(username);
      `);
      db.exec("COMMIT");
    } catch (err) {
      db.exec("ROLLBACK");
      throw err;
    }
  } else {
    const userCols = db.prepare("PRAGMA table_info(users)").all() as Array<{
      name: string;
    }>;
    const colNames = new Set(userCols.map((c) => c.name));
    if (!colNames.has("email")) {
      db.exec("ALTER TABLE users ADD COLUMN email TEXT NOT NULL DEFAULT ''");
    }
    if (!colNames.has("phone")) {
      db.exec("ALTER TABLE users ADD COLUMN phone TEXT NOT NULL DEFAULT ''");
    }
    if (!colNames.has("shipping_address")) {
      db.exec(
        "ALTER TABLE users ADD COLUMN shipping_address TEXT NOT NULL DEFAULT ''",
      );
    }
  }

  db.exec(
    "CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email ON users(email) WHERE email != ''",
  );

  const orderCols = db.prepare("PRAGMA table_info(orders)").all() as Array<{
    name: string;
  }>;
  if (!orderCols.some((c) => c.name === "user_id")) {
    db.exec("ALTER TABLE orders ADD COLUMN user_id TEXT");
  }
  if (!orderCols.some((c) => c.name === "discount_vnd")) {
    db.exec("ALTER TABLE orders ADD COLUMN discount_vnd INTEGER NOT NULL DEFAULT 0");
  }
  if (!orderCols.some((c) => c.name === "voucher_code")) {
    db.exec("ALTER TABLE orders ADD COLUMN voucher_code TEXT");
  }

  const agentOrderCols = db.prepare("PRAGMA table_info(agent_orders)").all() as Array<{
    name: string;
  }>;
  if (!agentOrderCols.some((c) => c.name === "discount_vnd")) {
    db.exec("ALTER TABLE agent_orders ADD COLUMN discount_vnd INTEGER NOT NULL DEFAULT 0");
  }
  if (!agentOrderCols.some((c) => c.name === "voucher_code")) {
    db.exec("ALTER TABLE agent_orders ADD COLUMN voucher_code TEXT");
  }
  db.exec("DROP TABLE IF EXISTS guest_addresses");

  // Backfill first default address into user_addresses for existing users with shipping_address
  const usersToBackfill = db
    .prepare(
      `SELECT u.id, u.display_name, u.phone, u.shipping_address
       FROM users u
       WHERE u.shipping_address != ''
         AND NOT EXISTS (SELECT 1 FROM user_addresses a WHERE a.user_id = u.id)`,
    )
    .all() as Array<{
    id: string;
    display_name: string;
    phone: string;
    shipping_address: string;
  }>;
  if (usersToBackfill.length > 0) {
    const now = new Date().toISOString();
    const insertAddr = db.prepare(
      `INSERT INTO user_addresses (
        id, user_id, label, recipient_name, phone, province, district, ward,
        street_address, full_address, is_default, created_at, updated_at
      ) VALUES (?, ?, 'Mặc định', ?, ?, '', '', '', ?, ?, 1, ?, ?)`,
    );
    for (const u of usersToBackfill) {
      insertAddr.run(
        `addr-${u.id}`,
        u.id,
        u.display_name,
        u.phone || "",
        u.shipping_address,
        u.shipping_address,
        now,
        now,
      );
    }
  }
}

export function getDb(): DatabaseSync {
  if (dbInstance) {
    return dbInstance;
  }
  const dbPath = resolveDbPath();
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  const db = new DatabaseSync(dbPath);
  db.exec(SCHEMA_SQL);
  migrateExistingSchema(db);
  seedDatabase(db);
  dbInstance = db;
  return dbInstance;
}

export function withTransaction<T>(fn: (db: DatabaseSync) => T): T {
  const db = getDb();
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = fn(db);
    db.exec("COMMIT");
    return result;
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
}
