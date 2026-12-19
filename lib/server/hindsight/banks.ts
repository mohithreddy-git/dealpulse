import "server-only";
import crypto from "node:crypto";
import { getHindsightClient } from "@/lib/server/hindsight/client";
import { classifyHindsightError } from "@/lib/server/hindsight/errors";
import { recordActivityEvent } from "@/lib/server/repositories/activity.repository";
import { markDealBankVerified } from "@/lib/server/repositories/deals.repository";
import {
  completeMemoryOperation,
  createMemoryOperation,
} from "@/lib/server/repositories/memory-operations.repository";
import type { Deal } from "@/types/deal";

export function deriveBaselineBankId(dealId: string): string {
  const sanitized = dealId
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .slice(0, 32);
  return `dealpulse-baseline-${sanitized}-${crypto.randomUUID().slice(0, 8)}`;
}

export async function ensureDealBank(deal: Deal): Promise<{
  bankId: string;
  created: boolean;
}> {
  const client = getHindsightClient();
  const op = createMemoryOperation({
    dealId: deal.id,
    bankId: deal.hindsightBankId,
    operationType: "bank_verify",
    querySummary: `Verify or provision isolated bank ${deal.hindsightBankId}`,
    status: "processing",
  });

  try {
    try {
      await client.getBankConfig(deal.hindsightBankId);
      markDealBankVerified(deal.id, true);
      completeMemoryOperation(op.id, {
        status: "succeeded",
        resultMetadata: { bankId: deal.hindsightBankId, created: false },
      });
      return { bankId: deal.hindsightBankId, created: false };
    } catch (lookupErr) {
      const classified = classifyHindsightError("bank", lookupErr);
      if (classified.code !== "BANK_NOT_FOUND") {
        throw classified;
      }
    }

    await client.createBank(deal.hindsightBankId, {
      name: `DealPulse: ${deal.company} — ${deal.name}`,
      reflectMission:
        `You are DealPulse's persistent B2B sales memory analyst for ${deal.company} (${deal.name}). ` +
        `Ground every briefing, objection response, and next-best-action strictly in verified interactions from this deal. ` +
        `When newer dated interactions revise earlier facts (such as budget caps, deadlines, stakeholder requirements, or competitors), treat the newest verified fact as current truth and explicitly note superseded historical values instead of presenting outdated terms as current.`,
      retainMission:
        `Extract buyer objections, budget caps, pricing terms, competitor mentions, security/compliance requirements, stakeholder roles, deadlines, and explicit sales commitments for ${deal.company}. ` +
        `Preserve interaction dates and clearly indicate when a fact updates, replaces, or supersedes an earlier decision or constraint.`,
      enableObservations: true,
    });

    markDealBankVerified(deal.id, true);
    completeMemoryOperation(op.id, {
      status: "succeeded",
      resultMetadata: { bankId: deal.hindsightBankId, created: true },
    });

    recordActivityEvent({
      dealId: deal.id,
      eventType: "bank_provisioned",
      title: `Dedicated Hindsight bank ready`,
      detail: `Bank ${deal.hindsightBankId} verified for ${deal.company}`,
      status: "success",
      source: "hindsight",
    });

    return { bankId: deal.hindsightBankId, created: true };
  } catch (err) {
    const classified = classifyHindsightError("bank", err);
    markDealBankVerified(deal.id, false);
    completeMemoryOperation(op.id, {
      status: "failed",
      errorMessage: classified.message,
    });
    recordActivityEvent({
      dealId: deal.id,
      eventType: "bank_error",
      title: "Hindsight bank verification failed",
      detail: classified.message,
      status: "error",
      source: "hindsight",
    });
    throw classified;
  }
}

export async function createEphemeralBaselineBank(deal: Deal): Promise<string> {
  const client = getHindsightClient();
  const baselineBankId = deriveBaselineBankId(deal.id);

  try {
    await client.createBank(baselineBankId, {
      name: `DealPulse Stateless Baseline (${deal.company})`,
      reflectMission:
        "You are a stateless sales assistant. Answer using ONLY the current interaction provided in the request context. Do not assume prior history.",
      enableObservations: false,
    });
    return baselineBankId;
  } catch (err) {
    throw classifyHindsightError("bank", err);
  }
}

export async function cleanupEphemeralBaselineBank(bankId: string): Promise<void> {
  try {
    const client = getHindsightClient();
    await client.deleteBank(bankId);
  } catch {
    // Best-effort cleanup of ephemeral comparison bank
  }
}
