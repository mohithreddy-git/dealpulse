import { NextRequest, NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/server/auth/guard";
import {
  getRecentInteractions,
  logAndRetainInteraction,
} from "@/lib/server/services/interaction.service";
import { createInteractionSchema } from "@/lib/server/validation/schemas";
import { handleApiError } from "@/lib/utils/api-error";

export async function GET(request: NextRequest) {
  const denied = requireApiAuth(request);
  if (denied) return denied;
  try {
    const { searchParams } = new URL(request.url);
    const rawLimit = Number(searchParams.get("limit") ?? 25);
    const limit = Number.isFinite(rawLimit)
      ? Math.max(1, Math.min(Math.trunc(rawLimit) || 25, 100))
      : 25;
    const interactions = getRecentInteractions(limit);
    return NextResponse.json({ interactions });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: NextRequest) {
  const denied = requireApiAuth(request);
  if (denied) return denied;
  try {
    const body = await request.json();
    const parsed = createInteractionSchema.parse(body);

    const result = await logAndRetainInteraction({
      dealId: parsed.dealId,
      contactName: parsed.contactName,
      interactionType: parsed.interactionType,
      interactionDate: parsed.interactionDate,
      meetingNotes: parsed.meetingNotes,
      objections: parsed.objections,
      competitors: parsed.competitors,
      pricingRequirements: parsed.pricingRequirements,
      stakeholderInfo: parsed.stakeholderInfo,
      commitments: parsed.commitments,
      outcome: parsed.outcome,
      nextAction: parsed.nextAction,
      followUpDate: parsed.followUpDate ?? null,
      syncToHindsight: parsed.syncToHindsight,
    });

    if (result.notFound) {
      return NextResponse.json({ error: "Deal not found" }, { status: 404 });
    }

    return NextResponse.json(
      {
        interaction: result.interaction,
        hindsight: result.hindsight,
      },
      { status: 201 },
    );
  } catch (err) {
    return handleApiError(err);
  }
}
