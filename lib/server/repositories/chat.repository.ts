import "server-only";
import crypto from "node:crypto";
import { getDb } from "@/lib/server/db/sqlite";
import type {
  ChatMessageRecord,
  ChatMessageStatus,
  RecalledMemoryItem,
} from "@/types/memory";

function mapChatRow(row: Record<string, unknown>): ChatMessageRecord {
  let evidence: RecalledMemoryItem[] = [];
  if (typeof row.recalled_evidence === "string" && row.recalled_evidence.length > 0) {
    try {
      evidence = JSON.parse(row.recalled_evidence) as RecalledMemoryItem[];
    } catch {
      evidence = [];
    }
  }
  return {
    id: String(row.id),
    dealId: String(row.deal_id),
    role: String(row.role) as "user" | "assistant",
    content: String(row.content),
    recalledEvidence: evidence,
    recallOperationId: row.recall_operation_id
      ? String(row.recall_operation_id)
      : null,
    reflectOperationId: row.reflect_operation_id
      ? String(row.reflect_operation_id)
      : null,
    providerName: row.provider_name ? String(row.provider_name) : null,
    status: (row.status ? String(row.status) : "completed") as ChatMessageStatus,
    errorMessage: row.error_message ? String(row.error_message) : null,
    clientRequestId: row.client_request_id ? String(row.client_request_id) : null,
    createdAt: String(row.created_at),
  };
}

export function listChatMessagesForDeal(
  dealId: string,
  limit = 50,
): ChatMessageRecord[] {
  const db = getDb();
  const rows = db
    .prepare(
      "SELECT * FROM chat_messages WHERE deal_id = ? ORDER BY created_at ASC LIMIT ?",
    )
    .all(dealId, limit) as Array<Record<string, unknown>>;
  return rows.map(mapChatRow);
}

export function findChatMessageByClientRequestId(
  dealId: string,
  clientRequestId: string,
): ChatMessageRecord | null {
  const db = getDb();
  const row = db
    .prepare(
      "SELECT * FROM chat_messages WHERE deal_id = ? AND role = 'user' AND client_request_id = ? ORDER BY created_at DESC LIMIT 1",
    )
    .get(dealId, clientRequestId) as Record<string, unknown> | undefined;
  return row ? mapChatRow(row) : null;
}

export function updateChatMessageStatus(
  messageId: string,
  update: {
    status: ChatMessageStatus;
    errorMessage?: string | null;
  },
): ChatMessageRecord | null {
  const db = getDb();
  db.prepare(
    "UPDATE chat_messages SET status = ?, error_message = ? WHERE id = ?",
  ).run(update.status, update.errorMessage ?? null, messageId);
  const row = db
    .prepare("SELECT * FROM chat_messages WHERE id = ?")
    .get(messageId) as Record<string, unknown> | undefined;
  return row ? mapChatRow(row) : null;
}

export function saveChatMessage(input: {
  dealId: string;
  role: "user" | "assistant";
  content: string;
  recalledEvidence?: RecalledMemoryItem[];
  recallOperationId?: string | null;
  reflectOperationId?: string | null;
  providerName?: string | null;
  status?: ChatMessageStatus;
  errorMessage?: string | null;
  clientRequestId?: string | null;
}): ChatMessageRecord {
  const db = getDb();
  const id = `msg-${crypto.randomUUID().slice(0, 10)}`;
  const ts = new Date().toISOString();

  db.prepare(
    `
    INSERT INTO chat_messages (
      id, deal_id, role, content, recalled_evidence,
      recall_operation_id, reflect_operation_id, provider_name,
      status, error_message, client_request_id, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `,
  ).run(
    id,
    input.dealId,
    input.role,
    input.content,
    JSON.stringify(input.recalledEvidence ?? []),
    input.recallOperationId ?? null,
    input.reflectOperationId ?? null,
    input.providerName ?? null,
    input.status ?? "completed",
    input.errorMessage ?? null,
    input.clientRequestId ?? null,
    ts,
  );

  const row = db
    .prepare("SELECT * FROM chat_messages WHERE id = ?")
    .get(id) as Record<string, unknown>;
  return mapChatRow(row);
}
