import { NextRequest, NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/server/auth/guard";
import { addDealStakeholder } from "@/lib/server/services/deal.service";
import { createStakeholderSchema } from "@/lib/server/validation/schemas";
import { handleApiError } from "@/lib/utils/api-error";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const denied = requireApiAuth(request);
  if (denied) return denied;
  try {
    const { id } = await context.params;
    const body = await request.json();
    const parsed = createStakeholderSchema.parse(body);

    const stakeholder = addDealStakeholder({
      dealId: id,
      name: parsed.name,
      role: parsed.role,
      email: parsed.email,
      influence: parsed.influence,
      notes: parsed.notes,
    });

    if (!stakeholder) {
      return NextResponse.json({ error: "Deal not found" }, { status: 404 });
    }

    return NextResponse.json({ stakeholder }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
