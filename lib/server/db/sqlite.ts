import "server-only";
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { getServerEnv } from "@/lib/server/config/env";

const SCHEMA_SQL = `
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS deals (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  company TEXT NOT NULL,
  stage TEXT NOT NULL DEFAULT 'discovery',
  status TEXT NOT NULL DEFAULT 'active',
  value REAL NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT 'USD',
  primary_contact_name TEXT NOT NULL,
  primary_contact_email TEXT NOT NULL DEFAULT '',
  primary_contact_role TEXT NOT NULL DEFAULT '',
  hindsight_bank_id TEXT NOT NULL UNIQUE,
  bank_verified INTEGER NOT NULL DEFAULT 0,
  next_action TEXT NOT NULL DEFAULT '',
  next_action_due TEXT,
  summary TEXT NOT NULL DEFAULT '',
  is_illustrative INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS stakeholders (
  id TEXT PRIMARY KEY,
  deal_id TEXT NOT NULL REFERENCES deals(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  role TEXT NOT NULL,
  email TEXT NOT NULL DEFAULT '',
  influence TEXT NOT NULL DEFAULT 'medium',
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS interactions (
  id TEXT PRIMARY KEY,
  deal_id TEXT NOT NULL REFERENCES deals(id) ON DELETE CASCADE,
  contact_name TEXT NOT NULL,
  interaction_type TEXT NOT NULL,
  interaction_date TEXT NOT NULL,
  meeting_notes TEXT NOT NULL,
  objections TEXT NOT NULL DEFAULT '',
  competitors TEXT NOT NULL DEFAULT '',
  pricing_requirements TEXT NOT NULL DEFAULT '',
  stakeholder_info TEXT NOT NULL DEFAULT '',
  commitments TEXT NOT NULL DEFAULT '',
  outcome TEXT NOT NULL DEFAULT '',
  next_action TEXT NOT NULL DEFAULT '',
  follow_up_date TEXT,
  memory_sync_status TEXT NOT NULL DEFAULT 'unsynced',
  hindsight_document_id TEXT,
  last_sync_error TEXT,
  synced_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS memory_operations (
  id TEXT PRIMARY KEY,
  deal_id TEXT NOT NULL REFERENCES deals(id) ON DELETE CASCADE,
  bank_id TEXT NOT NULL,
  interaction_id TEXT REFERENCES interactions(id) ON DELETE SET NULL,
  operation_type TEXT NOT NULL,
  query_summary TEXT NOT NULL,
  status TEXT NOT NULL,
  started_at TEXT NOT NULL,
  completed_at TEXT,
  error_message TEXT,
  result_metadata TEXT
);

CREATE TABLE IF NOT EXISTS recommendations (
  id TEXT PRIMARY KEY,
  deal_id TEXT NOT NULL REFERENCES deals(id) ON DELETE CASCADE,
  interaction_id TEXT REFERENCES interactions(id) ON DELETE SET NULL,
  tool_type TEXT NOT NULL,
  prompt_query TEXT NOT NULL,
  stateless_response TEXT,
  memory_response TEXT NOT NULL,
  recalled_evidence TEXT NOT NULL DEFAULT '[]',
  memory_operation_id TEXT REFERENCES memory_operations(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS activity_events (
  id TEXT PRIMARY KEY,
  deal_id TEXT NOT NULL REFERENCES deals(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL,
  title TEXT NOT NULL,
  detail TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'info',
  source TEXT NOT NULL DEFAULT 'app',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS chat_messages (
  id TEXT PRIMARY KEY,
  deal_id TEXT NOT NULL REFERENCES deals(id) ON DELETE CASCADE,
  role TEXT NOT NULL,
  content TEXT NOT NULL,
  recalled_evidence TEXT NOT NULL DEFAULT '[]',
  recall_operation_id TEXT,
  reflect_operation_id TEXT,
  provider_name TEXT,
  status TEXT NOT NULL DEFAULT 'completed',
  error_message TEXT,
  client_request_id TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_interactions_deal_date ON interactions(deal_id, interaction_date DESC);
CREATE INDEX IF NOT EXISTS idx_memory_ops_deal_started ON memory_operations(deal_id, started_at DESC);
CREATE INDEX IF NOT EXISTS idx_activity_deal_created ON activity_events(deal_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_recommendations_deal_created ON recommendations(deal_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_chat_messages_deal_created ON chat_messages(deal_id, created_at ASC);
`;

declare global {
  var __dealpulseDb: DatabaseSync | undefined;
  var __dealpulseDbPath: string | undefined;
}

export function resolveDatabasePath(): string {
  const env = getServerEnv();
  const configured =
    env.DEALPULSE_DB_PATH || env.DATABASE_URL || "./data/dealpulse.db";

  if (configured === ":memory:") return ":memory:";
  const normalized = configured.startsWith("file:") ? configured.slice(5) : configured;
  return path.isAbsolute(normalized)
    ? normalized
    : path.resolve(/*turbopackIgnore: true*/ process.cwd(), normalized);
}

export function getDb(): DatabaseSync {
  const targetPath = resolveDatabasePath();

  if (globalThis.__dealpulseDb && globalThis.__dealpulseDbPath === targetPath) {
    return globalThis.__dealpulseDb;
  }

  if (globalThis.__dealpulseDb) {
    try {
      globalThis.__dealpulseDb.close();
    } catch {
      // Ignore close error on re-init
    }
  }

  if (targetPath !== ":memory:") {
    fs.mkdirSync(path.dirname(targetPath), { recursive: true });
  }

  const db = new DatabaseSync(targetPath);
  if (targetPath !== ":memory:") {
    db.exec("PRAGMA journal_mode = WAL;");
    db.exec("PRAGMA busy_timeout = 5000;");
  }
  db.exec(SCHEMA_SQL);
  ensureChatMessageColumns(db);

  globalThis.__dealpulseDb = db;
  globalThis.__dealpulseDbPath = targetPath;
  return db;
}

function ensureChatMessageColumns(db: DatabaseSync): void {
  const columns = db
    .prepare("PRAGMA table_info(chat_messages)")
    .all() as Array<{ name: string }>;
  const existing = new Set(columns.map((c) => c.name));

  if (!existing.has("status")) {
    db.exec("ALTER TABLE chat_messages ADD COLUMN status TEXT NOT NULL DEFAULT 'completed';");
  }
  if (!existing.has("error_message")) {
    db.exec("ALTER TABLE chat_messages ADD COLUMN error_message TEXT;");
  }
  if (!existing.has("client_request_id")) {
    db.exec("ALTER TABLE chat_messages ADD COLUMN client_request_id TEXT;");
  }
  db.exec(
    "CREATE INDEX IF NOT EXISTS idx_chat_messages_deal_client_req ON chat_messages(deal_id, client_request_id);",
  );
}

export function resetDbForTests(): void {
  if (globalThis.__dealpulseDb) {
    try {
      globalThis.__dealpulseDb.close();
    } catch {
      // ignore
    }
    globalThis.__dealpulseDb = undefined;
    globalThis.__dealpulseDbPath = undefined;
  }
}
