import "server-only";
import {
  HindsightServiceError,
  sanitizeErrorMessage,
} from "@/lib/server/hindsight/errors";
import { recallDealMemories } from "@/lib/server/hindsight/recall";
import { formatDealContextSummary } from "@/lib/server/llm/prompts";
import {
  getFallbackExternalLlmProvider,
  getSalesIntelligenceProvider,
} from "@/lib/server/llm/provider";
import {
  findChatMessageByClientRequestId,
  listChatMessagesForDeal,
  saveChatMessage,
  updateChatMessageStatus,
} from "@/lib/server/repositories/chat.repository";
import { getDealById } from "@/lib/server/repositories/deals.repository";
import { listInteractionsForDeal } from "@/lib/server/repositories/interactions.repository";
import { saveRecommendation } from "@/lib/server/repositories/memory-operations.repository";
import type { RecalledEntity, RecalledMemoryItem } from "@/types/memory";

export function getDealChatHistory(dealId: string) {
  return listChatMessagesForDeal(dealId, 60);
}

export async function processSalesChatTurn(params: {
  dealId: string;
  message: string;
  clientRequestId?: string;
}) {
  const deal = getDealById(params.dealId);
  if (!deal) {
    return null;
  }

  const interactions = listInteractionsForDeal(deal.id);
  const latestInteraction = interactions[0] ?? null;
  const dealContext = formatDealContextSummary(deal, latestInteraction);

  // Deduplicate retries using optional clientRequestId so retrying a failed turn
  // never creates duplicate user messages in SQLite chat history.
  const existingUserMessage = params.clientRequestId
    ? findChatMessageByClientRequestId(deal.id, params.clientRequestId)
    : null;

  const userMessage = existingUserMessage
    ? (updateChatMessageStatus(existingUserMessage.id, {
        status: "processing",
        errorMessage: null,
      }) ?? existingUserMessage)
    : saveChatMessage({
        dealId: deal.id,
        role: "user",
        content: params.message,
        status: "processing",
        clientRequestId: params.clientRequestId ?? null,
      });

  let recallResult;
  let generated;
  try {
    // Step 1: Recall relevant historical context from this deal's Hindsight bank
    recallResult = await recallDealMemories(deal, params.message, {
      budget: "mid",
      maxTokens: 2048,
    });

    // Step 2: Generate a memory-grounded recommendation using Hindsight reflect (or configured external LLM)
    const recalledTexts = recallResult.memories.map((m) => m.text);
    const provider = getSalesIntelligenceProvider();

    try {
      generated = await provider.generate({
        deal,
        message: params.message,
        dealContext,
        recalledMemories: recalledTexts,
      });
    } catch (err) {
      // Only fall back to external LLM if Hindsight reflect requires an external LLM provider
      // AND the server explicitly has LLM_API_KEY configured.
      const fallback = getFallbackExternalLlmProvider();
      if (
        err instanceof HindsightServiceError &&
        err.code === "LLM_PROVIDER_REQUIRED" &&
        fallback
      ) {
        generated = await fallback.generate({
          deal,
          message: params.message,
          dealContext,
          recalledMemories: recalledTexts,
        });
      } else {
        throw err;
      }
    }
  } catch (err) {
    updateChatMessageStatus(userMessage.id, {
      status: "failed",
      errorMessage: sanitizeErrorMessage(err),
    });
    throw err;
  }

  const memoryEvidence: RecalledMemoryItem[] =
    recallResult.memories.length > 0
      ? recallResult.memories
      : generated.basedOnFacts.map((f, idx) => ({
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

  const assistantMessage = saveChatMessage({
    dealId: deal.id,
    role: "assistant",
    content: generated.text,
    recalledEvidence: memoryEvidence,
    recallOperationId: recallResult.operationId,
    reflectOperationId: generated.reflectOperationId,
    providerName: generated.providerName,
    status: "completed",
  });

  const completedUserMessage =
    updateChatMessageStatus(userMessage.id, {
      status: "completed",
      errorMessage: null,
    }) ?? userMessage;

  saveRecommendation({
    dealId: deal.id,
    interactionId: latestInteraction?.id ?? null,
    toolType: "next_best_action",
    promptQuery: params.message,
    memoryResponse: generated.text,
    recalledEvidence: memoryEvidence,
    memoryOperationId: generated.reflectOperationId ?? recallResult.operationId,
  });

  return {
    deal,
    userMessage: completedUserMessage,
    assistantMessage,
    memoryEvidence,
    entities: recallResult.entities as RecalledEntity[],
    operations: {
      recallOperationId: recallResult.operationId,
      reflectOperationId: generated.reflectOperationId,
    },
    provider: generated.providerName,
    noHistoryNotice:
      memoryEvidence.length === 0
        ? "No prior retained memories were found in this deal's Hindsight bank. Response is grounded only in current deal metadata."
        : null,
  };
}
