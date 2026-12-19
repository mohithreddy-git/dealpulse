import { NextRequest, NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/server/auth/guard";
import {
  createDealWithBankVerification,
  listDeals,
} from "@/lib/server/services/deal.service";
import { createDealSchema } from "@/lib/server/validation/schemas";
import { handleApiError } from "@/lib/utils/api-error";

export async function GET(request: NextRequest) {
  const denied = requireApiAuth(request);
  if (denied) return denied;
  try {
    const { searchParams } = new URL(request.url);
    const deals = listDeals({
      search: searchParams.get("search") ?? undefined,
      stage: searchParams.get("stage") ?? undefined,
      status: searchParams.get("status") ?? undefined,
    });
    return NextResponse.json({ deals });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: NextRequest) {
  const denied = requireApiAuth(request);
  if (denied) return denied;
  try {
    const body = await request.json();
    const parsed = createDealSchema.parse(body);

    const { deal, bankVerification } = await createDealWithBankVerification({
      name: parsed.name,
      company: parsed.company,
      stage: parsed.stage,
      status: parsed.status,
      value: parsed.value,
      currency: parsed.currency,
      primaryContactName: parsed.primaryContactName,
      primaryContactEmail: parsed.primaryContactEmail,
      primaryContactRole: parsed.primaryContactRole,
      nextAction: parsed.nextAction,
      nextActionDue: parsed.nextActionDue ?? null,
      summary: parsed.summary,
    });

    return NextResponse.json({ deal, bankVerification }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
