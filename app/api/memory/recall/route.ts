import { NextRequest, NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/server/auth/guard";
import { executeManualRecall } from "@/lib/server/services/memory.service";
import { recallRequestSchema } from "@/lib/server/validation/schemas";
import { handleApiError } from "@/lib/utils/api-error";

export async function POST(request: NextRequest) {
  const denied = requireApiAuth(request);
  if (denied) return denied;
  try {
    const body = await request.json();
    const parsed = recallRequestSchema.parse(body);

    const result = await executeManualRecall({
      dealId: parsed.dealId,
      query: parsed.query,
      budget: parsed.budget,
      maxTokens: parsed.maxTokens,
    });

    if (!result) {
      return NextResponse.json({ error: "Deal not found" }, { status: 404 });
    }

    return NextResponse.json(result);
  } catch (err) {
    return handleApiError(err);
  }
}
