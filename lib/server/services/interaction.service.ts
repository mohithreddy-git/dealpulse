import "server-only";
import { HindsightServiceError } from "@/lib/server/hindsight/errors";
import { retainInteractionMemory } from "@/lib/server/hindsight/retain";
import { getDealById } from "@/lib/server/repositories/deals.repository";
import {
  createInteraction,
  getInteractionById,
  listInteractionsForDeal,
  listRecentInteractions,
} from "@/lib/server/repositories/interactions.repository";
import type { InteractionType } from "@/types/interaction";

export function getRecentInteractions(limit = 25) {
  return listRecentInteractions(limit);
}

export async function logAndRetainInteraction(input: {
  dealId: string;
  contactName: string;
  interactionType: InteractionType;
  interactionDate: string;
  meetingNotes: string;
  objections?: string;
  competitors?: string;
  pricingRequirements?: string;
  stakeholderInfo?: string;
  commitments?: string;
  outcome?: string;
  nextAction?: string;
  followUpDate?: string | null;
  syncToHindsight?: boolean;
}) {
  const deal = getDealById(input.dealId);
  if (!deal) {
    return { notFound: true as const };
  }

  const interaction = createInteraction(input);

  if (input.syncToHindsight === false) {
    return {
      notFound: false as const,
      interaction,
      hindsight: {
        attempted: false,
        retained: false,
        error: null,
      },
    };
  }

  try {
    const retainResult = await retainInteractionMemory(deal, interaction);
    const updated = getInteractionById(interaction.id) ?? interaction;
    return {
      notFound: false as const,
      interaction: updated,
      hindsight: {
        attempted: true,
        retained: retainResult.syncStatus === "synced",
        accepted: true,
        async: retainResult.async,
        syncStatus: retainResult.syncStatus,
        operationId: retainResult.operationId,
        hindsightOperationId: retainResult.hindsightOperationId,
        bankId: retainResult.bankId,
        itemsCount: retainResult.itemsCount,
        error: null,
      },
    };
  } catch (retainErr) {
    const updated = getInteractionById(interaction.id) ?? interaction;
    const serviceErr =
      retainErr instanceof HindsightServiceError ? retainErr : null;

    return {
      notFound: false as const,
      interaction: updated,
      hindsight: {
        attempted: true,
        retained: false,
        code: serviceErr?.code ?? "API_ERROR",
        retryable: serviceErr?.retryable ?? true,
        error:
          retainErr instanceof Error
            ? retainErr.message
            : "Failed to retain interaction in Hindsight.",
      },
    };
  }
}

export async function retryInteractionRetention(interactionId: string) {
  const interaction = getInteractionById(interactionId);
  if (!interaction) {
    return { status: "interaction_not_found" as const };
  }

  const deal = getDealById(interaction.dealId);
  if (!deal) {
    return { status: "deal_not_found" as const };
  }

  const retainResult = await retainInteractionMemory(deal, interaction);
  const updated = getInteractionById(interactionId);

  return {
    status: "ok" as const,
    interaction: updated,
    hindsight: {
      retained: retainResult.syncStatus === "synced",
      accepted: true,
      async: retainResult.async,
      syncStatus: retainResult.syncStatus,
      operationId: retainResult.operationId,
      hindsightOperationId: retainResult.hindsightOperationId,
      bankId: retainResult.bankId,
      itemsCount: retainResult.itemsCount,
    },
  };
}

export async function syncPendingDealInteractions(dealId: string) {
  const deal = getDealById(dealId);
  if (!deal) {
    return null;
  }

  const interactions = listInteractionsForDeal(dealId)
    .filter((i) => i.memorySyncStatus !== "synced")
    .reverse();

  let synced = 0;
  let pending = 0;
  let failed = 0;
  const errors: Array<{ interactionId: string; error: string }> = [];

  for (const interaction of interactions) {
    try {
      const retainResult = await retainInteractionMemory(deal, interaction);
      if (retainResult.syncStatus === "pending") {
        pending += 1;
      } else if (retainResult.syncStatus === "synced") {
        synced += 1;
      }
    } catch (err) {
      failed += 1;
      errors.push({
        interactionId: interaction.id,
        error: err instanceof Error ? err.message : "Retain failed",
      });
    }
  }

  return {
    dealId,
    attempted: interactions.length,
    synced,
    pending,
    failed,
    errors,
  };
}
