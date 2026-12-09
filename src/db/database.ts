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
      hasDiverseCatalog: number;
      staleDupCnt: number;
      hasCustomPadTable: number;
      fakeCustomSeedCnt: number;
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
        (SELECT COUNT(*) FROM products WHERE id = 'prod-pad-kanagawa' AND is_active = 1) AS hasDiverseCatalog,
        (SELECT COUNT(*) FROM products WHERE id IN ('prod-pad-meo-den-office','prod-pad-meo-den-mid','prod-pad-ho-cam-eco','prod-pad-ho-cam-mid','prod-pad-corgi-mid') AND is_active = 1) AS staleDupCnt,
        (SELECT COUNT(*) FROM sqlite_master WHERE type = 'table' AND name = 'custom_pad_orders') AS hasCustomPadTable,
        (SELECT COUNT(*) FROM custom_pad_orders WHERE id LIKE 'cpo-seed-%') AS fakeCustomSeedCnt`,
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
        Number(row.hasDiverseCatalog) >= 1 &&
        Number(row.staleDupCnt) === 0 &&
        Number(row.hasCustomPadTable) >= 1 &&
        Number(row.fakeCustomSeedCnt) === 0,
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
