import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import pg from 'pg';
import { env } from '../config/env.js';

const { Pool } = pg;

let mode = 'sqlite';
let sqliteDb = null;
let pgPool = null;
let initialized = false;
let initPromise = null;

function convertPlaceholdersToSqlite(sql) {
  return sql.replace(/\$\d+/g, '?');
}

const SCHEMA_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    contact_number TEXT NOT NULL DEFAULT '',
    home_country TEXT NOT NULL DEFAULT 'India',
    timezone TEXT NOT NULL DEFAULT 'UTC',
    role TEXT NOT NULL DEFAULT 'traveler',
    status TEXT NOT NULL DEFAULT 'active',
    last_login_at TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS documents (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    doc_type TEXT NOT NULL,
    title TEXT NOT NULL,
    country TEXT NOT NULL,
    encrypted_number TEXT DEFAULT '',
    masked_number TEXT DEFAULT '',
    sub_type TEXT DEFAULT '',
    entry_type TEXT DEFAULT '',
    max_stay_days INTEGER,
    issue_date TEXT DEFAULT '',
    expiry_date TEXT DEFAULT '',
    metadata_json TEXT NOT NULL DEFAULT '{}',
    file_name TEXT DEFAULT '',
    file_mime TEXT DEFAULT '',
    file_size INTEGER DEFAULT 0,
    file_data TEXT DEFAULT '',
    status TEXT NOT NULL DEFAULT 'active',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS renewal_logs (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
    action TEXT NOT NULL,
    previous_expiry_date TEXT DEFAULT '',
    new_expiry_date TEXT DEFAULT '',
    notes TEXT DEFAULT '',
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS travel_history (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    country_visited TEXT NOT NULL,
    entry_date TEXT NOT NULL,
    exit_date TEXT DEFAULT '',
    purpose TEXT NOT NULL DEFAULT 'Tourism',
    visa_id TEXT REFERENCES documents(id) ON DELETE SET NULL,
    port_of_entry TEXT DEFAULT '',
    trip_status TEXT NOT NULL DEFAULT 'completed',
    notes TEXT DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS reminder_preferences (
    user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    email_enabled INTEGER NOT NULL DEFAULT 1,
    sms_enabled INTEGER NOT NULL DEFAULT 0,
    lead_days_json TEXT NOT NULL DEFAULT '[90,60,30,14,7]',
    overstay_alert_days INTEGER NOT NULL DEFAULT 7,
    passport_six_month_rule INTEGER NOT NULL DEFAULT 1,
    compliance_alerts_enabled INTEGER NOT NULL DEFAULT 1,
    digest_frequency TEXT NOT NULL DEFAULT 'immediate',
    updated_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS notifications (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    document_id TEXT REFERENCES documents(id) ON DELETE SET NULL,
    trip_id TEXT REFERENCES travel_history(id) ON DELETE SET NULL,
    alert_type TEXT NOT NULL,
    milestone_key TEXT NOT NULL,
    channel TEXT NOT NULL DEFAULT 'email',
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    scheduled_for TEXT NOT NULL,
    delivery_status TEXT NOT NULL,
    delivery_detail TEXT DEFAULT '',
    is_read INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS user_queries (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    subject TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'visa_rule',
    message TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'open',
    admin_response TEXT DEFAULT '',
    responded_by TEXT DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_documents_user ON documents(user_id)`,
  `CREATE INDEX IF NOT EXISTS idx_documents_expiry ON documents(expiry_date)`,
  `CREATE INDEX IF NOT EXISTS idx_trips_user ON travel_history(user_id)`,
  `CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS idx_notifications_dedupe ON notifications(user_id, milestone_key)`
];

function resolveSqlitePath() {
  if (process.env.SQLITE_PATH) {
    return process.env.SQLITE_PATH;
  }
  if (process.env.VERCEL || process.env.VERCEL_ENV) {
    return '/tmp/visa-tracker.sqlite';
  }
  return path.resolve(process.cwd(), 'data', 'visa-tracker.sqlite');
}

export async function initDatabase() {
  if (initialized) return;
  if (initPromise) return initPromise;

  initPromise = (async () => {
    if (env.databaseUrl) {
      mode = 'postgres';
      pgPool = new Pool({
        connectionString: env.databaseUrl,
        ssl: env.databaseUrl.includes('localhost') || env.databaseUrl.includes('127.0.0.1')
          ? false
          : { rejectUnauthorized: false },
        max: 5,
      });
      for (const stmt of SCHEMA_STATEMENTS) {
        await pgPool.query(stmt);
      }
    } else {
      mode = 'sqlite';
      const dbPath = resolveSqlitePath();
      if (dbPath !== ':memory:') {
        fs.mkdirSync(path.dirname(dbPath), { recursive: true });
      }
      sqliteDb = new DatabaseSync(dbPath);
      sqliteDb.exec('PRAGMA foreign_keys = ON;');
      sqliteDb.exec('PRAGMA journal_mode = WAL;');
      for (const stmt of SCHEMA_STATEMENTS) {
        sqliteDb.exec(stmt);
      }
    }
    initialized = true;
  })();

  return initPromise;
}

export function getStorageMode() {
  return mode;
}

export async function query(sql, params = []) {
  await initDatabase();
  if (mode === 'postgres') {
    const res = await pgPool.query(sql, params);
    return { rows: res.rows, rowCount: res.rowCount };
  }
  const sqliteSql = convertPlaceholdersToSqlite(sql);
  const stmt = sqliteDb.prepare(sqliteSql);
  const normalized = sqliteSql.trim().toUpperCase();
  if (normalized.startsWith('SELECT') || normalized.includes('RETURNING')) {
    const rows = stmt.all(...params);
    return { rows, rowCount: rows.length };
  }
  const info = stmt.run(...params);
  return { rows: [], rowCount: Number(info.changes || 0) };
}

export async function queryOne(sql, params = []) {
  const { rows } = await query(sql, params);
  return rows[0] || null;
}

export async function resetTestDatabase() {
  if (sqliteDb) {
    sqliteDb.close();
    sqliteDb = null;
  }
  if (pgPool) {
    await pgPool.end();
    pgPool = null;
  }
  initialized = false;
  initPromise = null;
}
