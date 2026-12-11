import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import {
  createClient,
  type Client,
  type InValue,
  type ResultSet,
  type Row,
  type Transaction,
} from "@libsql/client";
import { SCHEMA_SQL } from "@/db/schema";
import { seedDatabase } from "@/db/seed";

export type DbParam = InValue;

export interface DbRunResult {
  changes: number;
  lastInsertRowid: number | bigint;
}

export interface AppDb {
  get<T = Record<string, unknown>>(
    sql: string,
    ...args: DbParam[]
  ): Promise<T | undefined>;
  all<T = Record<string, unknown>>(sql: string, ...args: DbParam[]): Promise<T[]>;
  run(sql: string, ...args: DbParam[]): Promise<DbRunResult>;
  exec(sql: string): Promise<void>;
}

interface SqlExecutor {
  execute(stmt: { sql: string; args: InValue[] }): Promise<ResultSet>;
  executeMultiple(sql: string): Promise<void>;
}

interface GlobalDbState {
  cachedClient: Client | null;
  cachedAppDb: AppDb | null;
  cachedUrl: string | null;
  initPromise: Promise<AppDb> | null;
}

const globalForDb = globalThis as typeof globalThis & {
  __qacwDbState?: GlobalDbState;
};

const dbState: GlobalDbState = globalForDb.__qacwDbState ?? {
  cachedClient: null,
  cachedAppDb: null,
  cachedUrl: null,
  initPromise: null,
};
globalForDb.__qacwDbState = dbState;

function resolveDbConfig(): {
  url: string;
  authToken?: string;
  isLocalFile: boolean;
} {
  const forceLocal = process.env.QACW_FORCE_LOCAL_DB === "1";
  const tursoUrl = forceLocal ? "" : (process.env.TURSO_DATABASE_URL?.trim() ?? "");
  if (tursoUrl) {
    return {
      url: tursoUrl,
      authToken: process.env.TURSO_AUTH_TOKEN?.trim() || undefined,
      isLocalFile: false,
    };
  }

  const localPath = process.env.QACW_DB_PATH?.trim()
    ? path.resolve(process.env.QACW_DB_PATH.trim())
    : path.join(process.cwd(), "data", "qacw.db");

  fs.mkdirSync(path.dirname(localPath), { recursive: true });
  return {
    url: pathToFileURL(localPath).href,
    isLocalFile: true,
  };
}

function normalizeArgs(args: unknown[]): InValue[] {
  return args.map((arg) => (arg === undefined ? null : (arg as InValue)));
}

function mapRow<T>(columns: string[], row: Row): T {
  const obj: Record<string, unknown> = {};
  for (let i = 0; i < columns.length; i += 1) {
    obj[columns[i]!] = row[i];
  }
  return obj as T;
}

function wrapExecutor(executor: SqlExecutor): AppDb {
  return {
    async get<T = Record<string, unknown>>(
      sql: string,
      ...args: DbParam[]
    ): Promise<T | undefined> {
      const rs = await executor.execute({ sql, args: normalizeArgs(args) });
      const row = rs.rows[0];
      if (!row) return undefined;
      return mapRow<T>(rs.columns, row);
    },
    async all<T = Record<string, unknown>>(
      sql: string,
      ...args: DbParam[]
    ): Promise<T[]> {
      const rs = await executor.execute({ sql, args: normalizeArgs(args) });
      return rs.rows.map((row) => mapRow<T>(rs.columns, row));
    },
    async run(sql: string, ...args: DbParam[]): Promise<DbRunResult> {
      const rs = await executor.execute({ sql, args: normalizeArgs(args) });
      return {
        changes: rs.rowsAffected ?? 0,
        lastInsertRowid: rs.lastInsertRowid ?? 0,
      };
    },
    async exec(sql: string): Promise<void> {
      await executor.executeMultiple(sql);
    },
  };
}

