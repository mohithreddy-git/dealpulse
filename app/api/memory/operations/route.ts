import { NextRequest, NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/server/auth/guard";
import { getMemoryInspectorSnapshot } from "@/lib/server/services/memory.service";
import { handleApiError } from "@/lib/utils/api-error";

export async function GET(request: NextRequest) {
  const denied = requireApiAuth(request);
  if (denied) return denied;
  try {
    const { searchParams } = new URL(request.url);
    const dealId = searchParams.get("dealId") ?? undefined;
    const rawLimit = Number(searchParams.get("limit") ?? 40);
    const limit = Number.isFinite(rawLimit)
      ? Math.max(1, Math.min(Math.trunc(rawLimit) || 40, 100))
      : 40;
    const snapshot = getMemoryInspectorSnapshot(dealId, limit);
    return NextResponse.json(snapshot);
  } catch (err) {
    return handleApiError(err);
  }
}
