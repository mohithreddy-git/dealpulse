import "server-only";
import { NextRequest, NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/server/auth/guard";
import {
  getDealChatHistory,
  processSalesChatTurn,
} from "@/lib/server/services/chat.service";
import { chatRequestSchema } from "@/lib/server/validation/schemas";
import { handleApiError } from "@/lib/utils/api-error";

export async function GET(request: NextRequest) {
  const denied = requireApiAuth(request);
  if (denied) return denied;
  try {
    const { searchParams } = new URL(request.url);
    const dealId = searchParams.get("dealId")?.trim();
    if (!dealId) {
      return NextResponse.json({ error: "dealId is required" }, { status: 400 });
    }
    const messages = getDealChatHistory(dealId);
    return NextResponse.json({ messages });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: NextRequest) {
  const denied = requireApiAuth(request);
  if (denied) return denied;
  try {
    const body = await request.json();
    const parsed = chatRequestSchema.parse(body);

    const result = await processSalesChatTurn({
      dealId: parsed.dealId,
      message: parsed.message,
      clientRequestId: parsed.clientRequestId,
    });

    if (!result) {
      return NextResponse.json({ error: "Deal not found" }, { status: 404 });
    }

    return NextResponse.json(result);
  } catch (err) {
    return handleApiError(err);
  }
}