async function migrateExistingSchema(
  client: Client,
  db: AppDb,
): Promise<void> {
  const userTable = await db.get<{ sql?: string }>(
    "SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'users'",
  );

  if (userTable?.sql && !userTable.sql.includes("'CUSTOMER'")) {
    const userCols = await db.all<{ name: string }>("PRAGMA table_info(users)");
    const colNames = new Set(userCols.map((c) => c.name));
    const phoneSelect = colNames.has("phone") ? "phone" : "''";
    const addrSelect = colNames.has("shipping_address")
      ? "shipping_address"
      : "''";

    const tx = await client.transaction("write");
    const txDb = wrapExecutor(tx);
    try {
      await txDb.exec(`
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
      await tx.commit();
    } catch (err) {
      try {
        await tx.rollback();
      } catch {
        // Ignore rollback failure
      }
      throw err;
    } finally {
      tx.close();
    }
  } else {
    const userCols = await db.all<{ name: string }>("PRAGMA table_info(users)");
    const colNames = new Set(userCols.map((c) => c.name));
    if (!colNames.has("email")) {
      await db.exec("ALTER TABLE users ADD COLUMN email TEXT NOT NULL DEFAULT ''");
    }
    if (!colNames.has("phone")) {
      await db.exec("ALTER TABLE users ADD COLUMN phone TEXT NOT NULL DEFAULT ''");
    }
    if (!colNames.has("shipping_address")) {
      await db.exec(
        "ALTER TABLE users ADD COLUMN shipping_address TEXT NOT NULL DEFAULT ''",
      );
    }
  }

  await db.exec(
    "CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email ON users(email) WHERE email != ''",
  );

  const orderCols = await db.all<{ name: string }>("PRAGMA table_info(orders)");
  if (!orderCols.some((c) => c.name === "user_id")) {
    await db.exec("ALTER TABLE orders ADD COLUMN user_id TEXT");
  }
  if (!orderCols.some((c) => c.name === "discount_vnd")) {
    await db.exec(
      "ALTER TABLE orders ADD COLUMN discount_vnd INTEGER NOT NULL DEFAULT 0",
    );
  }
  if (!orderCols.some((c) => c.name === "voucher_code")) {
    await db.exec("ALTER TABLE orders ADD COLUMN voucher_code TEXT");
  }

  const agentOrderCols = await db.all<{ name: string }>(
    "PRAGMA table_info(agent_orders)",
  );
  if (!agentOrderCols.some((c) => c.name === "discount_vnd")) {
    await db.exec(
      "ALTER TABLE agent_orders ADD COLUMN discount_vnd INTEGER NOT NULL DEFAULT 0",
    );
  }
  if (!agentOrderCols.some((c) => c.name === "voucher_code")) {
    await db.exec("ALTER TABLE agent_orders ADD COLUMN voucher_code TEXT");
  }
  await db.exec("DROP TABLE IF EXISTS guest_addresses");
  await db.run("DELETE FROM custom_pad_orders WHERE id LIKE 'cpo-seed-%'");

  const productTable = await db.get<{ sql?: string }>(
    "SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'products'",
  );
  if (productTable?.sql && productTable.sql.includes("Pad Mini 26x21")) {
    try {
      await client.execute("PRAGMA foreign_keys = OFF;");
    } catch {
      // Ignore if remote endpoint handles FK differently
    }
    const tx = await client.transaction("write");
    const txDb = wrapExecutor(tx);
    try {
      await txDb.exec(`
        CREATE TABLE products_new (
          id TEXT PRIMARY KEY,
          slug TEXT NOT NULL UNIQUE,
          name TEXT NOT NULL,
          latin_name TEXT NOT NULL,
          category TEXT NOT NULL CHECK (category IN ('Pad Mini', 'Pad Cỡ Trung 45x40', 'Pad Deskmat 80x30', 'Pad Gaming Pro 90x40')),
          price_vnd INTEGER NOT NULL CHECK (price_vnd >= 0),
          original_price_vnd INTEGER CHECK (original_price_vnd IS NULL OR original_price_vnd >= price_vnd),
          weight_label TEXT NOT NULL,
          short_desc TEXT NOT NULL,
          primary_image TEXT NOT NULL,
          gallery_json TEXT NOT NULL,
          specs_json TEXT NOT NULL,
          details_json TEXT NOT NULL,
          faqs_json TEXT NOT NULL,
          related_slugs_json TEXT NOT NULL,
          has_video INTEGER NOT NULL DEFAULT 0 CHECK (has_video IN (0, 1)),
          video_title TEXT,
          video_url TEXT,
          stock INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
          is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );
        INSERT INTO products_new (
          id, slug, name, latin_name, category, price_vnd, original_price_vnd,
          weight_label, short_desc, primary_image, gallery_json, specs_json,
          details_json, faqs_json, related_slugs_json, has_video, video_title,
          video_url, stock, is_active, created_at, updated_at
        )
        SELECT
          id, slug, name, latin_name,
          CASE WHEN category = 'Pad Mini 26x21' THEN 'Pad Mini' ELSE category END,
          price_vnd, original_price_vnd,
          weight_label, short_desc, primary_image, gallery_json, specs_json,
          details_json, faqs_json, related_slugs_json, has_video, video_title,
          video_url, stock, is_active, created_at, updated_at
        FROM products;
        DROP TABLE products;
        ALTER TABLE products_new RENAME TO products;
        CREATE UNIQUE INDEX IF NOT EXISTS idx_products_slug ON products(slug);
        CREATE INDEX IF NOT EXISTS idx_products_active_category_video ON products(is_active, category, has_video);
      `);
      await tx.commit();
    } catch (err) {
      try {
        await tx.rollback();
      } catch {
        // Ignore rollback failure
      }
      throw err;
    } finally {
      tx.close();
      try {
        await client.execute("PRAGMA foreign_keys = ON;");
      } catch {
        // Ignore
      }
    }
  }

  const customPadCols = await db.all<{ name: string }>(
    "PRAGMA table_info(custom_pad_orders)",
  );
  const hasRequestCodeCol = customPadCols.some((c) => c.name === "request_code");
  if (customPadCols.length > 0 && !hasRequestCodeCol) {
    const existingCustomRows = await db.all<{
      id: string;
      order_id: string | null;
      order_code: string | null;
      buyer_name: string;
      size_code: string;
      size_label: string;
      image_data: string;
      source_config_id: string | null;
      copies_count: number;
      is_public: number;
      created_at: string;
      customer_name: string | null;
      customer_phone: string | null;
      shipping_address: string | null;
      user_id: string | null;
      note: string | null;
    }>(
      `SELECT c.id, c.order_id, c.order_code, c.buyer_name, c.size_code, c.size_label,
              c.image_data, c.source_config_id, c.copies_count, c.is_public, c.created_at,
              o.customer_name, o.customer_phone, o.shipping_address, o.user_id, o.note
       FROM custom_pad_orders c
       LEFT JOIN orders o ON o.id = c.order_id`,
    );

    const tx = await client.transaction("write");
    const txDb = wrapExecutor(tx);
    try {
      await txDb.exec(`
        CREATE TABLE custom_pad_orders_new (
          id TEXT PRIMARY KEY,
          request_code TEXT NOT NULL UNIQUE,
          user_id TEXT,
          buyer_name TEXT NOT NULL,
          customer_name TEXT NOT NULL,
          customer_phone TEXT NOT NULL,
          shipping_address TEXT NOT NULL,
          width_cm INTEGER NOT NULL CHECK (width_cm >= 15 AND width_cm <= 160),
          height_cm INTEGER NOT NULL CHECK (height_cm >= 15 AND height_cm <= 100),
          size_code TEXT NOT NULL,
          size_label TEXT NOT NULL,
          image_data TEXT NOT NULL,
          quoted_price_vnd INTEGER CHECK (quoted_price_vnd IS NULL OR quoted_price_vnd >= 0),
          status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'quoted', 'confirmed', 'printing', 'completed', 'cancelled')),
          note TEXT NOT NULL DEFAULT '',
          source_config_id TEXT,
          copies_count INTEGER NOT NULL DEFAULT 0 CHECK (copies_count >= 0),
          is_public INTEGER NOT NULL DEFAULT 1 CHECK (is_public IN (0, 1)),
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );
      `);

      for (const r of existingCustomRows) {
        const m = /^(\d{1,3})\s*[x×*]\s*(\d{1,3})$/i.exec(r.size_code.trim());
        const w = m ? Math.min(Math.max(Number(m[1]), 15), 160) : 80;
        const h = m ? Math.min(Math.max(Number(m[2]), 15), 100) : 30;
        const reqCode = r.order_code
          ? r.order_code.replace(/^QACW-/i, "CPAD-")
          : `CPAD-${r.id.replace(/^cpo-/i, "").toUpperCase()}`;

        await txDb.run(
          `INSERT INTO custom_pad_orders_new (
            id, request_code, user_id, buyer_name, customer_name, customer_phone,
            shipping_address, width_cm, height_cm, size_code, size_label,
            image_data, quoted_price_vnd, status, note, source_config_id,
            copies_count, is_public, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, 'new', ?, ?, ?, ?, ?, ?)`,
          r.id,
          reqCode,
          r.user_id ?? null,
          r.buyer_name,
          r.customer_name || r.buyer_name,
          r.customer_phone || "",
          r.shipping_address || "",
          w,
          h,
          `${w}x${h}`,
          `${w}×${h} cm`,
          r.image_data,
          r.note || "",
          r.source_config_id,
          r.copies_count ?? 0,
          r.is_public ?? 1,
          r.created_at,
          r.created_at,
        );
      }

      // Remove old coupled custom-only rows from orders so old orders table stays pure
      const coupledOrderIds = existingCustomRows
        .map((r) => r.order_id)
        .filter((id): id is string => Boolean(id));
      for (const oid of coupledOrderIds) {
        await txDb.run("DELETE FROM orders WHERE id = ?", oid);
      }

      await txDb.exec(`
        DROP TABLE custom_pad_orders;
        ALTER TABLE custom_pad_orders_new RENAME TO custom_pad_orders;
      `);
      await tx.commit();
    } catch (err) {
      try {
        await tx.rollback();
      } catch {
        // Ignore rollback error
      }
      throw err;
    } finally {
      tx.close();
    }
  }

  await db.exec(`
    CREATE INDEX IF NOT EXISTS idx_custom_pad_orders_public_created
      ON custom_pad_orders(is_public, created_at DESC);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_custom_pad_orders_request_code
      ON custom_pad_orders(request_code);
    CREATE INDEX IF NOT EXISTS idx_custom_pad_orders_status_created
      ON custom_pad_orders(status, created_at DESC);
  `);

  // Backfill first default address into user_addresses for existing users with shipping_address
  const usersToBackfill = await db.all<{
    id: string;
    display_name: string;
    phone: string;
    shipping_address: string;
  }>(
    `SELECT u.id, u.display_name, u.phone, u.shipping_address
     FROM users u
     WHERE u.shipping_address != ''
       AND NOT EXISTS (SELECT 1 FROM user_addresses a WHERE a.user_id = u.id)`,
  );
  if (usersToBackfill.length > 0) {
    const now = new Date().toISOString();
    for (const u of usersToBackfill) {
      await db.run(
        `INSERT INTO user_addresses (
          id, user_id, label, recipient_name, phone, province, district, ward,
          street_address, full_address, is_default, created_at, updated_at
        ) VALUES (?, ?, 'Mặc định', ?, ?, '', '', '', ?, ?, 1, ?, ?)`,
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

async function isSchemaAndSeedReady(db: AppDb): Promise<boolean> {
  try {
    const row = await db.get<{
      hasUserEmail: number;
      hasOrderVoucher: number;
      hasAgentVoucher: number;
      pCnt: number;
      uCnt: number;
      vCnt: number;
      aCnt: number;
      hasOldGuest: number;
      staleTestOrDupCnt: number;
      hasOldMiniCategory: number;
      hasCustomPadTable: number;
      fakeCustomSeedCnt: number;
      hasStandaloneCustomPads: number;
    }>(
      `SELECT
        (SELECT COUNT(*) FROM pragma_table_info('users') WHERE name = 'email') AS hasUserEmail,
        (SELECT COUNT(*) FROM pragma_table_info('orders') WHERE name = 'voucher_code') AS hasOrderVoucher,
        (SELECT COUNT(*) FROM pragma_table_info('agent_orders') WHERE name = 'voucher_code') AS hasAgentVoucher,
        (SELECT COUNT(*) FROM products) AS pCnt,
        (SELECT COUNT(*) FROM users) AS uCnt,
        (SELECT COUNT(*) FROM vouchers) AS vCnt,
        (SELECT COUNT(*) FROM agent_offers) AS aCnt,
        (SELECT COUNT(*) FROM sqlite_master WHERE type = 'table' AND name = 'guest_addresses') AS hasOldGuest,
        (SELECT COUNT(*) FROM products WHERE id IN (
          'prod-pad-meo-den-office','prod-pad-meo-den-mid','prod-pad-ho-cam-eco','prod-pad-ho-cam-mid','prod-pad-corgi-mid',
          'prod-pad-cong-thai-hoc','prod-pad-da-pu-minimal','prod-pad-ni-felt-bac-au','prod-pad-phi-hanh-gia','prod-pad-kanagawa','prod-pad-phim-tat-office','prod-pad-esports-carbon'
        )) AS staleTestOrDupCnt,
        (SELECT COUNT(*) FROM sqlite_master WHERE type = 'table' AND name = 'products' AND sql LIKE '%Pad Mini 26x21%') AS hasOldMiniCategory,
        (SELECT COUNT(*) FROM sqlite_master WHERE type = 'table' AND name = 'custom_pad_orders') AS hasCustomPadTable,
        (SELECT COUNT(*) FROM custom_pad_orders WHERE id LIKE 'cpo-seed-%') AS fakeCustomSeedCnt,
        (SELECT COUNT(*) FROM pragma_table_info('custom_pad_orders') WHERE name = 'request_code') AS hasStandaloneCustomPads`,
    );
    return Boolean(
      row &&
        Number(row.hasUserEmail) >= 1 &&
        Number(row.hasOrderVoucher) >= 1 &&
        Number(row.hasAgentVoucher) >= 1 &&
        Number(row.hasOldGuest) === 0 &&
        Number(row.pCnt) > 0 &&
        Number(row.uCnt) > 0 &&
        Number(row.vCnt) > 0 &&
        Number(row.aCnt) > 0 &&
        Number(row.staleTestOrDupCnt) === 0 &&
        Number(row.hasOldMiniCategory) === 0 &&
        Number(row.hasCustomPadTable) >= 1 &&
        Number(row.fakeCustomSeedCnt) === 0 &&
        Number(row.hasStandaloneCustomPads) >= 1,
    );
  } catch {
    return false;
  }
}

async function ensureInitialized(): Promise<{ client: Client; db: AppDb }> {
  const config = resolveDbConfig();
  if (
    dbState.cachedClient &&
    dbState.cachedAppDb &&
    dbState.cachedUrl === config.url &&
    dbState.initPromise
  ) {
    await dbState.initPromise;
    return { client: dbState.cachedClient, db: dbState.cachedAppDb };
  }

  if (dbState.cachedUrl !== config.url) {
    if (dbState.cachedClient) {
      try {
        dbState.cachedClient.close();
      } catch {
        // Ignore close errors
      }
    }
    dbState.cachedClient = null;
    dbState.cachedAppDb = null;
    dbState.initPromise = null;
  }

  if (!dbState.initPromise) {
    const client = createClient({
      url: config.url,
      authToken: config.authToken,
      timeout: config.isLocalFile ? 5000 : undefined,
    });
    const db = wrapExecutor(client);
    dbState.cachedClient = client;
    dbState.cachedAppDb = db;
    dbState.cachedUrl = config.url;

    dbState.initPromise = (async () => {
      if (config.isLocalFile) {
        await client.execute("PRAGMA journal_mode = WAL;");
      }
      try {
        await client.execute("PRAGMA foreign_keys = ON;");
      } catch {
        // Some remote endpoints handle FK mode at server level
      }
      if (!(await isSchemaAndSeedReady(db))) {
        await db.exec(SCHEMA_SQL);
        await migrateExistingSchema(client, db);
        await seedDatabase(db);
      }
      return db;
    })().catch((err) => {
      dbState.initPromise = null;
      throw err;
    });
  }

  const db = await dbState.initPromise;
  return { client: dbState.cachedClient!, db };
}

export async function getDb(): Promise<AppDb> {
  const { db } = await ensureInitialized();
  return db;
}

export async function withTransaction<T>(
  fn: (db: AppDb) => Promise<T>,
): Promise<T> {
  const { client } = await ensureInitialized();
  const tx: Transaction = await client.transaction("write");
  const txDb = wrapExecutor(tx);
  try {
    const result = await fn(txDb);
    await tx.commit();
    return result;
  } catch (err) {
    try {
      await tx.rollback();
    } catch {
      // Ignore if transaction already rolled back or closed
    }
    throw err;
  } finally {
    tx.close();
  }
}
