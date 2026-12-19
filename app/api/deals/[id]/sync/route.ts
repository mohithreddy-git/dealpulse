import { NextRequest, NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/server/auth/guard";
import { syncPendingDealInteractions } from "@/lib/server/services/interaction.service";
import { handleApiError } from "@/lib/utils/api-error";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const denied = requireApiAuth(request);
  if (denied) return denied;
  try {
    const { id } = await context.params;
    const report = await syncPendingDealInteractions(id);
    if (!report) {
      return NextResponse.json({ error: "Deal not found" }, { status: 404 });
    }
    return NextResponse.json(report);
  } catch (err) {
    return handleApiError(err);
  }
}
