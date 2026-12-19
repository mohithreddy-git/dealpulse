import "server-only";
import { recallDealMemories } from "@/lib/server/hindsight/recall";
import {
  reflectStatelessBaseline,
  reflectWithDealMemory,
} from "@/lib/server/hindsight/reflect";
import {
  buildComparisonQuery,
  buildRecallQueryForComparison,
  buildToolQueries,
  formatSingleInteractionContext,
} from "@/lib/server/llm/prompts";
import { getDealById } from "@/lib/server/repositories/deals.repository";
import {
  getInteractionById,
  listInteractionsForDeal,
} from "@/lib/server/repositories/interactions.repository";
import { saveRecommendation } from "@/lib/server/repositories/memory-operations.repository";
import { ApiRequestError } from "@/lib/utils/api-error";
import type { DealWithStats } from "@/types/deal";
import type { Interaction } from "@/types/interaction";
import type {
  IntelligenceToolType,
  RecalledEntity,
  RecalledMemoryItem,
} from "@/types/memory";

export type FactCoverageStatus =
  | "complete"
  | "partial"
  | "contradictory"
  | "missing";

export interface FactCoverageEvaluation {
  status: FactCoverageStatus;
  score: number;
  matchedTerms: string[];
  missingTerms: string[];
  missingNumbers: string[];
  contradictions: string[];
}

export interface HistoricalSignalComparison {
  fact: string;
  documentId: string | null;
  presentInStateless: boolean;
  presentInMemory: boolean;
  statelessStatus: FactCoverageStatus;
  memoryStatus: FactCoverageStatus;
  memoryDetails?: Pick<
    FactCoverageEvaluation,
    "score" | "missingNumbers" | "contradictions"
  >;
}

export interface BeforeAfterComparisonResult {
  deal: DealWithStats;
  currentInteraction: Interaction;
  historicalInteractionsCount: number;
  syncedHistoryCount: number;
  query: string;
  stateless: {
    bankId: string;
    operationId: string;
    text: string;
    durationMs: number;
    contextUsed: string;
  };
  withMemory: {
    bankId: string;
    operationId: string;
    text: string;
    durationMs: number;
    basedOnCount: number;
  };
  recall: {
    operationId: string;
    memories: RecalledMemoryItem[];
    entities: RecalledEntity[];
    durationMs: number;
  };
  signalComparison: HistoricalSignalComparison[];
  recommendationId: string;
}

const COVERAGE_STOP_WORDS = new Set([
  "about",
  "after",
  "again",
  "being",
  "before",
  "below",
  "could",
  "during",
  "their",
  "there",
  "these",
  "those",
  "through",
  "under",
  "where",
  "which",
  "while",
  "would",
  "should",
  "using",
  "based",
  "current",
  "latest",
  "across",
  "within",
  "without",
  "stated",
  "mentioned",
  "discussed",
  "agreed",
  "requested",
  "required",
  "confirmed",
  "prospect",
  "client",
  "customer",
  "company",
  "vendor",
  "record",
  "sales",
  "interaction",
  "meeting",
  "notes",
]);

