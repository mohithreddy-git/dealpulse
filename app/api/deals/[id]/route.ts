import { NextRequest, NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/server/auth/guard";
import {
  getDealWorkspaceData,
  updateDealDetails,
} from "@/lib/server/services/deal.service";
import { updateDealSchema } from "@/lib/server/validation/schemas";
import { handleApiError } from "@/lib/utils/api-error";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const denied = requireApiAuth(request);
  if (denied) return denied;
  try {
    const { id } = await context.params;
    const workspace = getDealWorkspaceData(id);
    if (!workspace) {
      return NextResponse.json({ error: "Deal not found" }, { status: 404 });
    }
    return NextResponse.json(workspace);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const denied = requireApiAuth(request);
  if (denied) return denied;
  try {
    const { id } = await context.params;
    const body = await request.json();
    const parsed = updateDealSchema.parse(body);

    const updated = updateDealDetails(id, parsed);
    if (!updated) {
      return NextResponse.json({ error: "Deal not found" }, { status: 404 });
    }

    return NextResponse.json({ deal: updated });
  } catch (err) {
    return handleApiError(err);
  }
}
