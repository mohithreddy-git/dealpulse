export const MEMORY_OPERATION_TYPES = [
  "bank_verify",
  "retain",
  "recall",
  "reflect",
  "baseline_reflect",
] as const;

export type MemoryOperationType = (typeof MEMORY_OPERATION_TYPES)[number];

export const MEMORY_OPERATION_STATUSES = [
  "pending",
  "processing",
  "succeeded",
  "failed",
  "retry_required",
] as const;

export type MemoryOperationStatus = (typeof MEMORY_OPERATION_STATUSES)[number];

export const INTELLIGENCE_TOOL_TYPES = [
  "before_after",
  "deal_briefing",
  "objection_analysis",
  "follow_up",
  "competitor_intel",
  "next_best_action",
] as const;

export type IntelligenceToolType = (typeof INTELLIGENCE_TOOL_TYPES)[number];

export interface MemoryOperation {
  id: string;
  dealId: string;
  bankId: string;
  interactionId: string | null;
  operationType: MemoryOperationType;
  querySummary: string;
  status: MemoryOperationStatus;
  startedAt: string;
  completedAt: string | null;
  errorMessage: string | null;
  resultMetadata: Record<string, unknown> | null;
}

export interface RecalledMemoryItem {
  id: string;
  text: string;
  type: string | null;
  context: string | null;
  entities: string[];
  occurredStart: string | null;
  mentionedAt: string | null;
  documentId: string | null;
  tags: string[];
  score: number | null;
}

export interface RecalledEntity {
  entityId: string;
  canonicalName: string;
  observations: string[];
}

export interface RecallExecutionResult {
  operationId: string;
  bankId: string;
  query: string;
  memories: RecalledMemoryItem[];
  entities: RecalledEntity[];
  durationMs: number;
}

export interface ReflectExecutionResult {
  operationId: string;
  bankId: string;
  query: string;
  text: string;
  basedOnFacts: Array<{
    id: string | null;
    text: string;
    type: string | null;
    context: string | null;
    documentId: string | null;
    occurredStart: string | null;
  }>;
  usage: {
    inputTokens?: number;
    outputTokens?: number;
    totalTokens?: number;
  } | null;
  durationMs: number;
}

export interface RecommendationRecord {
  id: string;
  dealId: string;
  interactionId: string | null;
  toolType: IntelligenceToolType;
  promptQuery: string;
  statelessResponse: string | null;
  memoryResponse: string;
  recalledEvidence: RecalledMemoryItem[];
  memoryOperationId: string | null;
  createdAt: string;
}

export interface ActivityEvent {
  id: string;
  dealId: string;
  eventType: string;
  title: string;
  detail: string;
  status: "info" | "success" | "warning" | "error";
  source: "app" | "hindsight";
  createdAt: string;
}

export interface HindsightHealthStatus {
  configured: boolean;
  reachable: boolean;
  apiVersion: string | null;
  error: string | null;
  checkedAt: string;
}

export type ChatMessageStatus = "processing" | "completed" | "failed";

export interface ChatMessageRecord {
  id: string;
  dealId: string;
  role: "user" | "assistant";
  content: string;
  recalledEvidence: RecalledMemoryItem[];
  recallOperationId: string | null;
  reflectOperationId: string | null;
  providerName: string | null;
  status?: ChatMessageStatus;
  errorMessage?: string | null;
  clientRequestId?: string | null;
  createdAt: string;
}