const NEGATION_PATTERN =
  /\b(no|not|never|without|cannot|can't|won't|don't|doesn't|didn't|isn't|aren't|rejected|declined|dropped|removed|excluded|skip|avoid|neither|none|zero)\b/i;

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function hasWordMatch(normalizedText: string, term: string): boolean {
  if (/[$%]/.test(term)) {
    return new RegExp(`(?<![a-z0-9])${escapeRegExp(term)}(?![a-z0-9])`, "i").test(
      normalizedText,
    );
  }
  return new RegExp(`\\b${escapeRegExp(term)}\\b`, "i").test(normalizedText);
}

interface NormalizedAmount {
  raw: string;
  value: number;
  kind: "currency" | "percent";
}

function extractAmounts(text: string): NormalizedAmount[] {
  const results: NormalizedAmount[] = [];
  const currencyRegex = /\$\s*([\d,]+(?:\.\d+)?)\s*(k|m|b|thousand|million|billion)?\b/gi;
  let match: RegExpExecArray | null;
  while ((match = currencyRegex.exec(text)) !== null) {
    const base = Number(match[1].replace(/,/g, ""));
    if (!Number.isFinite(base)) continue;
    const suffix = (match[2] ?? "").toLowerCase();
    const mult =
      suffix === "k" || suffix === "thousand"
        ? 1_000
        : suffix === "m" || suffix === "million"
          ? 1_000_000
          : suffix === "b" || suffix === "billion"
            ? 1_000_000_000
            : 1;
    results.push({ raw: match[0].trim(), value: base * mult, kind: "currency" });
  }

  const percentRegex = /(\d+(?:\.\d+)?)\s*%/g;
  while ((match = percentRegex.exec(text)) !== null) {
    const val = Number(match[1]);
    if (!Number.isFinite(val)) continue;
    results.push({ raw: match[0].trim(), value: val, kind: "percent" });
  }
  return results;
}

function extractSalientTokens(text: string): string[] {
  const cleaned = text
    .toLowerCase()
    .replace(/\$\s*[\d,]+(?:\.\d+)?\s*(?:k|m|b|thousand|million|billion)?/gi, " ")
    .replace(/\d+(?:\.\d+)?\s*%/g, " ")
    .replace(/[^a-z0-9\s-]/g, " ")
    .split(/\s+/)
    .map((t) => t.replace(/^-+|-+$/g, ""))
    .filter(
      (token) =>
        (token.length >= 4 || /\d/.test(token) || /^(soc|sso|baa|sla|ciso|roi|vp)$/i.test(token)) &&
        !COVERAGE_STOP_WORDS.has(token),
    );
  return Array.from(new Set(cleaned)).slice(0, 14);
}

function getLocalWindow(text: string, term: string, radius = 48): string | null {
  const regex = new RegExp(`\\b${escapeRegExp(term)}\\b`, "i");
  const m = regex.exec(text);
  if (!m) return null;
  const start = Math.max(0, m.index - radius);
  const end = Math.min(text.length, m.index + m[0].length + radius);
  return text.slice(start, end);
}

function isClauseNegated(text: string, term: string): boolean {
  const window = getLocalWindow(text, term, 36);
  if (!window) return false;
  const idx = window.toLowerCase().indexOf(term.toLowerCase());
  const before = idx >= 0 ? window.slice(0, idx) : window;
  return NEGATION_PATTERN.test(before);
}

export function evaluateFactCoverage(
  responseText: string,
  factText: string,
): FactCoverageEvaluation {
  const normalizedResponse = responseText.toLowerCase();
  const tokens = extractSalientTokens(factText);
  const factAmounts = extractAmounts(factText);
  const responseAmounts = extractAmounts(responseText);

  if (tokens.length === 0 && factAmounts.length === 0) {
    return {
      status: "missing",
      score: 0,
      matchedTerms: [],
      missingTerms: [],
      missingNumbers: [],
      contradictions: [],
    };
  }

  const matchedTerms: string[] = [];
  const missingTerms: string[] = [];
  const contradictions: string[] = [];

  for (const token of tokens) {
    if (hasWordMatch(normalizedResponse, token)) {
      matchedTerms.push(token);
      const factHasNegation = isClauseNegated(factText, token);
      const respHasNegation = isClauseNegated(responseText, token);
      if (factHasNegation !== respHasNegation) {
        const factWin = getLocalWindow(factText, token, 28) ?? "";
        const respWin = getLocalWindow(responseText, token, 28) ?? "";
        const localFactNeg = NEGATION_PATTERN.test(
          factWin.slice(0, Math.max(0, factWin.toLowerCase().indexOf(token))),
        );
        const localRespNeg = NEGATION_PATTERN.test(
          respWin.slice(0, Math.max(0, respWin.toLowerCase().indexOf(token))),
        );
        if (localFactNeg !== localRespNeg && (localRespNeg || localFactNeg)) {
          contradictions.push(
            `Polarity mismatch on "${token}" (fact ${localFactNeg ? "negated" : "affirmed"}, response ${localRespNeg ? "negated" : "affirmed"})`,
          );
        }
      }
    } else {
      missingTerms.push(token);
    }
  }

  const missingNumbers: string[] = [];
  for (const factAmt of factAmounts) {
    const exactMatch = responseAmounts.some(
      (respAmt) =>
        respAmt.kind === factAmt.kind &&
        Math.abs(respAmt.value - factAmt.value) <= 0.01,
    );
    if (!exactMatch) {
      missingNumbers.push(factAmt.raw);
      const conflictingSameKind = responseAmounts.find(
        (respAmt) => respAmt.kind === factAmt.kind,
      );
      if (conflictingSameKind && matchedTerms.length >= 1) {
        contradictions.push(
          `Value mismatch: expected ${factAmt.raw}, found ${conflictingSameKind.raw}`,
        );
      }
    }
  }

  const totalSignals = tokens.length + factAmounts.length;
  const matchedSignals =
    matchedTerms.length + (factAmounts.length - missingNumbers.length);
  const score = totalSignals > 0 ? Number((matchedSignals / totalSignals).toFixed(2)) : 0;

  let status: FactCoverageStatus;
  if (contradictions.length > 0) {
    status = "contradictory";
  } else if (
    missingNumbers.length === 0 &&
    score >= 0.6 &&
    (tokens.length <= 2 || matchedTerms.length >= Math.ceil(tokens.length * 0.6))
  ) {
    status = "complete";
  } else if (matchedSignals >= 2 || (totalSignals > 0 && score >= 0.25)) {
    status = "partial";
  } else {
    status = "missing";
  }

  return {
    status,
    score,
    matchedTerms,
    missingTerms,
    missingNumbers,
    contradictions,
  };
}

export function textCoversFact(responseText: string, factText: string): boolean {
  return evaluateFactCoverage(responseText, factText).status === "complete";
}

export async function runBeforeAfterComparison(params: {
  dealId: string;
  interactionId?: string;
  question?: string;
}): Promise<BeforeAfterComparisonResult> {
  const deal = getDealById(params.dealId);
  if (!deal) {
    throw new ApiRequestError({
      status: 404,
      code: "DEAL_NOT_FOUND",
      message: `Deal not found: ${params.dealId}`,
    });
  }

  const interactions = listInteractionsForDeal(deal.id);
  if (interactions.length === 0) {
    throw new ApiRequestError({
      status: 400,
      code: "NO_INTERACTIONS",
      message: `No interactions recorded for ${deal.company} yet. Log an interaction first to run a comparison.`,
    });
  }

  let currentInteraction: Interaction;
  if (params.interactionId !== undefined && params.interactionId.trim().length > 0) {
    const requestedId = params.interactionId.trim();
    const requested = getInteractionById(requestedId);
    if (!requested) {
      throw new ApiRequestError({
        status: 404,
        code: "INTERACTION_NOT_FOUND",
        message: `Interaction not found: ${requestedId}`,
      });
    }
    if (requested.dealId !== deal.id) {
      throw new ApiRequestError({
        status: 400,
        code: "INTERACTION_DEAL_MISMATCH",
        message: `Interaction ${requestedId} does not belong to deal ${deal.id}.`,
      });
    }
    currentInteraction = requested;
  } else {
    currentInteraction = interactions[0];
  }

  const singleInteractionContext = formatSingleInteractionContext(
    deal,
    currentInteraction,
  );
  const query = buildComparisonQuery(deal, currentInteraction, params.question);
  const recallQuery = buildRecallQueryForComparison(deal);

  const [recallResult, statelessResult, memoryResult] = await Promise.all([
    recallDealMemories(deal, recallQuery, { budget: "high", maxTokens: 3000 }),
    reflectStatelessBaseline(deal, singleInteractionContext, query),
    reflectWithDealMemory(deal, query, {
      context: `Latest interaction just received:\n${singleInteractionContext}`,
      budget: "high",
    }),
  ]);

  const evidenceFacts =
    recallResult.memories.length > 0
      ? recallResult.memories
      : memoryResult.basedOnFacts.map((f, idx) => ({
          id: f.id ?? `based-on-${idx}`,
          text: f.text,
          type: f.type,
          context: f.context,
          entities: [],
          occurredStart: f.occurredStart,
          mentionedAt: null,
          documentId: f.documentId,
          tags: [],
          score: null,
        }));

  const signalComparison: HistoricalSignalComparison[] = evidenceFacts
    .slice(0, 8)
    .map((item) => {
      const statelessEval = evaluateFactCoverage(statelessResult.text, item.text);
      const memoryEval = evaluateFactCoverage(memoryResult.text, item.text);
      return {
        fact: item.text,
        documentId: item.documentId,
        presentInStateless: statelessEval.status === "complete",
        presentInMemory: memoryEval.status === "complete",
        statelessStatus: statelessEval.status,
        memoryStatus: memoryEval.status,
        memoryDetails: {
          score: memoryEval.score,
          missingNumbers: memoryEval.missingNumbers,
          contradictions: memoryEval.contradictions,
        },
      };
    });

  const saved = saveRecommendation({
    dealId: deal.id,
    interactionId: currentInteraction.id,
    toolType: "before_after",
    promptQuery: query,
    statelessResponse: statelessResult.text,
    memoryResponse: memoryResult.text,
    recalledEvidence: evidenceFacts,
    memoryOperationId: memoryResult.operationId,
  });

  return {
    deal,
    currentInteraction,
    historicalInteractionsCount: interactions.length,
    syncedHistoryCount: interactions.filter((i) => i.memorySyncStatus === "synced")
      .length,
    query,
    stateless: {
      bankId: statelessResult.bankId,
      operationId: statelessResult.operationId,
      text: statelessResult.text,
      durationMs: statelessResult.durationMs,
      contextUsed: singleInteractionContext,
    },
    withMemory: {
      bankId: memoryResult.bankId,
      operationId: memoryResult.operationId,
      text: memoryResult.text,
      durationMs: memoryResult.durationMs,
      basedOnCount: memoryResult.basedOnFacts.length,
    },
    recall: {
      operationId: recallResult.operationId,
      memories: evidenceFacts,
      entities: recallResult.entities,
      durationMs: recallResult.durationMs,
    },
    signalComparison,
    recommendationId: saved.id,
  };
}

export async function runSalesIntelligenceTool(params: {
  dealId: string;
  toolType: Exclude<IntelligenceToolType, "before_after">;
  focusQuery?: string;
}) {
  const deal = getDealById(params.dealId);
  if (!deal) {
    throw new ApiRequestError({
      status: 404,
      code: "DEAL_NOT_FOUND",
      message: `Deal not found: ${params.dealId}`,
    });
  }

  const interactions = listInteractionsForDeal(deal.id);
  const latestInteraction = interactions[0] ?? null;
  const { recallQuery, reflectQuery } = buildToolQueries(
    deal,
    params.toolType,
    params.focusQuery,
  );

  const [recallResult, reflectResult] = await Promise.all([
    recallDealMemories(deal, recallQuery, { budget: "mid", maxTokens: 2048 }),
    reflectWithDealMemory(deal, reflectQuery, {
      context: latestInteraction
        ? `Latest interaction context:\n${formatSingleInteractionContext(deal, latestInteraction)}`
        : `Deal summary: ${deal.summary || deal.name}`,
      budget: "mid",
    }),
  ]);

  const evidence =
    recallResult.memories.length > 0
      ? recallResult.memories
      : reflectResult.basedOnFacts.map((f, idx) => ({
          id: f.id ?? `based-on-${idx}`,
          text: f.text,
          type: f.type,
          context: f.context,
          entities: [],
          occurredStart: f.occurredStart,
          mentionedAt: null,
          documentId: f.documentId,
          tags: [],
          score: null,
        }));

  const saved = saveRecommendation({
    dealId: deal.id,
    interactionId: latestInteraction?.id ?? null,
    toolType: params.toolType,
    promptQuery: reflectQuery,
    memoryResponse: reflectResult.text,
    recalledEvidence: evidence,
    memoryOperationId: reflectResult.operationId,
  });

  return {
    recommendationId: saved.id,
    deal,
    toolType: params.toolType,
    hasHistory: evidence.length > 0,
    noHistoryNotice:
      evidence.length === 0
        ? "No prior retained memories were found in this deal's Hindsight bank. This output reflects only current deal metadata and the latest interaction."
        : null,
    answer: reflectResult.text,
    basedOnFacts: reflectResult.basedOnFacts,
    recalledMemories: evidence,
    entities: recallResult.entities,
    operations: {
      recallOperationId: recallResult.operationId,
      reflectOperationId: reflectResult.operationId,
    },
    usage: reflectResult.usage,
  };
}
