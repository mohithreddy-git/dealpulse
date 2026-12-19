import { NextRequest, NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/server/auth/guard";
import { runBeforeAfterComparison } from "@/lib/server/orchestration/dealpulse-agent";
import { compareRequestSchema } from "@/lib/server/validation/schemas";
import { handleApiError } from "@/lib/utils/api-error";

export async function POST(request: NextRequest) {
  const denied = requireApiAuth(request);
  if (denied) return denied;
  try {
    const body = await request.json();
    const parsed = compareRequestSchema.parse(body);

    const result = await runBeforeAfterComparison({
      dealId: parsed.dealId,
      interactionId: parsed.interactionId,
      question: parsed.question,
    });

    return NextResponse.json(result);
  } catch (err) {
    return handleApiError(err);
  }
}
